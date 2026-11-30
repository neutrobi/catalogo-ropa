-- Hasta 3 fotos por artículo.
-- imagen_url se conserva como la foto de portada (la primera de "imagenes"),
-- así el mensaje de WhatsApp y las vistas previas siguen funcionando igual.

alter table public.productos
  add column if not exists imagenes text[] not null default '{}';

-- Los artículos que ya existen pasan a tener su foto actual como única foto.
update public.productos
set imagenes = array[imagen_url]
where cardinality(imagenes) = 0 and imagen_url is not null;

alter table public.productos drop constraint if exists productos_max_3_imagenes;
alter table public.productos
  add constraint productos_max_3_imagenes check (cardinality(imagenes) <= 3);

notify pgrst, 'reload schema';
