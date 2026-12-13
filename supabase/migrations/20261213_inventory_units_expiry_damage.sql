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
