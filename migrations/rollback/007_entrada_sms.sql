-- Suspende a receção e a triagem. A lista autorizada, as decisões e o texto
-- dos SMS ficam privados e são recuperados ao reaplicar a 007.
begin;
drop function public.receive_shop_sms(text,text,text,timestamptz);
drop function public.decide_shop_sms(uuid,text,text,date,time,integer);
drop function public.undo_shop_sms(uuid,uuid,integer);
alter table public.orders drop column sms_inbox_id;
drop policy staff_read_sms on public.sms_inbox;
revoke select (id,sender_phone,restaurant_name,body,received_at,status,order_id,accepted_station,decision_round)
  on public.sms_inbox from authenticated;
alter table public.sms_inbox set schema ddm_007;
notify pgrst, 'reload schema';
commit;
