import type { AssetDTO, AssetType, FxRates, Quote } from './types';

// Nota: avgPrice y currentValue se guardan siempre en EUR.
// La conversión de divisas solo se aplica al precio de mercado en vivo.

export interface ValuedAsset extends AssetDTO {
  priceEur: number | null; // precio de mercado por unidad (EUR)
  quoteSource: 'yahoo' | 'simulado' | null;
  valueEur: number; // valor actual
  costEur: number; // coste de adquisición
  plEur: number; // ganancia/pérdida absoluta
  plPercent: number; // ganancia/pérdida %
  dayChangeEur: number | null; // cambio del día
  pendingPrice: boolean; // aún sin primera cotización
}

export interface PortfolioTotals {
  totalValueEur: number;
  totalCostEur: number;
  totalPlEur: number;
  totalPlPercent: number;
  dayChangeEur: number;
  byType: Array<{
    type: AssetType;
    valueEur: number;
    share: number; // 0-1
    plEur: number;
  }>;
}

export function valueAsset(
  asset: AssetDTO,
  quote: Quote | undefined,
  fx: FxRates,
): ValuedAsset {
  // Coste de adquisición: avgPrice y currentValue se almacenan siempre en EUR
  // (lo que el usuario invirtió), por coherencia entre clases de activos.

  // Activo con precio de mercado
  if (asset.symbol && quote) {
    const priceEur = quote.priceEur;
    const valueEur = asset.quantity * priceEur;
    const costEur = asset.quantity * asset.avgPrice;
    const plEur = valueEur - costEur;
    const prevCloseEur = priceEur / (1 + quote.changePercent / 100);
    return {
      ...asset,
      priceEur,
      quoteSource: quote.source,
      valueEur,
      costEur,
      plEur,
      plPercent: costEur > 0 ? (plEur / costEur) * 100 : 0,
      dayChangeEur: asset.quantity * (priceEur - prevCloseEur),
      pendingPrice: false,
    };
  }

  // Fondo con valor liquidativo manual (sin símbolo)
  if (asset.type === 'FUND') {
    const nav = asset.currentValue ?? asset.avgPrice;
    const valueEur = asset.quantity * nav;
    const costEur = asset.quantity * asset.avgPrice;
    const plEur = valueEur - costEur;
    return {
      ...asset,
      priceEur: nav,
      quoteSource: null,
      valueEur,
      costEur,
      plEur,
      plPercent: costEur > 0 ? (plEur / costEur) * 100 : 0,
      dayChangeEur: null,
      pendingPrice: false,
    };
  }

  // Inmueble: valoración manual (o precio de compra)
  if (asset.type === 'REAL_ESTATE') {
    const valueEur = asset.currentValue ?? asset.avgPrice;
    const costEur = asset.avgPrice;
    const plEur = valueEur - costEur;
    return {
      ...asset,
      priceEur: valueEur,
      quoteSource: null,
      valueEur,
      costEur,
      plEur,
      plPercent: costEur > 0 ? (plEur / costEur) * 100 : 0,
      dayChangeEur: null,
      pendingPrice: false,
    };
  }

  // Préstamo: principal + interés simple devengado
  if (asset.type === 'LOAN') {
    const principal = asset.avgPrice;
    const rate = asset.interestRate ?? 0;
    const years = asset.purchaseDate
      ? (Date.now() - new Date(asset.purchaseDate).getTime()) / (365.25 * 24 * 3600 * 1000)
      : 0;
    const accrued = principal * (1 + (rate / 100) * Math.max(0, years));
    const valueEur = asset.currentValue ?? accrued;
    const costEur = principal;
    const plEur = valueEur - costEur;
    return {
      ...asset,
      priceEur: valueEur,
      quoteSource: null,
      valueEur,
      costEur,
      plEur,
      plPercent: costEur > 0 ? (plEur / costEur) * 100 : 0,
      dayChangeEur: null,
      pendingPrice: false,
    };
  }

  // Mercado sin cotización todavía (pendiente del primer tick)
  const costEur = asset.quantity * asset.avgPrice;
  return {
    ...asset,
    priceEur: null,
    quoteSource: null,
    valueEur: costEur,
    costEur,
    plEur: 0,
    plPercent: 0,
    dayChangeEur: null,
    pendingPrice: Boolean(asset.symbol),
  };
}

export function computeTotals(assets: ValuedAsset[]): PortfolioTotals {
  const totalValueEur = assets.reduce((s, a) => s + a.valueEur, 0);
  const totalCostEur = assets.reduce((s, a) => s + a.costEur, 0);
  const totalPlEur = totalValueEur - totalCostEur;
  const dayChangeEur = assets.reduce((s, a) => s + (a.dayChangeEur ?? 0), 0);

  const map = new Map<AssetType, { valueEur: number; plEur: number }>();
  for (const a of assets) {
    const entry = map.get(a.type) ?? { valueEur: 0, plEur: 0 };
    entry.valueEur += a.valueEur;
    entry.plEur += a.plEur;
    map.set(a.type, entry);
  }
  const byType = [...map.entries()]
    .map(([type, v]) => ({
      type,
      valueEur: v.valueEur,
      plEur: v.plEur,
      share: totalValueEur > 0 ? v.valueEur / totalValueEur : 0,
    }))
    .sort((a, b) => b.valueEur - a.valueEur);

  return {
    totalValueEur,
    totalCostEur,
    totalPlEur,
    totalPlPercent: totalCostEur > 0 ? (totalPlEur / totalCostEur) * 100 : 0,
    dayChangeEur,
    byType,
  };
}
