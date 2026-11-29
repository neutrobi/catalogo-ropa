'use client';

import { useCallback, useRef, useState } from 'react';
import { AlertCircle, CheckCircle2, X } from 'lucide-react';

type TipoAviso = 'exito' | 'error';

interface Aviso {
  id: number;
  tipo: TipoAviso;
  mensaje: string;
}

export function useAvisos() {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const siguienteId = useRef(0);

  const cerrar = useCallback((id: number) => {
    setAvisos((actuales) => actuales.filter((a) => a.id !== id));
  }, []);

  const avisar = useCallback(
    (tipo: TipoAviso, mensaje: string) => {
      const id = ++siguienteId.current;
      setAvisos((actuales) => [...actuales.slice(-2), { id, tipo, mensaje }]);
      setTimeout(() => cerrar(id), tipo === 'error' ? 6000 : 3000);
    },
    [cerrar]
  );

  return { avisos, avisar, cerrar };
}

export function Avisos({ avisos, cerrar }: { avisos: Aviso[]; cerrar: (id: number) => void }) {
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-0 z-50 flex flex-col items-center gap-2 px-4 pb-[max(1rem,env(safe-area-inset-bottom))]"
    >
      {avisos.map((a) => (
        <div
          key={a.id}
          role={a.tipo === 'error' ? 'alert' : 'status'}
          className="aviso-entrada pointer-events-auto flex w-full max-w-sm items-center gap-3 rounded-2xl bg-neutral-900 px-4 py-3 text-sm text-white shadow-lg shadow-black/10"
        >
          {a.tipo === 'exito' ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-400" />
          ) : (
            <AlertCircle className="h-5 w-5 shrink-0 text-red-400" />
          )}
          <p className="flex-1">{a.mensaje}</p>
          <button
            onClick={() => cerrar(a.id)}
            className="-mr-1 rounded-full p-1 text-white/60 hover:text-white"
            aria-label="Cerrar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
