'use client';

import { useEffect, useState } from 'react';
import { TrendingUp, ShieldCheck, Zap, Building2, LineChart, ExternalLink } from 'lucide-react';
import { Logo } from '@/components/brand';
import { useToast } from '@/components/ui/toast';
import { cn } from '@/lib/utils';
import {
  apiFetch,
  getToken,
  saveToken,
  storageWorks,
} from '@/lib/client-auth';

type Mode = 'login' | 'register';

export function LoginForm() {
  const toast = useToast();
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [embeddedBlocked, setEmbeddedBlocked] = useState(false);

  // Safari antiguo (y navegadores con privacidad estricta) bloquean el
  // almacenamiento cuando la app está incrustada en un iframe (la vista
  // previa). Sin cookie NI localStorage no hay forma de mantener la
  // sesión: detectado eso, ofrecemos abrir la app en una pestaña propia.
  // Ojo: si el navegador solo bloquea cookies pero permite localStorage
  // (particionado, como Chrome/Safari modernos), la sesión funciona igual
  // mediante el token de respaldo y NO hace falta el aviso.
  useEffect(() => {
    let inIframe = false;
    try {
      inIframe = window.self !== window.top;
    } catch {
      inIframe = true; // acceso a window.top bloqueado → está en iframe
    }
    if (!inIframe) return;
    if (!storageWorks()) setEmbeddedBlocked(true);
  }, []);

  // Si ya hay sesión válida guardada por token (cookies bloqueadas),
  // entra directamente en vez de pedir credenciales otra vez.
  useEffect(() => {
    if (!getToken()) return;
    let cancelled = false;
    (async () => {
      try {
        const res = await apiFetch('/api/me', { cache: 'no-store' });
        if (res.ok && !cancelled) window.location.replace('/');
      } catch {
        // sin conexión: se queda el formulario
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const url = mode === 'login' ? '/api/auth/login' : '/api/auth/register';
      const body =
        mode === 'login' ? { email, password } : { name, email, password };
      const res = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? 'Ha ocurrido un error');
        return;
      }
      // Token de respaldo: la sesión funciona aunque el navegador
      // bloquee la cookie (Safari en iframes, cookies desactivadas…)
      if (typeof data.token === 'string') saveToken(data.token);
      toast.success(
        mode === 'login'
          ? `Bienvenido de nuevo, ${data.user.name}`
          : `Cuenta creada. ¡Bienvenido, ${data.user.name}!`,
      );
      // recarga completa para que el layout de servidor revalúe la sesión
      window.location.assign('/');
    } catch {
      setError('No se pudo conectar con el servidor');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-dvh grid lg:grid-cols-2 safe-top safe-left safe-right">
      {/* Panel de marca */}
      <div className="relative hidden lg:flex flex-col justify-between p-12 overflow-hidden bg-surface border-r border-linesoft">
        <div
          className="absolute -top-40 -left-40 w-[560px] h-[560px] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(52,211,153,0.16), transparent 62%)' }}
        />
        <div
          className="absolute -bottom-52 -right-32 w-[600px] h-[600px] rounded-full pointer-events-none"
          style={{ background: 'radial-gradient(circle, rgba(14,165,164,0.13), transparent 62%)' }}
        />
        <Logo size={40} />
        <div className="relative space-y-10 max-w-md">
          <h1 className="text-4xl font-semibold tracking-tight leading-tight text-ink">
            Todo tu patrimonio,
            <br />
            <span className="text-brand">en tiempo real.</span>
          </h1>
          <ul className="space-y-5">
            {[
              {
                icon: Zap,
                title: 'Precios en vivo',
                desc: 'Cripto, acciones y ETFs se actualizan solos, cada pocos segundos.',
              },
              {
                icon: LineChart,
                title: 'Análisis profundo',
                desc: 'Rentabilidad, asignación por clases y evolución histórica.',
              },
              {
                icon: Building2,
                title: 'Más que mercados',
                desc: 'Fondos, inmuebles y préstamos: tu riqueza completa en un solo lugar.',
              },
              {
                icon: ShieldCheck,
                title: 'Privado y seguro',
                desc: 'Tus datos solo son tuyos: cifrado y sesiones protegidas.',
              },
            ].map((f) => (
              <li key={f.title} className="flex gap-4">
                <span className="grid place-items-center w-10 h-10 shrink-0 rounded-xl bg-brandsoft text-brand">
                  <f.icon size={18} />
                </span>
                <span>
                  <span className="block text-sm font-semibold text-ink">{f.title}</span>
                  <span className="block text-sm text-ink2 leading-snug">{f.desc}</span>
                </span>
              </li>
            ))}
          </ul>
        </div>
        <p className="text-xs text-ink3">
          Patrimonia · Seguimiento de cartera personal · Datos de mercado: Yahoo Finance
        </p>
      </div>

      {/* Formulario */}
      <div className="flex flex-col items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm anim-in">
          <div className="lg:hidden mb-10 flex justify-center">
            <Logo size={44} />
          </div>
          <h2 className="text-2xl font-semibold tracking-tight text-ink">
            {mode === 'login' ? 'Accede a tu cuenta' : 'Crea tu cuenta'}
          </h2>
          <p className="mt-1.5 text-sm text-ink2">
            {mode === 'login'
              ? 'Tu cartera te está esperando.'
              : 'Empieza a seguir tu patrimonio en minutos.'}
          </p>

          {/* Aviso: navegador bloqueado en vista incrustada */}
          {embeddedBlocked && (
            <div className="mt-6 rounded-xl border border-warn/40 bg-warnsoft px-4 py-4 text-sm">
              <p className="font-semibold text-ink">Tu navegador bloquea el acceso desde aquí</p>
              <p className="mt-1 text-ink2 leading-relaxed">
                Safari no permite iniciar sesión dentro de una vista incrustada.
                Abre Patrimonia en una pestaña propia y todo funcionará: precios
                en vivo, tu cartera y tu cuenta se guardan igualmente.
              </p>
              <a
                href={typeof window === 'undefined' ? '/' : window.location.href.split('#')[0]}
                target="_blank"
                rel="noopener noreferrer"
                className="btn btn-primary w-full !py-2.5 mt-3"
              >
                <ExternalLink size={16} />
                Abrir Patrimonia en una pestaña nueva
              </a>
            </div>
          )}

          {/* Tabs */}
          <div className="mt-7 grid grid-cols-2 gap-1 p-1 rounded-xl bg-card border border-linesoft">
            {(['login', 'register'] as Mode[]).map((m) => (
              <button
                key={m}
                onClick={() => {
                  setMode(m);
                  setError(null);
                }}
                className={cn(
                  'py-2 rounded-lg text-sm font-medium transition-all',
                  mode === m
                    ? 'bg-brandsoft text-brand'
                    : 'text-ink2 hover:text-ink',
                )}
              >
                {m === 'login' ? 'Entrar' : 'Crear cuenta'}
              </button>
            ))}
          </div>

          <form onSubmit={submit} className="mt-6 space-y-4">
            {mode === 'register' && (
              <div>
                <label className="input-label" htmlFor="name">
                  Nombre
                </label>
                <input
                  id="name"
                  className="input"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ana García"
                  autoComplete="name"
                  required
                  minLength={2}
                  maxLength={60}
                />
              </div>
            )}
            <div>
              <label className="input-label" htmlFor="email">
                Email
              </label>
              <input
                id="email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="tu@email.com"
                autoComplete="email"
                required
              />
            </div>
            <div>
              <label className="input-label" htmlFor="password">
                Contraseña
              </label>
              <input
                id="password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={mode === 'register' ? 'Mínimo 8 caracteres' : '••••••••'}
                autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                required
                minLength={mode === 'register' ? 8 : 1}
              />
            </div>

            {error && (
              <div className="rounded-xl border border-down/30 bg-downsoft px-4 py-3 text-sm text-down">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="btn btn-primary w-full !py-3"
            >
              {loading ? (
                'Conectando…'
              ) : mode === 'login' ? (
                <>
                  <TrendingUp size={16} /> Entrar
                </>
              ) : (
                'Crear cuenta y entrar'
              )}
            </button>
          </form>

          <p className="mt-6 text-center text-xs text-ink3 leading-relaxed">
            Tus datos se guardan cifrados en tu propia instancia.
            <br />
            Contraseñas protegidas con scrypt y sesiones seguras.
          </p>
        </div>
      </div>
    </div>
  );
}
