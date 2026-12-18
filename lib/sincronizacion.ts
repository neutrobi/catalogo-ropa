// Cambios sin conexión: si no hay internet, cada acción de la administradora se guarda en el teléfono
// (cola en IndexedDB) y se aplica en pantalla de inmediato. Al volver la conexión se suben en orden.

import { supabase, type Producto, type Venta } from './supabase';
import { mensajeError } from './config';
import * as almacen from './almacen';
import {
  actualizarProducto,
  borrarProducto,
  cambiarVisible,
  estaAgotado,
  prepararImagen,
  publicarProducto,
  registrarVenta,
  reponerStock,
  type CambiosProducto,
  type FotoProducto,
  type NuevoProducto,
} from './productos';
import { actualizarVenta, cancelarVenta, type CambiosVenta } from './ventas';

// ---------------------------------------------------------------- Tipos

/** Foto dentro de la cola: una URL ya publicada o un archivo guardado en el teléfono (llave en "fotos"). */
type FotoGuardada = { url: string } | { archivo: string };

type DatosArticulo = Omit<NuevoProducto, 'fotos' | 'id'>;

type Operacion =
  | { tipo: 'vender'; productoId: string; cantidad: number; cliente: string }
  | { tipo: 'reponer'; productoId: string; cantidad: number }
  | { tipo: 'visible'; productoId: string; visible: boolean }
  | { tipo: 'publicar'; id: string; datos: DatosArticulo; fotos: FotoGuardada[] }
  | { tipo: 'editar'; original: Producto; datos: DatosArticulo; fotos: FotoGuardada[] }
  | { tipo: 'borrar'; producto: Producto }
  | { tipo: 'editarVenta'; ventaId: number; cambios: CambiosVenta }
  | { tipo: 'cancelarVenta'; ventaId: number };

interface Pendiente {
  n?: number;
  op: Operacion;
  /** Texto para los avisos, p. ej. "Venta de Blusa". */
  descripcion: string;
  creada: string;
}

export interface ResultadoSincronizacion {
  subidos: number;
  fallidos: { descripcion: string; mensaje: string }[];
}

/** Resultado de una acción: lo que se muestra en pantalla y si quedó guardada para subir después. */
export interface Resultado<T> {
  valor: T;
  enCola: boolean;
}

// ---------------------------------------------------------------- Conexión y conteo de pendientes

export const hayConexion = () => typeof navigator === 'undefined' || navigator.onLine;

/** Errores de red: el cambio se queda en la cola para intentarlo más tarde. */
export function esErrorDeRed(error: unknown) {
  if (!hayConexion()) return true;
  const mensaje = String((error as { message?: unknown })?.message ?? error ?? '');
  return /failed to fetch|load failed|networkerror|network request failed|fetch failed|timed? ?out/i.test(mensaje);
}

/** Sesión vencida o cerrada: tampoco se descarta el cambio; se sube cuando haya sesión. */
function esErrorDeSesion(error: unknown) {
  const e = error as { message?: unknown; status?: unknown; code?: unknown };
  const mensaje = String(e?.message ?? '');
  return e?.status === 401 || e?.code === 'PGRST301' || /jwt|not authenticated|row-level security/i.test(mensaje);
}

let pendientes = 0;
const oyentes = new Set<() => void>();

async function refrescarConteo() {
  try {
    pendientes = await almacen.contar('cola');
  } catch {
    pendientes = 0;
  }
  oyentes.forEach((avisar) => avisar());
}

/** Para useSyncExternalStore: número de cambios guardados en el teléfono. */
export const conteoPendientes = {
  suscribir(avisar: () => void) {
    oyentes.add(avisar);
    if (oyentes.size === 1) refrescarConteo();
    return () => oyentes.delete(avisar);
  },
  valor: () => pendientes,
  valorServidor: () => 0,
};

/** Para useSyncExternalStore: si el teléfono dice tener conexión. */
export const estadoConexion = {
  suscribir(avisar: () => void) {
    window.addEventListener('online', avisar);
    window.addEventListener('offline', avisar);
    return () => {
      window.removeEventListener('online', avisar);
      window.removeEventListener('offline', avisar);
    };
  },
  valor: () => navigator.onLine,
  valorServidor: () => true,
};

export async function hayPendientes() {
  try {
    return (await almacen.contar('cola')) > 0;
  } catch {
    return false;
  }
}

async function encolar(op: Operacion, descripcion: string) {
  await almacen.agregar('cola', { op, descripcion, creada: new Date().toISOString() } satisfies Pendiente);
  await refrescarConteo();
}

