'use client';

import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { Lock, LogOut, MessageCircle, Plus, RefreshCw, ShoppingBag, X } from 'lucide-react';
import { supabase, type Producto } from '@/lib/supabase';
import { CATEGORIAS, NOMBRE_TIENDA, formatearPrecio, linkWhatsApp, mensajeError, type Categoria } from '@/lib/config';
import {
  borrarProducto,
  cambiarVisible,
  estaAgotado,
  obtenerProductos,
  registrarVenta,
  reordenar,
  reponerStock,
  visibleParaClientas,
} from '@/lib/productos';
import { Avisos, useAvisos } from '@/components/Avisos';
import { PanelLogin } from '@/components/PanelLogin';
import { FormularioProducto } from '@/components/FormularioProducto';
import { TarjetaProducto, type AccionesAdmin } from '@/components/TarjetaProducto';
import { ReporteVentas } from '@/components/ReporteVentas';
import { VisorImagen } from '@/components/VisorImagen';
import { LISTA_CLIENTAS, canonizarNombre, claveNombre, obtenerClientas } from '@/lib/ventas';

type Filtro = 'Todo' | Categoria;
type FiltroEstado = 'todos' | 'disponibles' | 'agotados' | 'ocultos';
type Vista = 'catalogo' | 'ventas';

const ESTADOS: { valor: FiltroEstado; texto: string; aplica: (p: Producto) => boolean }[] = [
  { valor: 'todos', texto: 'Todos', aplica: () => true },
  { valor: 'disponibles', texto: 'Disponibles', aplica: (p) => p.visible && !estaAgotado(p) },
  { valor: 'agotados', texto: 'Agotados', aplica: (p) => estaAgotado(p) },
  { valor: 'ocultos', texto: 'Ocultos', aplica: (p) => !p.visible },
];

interface Props {
  /** Id del artículo que se abre en grande al entrar (enlace compartido /p/[id]). */
  abrirProducto?: string;
}

