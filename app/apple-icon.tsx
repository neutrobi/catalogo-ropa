import { ImageResponse } from 'next/og';
import { DibujoIcono } from '@/lib/icono';

export const size = { width: 180, height: 180 };
export const contentType = 'image/png';

/** Ícono al agregar la tienda a la pantalla de inicio del iPhone. */
export default function AppleIcon() {
  return new ImageResponse(<DibujoIcono lado={180} />, size);
}