/**
 * Intenta hacer la acción en línea; si no hay conexión (o ya hay cambios esperando, para no
 * desordenarlos), la guarda en la cola.
 */
async function enLineaOEnCola<T>(
  enLinea: () => Promise<T>,
  enCola: () => Promise<T>
): Promise<Resultado<T>> {
  if (hayConexion() && !(await hayPendientes())) {
    try {
      return { valor: await enLinea(), enCola: false };
    } catch (error) {
      if (!esErrorDeRed(error)) throw error;
    }
  }
  return { valor: await enCola(), enCola: true };
}

// ---------------------------------------------------------------- Fotos guardadas en el teléfono

/** Objeto URL de cada foto guardada, para mostrarla y para poder volver a su llave. */
const urlsDeFotos = new Map<string, string>();
const llavesDeUrls = new Map<string, string>();

const PREFIJO_LOCAL = 'local:';

function urlDeFoto(llave: string, blob: Blob) {
  const existente = urlsDeFotos.get(llave);
  if (existente) return existente;
  const url = URL.createObjectURL(blob);
  urlsDeFotos.set(llave, url);
  llavesDeUrls.set(url, llave);
  return url;
}

/** Comprime y guarda los archivos nuevos; las URLs (fotos ya publicadas o locales) se conservan. */
async function guardarFotos(fotos: FotoProducto[]): Promise<FotoGuardada[]> {
  const resultado: FotoGuardada[] = [];
  for (const foto of fotos) {
    if (typeof foto === 'string') {
      const llave = llavesDeUrls.get(foto);
      resultado.push(llave ? { archivo: llave } : { url: foto });
    } else {
      const comprimida = await prepararImagen(foto);
      const llave = `foto-${crypto.randomUUID()}`;
      await almacen.guardar('fotos', comprimida, llave);
      urlDeFoto(llave, comprimida);
      resultado.push({ archivo: llave });
    }
  }
  return resultado;
}

/** URLs para mostrar en pantalla las fotos de la cola. */
const urlsParaMostrar = (fotos: FotoGuardada[]) =>
  fotos.map((f) => ('url' in f ? f.url : (urlsDeFotos.get(f.archivo) ?? '')));

/** Archivos listos para subir a Supabase. */
async function archivosParaSubir(fotos: FotoGuardada[]): Promise<FotoProducto[]> {
  const lista: FotoProducto[] = [];
  for (const f of fotos) {
    if ('url' in f) {
      lista.push(f.url);
      continue;
    }
    const blob = await almacen.leer<Blob>('fotos', f.archivo);
    if (!blob) throw new Error('Se perdió una foto guardada en el teléfono.');
    lista.push(new File([blob], `${f.archivo}.jpg`, { type: 'image/jpeg' }));
  }
  return lista;
}

async function borrarFotos(fotos: FotoGuardada[], salvo: FotoGuardada[] = []) {
  const conservar = new Set(salvo.flatMap((f) => ('archivo' in f ? [f.archivo] : [])));
  for (const f of fotos) {
    if ('archivo' in f && !conservar.has(f.archivo)) await almacen.borrar('fotos', f.archivo).catch(() => {});
  }
}

// ---------------------------------------------------------------- Copia local del catálogo y las ventas

/** Guarda el catálogo como se ve en pantalla (con los cambios pendientes ya aplicados). */
export async function guardarCatalogo(productos: Producto[]) {
  const persistible = productos.map((p) => {
    const imagenes = p.imagenes.map((url) => (llavesDeUrls.has(url) ? PREFIJO_LOCAL + llavesDeUrls.get(url) : url));
    return { ...p, imagenes, imagen_url: imagenes[0] };
  });
  await almacen.guardar('datos', persistible, 'productos').catch(() => {});
}

export async function catalogoGuardado(): Promise<Producto[] | null> {
  const lista = await almacen.leer<Producto[]>('datos', 'productos').catch(() => undefined);
  if (!lista) return null;
  const resultado: Producto[] = [];
  for (const p of lista) {
    const imagenes: string[] = [];
    for (const url of p.imagenes) {
      if (!url.startsWith(PREFIJO_LOCAL)) {
        imagenes.push(url);
        continue;
      }
      const llave = url.slice(PREFIJO_LOCAL.length);
      const blob = await almacen.leer<Blob>('fotos', llave).catch(() => undefined);
      if (blob) imagenes.push(urlDeFoto(llave, blob));
    }
    if (imagenes.length) resultado.push({ ...p, imagenes, imagen_url: imagenes[0] });
  }
  return resultado;
}

