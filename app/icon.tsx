import { ImageResponse } from 'next/og';
import { DibujoIcono } from '@/lib/icono';

const TAMANOS = [192, 512] as const;

export function generateImageMetadata() {
  return TAMANOS.map((lado) => ({
    id: String(lado),
    contentType: 'image/png',
    size: { width: lado, height: lado },
  }));
}

export default async function Icon({ id }: { id: Promise<string> }) {
  const lado = Number(await id) || 512;
  return new ImageResponse(<DibujoIcono lado={lado} />, { width: lado, height: lado });
}
