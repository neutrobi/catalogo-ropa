'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { Ellipsis, EllipsisVertical, Share, SquarePlus, X } from 'lucide-react';
import { NOMBRE_TIENDA } from '@/lib/config';
import { claseBotonPrimario } from './estilos';

// Invitación para que las clientas instalen la tienda en su celular (PWA).
// Android/Chrome: se instala con un toque. iPhone: se muestran los pasos, porque Safari no permite instalar desde la página.

interface EventoInstalacion extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

// El navegador avisa que se puede instalar muy pronto al cargar: se escucha desde que se carga este archivo.
let eventoInstalar: EventoInstalacion | null = null;
let instaladaAhora = false;
const oyentes = new Set<() => void>();
const avisarOyentes = () => oyentes.forEach((o) => o());

if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // Se muestra nuestra invitación en vez del aviso del navegador.
    eventoInstalar = e as EventoInstalacion;
    avisarOyentes();
  });
  window.addEventListener('appinstalled', () => {
    eventoInstalar = null;
    instaladaAhora = true;
    avisarOyentes();
  });
}

type Plataforma = 'instalada' | 'escritorio' | 'iphone' | 'android' | 'otra-app';

function detectarPlataforma(): Plataforma {
  const ua = navigator.userAgent;
  const enPantallaDeInicio =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  if (enPantallaDeInicio || instaladaAhora) return 'instalada';
  // Navegadores dentro de Facebook, Instagram o TikTok no permiten instalar.
  if (/FBAN|FBAV|FB_IAB|Instagram|musical_ly|BytedanceWebview/i.test(ua)) return 'otra-app';
  if (/iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1)) return 'iphone';
  if (/Android/i.test(ua)) return 'android';
  return 'escritorio';
}

const suscribir = (avisar: () => void) => {
  oyentes.add(avisar);
  return () => oyentes.delete(avisar);
};

const LLAVE_POSPUESTA = 'invitacion-app-pospuesta';
const DIAS_POSPUESTA = 10;
const SEGUNDOS_ANTES = 12;

function pospuesta() {
  try {
    return Number(localStorage.getItem(LLAVE_POSPUESTA) ?? 0) > Date.now();
  } catch {
    return false;
  }
}

function posponer() {
  try {
    localStorage.setItem(LLAVE_POSPUESTA, String(Date.now() + DIAS_POSPUESTA * 86_400_000));
  } catch {}
}

interface Props {
  /** Mientras hay algo abierto encima (el visor de fotos), la invitación espera. */
  pausada: boolean;
  /** Se incrementa desde el enlace del pie de página para abrir la invitación a mano. */
  abrirManual: number;
}

export function InvitacionApp({ pausada, abrirManual }: Props) {
  const plataforma = useSyncExternalStore(suscribir, detectarPlataforma, () => 'instalada' as Plataforma);
  const evento = useSyncExternalStore(suscribir, () => eventoInstalar, () => null);
  const [lista, setLista] = useState(false); // Ya pasó el tiempo o la clienta ya exploró un poco.
  const [cerrada, setCerrada] = useState(false);
  const [pasos, setPasos] = useState(false);
  const [manual, setManual] = useState(0);

  // Aparece después de unos segundos o al bajar por el catálogo, no de golpe al entrar.
  useEffect(() => {
    if (plataforma === 'instalada' || plataforma === 'escritorio' || pospuesta()) return;
    const mostrar = () => setLista(true);
    const temporizador = setTimeout(mostrar, SEGUNDOS_ANTES * 1000);
    const alBajar = () => window.scrollY > 900 && mostrar();
    window.addEventListener('scroll', alBajar, { passive: true });
    return () => {
      clearTimeout(temporizador);
      window.removeEventListener('scroll', alBajar);
    };
  }, [plataforma]);

  // Desde el pie de página: abre directo (con el botón de instalar o con los pasos).
  if (abrirManual !== manual) {
    setManual(abrirManual);
    if (abrirManual > 0) {
      setCerrada(false);
      setLista(true);
      if (!evento) setPasos(true);
    }
  }

  if (plataforma === 'instalada' || cerrada || !lista) return null;
  if (plataforma === 'escritorio' && !evento && !pasos) return null;

  function ahoraNo() {
    posponer();
    setCerrada(true);
    setPasos(false);
  }

  async function instalar() {
    if (!evento) return setPasos(true);
    await evento.prompt();
    const { outcome } = await evento.userChoice;
    eventoInstalar = null;
    avisarOyentes();
    if (outcome === 'accepted') setCerrada(true);
    else ahoraNo();
  }

  if (pasos) return <PasosInstalar plataforma={plataforma} onCerrar={ahoraNo} />;
  if (pausada) return null;

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
      <div
        role="dialog"
        aria-label={`Instalar ${NOMBRE_TIENDA}`}
        className="aviso-entrada flex w-full max-w-sm items-center gap-3 rounded-2xl border border-neutral-200 bg-white p-3 shadow-xl shadow-black/10"
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icon/192" alt="" width={44} height={44} className="h-11 w-11 shrink-0 rounded-xl" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold leading-tight">Ten {NOMBRE_TIENDA} en tu celular</p>
          <p className="mt-0.5 text-xs leading-snug text-neutral-500">Ve las novedades con un toque, sin buscar el enlace.</p>
        </div>
        <div className="flex shrink-0 flex-col items-stretch gap-1">
          <button onClick={instalar} className="h-8 rounded-full bg-neutral-900 px-3.5 text-xs font-medium text-white active:scale-[0.98]">
            {evento ? 'Instalar' : 'Ver cómo'}
          </button>
          <button onClick={ahoraNo} className="h-7 rounded-full px-2 text-[11px] text-neutral-500">
            Ahora no
          </button>
        </div>
      </div>
    </div>
  );
}

