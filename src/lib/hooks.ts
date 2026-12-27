import { useEffect, useState } from 'react';
import { formatMoney, formatMoneyCompact } from '../engine/money';
import type { CurrencyId, ThemePref } from '../engine/types';
import { useGame } from '../store/gameStore';

export interface Money {
  currency: CurrencyId;
  format: (usd: number) => string;
  compact: (usd: number) => string;
}

export const useMoney = (): Money => {
  const currency = useGame((s) => s.settings.currency);
  return {
    currency,
    format: (usd) => formatMoney(usd, currency),
    compact: (usd) => formatMoneyCompact(usd, currency),
  };
};

export const useMediaQuery = (query: string): boolean => {
  const [matches, setMatches] = useState(() => window.matchMedia(query).matches);
  useEffect(() => {
    const media = window.matchMedia(query);
    const update = (): void => setMatches(media.matches);
    update();
    media.addEventListener('change', update);
    return () => media.removeEventListener('change', update);
  }, [query]);
  return matches;
};

/** Desktop gets the navigation rail and multi-column workspaces. */
export const useIsDesktop = (): boolean => useMediaQuery('(min-width: 1024px)');

/** Room for full amounts in the status bar. */
export const useIsWide = (): boolean => useMediaQuery('(min-width: 1280px)');

/** Apply the chosen theme and follow the system when asked to. */
export const useTheme = (preference: ThemePref): void => {
  const systemDark = useMediaQuery('(prefers-color-scheme: dark)');
  useEffect(() => {
    const dark = preference === 'dark' || (preference === 'system' && systemDark);
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
  }, [preference, systemDark]);
};