export function Catalogo({ abrirProducto }: Props) {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [cargando, setCargando] = useState(true);
  const [errorCarga, setErrorCarga] = useState(false);
  const [filtro, setFiltro] = useState<Filtro>('Todo');
  const [estado, setEstado] = useState<FiltroEstado>('todos');
  const [vista, setVista] = useState<Vista>('catalogo');
  const [user, setUser] = useState<User | null>(null);
  const [panel, setPanel] = useState<'login' | 'nuevo' | 'editar' | null>(null);
  const [editando, setEditando] = useState<Producto | null>(null);
  const [verImagen, setVerImagen] = useState<{ producto: Producto; indice: number } | null>(null);
  const [clientas, setClientas] = useState<string[]>([]);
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
      .then((lista) => {
        setProductos(lista);
        // Enlace compartido: abre directo la foto del artículo.
        const compartido = abrirProducto && lista.find((p) => String(p.id) === abrirProducto);
        if (compartido) setVerImagen({ producto: compartido, indice: 0 });
      })
      .catch(() => setErrorCarga(true))
      .finally(() => setCargando(false));
    supabase.auth.getSession().then(({ data }) => setUser(data.session?.user ?? null));
    const { data } = supabase.auth.onAuthStateChange((_evento, sesion) => {
      setUser(sesion?.user ?? null);
      // Al entrar o salir cambia lo que permite ver la base (ocultos, agotados antiguos).
      obtenerProductos().then(setProductos).catch(() => {});
    });
    return () => data.subscription.unsubscribe();
    // Solo al montar: el artículo compartido se abre una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Nombres de clientas anteriores para el autocompletado (solo administradora).
  useEffect(() => {
    if (!user) return;
    obtenerClientas()
      .then(setClientas)
      .catch(() => {});
  }, [user]);

  function recordarClienta(nombre: string) {
    if (!nombre) return;
    setClientas((actuales) =>
      actuales.some((c) => claveNombre(c) === claveNombre(nombre)) ? actuales : [nombre, ...actuales]
    );
  }

  function reintentar() {
    setCargando(true);
    cargar();
  }

  async function salir() {
    await supabase.auth.signOut();
    setPanel(null);
    setVista('catalogo');
    setEstado('todos');
    avisar('exito', 'Sesión cerrada');
  }

  const reemplazar = (actualizado: Producto) =>
    setProductos((actuales) => reordenar(actuales.map((p) => (p.id === actualizado.id ? actualizado : p))));

  function alPublicar(producto: Producto) {
    setProductos((actuales) => reordenar([producto, ...actuales]));
    setPanel(null);
    setFiltro('Todo');
    setEstado('todos');
    avisar('exito', 'Artículo publicado');
  }

  function alEditar(producto: Producto) {
    reemplazar(producto);
    setPanel(null);
    setEditando(null);
    avisar('exito', 'Cambios guardados');
  }

  async function eliminar(producto: Producto) {
    try {
      await borrarProducto(producto);
      setProductos((actuales) => actuales.filter((p) => p.id !== producto.id));
      setPanel(null);
      setEditando(null);
      avisar('exito', 'Artículo eliminado');
    } catch {
      avisar('error', 'No se pudo eliminar. Intenta de nuevo.');
    }
  }

  function cerrarPanel() {
    setPanel(null);
    setEditando(null);
  }

  const acciones: AccionesAdmin = {
    async onVender(producto, cantidad, escrito) {
      // Si ya existe con otra escritura ("ana lopez" → "Ana López"), se usa la que ya estaba.
      const cliente = canonizarNombre(escrito, clientas);
      try {
        const actualizado = await registrarVenta(producto.id, cantidad, cliente);
        reemplazar(actualizado);
        recordarClienta(cliente);
        const total = formatearPrecio(producto.precio * cantidad);
        const aQuien = cliente ? ` a ${cliente}` : '';
        avisar(
          'exito',
          `Venta de ${total}${aQuien} registrada${estaAgotado(actualizado) ? ' · Agotado' : ''}`
        );
        return true;
      } catch (e) {
        avisar('error', mensajeError(e, 'No se pudo registrar la venta.'));
        return false;
      }
    },
    async onReponer(producto, cantidad) {
      try {
        reemplazar(await reponerStock(producto.id, cantidad));
        avisar('exito', `${cantidad} ${cantidad === 1 ? 'pieza agregada' : 'piezas agregadas'}`);
        return true;
      } catch (e) {
        avisar('error', mensajeError(e, 'No se pudieron agregar las piezas.'));
        return false;
      }
    },
    async onCambiarVisible(producto) {
      const visible = !producto.visible;
      reemplazar({ ...producto, visible });
      try {
        await cambiarVisible(producto.id, visible);
        avisar('exito', visible ? 'Ahora las clientas lo ven' : 'Oculto para las clientas');
      } catch (e) {
        reemplazar(producto);
        avisar('error', mensajeError(e, 'No se pudo actualizar.'));
      }
    },
    onEditar(producto) {
      setEditando(producto);
      setPanel('editar');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    },
  };

  const esAdmin = Boolean(user);
  // La base ya filtra para clientas; esto lo refuerza en pantalla.
  const catalogo = esAdmin ? productos : productos.filter((p) => visibleParaClientas(p));
  const disponibles = productos.filter((p) => p.visible && !estaAgotado(p)).length;
  const filtroEstado = ESTADOS.find((e) => e.valor === estado)!;
  const porEstado = esAdmin ? catalogo.filter(filtroEstado.aplica) : catalogo;
  const visibles = porEstado.filter((p) => filtro === 'Todo' || p.categoria === filtro);
  const contar = (f: Filtro) => (f === 'Todo' ? porEstado.length : porEstado.filter((p) => p.categoria === f).length);
  const enVentas = esAdmin && vista === 'ventas';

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
              {vista === 'catalogo' && (
                <button
                  onClick={() => {
                    setEditando(null);
                    setPanel(panel ? null : 'nuevo');
                  }}
                  className="inline-flex h-9 items-center gap-1.5 rounded-full bg-neutral-900 px-3.5 text-xs font-medium text-white transition hover:bg-neutral-800 active:scale-[0.98]"
                >
                  {panel ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                  {panel ? 'Cerrar' : 'Nuevo'}
                </button>
              )}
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

        {esAdmin && (
          <div className="mx-auto max-w-5xl px-4 pb-2 pt-1">
            <div className="grid grid-cols-2 gap-1 rounded-xl bg-neutral-100 p-1">
              {(['catalogo', 'ventas'] as Vista[]).map((v) => (
                <button
                  key={v}
                  onClick={() => {
                    setVista(v);
                    setPanel(null);
                  }}
                  aria-pressed={vista === v}
                  className={`h-8 rounded-lg text-sm font-medium transition ${
                    vista === v ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500'
                  }`}
                >
                  {v === 'catalogo' ? 'Catálogo' : 'Ventas'}
                </button>
              ))}
            </div>
          </div>
        )}

        {!enVentas && (
          <>
            {esAdmin && (
              <nav className="no-scrollbar mx-auto flex max-w-5xl gap-4 overflow-x-auto px-4 pt-1.5" aria-label="Estado">
                {ESTADOS.map((e) => (
                  <button
                    key={e.valor}
                    onClick={() => setEstado(e.valor)}
                    aria-pressed={estado === e.valor}
                    className={`shrink-0 border-b-2 pb-1.5 text-xs font-medium transition ${
                      estado === e.valor
                        ? 'border-neutral-900 text-neutral-900'
                        : 'border-transparent text-neutral-500 hover:text-neutral-700'
                    }`}
                  >
                    {e.texto} <span className="text-neutral-400">{catalogo.filter(e.aplica).length}</span>
                  </button>
                ))}
              </nav>
            )}
            <nav className="no-scrollbar mx-auto flex max-w-5xl gap-2 overflow-x-auto px-4 pb-3 pt-2" aria-label="Categorías">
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
          </>
        )}
      </header>

      {panel === 'login' && !esAdmin && <PanelLogin onCerrar={() => setPanel(null)} />}
      {panel === 'nuevo' && esAdmin && !enVentas && (
        <FormularioProducto onGuardado={alPublicar} onCerrar={cerrarPanel} />
      )}
      {panel === 'editar' && editando && esAdmin && !enVentas && (
        <FormularioProducto
          key={editando.id}
          producto={editando}
          onGuardado={alEditar}
          onCerrar={cerrarPanel}
          onEliminar={eliminar}
        />
      )}

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pb-16 pt-5">
        {enVentas ? (
          <div className="mx-auto max-w-xl">
            <ReporteVentas
              onInventarioCambiado={cargar}
              avisar={avisar}
              clientas={clientas}
              onClienta={recordarClienta}
            />
          </div>
        ) : cargando ? (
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
            titulo={
              esAdmin && estado !== 'todos'
                ? `No hay artículos ${filtroEstado.texto.toLowerCase()}`
                : filtro === 'Todo'
                  ? 'Aún no hay artículos'
                  : `Aún no hay artículos en ${filtro}`
            }
            texto={esAdmin ? 'Toca “Nuevo” para publicar un artículo.' : 'Vuelve pronto, publicamos novedades cada día.'}
          />
        ) : (
          <div className="grid grid-cols-2 gap-x-3 gap-y-6 sm:grid-cols-3 lg:grid-cols-4">
            {visibles.map((p) => (
              <TarjetaProducto key={p.id} producto={p} admin={esAdmin ? acciones : null} onVerImagen={(producto, indice) => setVerImagen({ producto, indice })}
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

      {verImagen && (
        <VisorImagen
          producto={verImagen.producto}
          indiceInicial={verImagen.indice}
          mostrarApartar={!esAdmin}
          onCerrar={() => setVerImagen(null)}
          avisar={avisar}
        />
      )}

      {/* Sugerencias de nombres para los campos de clienta */}
      {esAdmin && (
        <datalist id={LISTA_CLIENTAS}>
          {clientas.map((c) => (
            <option key={c} value={c} />
          ))}
        </datalist>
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
