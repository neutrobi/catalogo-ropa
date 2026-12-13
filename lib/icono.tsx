import { NOMBRE_TIENDA } from './config';

/** Ícono de la app: la inicial de la tienda en blanco sobre fondo oscuro. */
export function DibujoIcono({ lado }: { lado: number }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        background: '#171717',
        color: '#ffffff',
        fontSize: lado * 0.56,
        fontWeight: 700,
        letterSpacing: -lado * 0.02,
      }}
    >
      {NOMBRE_TIENDA.trim().charAt(0).toUpperCase() || 'M'}
    </div>
  );
}
