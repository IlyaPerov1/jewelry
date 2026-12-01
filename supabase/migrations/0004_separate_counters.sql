-- Миграция 4: отдельные счётчики номеров для ремонта (БО-3) и изготовления (БО-10).
-- Выполнить в Supabase → SQL Editor → Run (один раз), после 0003.

-- Номер теперь уникален в пределах типа (у ремонта и изготовления номера могут совпадать)
alter table public.orders drop constraint if exists orders_number_key;
create unique index if not exists orders_type_number_uq on public.orders(type, number);

-- Настройки стартовых номеров (копируем прежнее значение)
insert into public.settings(key, value)
  select 'order_start_custom', value from public.settings where key = 'order_start'
  on conflict (key) do nothing;
insert into public.settings(key, value)
  select 'order_start_repair', value from public.settings where key = 'order_start'
  on conflict (key) do nothing;
insert into public.settings(key, value) values ('order_start_custom', '1') on conflict (key) do nothing;
insert into public.settings(key, value) values ('order_start_repair', '1') on conflict (key) do nothing;

-- Счётчик ремонта продолжает с текущего значения общего счётчика
insert into public.order_seq(id, last)
  select 2, last from public.order_seq where id = 1
  on conflict (id) do nothing;

-- Старая функция больше не расходует счётчик (номер выдаёт триггер ниже)
create or replace function public.next_order_number()
returns text language sql as $$ select 'pending'::text $$;

create or replace function public.orders_set_number()
returns trigger language plpgsql security definer set search_path = public as $$
declare s int := 1; n int; sid int; k text;
begin
  sid := case when new.type = 'repair' then 2 else 1 end;   -- 1 = изготовление, 2 = ремонт
  k   := case when new.type = 'repair' then 'order_start_repair' else 'order_start_custom' end;
  begin
    select coalesce((value #>> '{}')::int, 1) into s from settings where key = k;
  exception when others then s := 1;
  end;
  s := greatest(coalesce(s, 1), 1);
  insert into order_seq(id, last) values (sid, s)
  on conflict (id) do update set last = greatest(order_seq.last + 1, s)
  returning last into n;
  new.number := lpad(n::text, 6, '0');
  return new;
end; $$;

drop trigger if exists orders_number_trg on public.orders;
create trigger orders_number_trg before insert on public.orders
  for each row execute function public.orders_set_number();
