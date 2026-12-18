import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { assertSameOrigin, requireUser } from '@/lib/auth';
import { getEngine } from '@/lib/price-engine';
import { assetToDTO } from '@/lib/serialize';
import { computeTotals, valueAsset } from '@/lib/valuation';
import { MARKET_TYPES } from '@/lib/types';

export const dynamic = 'force-dynamic';

// ---------- GET: cartera con valoración en vivo ----------
export async function GET(req: NextRequest) {
  let user;
  try {
    user = await requireUser(req);
  } catch {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const engine = getEngine();
  engine.start();

  const assets = await db.asset.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'asc' },
  });

  const dtos = assets.map(assetToDTO);
  const valued = dtos.map((a) => valueAsset(a, engine.quotes.get(a.symbol ?? ''), engine.fx));

  return NextResponse.json({
    assets: valued,
    totals: computeTotals(valued),
    fx: engine.fx,
    serverTime: Date.now(),
  });
}

// ---------- POST: crear activo ----------
const marketSchema = z.object({
  type: z.enum(['CRYPTO', 'STOCK', 'ETF', 'FUND']),
  symbol: z.string().trim().min(1).max(20),
  name: z.string().trim().min(1).max(80),
  currency: z.string().trim().min(1).max(8).default('EUR'),
  quantity: z.number().positive('La cantidad debe ser mayor que 0').max(1e12),
  avgPrice: z.number().nonnegative().max(1e12), // EUR por unidad
  currentValue: z.number().nonnegative().max(1e12).nullable().optional(),
  purchaseDate: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(280).nullable().optional(),
});

const realEstateSchema = z.object({
  type: z.literal('REAL_ESTATE'),
  name: z.string().trim().min(1).max(80),
  location: z.string().trim().max(120).nullable().optional(),
  avgPrice: z.number().positive('Indica el precio de compra').max(1e12),
  currentValue: z.number().positive('Indica la valoración actual').max(1e12),
  purchaseDate: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(280).nullable().optional(),
});

const loanSchema = z.object({
  type: z.literal('LOAN'),
  name: z.string().trim().min(1).max(80),
  borrower: z.string().trim().min(1).max(80),
  avgPrice: z.number().positive('Indica el principal').max(1e12),
  interestRate: z.number().min(0).max(100).nullable().optional(),
  currentValue: z.number().nonnegative().max(1e12).nullable().optional(),
  purchaseDate: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(280).nullable().optional(),
});

const createSchema = z.discriminatedUnion('type', [
  marketSchema,
  realEstateSchema,
  loanSchema,
]);

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
  } catch {
    return NextResponse.json({ error: 'Origen no permitido' }, { status: 403 });
  }

  let user;
  try {
    user = await requireUser(req);
  } catch {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo no válido' }, { status: 400 });
  }

  const parsed = createSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Datos no válidos' },
      { status: 400 },
    );
  }
  const data = parsed.data;

  // Narrowing de unión discriminada: los 4 tipos con mercado tienen symbol
  const isMarket =
    data.type === 'CRYPTO' ||
    data.type === 'STOCK' ||
    data.type === 'ETF' ||
    data.type === 'FUND';

  // Evitar duplicados del mismo símbolo en la misma clase
  if (isMarket) {
    const dup = await db.asset.findFirst({
      where: { userId: user.id, type: data.type, symbol: data.symbol },
    });
    if (dup) {
      return NextResponse.json(
        { error: 'Ya tienes una posición con ese símbolo' },
        { status: 409 },
      );
    }
  }

  const asset = await db.asset.create({
    data: {
      userId: user.id,
      type: data.type,
      symbol: isMarket ? data.symbol.toUpperCase() : null,
      name: data.name,
      currency: data.type === 'REAL_ESTATE' || data.type === 'LOAN' ? 'EUR' : data.currency,
      quantity: data.type === 'REAL_ESTATE' || data.type === 'LOAN' ? 1 : data.quantity,
      avgPrice: data.avgPrice,
      currentValue: data.currentValue ?? null,
      interestRate: data.type === 'LOAN' ? (data.interestRate ?? null) : null,
      borrower: data.type === 'LOAN' ? data.borrower : null,
      location: data.type === 'REAL_ESTATE' ? (data.location ?? null) : null,
      purchaseDate: data.purchaseDate ? new Date(data.purchaseDate) : null,
      notes: data.notes ?? null,
    },
  });

  await db.transaction.create({
    data: {
      userId: user.id,
      assetId: asset.id,
      type: 'ADD',
      assetType: asset.type,
      assetName: asset.name,
      quantity: asset.quantity,
      price: asset.avgPrice,
      amount: asset.quantity * asset.avgPrice,
      note: 'Posición añadida',
    },
  });

  // Despierta el motor para traer el precio del nuevo símbolo cuanto antes
  const engine = getEngine();
  engine.start();
  engine.wake();

  return NextResponse.json({ asset: assetToDTO(asset) }, { status: 201 });
}
