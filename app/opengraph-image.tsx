import { ImageResponse } from 'next/og';
import { NOMBRE_TIENDA } from '@/lib/config';

export const alt = `${NOMBRE_TIENDA} · Ropa, zapatos y accesorios. Aparta por WhatsApp`;
export const size = { width: 1200, height: 630 };
export const contentType = 'image/png';

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: '100%',
          height: '100%',
          display: 'flex',
          flexDirection: 'column',
          justifyContent: 'space-between',
          padding: '72px 88px',
          background: '#faf8f5',
          color: '#171717',
        }}
      >
        <div style={{ display: 'flex', fontSize: 26, letterSpacing: 6, color: '#8a8580', textTransform: 'uppercase' }}>
          Catálogo en línea
        </div>

        <div style={{ display: 'flex', flexDirection: 'column' }}>
          <div style={{ display: 'flex', fontSize: 148, fontWeight: 700, letterSpacing: -5, lineHeight: 1 }}>
            {NOMBRE_TIENDA}
          </div>
          <div style={{ display: 'flex', marginTop: 28, fontSize: 40, color: '#57534e' }}>
            Ropa · Zapatos · Accesorios
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 16,
              padding: '18px 34px',
              borderRadius: 999,
              background: '#171717',
              color: '#ffffff',
              fontSize: 30,
            }}
          >
            <div style={{ display: 'flex', width: 16, height: 16, borderRadius: 999, background: '#25d366' }} />
            Aparta tu favorito por WhatsApp
          </div>
          <div style={{ display: 'flex', fontSize: 26, color: '#8a8580' }}>Novedades cada día</div>
        </div>
      </div>
    ),
    size
  );
}
