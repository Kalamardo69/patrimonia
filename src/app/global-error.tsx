'use client';

/**
 * Última barrera: si falla el propio layout raíz (caso rarísimo), se muestra
 * esta página completa en lugar de una pantalla muerta.
 */
export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  console.error('[patrimonia] Error global:', error);

  return (
    <html lang="es" className="h-full">
      <body
        style={{
          margin: 0,
          minHeight: '100dvh',
          display: 'grid',
          placeItems: 'center',
          background: '#06090f',
          color: '#e9edf6',
          fontFamily: 'system-ui, sans-serif',
          padding: 'env(safe-area-inset-top, 0px) env(safe-area-inset-right, 0px) env(safe-area-inset-bottom, 0px) env(safe-area-inset-left, 0px)',
        }}
      >
        <div style={{ maxWidth: 420, padding: 32, textAlign: 'center' }}>
          <h1 style={{ fontSize: 18, fontWeight: 600 }}>Patrimonia se ha detenido</h1>
          <p style={{ marginTop: 8, fontSize: 14, color: '#98a3ba', lineHeight: 1.6 }}>
            Ocurrió un error inesperado. Tus datos están a salvo.
          </p>
          <div
            style={{
              marginTop: 24,
              display: 'flex',
              gap: 8,
              justifyContent: 'center',
            }}
          >
            <button
              onClick={reset}
              style={{
                background: '#34d399',
                color: '#05261a',
                fontWeight: 600,
                border: 'none',
                borderRadius: 12,
                padding: '10px 18px',
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Reintentar
            </button>
            <button
              onClick={() => window.location.assign('/')}
              style={{
                background: 'rgba(148,163,184,0.08)',
                color: '#e9edf6',
                border: '1px solid rgba(148,163,184,0.13)',
                borderRadius: 12,
                padding: '10px 18px',
                fontSize: 14,
                cursor: 'pointer',
              }}
            >
              Volver al inicio
            </button>
          </div>
        </div>
      </body>
    </html>
  );
}
