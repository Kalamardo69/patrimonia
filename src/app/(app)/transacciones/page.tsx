'use client';

import { useEffect, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowDownLeft,
  ArrowUpRight,
  BadgeEuro,
  PlusCircle,
  MinusCircle,
  Tag,
  Trash2,
  Wand2,
} from 'lucide-react';
import { useToast } from '@/components/ui/toast';
import { fmtDateTime, fmtEur, fmtNum } from '@/lib/utils';
import type { TransactionDTO } from '@/lib/types';
import { ASSET_TYPE_COLORS, ASSET_TYPE_SHORT, type AssetType } from '@/lib/types';
import { apiFetch } from '@/lib/client-auth';

const TYPE_META: Record<string, { label: string; icon: typeof PlusCircle; tone: string }> = {
  ADD: { label: 'Añadido', icon: PlusCircle, tone: 'text-up' },
  BUY: { label: 'Compra', icon: ArrowDownLeft, tone: 'text-up' },
  SELL: { label: 'Venta', icon: ArrowUpRight, tone: 'text-brand' },
  VALUATION: { label: 'Revalorización', icon: BadgeEuro, tone: 'text-ink2' },
  REMOVE: { label: 'Eliminado', icon: Trash2, tone: 'text-down' },
  DEMO: { label: 'Cartera ejemplo', icon: Wand2, tone: 'text-brand' },
  CLEAR: { label: 'Cartera vaciada', icon: Trash2, tone: 'text-down' },
};

export default function TransaccionesPage() {
  const toast = useToast();
  const [txs, setTxs] = useState<TransactionDTO[] | null>(null);

  useEffect(() => {
    let cancelled = false;
    apiFetch('/api/transactions?limit=200', { cache: 'no-store' })
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error())))
      .then((d) => {
        if (!cancelled) setTxs(d.transactions ?? []);
      })
      .catch(() => {
        if (!cancelled) {
          setTxs([]);
          toast.error('No se pudieron cargar los movimientos');
        }
      });
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="space-y-5">
      <header>
        <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-ink">
          Movimientos
        </h1>
        <p className="text-sm text-ink3 mt-1">
          Historial completo de operaciones sobre tu cartera
        </p>
      </header>

      <section className="card p-5 md:p-6 anim-in">
        {txs === null ? (
          <div className="space-y-3">
            {[...Array(5)].map((_, i) => (
              <div key={i} className="skeleton h-14" />
            ))}
          </div>
        ) : txs.length === 0 ? (
          <div className="py-14 grid place-items-center text-center">
            <ArrowLeftRight size={30} className="text-ink3 mb-3" />
            <p className="text-sm text-ink2">
              Todavía no hay movimientos registrados
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-linesoft">
            {txs.map((t) => {
              const meta = TYPE_META[t.type] ?? {
                label: t.type,
                icon: Tag,
                tone: 'text-ink2',
              };
              const Icon = meta.icon;
              return (
                <li key={t.id} className="flex items-center gap-3.5 py-3.5">
                  <span className="grid place-items-center w-9 h-9 shrink-0 rounded-xl bg-card2 border border-linesoft">
                    <Icon size={16} className={meta.tone} />
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-sm font-medium text-ink">
                        {t.assetName ?? meta.label}
                      </span>
                      {t.assetType && (
                        <span
                          className="badge !py-0.5"
                          style={{
                            background: `${ASSET_TYPE_COLORS[t.assetType as AssetType]}1a`,
                            color: ASSET_TYPE_COLORS[t.assetType as AssetType],
                            borderColor: `${ASSET_TYPE_COLORS[t.assetType as AssetType]}33`,
                          }}
                        >
                          {ASSET_TYPE_SHORT[t.assetType as AssetType]}
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-ink3 mt-0.5">
                      {meta.label} · {fmtDateTime(t.createdAt)}
                      {t.note ? ` · ${t.note}` : ''}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    {t.quantity != null && (
                      <div className="tabular text-sm text-ink">
                        {fmtNum(t.quantity)} × {t.price != null ? fmtEur(t.price) : '—'}
                      </div>
                    )}
                    {t.amount != null && (
                      <div
                        className={`tabular text-xs ${
                          t.type === 'BUY' || t.type === 'ADD'
                            ? 'text-up'
                            : t.type === 'SELL' || t.type === 'REMOVE'
                              ? 'text-down'
                              : 'text-ink2'
                        }`}
                      >
                        {t.type === 'SELL' || t.type === 'REMOVE' ? '' : '+'}
                        {fmtEur(t.amount, 0)}
                      </div>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </section>
    </div>
  );
}
