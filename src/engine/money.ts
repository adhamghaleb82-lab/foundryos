import type { CurrencyId, UnitSystem } from './types';

export interface CurrencySpec {
  id: CurrencyId;
  label: string;
  /** Units of this currency per US dollar. Fixed in-game rates, not live ones. */
  rate: number;
  locale: string;
}

export const CURRENCIES: Record<CurrencyId, CurrencySpec> = {
  USD: { id: 'USD', label: 'US dollar', rate: 1, locale: 'en-US' },
  EUR: { id: 'EUR', label: 'Euro', rate: 0.9, locale: 'en-IE' },
  GBP: { id: 'GBP', label: 'Pound sterling', rate: 0.78, locale: 'en-GB' },
  EGP: { id: 'EGP', label: 'Egyptian pound', rate: 48, locale: 'en-EG' },
};

const cache = new Map<string, Intl.NumberFormat>();
const formatter = (id: CurrencyId, options: Intl.NumberFormatOptions, key: string): Intl.NumberFormat => {
  const cacheKey = `${id}:${key}`;
  let f = cache.get(cacheKey);
  if (!f) {
    f = new Intl.NumberFormat(CURRENCIES[id].locale, { style: 'currency', currency: id, ...options });
    cache.set(cacheKey, f);
  }
  return f;
};

/** Whole amounts, e.g. "$1,249". Small values keep cents. */
export const formatMoney = (usd: number, currency: CurrencyId): string => {
  const value = usd * CURRENCIES[currency].rate;
  const cents = Math.abs(value) < 20 && Math.abs(value % 1) > 0.004;
  return formatter(currency, { minimumFractionDigits: cents ? 2 : 0, maximumFractionDigits: cents ? 2 : 0 }, cents ? 'cents' : 'whole').format(value);
};

/** Tight form for the status bar and chart labels, e.g. "$74.2K". */
export const formatMoneyCompact = (usd: number, currency: CurrencyId): string => {
  const value = usd * CURRENCIES[currency].rate;
  if (Math.abs(value) < 10_000) return formatMoney(usd, currency);
  return formatter(currency, { notation: 'compact', maximumFractionDigits: 1 }, 'compact').format(value);
};

/** Price-tag form. Letter codes such as "EGP" are dropped because the status bar already names the currency. */
export const formatMoneyTag = (usd: number, currency: CurrencyId): string => formatMoneyCompact(usd, currency).replace(/^[A-Z]{3}\s*/, '');

export const toDisplay = (usd: number, currency: CurrencyId): number => Math.round(usd * CURRENCIES[currency].rate);
export const fromDisplay = (value: number, currency: CurrencyId): number => value / CURRENCIES[currency].rate;

export const formatTemp = (celsius: number, units: UnitSystem): string =>
  units === 'metric' ? `${Math.round(celsius)} °C` : `${Math.round(celsius * 1.8 + 32)} °F`;

export const formatWeight = (grams: number, units: UnitSystem): string => {
  if (units === 'metric') return grams >= 1000 ? `${(grams / 1000).toFixed(2)} kg` : `${Math.round(grams)} g`;
  const oz = grams / 28.3495;
  return oz >= 16 ? `${(oz / 16).toFixed(2)} lb` : `${oz.toFixed(1)} oz`;
};

export const formatWatts = (watts: number): string => {
  if (watts > 0 && watts < 1) return `${Math.round(watts * 1000)} mW`;
  return `${watts < 10 ? Math.round(watts * 10) / 10 : Math.round(watts)} W`;
};

export const formatPercent = (share: number, digits = 0): string => `${(share * 100).toFixed(digits)}%`;

export const formatClock = (minute: number): string => {
  const h = Math.floor(minute / 60) % 24;
  const m = Math.floor(minute % 60);
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};
