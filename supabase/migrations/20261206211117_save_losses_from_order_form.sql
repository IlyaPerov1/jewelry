-- Persist losses entered in the order form, including newly added material rows.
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
  v_pb_decision text;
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
    v_pb_decision := case
      when p_order ? 'pb_decision' then coalesce(nullif(p_order->>'pb_decision',''), 'none')
      when coalesce((p_order->>'requires_pb')::boolean, false) then 'required'
      else 'none'
    end;
    if v_pb_decision not in ('none', 'required', 'refused') then raise exception 'INVALID_PB_DECISION'; end if;

    update public.order_materials m
      set losses = nullif(i.item->>'losses','')::numeric
      from jsonb_array_elements(coalesce(p_materials,'[]'::jsonb)) with ordinality as i(item,pos)
      where m.order_id = (v_result->>'id')::uuid and m.pos = i.pos - 1;

    update public.orders set pb_decision = v_pb_decision, requires_pb = (v_pb_decision = 'required')
      where id = (v_result->>'id')::uuid;
    update public.orders set create_request_id = p_request_id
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
  v_pb_decision text;
begin
  if auth.uid() is null then raise exception 'not authenticated'; end if;
  if p_request_id is null then raise exception 'REQUEST_ID_REQUIRED'; end if;
  select revision, type into v_revision, v_type from public.orders
    where id = p_order_id and workshop_id = p_workshop_id for update;
  if not found then raise exception 'ORDER_NOT_FOUND'; end if;
  select result_revision into v_saved from public.order_mutation_requests
    where request_id = p_request_id and order_id = p_order_id and operation = 'save';
  if found then return v_saved; end if;
  if v_revision <> p_expected_revision then
    raise exception using message = 'ORDER_CONFLICT', errcode = '40001';
  end if;

  perform set_config('yuvelirika.versioned_order_write', 'on', true);
  perform public.update_order(p_order_id, p_order, p_materials, p_works);

  update public.order_materials m
    set losses = nullif(i.item->>'losses','')::numeric
    from jsonb_array_elements(coalesce(p_materials,'[]'::jsonb)) with ordinality as i(item,pos)
    where m.order_id = p_order_id and m.pos = i.pos - 1;

  if p_order ? 'pb_decision' or p_order ? 'requires_pb' then
    v_pb_decision := case
      when p_order ? 'pb_decision' then coalesce(nullif(p_order->>'pb_decision',''), 'none')
      when coalesce((p_order->>'requires_pb')::boolean, false) then 'required'
      else 'none'
    end;
    if v_pb_decision not in ('none', 'required', 'refused') then raise exception 'INVALID_PB_DECISION'; end if;
    update public.orders set pb_decision = v_pb_decision, requires_pb = (v_pb_decision = 'required')
      where id = p_order_id and workshop_id = p_workshop_id;
  end if;
  if p_order ? 'passport_data' then perform public.set_passport_data(p_order_id, p_order->'passport_data'); end if;
  if p_order ? 'created_at' or p_order ? 'issued_at' or p_order ? 'sealed_at' or p_order ? 'status' then
    perform public.set_order_meta(
      p_order_id,
      nullif(p_order->>'created_at','')::date,
      nullif(p_order->>'issued_at','')::date,
      nullif(p_order->>'sealed_at','')::date,
      nullif(p_order->>'status','')
    );
  end if;
  if v_type = 'repair' then perform public.set_works(p_order_id, p_works); end if;

  update public.orders set revision = revision + 1
    where id = p_order_id and workshop_id = p_workshop_id returning revision into v_saved;
  insert into public.order_mutation_requests(request_id, order_id, operation, result_revision)
    values (p_request_id, p_order_id, 'save', v_saved);
  return v_saved;
end;
$$;
revoke execute on function public.save_order_v2(uuid,uuid,integer,uuid,jsonb,jsonb,jsonb) from public, anon;
grant execute on function public.save_order_v2(uuid,uuid,integer,uuid,jsonb,jsonb,jsonb) to authenticated;

notify pgrst, 'reload schema';
