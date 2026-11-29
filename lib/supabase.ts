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
  imagen_url: string;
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
  total: number;
}
