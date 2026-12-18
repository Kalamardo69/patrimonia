// Tipos y constantes compartidas entre servidor y cliente.

export type AssetType =
  | 'CRYPTO'
  | 'STOCK'
  | 'ETF'
  | 'FUND'
  | 'REAL_ESTATE'
  | 'LOAN';

export const ASSET_TYPES: AssetType[] = [
  'CRYPTO',
  'STOCK',
  'ETF',
  'FUND',
  'REAL_ESTATE',
  'LOAN',
];

export const ASSET_TYPE_LABELS: Record<AssetType, string> = {
  CRYPTO: 'Criptomonedas',
  STOCK: 'Acciones',
  ETF: 'ETFs',
  FUND: 'Fondos',
  REAL_ESTATE: 'Inmuebles',
  LOAN: 'Préstamos',
};

export const ASSET_TYPE_SHORT: Record<AssetType, string> = {
  CRYPTO: 'Cripto',
  STOCK: 'Acciones',
  ETF: 'ETF',
  FUND: 'Fondo',
  REAL_ESTATE: 'Inmueble',
  LOAN: 'Préstamo',
};

export const ASSET_TYPE_COLORS: Record<AssetType, string> = {
  CRYPTO: '#F59E0B',
  STOCK: '#3B82F6',
  ETF: '#8B5CF6',
  FUND: '#06B6D4',
  REAL_ESTATE: '#10B981',
  LOAN: '#EC4899',
};

// Clases con precio de mercado vía símbolo (Yahoo Finance)
export const MARKET_TYPES: AssetType[] = ['CRYPTO', 'STOCK', 'ETF', 'FUND'];

export function isAssetType(v: string): v is AssetType {
  return (ASSET_TYPES as string[]).includes(v);
}

// Cotización en vivo enviada por SSE
export interface Quote {
  symbol: string;
  price: number; // precio en divisa nativa
  currency: string;
  priceEur: number; // precio convertido a EUR
  changePercent: number; // % vs cierre anterior
  source: 'yahoo' | 'simulado';
  updatedAt: number;
}

export interface FxRates {
  USD: number; // 1 EUR = X USD
  GBP: number;
  CHF: number;
  updatedAt: number;
}

export interface TickPayload {
  quotes: Quote[];
  fx: FxRates;
  serverTime: number;
}

// Activo tal y como lo ve el cliente
export interface AssetDTO {
  id: string;
  type: AssetType;
  symbol: string | null;
  name: string;
  currency: string;
  quantity: number;
  avgPrice: number;
  currentValue: number | null;
  interestRate: number | null;
  borrower: string | null;
  location: string | null;
  purchaseDate: string | null;
  notes: string | null;
  createdAt: string;
}

export interface TransactionDTO {
  id: string;
  type: string;
  assetType: string | null;
  assetName: string | null;
  quantity: number | null;
  price: number | null;
  amount: number | null;
  note: string | null;
  createdAt: string;
}

export interface PerformancePoint {
  date: string; // ISO
  value: number; // EUR
}
