'use client';

import { useEffect, useState } from 'react';
import { supabase, Producto } from '@/lib/supabase';
import imageCompression from 'browser-image-compression';
import { Lock, LogOut, Plus, Trash2, CheckCircle, MessageCircle, Loader2 } from 'lucide-react';

export default function CatalogoApp() {
  const [productos, setProductos] = useState<Producto[]>([]);
  const [filtro, setFiltro] = useState<string>('Todo');
  const [cargando, setCargando] = useState(true);

  // Estados de sesión (Admin)
  const [user, setUser] = useState<any>(null);
  const [mostrarLogin, setMostrarLogin] = useState(false);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');

  // Estados de nuevo producto
  const [mostrarForm, setMostrarForm] = useState(false);
  const [titulo, setTitulo] = useState('');
  const [precio, setPrecio] = useState('');
  const [categoria, setCategoria] = useState<'Ropa' | 'Zapatos' | 'Accesorios'>('Ropa');
  const [talla, setTalla] = useState('');
  const [archivo, setArchivo] = useState<File | null>(null);
  const [subiendo, setSubiendo] = useState(false);

  const whatsappNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '';

  useEffect(() => {
    cargarProductos();
    supabase.auth.getSession().then(({ data: { session } }) => {
      setUser(session?.user ?? null);
    });
  }, []);

  async function cargarProductos() {
    setCargando(true);
    const { data, error } = await supabase
      .from('productos')
      .select('*')
      .order('vendido', { ascending: true }) // Disponibles primero
      .order('created_at', { ascending: false }); // Más nuevos arriba

    if (!error && data) setProductos(data);
    setCargando(false);
  }

  async function handleLogin(e: React.FormEvent) {
    e.preventDefault();
    const { data, error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) {
      alert('Error al entrar: ' + error.message);
    } else {
      setUser(data.user);
      setMostrarLogin(false);
    }
  }

  async function handleLogout() {
    await supabase.auth.signOut();
    setUser(null);
    setMostrarForm(false);
  }

  async function handleSubirProducto(e: React.FormEvent) {
  e.preventDefault();
  if (!archivo || !titulo || !precio) return;

  setSubiendo(true);
  try {
    let archivoParaProcesar: File = archivo;

    const esHeic =
      archivo.type === 'image/heic' ||
      archivo.type === 'image/heif' ||
      /\.(heic|heif)$/i.test(archivo.name);

    if (esHeic) {
      try {
        const heic2any = (await import('heic2any')).default;
        const convertedBlob = await heic2any({
          blob: archivo,
          toType: 'image/jpeg',
          quality: 0.85,
        });
        const blobFinal = Array.isArray(convertedBlob) ? convertedBlob[0] : convertedBlob;
        const nuevoNombre = archivo.name.replace(/\.(heic|heif)$/i, '.jpg');
        archivoParaProcesar = new File([blobFinal], nuevoNombre, { type: 'image/jpeg' });
      } catch (heicErr: any) {
        // Si el archivo en realidad ya es JPEG/PNG pero tiene extensión .HEIC, probamos compresión directa
        if (archivo.type === 'image/jpeg' || archivo.type === 'image/png' || archivo.type === 'image/webp') {
          archivoParaProcesar = archivo;
        } else {
          throw new Error(
            'Este archivo HEIC no es compatible en este navegador. Guarda o exporta la foto en JPG/PNG o activa "Más compatible" en la cámara del iPhone.'
          );
        }
      }
    }

    const opcionesCompresion = {
      maxSizeMB: 0.25,
      maxWidthOrHeight: 1080,
      useWebWorker: true,
      fileType: 'image/jpeg',
    };
    const imagenComprimida = await imageCompression(archivoParaProcesar, opcionesCompresion);

    const nombreBase = archivoParaProcesar.name
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9]/g, '');
    const nombreArchivo = `${Date.now()}-${nombreBase || 'prenda'}.jpg`;

    const { error: uploadError } = await supabase.storage
      .from('productos')
      .upload(nombreArchivo, imagenComprimida, {
        contentType: 'image/jpeg',
      });

    if (uploadError) throw uploadError;

    const { data: urlData } = supabase.storage
      .from('productos')
      .getPublicUrl(nombreArchivo);

    const { error: dbError } = await supabase.from('productos').insert([
      {
        titulo,
        precio: parseFloat(precio),
        categoria,
        talla,
        imagen_url: urlData.publicUrl,
        vendido: false,
      },
    ]);

    if (dbError) throw dbError;

    setTitulo('');
    setPrecio('');
    setTalla('');
    setArchivo(null);
    setMostrarForm(false);
    cargarProductos();
  } catch (err: any) {
    alert('Error al subir: ' + (err?.message || 'No se pudo procesar la imagen'));
  } finally {
    setSubiendo(false);
  }
}

  async function toggleVendido(producto: Producto) {
    const { error } = await supabase
      .from('productos')
      .update({ vendido: !producto.vendido })
      .eq('id', producto.id);

    if (!error) cargarProductos();
  }

  async function eliminarProducto(producto: Producto) {
    if (!confirm('¿Segura que quieres borrar este artículo?')) return;
    
    // Extraer nombre del archivo de la URL
    const fileName = producto.imagen_url.split('/').pop();
    if (fileName) {
      await supabase.storage.from('productos').remove([fileName]);
    }

    await supabase.from('productos').delete().eq('id', producto.id);
    cargarProductos();
  }

  const productosFiltrados = productos.filter((p) =>
    filtro === 'Todo' ? true : p.categoria === filtro
  );

  const generarLinkWhatsApp = (p: Producto) => {
    const mensaje = `Hola! Me interesa este artículo del catálogo:\n*${p.titulo}* ${p.talla ? `(Talla: ${p.talla})` : ''}\nPrecio: $${p.precio}\nFoto: ${p.imagen_url}`;
    return `https://wa.me/${whatsappNumber}?text=${encodeURIComponent(mensaje)}`;
  };

  return (
    <div className="min-h-screen bg-neutral-50 text-neutral-900 pb-20">
      {/* Header */}
      <header className="sticky top-0 z-20 bg-white/90 backdrop-blur-md border-b border-neutral-200 px-4 py-3 flex justify-between items-center">
        <div>
          <h1 className="text-lg font-bold tracking-tight">Catálogo Disponible</h1>
          <p className="text-xs text-neutral-500">Actualizado diariamente</p>
        </div>
        
        {!user ? (
          <button
            onClick={() => setMostrarLogin(!mostrarLogin)}
            className="p-2 text-neutral-400 hover:text-neutral-700"
            aria-label="Acceso administradora"
          >
            <Lock className="w-4 h-4" />
          </button>
        ) : (
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMostrarForm(!mostrarForm)}
              className="bg-black text-white text-xs font-medium px-3 py-2 rounded-full flex items-center gap-1 shadow-sm"
            >
              <Plus className="w-4 h-4" /> Subir
            </button>
            <button onClick={handleLogout} className="p-2 text-neutral-500">
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        )}
      </header>

      {/* Modal Login Admin */}
      {mostrarLogin && !user && (
        <div className="p-4 bg-white border-b border-neutral-200 shadow-sm">
          <form onSubmit={handleLogin} className="max-w-sm mx-auto space-y-3">
            <p className="text-sm font-semibold">Acceso para administrar catálogo</p>
            <input
              type="email"
              placeholder="Correo"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
              required
            />
            <input
              type="password"
              placeholder="Contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full border rounded-lg px-3 py-2 text-sm"
              required
            />
            <button type="submit" className="w-full bg-black text-white py-2 rounded-lg text-sm font-medium">
              Entrar
            </button>
          </form>
        </div>
      )}

      {/* Formulario Subir Producto (Solo visible para ella) */}
      {user && mostrarForm && (
        <div className="p-4 bg-white border-b border-neutral-200 shadow-md">
          <form onSubmit={handleSubirProducto} className="max-w-md mx-auto space-y-3">
            <h2 className="font-semibold text-sm">Agregar nuevo artículo</h2>
            
            <div>
              <label className="block text-xs text-neutral-500 mb-1">Foto (Cámara o Galería)</label>
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setArchivo(e.target.files?.[0] || null)}
                className="w-full text-sm file:mr-3 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-xs file:font-semibold file:bg-neutral-100 file:text-neutral-700"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Ej. Blusa satinada"
                value={titulo}
                onChange={(e) => setTitulo(e.target.value)}
                className="border rounded-lg px-3 py-2 text-sm"
                required
              />
              <input
                type="number"
                placeholder="Precio ($)"
                value={precio}
                onChange={(e) => setPrecio(e.target.value)}
                className="border rounded-lg px-3 py-2 text-sm"
                required
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <select
                value={categoria}
                onChange={(e) => setCategoria(e.target.value as any)}
                className="border rounded-lg px-3 py-2 text-sm bg-white"
              >
                <option value="Ropa">Ropa</option>
                <option value="Zapatos">Zapatos</option>
                <option value="Accesorios">Accesorios</option>
              </select>
              <input
                type="text"
                placeholder="Talla / Detalle (Ej. M, 24)"
                value={talla}
                onChange={(e) => setTalla(e.target.value)}
                className="border rounded-lg px-3 py-2 text-sm"
              />
            </div>

            <button
              type="submit"
              disabled={subiendo}
              className="w-full bg-emerald-600 text-white py-2.5 rounded-lg text-sm font-medium flex justify-center items-center gap-2 disabled:opacity-50"
            >
              {subiendo ? <><Loader2 className="w-4 h-4 animate-spin" /> Subiendo foto...</> : 'Publicar en catálogo'}
            </button>
          </form>
        </div>
      )}

      {/* Filtros por categoría */}
      <div className="flex gap-2 overflow-x-auto px-4 py-3 no-scrollbar">
        {['Todo', 'Ropa', 'Zapatos', 'Accesorios'].map((cat) => (
          <button
            key={cat}
            onClick={() => setFiltro(cat)}
            className={`px-4 py-1.5 rounded-full text-xs font-medium whitespace-nowrap transition ${
              filtro === cat
                ? 'bg-black text-white'
                : 'bg-white text-neutral-600 border border-neutral-200'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Grid de Productos */}
      <main className="px-3 max-w-4xl mx-auto">
        {cargando ? (
          <div className="flex justify-center py-20">
            <Loader2 className="w-6 h-6 animate-spin text-neutral-400" />
          </div>
        ) : productosFiltrados.length === 0 ? (
          <p className="text-center text-sm text-neutral-500 py-16">No hay artículos en esta categoría aún.</p>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
            {productosFiltrados.map((prod) => (
              <div
                key={prod.id}
                className="bg-white rounded-xl overflow-hidden border border-neutral-200/80 shadow-sm flex flex-col"
              >
                {/* Contenedor Imagen */}
                <div className="relative aspect-[3/4] bg-neutral-100">
                  <img
                    src={prod.imagen_url}
                    alt={prod.titulo}
                    loading="lazy"
                    className={`w-full h-full object-cover ${prod.vendido ? 'opacity-50 grayscale' : ''}`}
                  />
                  {prod.vendido && (
                    <span className="absolute top-2 left-2 bg-neutral-900/90 text-white text-[10px] font-bold uppercase tracking-wider px-2.5 py-1 rounded-md">
                      Vendido
                    </span>
                  )}
                  {prod.talla && !prod.vendido && (
                    <span className="absolute bottom-2 left-2 bg-white/90 backdrop-blur-sm text-neutral-800 text-[11px] font-medium px-2 py-0.5 rounded">
                      Talla: {prod.talla}
                    </span>
                  )}
                </div>

                {/* Info y Acción */}
                <div className="p-2.5 flex-1 flex flex-col justify-between">
                  <div>
                    <h3 className="text-xs font-medium text-neutral-800 line-clamp-1">{prod.titulo}</h3>
                    <p className="text-sm font-bold text-neutral-950 mt-0.5">${prod.precio.toLocaleString('es-MX')}</p>
                  </div>

                  {/* Controles de Admin vs Botón WhatsApp */}
                  {user ? (
                    <div className="mt-2 pt-2 border-t border-neutral-100 flex gap-1.5">
                      <button
                        onClick={() => toggleVendido(prod)}
                        className={`flex-1 py-1.5 rounded text-[11px] font-medium flex items-center justify-center gap-1 ${
                          prod.vendido
                            ? 'bg-amber-100 text-amber-800'
                            : 'bg-neutral-100 text-neutral-700'
                        }`}
                      >
                        <CheckCircle className="w-3 h-3" />
                        {prod.vendido ? 'Reactivar' : 'Vendido'}
                      </button>
                      <button
                        onClick={() => eliminarProducto(prod)}
                        className="p-1.5 bg-red-50 text-red-600 rounded hover:bg-red-100"
                        aria-label="Eliminar"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ) : (
                    !prod.vendido && (
                      <a
                        href={generarLinkWhatsApp(prod)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="mt-2.5 w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-medium py-2 rounded-lg flex items-center justify-center gap-1.5 transition"
                      >
                        <MessageCircle className="w-3.5 h-3.5" /> Lo quiero
                      </a>
                    )
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </main>
    </div>
  );
}