-- Reliable multi-user writes and live order refresh.
-- Apply after migration 0006 while the app is not being used, then publish the matching frontend.

alter table public.orders
  add column if not exists revision integer not null default 1,
  add column if not exists create_request_id uuid;

create unique index if not exists orders_create_request_id_uq
  on public.orders(create_request_id)
  where create_request_id is not null;

grant select (revision) on public.orders to authenticated;

-- Keep the common per-workshop lists and QR/number lookups cheap as the archive grows.
create index if not exists orders_workshop_status_created_idx
  on public.orders(workshop_id, status, created_at desc);
create index if not exists orders_workshop_number_idx
  on public.orders(workshop_id, number) where number is not null;

-- All order edits must go through a version-checked RPC. The print timestamp is
-- deliberately exempt: marking a printed copy cannot overwrite business fields.
create or replace function public.guard_order_revision()
returns trigger language plpgsql set search_path = '' as $$
begin
  if (to_jsonb(new) - 'pb_printed_at') = (to_jsonb(old) - 'pb_printed_at') then
    return new;
  end if;
  if current_setting('yuvelirika.versioned_order_write', true) is distinct from 'on' then
    raise exception using message = 'ORDER_VERSION_REQUIRED', errcode = '40001';
  end if;
  if new.revision <= old.revision then new.revision := old.revision + 1; end if;
  return new;
end;
$$;
drop trigger if exists orders_version_guard on public.orders;
create trigger orders_version_guard
before update on public.orders
for each row execute function public.guard_order_revision();

create table if not exists public.order_mutation_requests (
  request_id uuid primary key,
  order_id uuid not null references public.orders(id) on delete cascade,
  operation text not null,
  result_revision integer not null,
  created_at timestamptz not null default now()
);
alter table public.order_mutation_requests enable row level security;
revoke all on public.order_mutation_requests from anon, authenticated;

-- A retry after a lost response returns the original order instead of creating a duplicate.
create or replace function public.create_order_v2(
  p_order jsonb,
  p_materials jsonb,
  p_works jsonb,
  p_comment text,
  p_request_id uuid
) returns jsonb
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_order public.orders;
  v_result jsonb;
  v_workshop_id uuid := nullif(p_order->>'workshop_id','')::uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_request_id is null then raise exception 'REQUEST_ID_REQUIRED'; end if;

  select * into v_order from public.orders where create_request_id = p_request_id;
  if found then
    if v_order.workshop_id is distinct from v_workshop_id then raise exception 'REQUEST_ID_REUSED'; end if;
    return jsonb_build_object('id', v_order.id, 'number', v_order.number);
  end if;

  begin
    perform set_config('yuvelirika.versioned_order_write', 'on', true);
    v_result := public.create_order(p_order, p_materials, p_works, p_comment);
    update public.orders
      set create_request_id = p_request_id
      where id = (v_result->>'id')::uuid;
    return v_result;
  exception when unique_violation then
    select * into v_order from public.orders where create_request_id = p_request_id;
    if found and v_order.workshop_id is not distinct from v_workshop_id then
      return jsonb_build_object('id', v_order.id, 'number', v_order.number);
    end if;
    raise;
  end;
end;
$$;
revoke execute on function public.create_order_v2(jsonb,jsonb,jsonb,text,uuid) from public, anon;
grant execute on function public.create_order_v2(jsonb,jsonb,jsonb,text,uuid) to authenticated;

-- Saves all order fields, dates, passport data, materials, and works in one transaction.
-- The order row lock plus expected revision prevents one employee from overwriting another.
create or replace function public.save_order_v2(
  p_order_id uuid,
  p_workshop_id uuid,
  p_expected_revision integer,
  p_request_id uuid,
  p_order jsonb,
  p_materials jsonb,
  p_works jsonb
) returns integer
language plpgsql security definer set search_path = public, extensions as $$
declare
  v_revision integer;
  v_type text;
  v_saved integer;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_request_id is null then raise exception 'REQUEST_ID_REQUIRED'; end if;

  select revision, type into v_revision, v_type
    from public.orders
    where id = p_order_id and workshop_id = p_workshop_id
    for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  select result_revision into v_saved
    from public.order_mutation_requests
    where request_id = p_request_id and order_id = p_order_id and operation = 'save';
  if found then return v_saved; end if;

  if v_revision <> p_expected_revision then
    raise exception using message = 'ORDER_CONFLICT', errcode = '40001';
  end if;

  perform set_config('yuvelirika.versioned_order_write', 'on', true);
  perform public.update_order(p_order_id, p_order, p_materials, p_works);
  if p_order ? 'passport_data' then
    perform public.set_passport_data(p_order_id, p_order->'passport_data');
  end if;
  if p_order ? 'created_at' or p_order ? 'issued_at' or p_order ? 'sealed_at' or p_order ? 'status' then
    perform public.set_order_meta(
      p_order_id,
      nullif(p_order->>'created_at','')::date,
      nullif(p_order->>'issued_at','')::date,
      nullif(p_order->>'sealed_at','')::date,
      nullif(p_order->>'status','')
    );
  end if;
  if v_type = 'repair' then
    perform public.set_works(p_order_id, p_works);
  end if;

  update public.orders set revision = revision + 1
    where id = p_order_id and workshop_id = p_workshop_id
    returning revision into v_saved;
  insert into public.order_mutation_requests(request_id, order_id, operation, result_revision)
    values (p_request_id, p_order_id, 'save', v_saved);
  return v_saved;
