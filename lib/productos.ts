import imageCompression from 'browser-image-compression';
import { supabase, type Producto } from './supabase';
import type { Categoria } from './config';

const BUCKET = 'productos';

export async function obtenerProductos(): Promise<Producto[]> {
  const { data, error } = await supabase
    .from('productos')
    .select('*')
    .order('vendido', { ascending: true }) // Disponibles primero
    .order('created_at', { ascending: false }); // Más nuevos arriba

  if (error) throw error;
  return data ?? [];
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
}

export async function publicarProducto(nuevo: NuevoProducto): Promise<Producto> {
  const imagen = await prepararImagen(nuevo.archivo);

  const nombreBase = nuevo.archivo.name.replace(/\.[^/.]+$/, '').replace(/[^a-zA-Z0-9]/g, '');
  const ruta = `${Date.now()}-${nombreBase || 'prenda'}.jpg`;

  const { error: errorSubida } = await supabase.storage
    .from(BUCKET)
    .upload(ruta, imagen, { contentType: 'image/jpeg' });
  if (errorSubida) throw errorSubida;

  const { data: urlData } = supabase.storage.from(BUCKET).getPublicUrl(ruta);

  const { data, error } = await supabase
    .from('productos')
    .insert({
      titulo: nuevo.titulo,
      precio: nuevo.precio,
      categoria: nuevo.categoria,
      talla: nuevo.talla,
      imagen_url: urlData.publicUrl,
      vendido: false,
    })
    .select()
    .single();

  if (error) {
    // Evita dejar fotos huérfanas en Storage si falla el registro.
    await supabase.storage.from(BUCKET).remove([ruta]);
    throw error;
  }
  return data;
}

export async function cambiarVendido(id: string, vendido: boolean) {
  const { error } = await supabase.from('productos').update({ vendido }).eq('id', id);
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
