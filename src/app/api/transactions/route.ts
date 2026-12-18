import { NextRequest, NextResponse } from 'next/server';
import { db } from '@/lib/db';
import { requireUser } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  let user;
  try {
    user = await requireUser(req);
  } catch {
    return NextResponse.json({ error: 'No autenticado' }, { status: 401 });
  }

  const limit = Math.min(
    500,
    Math.max(1, Number(req.nextUrl.searchParams.get('limit') ?? 100)),
  );

  const txs = await db.transaction.findMany({
    where: { userId: user.id },
    orderBy: { createdAt: 'desc' },
    take: limit,
  });

  return NextResponse.json({
    transactions: txs.map((t) => ({
      id: t.id,
      type: t.type,
      assetType: t.assetType,
      assetName: t.assetName,
      quantity: t.quantity,
      price: t.price,
      amount: t.amount,
      note: t.note,
      createdAt: t.createdAt.toISOString(),
    })),
  });
}
