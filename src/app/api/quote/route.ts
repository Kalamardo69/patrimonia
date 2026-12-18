import { NextRequest, NextResponse } from 'next/server';
import { requireUser } from '@/lib/auth';
import { getEngine } from '@/lib/price-engine';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  let user;
  try {
    user = await requireUser(req);
  } catch {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }
  void user;

  const symbol = (req.nextUrl.searchParams.get('symbol') ?? '').trim().toUpperCase();
  if (!symbol || symbol.length > 20) {
    return NextResponse.json({ error: 'Símbolo no válido' }, { status: 400 });
  }

  const engine = getEngine();
  engine.start();

  // usa caché reciente si existe
  const cached = engine.quotes.get(symbol);
  if (cached && Date.now() - cached.updatedAt < 30_000) {
    return NextResponse.json({ quote: cached });
  }

  // si el FX está desactualizado, refresca antes de convertir
  if (Date.now() - engine.fx.updatedAt > 120_000) {
    await engine.poll().catch(() => {});
  }

  const quote = await engine.updateQuote(symbol);
  if (!quote) {
    return NextResponse.json(
      { error: 'No se pudo obtener el precio de este símbolo' },
      { status: 404 },
    );
  }
  return NextResponse.json({ quote });
}
