-- A reversão torna as encomendas arquivadas novamente visíveis, com o estado
-- original. Retirar primeiro os clientes que ainda enviam remoções pendentes.
begin;
drop function public.trash_order(uuid,text,jsonb);
drop trigger guard_removed_order on public.orders;
drop function ddm_006.guard_removed_order();
drop function public.create_order(jsonb);
alter function ddm_006.create_order(jsonb) set schema public;
drop policy tasks_in_use on public.station_tasks;
drop policy items_in_use on public.order_items;
drop policy orders_in_use on public.orders;
alter table public.orders drop column trashed_at;
drop table ddm_006.creation_receipts;
drop schema ddm_006;
notify pgrst, 'reload schema';
commit;
