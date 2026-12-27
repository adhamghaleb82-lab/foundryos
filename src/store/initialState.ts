import { emptyShopFixtures, makeEmptyBuild } from '../engine/starter';
import type { CurrencyId, GameState, Portfolio, Settings } from '../engine/types';

export const SCHEMA_VERSION = 3;
export const OPENING_MINUTE = 9 * 60;
export const CLOSING_MINUTE = 21 * 60;

export const defaultSettings = (): Settings => ({ theme: 'system', currency: 'USD', units: 'metric' });

export const firstPortfolio = (): Portfolio => ({
  id: 'pf_core',
  name: 'Everyday Core',
  tagline: 'Dependable devices for most people',
  archived: false,
  featured: true,
  createdDay: 1,
});

export const createInitialState = (settings: Settings = defaultSettings()): GameState => ({
  schemaVersion: SCHEMA_VERSION,
  companyName: '',
  founded: false,
  cash: 75_000,
  reputation: 30,
  level: 1,
  lifetimeRevenue: 0,
  loanBalance: 0,
  clock: { day: 1, minute: OPENING_MINUTE },
  speed: 1,
  nextId: 1,
  parts: [],
  systems: [],
  devices: [],
  portfolios: [firstPortfolio()],
  activePortfolioId: 'pf_core',
  fixtures: emptyShopFixtures(),
  room: { tier: 1, floor: 'oak', wall: 'chalk' },
  reviews: [],
  ledger: [],
  history: [],
  pendingReturns: [],
  today: { revenue: 0, spending: 0, units: 0, visitors: 0 },
  bench: { build: makeEmptyBuild('phone', 'pf_core'), editingId: null },
  settings,
});

export const withCurrency = (settings: Settings, currency: CurrencyId): Settings => ({ ...settings, currency });