end;
$$;
revoke execute on function public.save_order_v2(uuid,uuid,integer,uuid,jsonb,jsonb,jsonb) from public, anon;
grant execute on function public.save_order_v2(uuid,uuid,integer,uuid,jsonb,jsonb,jsonb) to authenticated;

-- Completion is a single write (materials/repair weights + status + history).
create or replace function public.complete_order_v2(
  p_order_id uuid,
  p_workshop_id uuid,
  p_expected_revision integer,
  p_request_id uuid,
  p_materials jsonb,
  p_works jsonb
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_revision integer;
  v_type text;
  v_saved integer;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_request_id is null then raise exception 'REQUEST_ID_REQUIRED'; end if;
  select revision, type into v_revision, v_type
    from public.orders
    where id = p_order_id and workshop_id = p_workshop_id
    for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  select result_revision into v_saved
    from public.order_mutation_requests
    where request_id = p_request_id and order_id = p_order_id and operation = 'complete';
  if found then return v_saved; end if;
  if v_revision <> p_expected_revision then
    raise exception using message = 'ORDER_CONFLICT', errcode = '40001';
  end if;

  perform set_config('yuvelirika.versioned_order_write', 'on', true);
  if v_type = 'repair' then
    perform public.set_works(p_order_id, coalesce(p_works, '[]'::jsonb));
  end if;
  perform public.complete_order(p_order_id, coalesce(p_materials, '[]'::jsonb));

  update public.orders set revision = revision + 1
    where id = p_order_id and workshop_id = p_workshop_id
    returning revision into v_saved;
  insert into public.order_mutation_requests(request_id, order_id, operation, result_revision)
    values (p_request_id, p_order_id, 'complete', v_saved);
  return v_saved;
end;
$$;
revoke execute on function public.complete_order_v2(uuid,uuid,integer,uuid,jsonb,jsonb) from public, anon;
grant execute on function public.complete_order_v2(uuid,uuid,integer,uuid,jsonb,jsonb) to authenticated;

create or replace function public.change_order_status_v2(
  p_order_id uuid,
  p_workshop_id uuid,
  p_expected_revision integer,
  p_request_id uuid,
  p_status text,
  p_employee_id uuid
) returns integer
language plpgsql security definer set search_path = public as $$
declare
  v_revision integer;
  v_saved integer;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_request_id is null then raise exception 'REQUEST_ID_REQUIRED'; end if;
  select revision into v_revision
    from public.orders
    where id = p_order_id and workshop_id = p_workshop_id
    for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;

  select result_revision into v_saved
    from public.order_mutation_requests
    where request_id = p_request_id and order_id = p_order_id and operation = 'status';
  if found then return v_saved; end if;
  if v_revision <> p_expected_revision then
    raise exception using message = 'ORDER_CONFLICT', errcode = '40001';
  end if;

  perform set_config('yuvelirika.versioned_order_write', 'on', true);
  perform public.change_order_status(p_order_id, p_status, p_employee_id);
  update public.orders set revision = revision + 1
    where id = p_order_id and workshop_id = p_workshop_id
    returning revision into v_saved;
  insert into public.order_mutation_requests(request_id, order_id, operation, result_revision)
    values (p_request_id, p_order_id, 'status', v_saved);
  return v_saved;
end;
$$;
revoke execute on function public.change_order_status_v2(uuid,uuid,integer,uuid,text,uuid) from public, anon;
grant execute on function public.change_order_status_v2(uuid,uuid,integer,uuid,text,uuid) to authenticated;

-- Stop legacy clients from bypassing the version checks. The new SECURITY DEFINER
-- RPCs call these helpers as their owner and remain able to execute them.
revoke execute on function public.create_order(jsonb,jsonb,jsonb,text) from authenticated;
revoke execute on function public.set_works(uuid,jsonb) from authenticated;

-- Enable order change notifications for authenticated clients. Payloads are read through
-- the existing column grants/RLS; clients use them as invalidation signals and refetch.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime')
     and not exists (
       select 1 from pg_publication_tables
       where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'
     ) then
    execute 'alter publication supabase_realtime add table public.orders';
  end if;
end;
$$;

notify pgrst, 'reload schema';
