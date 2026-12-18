'use client';

import {
  ArrowDownRight,
  ArrowUpRight,
  Pencil,
  Plus,
  Trash2,
  Wallet,
} from 'lucide-react';
import { fmtEur, fmtNum } from '@/lib/utils';
import type { ValuedAsset } from '@/lib/valuation';
import {
  AssetNameCell,
  DeltaEur,
  DeltaPct,
  LivePriceCell,
  QuantityCell,
  TypeBadge,
} from '@/components/live-cells';

interface HoldingsTableProps {
  assets: ValuedAsset[];
  onBuy?: (asset: ValuedAsset) => void;
  onSell?: (asset: ValuedAsset) => void;
  onEdit?: (asset: ValuedAsset) => void;
  onDelete?: (asset: ValuedAsset) => void;
}

export function HoldingsTable({
  assets,
  onBuy,
  onSell,
  onEdit,
  onDelete,
}: HoldingsTableProps) {
  const withActions = Boolean(onBuy || onSell || onEdit || onDelete);

  const sorted = [...assets].sort((a, b) => b.valueEur - a.valueEur);

  return (
    <>
      {/* ---------- Tabla (escritorio) ---------- */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-xs text-ink3 border-b border-linesoft">
              <th className="font-medium py-2.5 pr-4">Activo</th>
              <th className="font-medium py-2.5 pr-4">Clase</th>
              <th className="font-medium py-2.5 pr-4 text-right">Cantidad</th>
              <th className="font-medium py-2.5 pr-4 text-right">Precio medio</th>
              <th className="font-medium py-2.5 pr-4 text-right">Precio actual</th>
              <th className="font-medium py-2.5 pr-4 text-right">Valor</th>
              <th className="font-medium py-2.5 pr-4 text-right">G/P total</th>
              <th className="font-medium py-2.5 pr-4 text-right">Hoy</th>
              {withActions && <th className="font-medium py-2.5 text-right">Acciones</th>}
            </tr>
          </thead>
          <tbody>
            {sorted.map((a) => (
              <tr
                key={a.id}
                className="border-b border-linesoft/60 hover:bg-card2/40 transition-colors"
              >
                <td className="py-3 pr-4 max-w-56">
                  <AssetNameCell asset={a} />
                </td>
                <td className="py-3 pr-4">
                  <TypeBadge type={a.type} />
                </td>
                <td className="py-3 pr-4 text-right text-ink2">
                  <QuantityCell asset={a} />
                </td>
                <td className="py-3 pr-4 text-right tabular text-ink2">
                  {fmtEur(a.avgPrice)}
                </td>
                <td className="py-3 pr-4 text-right text-ink">
                  <LivePriceCell asset={a} />
                </td>
                <td className="py-3 pr-4 text-right tabular font-semibold text-ink">
                  {fmtEur(a.valueEur, 0)}
                </td>
                <td className="py-3 pr-4 text-right">
                  <div className="tabular">
                    <DeltaEur value={a.plEur} className="text-xs block" />
                    <DeltaPct value={a.plPercent} />
                  </div>
                </td>
                <td className="py-3 pr-4 text-right">
                  <div className="tabular">
                    <DeltaEur value={a.dayChangeEur} className="text-xs block" />
                    {a.quoteSource ? (
                      <DeltaPct
                        value={
                          a.dayChangeEur != null && a.valueEur - a.dayChangeEur !== 0
                            ? (a.dayChangeEur / (a.valueEur - a.dayChangeEur)) * 100
                            : 0
                        }
                      />
                    ) : (
                      <span className="text-ink3 text-xs">—</span>
                    )}
                  </div>
                </td>
                {withActions && (
                  <td className="py-3 text-right whitespace-nowrap">
                    <div className="inline-flex gap-1">
                      <IconBtn title="Comprar más" onClick={() => onBuy?.(a)} success>
                        <Plus size={14} />
                      </IconBtn>
                      {a.type !== 'REAL_ESTATE' && a.type !== 'LOAN' && (
                        <IconBtn title="Vender" onClick={() => onSell?.(a)} danger>
                          <ArrowUpRight size={14} />
                        </IconBtn>
                      )}
                      <IconBtn title="Editar" onClick={() => onEdit?.(a)}>
                        <Pencil size={14} />
                      </IconBtn>
                      <IconBtn title="Eliminar" onClick={() => onDelete?.(a)} danger>
                        <Trash2 size={14} />
                      </IconBtn>
                    </div>
                  </td>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* ---------- Tarjetas (móvil) ---------- */}
      <ul className="md:hidden space-y-2.5">
        {sorted.map((a) => (
          <li key={a.id} className="card !rounded-2xl p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <div className="font-medium text-ink truncate">{a.name}</div>
                <div className="mt-1.5">
                  <TypeBadge type={a.type} />
                </div>
              </div>
              <div className="text-right shrink-0">
                <div className="tabular font-semibold text-ink">
                  {fmtEur(a.valueEur, 0)}
                </div>
                <div className="mt-0.5">
                  <DeltaPct value={a.plPercent} />
                </div>
              </div>
            </div>
            <div className="mt-3 pt-3 border-t border-linesoft grid grid-cols-3 gap-2 text-xs">
              <div>
                <div className="text-ink3 mb-0.5">
                  {a.type === 'REAL_ESTATE' || a.type === 'LOAN' ? 'Base' : 'Cantidad'}
                </div>
                <div className="tabular text-ink2">
                  {a.type === 'REAL_ESTATE' || a.type === 'LOAN'
                    ? fmtEur(a.avgPrice, 0)
                    : fmtNum(a.quantity)}
                </div>
              </div>
              <div>
                <div className="text-ink3 mb-0.5">Precio actual</div>
                <div className="text-ink2">
                  <LivePriceCell asset={a} />
                </div>
              </div>
              <div>
                <div className="text-ink3 mb-0.5">Hoy</div>
                <div>
                  <DeltaEur value={a.dayChangeEur} className="text-xs" />
                </div>
              </div>
            </div>
            {withActions && (
              <div className="mt-3 pt-3 border-t border-linesoft flex gap-2">
                <button className="btn btn-ghost btn-sm flex-1" onClick={() => onBuy?.(a)}>
                  <Plus size={13} /> Comprar
                </button>
                {a.type !== 'REAL_ESTATE' && a.type !== 'LOAN' && (
                  <button className="btn btn-ghost btn-sm flex-1" onClick={() => onSell?.(a)}>
                    <ArrowDownRight size={13} /> Vender
                  </button>
                )}
                <button className="btn btn-ghost btn-sm" onClick={() => onEdit?.(a)}>
                  <Pencil size={13} />
                </button>
                <button className="btn btn-ghost btn-sm !text-down" onClick={() => onDelete?.(a)}>
                  <Trash2 size={13} />
                </button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {sorted.length === 0 && (
        <div className="py-14 grid place-items-center text-center">
          <Wallet size={30} className="text-ink3 mb-3" />
          <p className="text-sm text-ink2">Sin posiciones que mostrar</p>
        </div>
      )}
    </>
  );
}

function IconBtn({
  children,
  title,
  onClick,
  danger,
  success,
}: {
  children: React.ReactNode;
  title: string;
  onClick: () => void;
  danger?: boolean;
  success?: boolean;
}) {
  return (
    <button
      title={title}
      aria-label={title}
      onClick={onClick}
      className={`p-1.5 rounded-lg border border-linesoft transition-colors ${
        danger
          ? 'text-down hover:bg-downsoft'
          : success
            ? 'text-up hover:bg-upsoft'
            : 'text-ink2 hover:bg-card2 hover:text-ink'
      }`}
    >
      {children}
    </button>
  );
}
