-- Executar numa base de ensaio após a 006. Os dados de teste são revertidos.
begin;
create temporary table caixote_test_ids (kept uuid, removed uuid, token text, sheet_token text);
grant select on caixote_test_ids to authenticated;

do $$
declare
  token text := gen_random_uuid()::text;
  sheet_token text := gen_random_uuid()::text;
  base jsonb := jsonb_build_object('source','equipa','priority','normal','business_date',current_date,
    'scheduled_time','18:00','customer_name','TESTE CAIXOTE','customer_type','restaurante','fulfilment','recolha',
    'items','[{"category":"peixe_fresco","product":"Robalo","quantity":4,"unit":"kg"}]'::jsonb);
  sheet jsonb := jsonb_build_object('client_token',sheet_token,'contact_id',gen_random_uuid(),
    'kind','restaurante','name','TESTE CAIXOTE','day',current_date,'time','18:00',
    'drawing','data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAusB9Y9rlKMAAAAASUVORK5CYII=');
  removed_id uuid;
  kept_id uuid;
  other_id uuid;
  task_id uuid;
  task_version integer;
  result jsonb;
  existing_count bigint;
  state_value text;
begin
  if has_function_privilege('anon','public.trash_order(uuid,text,jsonb)','execute')
    or not has_function_privilege('authenticated','public.trash_order(uuid,text,jsonb)','execute')
    or has_schema_privilege('authenticated','ddm_006','usage') then
    raise exception 'Permissões incorretas'; end if;
  removed_id := (public.create_order(base||jsonb_build_object('client_token',token))->>'id')::uuid;
  kept_id := (public.create_order(base||jsonb_build_object('client_token',gen_random_uuid()))->>'id')::uuid;
  select id,version into strict task_id,task_version from public.station_tasks where order_id=removed_id;
  perform public.trash_order(removed_id);
  perform public.trash_order(removed_id);
  if (select count(*) from public.order_events where order_id=removed_id and action='trash')<>1
    or not exists(select from public.orders where id=removed_id and trashed_at is not null and status='ativa')
    or not exists(select from public.order_items where order_id=removed_id) then
    raise exception 'Remoção não preservou uma única encomenda e o seu registo'; end if;
  begin
    perform public.update_task(task_id,task_version,'{"status":"pronta"}');
    raise exception 'Preparação alterada após retirada';
  exception when raise_exception then if sqlerrm<>'Esta encomenda foi retirada.' then raise; end if; end;
  if not exists(select from public.station_tasks where id=task_id and version=task_version) then
    raise exception 'Alteração parcial das tarefas'; end if;
  begin
    perform public.change_order_status(removed_id,'cancel',null,1,'Teste');
    raise exception 'Cancelamento depois da retirada';
  exception when raise_exception then if sqlerrm<>'Esta encomenda foi retirada.' then raise; end if; end;
  begin
    perform public.create_order(base||jsonb_build_object('client_token',token));
    raise exception 'Reenvio de encomenda retirada rejeitado incorretamente';
  exception when raise_exception then if sqlerrm<>'Esta encomenda foi retirada.' then raise; end if; end;

  foreach state_value in array array['entregue','cancelada'] loop
    other_id := (public.create_order(base||jsonb_build_object('client_token',gen_random_uuid()))->>'id')::uuid;
    update public.orders set status=state_value where id=other_id;
    perform public.trash_order(other_id);
    if not exists(select from public.orders where id=other_id and status=state_value and trashed_at is not null) then
      raise exception 'Estado alterado ao arquivar %',state_value; end if;
  end loop;

  select count(*) into existing_count from public.orders;
  result := public.trash_order(p_client_token=>sheet_token,
    p_original=>jsonb_build_object('path','rpc/create_counter_sheet','payload',jsonb_build_object('payload',sheet)));
  if result<>'{"trashed":true}'::jsonb or (select count(*) from public.orders)<>existing_count then
    raise exception 'Foi criada uma encomenda ao retirar uma folha local'; end if;
  base := base||jsonb_build_object('client_token',gen_random_uuid());
  perform public.trash_order(p_client_token=>base->>'client_token',p_original=>jsonb_build_object(
    'path','rpc/create_order','payload',jsonb_build_object('payload',base||'{"shellfish_avoid":false}'::jsonb)));
  if (select count(*) from public.orders)<>existing_count then
    raise exception 'Retirar um envio inválido criou uma encomenda'; end if;
  begin
    perform public.create_counter_sheet(sheet);
    raise exception 'Folha retirada voltou a entrar';
  exception when raise_exception then if sqlerrm<>'Esta encomenda foi retirada.' then raise; end if; end;
  -- Reproduzir uma criação anterior à 006 que ficou sem resposta na PR 16.
  sheet := sheet||jsonb_build_object('client_token',gen_random_uuid());
  other_id := (public.create_counter_sheet(sheet)->>'id')::uuid;
  delete from ddm_006.creation_receipts where order_id=other_id;
  perform public.trash_order(p_client_token=>sheet->>'client_token',
    p_original=>jsonb_build_object('path','rpc/create_counter_sheet','payload',jsonb_build_object('payload',sheet)));
  if not exists(select from public.orders where id=other_id and trashed_at is not null) then
    raise exception 'Falhou a remoção da folha legada já enviada'; end if;
  insert into caixote_test_ids values(kept_id,removed_id,token,sheet_token);
end $$;

set local role authenticated;
do $$
declare ids caixote_test_ids;
begin
  select * into strict ids from caixote_test_ids;
  perform public.trash_order(p_client_token=>ids.token);
  if exists(select from public.orders where id=ids.removed)
     or exists(select from public.order_items where order_id=ids.removed)
     or exists(select from public.station_tasks where order_id=ids.removed)
     or not exists(select from public.orders where id=ids.kept)
     or not exists(select from public.order_items where order_id=ids.kept)
     or not exists(select from public.station_tasks where order_id=ids.kept) then
    raise exception 'Filtragem incorreta por encomenda'; end if;
end $$;
reset role;
rollback;
