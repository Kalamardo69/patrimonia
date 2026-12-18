'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Loader2, Search, TrendingUp } from 'lucide-react';
import { Dialog } from '@/components/ui/dialog';
import { useToast } from '@/components/ui/toast';
import { usePortfolio } from '@/components/portfolio-context';
import { cn, fmtEur, fmtPct } from '@/lib/utils';
import { ASSET_TYPES, ASSET_TYPE_SHORT, type AssetType } from '@/lib/types';
import { apiFetch } from '@/lib/client-auth';
import type { Quote } from '@/lib/types';

interface SearchResult {
  symbol: string;
  name: string;
  exchange: string;
  type: AssetType;
}

export function AddAssetDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const toast = useToast();
  const { refresh } = usePortfolio();
  const [type, setType] = useState<AssetType>('CRYPTO');
  const [saving, setSaving] = useState(false);

  const reset = () => {
    setType('CRYPTO');
    setSaving(false);
  };

  const close = () => {
    reset();
    onClose();
  };

  const handleCreated = async (msg: string) => {
    await refresh();
    toast.success(msg);
    close();
  };

  return (
    <Dialog
      open={open}
      onClose={close}
      title="Añadir activo"
      subtitle="Cripto, acciones, ETFs, fondos, inmuebles y préstamos"
      wide
    >
      {/* Selector de clase */}
      <div className="flex flex-wrap gap-1.5 mb-5">
        {ASSET_TYPES.map((t) => (
          <button
            key={t}
            onClick={() => setType(t)}
            className={cn('chip !py-1.5', type === t && 'chip-active')}
          >
            {ASSET_TYPE_SHORT[t]}
          </button>
        ))}
      </div>

      {type === 'REAL_ESTATE' ? (
        <RealEstateForm onDone={handleCreated} saving={saving} setSaving={setSaving} />
      ) : type === 'LOAN' ? (
        <LoanForm onDone={handleCreated} saving={saving} setSaving={setSaving} />
      ) : type === 'FUND' ? (
        <FundForm onDone={handleCreated} saving={saving} setSaving={setSaving} />
      ) : (
        <MarketForm
          key={type}
          defaultType={type}
          onDone={handleCreated}
          saving={saving}
          setSaving={setSaving}
        />
      )}
    </Dialog>
  );
}

type FormProps = {
  onDone: (msg: string) => Promise<void>;
  saving: boolean;
  setSaving: (v: boolean) => void;
};

/* ================= Activo de mercado (cripto / acción / ETF) ================= */

