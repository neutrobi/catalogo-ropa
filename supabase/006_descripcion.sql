-- Descripción opcional de cada artículo (tela, medidas, detalles), de hasta 600 caracteres.
-- Correr en Supabase → SQL Editor antes de usar el campo en la app.

alter table public.productos
  add column if not exists descripcion text not null default '';

alter table public.productos
  drop constraint if exists productos_descripcion_largo;

alter table public.productos
  add constraint productos_descripcion_largo check (char_length(descripcion) <= 600);
