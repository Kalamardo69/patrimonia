'use client';

import { useEffect, useRef, useState } from 'react';
import { cn, fmtEur, fmtNum, fmtPct } from '@/lib/utils';
import { ASSET_TYPE_SHORT, ASSET_TYPE_COLORS } from '@/lib/types';
import type { ValuedAsset } from '@/lib/valuation';

/** Precio en vivo con destello verde/rojo al cambiar */
export function LivePriceCell({ asset }: { asset: ValuedAsset }) {
  const [flash, setFlash] = useState<'up' | 'down' | null>(null);
  const prevRef = useRef<number | null>(asset.priceEur);

  useEffect(() => {
    const prev = prevRef.current;
    const cur = asset.priceEur;
    if (cur != null && prev != null && cur !== prev) {
      setFlash(cur > prev ? 'up' : 'down');
      prevRef.current = cur;
      const t = setTimeout(() => setFlash(null), 950);
      return () => clearTimeout(t);
    }
    if (cur != null) prevRef.current = cur;
  }, [asset.priceEur]);

  if (asset.pendingPrice) {
    return <span className="text-ink3 text-xs">Sincronizando…</span>;
  }
  if (asset.priceEur == null) {
    return <span className="text-ink3">—</span>;
  }

  return (
    <span
      className={cn(
        'tabular inline-block px-1.5 -mx-1.5 transition-colors',
        flash === 'up' && 'flash-up',
        flash === 'down' && 'flash-down',
      )}
    >
      {fmtEur(asset.priceEur)}
      {asset.type === 'LOAN' && (
        <span className="ml-1 text-[10px] text-ink3">+interés</span>
      )}
    </span>
  );
}

/** Etiqueta de clase de activo */
export function TypeBadge({ type }: { type: ValuedAsset['type'] }) {
  const color = ASSET_TYPE_COLORS[type];
  return (
    <span
      className="badge"
      style={{ background: `${color}1a`, color, borderColor: `${color}33` }}
    >
      <span className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      {ASSET_TYPE_SHORT[type]}
    </span>
  );
}

/** Chip de % con color según signo */
export function DeltaPct({
  value,
  size = 'sm',
}: {
  value: number | null;
  size?: 'sm' | 'md';
}) {
  if (value == null || !Number.isFinite(value)) {
    return <span className="text-ink3">—</span>;
  }
  const up = value >= 0;
  return (
    <span
      className={cn(
        'tabular font-semibold',
        size === 'sm' ? 'text-xs' : 'text-sm',
        up ? 'text-up' : 'text-down',
      )}
    >
      {fmtPct(value)}
    </span>
  );
}

export function DeltaEur({
  value,
  className,
}: {
  value: number | null;
  className?: string;
}) {
  if (value == null || !Number.isFinite(value)) {
    return <span className="text-ink3">—</span>;
  }
  const up = value >= 0;
  return (
    <span className={cn('tabular', up ? 'text-up' : 'text-down', className)}>
      {up ? '+' : ''}
      {fmtEur(value)}
    </span>
  );
}

/** Nombre + metadatos de un activo */
export function AssetNameCell({ asset }: { asset: ValuedAsset }) {
  return (
    <div className="min-w-0">
      <div className="font-medium text-ink truncate">{asset.name}</div>
      <div className="text-xs text-ink3 truncate">
        {asset.symbol ? (
          <>
            {asset.symbol}
            {asset.symbol.endsWith('-EUR') || asset.symbol.endsWith('.MC') || asset.symbol.endsWith('.DE')
              ? ''
              : ` · ${asset.currency}`}
          </>
        ) : asset.borrower ? (
          <>Prestatario: {asset.borrower}</>
        ) : asset.location ? (
          asset.location
        ) : (
          asset.type === 'FUND'
            ? 'Valor liquidativo manual'
            : ''
        )}
      </div>
    </div>
  );
}

/** Cantidad formateada según tipo */
export function QuantityCell({ asset }: { asset: ValuedAsset }) {
  if (asset.type === 'REAL_ESTATE' || asset.type === 'LOAN') {
    return <span className="text-ink3">—</span>;
  }
  return <span className="tabular">{fmtNum(asset.quantity)}</span>;
}