function MarketForm({
  defaultType,
  onDone,
  saving,
  setSaving,
}: FormProps & { defaultType?: AssetType }) {
  const toast = useToast();
  const [type, setType] = useState<AssetType>(defaultType ?? 'CRYPTO');
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<SearchResult | null>(null);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quantity, setQuantity] = useState('');
  const [avgPrice, setAvgPrice] = useState('');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // búsqueda con debounce
  useEffect(() => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    if (!query.trim() || selected) {
      setResults([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    debounceRef.current = setTimeout(async () => {
      try {
        const res = await apiFetch(`/api/search?q=${encodeURIComponent(query)}`);
        const data = await res.json();
        setResults((data.results ?? []).filter((r: SearchResult) => r.type === type));
      } catch {
        setResults([]);
      } finally {
        setSearching(false);
      }
    }, 350);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [query, type, selected]);

  const selectSymbol = useCallback(async (r: SearchResult) => {
    setSelected(r);
    setQuery(r.name);
    setResults([]);
    setQuoteLoading(true);
    try {
      const res = await apiFetch(`/api/quote?symbol=${encodeURIComponent(r.symbol)}`);
      if (!res.ok) throw new Error();
      const data = await res.json();
      setQuote(data.quote);
      setAvgPrice(String(Number(data.quote.priceEur.toFixed(2))));
    } catch {
      setQuote(null);
    } finally {
      setQuoteLoading(false);
    }
  }, []);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setSaving(true);
    try {
      const res = await apiFetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type,
          symbol: selected.symbol,
          name: selected.name,
          currency: quote?.currency ?? 'EUR',
          quantity: Number(quantity),
          avgPrice: Number(avgPrice),
          purchaseDate: date ? new Date(date + 'T12:00:00Z').toISOString() : null,
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo crear la posición');
        return;
      }
      await onDone(`${selected.name} añadido a tu cartera`);
    } catch {
      toast.error('Error de red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      {/* clase concreta */}
      <div className="flex gap-1.5">
        {(defaultType === 'FUND'
          ? (['FUND'] as AssetType[])
          : (['CRYPTO', 'STOCK', 'ETF'] as AssetType[])
        ).map((t) => (
          <button
            key={t}
            type="button"
            onClick={() => {
              setType(t);
              setSelected(null);
              setQuery('');
            }}
            className={cn('chip !py-1.5 !text-xs', type === t && 'chip-active')}
          >
            {ASSET_TYPE_SHORT[t]}
          </button>
        ))}
      </div>

      <div className="relative">
        <label className="input-label">Buscar por nombre o símbolo</label>
        <div className="relative">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-ink3" />
          <input
            className="input !pl-9"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelected(null);
              setQuote(null);
            }}
            placeholder={type === 'CRYPTO' ? 'Bitcoin, BTC…' : 'Apple, AAPL, ITX…'}
            autoComplete="off"
            required={!selected}
          />
          {searching && (
            <Loader2 size={15} className="absolute right-3 top-1/2 -translate-y-1/2 text-ink3 animate-spin" />
          )}
        </div>

        {results.length > 0 && (
          <ul className="absolute z-20 left-0 right-0 mt-1.5 card !rounded-xl overflow-hidden max-h-64 overflow-y-auto">
            {results.map((r) => (
              <li key={r.symbol}>
                <button
                  type="button"
                  onClick={() => selectSymbol(r)}
                  className="w-full text-left px-4 py-2.5 hover:bg-card2 transition-colors"
                >
                  <div className="text-sm text-ink font-medium truncate">{r.name}</div>
                  <div className="text-xs text-ink3">
                    {r.symbol} · {r.exchange}
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Cotización actual */}
      {selected && (
        <div className="rounded-xl border border-linesoft bg-card2/50 p-4">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-sm font-medium text-ink">{selected.name}</div>
              <div className="text-xs text-ink3">{selected.symbol}</div>
            </div>
            {quoteLoading ? (
              <Loader2 size={18} className="animate-spin text-ink3" />
            ) : quote ? (
              <div className="text-right">
                <div className="tabular text-sm font-semibold text-ink">
                  {fmtEur(quote.priceEur)}
                </div>
                <div
                  className={cn(
                    'tabular text-xs font-medium',
                    quote.changePercent >= 0 ? 'text-up' : 'text-down',
                  )}
                >
                  {fmtPct(quote.changePercent)} hoy
                </div>
              </div>
            ) : (
              <span className="text-xs text-ink3">Precio no disponible</span>
            )}
          </div>
        </div>
      )}

      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="input-label">
            {type === 'CRYPTO' ? 'Cantidad (unidades)' : 'Cantidad'}
          </label>
          <input
            className="input tabular"
            type="number"
            step="any"
            min="0"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
            placeholder="0.5"
            required
          />
        </div>
        <div>
          <label className="input-label">Precio medio de compra (€)</label>
          <input
            className="input tabular"
            type="number"
            step="any"
            min="0"
            value={avgPrice}
            onChange={(e) => setAvgPrice(e.target.value)}
            placeholder="Precio actual"
            required
          />
        </div>
      </div>

      <div>
        <label className="input-label">Fecha de compra (opcional)</label>
        <input
          className="input"
          type="date"
          value={date}
          max={new Date().toISOString().slice(0, 10)}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>

      <div>
        <label className="input-label">Notas (opcional)</label>
        <input
          className="input"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ej. DCA mensual, plan de aportaciones…"
          maxLength={280}
        />
      </div>

      <div className="flex justify-end gap-2 pt-1">
        <button type="button" className="btn btn-ghost" onClick={() => setSelected(null)}>
          Cambiar activo
        </button>
        <button type="submit" disabled={!selected || saving} className="btn btn-primary">
          {saving ? 'Guardando…' : 'Añadir posición'}
        </button>
      </div>
    </form>
  );
}

/* ================= Fondo de inversión ================= */

function FundForm({ onDone, saving, setSaving }: FormProps) {
  const toast = useToast();
  const [mode, setMode] = useState<'symbol' | 'manual'>('manual');
  const [name, setName] = useState('');
  const [quantity, setQuantity] = useState('');
  const [avgPrice, setAvgPrice] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [date, setDate] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'FUND',
          symbol: null,
          name,
          currency: 'EUR',
          quantity: Number(quantity),
          avgPrice: Number(avgPrice),
          currentValue: currentValue ? Number(currentValue) : null,
          purchaseDate: date ? new Date(date + 'T12:00:00Z').toISOString() : null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo crear el fondo');
        return;
      }
      await onDone(`Fondo "${name}" añadido`);
    } catch {
      toast.error('Error de red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div className="flex gap-1.5">
        <button
          type="button"
          onClick={() => setMode('manual')}
          className={cn('chip !py-1.5', mode === 'manual' && 'chip-active')}
        >
          Fondo tradicional (VL manual)
        </button>
        <button
          type="button"
          onClick={() => setMode('symbol')}
          className={cn('chip !py-1.5', mode === 'symbol' && 'chip-active')}
        >
          Cotizado (con símbolo)
        </button>
      </div>

      {mode === 'symbol' ? (
        <MarketForm defaultType="FUND" onDone={onDone} saving={saving} setSaving={setSaving} />
      ) : (
        <>
          <p className="text-xs text-ink3 leading-relaxed rounded-xl border border-linesoft bg-card2/40 p-3">
            Para fondos no cotizados (tradicionales de gestora), introduce tus
            participaciones y el valor liquidativo. Actualízalo manualmente cuando
            publiques el VL, o cada cierto tiempo.
          </p>
          <div>
            <label className="input-label">Nombre del fondo</label>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ej. Amundi Index MSCI World"
              required
              maxLength={80}
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="input-label">Participaciones</label>
              <input
                className="input tabular"
                type="number"
                step="any"
                min="0"
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="input-label">Precio de compra (€/part.)</label>
              <input
                className="input tabular"
                type="number"
                step="any"
                min="0"
                value={avgPrice}
                onChange={(e) => setAvgPrice(e.target.value)}
                required
              />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="input-label">VL actual (€/part.)</label>
              <input
                className="input tabular"
                type="number"
                step="any"
                min="0"
                value={currentValue}
                onChange={(e) => setCurrentValue(e.target.value)}
                placeholder="Opcional"
              />
            </div>
            <div>
              <label className="input-label">Fecha de compra</label>
              <input
                className="input"
                type="date"
                value={date}
                max={new Date().toISOString().slice(0, 10)}
                onChange={(e) => setDate(e.target.value)}
              />
            </div>
          </div>
          <div className="flex justify-end pt-1">
            <button type="submit" disabled={saving} className="btn btn-primary">
              {saving ? 'Guardando…' : 'Añadir fondo'}
            </button>
          </div>
        </>
      )}
    </form>
  );
}

/* ================= Inmueble ================= */

function RealEstateForm({ onDone, saving, setSaving }: FormProps) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [location, setLocation] = useState('');
  const [avgPrice, setAvgPrice] = useState('');
  const [currentValue, setCurrentValue] = useState('');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'REAL_ESTATE',
          name,
          location: location || null,
          avgPrice: Number(avgPrice),
          currentValue: Number(currentValue || avgPrice),
          purchaseDate: date ? new Date(date + 'T12:00:00Z').toISOString() : null,
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo crear el inmueble');
        return;
      }
      await onDone(`Inmueble "${name}" añadido`);
    } catch {
      toast.error('Error de red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <div>
        <label className="input-label">Nombre</label>
        <input
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Piso en Valencia"
          required
          maxLength={80}
        />
      </div>
      <div>
        <label className="input-label">Ubicación (opcional)</label>
        <input
          className="input"
          value={location}
          onChange={(e) => setLocation(e.target.value)}
          placeholder="Ej. Valencia · Ruzafa"
          maxLength={120}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="input-label">Precio de compra (€)</label>
          <input
            className="input tabular"
            type="number"
            step="any"
            min="0"
            value={avgPrice}
            onChange={(e) => setAvgPrice(e.target.value)}
            required
          />
        </div>
        <div>
          <label className="input-label">Valoración actual (€)</label>
          <input
            className="input tabular"
            type="number"
            step="any"
            min="0"
            value={currentValue}
            onChange={(e) => setCurrentValue(e.target.value)}
            placeholder="Opcional"
          />
        </div>
      </div>
      <div>
        <label className="input-label">Fecha de compra (opcional)</label>
        <input
          className="input"
          type="date"
          value={date}
          max={new Date().toISOString().slice(0, 10)}
          onChange={(e) => setDate(e.target.value)}
        />
      </div>
      <div>
        <label className="input-label">Notas (opcional)</label>
        <input
          className="input"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ej. Alquilado 950 €/mes"
          maxLength={280}
        />
      </div>
      <div className="flex justify-end pt-1">
        <button type="submit" disabled={saving} className="btn btn-primary">
          {saving ? 'Guardando…' : 'Añadir inmueble'}
        </button>
      </div>
    </form>
  );
}

/* ================= Préstamo ================= */

function LoanForm({ onDone, saving, setSaving }: FormProps) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [borrower, setBorrower] = useState('');
  const [avgPrice, setAvgPrice] = useState('');
  const [interestRate, setInterestRate] = useState('');
  const [date, setDate] = useState('');
  const [notes, setNotes] = useState('');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await apiFetch('/api/assets', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'LOAN',
          name,
          borrower,
          avgPrice: Number(avgPrice),
          interestRate: interestRate ? Number(interestRate) : null,
          purchaseDate: date ? new Date(date + 'T12:00:00Z').toISOString() : new Date().toISOString(),
          notes: notes || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        toast.error(data.error ?? 'No se pudo crear el préstamo');
        return;
      }
      await onDone(`Préstamo "${name}" añadido`);
    } catch {
      toast.error('Error de red');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="space-y-4">
      <p className="text-xs text-ink3 leading-relaxed rounded-xl border border-linesoft bg-card2/40 p-3">
        Registra el dinero que has prestado (familiar, entre amigos, P2P). El valor
        crece automáticamente con el interés simple devengado desde la fecha.
      </p>
      <div>
        <label className="input-label">Nombre</label>
        <input
          className="input"
          value={name}
          onChange={(e) => setName(e.target.value)}
          placeholder="Ej. Préstamo familiar (Marta)"
          required
          maxLength={80}
        />
      </div>
      <div className="grid grid-cols-2 gap-4">
        <div>
          <label className="input-label">Prestatario</label>
          <input
            className="input"
            value={borrower}
            onChange={(e) => setBorrower(e.target.value)}
            placeholder="Ej. Marta G."
            required
            maxLength={80}
          />
        </div>
        <div>
          <label className="input-label">Principal (€)</label>
          <input
            className="input tabular"
            type="number"
            step="any"
            min="0"
            value={avgPrice}
            onChange={(e) => setAvgPrice(e.target.value)}
            required
          />
        </div>
      </div>
      <div className="grid grid-cols-2 gap-4">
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
            placeholder="Ej. 3.5"
          />
        </div>
        <div>
          <label className="input-label">Fecha de concesión</label>
          <input
            className="input"
            type="date"
            value={date}
            max={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setDate(e.target.value)}
          />
        </div>
      </div>
      <div>
        <label className="input-label">Notas (opcional)</label>
        <input
          className="input"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Ej. Vence en 2027, amortización mensual"
          maxLength={280}
        />
      </div>
      <div className="flex justify-end pt-1">
        <button type="submit" disabled={saving} className="btn btn-primary">
          {saving ? 'Guardando…' : (
            <>
              <TrendingUp size={15} /> Añadir préstamo
            </>
          )}
        </button>
      </div>
    </form>
  );
}
