import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { assertSameOrigin, requireUser } from '@/lib/auth';
import { getEngine } from '@/lib/price-engine';

export const dynamic = 'force-dynamic';

// Cartera de ejemplo diversificada (precios reales vía Yahoo Finance).
// avgPrice en EUR (aprox. histórico de compra).
const DEMO_ASSETS = [
  {
    type: 'CRYPTO',
    symbol: 'BTC-EUR',
    name: 'Bitcoin',
    currency: 'EUR',
    quantity: 0.35,
    avgPrice: 32500,
    purchaseDate: new Date('2023-11-15T10:00:00Z'),
    notes: 'DCA mensual',
  },
  {
    type: 'CRYPTO',
    symbol: 'ETH-EUR',
    name: 'Ethereum',
    currency: 'EUR',
    quantity: 4.2,
    avgPrice: 1850,
    purchaseDate: new Date('2024-02-10T10:00:00Z'),
    notes: null,
  },
  {
    type: 'STOCK',
    symbol: 'AAPL',
    name: 'Apple Inc.',
    currency: 'USD',
    quantity: 25,
    avgPrice: 142,
    purchaseDate: new Date('2023-08-21T14:30:00Z'),
    notes: null,
  },
  {
    type: 'STOCK',
    symbol: 'ITX.MC',
    name: 'Inditex',
    currency: 'EUR',
    quantity: 60,
    avgPrice: 33.5,
    purchaseDate: new Date('2022-05-12T09:00:00Z'),
    notes: 'Dividendo trimestral',
  },
  {
    type: 'ETF',
    symbol: 'VWCE.DE',
    name: 'Vanguard FTSE All-World',
    currency: 'EUR',
    quantity: 40,
    avgPrice: 98.5,
    purchaseDate: new Date('2021-10-05T11:00:00Z'),
    notes: 'Plan de aportaciones',
  },
  {
    type: 'FUND',
    symbol: null,
    name: 'Amundi Index MSCI World',
    currency: 'EUR',
    quantity: 152.4,
    avgPrice: 243.1,
    currentValue: 261.8,
    purchaseDate: new Date('2022-03-01T10:00:00Z'),
    notes: 'VL manual (fondo no cotizado)',
  },
  {
    type: 'REAL_ESTATE',
    symbol: null,
    name: 'Piso en Valencia',
    currency: 'EUR',
    quantity: 1,
    avgPrice: 182000,
    currentValue: 219000,
    location: 'Valencia · Ruzafa',
    purchaseDate: new Date('2019-11-28T12:00:00Z'),
    notes: 'Alquilado 950 €/mes',
  },
  {
    type: 'LOAN',
    symbol: null,
    name: 'Préstamo familiar (Marta)',
    currency: 'EUR',
    quantity: 1,
    avgPrice: 10000,
    interestRate: 3.5,
    borrower: 'Marta G.',
    purchaseDate: new Date('2024-06-01T10:00:00Z'),
    notes: 'Interés simple, vence 2027',
  },
];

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

  // Reemplaza la cartera actual por la de ejemplo
  await db.asset.deleteMany({ where: { userId: user.id } });
  await db.transaction.deleteMany({ where: { userId: user.id, assetId: null } });

  for (const d of DEMO_ASSETS) {
    const asset = await db.asset.create({ data: { ...d, userId: user.id } });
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
        note: 'Cartera de ejemplo',
      },
    });
  }
  await db.transaction.create({
    data: {
      userId: user.id,
      type: 'DEMO',
      note: 'Cartera de ejemplo cargada (8 posiciones)',
    },
  });

  const engine = getEngine();
  engine.start();
  engine.wake();

  return NextResponse.json({ ok: true, count: DEMO_ASSETS.length }, { status: 201 });
}

export async function DELETE(req: NextRequest) {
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

  await db.asset.deleteMany({ where: { userId: user.id } });
  await db.transaction.deleteMany({ where: { userId: user.id } });
  await db.transaction.create({
    data: {
      userId: user.id,
      type: 'CLEAR',
      note: 'Cartera vaciada',
    },
  });

  return NextResponse.json({ ok: true });
}
