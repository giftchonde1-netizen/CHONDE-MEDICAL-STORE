-- CHONDE MEDICAL STORE: initial Supabase schema
-- Run this in Supabase SQL Editor after creating a project.
-- Each staff profile belongs to one store. Do not expose the service-role key in the browser.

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
as $
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', ''))
  on conflict (id) do nothing;
  return new;
end;
$;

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

create policy "profiles can read own profile" on public.profiles
  for select to authenticated using (id = auth.uid());
create policy "store members can read their store" on public.stores
  for select to authenticated using (id = public.current_store_id());
create policy "store members manage suppliers" on public.suppliers
  for all to authenticated using (store_id = public.current_store_id())
  with check (store_id = public.current_store_id());
create policy "store members manage medicines" on public.medicines
  for all to authenticated using (store_id = public.current_store_id())
  with check (store_id = public.current_store_id());
create policy "store members manage batches" on public.batches
  for all to authenticated using (store_id = public.current_store_id())
  with check (store_id = public.current_store_id());
create policy "store members manage sales" on public.sales
  for all to authenticated using (store_id = public.current_store_id())
  with check (store_id = public.current_store_id());
create policy "store members manage sale items" on public.sale_items
  for all to authenticated using (store_id = public.current_store_id())
  with check (store_id = public.current_store_id());

-- First-time setup after the owner signs up:
-- 1) Insert the store and copy its returned UUID.
-- 2) Set that UUID and the owner's auth user UUID in the profiles row.
-- Example (replace the values):
-- insert into public.stores (name) values ('CHONDE MEDICAL STORE') returning id;
-- update public.profiles set store_id = 'STORE-UUID', role = 'owner'
-- where id = 'OWNER-AUTH-USER-UUID';
