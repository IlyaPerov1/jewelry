-- Мастерские, безномерные заказы, дополнительные паспортные поля и даты.
-- Выполнить после миграций 0001–0004.

create table if not exists public.workshops (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  address text not null default '',
  created_at timestamptz not null default now()
);

insert into public.workshops(id, name, address) values
 ('11111111-1111-4111-8111-111111111111', 'Мастерская 1', 'г. Брянск, ул. Емлютина, 37'),
 ('22222222-2222-4222-8222-222222222222', 'Мастерская 2', 'г. Брянск, ул. Дуки, 63 (2 этаж)')
on conflict (id) do nothing;

alter table public.orders add column if not exists workshop_id uuid;
update public.orders set workshop_id = '11111111-1111-4111-8111-111111111111' where workshop_id is null;
alter table public.orders alter column workshop_id set default '11111111-1111-4111-8111-111111111111';
alter table public.orders alter column workshop_id set not null;
alter table public.orders add constraint orders_workshop_fk foreign key(workshop_id) references public.workshops(id);
alter table public.orders add column if not exists issued_at date;
alter table public.orders add column if not exists sealed_at date;
alter table public.orders add column if not exists passport_extra bytea;

-- Уже выданные заказы получают дату из истории статусов.
update public.orders o set issued_at = h.issued_at
from (select order_id, max(created_at)::date as issued_at from public.order_history where status_to = 'issued' group by order_id) h
where h.order_id = o.id and o.issued_at is null;

alter table public.orders drop constraint if exists orders_type_check;
alter table public.orders add constraint orders_type_check check (type in ('repair','custom','unnumbered'));
alter table public.orders alter column number drop not null;
drop index if exists public.orders_type_number_uq;
create unique index if not exists orders_workshop_type_number_uq on public.orders(workshop_id, type, number) where number is not null;

alter table public.employees add column if not exists workshop_id uuid;
update public.employees set workshop_id = '11111111-1111-4111-8111-111111111111' where workshop_id is null;
alter table public.employees alter column workshop_id set default '11111111-1111-4111-8111-111111111111';
alter table public.employees alter column workshop_id set not null;
alter table public.employees add constraint employees_workshop_fk foreign key(workshop_id) references public.workshops(id);

