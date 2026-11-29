'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, ImageIcon, Loader2 } from 'lucide-react';
import type { Producto } from '@/lib/supabase';
import { CATEGORIAS, mensajeError, type Categoria } from '@/lib/config';
import { publicarProducto } from '@/lib/productos';
import { claseBotonPrimario, claseBotonSecundario, claseCampo, claseEtiqueta } from './estilos';

interface Props {
  onPublicado: (producto: Producto) => void;
  onCerrar: () => void;
}

export function FormularioProducto({ onPublicado, onCerrar }: Props) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(null);
  const [vistaFallo, setVistaFallo] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [precio, setPrecio] = useState('');
  const [categoria, setCategoria] = useState<Categoria>('Ropa');
  const [talla, setTalla] = useState('');
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const urlActual = useRef<string | null>(null);
  useEffect(() => () => {
    if (urlActual.current) URL.revokeObjectURL(urlActual.current);
  }, []);

  function elegirFoto(f: File | null) {
    if (urlActual.current) URL.revokeObjectURL(urlActual.current);
    urlActual.current = f ? URL.createObjectURL(f) : null;
    setArchivo(f);
    setVistaPrevia(urlActual.current);
    setVistaFallo(false);
    setError(null);
  }

  async function publicar(e: React.FormEvent) {
    e.preventDefault();
    const precioNum = Number(precio.replace(/[$,\s]/g, ''));

    if (!archivo) return setError('Agrega una foto del artículo.');
    if (!titulo.trim()) return setError('Escribe un nombre para el artículo.');
    if (!Number.isFinite(precioNum) || precioNum <= 0) return setError('Escribe un precio válido.');

    setEnviando(true);
    setError(null);
    try {
      const producto = await publicarProducto({
        archivo,
        titulo: titulo.trim(),
        precio: precioNum,
        categoria,
        talla: talla.trim(),
      });
      onPublicado(producto);
    } catch (err) {
      setError(mensajeError(err, 'No se pudo publicar el artículo.'));
    } finally {
      setEnviando(false);
    }
  }

  return (
    <section className="border-b border-neutral-200 bg-white">
      <form onSubmit={publicar} noValidate className="mx-auto max-w-md space-y-4 px-4 py-5">
        <h2 className="text-base font-semibold">Nuevo artículo</h2>

        <div className="flex gap-4">
          <label className="relative flex aspect-[3/4] w-28 shrink-0 cursor-pointer flex-col items-center justify-center gap-1.5 overflow-hidden rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 text-neutral-500 transition hover:border-neutral-400">
            {vistaPrevia && !vistaFallo ? (
              <>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={vistaPrevia}
                  alt="Vista previa"
                  onError={() => setVistaFallo(true)}
                  className="absolute inset-0 h-full w-full object-cover"
                />
                <span className="absolute inset-x-1.5 bottom-1.5 rounded-lg bg-black/60 py-1 text-center text-[11px] font-medium text-white">
                  Cambiar
                </span>
              </>
            ) : archivo ? (
              <>
                <ImageIcon className="h-6 w-6" />
                <span className="px-2 text-center text-[11px] leading-tight">Foto lista</span>
              </>
            ) : (
              <>
                <Camera className="h-6 w-6" />
                <span className="text-xs font-medium">Agregar foto</span>
              </>
            )}
            <input
              type="file"
              accept="image/*,.heic,.heif"
              onChange={(e) => elegirFoto(e.target.files?.[0] ?? null)}
              className="sr-only"
            />
          </label>

          <div className="flex min-w-0 flex-1 flex-col gap-3">
            <div>
              <label htmlFor="titulo" className={claseEtiqueta}>Nombre</label>
              <input
                id="titulo"
                type="text"
                placeholder="Blusa satinada"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                className={claseCampo}
              />
            </div>
            <div>
              <label htmlFor="precio" className={claseEtiqueta}>Precio</label>
              <div className="relative">
                <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-neutral-400">$</span>
                <input
                  id="precio"
                  type="text"
                  inputMode="decimal"
                  placeholder="350"
                  value={precio}
                  onChange={(e) => setPrecio(e.target.value)}
                  className={`${claseCampo} pl-7`}
                />
              </div>
            </div>
          </div>
        </div>

        <div>
          <span className={claseEtiqueta}>Categoría</span>
          <div className="grid grid-cols-3 gap-1 rounded-xl bg-neutral-100 p-1">
            {CATEGORIAS.map((cat) => (
              <button
                key={cat}
                type="button"
                aria-pressed={categoria === cat}
                onClick={() => setCategoria(cat)}
                className={`h-9 rounded-lg text-sm font-medium transition ${
                  categoria === cat ? 'bg-white text-neutral-900 shadow-sm' : 'text-neutral-500'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        </div>

        <div>
          <label htmlFor="talla" className={claseEtiqueta}>
            Talla o detalle <span className="font-normal text-neutral-400">(opcional)</span>
          </label>
          <input
            id="talla"
            type="text"
            placeholder="M, 24, Unitalla…"
            value={talla}
            onChange={(e) => setTalla(e.target.value)}
            className={claseCampo}
          />
        </div>

        {error && (
          <p role="alert" className="flex items-start gap-2 rounded-xl bg-red-50 px-3 py-2.5 text-sm text-red-700">
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> {error}
          </p>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button type="button" onClick={onCerrar} disabled={enviando} className={claseBotonSecundario}>
            Cancelar
          </button>
          <button type="submit" disabled={enviando} className={claseBotonPrimario}>
            {enviando ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Publicando…
              </>
            ) : (
              'Publicar'
            )}
          </button>
        </div>
      </form>
    </section>
  );
}
