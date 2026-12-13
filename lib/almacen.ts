// Almacén local del teléfono (IndexedDB): cambios pendientes, fotos sin subir y copia del catálogo.
// IndexedDB guarda archivos (Blob) sin convertirlos y tiene mucho más espacio que localStorage.

const NOMBRE_BD = 'tienda-sin-conexion';
const VERSION_BD = 1;

export type Coleccion = 'cola' | 'datos' | 'fotos';

let conexion: Promise<IDBDatabase> | null = null;

function abrir(): Promise<IDBDatabase> {
  if (conexion) return conexion;
  conexion = new Promise((resolver, rechazar) => {
    const peticion = indexedDB.open(NOMBRE_BD, VERSION_BD);
    peticion.onupgradeneeded = () => {
      const bd = peticion.result;
      // "cola": cambios en orden de llegada (n se asigna solo).
      if (!bd.objectStoreNames.contains('cola')) bd.createObjectStore('cola', { keyPath: 'n', autoIncrement: true });
      if (!bd.objectStoreNames.contains('datos')) bd.createObjectStore('datos');
      if (!bd.objectStoreNames.contains('fotos')) bd.createObjectStore('fotos');
    };
    peticion.onsuccess = () => resolver(peticion.result);
    peticion.onerror = () => {
      conexion = null;
      rechazar(peticion.error);
    };
  });
  return conexion;
}

async function operar<T>(
  coleccion: Coleccion,
  modo: IDBTransactionMode,
  accion: (almacen: IDBObjectStore) => IDBRequest<T>
): Promise<T> {
  const bd = await abrir();
  return new Promise((resolver, rechazar) => {
    const transaccion = bd.transaction(coleccion, modo);
    const peticion = accion(transaccion.objectStore(coleccion));
    transaccion.oncomplete = () => resolver(peticion.result);
    transaccion.onerror = () => rechazar(transaccion.error);
    transaccion.onabort = () => rechazar(transaccion.error);
  });
}

export const leer = <T>(coleccion: Coleccion, llave: IDBValidKey) =>
  operar<T | undefined>(coleccion, 'readonly', (a) => a.get(llave) as IDBRequest<T | undefined>);

export const guardar = (coleccion: Coleccion, valor: unknown, llave?: IDBValidKey) =>
  operar(coleccion, 'readwrite', (a) => a.put(valor, llave));

export const borrar = (coleccion: Coleccion, llave: IDBValidKey) =>
  operar(coleccion, 'readwrite', (a) => a.delete(llave));

export const todos = <T>(coleccion: Coleccion) => operar<T[]>(coleccion, 'readonly', (a) => a.getAll() as IDBRequest<T[]>);

export const contar = (coleccion: Coleccion) => operar(coleccion, 'readonly', (a) => a.count());

/** Agrega al final de la cola y devuelve su número. */
export const agregar = (coleccion: Coleccion, valor: unknown) =>
  operar(coleccion, 'readwrite', (a) => a.add(valor)) as Promise<number>;