/** Al cerrar sesión: quita del teléfono las ventas, los nombres de clientas y la copia con artículos ocultos. */
export async function borrarDatosPrivados() {
  for (const llave of ['ventas', 'clientas', 'usuario', 'productos']) {
    await almacen.borrar('datos', llave).catch(() => {});
  }
}

export const guardarDato = (llave: string, valor: unknown) => almacen.guardar('datos', valor, llave).catch(() => {});
export const leerDato = <T>(llave: string) => almacen.leer<T>('datos', llave).catch(() => undefined);

// ---------------------------------------------------------------- Cambios en pantalla (mientras se suben)

function conVenta(p: Producto, cantidad: number): Producto {
  const stock = Math.max(0, p.stock - cantidad);
  return { ...p, stock, vendido: stock === 0, agotado_at: stock === 0 ? new Date().toISOString() : null };
}

const conReposicion = (p: Producto, cantidad: number): Producto => ({
  ...p,
  stock: p.stock + cantidad,
  vendido: false,
  agotado_at: null,
});

function conDatos(base: Producto, datos: DatosArticulo, imagenes: string[]): Producto {
  const agotado = datos.stock === 0;
  return {
    ...base,
    ...datos,
    descripcion: datos.descripcion ?? base.descripcion,
    vendido: agotado,
    agotado_at: agotado ? (estaAgotado(base) ? base.agotado_at : new Date().toISOString()) : null,
    imagenes,
    imagen_url: imagenes[0],
  };
}

const separar = ({ fotos, ...datos }: CambiosProducto): [DatosArticulo, FotoProducto[]] => [datos, fotos];

// ---------------------------------------------------------------- Acciones de la administradora

export function venderSeguro(p: Producto, cantidad: number, cliente: string) {
  return enLineaOEnCola(
    () => registrarVenta(p.id, cantidad, cliente),
    async () => {
      if (cantidad > p.stock) throw new Error('No hay suficientes piezas disponibles');
      await encolar({ tipo: 'vender', productoId: p.id, cantidad, cliente }, `Venta de ${p.titulo}`);
      return conVenta(p, cantidad);
    }
  );
}

export function reponerSeguro(p: Producto, cantidad: number) {
  return enLineaOEnCola(
    () => reponerStock(p.id, cantidad),
    async () => {
      await encolar({ tipo: 'reponer', productoId: p.id, cantidad }, `Piezas de ${p.titulo}`);
      return conReposicion(p, cantidad);
    }
  );
}

export function cambiarVisibleSeguro(p: Producto, visible: boolean) {
  return enLineaOEnCola(
    async () => {
      await cambiarVisible(p.id, visible);
      return { ...p, visible };
    },
    async () => {
      await encolar({ tipo: 'visible', productoId: p.id, visible }, `${visible ? 'Mostrar' : 'Ocultar'} ${p.titulo}`);
      return { ...p, visible };
    }
  );
}

export function publicarSeguro(nuevo: NuevoProducto) {
  return enLineaOEnCola(
    () => publicarProducto(nuevo),
    async () => {
      const id = crypto.randomUUID();
      const [datos, archivos] = separar(nuevo);
      const fotos = await guardarFotos(archivos);
      await encolar({ tipo: 'publicar', id, datos, fotos }, `Publicar ${datos.titulo}`);
      const base: Producto = {
        id,
        created_at: new Date().toISOString(),
        ...datos,
        descripcion: datos.descripcion ?? '',
        imagen_url: '',
        imagenes: [],
        vendido: false,
        visible: true,
        agotado_at: null,
      };
      return conDatos(base, datos, urlsParaMostrar(fotos));
    }
  );
}

/** Busca en la cola la publicación de un artículo creado sin conexión que aún no se sube. */
async function publicacionPendiente(id: string) {
  const cola = await almacen.todos<Pendiente>('cola');
  return cola.find((item) => item.op.tipo === 'publicar' && item.op.id === id);
}

export function editarSeguro(original: Producto, cambios: CambiosProducto) {
  return enLineaOEnCola(
    () => actualizarProducto(original, cambios),
    async () => {
      const [datos, archivos] = separar(cambios);
      const fotos = await guardarFotos(archivos);
      const pendiente = await publicacionPendiente(original.id);

      if (pendiente && pendiente.op.tipo === 'publicar') {
        // Aún no se sube: se corrige la publicación en vez de agregar otro cambio.
        await borrarFotos(pendiente.op.fotos, fotos);
        await almacen.guardar('cola', { ...pendiente, op: { ...pendiente.op, datos, fotos }, descripcion: `Publicar ${datos.titulo}` });
        await refrescarConteo();
      } else {
        await encolar({ tipo: 'editar', original, datos, fotos }, `Cambios en ${datos.titulo}`);
      }
      return conDatos(original, datos, urlsParaMostrar(fotos));
    }
  );
}

