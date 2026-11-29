import imageCompression from 'browser-image-compression';
import { supabase, type Producto } from './supabase';
import { DIAS_AGOTADO_VISIBLE, formatearPrecio, linkWhatsApp, type Categoria } from './config';

const BUCKET = 'productos';
const DIA_MS = 24 * 60 * 60 * 1000;

// Rellena valores por defecto si la base todavía no tiene las columnas nuevas.
function normalizar(fila: Partial<Producto> & Pick<Producto, 'id'>): Producto {
  const p = fila as Producto;
  const stock = typeof p.stock === 'number' ? p.stock : p.vendido ? 0 : 1;
  return {
    ...p,
    precio: Number(p.precio),
    stock,
    visible: p.visible ?? true,
    agotado_at: p.agotado_at ?? null,
    vendido: stock === 0,
  };
}

export const estaAgotado = (p: Producto) => p.stock <= 0;

/** Enlace de WhatsApp con el mensaje prellenado para apartar el artículo. */
export function linkApartar(p: Producto) {
  const lineas = [
    '¡Hola! Me interesa este artículo de tu catálogo:',
    '',
    `*${p.titulo}*`,
    p.talla ? `Talla: ${p.talla}` : null,
    `Precio: ${formatearPrecio(p.precio)}`,
    '',
    p.imagen_url,
  ];
  return linkWhatsApp(lineas.filter((l) => l !== null).join('\n'));
}

/** Fecha en que un artículo agotado deja de mostrarse a las clientas. */
export function fechaOcultamiento(p: Producto): Date | null {
  if (!estaAgotado(p) || !p.agotado_at) return null;
  return new Date(new Date(p.agotado_at).getTime() + DIAS_AGOTADO_VISIBLE * DIA_MS);
}

/** Lo mismo que aplica la política RLS para clientas, para mostrarlo en el panel. */
export function visibleParaClientas(p: Producto, ahora = Date.now()) {
  if (!p.visible) return false;
  if (!estaAgotado(p)) return true;
  const limite = fechaOcultamiento(p);
  return limite ? limite.getTime() > ahora : false;
}

// Disponibles primero, luego agotados y al final los ocultos; dentro, los más nuevos arriba.
function ordenar(lista: Producto[]) {
  const rango = (p: Producto) => (!p.visible ? 2 : estaAgotado(p) ? 1 : 0);
  return [...lista].sort((a, b) => rango(a) - rango(b) || b.created_at.localeCompare(a.created_at));
}

export async function obtenerProductos(): Promise<Producto[]> {
  const { data, error } = await supabase
    .from('productos')
    .select('*')
    .order('created_at', { ascending: false });

  if (error) throw error;
  return ordenar((data ?? []).map(normalizar));
}

export function reordenar(lista: Producto[]) {
  return ordenar(lista);
}

function esHeic(archivo: File) {
  return (
    archivo.type === 'image/heic' ||
    archivo.type === 'image/heif' ||
    /\.(heic|heif)$/i.test(archivo.name)
  );
}

// Convierte HEIC/HEIF de iPhone a JPEG y comprime a ~250 KB / 1080px.
async function prepararImagen(archivo: File): Promise<File> {
  let origen = archivo;

  if (esHeic(archivo)) {
    try {
      const heic2any = (await import('heic2any')).default;
      const convertido = await heic2any({ blob: archivo, toType: 'image/jpeg', quality: 0.85 });
      const blob = Array.isArray(convertido) ? convertido[0] : convertido;
      origen = new File([blob], archivo.name.replace(/\.(heic|heif)$/i, '.jpg'), { type: 'image/jpeg' });
    } catch {
      // Algunos archivos .HEIC en realidad ya son JPEG/PNG: los comprimimos directo.
      if (!/^image\/(jpeg|png|webp)$/.test(archivo.type)) {
        throw new Error(
          'Esta foto HEIC no es compatible con este navegador. Expórtala como JPG o activa "Más compatible" en la cámara del iPhone.'
        );
      }
    }
  }

  return imageCompression(origen, {
    maxSizeMB: 0.25,
    maxWidthOrHeight: 1080,
    useWebWorker: true,
    fileType: 'image/jpeg',
  });
}

