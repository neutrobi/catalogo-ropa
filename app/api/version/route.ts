// Versión publicada de la tienda (el commit del despliegue). Se genera al compilar, así que cada
// despliegue responde la suya; la app la compara con la que trae cargada para saber si hay una nueva.
export function GET() {
  return Response.json(
    { version: process.env.NEXT_PUBLIC_VERSION ?? 'local' },
    { headers: { 'Cache-Control': 'no-store' } }
  );
}
