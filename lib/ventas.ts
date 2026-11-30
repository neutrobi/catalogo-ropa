import { supabase, type Venta } from './supabase';

export type Periodo = 'dia' | 'semana' | 'mes';

export async function obtenerVentas(desde: Date): Promise<Venta[]> {
  const { data, error } = await supabase
    .from('ventas')
    .select('*')
    .gte('created_at', desde.toISOString())
    .order('created_at', { ascending: false })
    .limit(10000);

  if (error) throw error;
  return (data ?? []).map(normalizarVenta);
}

// Valores por defecto si la base todavía no tiene las columnas de 004_ventas_editables.sql.
function normalizarVenta(v: Venta): Venta {
  const total = Number(v.total);
  return {
    ...v,
    precio_unitario: Number(v.precio_unitario),
    total,
    pagado: v.pagado == null ? total : Number(v.pagado),
    cliente: v.cliente?.trim() || null,
  };
}

/** Lo que falta por cobrar de una venta. */
export const pendienteDe = (v: Venta) => Math.max(0, Math.round((v.total - v.pagado) * 100) / 100);

/** Precio de lista de la venta (sin descuento). */
export const precioLista = (v: Venta) => v.cantidad * v.precio_unitario;

export interface CambiosVenta {
  cliente: string;
  total: number;
  pagado: number;
}

export async function actualizarVenta(id: number, cambios: CambiosVenta): Promise<Venta> {
  const { data, error } = await supabase
    .from('ventas')
    .update({ cliente: cambios.cliente.trim() || null, total: cambios.total, pagado: cambios.pagado })
    .eq('id', id)
    .select()
    .single();
  if (error) throw error;
  return normalizarVenta(data);
}

// ---- Clientas ----

/** id del <datalist> con los nombres sugeridos. */
export const LISTA_CLIENTAS = 'clientas-sugeridas';

/** Clave para comparar nombres sin importar mayúsculas, acentos ni espacios de más. */
export function claveNombre(nombre: string) {
  return nombre
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim();
}

/** Si el nombre ya existe escrito de otra forma, devuelve el que ya estaba; si no, el escrito (limpio). */
export function canonizarNombre(nombre: string, existentes: string[]) {
  const limpio = nombre.replace(/\s+/g, ' ').trim();
  if (!limpio) return '';
  const clave = claveNombre(limpio);
  return existentes.find((c) => claveNombre(c) === clave) ?? limpio;
}

/** Nombres de clientas de ventas anteriores, sin repetir, de la más reciente a la más antigua. */
export async function obtenerClientas(): Promise<string[]> {
  const { data, error } = await supabase
    .from('ventas')
    .select('cliente')
    .not('cliente', 'is', null)
    .order('created_at', { ascending: false })
    .limit(2000);
  if (error) throw error;

  const vistas = new Set<string>();
  const nombres: string[] = [];
  for (const { cliente } of data ?? []) {
    const nombre = String(cliente ?? '').trim();
    const clave = claveNombre(nombre);
    if (!clave || vistas.has(clave)) continue;
    vistas.add(clave);
    nombres.push(nombre);
  }
  return nombres;
}

export async function cancelarVenta(id: number) {
  const { error } = await supabase.rpc('cancelar_venta', { p_venta_id: id });
  if (error) throw error;
}

// ---- Fechas (hora local del teléfono; la semana empieza en lunes) ----

export function inicioDePeriodo(fecha: Date, periodo: Periodo) {
  const d = new Date(fecha.getFullYear(), fecha.getMonth(), fecha.getDate());
  if (periodo === 'semana') d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  if (periodo === 'mes') d.setDate(1);
  return d;
}

export function moverPeriodo(inicio: Date, periodo: Periodo, pasos: number) {
  const d = new Date(inicio);
  if (periodo === 'dia') d.setDate(d.getDate() + pasos);
  if (periodo === 'semana') d.setDate(d.getDate() + 7 * pasos);
  if (periodo === 'mes') d.setMonth(d.getMonth() + pasos);
  return d;
}

export const CANTIDAD_PERIODOS: Record<Periodo, number> = { dia: 14, semana: 8, mes: 12 };

/** Fecha desde la que hay que pedir ventas para cubrir todo el historial de cualquier periodo. */
export function inicioHistorial(ahora = new Date()) {
  const porPeriodo = (['dia', 'semana', 'mes'] as Periodo[]).map((p) =>
    moverPeriodo(inicioDePeriodo(ahora, p), p, -(CANTIDAD_PERIODOS[p] - 1))
  );
  return new Date(Math.min(...porPeriodo.map((d) => d.getTime())));
}

export interface Resumen {
  inicio: Date;
  total: number;
  /** Lo que falta por cobrar de las ventas del periodo. */
  pendiente: number;
  piezas: number;
  ventas: Venta[];
}

/** Agrupa las ventas en los últimos N periodos, del más reciente al más antiguo. */
export function agrupar(ventas: Venta[], periodo: Periodo, ahora = new Date()): Resumen[] {
  const actual = inicioDePeriodo(ahora, periodo);
  const grupos: Resumen[] = Array.from({ length: CANTIDAD_PERIODOS[periodo] }, (_, i) => ({
    inicio: moverPeriodo(actual, periodo, -i),
    total: 0,
    pendiente: 0,
    piezas: 0,
    ventas: [],
  }));
  const porClave = new Map(grupos.map((g) => [g.inicio.getTime(), g]));

  for (const v of ventas) {
    const g = porClave.get(inicioDePeriodo(new Date(v.created_at), periodo).getTime());
    if (!g) continue;
    g.total += v.total;
    g.pendiente += pendienteDe(v);
    g.piezas += v.cantidad;
    g.ventas.push(v);
  }
  return grupos;
}

const fmtDia = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });
const fmtDiaMes = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short' });
const fmtMes = new Intl.DateTimeFormat('es-MX', { month: 'long', year: 'numeric' });

export function etiquetaPeriodo(inicio: Date, periodo: Periodo) {
  if (periodo === 'dia') return fmtDia.format(inicio);
  if (periodo === 'mes') {
    const texto = fmtMes.format(inicio);
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }
  const fin = moverPeriodo(inicio, 'dia', 6);
  return `${fmtDiaMes.format(inicio)} – ${fmtDiaMes.format(fin)}`;
}

export const NOMBRE_ACTUAL: Record<Periodo, string> = { dia: 'Hoy', semana: 'Esta semana', mes: 'Este mes' };
export const NOMBRE_ANTERIOR: Record<Periodo, string> = { dia: 'ayer', semana: 'la semana pasada', mes: 'el mes pasado' };