export interface NuevoProducto {
  archivo: File;
  titulo: string;
  precio: number;
  categoria: Categoria;
  talla: string;
  stock: number;
}

export async function publicarProducto(nuevo: NuevoProducto): Promise<Producto> {
  const { ruta, url } = await subirImagen(nuevo.archivo);

  const { data, error } = await supabase
    .from('productos')
    .insert({
      titulo: nuevo.titulo,
      precio: nuevo.precio,
      categoria: nuevo.categoria,
      talla: nuevo.talla,
      imagen_url: url,
      stock: nuevo.stock,
      visible: true,
      vendido: false,
    })
    .select()
    .single();

  if (error) {
    // Evita dejar fotos huérfanas en Storage si falla el registro.
    await supabase.storage.from(BUCKET).remove([ruta]);
    throw error;
  }
  return normalizar(data);
}

async function subirImagen(archivo: File) {
  const imagen = await prepararImagen(archivo);
  const nombreBase = archivo.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9]/g, '');
  const ruta = `${Date.now()}-${nombreBase || 'prenda'}.jpg`;

  const { error } = await supabase.storage.from(BUCKET).upload(ruta, imagen, { contentType: 'image/jpeg' });
  if (error) throw error;

  return { ruta, url: supabase.storage.from(BUCKET).getPublicUrl(ruta).data.publicUrl };
}

export interface CambiosProducto {
  titulo: string;
  precio: number;
  categoria: Categoria;
  talla: string;
  stock: number;
  /** Foto nueva (opcional). */
  archivo?: File | null;
}

export async function actualizarProducto(original: Producto, cambios: CambiosProducto): Promise<Producto> {
  const nueva = cambios.archivo ? await subirImagen(cambios.archivo) : null;

  // Si cambia de "con piezas" a "sin piezas" se marca la fecha en que se agotó, y al revés se limpia.
  const agotado = cambios.stock === 0;
  const agotado_at = agotado ? (estaAgotado(original) ? original.agotado_at : new Date().toISOString()) : null;

  const { data, error } = await supabase
    .from('productos')
    .update({
      titulo: cambios.titulo,
      precio: cambios.precio,
      categoria: cambios.categoria,
      talla: cambios.talla,
      stock: cambios.stock,
      vendido: agotado,
      agotado_at,
      ...(nueva ? { imagen_url: nueva.url } : {}),
    })
    .eq('id', original.id)
    .select()
    .single();

  if (error) {
    if (nueva) await supabase.storage.from(BUCKET).remove([nueva.ruta]);
    throw error;
  }

  // La foto anterior ya no se usa.
  if (nueva) {
    const anterior = rutaDesdeUrl(original.imagen_url);
    if (anterior) await supabase.storage.from(BUCKET).remove([anterior]);
  }
  return normalizar(data);
}

export async function registrarVenta(id: string, cantidad: number): Promise<Producto> {
  const { data, error } = await supabase.rpc('registrar_venta', { p_producto_id: id, p_cantidad: cantidad });
  if (error) throw error;
  return normalizar(data);
}

export async function reponerStock(id: string, cantidad: number): Promise<Producto> {
  const { data, error } = await supabase.rpc('reponer_stock', { p_producto_id: id, p_cantidad: cantidad });
  if (error) throw error;
  return normalizar(data);
}

export async function cambiarVisible(id: string, visible: boolean) {
  const { error } = await supabase.from('productos').update({ visible }).eq('id', id);
  if (error) throw error;
}

function rutaDesdeUrl(url: string) {
  const marca = `/object/public/${BUCKET}/`;
  const i = url.indexOf(marca);
  return i === -1 ? null : decodeURIComponent(url.slice(i + marca.length).split('?')[0]);
}

export async function borrarProducto(producto: Producto) {
  const { error } = await supabase.from('productos').delete().eq('id', producto.id);
  if (error) throw error;

  const ruta = rutaDesdeUrl(producto.imagen_url);
  if (ruta) await supabase.storage.from(BUCKET).remove([ruta]);
}
