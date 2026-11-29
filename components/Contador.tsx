'use client';

import { Minus, Plus } from 'lucide-react';

interface Props {
  valor: number;
  onCambio: (valor: number) => void;
  min?: number;
  max?: number;
  etiqueta: string;
  oscuro?: boolean;
}

export function Contador({ valor, onCambio, min = 1, max = 99, etiqueta, oscuro = false }: Props) {
  const boton = oscuro
    ? 'bg-white/15 text-white hover:bg-white/25'
    : 'border border-neutral-200 bg-white text-neutral-700 hover:bg-neutral-50';

  return (
    <div className="flex items-center gap-2" role="group" aria-label={etiqueta}>
      <button
        type="button"
        onClick={() => onCambio(Math.max(min, valor - 1))}
        disabled={valor <= min}
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition active:scale-95 disabled:opacity-40 ${boton}`}
        aria-label="Quitar una"
      >
        <Minus className="h-4 w-4" />
      </button>
      <span className={`min-w-8 flex-1 text-center text-lg font-semibold tabular-nums ${oscuro ? 'text-white' : ''}`} aria-live="polite">
        {valor}
      </span>
      <button
        type="button"
        onClick={() => onCambio(Math.min(max, valor + 1))}
        disabled={valor >= max}
        className={`inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition active:scale-95 disabled:opacity-40 ${boton}`}
        aria-label="Agregar una"
      >
        <Plus className="h-4 w-4" />
      </button>
    </div>
  );
}
