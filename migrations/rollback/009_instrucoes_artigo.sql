-- A app anterior pode usar a base com a 009 instalada. Não apagar desenhos recebidos.
begin;
lock table public.order_items in access exclusive mode;
do $$ begin
  if exists (select from public.order_items where instruction_drawing is not null) then
    raise exception 'Existem desenhos de artigos guardados. Preserve-os antes de remover a coluna.';
  end if;
end $$;
drop function public.create_order_with_drawings(jsonb);
alter table public.order_items drop column instruction_drawing;
notify pgrst, 'reload schema';
commit;
