-- ============================================================
-- ModaShop · Ventas editables: clienta, descuentos y pagos parciales
-- Ejecutar una sola vez en Supabase → SQL Editor → Run.
-- Es seguro volver a ejecutarlo.
-- ============================================================

-- 1) Nombre de la clienta (opcional)
alter table public.ventas add column if not exists cliente text;

-- 2) "total" deja de calcularse solo (cantidad × precio) para poder aplicar descuentos.
--    Las ventas que ya existen conservan su total.
do $$ begin
  if exists (
    select 1 from information_schema.columns
     where table_schema = 'public' and table_name = 'ventas'
       and column_name = 'total' and is_generated = 'ALWAYS'
  ) then
    alter table public.ventas alter column total drop expression;
  end if;
end $$;
update public.ventas set total = cantidad * precio_unitario where total is null;
alter table public.ventas alter column total set not null;

-- 3) Cuánto ha pagado la clienta. Las ventas anteriores se toman como pagadas completas.
alter table public.ventas add column if not exists pagado numeric(12,2);
update public.ventas set pagado = total where pagado is null;
alter table public.ventas alter column pagado set not null;

alter table public.ventas drop constraint if exists ventas_montos_validos;
alter table public.ventas add constraint ventas_montos_validos
  check (total >= 0 and pagado >= 0 and pagado <= total);

-- 4) registrar_venta ahora recibe el nombre de la clienta (opcional)
--    y guarda el total y lo pagado (al registrar se considera pagada completa).
drop function if exists public.registrar_venta(public.productos.id%type, integer);

create or replace function public.registrar_venta(
  p_producto_id public.productos.id%type,
  p_cantidad integer default 1,
  p_cliente text default null
)
returns public.productos
language plpgsql
security invoker
set search_path = public
as $$
declare p public.productos;
begin
  if p_cantidad is null or p_cantidad < 1 then
    raise exception 'Cantidad inválida';
  end if;

  update public.productos
     set stock = stock - p_cantidad,
         vendido = (stock - p_cantidad = 0),
         agotado_at = case when stock - p_cantidad = 0 then now() else null end
   where id = p_producto_id and stock >= p_cantidad
  returning * into p;

  if not found then
    raise exception 'No hay suficientes piezas disponibles';
  end if;

  insert into public.ventas (producto_id, titulo, categoria, cantidad, precio_unitario, total, pagado, cliente)
  values (p.id, p.titulo, p.categoria, p_cantidad, p.precio,
          p_cantidad * p.precio, p_cantidad * p.precio, nullif(trim(p_cliente), ''));

  return p;
end $$;

revoke execute on function public.registrar_venta from public, anon;
grant execute on function public.registrar_venta to authenticated;

-- Refresca el caché de PostgREST para que la API vea los cambios.
notify pgrst, 'reload schema';
