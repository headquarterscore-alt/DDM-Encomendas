-- Base de ensaio com a 007. Nenhuma destas mensagens ou encomendas fica gravada.
begin;
insert into ddm_007.sms_senders(phone,restaurant_name) values
  ('+351900000001','Restaurante SMS Teste'),('+12025550101','Restaurante SMS Dois');
create temp table sms_test_ids (msg uuid, chosen text);
grant select on sms_test_ids to authenticated;

do $$
declare r text;
begin
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_schema_privilege(r,'ddm_007','usage')
       or has_function_privilege(r,'public.receive_shop_sms(text,text,text,timestamptz)','execute')<>(r='service_role')
       or has_function_privilege(r,'public.decide_shop_sms(uuid,text,text,date,time,integer)','execute')<>(r='authenticated')
       or has_function_privilege(r,'public.undo_shop_sms(uuid,uuid,integer)','execute')<>(r='authenticated')
       or has_column_privilege(r,'public.sms_inbox','body','select')<>(r='authenticated')
       or has_column_privilege(r,'public.sms_inbox','message_id','select')
       or has_any_column_privilege(r,'public.sms_inbox','insert,update')
       or has_table_privilege(r,'public.sms_inbox','delete') then
      raise exception 'Permissões SMS incorretas para %', r;
    end if;
  end loop;
  if not (select relrowsecurity from pg_class where oid='public.sms_inbox'::regclass) then
    raise exception 'Falta a proteção por linha nos SMS.';
  end if;
end $$;
set local role anon;
do $$
begin
  begin
    perform id,sender_phone,restaurant_name,body,received_at,status from public.sms_inbox
      where status in ('novo','contactado') order by received_at asc,id asc;
    raise exception 'Leitura anónima permitida.';
  exception when insufficient_privilege then null; end;
end $$;
reset role;
set local role service_role;
do $$
declare received jsonb;
begin
  received := public.receive_shop_sms('desconhecido','+351900000099','Mensagem privada',now());
  if received <> '{"received":true}'::jsonb then raise exception 'Resposta revela a lista de remetentes.'; end if;
  received := public.receive_shop_sms('msg-1','900 000 001',E'  Preciso de peixe e de uma barca.\nObrigada!  ','2026-01-04 21:00Z');
  if received <> '{"received":true}'::jsonb then raise exception 'Resposta inesperada.'; end if;
  perform public.receive_shop_sms('msg-1','+351900000001','Ignorar alteração no reenvio',now());
  perform public.receive_shop_sms('msg-2','00351900000001',E'  Preciso de peixe e de uma barca.\nObrigada!  ',now());
  perform public.receive_shop_sms('msg-1','+1 (202) 555-0101','Só barca',now());
  perform public.receive_shop_sms('msg-3','+351900000001','Recusar',now());
  begin
    perform public.receive_shop_sms('msg-4','+351900000001','   ',now());
    raise exception 'Texto vazio recebido.';
  exception when raise_exception then if sqlerrm not like 'O SMS deve conter texto%' then raise; end if; end;
end $$;
reset role;

do $$
begin
  if exists(select from public.sms_inbox where message_id='desconhecido')
     or (select count(*) from public.sms_inbox where sender_phone in ('+351900000001','+12025550101'))<>4
     or not exists(select from public.sms_inbox where message_id='msg-1' and sender_phone='+351900000001'
                   and body=E'  Preciso de peixe e de uma barca.\nObrigada!  ' and received_at='2026-01-04 21:00Z') then
    raise exception 'Falha na filtragem, normalização ou identificação de um reenvio.';
  end if;
  insert into sms_test_ids(msg,chosen) select id,
    case when message_id='msg-3' then 'recusar' when sender_phone='+12025550101' then 'barcas'
         when message_id='msg-2' then 'bancada' else 'ambos' end
    from public.sms_inbox where sender_phone in ('+351900000001','+12025550101');
end $$;
set local role authenticated;
do $$
declare
  entry record;
  receipt jsonb;
  order_key uuid;
  task_stations text[];
  item_categories text[];
  today date := (now() at time zone 'Europe/Lisbon')::date;
  chosen_day date;
  chosen_time time;
