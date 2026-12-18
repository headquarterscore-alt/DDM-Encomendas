-- Os clientes antigos continuam a chamar create_order sem desenhos.
begin;

alter table public.order_items add column instruction_drawing text;

create function public.create_order_with_drawings(payload jsonb)
returns jsonb language plpgsql security definer set search_path = pg_catalog, pg_temp as $$
declare
  items jsonb := payload->'items';
  item jsonb;
  drawing text;
  png bytea;
  clean_items jsonb;
  drawings text[];
  products text[];
  result jsonb;
  created_id uuid;
  positions integer[];
  distinct_positions integer;
  stored_products text[];
begin
  if nullif(btrim(payload->>'client_token'),'') is null then
    raise exception 'Falta a referência da encomenda.';
  end if;
  if jsonb_typeof(items) is distinct from 'array' then
    raise exception 'Envie os artigos da encomenda como uma lista.';
  end if;
  if jsonb_array_length(items) not between 1 and 50 then
    raise exception 'A encomenda deve ter entre 1 e 50 artigos.';
  end if;
  for item in select value from jsonb_array_elements(items) loop
    if jsonb_typeof(item) <> 'object' then
      raise exception 'Verifique os artigos da encomenda.';
    end if;
    if not (item ? 'instruction_drawing') then continue; end if;
    drawing := item->>'instruction_drawing';
    if jsonb_typeof(item->'instruction_drawing') <> 'string'
       or length(drawing) > 120000
       or drawing !~ '^data:image/png;base64,iVBORw0KGgo[A-Za-z0-9+/]+={0,2}\Z' then
      raise exception 'O desenho do artigo deve ser um PNG com até 120000 caracteres.';
    end if;
    -- Verificar o cabeçalho PNG, o primeiro bloco IHDR e o fim IEND.
    png := decode(split_part(drawing,',',2), 'base64');
    if substr(png,1,16) <> decode('89504e470d0a1a0a0000000d49484452','hex')
       or substr(png,length(png)-11) <> decode('0000000049454e44ae426082','hex') then
      raise exception 'O desenho do artigo não é um PNG válido.';
    end if;
  end loop;

  -- Manter um lugar por artigo, incluindo os que não têm desenho.
  select jsonb_agg(i - 'instruction_drawing' order by n),
         array_agg(i->>'instruction_drawing' order by n),
         array_agg(btrim(i->>'product') order by n)
    into clean_items, drawings, products
    from jsonb_array_elements(items) with ordinality as entries(i,n);
  result := public.create_order(jsonb_set(payload,'{items}',clean_items));
  if (result->>'duplicate')::boolean then return result; end if;
  created_id := (result->>'id')::uuid;

  -- A posição pode começar em 0 ou 1. Um produto pode surgir várias vezes.
  select array_agg(oi.position order by oi.position), count(distinct oi.position),
         array_agg(btrim(oi.product) order by oi.position)
    into positions, distinct_positions, stored_products
    from public.order_items oi where oi.order_id = created_id;
  if distinct_positions <> cardinality(products) or stored_products is distinct from products then
    raise exception 'Não foi possível associar os desenhos aos artigos. A encomenda não foi guardada.';
  end if;
  update public.order_items oi set instruction_drawing = src.image
    from unnest(positions,drawings) as src(pos,image)
    where oi.order_id = created_id and oi.position = src.pos and src.image is not null;
  return result;
exception when data_exception then
  raise exception 'Verifique os dados da encomenda e os desenhos dos artigos.';
end $$;

revoke all on function public.create_order_with_drawings(jsonb) from public, anon;
grant execute on function public.create_order_with_drawings(jsonb) to authenticated, service_role;
notify pgrst, 'reload schema';
commit;
