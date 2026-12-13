'use client';

import { useState } from 'react';
import { Eye, EyeOff, Loader2, MessageCircle, PackagePlus, Pencil, ShoppingBag } from 'lucide-react';
import type { Producto } from '@/lib/supabase';
import { formatearPrecio } from '@/lib/config';
import { estaAgotado, fechaOcultamiento, linkApartar, visibleParaClientas } from '@/lib/productos';
import { LISTA_CLIENTAS } from '@/lib/ventas';
import { Contador } from './Contador';

export interface AccionesAdmin {
  onVender: (producto: Producto, cantidad: number, cliente: string) => Promise<boolean>;
  onReponer: (producto: Producto, cantidad: number) => Promise<boolean>;
  onCambiarVisible: (producto: Producto) => Promise<void>;
  onEditar: (producto: Producto) => void;
}

interface Props {
  producto: Producto;
  admin: AccionesAdmin | null;
  onVerImagen: (producto: Producto, indice: number) => void;
}

type Panel = 'vender' | 'reponer' | null;

const fmtFecha = new Intl.DateTimeFormat('es-MX', { weekday: 'short', day: 'numeric', month: 'short' });

export function TarjetaProducto({ producto: p, admin, onVerImagen }: Props) {
  const agotado = estaAgotado(p);

  return (
    <article className="flex flex-col">
      <div className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-neutral-100">
        <Galeria producto={p} apagada={agotado || !p.visible} onVer={(i) => onVerImagen(p, i)} subirPuntos={Boolean(admin)} />
        <div className="pointer-events-none absolute left-2.5 top-2.5 flex flex-wrap gap-1.5">
          {agotado && <Etiqueta>Agotado</Etiqueta>}
          {admin && !p.visible && (
            <Etiqueta oscura>
              <EyeOff className="h-3 w-3" /> Oculto
            </Etiqueta>
          )}
        </div>

        {admin && <PanelesAdmin producto={p} admin={admin} />}
      </div>

      <div className="flex flex-1 flex-col px-0.5 pt-2.5">
        <h3 className="line-clamp-2 text-[13px] leading-snug text-neutral-600">{p.titulo}</h3>
        <div className="mt-1 flex items-baseline justify-between gap-2">
          <p className={`text-[15px] font-semibold ${agotado ? 'text-neutral-400 line-through' : 'text-neutral-900'}`}>
            {formatearPrecio(p.precio)}
          </p>
          {p.talla && <span className="truncate text-[11px] text-neutral-500">Talla {p.talla}</span>}
        </div>

        {admin ? (
          <EstadoAdmin producto={p} />
        ) : (
          !agotado && (
            <div className="mt-auto pt-3">
              <a
                href={linkApartar(p)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-full bg-neutral-900 text-xs font-medium text-white transition hover:bg-neutral-800 active:scale-[0.98]"
              >
                <MessageCircle className="h-3.5 w-3.5" /> Lo quiero
              </a>
            </div>
          )
        )}
      </div>
    </article>
  );
}

/** Fotos del artículo: se deslizan con el dedo y al tocar una se abre en grande. */
function Galeria({
  producto: p,
  apagada,
  onVer,
  subirPuntos,
}: {
  producto: Producto;
  apagada: boolean;
  onVer: (indice: number) => void;
  /** En modo administradora los puntos van más arriba para no chocar con la barra de acciones. */
  subirPuntos: boolean;
}) {
  const [actual, setActual] = useState(0);
  const varias = p.imagenes.length > 1;

  return (
    <>
      <div
        className="no-scrollbar flex h-full w-full snap-x snap-mandatory overflow-x-auto"
        onScroll={(e) => {
          const el = e.currentTarget;
          setActual(Math.round(el.scrollLeft / el.clientWidth));
        }}
      >
        {p.imagenes.map((url, i) => (
          <button
            key={url}
            type="button"
            onClick={() => onVer(i)}
            className="block h-full w-full shrink-0 cursor-zoom-in snap-center"
            aria-label={varias ? `Ver foto ${i + 1} de ${p.titulo}` : `Ver foto de ${p.titulo}`}
          >
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt={i === 0 ? p.titulo : `${p.titulo}, foto ${i + 1}`}
              loading="lazy"
              draggable={false}
              className={`h-full w-full object-cover transition duration-300 ${apagada ? 'opacity-50 grayscale' : ''}`}
            />
          </button>
        ))}
      </div>
      {varias && (
        <div
          className={`pointer-events-none absolute inset-x-0 flex justify-center gap-1 ${subirPuntos ? 'bottom-13' : 'bottom-2.5'}`}
          aria-hidden
        >
          {p.imagenes.map((url, i) => (
            <span
              key={url}
              className={`h-1.5 rounded-full shadow-sm transition-all ${i === actual ? 'w-4 bg-white' : 'w-1.5 bg-white/60'}`}
            />
          ))}
        </div>
      )}
    </>
  );
}

function Etiqueta({ children, oscura = false }: { children: React.ReactNode; oscura?: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.12em] shadow-sm ${
        oscura ? 'bg-neutral-900 text-white' : 'bg-white text-neutral-900'
      }`}
    >
      {children}
    </span>
  );
}

function EstadoAdmin({ producto: p }: { producto: Producto }) {
  let texto: string;
  if (!p.visible) texto = 'Oculto para clientas';
  else if (!estaAgotado(p)) texto = `${p.stock} ${p.stock === 1 ? 'pieza' : 'piezas'}`;
  else if (visibleParaClientas(p)) {
    const limite = fechaOcultamiento(p);
    texto = limite ? `Se muestra agotado hasta el ${fmtFecha.format(limite)}` : 'Agotado';
  } else texto = 'Agotado · ya no lo ven las clientas';

  return <p className="mt-1 text-[11px] leading-snug text-neutral-500">{texto}</p>;
}

function PanelesAdmin({ producto: p, admin }: { producto: Producto; admin: AccionesAdmin }) {
  const [panel, setPanel] = useState<Panel>(null);
  const [cantidad, setCantidad] = useState(1);
  const [cliente, setCliente] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const agotado = estaAgotado(p);

  function abrir(siguiente: Panel) {
    setCantidad(1);
    setCliente('');
    setPanel(siguiente);
  }

  async function confirmar() {
    setOcupado(true);
    let listo = true;
    if (panel === 'vender') listo = await admin.onVender(p, cantidad, cliente);
    if (panel === 'reponer') listo = await admin.onReponer(p, cantidad);
    setOcupado(false);
    if (listo) setPanel(null);
  }

  async function alternarVisible() {
    setOcupado(true);
    await admin.onCambiarVisible(p);
    setOcupado(false);
  }

  return (
    <>
      {/* Barra de acciones sobre la foto */}
      {/* Se adapta al ancho de la tarjeta: en celulares angostos se quita el ícono y se juntan los botones. */}
      <div className="@container absolute inset-x-2 bottom-2">
        <div className="flex gap-1 @min-[10rem]:gap-1.5">
        <button
          onClick={() => abrir(agotado ? 'reponer' : 'vender')}
          className="inline-flex h-9 min-w-0 flex-1 items-center justify-center gap-1.5 rounded-full bg-white/95 px-0.5 text-[11px] font-semibold @min-[8.5rem]:px-1 @min-[8.5rem]:text-xs text-neutral-900 shadow-sm backdrop-blur transition hover:bg-white active:scale-[0.98]"
        >
          {agotado ? (
            <PackagePlus className="hidden h-3.5 w-3.5 shrink-0 @min-[10rem]:block" />
          ) : (
            <ShoppingBag className="hidden h-3.5 w-3.5 shrink-0 @min-[10rem]:block" />
          )}
          <span className="truncate">{agotado ? 'Reponer' : 'Vender'}</span>
        </button>
        <button
          onClick={alternarVisible}
          disabled={ocupado}
          className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-full bg-white/95 text-neutral-700 shadow-sm backdrop-blur transition hover:bg-white active:scale-[0.98] disabled:opacity-60 @min-[10rem]:w-9"
          aria-label={p.visible ? `Ocultar ${p.titulo}` : `Mostrar ${p.titulo}`}
          title={p.visible ? 'Ocultar a clientas' : 'Mostrar a clientas'}
        >
          {p.visible ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
        </button>
        <button
          onClick={() => admin.onEditar(p)}
          className="inline-flex h-9 w-8 shrink-0 items-center justify-center rounded-full bg-white/95 text-neutral-700 shadow-sm backdrop-blur transition hover:bg-white active:scale-[0.98] @min-[10rem]:w-9"
          aria-label={`Editar ${p.titulo}`}
          title="Editar"
        >
          <Pencil className="h-3.5 w-3.5" />
        </button>
        </div>
      </div>

      {panel && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-neutral-950/80 p-3 text-center text-white backdrop-blur-[2px]">
          <div>
            <p className="text-sm font-semibold">{panel === 'vender' ? 'Registrar venta' : 'Reponer piezas'}</p>
            <p className="mt-0.5 text-xs text-white/70">
              {panel === 'vender'
                ? `${p.stock} ${p.stock === 1 ? 'disponible' : 'disponibles'} · ${formatearPrecio(p.precio * cantidad)}`
                : 'Vuelve a mostrarse como disponible'}
            </p>
          </div>
          <div className="w-full max-w-[10rem]">
            <Contador
              valor={cantidad}
              onCambio={setCantidad}
              max={panel === 'vender' ? p.stock : 99}
              etiqueta="Cantidad"
              oscuro
            />
          </div>

          {panel === 'vender' && (
            <input
              type="text"
              value={cliente}
              onChange={(e) => setCliente(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !ocupado && confirmar()}
              placeholder="¿A quién?"
              list={LISTA_CLIENTAS}
              aria-label="Nombre de la clienta (opcional)"
              autoComplete="off"
              maxLength={60}
              className="h-9 w-full max-w-[10rem] rounded-full bg-white/15 px-3.5 text-center text-base text-white placeholder:text-white/50 outline-none transition focus:bg-white/25 sm:text-xs"
            />
          )}

          <div className="grid w-full max-w-[10rem] grid-cols-2 gap-1.5">
            <button
              onClick={() => setPanel(null)}
              disabled={ocupado}
              className="h-9 rounded-full bg-white/15 text-xs font-medium transition hover:bg-white/25"
            >
              Cancelar
            </button>
            <button
              onClick={confirmar}
              disabled={ocupado}
              className="inline-flex h-9 items-center justify-center gap-1 rounded-full bg-white text-xs font-semibold text-neutral-900 transition hover:bg-neutral-100 disabled:opacity-70"
            >
              {ocupado && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {panel === 'vender' ? 'Registrar' : 'Agregar'}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
