'use client';

import { useEffect, useEffectEvent, useRef, useState, useSyncExternalStore } from 'react';
import type { User } from '@supabase/supabase-js';
import { CloudOff, Lock, LogOut, MessageCircle, Plus, RefreshCw, ShoppingBag, Smartphone, Sparkles, X } from 'lucide-react';
import { InvitacionApp, usePuedeInstalar } from '@/components/InvitacionApp';
import { supabase, type Producto, type Venta } from '@/lib/supabase';
import { CATEGORIAS, NOMBRE_TIENDA, formatearPrecio, linkWhatsApp, mensajeError, type Categoria } from '@/lib/config';
import { estaAgotado, obtenerProductos, reordenar, visibleParaClientas } from '@/lib/productos';
import {
  borrarDatosPrivados,
  borrarSeguro,
  cambiarVisibleSeguro,
  catalogoGuardado,
  conVentaCancelada,
  conteoPendientes,
  estadoConexion,
  guardarCatalogo,
  guardarDato,
  hayPendientes,
  leerDato,
  reponerSeguro,
  sincronizar,
  venderSeguro,
  type ResultadoSincronizacion,
} from '@/lib/sincronizacion';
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

/**
 * Catálogo del servidor o, si no hay conexión, la copia guardada en el teléfono.
 * Con cambios pendientes se usa la copia, porque ya los tiene aplicados.
 */
async function obtenerCatalogo(): Promise<Producto[]> {
  if (await hayPendientes()) {
    const copia = await catalogoGuardado();
    if (copia) return reordenar(copia);
  }
  try {
    return await obtenerProductos();
  } catch (error) {
    const copia = await catalogoGuardado();
    if (copia) return reordenar(copia);
    throw error;
  }
}

/** true si el servidor ya tiene publicada una versión distinta a la que está corriendo en esta pantalla. */
async function hayVersionNueva() {
  const actual = process.env.NEXT_PUBLIC_VERSION;
  if (!actual || actual === 'local' || !navigator.onLine) return false;
  try {
    const respuesta = await fetch('/api/version', { cache: 'no-store' });
    if (!respuesta.ok) return false;
    const { version } = (await respuesta.json()) as { version?: string };
    return Boolean(version) && version !== 'local' && version !== actual;
  } catch {
    return false;
  }
}

/** Registra el service worker que permite abrir la tienda sin conexión (solo en producción). */
function registrarServiceWorker() {
  if (process.env.NODE_ENV !== 'production' || !('serviceWorker' in navigator)) return;
  navigator.serviceWorker.register('/sw.js', { scope: '/', updateViaCache: 'none' }).catch(() => {});
}

