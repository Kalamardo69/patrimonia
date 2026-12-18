'use client';

import { memo, useEffect, useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { cn, fmtEur, fmtEurCompact, fmtPct } from '@/lib/utils';
import { apiFetch } from '@/lib/client-auth';

const RANGES = [
  { key: '1D', label: 'Hoy' },
  { key: '1W', label: '1 sem' },
  { key: '1M', label: '1M' },
  { key: '6M', label: '6M' },
  { key: '1Y', label: '1 año' },
  { key: '3Y', label: '3 años' },
  { key: '5Y', label: '5 años' },
  { key: 'ALL', label: 'Todo' },
];

interface PerfResponse {
  points: Array<{ date: string; value: number }>;
  live: number | null;
  periodChangePercent: number;
  hasHistory: boolean;
}

/** Caché por rango (60 s): al navegar entre páginas el gráfico aparece
 *  al instante en vez de re-pedir y re-montar desde cero. */
const CACHE_TTL_MS = 60_000;
const rangeCache = new Map<string, { data: PerfResponse; at: number }>();

/** Etiqueta del eje X según el rango. */
function fmtAxisTick(t: number, range: string): string {
  const d = new Date(t);
  if (range === '1D') {
    return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  }
  if (range === '1W') {
    return d.toLocaleDateString('es-ES', { weekday: 'short' });
  }
  if (range === 'ALL') {
    return d.toLocaleDateString('es-ES', { year: 'numeric' });
  }
  return d.toLocaleDateString('es-ES', { month: 'short', year: '2-digit' });
}

/** Etiqueta del tooltip (fecha) según el rango. */
function fmtPointDate(t: number, range: string): string {
  const d = new Date(t);
  if (range === '1D') {
    return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' });
  }
  if (range === '1W') {
    return (
      d.toLocaleDateString('es-ES', { weekday: 'short', day: 'numeric' }) +
      ' · ' +
      d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' })
    );
  }
  return d.toLocaleDateString('es-ES', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
}

export const PerformanceChart = memo(function PerformanceChart() {
  const [range, setRange] = useState('1M');
  const [data, setData] = useState<PerfResponse | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;

    const cached = rangeCache.get(range);
    if (cached && Date.now() - cached.at < CACHE_TTL_MS) {
      setData(cached.data);
      setLoading(false);
      return () => {
        cancelled = true;
      };
    }

    setLoading(true);
    apiFetch(`/api/performance?range=${range}`, { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error('error'))))
      .then((d: PerfResponse) => {
        rangeCache.set(range, { data: d, at: Date.now() });
        if (!cancelled) setData(d);
      })
      .catch(() => {
        if (!cancelled) {
          setData({ points: [], live: null, periodChangePercent: 0, hasHistory: false });
        }
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [range]);

  const chartData = useMemo(
    () =>
      (data?.points ?? []).map((p) => ({
        date: new Date(p.date).getTime(),
        value: p.value,
      })),
    [data],
  );

  const up = (data?.periodChangePercent ?? 0) >= 0;

  return (
    <section className="card p-5 md:p-6 anim-in">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div>
          <h2 className="text-sm font-semibold text-ink">Evolución</h2>
          <p className="text-xs text-ink3 mt-0.5">
            {data && data.points.length > 1 ? (
              <>
                Cambio del período:{' '}
                <span className={up ? 'text-up' : 'text-down'}>
                  {fmtPct(data.periodChangePercent)}
                </span>
              </>
            ) : (
              'Valor de tu cartera en el tiempo'
            )}
          </p>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {RANGES.map((r) => (
            <button
              key={r.key}
              onClick={() => setRange(r.key)}
              className={cn(
                'chip !py-1.5 !px-3 !text-xs',
                range === r.key && 'chip-active',
              )}
            >
              {r.label}
            </button>
          ))}
        </div>
      </div>

      <div className="h-56 md:h-72 -mx-2">
        {loading ? (
          <div className="skeleton w-full h-full" />
        ) : chartData.length < 2 ? (
          <div className="h-full grid place-items-center text-center px-6">
            <div>
              <p className="text-sm text-ink2">
                {data?.hasHistory === false && chartData.length <= 1
                  ? 'Aún no hay histórico disponible para este período.'
                  : 'Necesitas al menos un activo para ver la evolución.'}
              </p>
              <p className="text-xs text-ink3 mt-1">
                Se reconstruye con el histórico de precios de tus posiciones actuales.
              </p>
            </div>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 8, right: 8, bottom: 0, left: 8 }}>
              <defs>
                <linearGradient id="perfGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor={up ? '#34d399' : '#fb7185'} stopOpacity={0.28} />
                  <stop offset="100%" stopColor={up ? '#34d399' : '#fb7185'} stopOpacity={0} />
                </linearGradient>
              </defs>
              <XAxis
                dataKey="date"
                type="number"
                scale="time"
                domain={['dataMin', 'dataMax']}
                tickFormatter={(t: number) => fmtAxisTick(t, range)}
                stroke="#5f6b83"
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                minTickGap={48}
              />
              <YAxis
                tickFormatter={(v: number) => fmtEurCompact(v)}
                stroke="#5f6b83"
                tick={{ fontSize: 11 }}
                tickLine={false}
                axisLine={false}
                width={64}
                domain={['auto', 'auto']}
              />
              <Tooltip
                cursor={{ stroke: 'rgba(148,163,184,0.3)' }}
                content={({ active, payload }) => {
                  if (!active || !payload?.length) return null;
                  const p = payload[0].payload as { date: number; value: number };
                  return (
                    <div className="card px-3.5 py-2.5 text-sm shadow-xl">
                      <div className="text-xs text-ink3 mb-0.5">
                        {fmtPointDate(p.date, range)}
                      </div>
                      <div className="tabular font-semibold text-ink">{fmtEur(p.value)}</div>
                    </div>
                  );
                }}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke={up ? '#34d399' : '#fb7185'}
                strokeWidth={2}
                fill="url(#perfGrad)"
                isAnimationActive={false}
                activeDot={{ r: 4, fill: up ? '#34d399' : '#fb7185', strokeWidth: 0 }}
              />
            </AreaChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
});
