'use client';

import { useEffect, useState } from 'react';
import { Loader2, RefreshCw, TrendingDown, TrendingUp, Undo2 } from 'lucide-react';
import type { Venta } from '@/lib/supabase';
import { formatearPrecio, mensajeError } from '@/lib/config';
import {
  NOMBRE_ACTUAL,
  NOMBRE_ANTERIOR,
  agrupar,
  cancelarVenta,
  etiquetaPeriodo,
  inicioHistorial,
  obtenerVentas,
  type Periodo,
} from '@/lib/ventas';

interface Props {
  /** Se llama cuando cambia el inventario (al cancelar una venta). */
  onInventarioCambiado: () => void;
  avisar: (tipo: 'exito' | 'error', mensaje: string) => void;
}

const PERIODOS: { valor: Periodo; texto: string }[] = [
  { valor: 'dia', texto: 'Día' },
  { valor: 'semana', texto: 'Semana' },
  { valor: 'mes', texto: 'Mes' },
];

const fmtHora = new Intl.DateTimeFormat('es-MX', { hour: 'numeric', minute: '2-digit' });
const fmtDiaHora = new Intl.DateTimeFormat('es-MX', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export function ReporteVentas({ onInventarioCambiado, avisar }: Props) {
  const [periodo, setPeriodo] = useState<Periodo>('dia');
  const [ventas, setVentas] = useState<Venta[]>([]);
  const [cargando, setCargando] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [seleccion, setSeleccion] = useState(0);

  useEffect(() => {
    obtenerVentas(inicioHistorial())
      .then(setVentas)
      .catch((e) => setError(mensajeError(e, 'No se pudieron cargar las ventas.')))
      .finally(() => setCargando(false));
  }, []);

  function recargar() {
    setCargando(true);
    setError(null);
    obtenerVentas(inicioHistorial())
      .then(setVentas)
      .catch((e) => setError(mensajeError(e, 'No se pudieron cargar las ventas.')))
      .finally(() => setCargando(false));
  }

  async function deshacer(venta: Venta) {
    try {
      await cancelarVenta(venta.id);
      setVentas((actuales) => actuales.filter((v) => v.id !== venta.id));
      onInventarioCambiado();
      avisar('exito', 'Venta cancelada y piezas devueltas');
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
          </section>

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
              <ul className="divide-y divide-neutral-100">
                {elegido.ventas.map((v) => (
                  <FilaVenta key={v.id} venta={v} conFecha={periodo !== 'dia'} onDeshacer={deshacer} />
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  );
}

function FilaVenta({
  venta: v,
  conFecha,
  onDeshacer,
}: {
  venta: Venta;
  conFecha: boolean;
  onDeshacer: (v: Venta) => Promise<void>;
}) {
  const [confirmando, setConfirmando] = useState(false);
  const [ocupado, setOcupado] = useState(false);

  async function confirmar() {
    setOcupado(true);
    await onDeshacer(v);
    setOcupado(false);
    setConfirmando(false);
  }

  return (
    <li className="px-5 py-3">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium">{v.titulo}</p>
          <p className="mt-0.5 text-xs text-neutral-500">
            {v.cantidad} × {formatearPrecio(v.precio_unitario)} ·{' '}
            {(conFecha ? fmtDiaHora : fmtHora).format(new Date(v.created_at))}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          <span className="text-sm font-semibold tabular-nums">{formatearPrecio(v.total)}</span>
          {!confirmando && (
            <button
              onClick={() => setConfirmando(true)}
              className="ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full text-neutral-400 transition hover:bg-neutral-100 hover:text-neutral-700"
              aria-label={`Cancelar venta de ${v.titulo}`}
              title="Cancelar venta"
            >
              <Undo2 className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
      {confirmando && (
        <div className="mt-2.5 flex items-center justify-between gap-2 rounded-xl bg-neutral-100 px-3 py-2">
          <p className="text-xs text-neutral-700">¿Cancelar y devolver las piezas?</p>
          <div className="flex shrink-0 gap-1.5">
            <button
              onClick={() => setConfirmando(false)}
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
