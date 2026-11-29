'use client';

import { useEffect, useRef } from 'react';
import { MessageCircle, X } from 'lucide-react';
import type { Producto } from '@/lib/supabase';
import { formatearPrecio } from '@/lib/config';
import { estaAgotado, linkApartar } from '@/lib/productos';

interface Props {
  producto: Producto;
  onCerrar: () => void;
  mostrarApartar: boolean;
}

/** Foto en pantalla completa. Se cierra con la X, tocando fuera de la foto, con Esc o con "atrás" del teléfono. */
export function VisorImagen({ producto: p, onCerrar, mostrarApartar }: Props) {
  const cerrarRef = useRef(onCerrar);
  useEffect(() => {
    cerrarRef.current = onCerrar;
  });

  useEffect(() => {
    // Entrada en el historial para que el botón "atrás" del teléfono cierre la foto en vez de salir de la página.
    history.pushState({ visor: true }, '');
    const alVolver = () => cerrarRef.current();
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') history.back();
    };
    window.addEventListener('popstate', alVolver);
    window.addEventListener('keydown', alTeclear);

    const overflowPrevio = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    return () => {
      window.removeEventListener('popstate', alVolver);
      window.removeEventListener('keydown', alTeclear);
      document.body.style.overflow = overflowPrevio;
    };
  }, []);

  const cerrar = () => history.back();
  const agotado = estaAgotado(p);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={p.titulo}
      className="aviso-entrada fixed inset-0 z-40 flex flex-col bg-neutral-950 text-white"
    >
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <p className="min-w-0 truncate text-sm font-medium text-white/80">{p.titulo}</p>
        <button
          onClick={cerrar}
          autoFocus
          className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
          aria-label="Cerrar foto"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 items-center justify-center px-2" onClick={cerrar}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={p.imagen_url}
          alt={p.titulo}
          onClick={(e) => e.stopPropagation()}
          className={`max-h-full max-w-full rounded-lg object-contain ${agotado ? 'grayscale' : ''}`}
          style={{ touchAction: 'pinch-zoom' }}
        />
      </div>

      <div className="flex items-center justify-between gap-4 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-3">
        <div className="min-w-0">
          <p className={`text-lg font-semibold ${agotado ? 'text-white/50 line-through' : ''}`}>{formatearPrecio(p.precio)}</p>
          <p className="text-xs text-white/60">
            {[p.talla && `Talla ${p.talla}`, agotado && 'Agotado'].filter(Boolean).join(' · ') || p.categoria}
          </p>
        </div>
        {mostrarApartar && !agotado && (
          <a
            href={linkApartar(p)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full bg-white px-5 text-sm font-semibold text-neutral-900 transition hover:bg-neutral-100 active:scale-[0.98]"
          >
            <MessageCircle className="h-4 w-4" /> Lo quiero
          </a>
        )}
      </div>
    </div>
  );
}
