-- ============================================================
-- ModaShop · Solo la administradora puede administrar
--
-- Problema: las reglas anteriores daban todos los permisos a CUALQUIER usuario con sesión
-- (rol "authenticated"). Si alguien crea una cuenta en Supabase (el registro estaba abierto),
-- podía ver las ventas con los nombres de las clientas, cambiar o borrar artículos y subir archivos.
--
-- Esta migración agrega reglas RESTRICTIVAS: se suman a las que ya existen (sin borrarlas) y exigen
-- que el usuario esté en la tabla "administradoras".
--
-- ANTES DE EJECUTAR:
--   1. Revisa quién tiene cuenta: Authentication → Users. Si hay cuentas que no reconoces, bórralas.
--   2. Cambia abajo CORREO_DE_LA_ADMINISTRADORA por tu correo (el con el que entras al catálogo).
-- Ejecutar en Supabase → SQL Editor → Run. Es seguro volver a ejecutarlo.
-- ============================================================

-- 1) Lista de administradoras (no se puede leer ni cambiar desde la app)
create table if not exists public.administradoras (
  user_id uuid primary key references auth.users (id) on delete cascade,
  creada timestamptz not null default now()
);
alter table public.administradoras enable row level security;
revoke all on public.administradoras from anon, authenticated;

do $$
declare correo text := 'CORREO_DE_LA_ADMINISTRADORA';
begin
  insert into public.administradoras (user_id)
  select id from auth.users where lower(email) = lower(trim(correo))
  on conflict do nothing;
  if not exists (
    select 1 from public.administradoras a join auth.users u on u.id = a.user_id
     where lower(u.email) = lower(trim(correo))
  ) then
    raise exception 'No hay ninguna cuenta con el correo "%". Cámbialo en la línea de "correo" y vuelve a ejecutar.', correo;
  end if;
end $$;

-- 2) ¿El usuario con sesión es administradora?
create or replace function public.es_administradora()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (select 1 from public.administradoras where user_id = auth.uid());
$$;
revoke execute on function public.es_administradora() from public;
grant execute on function public.es_administradora() to anon, authenticated;

-- 3) Artículos: otra cuenta con sesión solo ve lo mismo que las clientas y no puede cambiar nada.
drop policy if exists "Solo administradora lee todo" on public.productos;
create policy "Solo administradora lee todo" on public.productos
  as restrictive for select to authenticated
  using (public.es_administradora() or (visible and (stock > 0 or agotado_at > now() - interval '3 days')));

drop policy if exists "Solo administradora crea" on public.productos;
create policy "Solo administradora crea" on public.productos
  as restrictive for insert to authenticated
  with check (public.es_administradora());

drop policy if exists "Solo administradora edita" on public.productos;
create policy "Solo administradora edita" on public.productos
  as restrictive for update to authenticated
  using (public.es_administradora()) with check (public.es_administradora());

drop policy if exists "Solo administradora borra" on public.productos;
create policy "Solo administradora borra" on public.productos
  as restrictive for delete to authenticated
  using (public.es_administradora());

-- 4) Ventas: solo la administradora (incluye registrar, reponer y cancelar, que corren con sus permisos).
drop policy if exists "Solo administradora en ventas" on public.ventas;
create policy "Solo administradora en ventas" on public.ventas
  as restrictive for all to authenticated
  using (public.es_administradora()) with check (public.es_administradora());

-- 5) Fotos del bucket "productos": cualquiera las ve (es público), solo la administradora sube, cambia o borra.
--    Las demás carpetas (buckets) no se tocan.
drop policy if exists "Solo administradora sube fotos" on storage.objects;
create policy "Solo administradora sube fotos" on storage.objects
  as restrictive for insert to authenticated
  with check (bucket_id <> 'productos' or public.es_administradora());

drop policy if exists "Solo administradora cambia fotos" on storage.objects;
create policy "Solo administradora cambia fotos" on storage.objects
  as restrictive for update to authenticated
  using (bucket_id <> 'productos' or public.es_administradora())
  with check (bucket_id <> 'productos' or public.es_administradora());

drop policy if exists "Solo administradora borra fotos" on storage.objects;
create policy "Solo administradora borra fotos" on storage.objects
  as restrictive for delete to authenticated
  using (bucket_id <> 'productos' or public.es_administradora());

-- Refresca el caché de PostgREST para que la API vea los cambios.
notify pgrst, 'reload schema';

-- Comprobación: debe mostrar tu correo.
select u.email as administradora from public.administradoras a join auth.users u on u.id = a.user_id;
