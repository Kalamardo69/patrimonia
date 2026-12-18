'use client';

import { useEffect, useState, type ReactNode } from 'react';
import { AppShell } from '@/components/app-shell';
import { PortfolioProvider } from '@/components/portfolio-context';
import { LoginForm } from '@/components/login-form';
import { Logo } from '@/components/brand';
import { apiFetch, getToken } from '@/lib/client-auth';

type Phase = 'checking' | 'authed' | 'anonymous';

/**
 * Puerta de autenticación en cliente para navegadores que bloquean la
 * cookie de sesión (Safari en iframes, cookies desactivadas…).
 *
 * El layout del servidor renderiza esto cuando no encuentra sesión por
 * cookie: si hay un token guardado en localStorage (tras registrarse o
 * entrar), la app se abre igualmente con autenticación Bearer.
 */
export function AuthGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>('checking');
  const [user, setUser] = useState<{ name: string; email: string } | null>(null);

  useEffect(() => {
    let cancelled = false;
    const token = getToken();
    if (!token) {
      setPhase('anonymous');
      return;
    }
    (async () => {
      try {
        const res = await apiFetch('/api/me', { cache: 'no-store' });
        if (!res.ok) {
          if (!cancelled) setPhase('anonymous');
          return;
        }
        const data = await res.json();
        if (!cancelled) {
          setUser(data.user);
          setPhase('authed');
        }
      } catch {
        if (!cancelled) setPhase('anonymous');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  if (phase === 'checking') {
    return (
      <div className="min-h-dvh grid place-items-center bg-surface">
        <div className="flex flex-col items-center gap-4 anim-in">
          <Logo size={44} />
          <div className="flex items-center gap-2 text-sm text-ink2">
            <span className="h-2 w-2 rounded-full bg-brand animate-pulse" />
            Recuperando tu sesión…
          </div>
        </div>
      </div>
    );
  }

  if (phase === 'authed' && user) {
    return (
      <PortfolioProvider user={user}>
        <AppShell user={user}>{children}</AppShell>
      </PortfolioProvider>
    );
  }

  return <LoginForm />;
}
