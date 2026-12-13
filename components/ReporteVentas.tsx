'use client';

import { useEffect, useState } from 'react';
import { AlertCircle, Loader2, Pencil, RefreshCw, TrendingDown, TrendingUp, Undo2 } from 'lucide-react';
import type { Venta } from '@/lib/supabase';
import { formatearPrecio, mensajeError } from '@/lib/config';
import {
  LISTA_CLIENTAS,
  NOMBRE_ACTUAL,
  NOMBRE_ANTERIOR,
  agrupar,
  canonizarNombre,
  claveNombre,
  pendienteDe,
  precioLista,
  etiquetaPeriodo,
  inicioHistorial,
  obtenerVentas,
  type Periodo,
} from '@/lib/ventas';
import { cancelarVentaSegura, editarVentaSegura, guardarDato, leerDato } from '@/lib/sincronizacion';
import { claseBotonPrimario, claseBotonSecundario, claseCampo, claseEtiqueta } from './estilos';

interface Props {
  /** Se llama cuando cambia el inventario (al cancelar una venta); enCola si fue sin conexión. */
  onInventarioCambiado: (venta: Venta, enCola: boolean) => void;
  avisar: (tipo: 'exito' | 'error', mensaje: string) => void;
  /** Nombres conocidos, para unificar cómo se escriben. */
  clientas: string[];
  /** Se llama con el nombre guardado en una venta, para sumarlo a las sugerencias. */
  onClienta: (nombre: string) => void;
}

const PERIODOS: { valor: Periodo; texto: string }[] = [
  { valor: 'dia', texto: 'Día' },
  { valor: 'semana', texto: 'Semana' },
  { valor: 'mes', texto: 'Mes' },
];

