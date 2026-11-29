-- ============================================================
-- LucyShop · Inventario, visibilidad y registro de ventas
-- Ejecutar una sola vez en Supabase → SQL Editor → Run.
-- Es seguro volver a ejecutarlo (usa IF NOT EXISTS / OR REPLACE).
-- ============================================================

-- 1) Nuevas columnas en productos
alter table public.productos add column if not exists stock integer not null default 1;
alter table public.productos add column if not exists visible boolean not null default true;
alter table public.productos add column if not exists agotado_at timestamptz;

do $$ begin
  alter table public.productos add constraint productos_stock_no_negativo check (stock >= 0);
exception when duplicate_object then null; end $$;

-- Los artículos que ya estaban marcados como vendidos pasan a "agotados".
update public.productos
   set stock = 0, agotado_at = coalesce(agotado_at, now())
 where vendido = true and stock > 0;

-- 2) Las clientas (anon) solo ven artículos visibles que tienen piezas
--    o que se agotaron hace menos de 3 días (para que sepan que se vendió).
--    Política RESTRICTIVE: se suma a la política de lectura pública existente.
drop policy if exists "Clientas solo ven visibles" on public.productos;
create policy "Clientas solo ven visibles" on public.productos
  as restrictive for select to anon
  using (visible and (stock > 0 or agotado_at > now() - interval '3 days'));

-- 3) Tabla de ventas (el tipo de producto_id se copia del id de productos)
do $$
declare tipo_id text;
begin
  select format_type(atttypid, atttypmod) into tipo_id
    from pg_attribute
   where attrelid = 'public.productos'::regclass and attname = 'id';

  execute format($f$
    create table if not exists public.ventas (
      id bigint generated always as identity primary key,
      created_at timestamptz not null default now(),
      producto_id %s references public.productos(id) on delete set null,
      titulo text not null,
      categoria text,
      cantidad integer not null check (cantidad > 0),
      precio_unitario numeric(10,2) not null,
      total numeric(12,2) generated always as (cantidad * precio_unitario) stored
    )$f$, tipo_id);
end $$;

create index if not exists ventas_created_at_idx on public.ventas (created_at desc);

alter table public.ventas enable row level security;
revoke all on public.ventas from anon;
grant select, insert, update, delete on public.ventas to authenticated;

drop policy if exists "Admin gestiona ventas" on public.ventas;
create policy "Admin gestiona ventas" on public.ventas
  for all to authenticated using (true) with check (true);

-- 4) Registrar una venta: descuenta piezas y guarda la venta en un solo paso
create or replace function public.registrar_venta(p_producto_id public.productos.id%type, p_cantidad integer default 1)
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

  insert into public.ventas (producto_id, titulo, categoria, cantidad, precio_unitario)
  values (p.id, p.titulo, p.categoria, p_cantidad, p.precio);

  return p;
end $$;

-- 5) Reponer piezas (reactiva un artículo agotado)
create or replace function public.reponer_stock(p_producto_id public.productos.id%type, p_cantidad integer)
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
     set stock = stock + p_cantidad, vendido = false, agotado_at = null
   where id = p_producto_id
  returning * into p;

  if not found then
    raise exception 'Artículo no encontrado';
  end if;
  return p;
end $$;

-- 6) Cancelar una venta registrada por error: devuelve las piezas al inventario
create or replace function public.cancelar_venta(p_venta_id bigint)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare v public.ventas;
begin
  delete from public.ventas where id = p_venta_id returning * into v;
  if not found then
    raise exception 'Venta no encontrada';
  end if;

  if v.producto_id is not null then
    update public.productos
       set stock = stock + v.cantidad, vendido = false, agotado_at = null
     where id = v.producto_id;
  end if;
end $$;

revoke execute on function public.registrar_venta from public, anon;
revoke execute on function public.reponer_stock from public, anon;
revoke execute on function public.cancelar_venta from public, anon;
grant execute on function public.registrar_venta to authenticated;
grant execute on function public.reponer_stock to authenticated;
grant execute on function public.cancelar_venta to authenticated;

-- Refresca el caché de PostgREST para que la API vea los cambios.
notify pgrst, 'reload schema';
