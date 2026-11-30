-- Requer a 006. A lista de remetentes começa vazia.
begin;

create schema if not exists ddm_007;
revoke all on schema ddm_007 from public, anon, authenticated, service_role;
create table if not exists ddm_007.sms_senders (
  phone text primary key check (phone ~ '^[+][1-9][0-9]{7,14}$'),
  restaurant_name text not null check (restaurant_name ~ '[^[:space:]]' and length(restaurant_name) <= 120)
);
revoke all on ddm_007.sms_senders from public, anon, authenticated, service_role;

-- A reversão volta a guardar esta tabela no esquema privado. Ao reaplicar,
-- são recuperados os SMS pendentes, as decisões e a identidade das mensagens.
create table if not exists ddm_007.sms_inbox (
  id uuid primary key default gen_random_uuid(),
  sender_phone text not null,
  message_id text not null,
  restaurant_name text not null,
  body text not null,
  received_at timestamptz not null,
  status text not null default 'novo' check (status in ('novo','contactado','aceite','recusado')),
  order_id uuid unique,
  accepted_station text check (accepted_station in ('bancada','barcas','ambos')),
  unique (sender_phone, message_id),
  check ((status = 'aceite') = (order_id is not null) and
         (status = 'aceite') = (accepted_station is not null))
);
alter table ddm_007.sms_inbox set schema public;
-- A tabela pode vir de uma reversão da primeira versão da 007.
alter table public.sms_inbox
  add column if not exists decision_round integer not null default 0,
  add column if not exists accepted_from text check (accepted_from in ('novo','contactado')),
  add column if not exists last_undone_order_id uuid;
create index if not exists sms_inbox_pending on public.sms_inbox(received_at, id)
  where status in ('novo','contactado');
alter table public.sms_inbox enable row level security;
revoke all on public.sms_inbox from public, anon, authenticated, service_role;
grant select (id,sender_phone,restaurant_name,body,received_at,status,order_id,accepted_station,decision_round)
  on public.sms_inbox to authenticated;
create policy staff_read_sms on public.sms_inbox for select to authenticated using (true);

alter table public.orders add column sms_inbox_id uuid references public.sms_inbox(id);
create unique index orders_sms_inbox_id on public.orders(sms_inbox_id) where sms_inbox_id is not null;
-- Encomendas retiradas já estão ocultas pela 006 e não podem voltar a ser alteradas.
update public.orders o set sms_inbox_id=m.id from public.sms_inbox m
  where m.order_id=o.id and o.trashed_at is null;

create function public.receive_shop_sms(p_message_id text, p_sender text, p_text text, p_received_at timestamptz)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  sender_name text;
  normalized_phone text := regexp_replace(p_sender, '[[:space:]().-]', '', 'g');
begin
  if normalized_phone ~ '^[0-9]{9}$' then normalized_phone := '+351' || normalized_phone;
  elsif left(normalized_phone,2)='00' then normalized_phone := '+' || substr(normalized_phone,3);
  end if;
  select restaurant_name into sender_name from ddm_007.sms_senders where phone=normalized_phone;
  if not found then return '{"received":true}'::jsonb; end if;
  if p_message_id is null or p_message_id !~ '^[A-Za-z0-9._:-]{1,128}$' then
    raise exception 'O SMS precisa de uma referência válida.';
  end if;
  if p_text is null or p_text !~ '[^[:space:]]' or length(p_text)>4000 then
    raise exception 'O SMS deve conter texto e pode ter até 4000 caracteres.';
  end if;
  if p_received_at is null or not isfinite(p_received_at) then
    raise exception 'Indique a data de receção do SMS.';
  end if;
  insert into public.sms_inbox(sender_phone,message_id,restaurant_name,body,received_at)
    values(normalized_phone,p_message_id,sender_name,p_text,p_received_at)
    on conflict (sender_phone,message_id) do nothing;
  return '{"received":true}'::jsonb;
end $$;

create function public.decide_shop_sms(p_id uuid, p_action text, p_station text default 'bancada',
                                      p_day date default null, p_time time default null,
                                      p_expected_round integer default 0)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  msg public.sms_inbox%rowtype;
  target_status text;
  item jsonb := '{"product":"Pedido por SMS","quantity":1,"unit":"un"}'::jsonb;
  items jsonb := '[]'::jsonb;
  created jsonb;
