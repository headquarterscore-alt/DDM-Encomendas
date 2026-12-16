-- Apenas numa base local descartável com a 008. A sequência de referências
-- pode avançar apesar do ROLLBACK. Não é preciso abrir um canal Realtime.
begin;

do $$
declare r text;
begin
  if not exists (select from pg_publication_tables where pubname='supabase_realtime'
                 and schemaname='public' and tablename='ddm_queue_signal')
     or not (select relrowsecurity from pg_class where oid='public.ddm_queue_signal'::regclass)
     or (select array_agg(attname::text order by attnum) from pg_attribute
         where attrelid='public.ddm_queue_signal'::regclass and attnum>0 and not attisdropped)
        is distinct from array['id','revision'] then
    raise exception 'O canal deve publicar apenas o identificador fixo e a revisão protegidos por RLS.';
  end if;
  foreach r in array array['anon','authenticated','service_role'] loop
    if has_schema_privilege(r,'ddm_008','usage')
       or has_function_privilege(r,'ddm_008.signal_queue()','execute')
       or has_any_column_privilege(r,'public.ddm_queue_signal','select')<>(r='authenticated')
       or has_any_column_privilege(r,'public.ddm_queue_signal','insert,update')
       or has_table_privilege(r,'public.ddm_queue_signal','delete,truncate,trigger') then
      raise exception 'Permissões de sinal incorretas para %', r;
    end if;
  end loop;
  foreach r in array array['orders','order_items','station_tasks','sms_inbox'] loop
    if not exists (select from pg_trigger where tgrelid=('public.'||r)::regclass
                   and tgfoid='ddm_008.signal_queue()'::regprocedure
                   and tgdeferrable and tginitdeferred and tgenabled='O') then
      raise exception 'Falta o aviso diferido em %', r;
    end if;
  end loop;
end $$;

set local role anon;
do $$
begin
  perform revision from public.ddm_queue_signal;
  raise exception 'Leitura anónima permitida.';
exception when insufficient_privilege then null;
end $$;
reset role;

create temporary table signal_before as select revision from public.ddm_queue_signal where id=1;
grant select on signal_before to authenticated;
savepoint before_order;
set local role authenticated;
do $$
declare order_key uuid; task public.station_tasks; initial bigint;
begin
  select revision into strict initial from public.ddm_queue_signal where id=1;
  order_key := (public.create_order(jsonb_build_object(
    'client_token',gen_random_uuid(),'customer_name','TESTE LOCAL 008','customer_type','particular',
    'source','equipa','priority','normal','business_date',current_date+1,
    'scheduled_time','18:30','fulfilment','recolha',
    'items','[{"category":"peixe_fresco","product":"Robalo","quantity":4,"unit":"kg"},
              {"category":"barcas","product":"Barca média","quantity":1,"unit":"un",
               "barca_size":"media","meal_type":"refeicao","people":6,"budget":120}]'::jsonb
  ))->>'id')::uuid;
  select * into strict task from public.station_tasks where order_id=order_key and station='barcas';
  perform public.update_task(task.id,task.version,'{"status":"pronta","device_station":"barcas"}');
  perform public.trash_order(order_key);
  if exists (select from public.orders where id=order_key)
     or (select revision from public.ddm_queue_signal) is distinct from initial then
    raise exception 'A encomenda devia estar oculta e o aviso ainda pendente.';
  end if;
end $$;
-- Forçar os avisos pendentes antes de reverter os dados de teste.
set constraints all immediate;
do $$
begin
  if (select revision from public.ddm_queue_signal) is distinct from (select revision+1 from signal_before) then
    raise exception 'O pedido misto, preparação e remoção devem gerar uma revisão nesta transação.';
  end if;
end $$;
rollback to before_order;

do $$
begin
  if (select revision from public.ddm_queue_signal) is distinct from (select revision from signal_before) then
    raise exception 'A revisão sobreviveu à reversão da encomenda.';
  end if;
end $$;
insert into public.sms_inbox(sender_phone,message_id,restaurant_name,body,received_at)
  values ('+351900000008',gen_random_uuid()::text,'TESTE LOCAL 008','SMS fictício',now());
set constraints all immediate;
do $$
begin
  if (select revision from public.ddm_queue_signal) is distinct from (select revision+1 from signal_before) then
    raise exception 'O SMS não gerou uma revisão independente após a reversão.';
  end if;
end $$;
rollback;
