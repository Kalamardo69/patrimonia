'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useState, type ReactNode } from 'react';
import {
  LayoutDashboard,
  Wallet,
  ArrowLeftRight,
  Settings,
  LogOut,
  Radio,
} from 'lucide-react';
import { Logo } from '@/components/brand';
import { usePortfolio } from '@/components/portfolio-context';
import { cn } from '@/lib/utils';
import { apiFetch, clearToken } from '@/lib/client-auth';

const NAV = [
  { href: '/', label: 'Inicio', icon: LayoutDashboard },
  { href: '/cartera', label: 'Cartera', icon: Wallet },
  { href: '/transacciones', label: 'Movimientos', icon: ArrowLeftRight },
  { href: '/ajustes', label: 'Ajustes', icon: Settings },
];

interface AppShellProps {
  user: { name: string; email: string };
  children: ReactNode;
}

export function AppShell({ user, children }: AppShellProps) {
  const pathname = usePathname();
  const [loggingOut, setLoggingOut] = useState(false);
  const { connected, anySimulated } = usePortfolio();

  const logout = async () => {
    setLoggingOut(true);
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
      clearToken();
      window.location.assign('/');
    } finally {
      setLoggingOut(false);
    }
  };

  const initials = user.name
    .split(' ')
    .map((p) => p[0])
    .slice(0, 2)
    .join('')
    .toUpperCase();

  return (
    <div className="min-h-dvh flex">
      {/* ---------- Sidebar (escritorio) ---------- */}
      <aside
        className="hidden md:flex flex-col w-60 shrink-0 border-r border-linesoft bg-surface sticky top-0 safe-top safe-left"
        style={{ height: 'calc(100dvh - env(safe-area-inset-top, 0px))' }}
      >
        <div className="px-5 py-5">
          <Logo />
        </div>
        <nav className="flex-1 px-3 space-y-1">
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition-all',
                  active
                    ? 'bg-brandsoft text-brand'
                    : 'text-ink2 hover:text-ink hover:bg-card2',
                )}
              >
                <Icon size={18} />
                {label}
              </Link>
            );
          })}
        </nav>

        <div className="p-3 space-y-2">
          <div className="flex items-center gap-2 px-2 text-[11px] text-ink3">
            <Radio
              size={13}
              className={cn(
                connected ? 'text-up live-dot' : 'text-down',
              )}
            />
            {connected
              ? anySimulated
                ? 'Tiempo real · parcial'
                : 'Tiempo real · Yahoo Finance'
              : 'Reconectando…'}
          </div>
          <div className="flex items-center gap-3 px-2 py-2 rounded-xl bg-card2/60 border border-linesoft">
            <span className="grid place-items-center w-9 h-9 rounded-full bg-brand/15 text-brand text-xs font-bold">
              {initials}
            </span>
            <span className="min-w-0">
              <span className="block text-sm font-medium text-ink truncate">{user.name}</span>
              <span className="block text-xs text-ink3 truncate">{user.email}</span>
            </span>
          </div>
          <button
            onClick={logout}
            disabled={loggingOut}
            className="btn btn-ghost btn-sm w-full"
          >
            <LogOut size={15} />
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* ---------- Contenido ---------- */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Header móvil */}
        <header
          className="md:hidden sticky top-0 z-40 flex items-center justify-between px-4 py-3 bg-bg border-b border-linesoft safe-top safe-left safe-right"
        >
          <Logo size={30} />
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1.5 text-[11px] text-ink3">
              <Radio
                size={12}
                className={cn(connected ? 'text-up live-dot' : 'text-down')}
              />
              {connected ? 'En vivo' : 'Reconectando'}
            </span>
            <span className="grid place-items-center w-8 h-8 rounded-full bg-brand/15 text-brand text-[11px] font-bold">
              {initials}
            </span>
          </div>
        </header>

        <main className="flex-1 w-full max-w-6xl mx-auto px-4 md:px-8 py-5 md:py-8 pb-28 md:pb-10">
          {children}
        </main>

        {/* Tabs inferior (móvil, estilo iOS) */}
        <nav
          className="md:hidden fixed bottom-0 inset-x-0 z-40 grid grid-cols-4 bg-surface border-t border-line safe-left safe-right"
          style={{ paddingBottom: 'env(safe-area-inset-bottom, 0px)' }}
        >
          {NAV.map(({ href, label, icon: Icon }) => {
            const active = href === '/' ? pathname === '/' : pathname.startsWith(href);
            return (
              <Link
                key={href}
                href={href}
                className={cn(
                  'flex flex-col items-center gap-1 py-2.5 text-[10px] font-medium transition-colors',
                  active ? 'text-brand' : 'text-ink3',
                )}
              >
                <Icon size={20} strokeWidth={active ? 2.2 : 1.8} />
                {label}
              </Link>
            );
          })}
        </nav>
      </div>
    </div>
  );
}
