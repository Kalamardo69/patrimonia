'use client';

import { useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { fmtEur, fmtPct } from '@/lib/utils';
import { ASSET_TYPE_COLORS, ASSET_TYPE_LABELS, type AssetType } from '@/lib/types';
import type { PortfolioTotals } from '@/lib/valuation';

export function AllocationDonut({ totals }: { totals: PortfolioTotals }) {
  const [active, setActive] = useState<number | null>(null);

  const data = useMemo(
    () =>
      totals.byType
        .filter((t) => t.valueEur > 0)
        .map((t) => ({
          name: ASSET_TYPE_LABELS[t.type],
          type: t.type,
          value: t.valueEur,
          share: t.share,
        })),
    [totals],
  );

  if (data.length === 0) {
    return (
      <div className="h-56 grid place-items-center text-sm text-ink2">
        Sin datos de asignación
      </div>
    );
  }

  const total = totals.totalValueEur;
  // Guard: si los datos cambian (tick en vivo) mientras hay un segmento
  // activo, el índice puede quedar fuera de rango → protegido.
  const activeData =
    active != null && active >= 0 && active < data.length ? data[active] : null;

  return (
    <section className="card p-5 md:p-6 anim-in">
      <h2 className="text-sm font-semibold text-ink mb-4">Asignación por clases</h2>

      <div className="relative h-52">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={data}
              dataKey="value"
              nameKey="name"
              innerRadius="68%"
              outerRadius="94%"
              paddingAngle={2.5}
              strokeWidth={0}
              isAnimationActive={false}
              onMouseEnter={(_, i) => setActive(i)}
              onMouseLeave={() => setActive(null)}
            >
              {data.map((d, i) => (
                <Cell
                  key={d.type}
                  fill={ASSET_TYPE_COLORS[d.type as AssetType]}
                  opacity={active == null || active === i ? 1 : 0.35}
                  style={{ transition: 'opacity 0.2s', cursor: 'default', outline: 'none' }}
                />
              ))}
            </Pie>
            <Tooltip
              content={({ active: act, payload }) => {
                if (!act || !payload?.length) return null;
                const d = payload[0].payload as (typeof data)[number];
                return (
                  <div className="card px-3.5 py-2.5 text-sm shadow-xl">
                    <div className="text-xs text-ink3 mb-0.5">{d.name}</div>
                    <div className="tabular font-semibold text-ink">{fmtEur(d.value)}</div>
                    <div className="tabular text-xs text-ink2">{fmtPct(d.share * 100)} del total</div>
                  </div>
                );
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 grid place-items-center pointer-events-none">
          <div className="text-center">
            <div className="text-[11px] text-ink3 mb-0.5">
              {activeData ? activeData.name : 'Total'}
            </div>
            <div className="tabular text-lg font-semibold text-ink">
              {fmtEur(activeData ? activeData.value : total, 0)}
            </div>
            {activeData && (
              <div className="tabular text-xs text-ink2">
                {fmtPct(activeData.share * 100)}
              </div>
            )}
          </div>
        </div>
      </div>

      <ul className="mt-4 space-y-2">
        {data.map((d, i) => (
          <li
            key={d.type}
            className="flex items-center gap-3 text-sm cursor-default"
            onMouseEnter={() => setActive(i)}
            onMouseLeave={() => setActive(null)}
          >
            <span
              className="w-2.5 h-2.5 rounded-full shrink-0"
              style={{ background: ASSET_TYPE_COLORS[d.type as AssetType] }}
            />
            <span className="text-ink2 flex-1 truncate">{d.name}</span>
            <span className="tabular text-ink font-medium">{fmtPct(d.share * 100)}</span>
            <span className="tabular text-ink3 text-xs hidden sm:inline">
              {fmtEur(d.value, 0)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