alter table public.settings add column if not exists workshop_id uuid;
update public.settings set workshop_id = '11111111-1111-4111-8111-111111111111' where workshop_id is null;
alter table public.settings alter column workshop_id set default '11111111-1111-4111-8111-111111111111';
alter table public.settings alter column workshop_id set not null;
alter table public.settings add constraint settings_workshop_fk foreign key(workshop_id) references public.workshops(id);
alter table public.settings drop constraint if exists settings_pkey;
alter table public.settings add constraint settings_pkey primary key(workshop_id, key);
update public.workshops set address=(select value #>> '{}' from public.settings where workshop_id='11111111-1111-4111-8111-111111111111' and key='address')
where id='11111111-1111-4111-8111-111111111111' and exists(select 1 from public.settings where workshop_id='11111111-1111-4111-8111-111111111111' and key='address');
insert into public.settings(workshop_id,key,value) values
 ('22222222-2222-4222-8222-222222222222','address','"г. Брянск, ул. Дуки, 63 (2 этаж)"'::jsonb),
 ('22222222-2222-4222-8222-222222222222','work_hours','""'::jsonb),
 ('22222222-2222-4222-8222-222222222222','sms_template','"Ваш заказ №{number} готов."'::jsonb),
 ('22222222-2222-4222-8222-222222222222','order_start_repair','1'::jsonb),
 ('22222222-2222-4222-8222-222222222222','order_start_custom','1'::jsonb)
on conflict (workshop_id,key) do nothing;

create table if not exists public.workshop_order_counters (
  workshop_id uuid not null references public.workshops(id) on delete cascade,
  type text not null check(type in ('repair','custom')),
  last int not null default 0,
  primary key(workshop_id,type)
);
alter table public.workshop_order_counters enable row level security;
revoke all on public.workshop_order_counters from anon,authenticated;
insert into public.workshop_order_counters(workshop_id,type,last)
select '11111111-1111-4111-8111-111111111111', case when id=2 then 'repair' else 'custom' end, last
from public.order_seq where id in (1,2)
on conflict (workshop_id,type) do nothing;
insert into public.workshop_order_counters(workshop_id,type,last)
values ('11111111-1111-4111-8111-111111111111','repair',0),('11111111-1111-4111-8111-111111111111','custom',0),
       ('22222222-2222-4222-8222-222222222222','repair',0),('22222222-2222-4222-8222-222222222222','custom',0)
on conflict (workshop_id,type) do nothing;

create or replace function public.orders_set_number()
returns trigger language plpgsql security definer set search_path = public as $$
declare s int := 1; n int; setting_key text;
begin
  if new.type = 'unnumbered' then new.number := null; return new; end if;
  setting_key := case when new.type='repair' then 'order_start_repair' else 'order_start_custom' end;
  begin
    select greatest(coalesce((value #>> '{}')::int,1),1) into s from settings
      where workshop_id=new.workshop_id and key=setting_key;
  exception when others then s:=1;
  end;
  s:=greatest(coalesce(s,1),1);
  insert into workshop_order_counters(workshop_id,type,last) values(new.workshop_id,new.type,s)
  on conflict(workshop_id,type) do update set last=greatest(workshop_order_counters.last+1,s)
  returning last into n;
  new.number:=lpad(n::text,6,'0');
  return new;
end; $$;
drop trigger if exists orders_number_trg on public.orders;
create trigger orders_number_trg before insert on public.orders for each row execute function public.orders_set_number();

-- Создание заказа с привязкой к выбранной мастерской.
create or replace function public.create_order(p_order jsonb,p_materials jsonb,p_works jsonb,p_comment text default null)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare k text:=public._passport_key(); o public.orders; m jsonb; w jsonb; i int:=0;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  insert into orders(workshop_id,number,type,customer_name,phone,address,division,service_code,metal_price,
    passport_series,passport_number,passport_extra,employee_id,requires_pb,sketch_type,sketch_path,prepayment,due_date,created_at,issued_at,sealed_at,status)
  values(coalesce(nullif(p_order->>'workshop_id','')::uuid,'11111111-1111-4111-8111-111111111111'::uuid),
    'pending',p_order->>'type',p_order->>'customer_name',p_order->>'phone',nullif(p_order->>'address',''),
    nullif(p_order->>'division',''),nullif(p_order->>'service_code',''),nullif(p_order->>'metal_price',''),
    case when nullif(p_order->>'passport_series','') is not null then pgp_sym_encrypt(p_order->>'passport_series',k) end,
    case when nullif(p_order->>'passport_number','') is not null then pgp_sym_encrypt(p_order->>'passport_number',k) end,
    case when p_order ? 'passport_data' then pgp_sym_encrypt((p_order->'passport_data')::text,k) end,
    nullif(p_order->>'employee_id','')::uuid,coalesce((p_order->>'requires_pb')::boolean,false),
    nullif(p_order->>'sketch_type',''),nullif(p_order->>'sketch_path',''),coalesce((p_order->>'prepayment')::numeric,0),nullif(p_order->>'due_date','')::date,
    coalesce(nullif(p_order->>'created_at','')::date::timestamptz,now()),nullif(p_order->>'issued_at','')::date,nullif(p_order->>'sealed_at','')::date,'in_progress')
  returning * into o;
  for m in select * from jsonb_array_elements(coalesce(p_materials,'[]'::jsonb)) loop
    insert into order_materials(order_id,pos,name,description,proba,weight_actual,weight_converted,stones_weight)
    values(o.id,i,coalesce(m->>'name',''),nullif(m->>'description',''),nullif(m->>'proba',''),nullif(m->>'weight_actual','')::numeric,nullif(m->>'weight_converted','')::numeric,nullif(m->>'stones_weight','')::numeric); i:=i+1;
  end loop;
  i:=0;
  for w in select * from jsonb_array_elements(coalesce(p_works,'[]'::jsonb)) loop
    insert into order_works(order_id,pos,name,proba,price_list_no,price,weight,used_weight,used_sum)
    values(o.id,i,coalesce(w->>'name',''),nullif(w->>'proba',''),nullif(w->>'price_list_no',''),coalesce(nullif(w->>'price','')::numeric,0),nullif(w->>'weight','')::numeric,nullif(w->>'used_weight','')::numeric,nullif(w->>'used_sum','')::numeric); i:=i+1;
  end loop;
  if nullif(trim(coalesce(p_comment,'')),'') is not null then insert into order_comments(order_id,text) values(o.id,trim(p_comment)); end if;
  insert into order_history(order_id,status_from,status_to,employee_id) values(o.id,null,o.status,o.employee_id);
  return jsonb_build_object('id',o.id,'number',o.number);
end; $$;
revoke execute on function public.create_order(jsonb,jsonb,jsonb,text) from public,anon;
grant execute on function public.create_order(jsonb,jsonb,jsonb,text) to authenticated;
grant select (workshop_id,issued_at,sealed_at) on public.orders to authenticated;

drop function if exists public.get_passport(uuid);
create function public.get_passport(p_order_id uuid)
returns table(series text,number text,issued_by text,department_code text,issue_date text,birth_date text,birth_place text,gender text)
language plpgsql security definer set search_path=public,extensions as $$
declare k text:=public._passport_key(); d jsonb;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  select case when o.passport_extra is null then '{}'::jsonb else pgp_sym_decrypt(o.passport_extra,k)::jsonb end into d from orders o where o.id=p_order_id;
  return query select
    (select pgp_sym_decrypt(o.passport_series,k) from orders o where o.id=p_order_id),
    (select pgp_sym_decrypt(o.passport_number,k) from orders o where o.id=p_order_id),
    d->>'issued_by',d->>'department_code',d->>'issue_date',d->>'birth_date',d->>'birth_place',d->>'gender';
end; $$;
revoke execute on function public.get_passport(uuid) from public,anon;
grant execute on function public.get_passport(uuid) to authenticated;

create or replace function public.set_passport_data(p_order_id uuid,p_data jsonb)
returns void language plpgsql security definer set search_path=public,extensions as $$
declare k text:=public._passport_key();
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  update orders set passport_extra=case when p_data is null then null else pgp_sym_encrypt(p_data::text,k) end where id=p_order_id;
end; $$;
revoke execute on function public.set_passport_data(uuid,jsonb) from public,anon;
grant execute on function public.set_passport_data(uuid,jsonb) to authenticated;

create or replace function public.set_order_meta(p_order_id uuid,p_created_at date,p_issued_at date,p_sealed_at date,p_status text)
returns void language plpgsql security definer set search_path=public as $$
declare old_status text; emp uuid;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_status is not null and p_status not in ('in_progress','ready','issued','refused') then raise exception 'invalid status'; end if;
  select status,employee_id into old_status,emp from orders where id=p_order_id for update;
  update orders set created_at=coalesce(p_created_at,created_at),issued_at=p_issued_at,sealed_at=p_sealed_at,status=coalesce(p_status,status),
    number=case when type='unnumbered' then null else number end where id=p_order_id;
  if p_status is not null and old_status is distinct from p_status then
    insert into order_history(order_id,status_from,status_to,employee_id) values(p_order_id,old_status,p_status,emp);
    if p_status='issued' and p_issued_at is null then update orders set issued_at=current_date where id=p_order_id; end if;
  end if;
end; $$;
revoke execute on function public.set_order_meta(uuid,date,date,date,text) from public,anon;
grant execute on function public.set_order_meta(uuid,date,date,date,text) to authenticated;

create or replace function public.change_order_status(p_order_id uuid,p_status text,p_employee_id uuid default null)
returns void language plpgsql security definer set search_path=public as $$
declare old text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_status not in ('in_progress','ready','issued','refused') then raise exception 'invalid status'; end if;
  select status into old from orders where id=p_order_id for update;
  update orders set status=p_status, issued_at=case when p_status='issued' then current_date else issued_at end where id=p_order_id;
  insert into order_history(order_id,status_from,status_to,employee_id) values(p_order_id,old,p_status,p_employee_id);
end; $$;
revoke execute on function public.change_order_status(uuid,text,uuid) from public,anon;
grant execute on function public.change_order_status(uuid,text,uuid) to authenticated;

create or replace function public.delete_archived_order(p_order_id uuid)
returns void language plpgsql security definer set search_path=public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from orders where id=p_order_id and status in ('issued','refused');
  if not found then raise exception 'Only archived orders can be deleted'; end if;
end; $$;
revoke execute on function public.delete_archived_order(uuid) from public,anon;
grant execute on function public.delete_archived_order(uuid) to authenticated;

alter table public.workshops enable row level security;
drop policy if exists workshops_all on public.workshops;
create policy workshops_all on public.workshops for all to authenticated using(true) with check(true);
grant select,insert,update,delete on public.workshops to authenticated;
