'use client';

import { useState } from 'react';
import { Loader2, MessageCircle, RotateCcw, Tag, Trash2 } from 'lucide-react';
import type { Producto } from '@/lib/supabase';
import { formatearPrecio, linkWhatsApp } from '@/lib/config';

interface Props {
  producto: Producto;
  esAdmin: boolean;
  onCambiarVendido: (producto: Producto) => Promise<void>;
  onEliminar: (producto: Producto) => Promise<void>;
}

export function TarjetaProducto({ producto: p, esAdmin, onCambiarVendido, onEliminar }: Props) {
  const [confirmando, setConfirmando] = useState(false);
  const [eliminando, setEliminando] = useState(false);

  async function eliminar() {
    setEliminando(true);
    await onEliminar(p);
    setEliminando(false);
    setConfirmando(false);
  }

  const mensaje = [
    '¡Hola! Me interesa este artículo de tu catálogo:',
    '',
    `*${p.titulo}*`,
    p.talla ? `Talla: ${p.talla}` : null,
    `Precio: ${formatearPrecio(p.precio)}`,
    '',
    p.imagen_url,
  ]
    .filter((linea) => linea !== null)
    .join('\n');

  return (
    <article className="flex flex-col">
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-neutral-100">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={p.imagen_url}
          alt={p.titulo}
          loading="lazy"
          className={`h-full w-full object-cover transition duration-300 ${p.vendido ? 'opacity-50 grayscale' : ''}`}
        />
        {p.vendido && (
          <span className="absolute left-2.5 top-2.5 rounded-full bg-white px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] text-neutral-900 shadow-sm">
            Vendido
          </span>
        )}

        {confirmando && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 bg-neutral-950/75 p-4 text-center text-white backdrop-blur-[2px]">
            <div>
              <p className="text-sm font-semibold">¿Eliminar artículo?</p>
              <p className="mt-0.5 text-xs text-white/70">No se puede deshacer.</p>
            </div>
            <div className="flex w-full max-w-[11rem] flex-col gap-2">
              <button
                onClick={eliminar}
                disabled={eliminando}
                className="inline-flex h-9 items-center justify-center gap-1.5 rounded-full bg-red-600 text-xs font-semibold transition hover:bg-red-500 disabled:opacity-70"
              >
                {eliminando ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                Eliminar
              </button>
              <button
                onClick={() => setConfirmando(false)}
                disabled={eliminando}
                className="h-9 rounded-full bg-white/15 text-xs font-medium transition hover:bg-white/25"
              >
                Cancelar
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="flex flex-1 flex-col px-0.5 pt-2.5">
        <h3 className="line-clamp-2 text-[13px] leading-snug text-neutral-600">{p.titulo}</h3>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <p className={`text-[15px] font-semibold ${p.vendido ? 'text-neutral-400 line-through' : 'text-neutral-900'}`}>
            {formatearPrecio(p.precio)}
          </p>
          {p.talla && <span className="truncate text-[11px] text-neutral-500">Talla {p.talla}</span>}
        </div>

        <div className="mt-auto pt-3">
          {esAdmin ? (
            <div className="flex gap-1.5">
              <button
                onClick={() => onCambiarVendido(p)}
                className="inline-flex h-9 flex-1 items-center justify-center gap-1.5 rounded-full border border-neutral-200 bg-white text-xs font-medium text-neutral-700 transition hover:bg-neutral-50 active:scale-[0.98]"
              >
                {p.vendido ? <RotateCcw className="h-3.5 w-3.5" /> : <Tag className="h-3.5 w-3.5" />}
                {p.vendido ? 'Reactivar' : 'Vendido'}
              </button>
              <button
                onClick={() => setConfirmando(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200 bg-white text-red-600 transition hover:bg-red-50 active:scale-[0.98]"
                aria-label={`Eliminar ${p.titulo}`}
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : (
            !p.vendido && (
              <a
                href={linkWhatsApp(mensaje)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-neutral-900 text-xs font-medium text-white transition hover:bg-neutral-800 active:scale-[0.98]"
              >
                <MessageCircle className="h-3.5 w-3.5" /> Lo quiero
              </a>
            )
          )}
        </div>
      </div>
    </article>
  );
}