const plural = (n: number, uno: string, varios: string) => `${n} ${n === 1 ? uno : varios}`;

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
  const [abrirInvitacion, setAbrirInvitacion] = useState(0);
  const [versionNueva, setVersionNueva] = useState(false);
  const puedeInstalar = usePuedeInstalar();
  const { avisos, avisar, cerrar } = useAvisos();
  const conectado = useSyncExternalStore(estadoConexion.suscribir, estadoConexion.valor, estadoConexion.valorServidor);
  const pendientes = useSyncExternalStore(conteoPendientes.suscribir, conteoPendientes.valor, conteoPendientes.valorServidor);
  // Evita guardar la copia local antes de haber cargado el catálogo.
  const catalogoListo = useRef(false);

  function cargar() {
    return obtenerCatalogo()
      .then((lista) => {
        catalogoListo.current = true;
        setProductos(lista);
        setErrorCarga(false);
      })
      .catch(() => setErrorCarga(true))
      .finally(() => setCargando(false));
  }

  useEffect(() => {
    registrarServiceWorker();
    obtenerCatalogo()
      .then((lista) => {
        catalogoListo.current = true;
        setProductos(lista);
        // Enlace compartido: abre directo la foto del artículo.
        const compartido = abrirProducto && lista.find((p) => String(p.id) === abrirProducto);
        if (compartido) setVerImagen({ producto: compartido, indice: 0 });
      })
      .catch(() => setErrorCarga(true))
      .finally(() => setCargando(false));
    // Sin conexión la sesión vencida no se puede renovar: se usa la administradora guardada en el teléfono.
    supabase.auth.getSession().then(async ({ data }) => {
      const usuario = data.session?.user ?? null;
      if (usuario) guardarDato('usuario', usuario);
      else if (!navigator.onLine) {
        const guardado = await leerDato<User>('usuario');
        if (guardado) return setUser(guardado);
      }
      setUser(usuario);
    });
    const { data } = supabase.auth.onAuthStateChange((evento, sesion) => {
      if (sesion?.user) guardarDato('usuario', sesion.user);
      else if (evento === 'SIGNED_OUT') guardarDato('usuario', null);
      else if (!navigator.onLine) return;
      setUser(sesion?.user ?? null);
      // Al entrar o salir cambia lo que permite ver la base (ocultos, agotados antiguos).
      obtenerCatalogo()
        .then((lista) => {
          catalogoListo.current = true;
          setProductos(lista);
        })
        .catch(() => {});
    });
    return () => data.subscription.unsubscribe();
    // Solo al montar: el artículo compartido se abre una vez.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Copia local del catálogo para poder abrirlo sin conexión.
  useEffect(() => {
    if (catalogoListo.current) guardarCatalogo(productos);
  }, [productos]);

  // Nombres de clientas anteriores para el autocompletado (solo administradora); sin conexión, los guardados.
  useEffect(() => {
    if (!user) return;
    obtenerClientas()
      .then((lista) => {
        setClientas(lista);
        guardarDato('clientas', lista);
      })
      .catch(() => leerDato<string[]>('clientas').then((guardadas) => guardadas && setClientas(guardadas)));
  }, [user]);

  // Avisa qué se subió y recarga con lo que quedó en el servidor.
  const ultimoResultado = useRef<ResultadoSincronizacion | null>(null);
  const alSincronizar = useEffectEvent((resultado: ResultadoSincronizacion) => {
    if (resultado === ultimoResultado.current) return;
    ultimoResultado.current = resultado;
    if (resultado.subidos > 0) {
      avisar('exito', `Listo: se ${resultado.subidos === 1 ? 'subió 1 cambio' : `subieron ${resultado.subidos} cambios`} guardados sin conexión`);
    }
    for (const fallo of resultado.fallidos) avisar('error', `No se pudo subir «${fallo.descripcion}»: ${fallo.mensaje}`);
    if (resultado.subidos > 0 || resultado.fallidos.length > 0) {
      cargar();
      if (user) obtenerClientas().then(setClientas).catch(() => {});
    }
  });

  // Con conexión y cambios guardados: se suben ya, y se reintenta cada 30 s por si la señal es inestable.
  useEffect(() => {
    if (!conectado || pendientes === 0) return;
    const intentar = () => sincronizar().then(alSincronizar).catch(() => {});
    intentar();
    const intervalo = setInterval(intentar, 30_000);
    return () => clearInterval(intervalo);
  }, [conectado, pendientes]);

  // Actualizaciones: la app instalada puede quedarse días abierta en el celular con el código viejo.
  // Al volver a la app (y cada 15 min) se revisa si hay versión nueva: si no hay nada a medias se recarga
  // sola; si hay un formulario o una foto abierta, o cambios por subir, se muestra el aviso «Actualizar».
  const alHaberVersion = useEffectEvent(() => {
    if (panel === null && !verImagen && pendientes === 0 && document.visibilityState === 'visible') location.reload();
    else setVersionNueva(true);
  });
  useEffect(() => {
    const revisar = () => {
      if (document.visibilityState === 'visible') hayVersionNueva().then((nueva) => nueva && alHaberVersion());
    };
    revisar();
    document.addEventListener('visibilitychange', revisar);
    const intervalo = setInterval(revisar, 15 * 60_000);
    return () => {
      document.removeEventListener('visibilitychange', revisar);
      clearInterval(intervalo);
    };
  }, []);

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
    // Los cambios guardados necesitan la sesión para subirse.
    if (pendientes > 0) {
      avisar('error', 'Tienes cambios sin subir. Espera a tener conexión antes de cerrar sesión.');
      return;
    }
    // Que en el teléfono no queden ventas ni nombres de clientas al salir.
    await borrarDatosPrivados();
    await supabase.auth.signOut();
    setPanel(null);
    setVista('catalogo');
    setEstado('todos');
    avisar('exito', 'Sesión cerrada');
  }

  const reemplazar = (actualizado: Producto) =>
    setProductos((actuales) => reordenar(actuales.map((p) => (p.id === actualizado.id ? actualizado : p))));

  /** Texto del aviso: si quedó en el teléfono, se aclara que se sube después. */
  const conNota = (texto: string, enCola: boolean) =>
    enCola ? `${texto} · se subirá al volver la conexión` : texto;

  function alPublicar(producto: Producto, enCola: boolean) {
    setProductos((actuales) => reordenar([producto, ...actuales]));
    setPanel(null);
    setFiltro('Todo');
    setEstado('todos');
    avisar('exito', conNota('Artículo publicado', enCola));
  }

  function alEditar(producto: Producto, enCola: boolean) {
    reemplazar(producto);
    setPanel(null);
    setEditando(null);
    avisar('exito', conNota('Cambios guardados', enCola));
  }

  async function eliminar(producto: Producto) {
    try {
      const { enCola } = await borrarSeguro(producto);
      setProductos((actuales) => actuales.filter((p) => p.id !== producto.id));
      setPanel(null);
      setEditando(null);
      avisar('exito', conNota('Artículo eliminado', enCola));
    } catch (e) {
      avisar('error', mensajeError(e, 'No se pudo eliminar. Intenta de nuevo.'));
    }
  }

  /** Una venta cancelada sin conexión: sus piezas regresan al artículo en pantalla. */
  function alCancelarVentaSinConexion(venta: Venta) {
    setProductos((actuales) =>
      reordenar(actuales.map((p) => (p.id === venta.producto_id ? conVentaCancelada(p, venta) : p)))
    );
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
        const { valor: actualizado, enCola } = await venderSeguro(producto, cantidad, cliente);
        reemplazar(actualizado);
        recordarClienta(cliente);
        const total = formatearPrecio(producto.precio * cantidad);
        const aQuien = cliente ? ` a ${cliente}` : '';
        avisar(
          'exito',
          conNota(`Venta de ${total}${aQuien} registrada${estaAgotado(actualizado) ? ' · Agotado' : ''}`, enCola)
        );
        return true;
      } catch (e) {
        avisar('error', mensajeError(e, 'No se pudo registrar la venta.'));
        return false;
      }
    },
    async onReponer(producto, cantidad) {
      try {
        const { valor, enCola } = await reponerSeguro(producto, cantidad);
        reemplazar(valor);
        avisar('exito', conNota(plural(cantidad, 'pieza agregada', 'piezas agregadas'), enCola));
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
        const { enCola } = await cambiarVisibleSeguro(producto, visible);
        avisar('exito', conNota(visible ? 'Ahora las clientas lo ven' : 'Oculto para las clientas', enCola));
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

        {(!conectado || (esAdmin && pendientes > 0)) && (
          <div className="mx-auto max-w-5xl px-4 pb-1.5" role="status">
            <div
              className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs ${
                conectado ? 'bg-sky-50 text-sky-800' : 'bg-amber-50 text-amber-900'
              }`}
            >
              {conectado ? (
                <RefreshCw className="h-3.5 w-3.5 shrink-0 animate-spin" />
              ) : (
                <CloudOff className="h-3.5 w-3.5 shrink-0" />
              )}
              <span className="min-w-0">
                {conectado
                  ? `Subiendo ${plural(pendientes, 'cambio guardado', 'cambios guardados')}…`
                  : esAdmin
                    ? pendientes > 0
                      ? `Sin conexión · ${plural(pendientes, 'cambio guardado', 'cambios guardados')} en el teléfono. Se subirán solos al volver la señal.`
                      : 'Sin conexión · puedes seguir trabajando; los cambios se guardan en el teléfono.'
                    : 'Sin conexión · estás viendo la última versión guardada del catálogo.'}
              </span>
            </div>
          </div>
        )}

        {versionNueva && (
          <div className="mx-auto max-w-5xl px-4 pb-1.5" role="status">
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 px-3 py-2 text-xs text-emerald-900">
              <Sparkles className="h-3.5 w-3.5 shrink-0" />
              <span className="min-w-0 flex-1">Hay una versión nueva de la tienda.</span>
              <button
                onClick={() => location.reload()}
                className="shrink-0 rounded-lg bg-emerald-900 px-2.5 py-1 font-semibold text-white"
              >
                Actualizar
              </button>
            </div>
          </div>
        )}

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
              onInventarioCambiado={(venta, enCola) => (enCola ? alCancelarVentaSinConexion(venta) : cargar())}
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
          {puedeInstalar && (
            <button
              onClick={() => setAbrirInvitacion((n) => n + 1)}
              className="mx-auto mt-5 flex items-center gap-1.5 text-xs font-medium text-neutral-500 underline-offset-4 hover:underline"
            >
              <Smartphone className="h-3.5 w-3.5" /> Instalar app en tu celular
            </button>
          )}
        </footer>
      )}

      {!esAdmin && <InvitacionApp pausada={Boolean(verImagen) || panel !== null} abrirManual={abrirInvitacion} />}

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
