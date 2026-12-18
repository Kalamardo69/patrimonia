import { NextRequest, NextResponse } from 'next/server';
import { assertSameOrigin, destroySession, destroySessionForToken } from '@/lib/auth';

export const dynamic = 'force-dynamic';

export async function POST(req: NextRequest) {
  try {
    assertSameOrigin(req);
  } catch {
    return NextResponse.json({ error: 'Origen no permitido' }, { status: 403 });
  }
  // Con cookies bloqueadas el cliente se autentica con Bearer: hay que
  // cerrar también esa sesión.
  const auth = req.headers.get('authorization');
  if (auth?.toLowerCase().startsWith('bearer ')) {
    const token = auth.slice(7).trim();
    if (token) await destroySessionForToken(token);
  }
  await destroySession();
  return NextResponse.json({ ok: true });
}
