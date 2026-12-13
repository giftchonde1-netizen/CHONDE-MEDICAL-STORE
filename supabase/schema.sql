-- CHONDE MEDICAL STORE: Supabase database setup
-- Run the complete script in Supabase SQL Editor.
-- Uses store-level Row Level Security. Never expose a service-role key in the browser.

create extension if not exists pgcrypto;

create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  currency text not null default 'MWK',
  created_at timestamptz not null default now()
);

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  store_id uuid references public.stores(id) on delete set null,
  full_name text not null default '',
  role text not null default 'staff' check (role in ('owner', 'manager', 'staff')),
  created_at timestamptz not null default now()
);

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

create table if not exists public.suppliers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  phone text,
  email text,
  address text,
  created_at timestamptz not null default now(),
  unique (store_id, name)
);

create table if not exists public.medicines (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  generic_name text,
  strength text,
  dosage_form text,
  category text,
  unit text not null default 'unit',
  reorder_level integer not null default 0 check (reorder_level >= 0),
  unit_price numeric(12,2) not null default 0 check (unit_price >= 0),
  supplier_id uuid references public.suppliers(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.batches (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id) on delete cascade,
  batch_number text not null,
  quantity integer not null default 0 check (quantity >= 0),
  expiry_date date not null,
  received_at date not null default current_date,
  purchase_price numeric(12,2) not null default 0 check (purchase_price >= 0),
  created_at timestamptz not null default now(),
  unique (store_id, medicine_id, batch_number)
);

create table if not exists public.sales (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  recorded_by uuid references auth.users(id) on delete set null,
  total_amount numeric(12,2) not null default 0 check (total_amount >= 0),
  status text not null default 'completed' check (status in ('completed', 'voided')),
  created_at timestamptz not null default now()
);

create table if not exists public.sale_items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  sale_id uuid not null references public.sales(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id),
  batch_id uuid not null references public.batches(id),
  quantity integer not null check (quantity > 0),
  unit_price numeric(12,2) not null check (unit_price >= 0),
  line_total numeric(12,2) generated always as (quantity * unit_price) stored
);

create index if not exists batches_expiry_idx on public.batches(store_id, expiry_date);
create index if not exists batches_medicine_idx on public.batches(medicine_id);
create index if not exists sales_created_idx on public.sales(store_id, created_at desc);

create or replace function public.current_store_id()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select store_id from public.profiles where id = auth.uid()
$$;

alter table public.stores enable row level security;
alter table public.profiles enable row level security;
alter table public.suppliers enable row level security;
alter table public.medicines enable row level security;
alter table public.batches enable row level security;
alter table public.sales enable row level security;
alter table public.sale_items enable row level security;

drop policy if exists "profiles can read own profile" on public.profiles;
create policy "profiles can read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());

drop policy if exists "store members can read their store" on public.stores;
create policy "store members can read their store" on public.stores
  for select to authenticated using (id = public.current_store_id());

drop policy if exists "store members manage suppliers" on public.suppliers;
create policy "store members manage suppliers" on public.suppliers
  for all to authenticated using (store_id = public.current_store_id())
  with check (store_id = public.current_store_id());

drop policy if exists "store members manage medicines" on public.medicines;
create policy "store members manage medicines" on public.medicines
  for all to authenticated using (store_id = public.current_store_id())
  with check (store_id = public.current_store_id());

drop policy if exists "store members manage batches" on public.batches;
create policy "store members manage batches" on public.batches
  for all to authenticated using (store_id = public.current_store_id())
  with check (store_id = public.current_store_id());

drop policy if exists "store members manage sales" on public.sales;
create policy "store members manage sales" on public.sales
  for all to authenticated using (store_id = public.current_store_id())
  with check (store_id = public.current_store_id());

drop policy if exists "store members manage sale items" on public.sale_items;
create policy "store members manage sale items" on public.sale_items
  for all to authenticated using (store_id = public.current_store_id())
  with check (store_id = public.current_store_id());

-- Atomic dispensing: decrement the selected batch and record its sale in one transaction.
create or replace function public.dispense_batch(p_batch_id uuid, p_quantity integer default 1)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store_id uuid;
  v_medicine_id uuid;
  v_sale_id uuid;
  v_price numeric(12,2);
  v_batch_quantity integer;
  v_expiry date;
