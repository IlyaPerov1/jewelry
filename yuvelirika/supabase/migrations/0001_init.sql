-- =========================================================
-- Ювелирика: схема БД, RLS, шифрование паспорта
-- Выполнить целиком в Supabase → SQL Editor → Run
-- =========================================================
create extension if not exists pgcrypto with schema extensions;

-- ---------- Справочники ----------
create table if not exists public.employees (
  id          uuid primary key default gen_random_uuid(),
  name        text not null,
  deleted_at  timestamptz
);

create table if not exists public.settings (
  key    text primary key,
  value  jsonb not null
);

create table if not exists public.order_counters (
  year  int primary key,
  last  int not null default 0
);

-- ---------- Заказы ----------
create table if not exists public.orders (
  id               uuid primary key default gen_random_uuid(),
  number           text not null unique,
  type             text not null check (type in ('repair','custom')),
  customer_name    text not null,
  phone            text not null,
  passport_series  bytea,
  passport_number  bytea,
  employee_id      uuid references public.employees(id),
  requires_pb      boolean not null default false,
  status           text not null default 'in_progress'
                   check (status in ('in_progress','ready','issued','refused')),
  sketch_type      text check (sketch_type in ('photo','blank')),
  sketch_path      text,
  prepayment       numeric(12,2) not null default 0,
  due_date         date,
  pb_printed_at    timestamptz,
  created_at       timestamptz not null default now()
);
create index if not exists orders_status_idx  on public.orders(status);
create index if not exists orders_created_idx on public.orders(created_at desc);

create table if not exists public.order_items (
  id         uuid primary key default gen_random_uuid(),
  order_id   uuid not null references public.orders(id) on delete cascade,
  name       text not null,
  work_type  text,
  proba      text,
  weight     numeric(10,2),
  price      numeric(12,2) not null default 0
);
create index if not exists order_items_order_idx on public.order_items(order_id);

create table if not exists public.order_history (
  id           uuid primary key default gen_random_uuid(),
  order_id     uuid not null references public.orders(id) on delete cascade,
  status_from  text,
  status_to    text not null,
  employee_id  uuid references public.employees(id),
  created_at   timestamptz not null default now()
);
create index if not exists order_history_order_idx on public.order_history(order_id);

-- ---------- Ключ шифрования паспорта (создаётся автоматически) ----------
do $$
begin
  if not exists (select 1 from vault.secrets where name = 'passport_key') then
    perform vault.create_secret(encode(extensions.gen_random_bytes(32), 'hex'), 'passport_key');
  end if;
end $$;

create or replace function public._passport_key()
returns text language sql security definer set search_path = public, vault as $$
  select decrypted_secret from vault.decrypted_secrets where name = 'passport_key' limit 1;
$$;

-- ---------- Номер заказа YYYY-NNNN ----------
create or replace function public.next_order_number()
returns text language plpgsql security definer set search_path = public as $$
declare y int := extract(year from now())::int; n int;
begin
  insert into order_counters(year, last) values (y, 1)
  on conflict (year) do update set last = order_counters.last + 1
  returning last into n;
  return y::text || '-' || lpad(n::text, 4, '0');
end; $$;