/** Pasos en pantalla, con los mismos íconos que verá la clienta en su navegador. */
function PasosInstalar({ plataforma, onCerrar }: { plataforma: Plataforma; onCerrar: () => void }) {
  const pasos: { icono: React.ReactNode; texto: React.ReactNode }[] =
    plataforma === 'iphone'
      ? [
          {
            icono: <Share className="h-4 w-4" />,
            texto: (
              <>
                Toca <b>Compartir</b> en la barra del navegador. Si no lo ves, toca primero <Ellipsis className="inline h-4 w-4 align-[-3px]" />.
              </>
            ),
          },
          {
            icono: <SquarePlus className="h-4 w-4" />,
            texto: (
              <>
                Elige <b>Agregar a pantalla de inicio</b>. Si no aparece, desliza la lista hacia arriba.
              </>
            ),
          },
          { icono: <span className="text-xs font-semibold">OK</span>, texto: <>Toca <b>Agregar</b>. ¡Listo! Ya tienes el ícono.</> },
        ]
      : plataforma === 'otra-app'
        ? [
            { icono: <Ellipsis className="h-4 w-4" />, texto: <>Toca el menú <b>⋯</b> de la esquina.</> },
            { icono: <Share className="h-4 w-4" />, texto: <>Elige <b>Abrir en el navegador</b> (Safari o Chrome).</> },
            { icono: <SquarePlus className="h-4 w-4" />, texto: <>Ahí toca otra vez «Instalar app» al final de la página.</> },
          ]
        : [
            { icono: <EllipsisVertical className="h-4 w-4" />, texto: <>Toca el menú <b>⋮</b> del navegador.</> },
            {
              icono: <SquarePlus className="h-4 w-4" />,
              texto: (
                <>
                  Elige <b>Instalar app</b> o <b>Agregar a pantalla de inicio</b>.
                </>
              ),
            },
            { icono: <span className="text-xs font-semibold">OK</span>, texto: <>Confirma. ¡Listo! Ya tienes el ícono.</> },
          ];

  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40 sm:items-center" onClick={onCerrar}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`Cómo instalar ${NOMBRE_TIENDA}`}
        onClick={(e) => e.stopPropagation()}
        className="aviso-entrada w-full max-w-sm rounded-t-3xl bg-white p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-2xl sm:rounded-3xl"
      >
        <div className="flex items-start gap-3">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/icon/192" alt="" width={48} height={48} className="h-12 w-12 rounded-xl" />
          <div className="flex-1">
            <p className="font-semibold">Instala {NOMBRE_TIENDA}</p>
            <p className="text-xs text-neutral-500">Gratis, sin tienda de apps y casi sin ocupar espacio.</p>
          </div>
          <button onClick={onCerrar} className="-mr-1 -mt-1 rounded-full p-1.5 text-neutral-400" aria-label="Cerrar">
            <X className="h-5 w-5" />
          </button>
        </div>
        <ol className="mt-4 space-y-3">
          {pasos.map((paso, i) => (
            <li key={i} className="flex items-center gap-3 text-sm text-neutral-700">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-neutral-100 text-neutral-900">
                {paso.icono}
              </span>
              <span className="leading-snug">{paso.texto}</span>
            </li>
          ))}
        </ol>
        <button onClick={onCerrar} className={`${claseBotonPrimario} mt-5 w-full`}>
          Entendido
        </button>
      </div>
    </div>
  );
}

/** Para el enlace del pie: solo tiene sentido si aún no está instalada. */
export function usePuedeInstalar() {
  const plataforma = useSyncExternalStore(suscribir, detectarPlataforma, () => 'instalada' as Plataforma);
  const evento = useSyncExternalStore(suscribir, () => eventoInstalar, () => null);
  return plataforma !== 'instalada' && (plataforma !== 'escritorio' || Boolean(evento));
}
