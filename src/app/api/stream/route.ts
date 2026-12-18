import { NextRequest } from 'next/server';
import { getSessionUserFromRequest } from '@/lib/auth';
import { getEngine } from '@/lib/price-engine';
import type { TickPayload } from '@/lib/types';

export const dynamic = 'force-dynamic';

/**
 * Stream SSE de cotizaciones en vivo.
 * El cliente se conecta con EventSource: cookie de sesión y, si las
 * cookies están bloqueadas, token por parámetro (?token=…).
 */
export async function GET(req: NextRequest) {
  const user = await getSessionUserFromRequest(req);
  if (!user) {
    return new Response('No autenticado', { status: 401 });
  }

  const engine = getEngine();
  engine.start();
  if (Date.now() - engine.lastTickAt > 10_000) {
    engine.wake();
  }

  const encoder = new TextEncoder();

  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      let closed = false;
      const send = (event: string, data: unknown) => {
        if (closed) return;
        try {
          controller.enqueue(
            encoder.encode(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`),
          );
        } catch {
          closed = true;
        }
      };

      // cotizaciones actuales inmediatamente
      send('tick', engine.snapshot());

      const onTick = (payload: TickPayload) => send('tick', payload);
      engine.on('tick', onTick);

      // heartbeat para mantener viva la conexión a través de proxies
      const hb = setInterval(() => {
        if (closed) return;
        try {
          controller.enqueue(encoder.encode(`: keep-alive\n\n`));
        } catch {
          closed = true;
        }
      }, 15_000);

      const cleanup = () => {
        if (closed) return;
        closed = true;
        engine.off('tick', onTick);
        clearInterval(hb);
        try {
          controller.close();
        } catch {
          // ya cerrado
        }
      };

      req.signal.addEventListener('abort', cleanup);
    },
  });

  return new Response(stream, {
    headers: {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    },
  });
}