-- ---------- RPC: создание заказа ----------
create or replace function public.create_order(p_order jsonb, p_items jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare k text := public._passport_key(); o public.orders; it jsonb;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into orders (number, type, customer_name, phone, passport_series, passport_number,
    employee_id, requires_pb, sketch_type, sketch_path, prepayment, due_date)
  values (
    next_order_number(), p_order->>'type', p_order->>'customer_name', p_order->>'phone',
    case when nullif(p_order->>'passport_series','') is not null
         then pgp_sym_encrypt(p_order->>'passport_series', k) end,
    case when nullif(p_order->>'passport_number','') is not null
         then pgp_sym_encrypt(p_order->>'passport_number', k) end,
    nullif(p_order->>'employee_id','')::uuid,
    coalesce((p_order->>'requires_pb')::boolean, false),
    nullif(p_order->>'sketch_type',''), nullif(p_order->>'sketch_path',''),
    coalesce((p_order->>'prepayment')::numeric, 0),
    nullif(p_order->>'due_date','')::date
  ) returning * into o;

  for it in select * from jsonb_array_elements(p_items) loop
    insert into order_items(order_id, name, work_type, proba, weight, price)
    values (o.id, it->>'name', it->>'work_type', it->>'proba',
            nullif(it->>'weight','')::numeric, coalesce((it->>'price')::numeric, 0));
  end loop;

  insert into order_history(order_id, status_from, status_to, employee_id)
  values (o.id, null, o.status, o.employee_id);

  return jsonb_build_object('id', o.id, 'number', o.number);
end; $$;

-- ---------- RPC: расшифровка паспорта ----------
create or replace function public.get_passport(p_order_id uuid)
returns table(series text, number text)
language plpgsql security definer set search_path = public, extensions as $$
declare k text := public._passport_key();
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  return query
    select case when o.passport_series is null then null else pgp_sym_decrypt(o.passport_series, k) end,
           case when o.passport_number is null then null else pgp_sym_decrypt(o.passport_number, k) end
    from orders o where o.id = p_order_id;
end; $$;

-- ---------- RPC: смена статуса ----------
create or replace function public.change_order_status(p_order_id uuid, p_status text, p_employee_id uuid default null)
returns void language plpgsql security definer set search_path = public as $$
declare old text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_status not in ('in_progress','ready','issued','refused') then raise exception 'invalid status'; end if;
  select status into old from orders where id = p_order_id for update;
  update orders set status = p_status where id = p_order_id;
  insert into order_history(order_id, status_from, status_to, employee_id)
  values (p_order_id, old, p_status, p_employee_id);
end; $$;

-- ---------- Права ----------
revoke all on public.orders from anon, authenticated;
grant select (id, number, type, customer_name, phone, employee_id, requires_pb, status,
              sketch_type, sketch_path, prepayment, due_date, pb_printed_at, created_at)
  on public.orders to authenticated;
grant update (customer_name, phone, employee_id, requires_pb, sketch_type, sketch_path,
              prepayment, due_date, pb_printed_at)
  on public.orders to authenticated;
revoke all on public.order_counters from anon, authenticated;

revoke execute on function public.create_order(jsonb, jsonb)          from public, anon;
revoke execute on function public.get_passport(uuid)                  from public, anon;
revoke execute on function public.change_order_status(uuid,text,uuid) from public, anon;
revoke execute on function public.next_order_number()                 from public, anon, authenticated;
revoke execute on function public._passport_key()                     from public, anon, authenticated;
grant execute on function public.create_order(jsonb, jsonb)          to authenticated;
grant execute on function public.get_passport(uuid)                  to authenticated;
grant execute on function public.change_order_status(uuid,text,uuid) to authenticated;

-- ---------- RLS ----------
alter table public.employees      enable row level security;
alter table public.orders         enable row level security;
alter table public.order_items    enable row level security;
alter table public.order_history  enable row level security;
alter table public.settings       enable row level security;
alter table public.order_counters enable row level security;

drop policy if exists employees_all   on public.employees;
drop policy if exists orders_select   on public.orders;
drop policy if exists orders_update   on public.orders;
drop policy if exists items_all       on public.order_items;
drop policy if exists history_select  on public.order_history;
drop policy if exists settings_all    on public.settings;

create policy employees_all  on public.employees     for all    to authenticated using (true) with check (true);
create policy orders_select  on public.orders        for select to authenticated using (true);
create policy orders_update  on public.orders        for update to authenticated using (true) with check (true);
create policy items_all      on public.order_items   for all    to authenticated using (true) with check (true);
create policy history_select on public.order_history for select to authenticated using (true);
create policy settings_all   on public.settings      for all    to authenticated using (true) with check (true);

-- ---------- Таблица для «пинга» (чтобы проект не засыпал) ----------
create table if not exists public.keepalive (id int primary key default 1, ts timestamptz default now());
insert into public.keepalive (id) values (1) on conflict do nothing;
alter table public.keepalive enable row level security;
drop policy if exists keepalive_read on public.keepalive;
create policy keepalive_read on public.keepalive for select to anon, authenticated using (true);
grant select on public.keepalive to anon, authenticated;

-- ---------- Начальные настройки ----------
insert into public.settings(key, value) values
  ('address',      '"г. Брянск, ул. Емлютина, 37"'),
  ('work_hours',   '"Пн–Пт 10:00–18:00"'),
  ('sms_template', '"Ваш заказ №{number} готов. Ювелирика, тел. 8 (900) 374-11-77"')
on conflict (key) do nothing;

-- ---------- Storage: приватный бакет orders ----------
insert into storage.buckets (id, name, public) values ('orders', 'orders', false)
on conflict (id) do nothing;

drop policy if exists orders_storage_select on storage.objects;
drop policy if exists orders_storage_insert on storage.objects;
drop policy if exists orders_storage_update on storage.objects;
drop policy if exists orders_storage_delete on storage.objects;
create policy orders_storage_select on storage.objects for select to authenticated using (bucket_id = 'orders');
create policy orders_storage_insert on storage.objects for insert to authenticated with check (bucket_id = 'orders');
create policy orders_storage_update on storage.objects for update to authenticated using (bucket_id = 'orders');
create policy orders_storage_delete on storage.objects for delete to authenticated using (bucket_id = 'orders');
