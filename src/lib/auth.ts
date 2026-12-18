import 'server-only';
import {
  createHash,
  randomBytes,
  scryptSync,
  timingSafeEqual,
} from 'crypto';
import { cookies, headers } from 'next/headers';
import { NextRequest } from 'next/server';
import { db } from './db';

export const SESSION_COOKIE = 'patrimonia_session';
const SESSION_TTL_MS = 1000 * 60 * 60 * 24 * 30; // 30 días
const KEY_LEN = 64;

// ---------- Hash de contraseñas (scrypt + salt aleatorio) ----------

export function hashPassword(password: string): string {
  const salt = randomBytes(16).toString('hex');
  const key = scryptSync(password, salt, KEY_LEN).toString('hex');
  return `scrypt:${salt}:${key}`;
}

export function verifyPassword(password: string, stored: string): boolean {
  try {
    const [scheme, salt, key] = stored.split(':');
    if (scheme !== 'scrypt' || !salt || !key) return false;
    const derived = scryptSync(password, salt, KEY_LEN);
    const expected = Buffer.from(key, 'hex');
    if (derived.length !== expected.length) return false;
    return timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}

// ---------- Sesiones ----------

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

/**
 * ¿La petición llega vía HTTPS (p. ej. tras el gateway de la vista previa)?
 * Se usa para emitir la cookie con SameSite=None; Secure, necesaria para
 * que la sesión funcione también cuando la app está incrustada en un iframe.
 */
async function isHttpsRequest(): Promise<boolean> {
  try {
    const h = await headers();
    const proto = h.get('x-forwarded-proto')?.split(',')[0]?.trim();
    if (proto) return proto === 'https';
    const host = h.get('host') ?? '';
    return host.startsWith('localhost:') || host.startsWith('127.0.0.1:')
      ? false
      : process.env.NODE_ENV === 'production';
  } catch {
    return process.env.NODE_ENV === 'production';
  }
}

/**
 * Crea la sesión y devuelve el token en claro. El token viaja al cliente
 * (localStorage) como respaldo para navegadores que bloquean cookies
 * (Safari/ITP en iframes, navegadores con cookies desactivadas…).
 */
export async function createSession(userId: string): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  await db.session.create({
    data: { id: hashToken(token), userId, expiresAt },
  });
  const https = await isHttpsRequest();
  const store = await cookies();
  store.set(SESSION_COOKIE, token, {
    httpOnly: true,
    // None+Secure es obligatorio para que la cookie sobreviva en iframes
    // (SameSite=None exige Secure). En HTTP local mantenemos Lax.
    sameSite: https ? 'none' : 'lax',
    secure: https,
    path: '/',
    expires: expiresAt,
  });
  return token;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) {
    await db.session.deleteMany({ where: { id: hashToken(token) } });
  }
  const https = await isHttpsRequest();
  store.set(SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: https ? 'none' : 'lax',
    secure: https,
    path: '/',
    maxAge: 0,
  });
}

/** Borra la sesión asociada a un token Bearer (logout con cookies bloqueadas). */
export async function destroySessionForToken(token: string): Promise<void> {
  await db.session.deleteMany({ where: { id: hashToken(token) } });
}

export interface SessionUser {
  id: string;
  email: string;
  name: string;
}

/** Devuelve el usuario de la sesión activa o null. Limpia sesiones caducadas. */
export async function getSessionUser(): Promise<SessionUser | null> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token) return null;
  return sessionUserForToken(token);
}

async function sessionUserForToken(token: string): Promise<SessionUser | null> {
  const id = hashToken(token);
  const session = await db.session.findUnique({
    where: { id },
    include: { user: true },
  });
  if (!session) return null;
  if (session.expiresAt < new Date()) {
    await db.session.delete({ where: { id } }).catch(() => {});
    return null;
  }
  return { id: session.user.id, email: session.user.email, name: session.user.name };
}

/**
 * Sesión a partir de una petición concreta: primero la cookie y, si no hay,
 * el token Bearer (header Authorization o parámetro ?token= para SSE).
 * Cubre navegadores que bloquean cookies.
 */
export async function getSessionUserFromRequest(
  req: NextRequest,
): Promise<SessionUser | null> {
  const viaCookie = await getSessionUser();
  if (viaCookie) return viaCookie;

  let token: string | null = null;
  const auth = req.headers.get('authorization');
  if (auth?.toLowerCase().startsWith('bearer ')) {
    token = auth.slice(7).trim();
  }
  if (!token) {
    token = req.nextUrl.searchParams.get('token');
  }
  if (!token || token.length < 20 || token.length > 128) return null;
  return sessionUserForToken(token);
}

