import 'server-only';
import { EventEmitter } from 'events';
import type { FxRates, Quote, TickPayload } from './types';
import { db } from './db';

/**
 * Motor de precios en tiempo real, multi-fuente con failover:
 *
 *  1. Yahoo Finance (cripto, acciones, ETFs, fondos cotizados)
 *     - rotación query2 ↔ query1, cabeceras de navegador completas
 *  2. Binance (respaldo cripto: pares *EUR con precio y variación 24 h)
 *  3. Frankfurter/ECB (divisas: 1 llamada para USD, GBP, CHF)
 *  4. Simulación (paseo aleatorio suave) si todo falla, marcada como
 *     "simulado" para total transparencia.
 *
 * Emite "tick" con todas las cotizaciones para los clientes SSE.
 */

const POLL_MS = 25_000;
const FETCH_TIMEOUT = 8_000;
const HOST_BLOCK_MS = 90_000;

const BROWSER_HEADERS: Record<string, string> = {
  'User-Agent':
    'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  Accept: 'application/json, text/plain, */*',
  'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
  Referer: 'https://finance.yahoo.com/',
};

interface HistoryPoint {
  date: string; // ISO
  close: number; // divisa nativa
}

interface HistoryCacheEntry {
  points: HistoryPoint[];
  currency: string;
  fetchedAt: number;
}

class PriceEngine extends EventEmitter {
  quotes = new Map<string, Quote>();
  fx: FxRates = { USD: 1.07, GBP: 0.84, CHF: 0.93, updatedAt: 0 };
  lastTickAt = 0;
  private timer: ReturnType<typeof setInterval> | null = null;
  private polling = false;
  private wakeTimer: ReturnType<typeof setTimeout> | null = null;
  private historyCache = new Map<string, HistoryCacheEntry>();
  private readonly HISTORY_TTL = 30 * 60 * 1000;
  private goodHost: 'query1' | 'query2' = 'query2';
  private hostBlockedUntil: Record<string, number> = {};

  constructor() {
    super();
    this.setMaxListeners(100);
  }

  start(): void {
    if (this.timer) return;
    this.timer = setInterval(() => {
      void this.poll();
    }, POLL_MS);
    void this.poll();
  }

  /** Fuerza un ciclo pronto (p. ej. tras añadir un activo nuevo). */
  wake(): void {
    if (this.wakeTimer) return;
    this.wakeTimer = setTimeout(() => {
      this.wakeTimer = null;
      void this.poll();
    }, 1_200);
  }

  private async symbolsFromDb(): Promise<string[]> {
    const rows = await db.asset.findMany({
      where: { symbol: { not: null } },
      select: { symbol: true },
      distinct: ['symbol'],
    });
    return rows.map((r) => r.symbol!).filter(Boolean);
  }

  snapshot(): TickPayload {
    return {
      quotes: [...this.quotes.values()],
      fx: this.fx,
      serverTime: Date.now(),
    };
  }

  async poll(): Promise<void> {
    if (this.polling) return;
    this.polling = true;
    try {
      const symbols = await this.symbolsFromDb().catch(() => [] as string[]);
      await this.refreshFx().catch(() => {});
      for (const symbol of symbols) {
        await this.updateQuote(symbol);
        // pequeño respiro entre peticiones para no saturar las fuentes
        await sleep(150);
      }
      this.lastTickAt = Date.now();
      this.emit('tick', this.snapshot());
    } finally {
      this.polling = false;
    }
  }

  /** Cotización en vivo con failover multi-fuente. */
  async updateQuote(symbol: string): Promise<Quote | null> {
    // 1) Yahoo Finance
    const y = await this.yahooChart(symbol, '1d', '1d')
      .then((meta) => (meta ? this.quoteFromYahoo(symbol, meta) : null))
      .catch(() => null);
    if (y) {
      this.quotes.set(symbol, y);
      return y;
    }

    // 2) Binance (solo cripto con par *EUR)
    const b = await this.binanceQuote(symbol).catch(() => null);
    if (b) {
      const quote: Quote = {
        symbol,
        price: b.price,
        currency: 'EUR',
        priceEur: b.price,
        changePercent: b.changePercent,
        source: 'yahoo', // precio real de mercado (Binance), se muestra como "en vivo"
        updatedAt: Date.now(),
      };
      this.quotes.set(symbol, quote);
      return quote;
    }

    // 3) Degradación: paseo aleatorio sobre el último precio conocido
    this.degrade(symbol);
    return this.quotes.get(symbol) ?? null;
  }

  // ---------------- Yahoo Finance ----------------

  private async yahooChart(
    symbol: string,
    interval: string,
    range: string,
  ): Promise<{
    price: number;
    prevClose: number;
    currency: string;
    timestamps?: number[];
    closes?: number[];
  } | null> {
    const path = `/v8/finance/chart/${encodeURIComponent(
      symbol,
    )}?interval=${interval}&range=${range}`;
    const hosts: Array<'query1' | 'query2'> =
      this.goodHost === 'query1' ? ['query1', 'query2'] : ['query2', 'query1'];
    for (const host of hosts) {
      if ((this.hostBlockedUntil[host] ?? 0) > Date.now()) continue;
      try {
        const res = await fetch(`https://${host}.finance.yahoo.com${path}`, {
          headers: BROWSER_HEADERS,
          signal: AbortSignal.timeout(FETCH_TIMEOUT),
          cache: 'no-store',
        });
        if (res.status === 429 || res.status === 999) {
          this.hostBlockedUntil[host] = Date.now() + HOST_BLOCK_MS;
          continue;
        }
        if (!res.ok) continue;
        const json = (await res.json()) as any;
        const result = json?.chart?.result?.[0];
        if (!result?.meta) continue;
        const meta = result.meta;
        this.goodHost = host;
        return {
          price: meta.regularMarketPrice ?? meta.previousClose,
          prevClose: meta.chartPreviousClose ?? meta.previousClose ?? meta.regularMarketPrice,
          currency: meta.currency ?? 'EUR',
          timestamps: result.timestamp,
          closes: result?.indicators?.quote?.[0]?.close,
        };
      } catch {
        continue;
      }
    }
    return null;
  }

  private quoteFromYahoo(
    symbol: string,
    meta: { price: number; prevClose: number; currency: string },
  ): Quote | null {
    if (!meta.price || meta.price <= 0) return null;
    return {
      symbol,
      price: meta.price,
      currency: meta.currency,
      priceEur: this.toEur(meta.price, meta.currency),
      changePercent: ((meta.price - meta.prevClose) / meta.prevClose) * 100,
      source: 'yahoo',
      updatedAt: Date.now(),
    };
  }

  // ---------------- Binance (cripto) ----------------

  private async binanceQuote(
    symbol: string,
  ): Promise<{ price: number; changePercent: number } | null> {
    const pair = this.binancePair(symbol);
    if (!pair) return null;
    const res = await fetch(
      `https://api.binance.com/api/v3/ticker/24hr?symbol=${pair}`,
      { signal: AbortSignal.timeout(FETCH_TIMEOUT), cache: 'no-store' },
    );
    if (!res.ok) return null;
    const j = (await res.json()) as { lastPrice?: string; priceChangePercent?: string };
    const price = Number(j.lastPrice);
    if (!price || price <= 0) return null;
    return { price, changePercent: Number(j.priceChangePercent) || 0 };
  }

  private binancePair(symbol: string): string | null {
    if (!symbol.endsWith('-EUR')) return null;
    return `${symbol.slice(0, -4)}EUR`;
  }

  // ---------------- Divisas ----------------

  private async refreshFx(): Promise<void> {
    // Frankfurter (BCE): 1 llamada para las tres divisas
    try {
      const res = await fetch(
        'https://api.frankfurter.dev/v1/latest?base=EUR&symbols=USD,GBP,CHF',
        { signal: AbortSignal.timeout(FETCH_TIMEOUT), cache: 'no-store' },
      );
      if (res.ok) {
        const j = (await res.json()) as { rates?: Record<string, number> };
        const r = j.rates;
        if (r?.USD && r?.GBP && r?.CHF) {
          this.fx = { USD: r.USD, GBP: r.GBP, CHF: r.CHF, updatedAt: Date.now() };
          return;
        }
      }
    } catch {
      // continúa con Yahoo
    }
    // Respaldo: Yahoo
    for (const [ccy, sym] of [
      ['USD', 'EURUSD=X'],
      ['GBP', 'EURGBP=X'],
      ['CHF', 'EURCHF=X'],
    ] as const) {
      const meta = await this.yahooChart(sym, '1d', '1d').catch(() => null);
      if (meta?.price && meta.price > 0) {
        this.fx[ccy] = meta.price;
        this.fx.updatedAt = Date.now();
      }
    }
  }

  private toEur(price: number, currency: string): number {
    switch (currency) {
      case 'EUR':
        return price;
      case 'USD':
        return this.fx.USD ? price / this.fx.USD : price;
      case 'GBP':
        return this.fx.GBP ? price / this.fx.GBP : price;
      case 'CHF':
        return this.fx.CHF ? price / this.fx.CHF : price;
      default:
        return price;
    }
  }

  /** Degradación elegante: paseo aleatorio suave si no hay datos. */
  private degrade(symbol: string): void {
    const last = this.quotes.get(symbol);
    if (!last) return; // nunca hubo datos: el cliente mostrará "sin datos"
    const drift = (Math.random() - 0.5) * 0.003; // ±0.15%
    const price = last.price * (1 + drift);
    this.quotes.set(symbol, {
      ...last,
      price,
      priceEur: this.toEur(price, last.currency),
      changePercent: last.changePercent + drift * 100,
      source: 'simulado',
      updatedAt: Date.now(),
    });
  }

  /** Histórico de cierres para el gráfico de rendimiento.
   *  `interval` permite granularidad intradía (5m, 30m…) para rangos
   *  cortos como "Hoy" o "1 semana". */
  async getHistory(symbol: string, range: string, interval = '1d'): Promise<HistoryCacheEntry> {
    const key = `${symbol}:${range}:${interval}`;
    const cached = this.historyCache.get(key);
    if (cached && Date.now() - cached.fetchedAt < this.HISTORY_TTL) {
      return cached;
    }

    // 1) Yahoo
    const y = await this.yahooChart(symbol, interval, range).catch(() => null);
    if (y?.timestamps && y?.closes) {
      const points: HistoryPoint[] = [];
      for (let i = 0; i < y.timestamps.length; i++) {
        const c = y.closes[i];
        if (c != null && c > 0) {
          points.push({ date: new Date(y.timestamps[i] * 1000).toISOString(), close: c });
        }
      }
      if (points.length > 0) {
        const entry: HistoryCacheEntry = {
          points,
          currency: y.currency,
          fetchedAt: Date.now(),
        };
        this.historyCache.set(key, entry);
        return entry;
      }
    }

    // 2) Binance klines (cripto *EUR)
    const pair = this.binancePair(symbol);
    if (pair) {
      const biInterval = BINANCE_INTERVAL[interval] ?? '1d';
      const limit =
        interval === '5m'
          ? 300 // 300 × 5m ≈ 25 h (para "Hoy")
          : interval === '30m'
            ? 250 // 250 × 30m ≈ 5 días (para "1 semana")
            : Math.min(1000, RANGE_TO_DAYS[range] ?? 365);
      const res = await fetch(
        `https://api.binance.com/api/v3/klines?symbol=${pair}&interval=${biInterval}&limit=${limit}`,
        { signal: AbortSignal.timeout(FETCH_TIMEOUT), cache: 'no-store' },
      );
      if (res.ok) {
        const rows = (await res.json()) as unknown[][];
        const points: HistoryPoint[] = rows
          .filter((r) => Number(r[4]) > 0)
          .map((r) => ({
            date: new Date(Number(r[0])).toISOString(),
            close: Number(r[4]),
          }));
        if (points.length > 0) {
          const entry: HistoryCacheEntry = {
            points,
            currency: 'EUR',
            fetchedAt: Date.now(),
          };
          this.historyCache.set(key, entry);
          return entry;
        }
      }
    }

    throw new Error('sin histórico disponible');
  }

  /** Buscador de símbolos (Yahoo). */
  async searchSymbols(q: string): Promise<
    Array<{ symbol: string; name: string; exchange: string; quoteType: string }>
  > {
    const hosts: Array<'query1' | 'query2'> =
      this.goodHost === 'query1' ? ['query1', 'query2'] : ['query2', 'query1'];
    for (const host of hosts) {
      if ((this.hostBlockedUntil[host] ?? 0) > Date.now()) continue;
      try {
        const res = await fetch(
          `https://${host}.finance.yahoo.com/v1/finance/search?q=${encodeURIComponent(
            q,
          )}&quotesCount=10&newsCount=0`,
          { headers: BROWSER_HEADERS, signal: AbortSignal.timeout(FETCH_TIMEOUT), cache: 'no-store' },
        );
        if (res.status === 429) {
          this.hostBlockedUntil[host] = Date.now() + HOST_BLOCK_MS;
          continue;
        }
        if (!res.ok) continue;
        const json = (await res.json()) as {
          quotes?: Array<{
            symbol: string;
            shortname?: string;
            longname?: string;
            exchDisp?: string;
            quoteType: string;
            isYahooFinance?: boolean;
          }>;
        };
        this.goodHost = host;
        return (json.quotes ?? [])
          .filter((it) => it.isYahooFinance !== false)
          .map((it) => ({
            symbol: it.symbol,
            name: it.longname ?? it.shortname ?? it.symbol,
            exchange: it.exchDisp ?? '',
            quoteType: it.quoteType,
          }));
      } catch {
        continue;
      }
    }
    return [];
  }
}

const RANGE_TO_DAYS: Record<string, number> = {
  '1d': 1,
  '5d': 5,
  '1mo': 30,
  '6mo': 183,
  '1y': 365,
  '3y': 1096,
  '5y': 1826,
  max: 1000,
};

/** Intervalo de Yahoo → intervalo equivalente en Binance. */
const BINANCE_INTERVAL: Record<string, string> = {
  '5m': '5m',
  '30m': '30m',
  '1h': '1h',
  '1d': '1d',
  '1wk': '1w',
};

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

// Singleton que sobrevive a HMR
const globalForEngine = globalThis as unknown as { __priceEngine?: PriceEngine };

export function getEngine(): PriceEngine {
  if (!globalForEngine.__priceEngine) {
    globalForEngine.__priceEngine = new PriceEngine();
  }
  return globalForEngine.__priceEngine;
}
