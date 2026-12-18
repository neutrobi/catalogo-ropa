'use client';

import { useEffect, useRef, useState } from 'react';
import { AlertCircle, Camera, ImagePlus, Loader2, Trash2, X } from 'lucide-react';
import type { Producto } from '@/lib/supabase';
import { CATEGORIAS, mensajeError, type Categoria } from '@/lib/config';
import { MAX_FOTOS, type FotoProducto } from '@/lib/productos';
import { editarSeguro, publicarSeguro } from '@/lib/sincronizacion';
import { Contador } from './Contador';
import { claseBotonPrimario, claseBotonSecundario, claseCampo, claseEtiqueta } from './estilos';

interface Props {
  /** Si viene, el formulario edita ese artículo; si no, da de alta uno nuevo. */
  producto?: Producto | null;
  /** enCola: se guardó en el teléfono y se subirá al volver la conexión. */
  onGuardado: (producto: Producto, enCola: boolean) => void;
  onCerrar: () => void;
  /** Solo en edición: elimina el artículo. */
  onEliminar?: (producto: Producto) => Promise<void>;
}

/** Debe coincidir con la regla de la migración 006. */
const MAX_DESCRIPCION = 600;

/** Copia el archivo elegido a memoria, para no depender del permiso de lectura del teléfono. */
async function copiarEnMemoria(archivo: File): Promise<File> {
  const bytes = await archivo.arrayBuffer();
  return new File([bytes], archivo.name, { type: archivo.type, lastModified: archivo.lastModified });
}

interface FotoForm {
  id: string;
  foto: FotoProducto;
  /** URL para la miniatura (la pública o una local blob:). */
  vista: string;
}

