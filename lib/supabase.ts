import { createClient } from '@supabase/supabase-js';
import type { Categoria } from './config';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface Producto {
  id: string;
  created_at: string;
  titulo: string;
  precio: number;
  categoria: Categoria;
  talla: string;
  /** Texto libre opcional (tela, medidas, detalles); '' si no tiene. */
  descripcion: string;
  /** Foto de portada (siempre igual a imagenes[0]). */
  imagen_url: string;
  /** De 1 a 3 fotos; la primera es la portada. */
  imagenes: string[];
  /** Se mantiene sincronizado con stock = 0 por compatibilidad. */
  vendido: boolean;
  /** Piezas disponibles. */
  stock: number;
  /** Si es false, las clientas no lo ven. */
  visible: boolean;
  /** Momento en que se vendió la última pieza. */
  agotado_at: string | null;
}

export interface Venta {
  id: number;
  created_at: string;
  producto_id: string | null;
  titulo: string;
  categoria: string | null;
  cantidad: number;
  precio_unitario: number;
  /** Lo que se cobró en total (puede ser menor a cantidad × precio si hubo descuento). */
  total: number;
  /** Lo que la clienta ya pagó; si es menor que el total, debe la diferencia. */
  pagado: number;
  /** Nombre de la clienta (opcional). */
  cliente: string | null;
}
