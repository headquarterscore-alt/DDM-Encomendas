-- Requer as migrações 002 a 005. Executar em transação antes de publicar a interface.
begin;

alter table public.orders add column trashed_at timestamptz;

-- Estas políticas também se aplicam a cópias anteriores da app, incluindo ao
-- histórico por contacto. Os registos, tarefas e movimentos ficam preservados.
create policy orders_in_use on public.orders as restrictive for select to authenticated
  using (trashed_at is null);
create policy items_in_use on public.order_items as restrictive for select to authenticated
  using (exists (select from public.orders o where o.id = order_items.order_id));
create policy tasks_in_use on public.station_tasks as restrictive for select to authenticated
  using (exists (select from public.orders o where o.id = station_tasks.order_id));

create schema ddm_006;
revoke all on schema ddm_006 from public, anon, authenticated, service_role;
create table ddm_006.creation_receipts (
  token text primary key,
  order_id uuid,
  removed boolean not null default false,
  check (removed or order_id is not null)
);
create index creation_receipts_by_order on ddm_006.creation_receipts(order_id)
  where order_id is not null;
revoke all on ddm_006.creation_receipts from public, anon, authenticated, service_role;

-- A 003 publica a chave no contrato JSON. A coluna do esquema original pode
-- variar conforme a instalação. Aproveitar as chaves existentes quando presentes.
do $$
begin
  if exists (select from pg_attribute where attrelid='public.orders'::regclass
             and attname='client_token' and not attisdropped) then
    execute 'insert into ddm_006.creation_receipts(token,order_id)
             select client_token::text,id from public.orders where client_token is not null';
  end if;
end $$;

-- A 005 chama public.create_order também para folhas. Serializar criação e
-- remoção com o mesmo bloqueio por chave que a 003 já usa.
alter function public.create_order(jsonb) set schema ddm_006;
create function public.create_order(payload jsonb)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  token_value text := payload->>'client_token';
  result jsonb;
  result_id uuid;
begin
  if token_value is not null then
    perform pg_advisory_xact_lock(hashtextextended(token_value,0));
    if exists (select from ddm_006.creation_receipts where token=token_value and removed) then
      raise exception 'Esta encomenda foi retirada.';
    end if;
  end if;
  result := ddm_006.create_order(payload);
  result_id := (result->>'id')::uuid;
  -- Também cobre pedidos antigos retirados por id, antes do primeiro reenvio.
  if exists (select from public.orders where id=result_id and trashed_at is not null) then
    raise exception 'Esta encomenda foi retirada.';
  end if;
  if token_value is not null then
    insert into ddm_006.creation_receipts(token,order_id) values(token_value,result_id)
      on conflict (token) do nothing;
  end if;
  return result;
end $$;
revoke all on function public.create_order(jsonb) from public,anon;
grant execute on function public.create_order(jsonb) to authenticated,service_role;

-- As RPCs de preparação e entrega da 002 bloqueiam e atualizam a linha-pai.
-- Rejeitar a escrita reverte também alterações às tarefas na mesma transação.
create function ddm_006.guard_removed_order() returns trigger language plpgsql as $$
begin
  raise exception 'Esta encomenda foi retirada.';
end $$;
create trigger guard_removed_order before update on public.orders
  for each row when (old.trashed_at is not null) execute function ddm_006.guard_removed_order();

create function public.trash_order(p_order_id uuid default null, p_client_token text default null,
                                   p_original jsonb default null)
returns jsonb language plpgsql security definer set search_path=public,pg_temp as $$
declare
  target uuid := p_order_id;
  original_payload jsonb := p_original#>'{payload,payload}';
  original_path text := p_original->>'path';
  receipt jsonb;
  already_removed boolean;
begin
  if num_nonnulls(p_order_id,p_client_token)<>1 or p_client_token='' then
    raise exception 'Selecione uma encomenda para retirar.';
  end if;
  if p_original is not null then
    if p_client_token is null or original_payload->>'client_token' is distinct from p_client_token
       or original_path is null or original_path not in ('rpc/create_order','rpc/create_counter_sheet') then
      raise exception 'A referência do pedido guardado não corresponde à encomenda.';
    end if;
    -- A 005 bloqueia o contacto antes da chave. Respeitar a mesma ordem.
    if original_path='rpc/create_counter_sheet' then
      begin
        perform pg_advisory_xact_lock(hashtextextended(((original_payload->>'contact_id')::uuid)::text,1));
      exception when invalid_text_representation then null; -- folha local que a 005 rejeitou
      end;
    end if;
  end if;
  if p_client_token is not null then
    perform pg_advisory_xact_lock(hashtextextended(p_client_token,0));
    select order_id,removed into target,already_removed
      from ddm_006.creation_receipts where token=p_client_token;
    if already_removed then return '{"trashed":true}'::jsonb; end if;
    if target is null and p_original is not null then
      -- Uma PR 16 pode ter perdido a resposta antes da instalação da 006. Usar
      -- a deduplicação da própria RPC antiga para encontrar essa encomenda. A
      -- subtransação é sempre revertida, incluindo tarefas, folhas e novos pedidos.
      -- Como em qualquer insert revertido, a sequência de referências pode avançar.
      begin
        begin
          if original_path='rpc/create_counter_sheet' then
            receipt := public.create_counter_sheet(original_payload);
          else
            receipt := ddm_006.create_order(original_payload);
          end if;
        exception when raise_exception or data_exception or integrity_constraint_violation then
          -- Um pedido antigo pode ter sido rejeitado ou ter entretanto passado
          -- do prazo. Verificar a mesma chave com dados válidos na subtransação
          -- de consulta. Apenas o recibo de uma duplicação real é aproveitado.
          receipt := ddm_006.create_order(jsonb_build_object(
            'client_token',p_client_token,'customer_name','Consulta de remoção','customer_type','particular',
            'source','equipa','priority','normal','business_date',(now() at time zone 'Europe/Lisbon')::date+1,
            'scheduled_time','12:00','fulfilment','recolha','items',jsonb_build_array(
              jsonb_build_object('category','peixe_fresco','product','Robalo','quantity',1,'unit','kg'))));
        end;
        if (receipt->>'duplicate')::boolean then target := (receipt->>'id')::uuid; end if;
        raise exception using errcode='D6001',message='Fim da consulta de duplicação';
      exception when sqlstate 'D6001' then null;
      end;
    end if;
  end if;
  if target is not null then
    update public.orders set trashed_at=clock_timestamp(), history_version=history_version+1
      where id=target and trashed_at is null;
    if found then
      insert into public.order_events(order_id,action) values(target,'trash');
    elsif not exists (select from public.orders where id=target) then
      raise exception 'Encomenda não encontrada.';
    end if;
    update ddm_006.creation_receipts set removed=true where order_id=target and not removed;
  end if;
  if p_client_token is not null then
    insert into ddm_006.creation_receipts(token,order_id,removed)
      values(p_client_token,target,true)
      on conflict (token) do nothing;
  end if;
  return '{"trashed":true}'::jsonb;
end $$;
revoke all on function public.trash_order(uuid,text,jsonb) from public,anon,service_role;
grant execute on function public.trash_order(uuid,text,jsonb) to authenticated;

notify pgrst, 'reload schema';
commit;
