import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth';
import { getEngine } from '@/lib/price-engine';
import { assetToDTO } from '@/lib/serialize';
import { valueAsset } from '@/lib/valuation';

export const dynamic = 'force-dynamic';

/** Rangos del gráfico de evolución: rango de Yahoo + intervalo de velas. */
const RANGES: Record<string, { yahoo: string; interval: string }> = {
  '1D': { yahoo: '1d', interval: '5m' },
  '1W': { yahoo: '5d', interval: '30m' },
  '1M': { yahoo: '1mo', interval: '1d' },
  '6M': { yahoo: '6mo', interval: '1d' },
  '1Y': { yahoo: '1y', interval: '1d' },
  '3Y': { yahoo: '3y', interval: '1d' },
  '5Y': { yahoo: '5y', interval: '1d' },
  ALL: { yahoo: 'max', interval: '1d' },
};

/** Reduce la serie a ≤ max puntos para que el navegador no sufra
 *  ("Todo" puede traer miles de velas por activo). */
function downsample<T>(points: T[], max = 900): T[] {
  if (points.length <= max) return points;
  const stride = Math.ceil(points.length / max);
  const out: T[] = [];
  for (let i = 0; i < points.length; i += stride) out.push(points[i]);
  const last = points[points.length - 1];
  if (out[out.length - 1] !== last) out.push(last);
  return out;
}

/**
 * Reconstruye la evolución del valor de la cartera usando las posiciones
 * actuales y el histórico de precios de Yahoo (misma metodología que las
 * apps de seguimiento de cartera).
 */
export async function GET(req: NextRequest) {
  let user;
  try {
    user = await requireUser(req);
  } catch {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const rangeKey = req.nextUrl.searchParams.get('range') ?? '1M';
  const cfg = RANGES[rangeKey] ?? RANGES['1M'];

  const engine = getEngine();
  engine.start();

  const assets = (await db.asset.findMany({ where: { userId: user.id } })).map(
    assetToDTO,
  );

  if (assets.length === 0) {
    return NextResponse.json({ points: [], live: null });
  }

  // series: [{ date → EUR }] por activo (market) o valor constante
  const seriesList: Array<Map<number, number>> = [];
  let anyHistory = false;

  for (const asset of assets) {
    if (asset.symbol) {
      try {
        const hist = await engine.getHistory(asset.symbol, cfg.yahoo, cfg.interval);
        const m = new Map<number, number>();
        for (const p of hist.points) {
          const priceEur = toEur(p.close, hist.currency, engine.fx);
          m.set(new Date(p.date).getTime(), asset.quantity * priceEur);
        }
        if (m.size > 0) {
          anyHistory = true;
          seriesList.push(m);
          continue;
        }
      } catch {
        // sin histórico → valor constante
      }
    }
    // constante: valor actual (fondos manuales, inmuebles, préstamos)
    const v = valueAsset(asset, engine.quotes.get(asset.symbol ?? ''), engine.fx);
    seriesList.push(new Map([[0, v.valueEur]]));
  }

  // eje temporal unión de todas las series
  const allDates = new Set<number>();
  for (const m of seriesList) {
    for (const t of m.keys()) if (t > 0) allDates.add(t);
  }
  const dates = [...allDates].sort((a, b) => a - b);

  const points: Array<{ date: string; value: number }> = [];
  const cursors = seriesList.map(() => 0);
  const sortedEntries = seriesList.map((m) =>
    [...m.entries()].sort((a, b) => a[0] - b[0]),
  );

  for (const t of dates) {
    let total = 0;
    let missing = false;
    for (let i = 0; i < sortedEntries.length; i++) {
      const entries = sortedEntries[i];
      // avanza el cursor hasta el último punto ≤ t
      while (cursors[i] < entries.length - 1 && entries[cursors[i] + 1][0] <= t) {
        cursors[i]++;
      }
      const [dt, val] = entries[cursors[i]];
      if (dt > t) {
        missing = true; // esta serie aún no había empezado
        continue;
      }
      total += val;
    }
    if (!missing) points.push({ date: new Date(t).toISOString(), value: total });
  }

  // valor actual en vivo como último punto
  const valued = assets.map((a) =>
    valueAsset(a, engine.quotes.get(a.symbol ?? ''), engine.fx),
  );
  const liveValue = valued.reduce((s, a) => s + a.valueEur, 0);
  if (points.length === 0 || points[points.length - 1].value !== liveValue) {
    points.push({ date: new Date().toISOString(), value: liveValue });
  }

  const finalPoints = downsample(points);

  // Cambio % del período (usa el primer punto real, no el live)
  const first = finalPoints[0]?.value ?? liveValue;
  return NextResponse.json({
    points: finalPoints,
    live: liveValue,
    periodChangePercent: first > 0 ? ((liveValue - first) / first) * 100 : 0,
    hasHistory: anyHistory,
    source: 'yahoo',
  });
}

function toEur(price: number, currency: string, fx: { USD: number; GBP: number; CHF: number }): number {
  switch (currency) {
    case 'USD':
      return price / (fx.USD || 1);
    case 'GBP':
      return price / (fx.GBP || 1);
    case 'CHF':
      return price / (fx.CHF || 1);
    default:
      return price;
  }
}
