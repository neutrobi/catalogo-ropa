import type { MetadataRoute } from 'next';
import { DESCRIPCION_TIENDA, NOMBRE_TIENDA } from '@/lib/config';

/** Permite agregar la tienda a la pantalla de inicio y abrirla como app. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: NOMBRE_TIENDA,
    short_name: NOMBRE_TIENDA,
    description: DESCRIPCION_TIENDA,
    lang: 'es-MX',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#fafafa',
    theme_color: '#ffffff',
    icons: [
      { src: '/icon/192', sizes: '192x192', type: 'image/png' },
      { src: '/icon/512', sizes: '512x512', type: 'image/png' },
      { src: '/icon/512', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
