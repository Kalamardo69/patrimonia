import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import { assertSameOrigin, requireUser } from '@/lib/auth';
import { assetToDTO } from '@/lib/serialize';

export const dynamic = 'force-dynamic';

type Ctx = { params: Promise<{ id: string }> };

const editSchema = z.object({
  action: z.literal('edit'),
  name: z.string().trim().min(1).max(80).optional(),
  location: z.string().trim().max(120).nullable().optional(),
  borrower: z.string().trim().max(80).nullable().optional(),
  interestRate: z.number().min(0).max(100).nullable().optional(),
  purchaseDate: z.string().datetime().nullable().optional(),
  notes: z.string().trim().max(280).nullable().optional(),
});

const buySchema = z.object({
  action: z.literal('buy'),
  quantity: z.number().positive('Cantidad no válida').max(1e12),
  price: z.number().nonnegative('Precio no válido').max(1e12), // EUR por unidad
});

const sellSchema = z.object({
  action: z.literal('sell'),
  quantity: z.number().positive('Cantidad no válida').max(1e12),
  price: z.number().nonnegative('Precio no válido').max(1e12),
});

const revalueSchema = z.object({
  action: z.literal('revalue'),
  currentValue: z.number().nonnegative().max(1e12),
});

const patchSchema = z.discriminatedUnion('action', [
  editSchema,
  buySchema,
  sellSchema,
  revalueSchema,
]);

async function getOwnedAsset(userId: string, id: string) {
  const asset = await db.asset.findUnique({ where: { id } });
  if (!asset || asset.userId !== userId) return null;
  return asset;
}

export async function PATCH(req: NextRequest, ctx: Ctx) {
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

  const { id } = await ctx.params;
  const asset = await getOwnedAsset(user.id, id);
  if (!asset) {
    return NextResponse.json({ error: 'Activo no encontrado' }, { status: 404 });
  }

  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Cuerpo no válido' }, { status: 400 });
  }

  const parsed = patchSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Datos no válidos' },
      { status: 400 },
    );
  }
  const data = parsed.data;

  // ---- Comprar más (promedia el precio) ----
  if (data.action === 'buy') {
    const newQty = asset.quantity + data.quantity;
    const newAvg =
      newQty > 0
        ? (asset.quantity * asset.avgPrice + data.quantity * data.price) / newQty
        : data.price;
    const updated = await db.asset.update({
      where: { id },
      data: { quantity: newQty, avgPrice: newAvg },
    });
    await db.transaction.create({
      data: {
        userId: user.id,
        assetId: id,
        type: 'BUY',
        assetType: asset.type,
        assetName: asset.name,
        quantity: data.quantity,
        price: data.price,
        amount: data.quantity * data.price,
        note: 'Compra adicional',
      },
    });
    return NextResponse.json({ asset: assetToDTO(updated) });
  }

  // ---- Vender (reduce posición, registra plusvalía realizada) ----
  if (data.action === 'sell') {
    if (data.quantity > asset.quantity + 1e-9) {
      return NextResponse.json(
        { error: 'No puedes vender más de lo que tienes' },
        { status: 400 },
      );
    }
    const updated = await db.asset.update({
      where: { id },
      data: { quantity: Math.max(0, asset.quantity - data.quantity) },
    });
    const realized = (data.price - asset.avgPrice) * data.quantity;
    await db.transaction.create({
      data: {
        userId: user.id,
        assetId: id,
        type: 'SELL',
        assetType: asset.type,
        assetName: asset.name,
        quantity: data.quantity,
        price: data.price,
        amount: data.quantity * data.price,
        note:
          realized >= 0
            ? `Venta · +${realized.toFixed(2)} € realizados`
            : `Venta · ${realized.toFixed(2)} € realizados`,
      },
    });
    return NextResponse.json({ asset: assetToDTO(updated) });
  }

  // ---- Revalorización manual (inmuebles, fondos, préstamos) ----
  if (data.action === 'revalue') {
    const updated = await db.asset.update({
      where: { id },
      data: { currentValue: data.currentValue },
    });
    await db.transaction.create({
      data: {
        userId: user.id,
        assetId: id,
        type: 'VALUATION',
        assetType: asset.type,
        assetName: asset.name,
        amount: data.currentValue,
        note: 'Revalorización manual',
      },
    });
    return NextResponse.json({ asset: assetToDTO(updated) });
  }

  // ---- Editar metadatos ----
  const updated = await db.asset.update({
    where: { id },
    data: {
      name: data.name ?? asset.name,
      location: data.location !== undefined ? data.location : asset.location,
      borrower: data.borrower !== undefined ? data.borrower : asset.borrower,
      interestRate:
        data.interestRate !== undefined ? data.interestRate : asset.interestRate,
      purchaseDate:
        data.purchaseDate !== undefined
          ? data.purchaseDate
            ? new Date(data.purchaseDate)
            : null
          : asset.purchaseDate,
      notes: data.notes !== undefined ? data.notes : asset.notes,
    },
  });
  return NextResponse.json({ asset: assetToDTO(updated) });
}

export async function DELETE(req: NextRequest, ctx: Ctx) {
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

  const { id } = await ctx.params;
  const asset = await getOwnedAsset(user.id, id);
  if (!asset) {
    return NextResponse.json({ error: 'Activo no encontrado' }, { status: 404 });
  }

  await db.asset.delete({ where: { id } }); // transacciones → assetId = null (se conserva el historial)
  await db.transaction.create({
    data: {
      userId: user.id,
      type: 'REMOVE',
      assetType: asset.type,
      assetName: asset.name,
      amount: asset.quantity * asset.avgPrice,
      note: 'Posición eliminada',
    },
  });

  return NextResponse.json({ ok: true });
}
