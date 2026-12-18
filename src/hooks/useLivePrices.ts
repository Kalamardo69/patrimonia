'use client';

import { useEffect, useRef, useState } from 'react';
import type { FxRates, Quote, TickPayload } from '@/lib/types';
import { streamUrl } from '@/lib/client-auth';

export interface LivePricesState {
  quotes: Map<string, Quote>;
  fx: FxRates | null;
  connected: boolean;
  lastTickAt: number;
  anySimulated: boolean;
}

/**
 * Conexión SSE con /api/stream para cotizaciones en tiempo real.
 * EventSource reconecta automáticamente; aquí además reintentamos
 * manualmente si el stream se cae silenciosamente.
 *
 * Los ticks con precios idénticos al anterior se descartan: evita
 * re-renderizar toda la app (tablas, gráficos) cuando nada cambió
 * (fin de semana, mercados cerrados…), que era una de las causas del
 * app "enganchada".
 */
export function useLivePrices(enabled: boolean): LivePricesState {
  const [state, setState] = useState<LivePricesState>({
    quotes: new Map(),
    fx: null,
    connected: false,
    lastTickAt: 0,
    anySimulated: false,
  });
  const retryRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSigRef = useRef<string | null>(null);

  useEffect(() => {
    if (!enabled) return;

    let es: EventSource | null = null;
    let closed = false;

    const connect = () => {
      es = new EventSource(streamUrl());

      es.addEventListener('open', () => {
        setState((s) => ({ ...s, connected: true }));
      });

      es.addEventListener('tick', (ev) => {
        try {
          const payload = JSON.parse((ev as MessageEvent).data) as TickPayload;
          const sig =
            `${payload.fx.updatedAt}|` +
            payload.quotes.map((q) => `${q.symbol}:${q.priceEur}`).join(',');
          if (sig === lastSigRef.current) return; // sin cambios: no re-renderizar
          lastSigRef.current = sig;
          const quotes = new Map(payload.quotes.map((q) => [q.symbol, q]));
          setState({
            quotes,
            fx: payload.fx,
            connected: true,
            lastTickAt: payload.serverTime,
            anySimulated: payload.quotes.some((q) => q.source === 'simulado'),
          });
        } catch {
          // tick corrupto: ignorar
        }
      });

      es.addEventListener('error', () => {
        setState((s) => ({ ...s, connected: false }));
        es?.close();
        if (!closed) {
          retryRef.current = setTimeout(connect, 5000);
        }
      });
    };

    connect();

    return () => {
      closed = true;
      if (retryRef.current) clearTimeout(retryRef.current);
      es?.close();
    };
  }, [enabled]);

  return state;
}
