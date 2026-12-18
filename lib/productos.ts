import imageCompression from 'browser-image-compression';
import { supabase, type Producto } from './supabase';
import { DIAS_AGOTADO_VISIBLE, formatearPrecio, linkWhatsApp, type Categoria } from './config';

const BUCKET = 'productos';
const DIA_MS = 24 * 60 * 60 * 1000;

// Rellena valores por defecto si la base todavía no tiene las columnas nuevas.
function normalizar(fila: Partial<Producto> & Pick<Producto, 'id'>): Producto {
  const p = fila as Producto;
  const stock = typeof p.stock === 'number' ? p.stock : p.vendido ? 0 : 1;
  const imagenes = Array.isArray(p.imagenes) && p.imagenes.length > 0 ? p.imagenes : [p.imagen_url];
  return {
    ...p,
    imagenes,
    imagen_url: imagenes[0],
    precio: Number(p.precio),
    descripcion: p.descripcion ?? '',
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
export async function prepararImagen(archivo: File): Promise<File> {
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

  try {
    return await imageCompression(origen, {
      maxSizeMB: 0.25,
      maxWidthOrHeight: 1080,
      // El worker de la librería se descarga de un CDN: sin conexión se comprime en la página.
      useWebWorker: typeof navigator === 'undefined' || navigator.onLine,
      fileType: 'image/jpeg',
    });
  } catch (error) {
    // Fotos muy grandes (cámaras de 50-200 MP) o con formato raro pueden agotar la memoria del celular.
    // Segundo intento: el navegador la reduce al abrirla, que gasta mucha menos memoria.
    try {
      return await reducirConBitmap(origen);
    } catch (error2) {
      console.error('No se pudo preparar la foto', archivo.name, archivo.type, archivo.size, error, error2);
      const mb = (archivo.size / 1024 / 1024).toFixed(1);
      const motivo = [error, error2].map((e) => (e instanceof Error ? e.name : typeof e)).join('/');
      throw new Error(
        `No se pudo procesar la foto «${archivo.name}» (${archivo.type || 'formato desconocido'}, ${mb} MB; ${motivo}). ` +
          'Quítala y vuelve a elegirla; si sigue igual, tómale una captura de pantalla y sube la captura.'
      );
    }
  }
}

/** Reduce la foto a 1080 px con createImageBitmap (sin cargarla completa en memoria) y la guarda como JPEG. */
async function reducirConBitmap(archivo: Blob): Promise<File> {
  const LADO = 1080;
  // Solo las medidas: la etiqueta <img> las da sin decodificar la foto completa.
  const url = URL.createObjectURL(archivo);
  const medidas = await new Promise<{ w: number; h: number }>((ok, mal) => {
    const img = new Image();
    img.onload = () => ok({ w: img.naturalWidth, h: img.naturalHeight });
    img.onerror = () => mal(new Error('No se pudo abrir la foto'));
    img.src = url;
  }).finally(() => URL.revokeObjectURL(url));
  const escala = Math.min(1, LADO / Math.max(medidas.w, medidas.h));
  const ancho = Math.max(1, Math.round(medidas.w * escala));
  const alto = Math.max(1, Math.round(medidas.h * escala));

  const bitmap = await createImageBitmap(archivo, { resizeWidth: ancho, resizeHeight: alto, resizeQuality: 'high' });
  const lienzo = document.createElement('canvas');
  lienzo.width = ancho;
  lienzo.height = alto;
  const ctx = lienzo.getContext('2d');
  if (!ctx) throw new Error('Sin lienzo');
  ctx.fillStyle = '#ffffff'; // Fondo blanco para fotos PNG con transparencia.
  ctx.fillRect(0, 0, ancho, alto);
  ctx.drawImage(bitmap, 0, 0);
  bitmap.close();

  for (const calidad of [0.8, 0.65, 0.5]) {
    const blob = await new Promise<Blob | null>((ok) => lienzo.toBlob(ok, 'image/jpeg', calidad));
    if (blob && (blob.size <= 300 * 1024 || calidad === 0.5)) return new File([blob], 'foto.jpg', { type: 'image/jpeg' });
  }
  throw new Error('No se pudo convertir a JPEG');
}

export const MAX_FOTOS = 3;

/** Una foto del formulario: la URL de una que ya está guardada o un archivo nuevo por subir. */
export type FotoProducto = string | File;

interface DatosProducto {
  titulo: string;
  precio: number;
  categoria: Categoria;
  talla: string;
  /** Opcional; puede faltar en cambios guardados sin conexión con una versión anterior de la app. */
  descripcion?: string;
  stock: number;
  /** De 1 a 3 fotos en orden; la primera es la portada. */
  fotos: FotoProducto[];
}

export type NuevoProducto = DatosProducto & {
  /** Id elegido en el teléfono (para artículos creados sin conexión); si falta, lo asigna la base. */
  id?: string;
};
export type CambiosProducto = DatosProducto;

/** Sube los archivos nuevos y devuelve las URLs en el mismo orden, más las rutas subidas por si hay que deshacer. */
async function resolverFotos(fotos: FotoProducto[]) {
  const subidas: string[] = [];
  try {
    const urls: string[] = [];
    for (const foto of fotos.slice(0, MAX_FOTOS)) {
      if (typeof foto === 'string') {
        urls.push(foto);
      } else {
        const { ruta, url } = await subirImagen(foto);
        subidas.push(ruta);
        urls.push(url);
      }
    }
    return { urls, subidas };
  } catch (err) {
    await quitarDeStorage(subidas);
    throw err;
  }
}

async function quitarDeStorage(rutas: (string | null)[]) {
  const validas = rutas.filter((r): r is string => Boolean(r));
  if (validas.length) await supabase.storage.from(BUCKET).remove(validas);
}

export async function publicarProducto(nuevo: NuevoProducto): Promise<Producto> {
  const { urls, subidas } = await resolverFotos(nuevo.fotos);

  const { data, error } = await supabase
    .from('productos')
    .insert({
      ...(nuevo.id ? { id: nuevo.id } : {}),
      titulo: nuevo.titulo,
      precio: nuevo.precio,
      categoria: nuevo.categoria,
      talla: nuevo.talla,
      // Solo si trae texto: así publicar sigue funcionando aunque falte correr la migración 006.
      ...(nuevo.descripcion ? { descripcion: nuevo.descripcion } : {}),
      imagen_url: urls[0],
      imagenes: urls,
      stock: nuevo.stock,
      visible: true,
      vendido: false,
    })
    .select()
    .single();

  if (error) {
    // Evita dejar fotos huérfanas en Storage si falla el registro.
    await quitarDeStorage(subidas);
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

export async function actualizarProducto(original: Producto, cambios: CambiosProducto): Promise<Producto> {
  const { urls, subidas } = await resolverFotos(cambios.fotos);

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
      ...(cambios.descripcion !== undefined && cambios.descripcion !== original.descripcion
        ? { descripcion: cambios.descripcion }
        : {}),
      stock: cambios.stock,
      vendido: agotado,
      agotado_at,
      imagen_url: urls[0],
      imagenes: urls,
    })
    .eq('id', original.id)
    .select()
    .single();

  if (error) {
    await quitarDeStorage(subidas);
    throw error;
  }

  // Borra del Storage las fotos que se quitaron del artículo.
  const quitadas = original.imagenes.filter((url) => !urls.includes(url));
  await quitarDeStorage(quitadas.map(rutaDesdeUrl)).catch(() => {});
  return normalizar(data);
}

export async function registrarVenta(id: string, cantidad: number, cliente = ''): Promise<Producto> {
  const nombre = cliente.trim();
  const { data, error } = await supabase.rpc('registrar_venta', {
    p_producto_id: id,
    p_cantidad: cantidad,
    // Solo se manda si hay nombre, para que funcione también antes de correr 004_ventas_editables.sql.
    ...(nombre ? { p_cliente: nombre } : {}),
  });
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

  await quitarDeStorage(producto.imagenes.map(rutaDesdeUrl)).catch(() => {});
}
