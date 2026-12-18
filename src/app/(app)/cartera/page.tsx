'use client';

import { useMemo, useState } from 'react';
import { Plus, Sparkles, Trash2 } from 'lucide-react';
import { usePortfolio } from '@/components/portfolio-context';
import { HoldingsTable } from '@/components/holdings-table';
import { AddAssetDialog } from '@/components/add-asset-dialog';
import { DeleteDialog, EditDialog, TradeDialog } from '@/components/asset-dialogs';
import { ConfirmDialog } from '@/components/ui/confirm';
import { useToast } from '@/components/ui/toast';
import { cn, fmtEur } from '@/lib/utils';
import { ASSET_TYPES, ASSET_TYPE_LABELS, type AssetType } from '@/lib/types';
import type { ValuedAsset } from '@/lib/valuation';
import { apiFetch } from '@/lib/client-auth';

type Filter = 'ALL' | AssetType;

export default function CarteraPage() {
  const { assets, totals, loading, refresh } = usePortfolio();
  const toast = useToast();
  const [filter, setFilter] = useState<Filter>('ALL');
  const [addOpen, setAddOpen] = useState(false);
  const [trade, setTrade] = useState<{ asset: ValuedAsset; mode: 'buy' | 'sell' } | null>(null);
  const [editAsset, setEditAsset] = useState<ValuedAsset | null>(null);
  const [deleteAsset, setDeleteAsset] = useState<ValuedAsset | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const [clearing, setClearing] = useState(false);

  const filtered = useMemo(
    () => (filter === 'ALL' ? assets : assets.filter((a) => a.type === filter)),
    [assets, filter],
  );

  const clearAll = async () => {
    setClearing(true);
    try {
      const res = await apiFetch('/api/assets/demo', { method: 'DELETE' });
      if (!res.ok) throw new Error();
      await refresh();
      toast.success('Cartera vaciada');
    } catch {
      toast.error('No se pudo vaciar la cartera');
    } finally {
      setClearing(false);
      setConfirmClear(false);
    }
  };

  const loadDemo = async () => {
    setClearing(true);
    try {
      const res = await apiFetch('/api/assets/demo', { method: 'POST' });
      if (!res.ok) throw new Error();
      await refresh();
      toast.success('Cartera de ejemplo cargada');
    } catch {
      toast.error('No se pudo cargar el ejemplo');
    } finally {
      setClearing(false);
    }
  };

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl md:text-3xl font-semibold tracking-tight text-ink">
            Cartera
          </h1>
          <p className="text-sm text-ink3 mt-1">
            {assets.length} posiciones · {fmtEur(totals.totalValueEur, 0)} en total
          </p>
        </div>
        <div className="flex gap-2">
          {assets.length === 0 && (
            <button onClick={loadDemo} disabled={clearing} className="btn btn-ghost">
              <Sparkles size={15} />
              {clearing ? 'Cargando…' : 'Cargar ejemplo'}
            </button>
          )}
          <button onClick={() => setAddOpen(true)} className="btn btn-primary">
            <Plus size={16} />
            Añadir activo
          </button>
        </div>
      </header>

      {/* Filtros por clase */}
      <div className="flex gap-1.5 overflow-x-auto pb-1 -mx-1 px-1">
        <button
          onClick={() => setFilter('ALL')}
          className={cn('chip', filter === 'ALL' && 'chip-active')}
        >
          Todas
        </button>
        {ASSET_TYPES.map((t) => {
          const count = assets.filter((a) => a.type === t).length;
          return (
            <button
              key={t}
              onClick={() => setFilter(t)}
              className={cn('chip', filter === t && 'chip-active')}
            >
              {ASSET_TYPE_LABELS[t]}
              {count > 0 && <span className="text-ink3">({count})</span>}
            </button>
          );
        })}
      </div>

      <section className="card p-5 md:p-6 anim-in">
        {loading ? (
          <div className="space-y-3">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="skeleton h-14" />
            ))}
          </div>
        ) : (
          <HoldingsTable
            assets={filtered}
            onBuy={(a) => setTrade({ asset: a, mode: 'buy' })}
            onSell={(a) => setTrade({ asset: a, mode: 'sell' })}
            onEdit={setEditAsset}
            onDelete={setDeleteAsset}
          />
        )}
      </section>

      {assets.length > 0 && (
        <div className="flex justify-end">
          <button
            onClick={() => setConfirmClear(true)}
            disabled={clearing}
            className="btn btn-ghost btn-sm !text-down"
          >
            <Trash2 size={14} />
            Vaciar cartera
          </button>
        </div>
      )}

      {/* Diálogos */}
      <AddAssetDialog open={addOpen} onClose={() => setAddOpen(false)} />
      {trade && (
        <TradeDialog
          asset={trade.asset}
          mode={trade.mode}
          onClose={() => setTrade(null)}
        />
      )}
      <EditDialog asset={editAsset} onClose={() => setEditAsset(null)} />
      <DeleteDialog asset={deleteAsset} onClose={() => setDeleteAsset(null)} />
      <ConfirmDialog
        open={confirmClear}
        title="Vaciar cartera"
        message="¿Eliminar todas tus posiciones? Se conservarán los movimientos como historial."
        confirmLabel="Vaciar"
        danger
        busy={clearing}
        onConfirm={clearAll}
        onClose={() => setConfirmClear(false)}
      />
    </div>
  );
}
