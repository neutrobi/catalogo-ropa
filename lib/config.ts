export const NOMBRE_TIENDA = process.env.NEXT_PUBLIC_STORE_NAME?.trim() || 'Catálogo';

export const DESCRIPCION_TIENDA =
  'Ropa, zapatos y accesorios con novedades cada día. Elige tu favorito y apártalo directo por WhatsApp.';

export const WHATSAPP_NUMBER = (process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '').replace(/\D/g, '');

export const CATEGORIAS = ['Ropa', 'Zapatos', 'Accesorios'] as const;
export type Categoria = (typeof CATEGORIAS)[number];

/** Días que un artículo agotado sigue visible para las clientas (igual que en la política SQL). */
export const DIAS_AGOTADO_VISIBLE = 3;

const formatoPrecio = new Intl.NumberFormat('es-MX', {
  style: 'currency',
  currency: 'MXN',
  minimumFractionDigits: 0,
  maximumFractionDigits: 2,
});

export function formatearPrecio(valor: number) {
  return formatoPrecio.format(valor);
}

export function linkWhatsApp(mensaje: string) {
  return `https://wa.me/${WHATSAPP_NUMBER}?text=${encodeURIComponent(mensaje)}`;
}

export function mensajeError(err: unknown, porDefecto: string) {
  const mensaje =
    err && typeof err === 'object' && 'message' in err ? String((err as { message: unknown }).message) : '';

  if (/invalid login credentials/i.test(mensaje)) return 'Correo o contraseña incorrectos.';
  if (/email not confirmed/i.test(mensaje)) return 'Este correo aún no está confirmado.';
  if (/failed to fetch|network/i.test(mensaje)) return 'Sin conexión. Revisa tu internet e intenta de nuevo.';
  return mensaje || porDefecto;
}
