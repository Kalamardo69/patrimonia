'use client';

import { useEffect, useState } from 'react';
import { Dialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { usePortfolio } from '@/components/portfolio-context';
import { fmtEur, fmtNum } from '@/lib/utils';
import { apiFetch } from '@/lib/client-auth';
import type { ValuedAsset } from '@/lib/valuation';

/* ================= Comprar / Vender ================= */

export function TradeDialog({
  asset,
  mode,
  onClose,
}: {
  asset: ValuedAsset | null;
  mode: 'buy' | 'sell';
  onClose: () => void;
}) {
  const toast = useToast();
  const { refresh } = usePortfolio();
  const [quantity, setQuantity] = useState('');
  const [price, setPrice] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (asset) {
      setQuantity('');
      setPrice(asset.priceEur != null ? String(Number(asset.priceEur.toFixed(2))) : '');
    }
  }, [asset, mode]);

  if (!asset) return null;

  const isBuy = mode === 'buy';
  const qty = Number(quantity) || 0;
  const p = Number(price) || 0;
  const total = qty * p;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (qty <= 0 || p < 0) return;
    setSaving(true);
    try {
      const res = await apiFetch(`/api/assets/${asset.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: isBuy ? 'buy' : 'sell', quantity: qty, price: p }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo completar la operación');
        return;
      }
      await refresh();
      toast.success(
        isBuy
          ? `Compra registrada: ${fmtNum(qty)} × ${asset.name}`
          : `Venta registrada: ${fmtNum(qty)} × ${asset.name}`,
      );
      onClose();
    } catch {
      toast.error('Error de red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog
      open
      onClose={onClose}
      title={isBuy ? `Comprar ${asset.name}` : `Vender ${asset.name}`}
      subtitle={`Posición actual: ${fmtNum(asset.quantity)} · Precio medio ${fmtEur(asset.avgPrice)}`}
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="input-label">Cantidad {isBuy ? 'a comprar' : 'a vender'}</label>
            <input
              className="input tabular"
              type="number"
              step="any"
              min="0"
              max={!isBuy ? asset.quantity : undefined}
              value={quantity}
              onChange={(e) => setQuantity(e.target.value)}
              required
              autoFocus
            />
          </div>
          <div>
            <label className="input-label">Precio por unidad (€)</label>
            <input
              className="input tabular"
              type="number"
              step="any"
              min="0"
              value={price}
              onChange={(e) => setPrice(e.target.value)}
              required
            />
          </div>
        </div>

        {!isBuy && qty > asset.quantity && (
          <p className="text-xs text-down">
            No puedes vender más de {fmtNum(asset.quantity)} unidades.
          </p>
        )}

        <div className="rounded-xl border border-linesoft bg-card2/50 p-3.5 text-sm flex items-center justify-between">
          <span className="text-ink2">Importe de la operación</span>
          <span className="tabular font-semibold text-ink">{fmtEur(total)}</span>
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            type="submit"
            disabled={saving || qty <= 0 || (!isBuy && qty > asset.quantity)}
            className={isBuy ? 'btn btn-primary' : 'btn btn-danger'}
          >
            {saving ? 'Procesando…' : isBuy ? 'Registrar compra' : 'Registrar venta'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ================= Editar / Revalorizar ================= */

export function EditDialog({
  asset,
  onClose,
}: {
  asset: ValuedAsset | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const { refresh } = usePortfolio();
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [borrower, setBorrower] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (asset) {
      setName(asset.name);
      setLocation(asset.location ?? '');
      setBorrower(asset.borrower ?? '');
      setInterestRate(asset.interestRate != null ? String(asset.interestRate) : '');
      setCurrentValue(
        asset.type === 'FUND' && asset.currentValue != null
          ? String(asset.currentValue)
          : asset.type === 'FUND' && asset.priceEur != null
            ? String(Number(asset.priceEur.toFixed(2)))
            : asset.currentValue != null
              ? String(asset.currentValue)
              : '',
      );
      setDate(asset.purchaseDate ? asset.purchaseDate.slice(0, 10) : '');
      setNotes(asset.notes ?? '');
    }
  }, [asset]);

  if (!asset) return null;

  const manualTypes = ['REAL_ESTATE', 'LOAN'];
  const showValueField = manualTypes.includes(asset.type) || asset.type === 'FUND';
  const valueLabel =
    asset.type === 'REAL_ESTATE'
      ? 'Valoración actual (€)'
      : asset.type === 'FUND'
        ? 'VL actual (€/participación)'
        : 'Saldo pendiente (€, opcional)';

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      // 1) metadatos
      const res = await apiFetch(`/api/assets/${asset.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          action: 'edit',
          name,
          location: asset.type === 'REAL_ESTATE' ? location || null : undefined,
          borrower: asset.type === 'LOAN' ? borrower || null : undefined,
          interestRate:
            asset.type === 'LOAN'
              ? interestRate === ''
                ? null
                : Number(interestRate)
              : undefined,
          purchaseDate: date ? new Date(date + 'T12:00:00Z').toISOString() : null,
          notes: notes || null,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error ?? 'No se pudo guardar');
        return;
      }

      // 2) revalorización (si cambió)
      if (showValueField && currentValue !== '' && Number(currentValue) !== asset.currentValue) {
        const res2 = await apiFetch(`/api/assets/${asset.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ action: 'revalue', currentValue: Number(currentValue) }),
        });
        if (!res2.ok) {
          const data = await res2.json();
          toast.error(data.error ?? 'No se pudo revalorizar');
          return;
        }
      }

      await refresh();
      toast.success('Activo actualizado');
      onClose();
    } catch {
      toast.error('Error de red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title={`Editar ${asset.name}`} subtitle={asset.symbol ?? undefined}>
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="input-label">Nombre</label>
          <input
            className="input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={80}
          />
        </div>

        {asset.type === 'REAL_ESTATE' && (
          <div>
            <label className="input-label">Ubicación</label>
            <input
              className="input"
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              maxLength={120}
            />
          </div>
        )}

        {asset.type === 'LOAN' && (
          <>
            <div>
              <label className="input-label">Prestatario</label>
              <input
                className="input"
                value={borrower}
                onChange={(e) => setBorrower(e.target.value)}
                maxLength={80}
              />
            </div>
            <div>
              <label className="input-label">Interés anual (%)</label>
              <input
                className="input tabular"
                type="number"
                step="any"
                min="0"
                max="100"
                value={interestRate}
                onChange={(e) => setInterestRate(e.target.value)}
              />
            </div>
          </>
        )}

        {showValueField && (
          <div>
            <label className="input-label">{valueLabel}</label>
            <input
              className="input tabular"
              type="number"
              step="any"
              min="0"
              value={currentValue}
              onChange={(e) => setCurrentValue(e.target.value)}
              placeholder="Sin cambios"
            />
          </div>
        )}

        <div>
          <label className="input-label">Fecha de compra / concesión</label>
          <input
            className="input"
            type="date"
            value={date}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>

        <div>
          <label className="input-label">Notas</label>
          <input
            className="input"
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            maxLength={280}
          />
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" className="btn btn-ghost" onClick={onClose}>
            Cancelar
          </button>
          <button type="submit" disabled={saving} className="btn btn-primary">
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/* ================= Confirmar borrado ================= */

export function DeleteDialog({
  asset,
  onClose,
}: {
  asset: ValuedAsset | null;
  onClose: () => void;
}) {
  const toast = useToast();
  const { refresh } = usePortfolio();
  const [saving, setSaving] = useState(false);

  if (!asset) return null;

  const confirm = async () => {
    setSaving(true);
    try {
      const res = await apiFetch(`/api/assets/${asset.id}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json();
        toast.error(data.error ?? 'No se pudo eliminar');
        return;
      }
      await refresh();
      toast.success(`${asset.name} eliminado de la cartera`);
      onClose();
    } catch {
      toast.error('Error de red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open onClose={onClose} title="Eliminar posición">
      <p className="text-sm text-ink2 leading-relaxed">
        ¿Seguro que quieres eliminar <span className="text-ink font-medium">{asset.name}</span>?
        Su valor era de <span className="tabular text-ink font-medium">{fmtEur(asset.valueEur, 0)}</span>.
        Los movimientos asociados se conservarán en tu historial.
      </p>
      <div className="mt-5 flex justify-end gap-2">
        <button className="btn btn-ghost" onClick={onClose}>
          Cancelar
        </button>
        <button className="btn btn-danger" onClick={confirm} disabled={saving}>
          {saving ? 'Eliminando…' : 'Sí, eliminar'}
        </button>
      </div>
    </Dialog>
  );
}
