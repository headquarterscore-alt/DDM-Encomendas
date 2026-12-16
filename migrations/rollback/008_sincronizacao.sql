-- Reverter antes de desfazer a 007. Preservar todas as encomendas e os SMS.
begin;
set local lock_timeout = '2s';

do $restore$
declare
  source_table text;
begin
  if to_regclass('public.ddm_queue_signal') is null then return; end if;
  if obj_description('public.ddm_queue_signal'::regclass, 'pg_class') is distinct from 'DDM-Encomendas 008'
     or to_regprocedure('ddm_008.signal_queue()') is null then
    raise exception 'A tabela de sinais não pertence à migração 008.';
  end if;
  if exists (select from pg_publication_rel r join pg_publication p on p.oid=r.prpubid
             where r.prrelid='public.ddm_queue_signal'::regclass and p.pubname<>'supabase_realtime') then
    raise exception 'Outra publicação usa a tabela de sinais. Reveja as dependências antes de reverter.';
  end if;

  foreach source_table in array array['orders','order_items','station_tasks','sms_inbox'] loop
    execute format('drop trigger if exists ddm_008_signal on public.%I', source_table);
  end loop;
  drop function ddm_008.signal_queue();
  drop schema ddm_008;
  -- DROP TABLE retira apenas esta tabela da publicação. Não recriar a publicação.
  drop table public.ddm_queue_signal;
end $restore$;

notify pgrst, 'reload schema';
commit;
