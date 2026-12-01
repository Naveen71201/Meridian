import type { CurrencyCode, TimeRange } from '../types/crypto';

export const CURRENCY_META: Record<CurrencyCode, { symbol: string; name: string }> = {
  USD: { symbol: '$', name: 'US Dollar' },
  EUR: { symbol: '€', name: 'Euro' },
  GBP: { symbol: '£', name: 'British Pound' },
  INR: { symbol: '₹', name: 'Indian Rupee' },
  JPY: { symbol: '¥', name: 'Japanese Yen' },
  AUD: { symbol: 'A$', name: 'Australian Dollar' },
  CAD: { symbol: 'C$', name: 'Canadian Dollar' },
  SGD: { symbol: 'S$', name: 'Singapore Dollar' },
};

export function formatMoney(
  usdValue: number,
  currency: CurrencyCode = 'USD',
  fxRate = 1,
  compact = false,
): string {
  if (!Number.isFinite(usdValue)) return `${CURRENCY_META[currency].symbol}0.00`;
  const converted = usdValue * fxRate;
  const sym = CURRENCY_META[currency].symbol;

  if (compact) {
    const abs = Math.abs(converted);
    const sign = converted < 0 ? '-' : '';
    if (abs >= 1e12) return `${sign}${sym}${(abs / 1e12).toFixed(2)}T`;
    if (abs >= 1e9) return `${sign}${sym}${(abs / 1e9).toFixed(2)}B`;
    if (abs >= 1e6) return `${sign}${sym}${(abs / 1e6).toFixed(2)}M`;
    if (abs >= 1e3) return `${sign}${sym}${(abs / 1e3).toFixed(1)}K`;
  }

  const decimals = currency === 'JPY' ? 0 : 2;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(Math.abs(converted));
  const sign = converted < 0 ? '-' : '';
  return `${sign}${sym}${formatted}`;
}

export function formatUsd(value: number, compact = false): string {
  return formatMoney(value, 'USD', 1, compact);
}

export function formatSignedMoney(
  usdValue: number,
  currency: CurrencyCode = 'USD',
  fxRate = 1,
): string {
  if (!Number.isFinite(usdValue)) return `${CURRENCY_META[currency].symbol}0.00`;
  const sign = usdValue > 0 ? '+' : usdValue < 0 ? '-' : '';
  return `${sign}${formatMoney(Math.abs(usdValue), currency, fxRate, false)}`;
}

export function formatSignedUsd(value: number): string {
  return formatSignedMoney(value, 'USD', 1);
}

export function formatCryptoPrice(
  usdPrice: number,
  currency: CurrencyCode = 'USD',
  fxRate = 1,
): string {
  if (!Number.isFinite(usdPrice)) return `${CURRENCY_META[currency].symbol}0.00`;
  const converted = usdPrice * fxRate;
  const sym = CURRENCY_META[currency].symbol;
  const decimals = currency === 'JPY' ? (converted >= 100 ? 0 : 2) : converted >= 5 ? 2 : 4;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(converted);
  return `${sym}${formatted}`;
}

export function formatQuantity(qty: number, symbol?: string): string {
  if (!Number.isFinite(qty)) return symbol ? `0 ${symbol}` : '0';
  const abs = Math.abs(qty);
  const maxFrac = abs >= 100 ? 2 : abs >= 1 ? 4 : 6;
  const formatted = new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxFrac,
  }).format(qty);
  return symbol ? `${formatted} ${symbol}` : formatted;
}

export function formatPct(pct: number): string {
  if (!Number.isFinite(pct)) return '0.00%';
  const sign = pct > 0 ? '+' : '';
  return `${sign}${pct.toFixed(2)}%`;
}

export function formatChartTimestamp(ts: number, range: TimeRange): string {
  const d = new Date(ts);
  if (range === '1H' || range === '24H') {
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  }
  if (range === '7D' || range === '1M') {
    return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  }
  return d.toLocaleDateString('en-US', { month: 'short', year: '2-digit' });
}

export function formatFullDateTime(ts: number): string {
  return new Date(ts).toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}