export function borrarSeguro(producto: Producto) {
  return enLineaOEnCola(
    () => borrarProducto(producto),
    async () => {
      const cola = await almacen.todos<Pendiente>('cola');
      const publicacion = cola.find((item) => item.op.tipo === 'publicar' && item.op.id === producto.id);

      if (publicacion) {
        // Nunca llegó a subirse: se quitan de la cola todos sus cambios y sus fotos.
        for (const item of cola) {
          const op = item.op;
          const esDelArticulo =
            (op.tipo === 'publicar' && op.id === producto.id) ||
            ('productoId' in op && op.productoId === producto.id) ||
            (op.tipo === 'editar' && op.original.id === producto.id);
          if (!esDelArticulo || item.n == null) continue;
          if (op.tipo === 'publicar' || op.tipo === 'editar') await borrarFotos(op.fotos);
          await almacen.borrar('cola', item.n);
        }
        await refrescarConteo();
      } else {
        await encolar({ tipo: 'borrar', producto }, `Eliminar ${producto.titulo}`);
      }
    }
  );
}

export function editarVentaSegura(venta: Venta, cambios: CambiosVenta) {
  return enLineaOEnCola(
    () => actualizarVenta(venta.id, cambios),
    async () => {
      await encolar({ tipo: 'editarVenta', ventaId: venta.id, cambios }, `Cambios en la venta de ${venta.titulo}`);
      return { ...venta, cliente: cambios.cliente.trim() || null, total: cambios.total, pagado: cambios.pagado };
    }
  );
}

export function cancelarVentaSegura(venta: Venta) {
  return enLineaOEnCola(
    () => cancelarVenta(venta.id),
    () => encolar({ tipo: 'cancelarVenta', ventaId: venta.id }, `Cancelar venta de ${venta.titulo}`)
  );
}

/** Ajusta en pantalla el artículo de una venta cancelada sin conexión (le regresan sus piezas). */
export const conVentaCancelada = (p: Producto, venta: Venta) => conReposicion(p, venta.cantidad);

// ---------------------------------------------------------------- Subir la cola

async function ejecutar(op: Operacion) {
  switch (op.tipo) {
    case 'vender':
      return registrarVenta(op.productoId, op.cantidad, op.cliente);
    case 'reponer':
      return reponerStock(op.productoId, op.cantidad);
    case 'visible':
      return cambiarVisible(op.productoId, op.visible);
    case 'publicar':
      try {
        return await publicarProducto({ ...op.datos, id: op.id, fotos: await archivosParaSubir(op.fotos) });
      } catch (error) {
        // Ya se había subido (se cortó la conexión antes de la respuesta).
        if ((error as { code?: string })?.code === '23505') return;
        throw error;
      }
    case 'editar':
      return actualizarProducto(op.original, { ...op.datos, fotos: await archivosParaSubir(op.fotos) });
    case 'borrar':
      return borrarProducto(op.producto);
    case 'editarVenta':
      return actualizarVenta(op.ventaId, op.cambios);
    case 'cancelarVenta':
      return cancelarVenta(op.ventaId);
  }
}

let enCurso: Promise<ResultadoSincronizacion> | null = null;

/** Sube en orden los cambios guardados. Se detiene si se corta la conexión; los rechazados se reportan. */
export function sincronizar(): Promise<ResultadoSincronizacion> {
  if (enCurso) return enCurso;
  enCurso = (async () => {
    const resultado: ResultadoSincronizacion = { subidos: 0, fallidos: [] };
    if (!hayConexion() || !(await hayPendientes())) return resultado;

    // También renueva la sesión si se venció mientras no había conexión.
    const { data } = await supabase.auth.getSession();
    if (!data.session) return resultado;

    const cola = (await almacen.todos<Pendiente>('cola')).sort((a, b) => (a.n ?? 0) - (b.n ?? 0));
    for (const item of cola) {
      try {
        await ejecutar(item.op);
        resultado.subidos++;
      } catch (error) {
        if (esErrorDeRed(error) || esErrorDeSesion(error)) break;
        resultado.fallidos.push({ descripcion: item.descripcion, mensaje: mensajeError(error, 'Error desconocido') });
      }
      if (item.n != null) await almacen.borrar('cola', item.n);
      if (item.op.tipo === 'publicar' || item.op.tipo === 'editar') await borrarFotos(item.op.fotos);
      await refrescarConteo();
    }
    return resultado;
  })().finally(() => {
    enCurso = null;
  });
  return enCurso;
}
