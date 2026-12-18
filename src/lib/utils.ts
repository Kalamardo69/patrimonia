export function cn(...classes: Array<string | false | null | undefined>): string {
  return classes.filter(Boolean).join(' ');
}

const eurFmt = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  maximumFractionDigits: 0,
});

const eurFmt2 = new Intl.NumberFormat('es-ES', {
  style: 'currency',
  currency: 'EUR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

export function fmtEur(n: number, decimals = 2): string {
  if (!Number.isFinite(n)) return '—';
  return decimals === 0 ? eurFmt.format(n) : eurFmt2.format(n);
}

export function fmtEurCompact(n: number): string {
  if (!Number.isFinite(n)) return '—';
  const abs = Math.abs(n);
  if (abs >= 1_000_000)
    return `${(n / 1_000_000).toLocaleString('es-ES', { maximumFractionDigits: 2 })} M€`;
  if (abs >= 10_000)
    return `${(n / 1000).toLocaleString('es-ES', { maximumFractionDigits: 1 })} mil €`;
  return fmtEur(n);
}

export function fmtPct(n: number, withSign = true): string {
  if (!Number.isFinite(n)) return '—';
  const s = `${n > 0 && withSign ? '+' : ''}${n.toLocaleString('es-ES', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}%`;
  return s;
}

export function fmtNum(n: number, decimals = 4): string {
  if (!Number.isFinite(n)) return '—';
  return n.toLocaleString('es-ES', {
    minimumFractionDigits: 0,
    maximumFractionDigits: decimals,
  });
}

export function fmtDate(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return d.toLocaleDateString('es-ES', { day: '2-digit', month: 'short', year: 'numeric' });
}

export function fmtDateTime(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return d.toLocaleString('es-ES', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function fmtTime(iso: string | Date): string {
  const d = typeof iso === 'string' ? new Date(iso) : iso;
  return d.toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}
