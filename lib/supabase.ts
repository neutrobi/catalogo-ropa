import { createClient } from '@supabase/supabase-js';

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!;
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

export const supabase = createClient(supabaseUrl, supabaseAnonKey);

export interface Producto {
  id: string;
  created_at: string;
  titulo: string;
  precio: number;
  categoria: 'Ropa' | 'Zapatos' | 'Accesorios';
  talla: string;
  imagen_url: string;
  vendido: boolean;
}