-- =========================================================
-- Ювелирика: миграция 2 — форма заказа как на бланке БО-10
-- Выполнить целиком в Supabase → SQL Editor → Run (один раз)
-- Старые заказы сохраняются и переносятся в новую структуру.
-- =========================================================

-- ---------- Новые поля заказа ----------
alter table public.orders
  add column if not exists address      text,
  add column if not exists division     text,
  add column if not exists service_code text,
  add column if not exists metal_price  text;

-- ---------- Строки металла и камней (верхняя таблица бланка) ----------
create table if not exists public.order_materials (
  id                    uuid primary key default gen_random_uuid(),
  order_id              uuid not null references public.orders(id) on delete cascade,
  pos                   int  not null default 0,
  name                  text not null default '',
  description           text,
  proba                 text,
  weight_actual         numeric(10,2),
  weight_converted      numeric(10,2),
  stones_weight         numeric(10,2),
  issued_with_stone     numeric(10,2),
  issued_without_stone  numeric(10,2),
  metal_rest            numeric(10,2),
  used_on_item          numeric(10,2),
  losses                numeric(10,2)
);
create index if not exists order_materials_order_idx on public.order_materials(order_id);

-- ---------- Строки работ (нижняя таблица бланка) ----------
create table if not exists public.order_works (
  id             uuid primary key default gen_random_uuid(),
  order_id       uuid not null references public.orders(id) on delete cascade,
  pos            int  not null default 0,
  name           text not null default '',
  proba          text,
  price_list_no  text,
  price          numeric(12,2) not null default 0
);
create index if not exists order_works_order_idx on public.order_works(order_id);

-- ---------- Комментарии (в печатные формы не попадают) ----------
create table if not exists public.order_comments (
  id          uuid primary key default gen_random_uuid(),
  order_id    uuid not null references public.orders(id) on delete cascade,
  text        text not null,
  created_at  timestamptz not null default now()
);
create index if not exists order_comments_order_idx on public.order_comments(order_id);

-- ---------- Сквозной счётчик номеров ----------
create table if not exists public.order_seq (
  id    int primary key default 1,
  last  int not null
);
revoke all on public.order_seq from anon, authenticated;
alter table public.order_seq enable row level security;

-- ---------- Перенос старых данных ----------
insert into public.order_materials (order_id, pos, name, proba, weight_actual)
select i.order_id,
       (row_number() over (partition by i.order_id order by i.id) - 1)::int,
       i.name, i.proba, i.weight
from public.order_items i
where not exists (select 1 from public.order_materials m where m.order_id = i.order_id);

insert into public.order_works (order_id, pos, name, proba, price)
select i.order_id,
       (row_number() over (partition by i.order_id order by i.id) - 1)::int,
       coalesce(nullif(i.work_type, ''), i.name), i.proba, i.price
from public.order_items i
where not exists (select 1 from public.order_works w where w.order_id = i.order_id);

-- ---------- Настройка: с какого номера начинать счёт ----------
insert into public.settings(key, value) values ('order_start', '1') on conflict (key) do nothing;

