'use client';

import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Lock, LogOut, MessageCircle, Plus, RefreshCw, ShoppingBag, X } from 'lucide-react';
import { supabase, type Producto } from '@/lib/supabase';
import { CATEGORIAS, NOMBRE_TIENDA, linkWhatsApp, type Categoria } from '@/lib/config';
import { borrarProducto, cambiarVendido, obtenerProductos } from '@/lib/productos';
import { Avisos, useAvisos } from '@/components/Avisos';
import { PanelLogin } from '@/components/PanelLogin';
import { FormularioProducto } from '@/components/FormularioProducto';
import { TarjetaProducto } from '@/components/TarjetaProducto';

type Filtro = 'Todo' | Categoria;

export default function CatalogoPage() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('Todo');
  const [user, setUser] = useState<User | null>(null);
  const [panel, setPanel] = useState<'login' | 'nuevo' | null>(null);
  const { avisos, avisar, cerrar } = useAvisos();

  function cargar() {
    return obtenerProductos()
      .then((lista) => {
        setProductos(lista);
        setErrorCarga(false);
      })
      .catch(() => setErrorCarga(true))
      .finally(() => setCargando(false));
  }

  useEffect(() => {
    obtenerProductos()
      .then(setProductos)
      .catch(() => setErrorCarga(true))
      .finally(() => setCargando(false));
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_evento, sesion) => setUser(sesion?.user ?? null));
    return () => data.subscription.unsubscribe();
  }, []);

  function reintentar() {
    setCargando(true);
    cargar();
  }

  async function salir() {
    await supabase.auth.signOut();
    setPanel(null);
    avisar('exito', 'Sesión cerrada');
  }

  function alPublicar(producto: Producto) {
    setProductos((actuales) => [producto, ...actuales]);
    setPanel(null);
    setFiltro('Todo');
    avisar('exito', 'Artículo publicado');
  }

  async function alternarVendido(producto: Producto) {
    const vendido = !producto.vendido;
    const aplicar = (valor: boolean) =>
      setProductos((actuales) => actuales.map((p) => (p.id === producto.id ? { ...p, vendido: valor } : p)));

    aplicar(vendido);
    try {
      await cambiarVendido(producto.id, vendido);
      avisar('exito', vendido ? 'Marcado como vendido' : 'Disponible de nuevo');
    } catch {
      aplicar(producto.vendido);
      avisar('error', 'No se pudo actualizar. Revisa tu conexión.');
    }
  }

  async function eliminar(producto: Producto) {
    try {
      await borrarProducto(producto);
      setProductos((actuales) => actuales.filter((p) => p.id !== producto.id));
      avisar('exito', 'Artículo eliminado');
    } catch {
      avisar('error', 'No se pudo eliminar. Intenta de nuevo.');
    }
  }

  const esAdmin = Boolean(user);
  const disponibles = productos.filter((p) => !p.vendido).length;
  const visibles = productos.filter((p) => filtro === 'Todo' || p.categoria === filtro);
  const contar = (f: Filtro) => (f === 'Todo' ? productos.length : productos.filter((p) => p.categoria === f).length);

  return (
    <div className="flex min-h-screen flex-col bg-neutral-50 text-neutral-900">
      <header className="sticky top-0 z-30 border-b border-neutral-200/70 bg-white/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-3 px-4 pb-2 pt-3">
          <div className="min-w-0">
            <h1 className="truncate text-lg font-semibold tracking-tight">{NOMBRE_TIENDA}</h1>
            <p className="text-xs text-neutral-500">
              {esAdmin && <span className="font-medium text-neutral-700">Modo administradora · </span>}
              {cargando
                ? 'Cargando artículos…'
                : `${disponibles} ${disponibles === 1 ? 'artículo disponible' : 'artículos disponibles'}`}
            </p>
          </div>

          {esAdmin ? (
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                onClick={() => setPanel(panel === 'nuevo' ? null : 'nuevo')}
                className="inline-flex h-9 items-center gap-1.5 rounded-full bg-neutral-900 px-3.5 text-xs font-medium text-white transition hover:bg-neutral-800 active:scale-[0.98]"
              >
                {panel === 'nuevo' ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                {panel === 'nuevo' ? 'Cerrar' : 'Nuevo'}
              </button>
              <button
                onClick={salir}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
                aria-label="Cerrar sesión"
                title="Cerrar sesión"
              >
                <LogOut className="h-4 w-4" />
              </button>
            </div>
          ) : (
            <button
              onClick={() => setPanel(panel === 'login' ? null : 'login')}
              className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-neutral-300 transition hover:bg-neutral-100 hover:text-neutral-600"
              aria-label="Acceso administradora"
            >
              <Lock className="h-4 w-4" />
            </button>
          )}
        </div>

        <nav className="no-scrollbar mx-auto flex max-w-5xl gap-2 overflow-x-auto px-4 pb-3 pt-1" aria-label="Categorías">
          {(['Todo', ...CATEGORIAS] as Filtro[]).map((cat) => (
            <button
              key={cat}
              onClick={() => setFiltro(cat)}
              aria-pressed={filtro === cat}
              className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-xs font-medium transition ${
                filtro === cat
                  ? 'bg-neutral-900 text-white'
                  : 'border border-neutral-200 bg-white text-neutral-600 hover:border-neutral-300'
              }`}
            >
              {cat}
              {!cargando && (
                <span className={filtro === cat ? 'text-white/60' : 'text-neutral-400'}>{contar(cat)}</span>
              )}
            </button>
          ))}
        </nav>
      </header>

      {panel === 'login' && !esAdmin && <PanelLogin onCerrar={() => setPanel(null)} />}
      {panel === 'nuevo' && esAdmin && (
        <FormularioProducto onPublicado={alPublicar} onCerrar={() => setPanel(null)} />
      )}

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-5">
        {cargando ? (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4" aria-hidden>
            {Array.from({ length: 6 }).map((_, i) => (
              <div key={i} className="animate-pulse">
                <div className="aspect-[3/4] rounded-2xl bg-neutral-200/70" />
                <div className="mt-3 h-3 w-3/4 rounded bg-neutral-200/70" />
                <div className="mt-2 h-3.5 w-1/3 rounded bg-neutral-200/70" />
              </div>
            ))}
          </div>
        ) : errorCarga ? (
          <EstadoVacio
            titulo="No pudimos cargar el catálogo"
            texto="Revisa tu conexión e intenta de nuevo."
            accion={
              <button
                onClick={reintentar}
                className="inline-flex h-10 items-center gap-2 rounded-full bg-neutral-900 px-4 text-sm font-medium text-white"
              >
                <RefreshCw className="h-4 w-4" /> Reintentar
              </button>
            }
          />
        ) : visibles.length === 0 ? (
          <EstadoVacio
            titulo={filtro === 'Todo' ? 'Aún no hay artículos' : `Aún no hay artículos en ${filtro}`}
            texto={esAdmin ? 'Toca “Nuevo” para publicar el primero.' : 'Vuelve pronto, publicamos novedades cada día.'}
          />
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {visibles.map((p) => (
              <TarjetaProducto
                key={p.id}
                producto={p}
                esAdmin={esAdmin}
                onCambiarVendido={alternarVendido}
                onEliminar={eliminar}
              />
            ))}
          </div>
        )}
      </main>

      {!esAdmin && (
        <footer className="border-t border-neutral-200 bg-white px-4 pb-[max(2rem,env(safe-area-inset-bottom))] pt-8 text-center">
          <p className="text-sm font-medium">¿Buscas algo en especial?</p>
          <p className="mt-1 text-xs text-neutral-500">Escríbenos y te ayudamos a encontrarlo.</p>
          <a
            href={linkWhatsApp(`¡Hola! Vi tu catálogo y tengo una pregunta.`)}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-full border border-neutral-200 px-4 text-sm font-medium transition hover:bg-neutral-50"
          >
            <MessageCircle className="h-4 w-4" /> Escribir por WhatsApp
          </a>
        </footer>
      )}

      <Avisos avisos={avisos} cerrar={cerrar} />
    </div>
  );
}

function EstadoVacio({ titulo, texto, accion }: { titulo: string; texto: string; accion?: React.ReactNode }) {
  return (
    <div className="flex flex-col items-center px-6 py-20 text-center">
      <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-neutral-100 text-neutral-400">
        <ShoppingBag className="h-5 w-5" />
      </div>
      <p className="text-sm font-semibold">{titulo}</p>
      <p className="mt-1 max-w-xs text-sm text-neutral-500">{texto}</p>
      {accion && <div className="mt-5">{accion}</div>}
    </div>
  );
}
