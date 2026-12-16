-- Após a 007. O canal da equipa recebe apenas uma revisão, nunca a encomenda.
begin;
set local lock_timeout = '2s';

do $install$
declare
  source_table text;
begin
  if not exists (select from pg_publication where pubname='supabase_realtime' and pubupdate) then
    raise exception 'A publicação supabase_realtime tem de existir e incluir UPDATE.';
  end if;

  if to_regclass('public.ddm_queue_signal') is null then
    -- Criar de raiz evita substituir objetos ou permissões de outra instalação.
    create schema ddm_008;
    revoke all on schema ddm_008 from public, anon, authenticated, service_role;
    create table public.ddm_queue_signal (
      id smallint primary key check (id=1),
      revision bigint not null
    );
    comment on table public.ddm_queue_signal is 'DDM-Encomendas 008';
    insert into public.ddm_queue_signal values (1, 0);
    alter table public.ddm_queue_signal enable row level security;
    revoke all on public.ddm_queue_signal from public, anon, authenticated, service_role;
    grant select on public.ddm_queue_signal to authenticated;
    create policy team_read_signal on public.ddm_queue_signal
      for select to authenticated using (true);

    create function ddm_008.signal_queue() returns trigger
      language plpgsql security definer set search_path = pg_catalog, pg_temp as $signal$
    begin
      -- Uma operação pode alterar várias tabelas. A marca expira no fim da
      -- transação e também é desfeita se a subtransação for revertida.
      if current_setting('ddm_008.sent', true) is distinct from '1' then
        update public.ddm_queue_signal set revision=revision+1 where id=1;
        perform set_config('ddm_008.sent', '1', true);
      end if;
      return null;
    end $signal$;
    revoke all on function ddm_008.signal_queue() from public, anon, authenticated, service_role;

    -- Só bloquear a revisão no fecho da transação, depois dos bloqueios das RPC.
    -- FOR EACH ROW evita avisos em alterações que não atingem nenhuma linha.
    foreach source_table in array array['orders','order_items','station_tasks','sms_inbox'] loop
      execute format('create constraint trigger ddm_008_signal
        after insert or update or delete on public.%I
        deferrable initially deferred for each row execute function ddm_008.signal_queue()', source_table);
    end loop;
  elsif obj_description('public.ddm_queue_signal'::regclass, 'pg_class') is distinct from 'DDM-Encomendas 008'
      or to_regprocedure('ddm_008.signal_queue()') is null then
    raise exception 'Já existe uma tabela de sinais que não pertence à migração 008.';
  end if;

  if not exists (select from pg_publication_tables where pubname='supabase_realtime'
                 and schemaname='public' and tablename='ddm_queue_signal') then
    alter publication supabase_realtime add table public.ddm_queue_signal;
  end if;
end $install$;

notify pgrst, 'reload schema';
commit;