-- ---------- Номер наряд-заказа: 6 цифр (007566, 007567, ...) ----------
create or replace function public.next_order_number()
returns text language plpgsql security definer set search_path = public as $$
declare s int := 1; n int;
begin
  begin
    select coalesce((value #>> '{}')::int, 1) into s from settings where key = 'order_start';
  exception when others then s := 1;
  end;
  s := greatest(coalesce(s, 1), 1);
  insert into order_seq(id, last) values (1, s)
  on conflict (id) do update set last = greatest(order_seq.last + 1, s)
  returning last into n;
  return lpad(n::text, 6, '0');
end; $$;

-- ---------- RPC: создание заказа ----------
drop function if exists public.create_order(jsonb, jsonb);

create or replace function public.create_order(
  p_order jsonb, p_materials jsonb, p_works jsonb, p_comment text default null
) returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare k text := public._passport_key(); o public.orders; m jsonb; w jsonb; i int := 0;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;

  insert into orders (number, type, customer_name, phone, address, division, service_code, metal_price,
    passport_series, passport_number, employee_id, requires_pb, sketch_type, sketch_path, prepayment, due_date)
  values (
    next_order_number(), p_order->>'type', p_order->>'customer_name', p_order->>'phone',
    nullif(p_order->>'address',''), nullif(p_order->>'division',''),
    nullif(p_order->>'service_code',''), nullif(p_order->>'metal_price',''),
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

  for m in select * from jsonb_array_elements(coalesce(p_materials, '[]'::jsonb)) loop
    insert into order_materials (order_id, pos, name, description, proba,
                                 weight_actual, weight_converted, stones_weight)
    values (o.id, i, coalesce(m->>'name',''), nullif(m->>'description',''), nullif(m->>'proba',''),
            nullif(m->>'weight_actual','')::numeric, nullif(m->>'weight_converted','')::numeric,
            nullif(m->>'stones_weight','')::numeric);
    i := i + 1;
  end loop;

  i := 0;
  for w in select * from jsonb_array_elements(coalesce(p_works, '[]'::jsonb)) loop
    insert into order_works (order_id, pos, name, proba, price_list_no, price)
    values (o.id, i, coalesce(w->>'name',''), nullif(w->>'proba',''), nullif(w->>'price_list_no',''),
            coalesce(nullif(w->>'price','')::numeric, 0));
    i := i + 1;
  end loop;

  if nullif(trim(coalesce(p_comment,'')), '') is not null then
    insert into order_comments(order_id, text) values (o.id, trim(p_comment));
  end if;

  insert into order_history(order_id, status_from, status_to, employee_id)
  values (o.id, null, o.status, o.employee_id);

  return jsonb_build_object('id', o.id, 'number', o.number);
end; $$;

-- ---------- RPC: редактирование заказа ----------
create or replace function public.update_order(
  p_order_id uuid, p_order jsonb, p_materials jsonb, p_works jsonb
) returns void language plpgsql security definer set search_path = public, extensions as $$
declare k text := public._passport_key(); m jsonb; w jsonb; i int := 0; keep uuid[];
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;

  update orders set
    customer_name = coalesce(nullif(p_order->>'customer_name',''), customer_name),
    phone         = coalesce(nullif(p_order->>'phone',''), phone),
    address       = nullif(p_order->>'address',''),
    division      = nullif(p_order->>'division',''),
    service_code  = nullif(p_order->>'service_code',''),
    metal_price   = nullif(p_order->>'metal_price',''),
    employee_id   = nullif(p_order->>'employee_id','')::uuid,
    requires_pb   = coalesce((p_order->>'requires_pb')::boolean, false),
    sketch_type   = coalesce(nullif(p_order->>'sketch_type',''), sketch_type),
    sketch_path   = case when p_order ? 'sketch_path' then nullif(p_order->>'sketch_path','') else sketch_path end,
    prepayment    = coalesce((p_order->>'prepayment')::numeric, 0),
    due_date      = nullif(p_order->>'due_date','')::date
  where id = p_order_id;

  if p_order ? 'passport_series' then
    update orders set
      passport_series = case when nullif(p_order->>'passport_series','') is null then null
                             else pgp_sym_encrypt(p_order->>'passport_series', k) end,
      passport_number = case when nullif(p_order->>'passport_number','') is null then null
                             else pgp_sym_encrypt(p_order->>'passport_number', k) end
    where id = p_order_id;
  end if;

  -- металл и камни: обновляем существующие строки, добавляем новые, удаляем убранные
  select coalesce(array_agg((x->>'id')::uuid), '{}') into keep
  from jsonb_array_elements(coalesce(p_materials, '[]'::jsonb)) x
  where nullif(x->>'id','') is not null;
  delete from order_materials where order_id = p_order_id and not (id = any(keep));

  for m in select * from jsonb_array_elements(coalesce(p_materials, '[]'::jsonb)) loop
    if nullif(m->>'id','') is not null then
      update order_materials set
        pos = i,
        name = coalesce(m->>'name',''),
        description = nullif(m->>'description',''),
        proba = nullif(m->>'proba',''),
        weight_actual = nullif(m->>'weight_actual','')::numeric,
        weight_converted = nullif(m->>'weight_converted','')::numeric,
        stones_weight = nullif(m->>'stones_weight','')::numeric,
        issued_with_stone    = case when m ? 'issued_with_stone'    then nullif(m->>'issued_with_stone','')::numeric    else issued_with_stone end,
        issued_without_stone = case when m ? 'issued_without_stone' then nullif(m->>'issued_without_stone','')::numeric else issued_without_stone end,
        metal_rest           = case when m ? 'metal_rest'           then nullif(m->>'metal_rest','')::numeric           else metal_rest end,
        used_on_item         = case when m ? 'used_on_item'         then nullif(m->>'used_on_item','')::numeric         else used_on_item end,
        losses               = case when m ? 'losses'               then nullif(m->>'losses','')::numeric               else losses end
      where id = (m->>'id')::uuid and order_id = p_order_id;
    else
      insert into order_materials (order_id, pos, name, description, proba,
                                   weight_actual, weight_converted, stones_weight)
      values (p_order_id, i, coalesce(m->>'name',''), nullif(m->>'description',''), nullif(m->>'proba',''),
              nullif(m->>'weight_actual','')::numeric, nullif(m->>'weight_converted','')::numeric,
              nullif(m->>'stones_weight','')::numeric);
    end if;
    i := i + 1;
  end loop;

  -- работы: просто заменяем целиком
  delete from order_works where order_id = p_order_id;
  i := 0;
  for w in select * from jsonb_array_elements(coalesce(p_works, '[]'::jsonb)) loop
    insert into order_works (order_id, pos, name, proba, price_list_no, price)
    values (p_order_id, i, coalesce(w->>'name',''), nullif(w->>'proba',''), nullif(w->>'price_list_no',''),
            coalesce(nullif(w->>'price','')::numeric, 0));
    i := i + 1;
  end loop;
end; $$;

-- ---------- RPC: «Готов» — графы «Выдано заказчику» и «Израсходовано» ----------
create or replace function public.complete_order(p_order_id uuid, p_materials jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare m jsonb; old text; emp uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;

  for m in select * from jsonb_array_elements(coalesce(p_materials, '[]'::jsonb)) loop
    update order_materials set
      issued_with_stone    = nullif(m->>'issued_with_stone','')::numeric,
      issued_without_stone = nullif(m->>'issued_without_stone','')::numeric,
      metal_rest           = nullif(m->>'metal_rest','')::numeric,
      used_on_item         = nullif(m->>'used_on_item','')::numeric,
      losses               = nullif(m->>'losses','')::numeric
    where id = (m->>'id')::uuid and order_id = p_order_id;
  end loop;

  select status, employee_id into old, emp from orders where id = p_order_id for update;
  update orders set status = 'ready' where id = p_order_id;
  insert into order_history(order_id, status_from, status_to, employee_id)
  values (p_order_id, old, 'ready', emp);
end; $$;

-- ---------- Права ----------
grant select (address, division, service_code, metal_price) on public.orders to authenticated;

revoke execute on function public.create_order(jsonb, jsonb, jsonb, text) from public, anon;
revoke execute on function public.update_order(uuid, jsonb, jsonb, jsonb) from public, anon;
revoke execute on function public.complete_order(uuid, jsonb)             from public, anon;
grant  execute on function public.create_order(jsonb, jsonb, jsonb, text) to authenticated;
grant  execute on function public.update_order(uuid, jsonb, jsonb, jsonb) to authenticated;
grant  execute on function public.complete_order(uuid, jsonb)             to authenticated;

-- ---------- RLS новых таблиц ----------
alter table public.order_materials enable row level security;
alter table public.order_works     enable row level security;
alter table public.order_comments  enable row level security;

drop policy if exists materials_all on public.order_materials;
drop policy if exists works_all     on public.order_works;
drop policy if exists comments_all  on public.order_comments;
create policy materials_all on public.order_materials for all to authenticated using (true) with check (true);
create policy works_all     on public.order_works     for all to authenticated using (true) with check (true);
create policy comments_all  on public.order_comments for all to authenticated using (true) with check (true);
