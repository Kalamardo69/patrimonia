import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { cookies } from 'next/headers';
import { createHash } from 'crypto';
import { db } from '@/lib/db';
import {
  SESSION_COOKIE,
  assertSameOrigin,
  hashPassword,
  requireUser,
  verifyPassword,
} from '@/lib/auth';

export const dynamic = 'force-dynamic';

const schema = z.object({
  currentPassword: z.string().min(1, 'Introduce la contraseña actual'),
  newPassword: z
    .string()
    .min(8, 'La nueva contraseña debe tener al menos 8 caracteres')
    .max(128),
});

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
  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? 'Datos no válidos' },
      { status: 400 },
    );
  }

  const full = await db.user.findUnique({ where: { id: user.id } });
  if (!full || !verifyPassword(parsed.data.currentPassword, full.passwordHash)) {
    return NextResponse.json(
      { error: 'La contraseña actual no es correcta' },
      { status: 400 },
    );
  }

  await db.user.update({
    where: { id: user.id },
    data: { passwordHash: hashPassword(parsed.data.newPassword) },
  });

  // Seguridad: cierra todas las demás sesiones, conserva la actual
  // (la de la cookie y/o la del token Bearer usado en la petición)
  const store = await cookies();
  const cookieToken = store.get(SESSION_COOKIE)?.value;
  const authHeader = req.headers.get('authorization');
  const bearerToken = authHeader?.toLowerCase().startsWith('bearer ')
    ? authHeader.slice(7).trim()
    : null;
  const keepIds = [cookieToken, bearerToken]
    .filter((t): t is string => Boolean(t))
    .map((t) => createHash('sha256').update(t).digest('hex'));
  await db.session.deleteMany({
    where: { userId: user.id, NOT: { id: { in: keepIds } } },
  });

  return NextResponse.json({ ok: true });
}
