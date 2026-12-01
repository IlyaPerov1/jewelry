-- Миграция 3: бланк БО-3 (ремонт). Выполнить в Supabase → SQL Editor → Run (один раз), после 0002.
alter table public.order_works
  add column if not exists weight       numeric(10,2),
  add column if not exists used_weight  numeric(10,2),
  add column if not exists used_sum     numeric(12,2);

create or replace function public.set_works(p_order_id uuid, p_works jsonb)
returns void language plpgsql security definer set search_path = public as $$
declare w jsonb; i int := 0;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from order_works where order_id = p_order_id;
  for w in select * from jsonb_array_elements(coalesce(p_works, '[]'::jsonb)) loop
    insert into order_works (order_id, pos, name, proba, price_list_no, price, weight, used_weight, used_sum)
    values (p_order_id, i, coalesce(w->>'name',''), nullif(w->>'proba',''), nullif(w->>'price_list_no',''),
            coalesce(nullif(w->>'price','')::numeric, 0),
            nullif(w->>'weight','')::numeric, nullif(w->>'used_weight','')::numeric, nullif(w->>'used_sum','')::numeric);
    i := i + 1;
  end loop;
end; $$;

revoke execute on function public.set_works(uuid, jsonb) from public, anon;
grant  execute on function public.set_works(uuid, jsonb) to authenticated;