begin
  if (select count(*) from (
      select id,sender_phone,restaurant_name,body,received_at,status from public.sms_inbox
      where status in ('novo','contactado') order by received_at asc,id asc
    ) pending join sms_test_ids t on t.msg=pending.id)<>4 then
    raise exception 'Faltam mensagens na fila de SMS recebidos.';
  end if;
  for entry in select t.msg,t.chosen,m.restaurant_name,m.body,m.sender_phone from sms_test_ids t
      join public.sms_inbox m on m.id=t.msg loop
    receipt := public.decide_shop_sms(entry.msg,'contactar');
    if receipt->>'status'<>'contactado' or receipt->>'order_id' is not null or receipt->>'accepted_station' is not null
       or receipt<>public.decide_shop_sms(entry.msg,'contactar') then
      raise exception 'Contactar não foi idempotente.'; end if;
    if entry.chosen='recusar' then
      receipt := public.decide_shop_sms(entry.msg,'recusar');
      if receipt->>'status'<>'recusado' or receipt->>'order_id' is not null
         or public.decide_shop_sms(entry.msg,'recusar')<>receipt then
        raise exception 'Recusa inválida.'; end if;
      begin
        perform public.decide_shop_sms(entry.msg,'aceitar','ambos');
        raise exception 'Foi possível aceitar uma mensagem recusada.';
      exception when raise_exception then if sqlerrm<>'Este SMS já foi decidido.' then raise; end if; end;
      if exists(select from public.orders where sms_inbox_id=entry.msg) then
        raise exception 'A recusa criou uma encomenda.'; end if;
      continue;
    end if;
    begin
      perform public.decide_shop_sms(entry.msg,'aceitar','desconhecido');
      raise exception 'Posto inválido aceite.';
    exception when raise_exception then if sqlerrm not like 'Escolha Peixe-Marisco%' then raise; end if; end;
    chosen_day := case when entry.chosen in ('ambos','barcas') then today+1 end;
    chosen_time := case when entry.chosen='ambos' then time '18:00' end;
    receipt := public.decide_shop_sms(entry.msg,'aceitar',entry.chosen,chosen_day,chosen_time);
    order_key := (receipt->>'order_id')::uuid;
    if receipt->>'status'<>'aceite' or order_key is null or receipt->>'accepted_station' is distinct from entry.chosen
       or public.decide_shop_sms(entry.msg,'aceitar','barcas',today+2,time '09:00')<>receipt
       or not exists(select from public.sms_inbox where id=entry.msg and status='aceite'
                     and order_id=order_key and accepted_station=entry.chosen)
       or not exists(select from public.orders where id=order_key and sms_inbox_id=entry.msg
                     and counter_time_unset=(chosen_time is null) and scheduled_time=coalesce(chosen_time,time '23:59')
                     and customer_type='restaurante' and customer_name=entry.restaurant_name
                     and customer_phone=entry.sender_phone and notes=entry.body
                     and business_date=coalesce(chosen_day,today)) then
      raise exception 'A aceitação não guardou a encomenda original uma única vez.';
    end if;
    select array_agg(station::text order by station::text) into task_stations
      from public.station_tasks where order_id=order_key;
    select array_agg(category::text order by category::text) into item_categories
      from public.order_items where order_id=order_key and product='Pedido por SMS'
      and budget is null and barca_size is null and people is null;
    if task_stations is distinct from (case when entry.chosen='ambos' then array['bancada','barcas'] else array[entry.chosen] end)
       or item_categories is distinct from (case entry.chosen when 'ambos' then array['barcas','peixe_fresco']
                          when 'bancada' then array['peixe_fresco'] else array['barcas'] end) then
      raise exception 'Tarefas ou artigos inválidos para %: %, %',entry.chosen,task_stations,item_categories;
    end if;
    begin
      perform public.decide_shop_sms(entry.msg,'recusar');
      raise exception 'Uma aceitação foi substituída por uma recusa.';
    exception when raise_exception then if sqlerrm<>'Este SMS já foi decidido.' then raise; end if; end;
  end loop;
end $$;
-- Restaura a decisão anterior, permite recusar depois e invalida pedidos antigos dos dois postos.
do $$
declare
  sms uuid;
  original uuid;
  second_order uuid;
  task uuid;
  task_version integer;
  revision integer;
  flag jsonb;
  receipt jsonb;
