'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, ImageIcon, Loader2, Trash2 } from 'lucide-react';
import type { Producto } from '@/lib/supabase';
import { CATEGORIAS, mensajeError, type Categoria } from '@/lib/config';
import { actualizarProducto, publicarProducto } from '@/lib/productos';
import { Contador } from './Contador';
import { claseBotonPrimario, claseBotonSecundario, claseCampo, claseEtiqueta } from './estilos';

interface Props {
  /** Si viene, el formulario edita ese artículo; si no, da de alta uno nuevo. */
  producto?: Producto | null;
  onGuardado: (producto: Producto) => void;
  onCerrar: () => void;
  /** Solo en edición: elimina el artículo. */
  onEliminar?: (producto: Producto) => Promise<void>;
}

export function FormularioProducto({ producto, onGuardado, onCerrar, onEliminar }: Props) {
  const editando = Boolean(producto);

  const [archivo, setArchivo] = useState<File | null>(null);
  const [vistaPrevia, setVistaPrevia] = useState<string | null>(producto?.imagen_url ?? null);
  const [vistaFallo, setVistaFallo] = useState(false);
  const [titulo, setTitulo] = useState(producto?.titulo ?? '');
  const [precio, setPrecio] = useState(producto ? String(producto.precio) : '');
  const [categoria, setCategoria] = useState<Categoria>(producto?.categoria ?? 'Ropa');
  const [talla, setTalla] = useState(producto?.talla ?? '');
  const [piezas, setPiezas] = useState(producto?.stock ?? 1);
  const [enviando, setEnviando] = useState(false);
  const [confirmandoBorrado, setConfirmandoBorrado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const urlLocal = useRef<string | null>(null);
  useEffect(() => () => {
    if (urlLocal.current) URL.revokeObjectURL(urlLocal.current);
  }, []);

  function elegirFoto(f: File | null) {
    if (!f) return;
    if (urlLocal.current) URL.revokeObjectURL(urlLocal.current);
    urlLocal.current = URL.createObjectURL(f);
    setArchivo(f);
    setVistaPrevia(urlLocal.current);
    setVistaFallo(false);
    setError(null);
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const precioNum = Number(precio.replace(/[$,\s]/g, ''));

    if (!archivo && !editando) return setError('Agrega una foto del artículo.');
    if (!titulo.trim()) return setError('Escribe un nombre para el artículo.');
    if (!Number.isFinite(precioNum) || precioNum <= 0) return setError('Escribe un precio válido.');

    const datos = { titulo: titulo.trim(), precio: precioNum, categoria, talla: talla.trim(), stock: piezas };

    setEnviando(true);
    setError(null);
    try {
      const guardado = producto
        ? await actualizarProducto(producto, { ...datos, archivo })
        : await publicarProducto({ ...datos, archivo: archivo! });
      onGuardado(guardado);
    } catch (err) {
      setError(mensajeError(err, editando ? 'No se pudieron guardar los cambios.' : 'No se pudo publicar el artículo.'));
    } finally {
      setEnviando(false);
    }
  }

  async function eliminar() {
    if (!producto || !onEliminar) return;
    setEnviando(true);
    await onEliminar(producto);
    setEnviando(false);
  }

  return (
    <section className="border-b border-neutral-200 bg-white">
      <form onSubmit={guardar} noValidate className="mx-auto max-w-md space-y-4 px-4 py-5">
        <h2 className="text-base font-semibold">{editando ? 'Editar artículo' : 'Nuevo artículo'}</h2>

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
                  Cambiar foto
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

        <div className="grid grid-cols-[1fr_auto] gap-3">
          <div className="min-w-0">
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
          <div className="w-36">
            <span className={claseEtiqueta}>Piezas</span>
            <Contador valor={piezas} onCambio={setPiezas} min={editando ? 0 : 1} etiqueta="Piezas disponibles" />
          </div>
        </div>

        {editando && piezas === 0 && (
          <p className="text-xs text-neutral-500">Con 0 piezas se mostrará como agotado.</p>
        )}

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
                <Loader2 className="h-4 w-4 animate-spin" /> {editando ? 'Guardando…' : 'Publicando…'}
              </>
            ) : editando ? (
              'Guardar cambios'
            ) : (
              'Publicar'
            )}
          </button>
        </div>

        {editando && onEliminar && (
          <div className="border-t border-neutral-100 pt-4">
            {confirmandoBorrado ? (
              <div className="flex items-center justify-between gap-3 rounded-xl bg-red-50 px-3 py-2.5">
                <p className="text-sm text-red-700">¿Eliminar? No se puede deshacer.</p>
                <div className="flex shrink-0 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setConfirmandoBorrado(false)}
                    disabled={enviando}
                    className="h-9 rounded-full px-3 text-sm font-medium text-neutral-600 hover:bg-white"
                  >
                    No
                  </button>
                  <button
                    type="button"
                    onClick={eliminar}
                    disabled={enviando}
                    className="inline-flex h-9 items-center gap-1.5 rounded-full bg-red-600 px-3.5 text-sm font-medium text-white disabled:opacity-70"
                  >
                    {enviando && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Eliminar
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setConfirmandoBorrado(true)}
                className="inline-flex h-9 items-center gap-1.5 rounded-full px-1 text-sm font-medium text-red-600 hover:text-red-700"
              >
                <Trash2 className="h-4 w-4" /> Eliminar artículo
              </button>
            )}
          </div>
        )}
      </form>
    </section>
  );
}