begin
  v_store_id := public.current_store_id();
  if auth.uid() is null or v_store_id is null then
    raise exception 'Your account is not assigned to a store.';
  end if;
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Quantity must be at least one.';
  end if;

  select b.medicine_id, b.quantity, b.expiry_date, m.unit_price
    into v_medicine_id, v_batch_quantity, v_expiry, v_price
  from public.batches b
  join public.medicines m on m.id = b.medicine_id and m.store_id = b.store_id
  where b.id = p_batch_id and b.store_id = v_store_id
  for update of b;

  if not found then raise exception 'Batch not found in your store.'; end if;
  if v_expiry < current_date then raise exception 'This batch has expired and cannot be dispensed.'; end if;
  if v_batch_quantity < p_quantity then raise exception 'Insufficient stock in this batch.'; end if;

  update public.batches
    set quantity = quantity - p_quantity
  where id = p_batch_id and store_id = v_store_id;

  insert into public.sales (store_id, recorded_by, total_amount)
  values (v_store_id, auth.uid(), v_price * p_quantity)
  returning id into v_sale_id;

  insert into public.sale_items (store_id, sale_id, medicine_id, batch_id, quantity, unit_price)
  values (v_store_id, v_sale_id, v_medicine_id, p_batch_id, p_quantity, v_price);

  return v_sale_id;
end;
$$;

revoke all on function public.dispense_batch(uuid, integer) from public;
grant execute on function public.dispense_batch(uuid, integer) to authenticated;
grant execute on function public.current_store_id() to authenticated;

-- First-time owner setup is completed manually in SQL Editor after the owner signs up.
-- See README.md for the two-step store/profile assignment instructions.


-- Inventory extension: stock is stored in the smallest sellable unit.
alter table public.medicines
  add column if not exists unit_label text not null default 'unit',
  add column if not exists pack_label text not null default 'pack',
  add column if not exists units_per_pack integer not null default 1
    check (units_per_pack > 0);

create table if not exists public.stock_adjustments (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  medicine_id uuid not null references public.medicines(id),
  batch_id uuid not null references public.batches(id),
  recorded_by uuid references auth.users(id) on delete set null,
  reason text not null check (reason in ('damaged','expired')),
  quantity integer not null check (quantity > 0),
  notes text,
  created_at timestamptz not null default now()
);

create index if not exists stock_adjustments_store_created_idx
  on public.stock_adjustments(store_id, created_at desc);

alter table public.stock_adjustments enable row level security;
grant select on public.stock_adjustments to authenticated;
drop policy if exists "store members read stock adjustments" on public.stock_adjustments;
create policy "store members read stock adjustments" on public.stock_adjustments
  for select to authenticated using (store_id = public.current_store_id());

create or replace function public.write_off_batch(
  p_batch_id uuid,
  p_quantity integer,
  p_reason text,
  p_notes text default null
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store_id uuid;
  v_medicine_id uuid;
  v_available integer;
  v_expiry date;
  v_adjustment_id uuid;
begin
  v_store_id := public.current_store_id();
  if auth.uid() is null or v_store_id is null then
    raise exception 'Your account is not assigned to a store.';
  end if;
  if p_quantity is null or p_quantity < 1 then
    raise exception 'Write-off quantity must be at least one.';
  end if;
  if p_reason not in ('damaged','expired') then
    raise exception 'Choose damaged or expired as the reason.';
  end if;

  select medicine_id, quantity, expiry_date
    into v_medicine_id, v_available, v_expiry
  from public.batches
  where id = p_batch_id and store_id = v_store_id
  for update;

  if not found then raise exception 'Batch not found in your store.'; end if;
  if v_available < p_quantity then
    raise exception 'Write-off quantity exceeds available batch stock.';
  end if;
  if p_reason = 'expired' and v_expiry >= current_date then
    raise exception 'This batch has not expired yet.';
  end if;

  update public.batches
    set quantity = quantity - p_quantity
  where id = p_batch_id and store_id = v_store_id;

  insert into public.stock_adjustments
    (store_id, medicine_id, batch_id, recorded_by, reason, quantity, notes)
  values
    (v_store_id, v_medicine_id, p_batch_id, auth.uid(), p_reason, p_quantity, nullif(trim(p_notes), ''))
  returning id into v_adjustment_id;

  return v_adjustment_id;
end;
$$;

revoke all on function public.write_off_batch(uuid, integer, text, text) from public;
grant execute on function public.write_off_batch(uuid, integer, text, text) to authenticated;