begin
  select t.msg,m.order_id into strict sms,original from sms_test_ids t join public.sms_inbox m on m.id=t.msg
    where t.chosen='ambos';
  select id,version into strict task,task_version from public.station_tasks where order_id=original and station='barcas';
  -- Um toque em Pronta, seguido de Desfazer, devolve ambos os postos ao estado inicial.
  select version into task_version from public.update_task(task,task_version,'{"status":"pronta"}');
  select version into task_version from public.update_task(task,task_version,'{"status":"por_iniciar"}');
  select history_version into strict revision from public.orders where id=original;
  begin
    perform public.undo_shop_sms(sms,original,0);
    raise exception 'Foi aceite uma anulação anterior ao toque em Pronta.';
  exception when raise_exception then if sqlerrm not like 'A encomenda mudou.%' then raise; end if; end;
  receipt := public.undo_shop_sms(sms,original,revision);
  if receipt<>jsonb_build_object('status','contactado','decision_round',1,'order_id',null,'accepted_station',null)
     or receipt<>public.undo_shop_sms(sms,original)
     or exists(select from public.orders where id=original)
     or exists(select from public.station_tasks where order_id=original)
     or exists(select from public.order_items where order_id=original) then
    raise exception 'Anulação incompleta ou repetição incorreta.';
  end if;
  begin
    perform public.update_task(task,task_version,'{"status":"pronta"}');
    raise exception 'Foi preparada uma encomenda anulada.';
  exception when raise_exception then if sqlerrm<>'Esta encomenda foi retirada.' then raise; end if; end;
  begin
    perform public.decide_shop_sms(sms,'aceitar','barcas');
    raise exception 'Uma aceitação atrasada repôs a encomenda.';
  exception when raise_exception then if sqlerrm<>'Este SMS já mudou. Atualiza a fila.' then raise; end if; end;

  receipt := public.decide_shop_sms(sms,'aceitar','bancada',p_expected_round=>1);
  second_order := (receipt->>'order_id')::uuid;
  if second_order is null or second_order=original or receipt<>public.decide_shop_sms(sms,'aceitar',p_expected_round=>1)
     or (select count(*) from public.orders where sms_inbox_id=sms)<>1 then
    raise exception 'Segunda aceitação incorreta.';
  end if;
  begin
    perform public.undo_shop_sms(sms,original);
    raise exception 'Anulação antiga alterou a nova aceitação.';
  exception when raise_exception then if sqlerrm<>'Esta aceitação já mudou. Atualiza a fila.' then raise; end if; end;
  perform public.undo_shop_sms(sms,second_order);
  receipt := public.decide_shop_sms(sms,'recusar',p_expected_round=>2);
  if receipt->>'status'<>'recusado' or exists(select from public.orders where sms_inbox_id=sms) then
    raise exception 'Recusa após a anulação incorreta.';
  end if;
  begin
    perform public.undo_shop_sms(sms,second_order);
    raise exception 'Uma anulação repetida reabriu um SMS recusado.';
  exception when raise_exception then if sqlerrm<>'Esta aceitação já mudou. Atualiza a fila.' then raise; end if; end;

  select t.msg,m.order_id into strict sms,original from sms_test_ids t join public.sms_inbox m on m.id=t.msg
    where t.chosen='barcas';
  select id,version into strict task,task_version from public.station_tasks where order_id=original;
  perform public.update_task(task,task_version,'{"status":"pronta"}');
  begin
    perform public.undo_shop_sms(sms,original);
    raise exception 'Foi anulada uma preparação iniciada.';
  exception when raise_exception then if sqlerrm not like 'A preparação já mudou.%' then raise; end if; end;
  if not exists(select from public.orders where id=original and sms_inbox_id=sms)
     or not exists(select from public.station_tasks where id=task and status='pronta') then
    raise exception 'Falha no restauro da encomenda preparada após conflito.';
  end if;
  -- Apps anteriores podem reabrir o posto mantendo um passo de marisco registado.
  for flag in select value from jsonb_array_elements(
    '[{"shellfish_collected":true},{"assembly_done":true},{"cooking":"cozido_no_posto"},{"cooking":"dispensado"}]') loop
    select version into task_version from public.station_tasks where id=task;
    select version into task_version from public.update_task(task,task_version,'{"status":"pronta"}');
    perform public.update_task(task,task_version,
      '{"status":"por_iniciar","shellfish_collected":false,"assembly_done":false,"cooking":"por_cozer"}'::jsonb || flag);
    select history_version into revision from public.orders where id=original;
    begin
      perform public.undo_shop_sms(sms,original,revision);
      raise exception 'Foi descartada uma etapa de preparação: %', flag;
    exception when raise_exception then if sqlerrm not like 'A preparação já mudou.%' then raise; end if; end;
  end loop;
end $$;
reset role;
set local role service_role;
select public.receive_shop_sms('novo-anular','+351900000001','Teste de anulação direta',now());
reset role;
set local role authenticated;
do $$
declare sms uuid; first_order uuid;
begin
  select id into strict sms from public.sms_inbox where sender_phone='+351900000001' and body='Teste de anulação direta';
  first_order := (public.decide_shop_sms(sms,'aceitar')->>'order_id')::uuid;
  if public.undo_shop_sms(sms,first_order)->>'status'<>'novo'
     or public.decide_shop_sms(sms,'recusar',p_expected_round=>1)->>'status'<>'recusado' then
    raise exception 'Falha ao anular e recusar o SMS novo.';
  end if;
end $$;
reset role;
rollback;
