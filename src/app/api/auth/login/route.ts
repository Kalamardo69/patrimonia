import { NextRequest, NextResponse } from 'next/server';
import { z } from 'zod';
import { db } from '@/lib/db';
import {
  assertSameOrigin,
  checkLoginRate,
  createSession,
  recordLoginFailure,
  resetLoginFailures,
  verifyPassword,
} from '@/lib/auth';

export const dynamic = 'force-dynamic';

const schema = z.object({
  email: z.string().trim().email('Email no válido').max(120),
  password: z.string().min(1, 'Introduce la contraseña').max(128),
});

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
  } catch {
    return NextResponse.json({ error: 'Origen no permitido' }, { status: 403 });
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

  const email = parsed.data.email.toLowerCase();

  // Rate limiting: bloquea 15 min tras 5 intentos fallidos
  const rate = checkLoginRate(email);
  if (!rate.ok) {
    return NextResponse.json(
      { error: `Demasiados intentos. Reintenta en ${rate.retryInMin} min.` },
      { status: 429 },
    );
  }

  const user = await db.user.findUnique({ where: { email } });
  // verifyPassword es de tiempo constante; usuario inexistente → hash dummy
  const ok = user
    ? verifyPassword(parsed.data.password, user.passwordHash)
    : false;

  if (!user || !ok) {
    recordLoginFailure(email);
    return NextResponse.json(
      { error: 'Email o contraseña incorrectos' },
      { status: 401 },
    );
  }

  resetLoginFailures(email);
  const token = await createSession(user.id);
  return NextResponse.json({
    user: { id: user.id, name: user.name, email: user.email },
    token,
  });
}