export function FormularioProducto({ producto, onGuardado, onCerrar, onEliminar }: Props) {
  const editando = Boolean(producto);

  const [fotos, setFotos] = useState<FotoForm[]>(() =>
    (producto?.imagenes ?? []).map((url) => ({ id: url, foto: url, vista: url }))
  );
  const [titulo, setTitulo] = useState(producto?.titulo ?? '');
  const [precio, setPrecio] = useState(producto ? String(producto.precio) : '');
  const [categoria, setCategoria] = useState<Categoria>(producto?.categoria ?? 'Ropa');
  const [talla, setTalla] = useState(producto?.talla ?? '');
  const [descripcion, setDescripcion] = useState(producto?.descripcion ?? '');
  const [piezas, setPiezas] = useState(producto?.stock ?? 1);
  const [enviando, setEnviando] = useState(false);
  const [confirmandoBorrado, setConfirmandoBorrado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Vistas previas locales (blob:) que hay que liberar al cerrar el formulario.
  const urlsLocales = useRef<Set<string>>(new Set());
  useEffect(() => {
    const urls = urlsLocales.current;
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, []);

  async function agregarFotos(lista: File[]) {
    if (!lista.length) return;
    const espacio = MAX_FOTOS - fotos.length;
    // En Android el permiso para leer una foto elegida caduca al poco tiempo: se copia a memoria
    // ahora mismo para que al publicar (minutos después) se pueda seguir leyendo.
    const copias = await Promise.allSettled(lista.slice(0, espacio).map(copiarEnMemoria));
    const nuevas = copias.flatMap((r) => {
      if (r.status === 'rejected') return [];
      const vista = URL.createObjectURL(r.value);
      urlsLocales.current.add(vista);
      return [{ id: vista, foto: r.value, vista }];
    });
    setFotos((actuales) => [...actuales, ...nuevas].slice(0, MAX_FOTOS));

    const fallidas = copias.filter((r) => r.status === 'rejected').length;
    if (fallidas) {
      setError(
        `No se pudo leer ${fallidas === 1 ? 'una foto' : `${fallidas} fotos`} del teléfono. ` +
          'Si está en Google Fotos sin descargar, conéctate a internet o descárgala primero y vuelve a elegirla.'
      );
    } else {
      setError(lista.length > espacio ? `Solo caben ${MAX_FOTOS} fotos por artículo.` : null);
    }
  }

  function quitarFoto(id: string) {
    setFotos((actuales) => actuales.filter((f) => f.id !== id));
  }

  function hacerPortada(id: string) {
    setFotos((actuales) => {
      const elegida = actuales.find((f) => f.id === id);
      return elegida ? [elegida, ...actuales.filter((f) => f.id !== id)] : actuales;
    });
  }

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const precioNum = Number(precio.replace(/[$,\s]/g, ''));

    if (fotos.length === 0) return setError('Agrega al menos una foto del artículo.');
    if (!titulo.trim()) return setError('Escribe un nombre para el artículo.');
    if (!Number.isFinite(precioNum) || precioNum <= 0) return setError('Escribe un precio válido.');

    const datos = {
      titulo: titulo.trim(),
      precio: precioNum,
      categoria,
      talla: talla.trim(),
      descripcion: descripcion.trim(),
      stock: piezas,
      fotos: fotos.map((f) => f.foto),
    };

    setEnviando(true);
    setError(null);
    try {
      const { valor, enCola } = producto ? await editarSeguro(producto, datos) : await publicarSeguro(datos);
      onGuardado(valor, enCola);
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

        <div>
          <span className={claseEtiqueta}>
            Fotos <span className="font-normal text-neutral-400">(hasta {MAX_FOTOS}; la primera es la portada)</span>
          </span>
          <div className="grid grid-cols-3 gap-2">
            {fotos.map((f, i) => (
              <div key={f.id} className="relative aspect-[3/4] overflow-hidden rounded-2xl bg-neutral-100">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={f.vista} alt={`Foto ${i + 1}`} className="h-full w-full object-cover" />
                <button
                  type="button"
                  onClick={() => quitarFoto(f.id)}
                  disabled={enviando}
                  className="absolute right-1.5 top-1.5 inline-flex h-7 w-7 items-center justify-center rounded-full bg-black/60 text-white transition hover:bg-black/75"
                  aria-label={`Quitar foto ${i + 1}`}
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                {i === 0 ? (
                  <span className="absolute inset-x-1.5 bottom-1.5 rounded-lg bg-white/90 py-1 text-center text-[11px] font-semibold text-neutral-900">
                    Portada
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => hacerPortada(f.id)}
                    disabled={enviando}
                    className="absolute inset-x-1.5 bottom-1.5 rounded-lg bg-black/60 py-1 text-center text-[11px] font-medium text-white transition hover:bg-black/75"
                  >
                    Hacer portada
                  </button>
                )}
              </div>
            ))}
            {fotos.length < MAX_FOTOS && (
              <label className="flex aspect-[3/4] cursor-pointer flex-col items-center justify-center gap-1.5 rounded-2xl border border-dashed border-neutral-300 bg-neutral-50 text-neutral-500 transition hover:border-neutral-400">
                {fotos.length === 0 ? <Camera className="h-6 w-6" /> : <ImagePlus className="h-6 w-6" />}
                <span className="px-2 text-center text-xs font-medium">
                  {fotos.length === 0 ? 'Agregar fotos' : 'Otra foto'}
                </span>
                <input
                  type="file"
                  accept="image/*,.heic,.heif"
                  multiple
                  disabled={enviando}
                  onChange={async (e) => {
                    const input = e.currentTarget;
                    // Primero se leen las fotos y después se limpia el campo (limpiarlo antes puede soltar el permiso).
                    await agregarFotos(Array.from(input.files ?? []));
                    input.value = '';
                  }}
                  className="sr-only"
                />
              </label>
            )}
          </div>
        </div>

        <div className="grid grid-cols-[1fr_8rem] gap-3">
          <div className="min-w-0">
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

        <div>
          <label htmlFor="descripcion" className={claseEtiqueta}>
            Descripción <span className="font-normal text-neutral-400">(opcional)</span>
          </label>
          <textarea
            id="descripcion"
            rows={3}
            maxLength={MAX_DESCRIPCION}
            placeholder="Tela, medidas, cómo queda, detalles…"
            value={descripcion}
            onChange={(e) => setDescripcion(e.target.value)}
            className={`${claseCampo} h-auto resize-y py-2.5 leading-snug`}
          />
          {descripcion.length > MAX_DESCRIPCION - 100 && (
            <p className="mt-1 text-right text-xs text-neutral-400">
              {descripcion.length}/{MAX_DESCRIPCION}
            </p>
          )}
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
