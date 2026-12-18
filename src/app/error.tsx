'use client';

import { useEffect } from 'react';

/**
 * Pantalla de error de la app: si una vista falla al renderizar, en vez de
 * quedarse colgada o en blanco (lo que en iPhone parecía que "se petaba"),
 * se muestra esta tarjeta con recuperación inmediata.
 */
export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    console.error('[patrimonia] Error en una vista:', error);
  }, [error]);

  return (
    <div className="min-h-dvh grid place-items-center px-6 bg-bg safe-top">
      <div className="card p-8 md:p-10 max-w-md w-full text-center anim-in">
        <span className="inline-grid place-items-center w-14 h-14 rounded-2xl bg-downsoft text-down mb-5">
          !
        </span>
        <h1 className="text-lg font-semibold text-ink">Algo se ha torcido</h1>
        <p className="mt-2 text-sm text-ink2 leading-relaxed">
          Esta vista dejó de responder por un error inesperado. Tus datos están
          a salvo: todo se guarda en el servidor.
        </p>
        <div className="mt-6 flex flex-col sm:flex-row gap-2 justify-center">
          <button className="btn btn-primary" onClick={reset}>
            Reintentar
          </button>
          <button
            className="btn btn-ghost"
            onClick={() => window.location.assign('/')}
          >
            Volver al inicio
          </button>
        </div>
      </div>
    </div>
  );
}
