import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { getEngine } from '@/lib/price-engine';
import type { AssetType } from '@/lib/types';

export const dynamic = 'force-dynamic';

const TYPE_MAP: Record<string, AssetType> = {
  EQUITY: 'STOCK',
  CRYPTOCURRENCY: 'CRYPTO',
  ETF: 'ETF',
  MUTUALFUND: 'FUND',
};

export async function GET(req: NextRequest) {
  let user;
  try {
    user = await requireUser(req);
  } catch {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }
  void user;

  const q = (req.nextUrl.searchParams.get('q') ?? '').trim();
  if (q.length < 1 || q.length > 60) {
    return NextResponse.json({ results: [] });
  }

  const engine = getEngine();
  engine.start();

  const quotes = await engine.searchSymbols(q);
  const results = quotes
    .filter((it) => TYPE_MAP[it.quoteType])
    .filter((it) => !/\.(HK|SH|SZ|SS)$/.test(it.symbol)) // descarta mercados sin datos fiables
    .slice(0, 8)
    .map((it) => ({
      symbol: it.symbol,
      name: it.name,
      exchange: it.exchange,
      type: TYPE_MAP[it.quoteType],
    }));

  return NextResponse.json({ results });
}
