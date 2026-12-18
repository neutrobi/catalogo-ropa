import { Suspense } from 'react';
import type { Metadata } from 'next';
import { cacheLife } from 'next/cache';
import { Catalogo } from '@/components/Catalogo';
import { NOMBRE_TIENDA, formatearPrecio } from '@/lib/config';

interface DatosVistaPrevia {
  titulo: string;
  precio: number;
  talla: string | null;
  /** No existe hasta correr la migración 006. */
  descripcion?: string | null;
  imagen_url: string;
}

/**
 * Lee el artículo con la llave pública (anon), igual que una clienta:
 * si está oculto o ya no se muestra, no hay vista previa y queda la de la tienda.
 */
async function obtenerVistaPrevia(id: string): Promise<DatosVistaPrevia | null> {
  'use cache';
  cacheLife('minutes');

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const llave = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !llave) return null;

  try {
    const respuesta = await fetch(
      `${url}/rest/v1/productos?select=*&id=eq.${encodeURIComponent(id)}&limit=1`,
      { headers: { apikey: llave, Authorization: `Bearer ${llave}` } }
    );
    if (!respuesta.ok) return null;
    const [fila] = (await respuesta.json()) as DatosVistaPrevia[];
    return fila ? { ...fila, precio: Number(fila.precio) } : null;
  } catch {
    return null;
  }
}

export async function generateMetadata({ params }: PageProps<'/p/[id]'>): Promise<Metadata> {
  const { id } = await params;
  const p = await obtenerVistaPrevia(id);
  if (!p) return {};

  const titulo = `${p.titulo} · ${formatearPrecio(p.precio)}`;
  const resumen = p.descripcion?.trim().replace(/\s+/g, ' ');
  const descripcion = [
    p.talla && `Talla ${p.talla}`,
    resumen && (resumen.length > 140 ? `${resumen.slice(0, 139)}…` : resumen),
    `Apártalo por WhatsApp en ${NOMBRE_TIENDA}`,
  ]
    .filter(Boolean)
    .join(' · ');
  const imagen = { url: p.imagen_url, alt: p.titulo };

  return {
    title: `${titulo} | ${NOMBRE_TIENDA}`,
    description: descripcion,
    openGraph: {
      title: titulo,
      description: descripcion,
      siteName: NOMBRE_TIENDA,
      url: `/p/${id}`,
      type: 'website',
      locale: 'es_MX',
      images: [imagen],
    },
    twitter: { card: 'summary_large_image', title: titulo, description: descripcion, images: [imagen] },
  };
}

/** Enlace directo a un artículo: muestra el catálogo con ese artículo abierto en grande. */
export default function Page({ params }: PageProps<'/p/[id]'>) {
  return (
    <Suspense fallback={<Catalogo />}>
      {params.then(({ id }) => (
        <Catalogo abrirProducto={id} />
      ))}
    </Suspense>
  );
}
