'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronLeft, ChevronRight, MessageCircle, Share2, X } from 'lucide-react';
import type { Producto } from '@/lib/supabase';
import { formatearPrecio } from '@/lib/config';
import { estaAgotado, linkApartar } from '@/lib/productos';

interface Props {
  producto: Producto;
  /** Foto con la que abre. */
  indiceInicial?: number;
  onCerrar: () => void;
  mostrarApartar: boolean;
  avisar: (tipo: 'exito' | 'error', mensaje: string) => void;
}

/**
 * Fotos en pantalla completa; se cambia de foto deslizando, con las flechas o con las miniaturas.
 * Se cierra con la X, tocando fuera de la foto, con Esc o con "atrás" del teléfono.
 */
export function VisorImagen({ producto: p, indiceInicial = 0, onCerrar, mostrarApartar, avisar }: Props) {
  const fotos = p.imagenes;
  const varias = fotos.length > 1;
  const [actual, setActual] = useState(Math.min(indiceInicial, fotos.length - 1));
  const carrusel = useRef<HTMLDivElement>(null);
  // La descripción se muestra en 2 renglones; al tocarla se ve completa.
  const [descripcionCompleta, setDescripcionCompleta] = useState(false);

  const cerrarRef = useRef(onCerrar);
  useEffect(() => {
    cerrarRef.current = onCerrar;
  });

  function irA(indice: number, suave = true) {
    const el = carrusel.current;
    if (!el) return;
    const destino = Math.max(0, Math.min(fotos.length - 1, indice));
    el.scrollTo({ left: destino * el.clientWidth, behavior: suave ? 'smooth' : 'instant' });
  }
  const irARef = useRef(irA);
  useEffect(() => {
    irARef.current = irA;
  });
  const actualRef = useRef(actual);
  useEffect(() => {
    actualRef.current = actual;
  }, [actual]);

  useEffect(() => {
    // Abre directo en la foto que se tocó.
    irARef.current(actualRef.current, false);

    // Entrada en el historial para que el botón "atrás" del teléfono cierre la foto en vez de salir de la página.
    history.pushState({ visor: true }, '');
    const alVolver = () => cerrarRef.current();
    const alTeclear = (e: KeyboardEvent) => {
      if (e.key === 'Escape') history.back();
      if (e.key === 'ArrowRight') irARef.current(actualRef.current + 1);
      if (e.key === 'ArrowLeft') irARef.current(actualRef.current - 1);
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

  /** Comparte el enlace directo del artículo (menú del teléfono) o lo copia si no se puede. */
  async function compartir() {
    const url = `${location.origin}/p/${p.id}`;
    if (navigator.share) {
      try {
        await navigator.share({ title: p.titulo, text: `${p.titulo} · ${formatearPrecio(p.precio)}`, url });
      } catch {
        // La persona cerró el menú de compartir: no es un error.
      }
      return;
    }
    try {
      await navigator.clipboard.writeText(url);
      avisar('exito', 'Enlace copiado');
    } catch {
      avisar('error', 'No se pudo copiar el enlace.');
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={p.titulo}
      className="aviso-entrada fixed inset-0 z-40 flex flex-col bg-neutral-950 text-white"
    >
      <div className="flex items-center justify-between gap-3 px-4 pb-2 pt-[max(0.75rem,env(safe-area-inset-top))]">
        <div className="min-w-0">
          <p className="truncate text-sm font-medium text-white/80">{p.titulo}</p>
          {varias && (
            <p className="text-xs text-white/50" aria-live="polite">
              Foto {actual + 1} de {fotos.length}
            </p>
          )}
        </div>
        <div className="flex shrink-0 gap-2">
          <button
            onClick={compartir}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
            aria-label={`Compartir ${p.titulo}`}
            title="Compartir"
          >
            <Share2 className="h-[18px] w-[18px]" />
          </button>
          <button
            onClick={cerrar}
            autoFocus
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-white/10 transition hover:bg-white/20"
            aria-label="Cerrar foto"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      <div className="relative min-h-0 flex-1">
        <div
          ref={carrusel}
          className="no-scrollbar flex h-full snap-x snap-mandatory overflow-x-auto"
          onScroll={(e) => {
            const el = e.currentTarget;
            setActual(Math.round(el.scrollLeft / el.clientWidth));
          }}
        >
          {fotos.map((url, i) => (
            <div
              key={url}
              className="flex h-full w-full shrink-0 snap-center items-center justify-center px-2"
              onClick={cerrar}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={url}
                alt={i === 0 ? p.titulo : `${p.titulo}, foto ${i + 1}`}
                onClick={(e) => e.stopPropagation()}
                draggable={false}
                className={`max-h-full max-w-full rounded-lg object-contain ${agotado ? 'grayscale' : ''}`}
              />
            </div>
          ))}
        </div>

        {varias && (
          <>
            <BotonFlecha lado="izquierda" oculto={actual === 0} onClick={() => irA(actual - 1)} />
            <BotonFlecha lado="derecha" oculto={actual === fotos.length - 1} onClick={() => irA(actual + 1)} />
          </>
        )}
      </div>

      {varias && (
        <div className="flex justify-center gap-2 px-4 pt-3">
          {fotos.map((url, i) => (
            <button
              key={url}
              onClick={() => irA(i)}
              aria-label={`Ver foto ${i + 1}`}
              aria-current={i === actual}
              className={`h-14 w-11 overflow-hidden rounded-lg transition ${
                i === actual ? 'ring-2 ring-white' : 'opacity-50 hover:opacity-80'
              }`}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={url} alt="" className="h-full w-full object-cover" />
            </button>
          ))}
        </div>
      )}

      {p.descripcion && (
        <button
          type="button"
          onClick={() => setDescripcionCompleta((v) => !v)}
          aria-expanded={descripcionCompleta}
          className={`mx-4 mt-3 text-left text-sm leading-snug text-white/75 whitespace-pre-line ${
            descripcionCompleta ? 'max-h-[35vh] overflow-y-auto' : 'line-clamp-2'
          }`}
        >
          {p.descripcion}
        </button>
      )}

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

function BotonFlecha({ lado, oculto, onClick }: { lado: 'izquierda' | 'derecha'; oculto: boolean; onClick: () => void }) {
  const Icono = lado === 'izquierda' ? ChevronLeft : ChevronRight;
  return (
    <button
      onClick={onClick}
      tabIndex={oculto ? -1 : 0}
      aria-hidden={oculto}
      aria-label={lado === 'izquierda' ? 'Foto anterior' : 'Foto siguiente'}
      className={`absolute top-1/2 inline-flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-black/40 backdrop-blur transition hover:bg-black/60 ${
        lado === 'izquierda' ? 'left-3' : 'right-3'
      } ${oculto ? 'pointer-events-none opacity-0' : ''}`}
    >
      <Icono className="h-5 w-5" />
    </button>
  );
}
