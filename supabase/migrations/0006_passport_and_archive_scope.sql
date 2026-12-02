-- Migration 6: complete passport details and restrict archive deletion to the selected workshop.
-- Apply after 0005_workshops_and_extensions.sql.

drop function if exists public.get_passport(uuid);
create function public.get_passport(p_order_id uuid)
returns table(
  series text,
  number text,
  issued_by text,
  department_code text,
  issue_date text,
  birth_date text,
  birth_place text,
  gender text,
  registration_address text,
  registration_date text
)
language plpgsql security definer set search_path = public, extensions as $$
declare
  k text := public._passport_key();
  d jsonb;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;

  select case
    when o.passport_extra is null then '{}'::jsonb
    else pgp_sym_decrypt(o.passport_extra, k)::jsonb
  end
  into d
  from public.orders o
  where o.id = p_order_id;

  return query
    select
      (select pgp_sym_decrypt(o.passport_series, k) from public.orders o where o.id = p_order_id),
      (select pgp_sym_decrypt(o.passport_number, k) from public.orders o where o.id = p_order_id),
      d->>'issued_by',
      d->>'department_code',
      d->>'issue_date',
      d->>'birth_date',
      d->>'birth_place',
      d->>'gender',
      d->>'registration_address',
      d->>'registration_date';
end;
$$;
revoke execute on function public.get_passport(uuid) from public, anon;
grant execute on function public.get_passport(uuid) to authenticated;

drop function if exists public.delete_archived_order(uuid);
create function public.delete_archived_order(p_order_id uuid, p_workshop_id uuid)
returns void
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  delete from public.orders
  where id = p_order_id
    and workshop_id = p_workshop_id
    and status in ('issued', 'refused');
  if not found then raise exception 'Only archived orders in the selected workshop can be deleted'; end if;
end;
$$;
revoke execute on function public.delete_archived_order(uuid, uuid) from public, anon;
grant execute on function public.delete_archived_order(uuid, uuid) to authenticated;

notify pgrst, 'reload schema';