begin
  target_status := case p_action when 'aceitar' then 'aceite' when 'contactar' then 'contactado'
                                when 'recusar' then 'recusado' end;
  if target_status is null then raise exception 'Escolha aceitar, contactar ou recusar.'; end if;
  select * into msg from public.sms_inbox where id=p_id for update;
  if not found then raise exception 'SMS não encontrado.'; end if;
  if msg.decision_round is distinct from p_expected_round then
    raise exception 'Este SMS já mudou. Atualiza a fila.';
  end if;
  -- O bloqueio mantém a encomenda e a decisão na mesma transação nos dois postos.
  if msg.status=target_status then
    return jsonb_build_object('status',msg.status,'order_id',msg.order_id,
                              'accepted_station',msg.accepted_station,'decision_round',msg.decision_round);
  end if;
  if msg.status in ('aceite','recusado') then raise exception 'Este SMS já foi decidido.'; end if;
  if target_status='aceite' then
    if p_station is null or p_station not in ('bancada','barcas','ambos') then
      raise exception 'Escolha Peixe-Marisco, Barcas ou ambos os postos.';
    end if;
    if p_day is not null and not isfinite(p_day) then raise exception 'Indique uma data válida.'; end if;
    if p_time = time '24:00' then raise exception 'Escolha uma hora entre 00:00 e 23:59.'; end if;
    if p_station in ('bancada','ambos') then
      items := items || jsonb_build_array(item || '{"category":"peixe_fresco"}'::jsonb);
    end if;
    if p_station in ('barcas','ambos') then
      items := items || jsonb_build_array(item || '{"category":"barcas"}'::jsonb);
    end if;
    created := public.create_order(jsonb_build_object(
      'client_token',gen_random_uuid(),'customer_name',msg.restaurant_name,'customer_type','restaurante',
      'customer_phone',msg.sender_phone,'source','cliente','priority','normal','fulfilment','recolha',
      'business_date',coalesce(p_day,(now() at time zone 'Europe/Lisbon')::date),
      'scheduled_time',coalesce(to_char(p_time,'HH24:MI'),'23:59'),'items',items));
    msg.order_id := (created->>'id')::uuid;
    update public.orders set sms_inbox_id=msg.id, notes=msg.body, counter_time_unset=(p_time is null)
      where id=msg.order_id;
    msg.accepted_station := p_station;
    msg.accepted_from := msg.status;
  end if;
  update public.sms_inbox set status=target_status, order_id=msg.order_id,
    accepted_station=msg.accepted_station, accepted_from=msg.accepted_from
    where id=p_id;
  return jsonb_build_object('status',target_status,'order_id',msg.order_id,
                            'accepted_station',msg.accepted_station,'decision_round',msg.decision_round);
end $$;

create function public.undo_shop_sms(p_id uuid, p_order_id uuid, p_expected_revision integer default 0)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  msg public.sms_inbox%rowtype;
  sale public.orders%rowtype;
begin
  select * into msg from public.sms_inbox where id=p_id for update;
  if not found then raise exception 'SMS não encontrado.'; end if;
  if p_order_id is not null and msg.status in ('novo','contactado') and msg.last_undone_order_id=p_order_id then
    return jsonb_build_object('status',msg.status,'order_id',null,'accepted_station',null,'decision_round',msg.decision_round);
  end if;
  if msg.status <> 'aceite' or msg.order_id is distinct from p_order_id then
    raise exception 'Esta aceitação já mudou. Atualiza a fila.';
  end if;

  -- update_task e change_order_status (002) bloqueiam esta mesma linha antes de agir.
  select * into sale from public.orders where id=p_order_id for update;
  if not found or sale.sms_inbox_id is distinct from p_id or sale.trashed_at is not null
     or sale.status <> 'ativa'
     or not exists (select from public.station_tasks where order_id=p_order_id)
     or exists (select from public.station_tasks where order_id=p_order_id
       and (status is distinct from 'por_iniciar' or shellfish_collected or assembly_done or cooking<>'por_cozer')) then
    raise exception 'A preparação já mudou. A aceitação não pode ser anulada.';
  end if;
  if sale.history_version is distinct from p_expected_revision then
    raise exception 'A encomenda mudou. Atualiza a fila e tenta novamente.';
  end if;
  -- Libertar a ligação única e arquivar a encomenda com as suas tarefas usando a 006.
  update public.orders set sms_inbox_id=null where id=p_order_id;
  perform public.trash_order(p_order_id=>p_order_id);
  update public.sms_inbox set status=coalesce(accepted_from,'novo'), accepted_from=null,
    order_id=null, accepted_station=null, last_undone_order_id=p_order_id, decision_round=decision_round+1
    where id=p_id returning * into msg;
  return jsonb_build_object('status',msg.status,'order_id',null,'accepted_station',null,'decision_round',msg.decision_round);
end $$;

revoke all on function public.receive_shop_sms(text,text,text,timestamptz),
  public.decide_shop_sms(uuid,text,text,date,time,integer),
  public.undo_shop_sms(uuid,uuid,integer) from public, anon, authenticated, service_role;
grant execute on function public.receive_shop_sms(text,text,text,timestamptz) to service_role;
grant execute on function public.decide_shop_sms(uuid,text,text,date,time,integer),
  public.undo_shop_sms(uuid,uuid,integer) to authenticated;
notify pgrst, 'reload schema';
commit;