/** Guarda de autenticación para API routes: lanza 401 si no hay sesión. */
export class Unauthorized extends Error {
  constructor() {
    super('No autenticado');
  }
}

export async function requireUser(req?: NextRequest): Promise<SessionUser> {
  const user = req
    ? await getSessionUserFromRequest(req)
    : await getSessionUser();
  if (!user) throw new Unauthorized();
  return user;
}

/**
 * Protección CSRF: en peticiones mutantes (POST/PATCH/DELETE) el header
 * Origin, si está presente, debe corresponder a un host bajo el que esta
 * app se sirve de verdad.
 *
 * Se acepta si el origen coincide con:
 *  1. el header Host (acceso directo al servidor), o
 *  2. cualquier host de X-Forwarded-Host (cuando hay un proxy/gateway
 *     delante, p. ej. la vista previa, que reescribe el Host), o
 *  3. un sufijo de dominio permitido (por defecto ".space-z.ai", el
 *     dominio de la vista previa; configurable con ALLOWED_ORIGIN_SUFFIXES,
 *     lista separada por comas).
 *
 * Un origen externo cualquiera sigue rechazado, y la sesión usa cookies
 * SameSite=Lax como segunda capa.
 */
export function assertSameOrigin(req: NextRequest): void {
  // Un token Bearer válido es credencial propia: no es CSRF y el navegador
  // del usuario ya lo envía correctamente en peticiones same-origin.
  const auth = req.headers.get('authorization');
  if (auth?.toLowerCase().startsWith('bearer ')) return;

  const origin = req.headers.get('origin');
  if (!origin) return; // peticiones same-origin fetch siempre envían Origin en POST

  let originHost: string;
  try {
    originHost = new URL(origin).host.toLowerCase();
  } catch {
    throw new Error('Origen no permitido');
  }

  // Hosts bajo los que se sirve la app (directo o detrás de proxy).
  const hosts = new Set<string>();
  for (const header of ['host', 'x-forwarded-host']) {
    const value = req.headers.get(header);
    if (!value) continue;
    for (const part of value.split(',')) {
      const h = part.trim().toLowerCase();
      if (h) hosts.add(h);
    }
  }
  if (hosts.size > 0 && hosts.has(originHost)) return;

  // Sufijos permitidos (dominio de la vista previa).
  const suffixes = (process.env.ALLOWED_ORIGIN_SUFFIXES ?? '.space-z.ai')
    .split(',')
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);
  for (const suffix of suffixes) {
    const bare = suffix.startsWith('.') ? suffix.slice(1) : suffix;
    if (originHost === bare || originHost.endsWith(suffix)) return;
  }

  console.warn(
    `[csrf] Origen rechazado: origin=${origin} host=${req.headers.get('host')} ` +
      `x-forwarded-host=${req.headers.get('x-forwarded-host')}`,
  );
  throw new Error('Origen no permitido');
}

// ---------- Rate limiting de login (en memoria, por email) ----------

interface Attempt {
  count: number;
  firstAt: number;
  lockedUntil: number;
}

const globalForRL = globalThis as unknown as {
  __loginAttempts?: Map<string, Attempt>;
};
const loginAttempts =
  globalForRL.__loginAttempts ?? new Map<string, Attempt>();
globalForRL.__loginAttempts = loginAttempts;

const MAX_ATTEMPTS = 5;
const WINDOW_MS = 15 * 60 * 1000;
const LOCK_MS = 15 * 60 * 1000;

export function checkLoginRate(email: string): { ok: boolean; retryInMin: number } {
  const key = email.toLowerCase();
  const now = Date.now();
  const a = loginAttempts.get(key);
  if (a && a.lockedUntil > now) {
    return { ok: false, retryInMin: Math.ceil((a.lockedUntil - now) / 60000) };
  }
  return { ok: true, retryInMin: 0 };
}

export function recordLoginFailure(email: string): void {
  const key = email.toLowerCase();
  const now = Date.now();
  const a = loginAttempts.get(key) ?? { count: 0, firstAt: now, lockedUntil: 0 };
  if (now - a.firstAt > WINDOW_MS) {
    a.count = 0;
    a.firstAt = now;
  }
  a.count += 1;
  if (a.count >= MAX_ATTEMPTS) {
    a.lockedUntil = now + LOCK_MS;
  }
  loginAttempts.set(key, a);
}

export function resetLoginFailures(email: string): void {
  loginAttempts.delete(email.toLowerCase());
}
