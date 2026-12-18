/**
 * Autenticación en cliente: token de sesión persistido en localStorage
 * como respaldo de la cookie httpOnly.
 *
 * ¿Por qué? Algunos navegadores bloquean cookies en ciertos contextos
 * (Safari/ITP dentro de iframes, navegadores con cookies desactivadas,
 * gates de privacidad…). En esos casos la cookie no se guarda y el usuario
 * no consigue entrar. El token Bearer se envía en cada petición y hace
 * que la sesión funcione igual.
 */

const TOKEN_KEY = 'patrimonia_token';

export function saveToken(token: string): void {
  try {
    window.localStorage.setItem(TOKEN_KEY, token);
  } catch {
    // localStorage bloqueado (Safari privado / ITP): seguimos solo con cookie
  }
}

export function getToken(): string | null {
  try {
    return window.localStorage.getItem(TOKEN_KEY);
  } catch {
    return null;
  }
}

export function clearToken(): void {
  try {
    window.localStorage.removeItem(TOKEN_KEY);
  } catch {
    // ignorar
  }
}

/** Cabeceras de autenticación para fetch (vacías si no hay token). */
export function authHeaders(): Record<string, string> {
  const token = getToken();
  return token ? { Authorization: `Bearer ${token}` } : {};
}

/**
 * fetch con el token de sesión añadido. Firma idéntica a window.fetch:
 * el navegador sigue enviando además la cookie cuando esté disponible.
 */
export function apiFetch(
  input: RequestInfo | URL,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers ?? undefined);
  const token = getToken();
  if (token && !headers.has('Authorization')) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  return fetch(input, { ...init, headers });
}

/** URL del stream SSE con el token (EventSource no admite cabeceras). */
export function streamUrl(): string {
  const token = getToken();
  return token
    ? `/api/stream?token=${encodeURIComponent(token)}`
    : '/api/stream';
}

/** ¿Funciona localStorage en este contexto? */
export function storageWorks(): boolean {
  try {
    const probe = '__patrimonia_probe__';
    window.localStorage.setItem(probe, '1');
    window.localStorage.removeItem(probe);
    return true;
  } catch {
    return false;
  }
}

/** ¿Se pueden escribir cookies en este contexto? */
export function cookiesWork(): boolean {
  try {
    const probe = '__patrimonia_probe__';
    document.cookie = `${probe}=1; path=/; max-age=60`;
    const ok = document.cookie.includes(probe);
    document.cookie = `${probe}=; path=/; max-age=0`;
    return ok;
  } catch {
    return false;
  }
}