const fmtHora = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' });
const fmtDiaHora = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function ReporteVentas({ onInventarioCambiado, avisar, clientas, onClienta }: Props) {
  const [periodo, setPeriodo] = useState<Periodo>('dia');
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState(0);

  // Sin conexión se muestran las últimas ventas guardadas en el teléfono.
  function cargarVentas() {
    return obtenerVentas(inicioHistorial())
      .then((lista) => {
        setVentas(lista);
        guardarDato('ventas', lista);
      })
      .catch(async (e) => {
        const guardadas = await leerDato<Venta[]>('ventas');
        if (guardadas) setVentas(guardadas);
        else setError(mensajeError(e, 'No se pudieron cargar las ventas.'));
      })
      .finally(() => setCargando(false));
  }

  useEffect(() => {
    cargarVentas();
  }, []);

  function recargar() {
    setCargando(true);
    setError(null);
    cargarVentas();
  }

  function cambiarVentas(cambio: (actuales: Venta[]) => Venta[]) {
    setVentas((actuales) => {
      const nuevas = cambio(actuales);
      guardarDato('ventas', nuevas);
      return nuevas;
    });
  }

  function alActualizar(venta: Venta) {
    cambiarVentas((actuales) => actuales.map((v) => (v.id === venta.id ? venta : v)));
  }

  async function deshacer(venta: Venta) {
    try {
      const { enCola } = await cancelarVentaSegura(venta);
      cambiarVentas((actuales) => actuales.filter((v) => v.id !== venta.id));
      onInventarioCambiado(venta, enCola);
      avisar('exito', enCola ? 'Venta cancelada · se subirá al volver la conexión' : 'Venta cancelada y piezas devueltas');
    } catch (e) {
      avisar('error', mensajeError(e, 'No se pudo cancelar la venta.'));
    }
  }

  const grupos = agrupar(ventas, periodo);
  const elegido = grupos[seleccion] ?? grupos[0];
  const anterior = grupos[seleccion + 1];
  const maximo = Math.max(...grupos.map((g) => g.total), 1);
  const cambio = anterior && anterior.total > 0 ? ((elegido.total - anterior.total) / anterior.total) * 100 : null;
  const nombreElegido = seleccion === 0 ? NOMBRE_ACTUAL[periodo] : etiquetaPeriodo(elegido.inicio, periodo);
  const porCobrar = ventas.filter((v) => pendienteDe(v) > 0);
  const totalPorCobrar = porCobrar.reduce((suma, v) => suma + pendienteDe(v), 0);
  const deudas = agruparPorClienta(porCobrar);
  const fila = (v: Venta, conFecha: boolean) => (
    <FilaVenta
      key={v.id}
      venta={v}
      conFecha={conFecha}
      onDeshacer={deshacer}
      onActualizada={(actualizada) => {
        alActualizar(actualizada);
        if (actualizada.cliente) onClienta(actualizada.cliente);
      }}
      avisar={avisar}
      clientas={clientas}
    />
  );

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-200/60 p-1">
        {PERIODOS.map((p) => (
          <button
            key={p.valor}
            onClick={() => {
              setPeriodo(p.valor);
              setSeleccion(0);
            }}
            aria-pressed={periodo === p.valor}
            className={`h-9 rounded-lg text-sm font-medium transition ${
              periodo === p.valor ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500'
            }`}
          >
            {p.texto}
          </button>
        ))}
      </div>

      {cargando ? (
        <div className="flex justify-center py-16">
          <Loader2 className="h-6 w-6 animate-spin text-neutral-400" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-neutral-200 bg-white p-6 text-center">
          <p className="text-sm font-semibold">No se pudo cargar el reporte</p>
          <p className="mt-1 text-sm text-neutral-500">{error}</p>
          <button
            onClick={recargar}
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-neutral-900 px-4 text-sm font-medium text-white"
          >
            <RefreshCw className="h-4 w-4" /> Reintentar
          </button>
        </div>
      ) : (
        <>
          {/* Resumen del periodo elegido */}
          <section className="rounded-2xl bg-neutral-900 p-5 text-white">
            <p className="text-xs font-medium uppercase tracking-[0.14em] text-white/60">{nombreElegido}</p>
            <p className="mt-2 text-4xl font-semibold tracking-tight tabular-nums">{formatearPrecio(elegido.total)}</p>
            <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-white/70">
              <span>
                {elegido.piezas} {elegido.piezas === 1 ? 'pieza' : 'piezas'}
              </span>
              <span>
                {elegido.ventas.length} {elegido.ventas.length === 1 ? 'venta' : 'ventas'}
              </span>
              {cambio !== null && (
                <span className={`inline-flex items-center gap-1 ${cambio >= 0 ? 'text-emerald-300' : 'text-red-300'}`}>
                  {cambio >= 0 ? <TrendingUp className="h-4 w-4" /> : <TrendingDown className="h-4 w-4" />}
                  {cambio >= 0 ? '+' : ''}
                  {cambio.toFixed(0)}% vs {seleccion === 0 ? NOMBRE_ANTERIOR[periodo] : 'periodo anterior'}
                </span>
              )}
            </div>
            {elegido.pendiente > 0 && (
              <p className="mt-3 border-t border-white/10 pt-3 text-sm text-amber-200">
                Cobrado {formatearPrecio(elegido.total - elegido.pendiente)} · Por cobrar{' '}
                <span className="font-semibold">{formatearPrecio(elegido.pendiente)}</span>
              </p>
            )}
          </section>

          {/* Ventas con pago pendiente (de todo el historial) */}
          {porCobrar.length > 0 && (
            <section className="rounded-2xl border border-amber-200 bg-amber-50/60">
              <h2 className="flex items-baseline justify-between gap-3 px-5 pb-2 pt-4 text-xs font-medium uppercase tracking-[0.14em] text-amber-800">
                <span>Por cobrar</span>
                <span className="text-sm normal-case tracking-normal tabular-nums">{formatearPrecio(totalPorCobrar)}</span>
              </h2>
              {deudas.map((d) => (
                <div key={d.clave} className="border-t border-amber-100">
                  <p className="flex items-baseline justify-between gap-3 px-5 pb-1 pt-3 text-sm">
                    <span className={`truncate font-semibold ${d.nombre ? 'text-neutral-900' : 'text-neutral-500'}`}>
                      {d.nombre ?? 'Sin nombre'}
                      <span className="ml-1.5 text-xs font-normal text-neutral-500">
                        · {d.ventas.length} {d.ventas.length === 1 ? 'venta' : 'ventas'}
                      </span>
                    </span>
                    <span className="shrink-0 font-semibold text-amber-800 tabular-nums">
                      Debe {formatearPrecio(d.debe)}
                    </span>
                  </p>
                  <ul className="divide-y divide-amber-100/70">{d.ventas.map((v) => fila(v, true))}</ul>
                </div>
              ))}
            </section>
          )}

          {/* Historial */}
          <section className="rounded-2xl border border-neutral-200 bg-white p-2">
            <h2 className="px-3 pb-1 pt-2 text-xs font-medium uppercase tracking-[0.14em] text-neutral-500">Historial</h2>
            <ul>
              {grupos.map((g, i) => (
                <li key={g.inicio.getTime()}>
                  <button
                    onClick={() => setSeleccion(i)}
                    aria-pressed={seleccion === i}
                    className={`w-full rounded-xl px-3 py-2.5 text-left transition ${
                      seleccion === i ? 'bg-neutral-100' : 'hover:bg-neutral-50'
                    }`}
                  >
                    <div className="flex items-baseline justify-between gap-3 text-sm">
                      <span className={i === 0 ? 'font-medium' : 'text-neutral-600'}>
                        {i === 0 ? NOMBRE_ACTUAL[periodo] : etiquetaPeriodo(g.inicio, periodo)}
                      </span>
                      <span className="font-semibold tabular-nums">{formatearPrecio(g.total)}</span>
                    </div>
                    <div className="mt-1.5 flex items-center gap-3">
                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
                        <div
                          className="h-full rounded-full bg-neutral-900"
                          style={{ width: `${(g.total / maximo) * 100}%` }}
                        />
                      </div>
                      <span className="w-16 text-right text-[11px] text-neutral-500 tabular-nums">
                        {g.piezas} {g.piezas === 1 ? 'pieza' : 'piezas'}
                      </span>
                    </div>
                  </button>
                </li>
              ))}
            </ul>
          </section>

          {/* Detalle */}
          <section className="rounded-2xl border border-neutral-200 bg-white">
            <h2 className="px-5 pb-2 pt-4 text-xs font-medium uppercase tracking-[0.14em] text-neutral-500">
              Ventas · {nombreElegido}
            </h2>
            {elegido.ventas.length === 0 ? (
              <p className="px-5 pb-5 pt-1 text-sm text-neutral-500">Sin ventas en este periodo.</p>
            ) : (
              <ul className="divide-y divide-neutral-100">{elegido.ventas.map((v) => fila(v, periodo !== 'dia'))}</ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

/** Agrupa las ventas pendientes por clienta (mismo nombre aunque esté escrito distinto); las sin nombre al final. */
function agruparPorClienta(ventas: Venta[]) {
  const grupos = new Map<string, { clave: string; nombre: string | null; debe: number; ventas: Venta[] }>();
  for (const v of ventas) {
    const clave = v.cliente ? claveNombre(v.cliente) : '';
    const g = grupos.get(clave) ?? { clave, nombre: v.cliente, debe: 0, ventas: [] };
    g.debe += pendienteDe(v);
    g.ventas.push(v);
    grupos.set(clave, g);
  }
  return [...grupos.values()].sort((a, b) => (a.nombre ? 0 : 1) - (b.nombre ? 0 : 1) || b.debe - a.debe);
}

function FilaVenta({
  venta: v,
  conFecha,
  onDeshacer,
  onActualizada,
  avisar,
  clientas,
}: {
  venta: Venta;
  conFecha: boolean;
  onDeshacer: (v: Venta) => Promise<void>;
  onActualizada: (v: Venta) => void;
  avisar: Props['avisar'];
  clientas: string[];
}) {
  const [modo, setModo] = useState<'ver' | 'editar' | 'cancelar'>('ver');
  const [ocupado, setOcupado] = useState(false);
  const confirmando = modo === 'cancelar';
  const pendiente = pendienteDe(v);
  const lista = precioLista(v);
  const conDescuento = v.total < lista;

  async function confirmar() {
    setOcupado(true);
    await onDeshacer(v);
    setOcupado(false);
    setModo('ver');
  }

  return (
    <li className="px-5 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{v.titulo}</p>
          {v.cliente && <p className="truncate text-xs font-medium text-neutral-700">{v.cliente}</p>}
          <p className="mt-0.5 text-xs text-neutral-500">
            {v.cantidad} × {formatearPrecio(v.precio_unitario)} ·{' '}
            {(conFecha ? fmtDiaHora : fmtHora).format(new Date(v.created_at))}
          </p>
          {(conDescuento || pendiente > 0) && (
            <div className="mt-1.5 flex flex-wrap gap-1.5">
              {conDescuento && (
                <span className="rounded-full bg-neutral-100 px-2 py-0.5 text-[11px] font-medium text-neutral-600">
                  Descuento {formatearPrecio(lista - v.total)}
                </span>
              )}
              {pendiente > 0 && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-semibold text-amber-800">
                  Debe {formatearPrecio(pendiente)}
                </span>
              )}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-0.5">
          <div className="text-right">
            <p className="text-sm font-semibold tabular-nums">{formatearPrecio(v.total)}</p>
            {conDescuento && (
              <p className="text-[11px] text-neutral-400 line-through tabular-nums">{formatearPrecio(lista)}</p>
            )}
          </div>
          {modo === 'ver' && (
            <>
              <button
                onClick={() => setModo('editar')}
                className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
                aria-label={`Editar venta de ${v.titulo}`}
                title="Editar venta"
              >
                <Pencil className="h-4 w-4" />
              </button>
              <button
                onClick={() => setModo('cancelar')}
                className="inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
                aria-label={`Cancelar venta de ${v.titulo}`}
                title="Cancelar venta"
              >
                <Undo2 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>
      </div>
      {modo === 'editar' && (
        <EditorVenta
          venta={v}
          clientas={clientas}
          onCerrar={() => setModo('ver')}
          onGuardada={(actualizada, enCola) => {
            onActualizada(actualizada);
            setModo('ver');
            avisar('exito', enCola ? 'Venta actualizada · se subirá al volver la conexión' : 'Venta actualizada');
          }}
        />
      )}
      {confirmando && (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-neutral-100 px-3 py-2">
          <p className="text-xs text-neutral-700">¿Cancelar y devolver las piezas?</p>
          <div className="flex shrink-0 gap-1.5">
            <button
              onClick={() => setModo('ver')}
              disabled={ocupado}
              className="h-8 rounded-full px-3 text-xs font-medium text-neutral-600 hover:bg-white"
            >
              No
            </button>
            <button
              onClick={confirmar}
              disabled={ocupado}
              className="inline-flex h-8 items-center gap-1 rounded-full bg-neutral-900 px-3 text-xs font-medium text-white disabled:opacity-70"
            >
              {ocupado && <Loader2 className="h-3 w-3 animate-spin" />} Sí, cancelar
            </button>
          </div>
        </div>
      )}
    </li>
  );
}

const aNumero = (texto: string) => Number(texto.replace(/[$,\s]/g, ''));
const aTexto = (n: number) => String(Math.round(n * 100) / 100);

/** Edita clienta, total cobrado (descuentos) y lo pagado (pagos parciales). */
function EditorVenta({
  venta: v,
  clientas,
  onCerrar,
  onGuardada,
}: {
  venta: Venta;
  clientas: string[];
  onCerrar: () => void;
  onGuardada: (v: Venta, enCola: boolean) => void;
}) {
  const lista = precioLista(v);
  const [cliente, setCliente] = useState(v.cliente ?? '');
  const [total, setTotal] = useState(aTexto(v.total));
  const [pagado, setPagado] = useState(aTexto(v.pagado));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const totalNum = aNumero(total);
  const pagadoNum = aNumero(pagado);
  const debe = Number.isFinite(totalNum) && Number.isFinite(pagadoNum) ? totalNum - pagadoNum : 0;

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!Number.isFinite(totalNum) || totalNum < 0) return setError('Escribe un total válido.');
    if (!Number.isFinite(pagadoNum) || pagadoNum < 0) return setError('Escribe cuánto ha pagado.');
    if (pagadoNum > totalNum) return setError('Lo pagado no puede ser mayor que el total.');

    setGuardando(true);
    setError(null);
    try {
      const nombre = canonizarNombre(cliente, clientas);
      const { valor, enCola } = await editarVentaSegura(v, { cliente: nombre, total: totalNum, pagado: pagadoNum });
      onGuardada(valor, enCola);
    } catch (err) {
      setError(mensajeError(err, 'No se pudo guardar la venta.'));
      setGuardando(false);
    }
  }

  return (
    <form onSubmit={guardar} noValidate className="mt-3 space-y-3 rounded-xl bg-neutral-50 p-3">
      <div>
        <label htmlFor={`cliente-${v.id}`} className={claseEtiqueta}>
          Clienta <span className="font-normal text-neutral-400">(opcional)</span>
        </label>
        <input
          id={`cliente-${v.id}`}
          type="text"
          value={cliente}
          onChange={(e) => setCliente(e.target.value)}
          placeholder="Nombre"
          list={LISTA_CLIENTAS}
          maxLength={60}
          autoComplete="off"
          className={claseCampo}
        />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor={`total-${v.id}`} className={claseEtiqueta}>Total cobrado</label>
          <CampoDinero id={`total-${v.id}`} valor={total} onCambio={setTotal} />
          {totalNum !== lista && (
            <button
              type="button"
              onClick={() => setTotal(aTexto(lista))}
              className="mt-1 text-[11px] font-medium text-neutral-500 underline-offset-2 hover:underline"
            >
              Precio de lista {formatearPrecio(lista)}
            </button>
          )}
        </div>
        <div>
          <label htmlFor={`pagado-${v.id}`} className={claseEtiqueta}>Ha pagado</label>
          <CampoDinero id={`pagado-${v.id}`} valor={pagado} onCambio={setPagado} />
          {pagadoNum !== totalNum && Number.isFinite(totalNum) && (
            <button
              type="button"
              onClick={() => setPagado(total)}
              className="mt-1 text-[11px] font-medium text-neutral-500 underline-offset-2 hover:underline"
            >
              Pagó todo
            </button>
          )}
        </div>
      </div>

      {debe > 0 && (
        <p className="text-xs font-medium text-amber-800">Queda debiendo {formatearPrecio(debe)}</p>
      )}

      {error && (
        <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2 text-xs text-red-700">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" /> {error}
        </p>
      )}

      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={onCerrar} disabled={guardando} className={claseBotonSecundario}>
          Cancelar
        </button>
        <button type="submit" disabled={guardando} className={claseBotonPrimario}>
          {guardando ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Guardar'}
        </button>
      </div>
    </form>
  );
}

function CampoDinero({ id, valor, onCambio }: { id: string; valor: string; onCambio: (v: string) => void }) {
  return (
    <div className="relative">
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400">$</span>
      <input
        id={id}
        type="text"
        inputMode="decimal"
        value={valor}
        onChange={(e) => onCambio(e.target.value)}
        onFocus={(e) => e.target.select()}
        className={`${claseCampo} pl-7`}
      />
    </div>
  );
}
