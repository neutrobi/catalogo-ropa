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
  if (/row-level security|permission denied/i.test(mensaje)) return 'Tu cuenta no tiene permiso para hacer este cambio.';
  if (mensaje) return mensaje;
  // Errores sin texto (p. ej. una imagen que el navegador no pudo abrir): se muestra al menos su tipo.
  console.error(porDefecto, err);
  const tipo = err instanceof Event ? `evento ${err.type}` : err && typeof err === 'object' ? err.constructor?.name : typeof err;
  return tipo ? `${porDefecto} (detalle: ${tipo})` : porDefecto;
}
