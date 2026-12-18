'use client';

import Link from 'next/link';
import { useState } from 'react';
import {
  ArrowRight,
  Sparkles,
  Wallet,
} from 'lucide-react';
import { usePortfolio } from '@/components/portfolio-context';
import { PerformanceChart } from '@/components/performance-chart';
import { AllocationDonut } from '@/components/allocation-donut';
import { HoldingsTable } from '@/components/holdings-table';
import { apiFetch } from '@/lib/client-auth';
import { useToast } from '@/components/ui/toast';
import { cn, fmtEur, fmtPct } from '@/lib/utils';

export default function DashboardPage() {
  const { user, assets, totals, loading, refresh, connected, anySimulated } = usePortfolio();
  const toast = useToast();
  const [demoLoading, setDemoLoading] = useState(false);

  const loadDemo = async () => {
    setDemoLoading(true);
    try {
      const res = await apiFetch('/api/assets/demo', { method: 'POST' });
      if (!res.ok) throw new Error();
      await refresh();
      toast.success('Cartera de ejemplo cargada con 8 posiciones');
    } catch {
      toast.error('No se pudo cargar la cartera de ejemplo');
    } finally {
      setDemoLoading(false);
    }
  };

  const today = new Date().toLocaleDateString('es-ES', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  });

  if (loading) {
    return (
      <div className="space-y-5">
        <div className="skeleton h-9 w-64" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[...Array(4)].map((_, i) => (
            <div key={i} className="skeleton h-28" />
          ))}
        </div>
        <div className="skeleton h-80" />
      </div>
    );
  }

  if (assets.length === 0) {
    return (
      <div className="min-h-[70vh] grid place-items-center">
        <div className="card p-10 max-w-lg text-center anim-in">
          <span className="inline-grid place-items-center w-16 h-16 rounded-2xl bg-brandsoft text-brand mb-5">
            <Sparkles size={26} />
          </span>
          <h1 className="text-xl font-semibold text-ink">
            Tu cartera está vacía
          </h1>
          <p className="mt-2 text-sm text-ink2 leading-relaxed">
            Añade tus primeras posiciones (cripto, acciones, ETFs, fondos, inmuebles o
            préstamos) o carga una cartera de ejemplo para ver la app en acción con
            precios reales.
          </p>
          <div className="mt-7 flex flex-col sm:flex-row gap-3 justify-center">
            <button
              onClick={loadDemo}
              disabled={demoLoading}
              className="btn btn-primary"
            >
              {demoLoading ? 'Cargando…' : 'Cargar cartera de ejemplo'}
            </button>
            <Link href="/cartera" className="btn btn-ghost">
              Añadir mi primer activo
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const up = totals.totalPlEur >= 0;

  return (
    <div className="space-y-5 md:space-y-6">
      {/* Encabezado */}
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-ink">
            Hola, {user.name.split(' ')[0]}
          </h1>
          <p className="text-sm text-ink3 mt-1">{today}</p>
        </div>
        <div className="flex items-center gap-2 text-xs">
          <span
            className={cn(
              'badge',
              connected
                ? 'bg-upsoft text-up border-up/25'
                : 'bg-downsoft text-down border-down/25',
            )}
          >
            <span
              className={cn(
                'w-1.5 h-1.5 rounded-full',
                connected ? 'bg-up live-dot' : 'bg-down',
              )}
            />
            {connected ? 'En vivo' : 'Reconectando…'}
          </span>
          {anySimulated && (
            <span className="badge bg-card2 text-ink2 border-line" title="Algunos precios no están disponibles ahora mismo y se están simulando">
              Datos parciales
            </span>
          )}
        </div>
      </header>

      {/* KPIs: invertido primero y valor total (invertido ± ganancias/pérdidas) */}
      <div className="grid grid-cols-2 gap-3 md:gap-4">
        <KpiCard
          label="Invertido"
          value={fmtEur(totals.totalCostEur, 0)}
          sub={<span className="text-xs text-ink3">coste de adquisición</span>}
          icon={<ArrowRight size={16} className="-rotate-45" />}
        />
        <KpiCard
          label="Valor total"
          value={
            <span className={up ? 'text-up' : 'text-down'}>
              {fmtEur(totals.totalValueEur, 0)}
            </span>
          }
          sub={
            <span
              className={cn(
                'tabular text-xs font-semibold',
                up ? 'text-up' : 'text-down',
              )}
            >
              {up ? '+' : ''}
              {fmtEur(totals.totalPlEur, 0)} ({fmtPct(totals.totalPlPercent)})
            </span>
          }
          icon={<Wallet size={16} />}
          tone={up ? 'up' : 'down'}
          big
        />
      </div>

      {/* Gráficos */}
      <div className="grid xl:grid-cols-5 gap-4 md:gap-6">
        <div className="xl:col-span-3">
          <PerformanceChart />
        </div>
        <div className="xl:col-span-2">
          <AllocationDonut totals={totals} />
        </div>
      </div>

      {/* Posiciones */}
      <section className="card p-5 md:p-6 anim-in">
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-sm font-semibold text-ink">Tus posiciones</h2>
          <Link
            href="/cartera"
            className="inline-flex items-center gap-1 text-xs font-medium text-brand hover:text-brand/80 transition-colors"
          >
            Gestionar cartera
            <ArrowRight size={13} />
          </Link>
        </div>
        <HoldingsTable assets={assets.slice(0, 6)} />
        {assets.length > 6 && (
          <p className="mt-4 text-center text-xs text-ink3">
            Mostrando 6 de {assets.length} posiciones
          </p>
        )}
      </section>
    </div>
  );
}

function KpiCard({
  label,
  value,
  sub,
  icon,
  tone,
  big,
}: {
  label: string;
  value: React.ReactNode;
  sub?: React.ReactNode;
  icon: React.ReactNode;
  tone?: 'up' | 'down';
  big?: boolean;
}) {
  return (
    <div className="card p-4 md:p-5 anim-in">
      <div className="flex items-center justify-between">
        <span className="text-xs font-medium text-ink3">{label}</span>
        <span
          className={cn(
            'grid place-items-center w-7 h-7 rounded-lg',
            tone === 'up'
              ? 'bg-upsoft text-up'
              : tone === 'down'
                ? 'bg-downsoft text-down'
                : 'bg-card2 text-ink2',
          )}
        >
          {icon}
        </span>
      </div>
      <div
        className={cn(
          'tabular font-semibold text-ink mt-2 tracking-tight',
          big ? 'text-2xl md:text-3xl' : 'text-xl md:text-2xl',
        )}
      >
        {value}
      </div>
      {sub && <div className="mt-1">{sub}</div>}
    </div>
  );
}
