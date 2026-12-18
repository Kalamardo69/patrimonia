'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import type { AssetDTO, FxRates, Quote } from '@/lib/types';
import { computeTotals, valueAsset, type PortfolioTotals, type ValuedAsset } from '@/lib/valuation';
import { useLivePrices } from '@/hooks/useLivePrices';
import { apiFetch } from '@/lib/client-auth';

interface PortfolioState {
  user: { name: string; email: string };
  assets: ValuedAsset[];
  rawAssets: AssetDTO[];
  totals: PortfolioTotals;
  quotes: Map<string, Quote>;
  fx: FxRates | null;
  connected: boolean;
  anySimulated: boolean;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
}

const DEFAULT_FX: FxRates = { USD: 1.05, GBP: 0.85, CHF: 0.95, updatedAt: 0 };

const PortfolioContext = createContext<PortfolioState | null>(null);

export function usePortfolio(): PortfolioState {
  const ctx = useContext(PortfolioContext);
  if (!ctx) throw new Error('usePortfolio fuera de PortfolioProvider');
  return ctx;
}

export function PortfolioProvider({
  user,
  children,
}: {
  user: { name: string; email: string };
  children: ReactNode;
}) {
  const [rawAssets, setRawAssets] = useState<AssetDTO[]>([]);
  const [serverFx, setServerFx] = useState<FxRates>(DEFAULT_FX);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const live = useLivePrices(true);

  const refresh = useCallback(async () => {
    try {
      const res = await apiFetch('/api/assets', { cache: 'no-store' });
      if (res.status === 401) {
        window.location.href = '/login';
        return;
      }
      if (!res.ok) throw new Error('Error al cargar la cartera');
      const data = await res.json();
      setRawAssets(data.assets);
      setServerFx(data.fx ?? DEFAULT_FX);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Error de red');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const fx = live.fx ?? serverFx;

  // Recalcula toda la valoración con cada tick de precios
  const assets = useMemo(
    () =>
      rawAssets.map((a) =>
        valueAsset(a, live.quotes.get(a.symbol ?? ''), fx),
      ),
    [rawAssets, live.quotes, fx],
  );

  const totals = useMemo(() => computeTotals(assets), [assets]);

  const value = useMemo<PortfolioState>(
    () => ({
      user,
      assets,
      rawAssets,
      totals,
      quotes: live.quotes,
      fx,
      connected: live.connected,
      anySimulated: live.anySimulated,
      loading,
      error,
      refresh,
    }),
    [user, assets, rawAssets, totals, live, fx, loading, error, refresh],
  );

  return (
    <PortfolioContext.Provider value={value}>{children}</PortfolioContext.Provider>
  );
}
