import { statsForBuild } from './devices';
import { clamp, sum } from './math';
import { calculateStoreAppeal } from './storefront';
import type { Device, GameState, Portfolio, Review } from './types';

export interface LevelSpec {
  level: number;
  title: string;
  /** Lifetime revenue needed, USD. */
  revenue: number;
  reputation: number;
  unlocks: string[];
}

export const LEVELS: LevelSpec[] = [
  { level: 1, title: 'Garage', revenue: 0, reputation: 0, unlocks: ['Budget and Midrange parts', 'All five device classes', 'Corner shop'] },
  { level: 2, title: 'Workshop', revenue: 20_000, reputation: 0, unlocks: ['Flagship parts', '3 nm silicon and titanium', 'Deep R&D budget', 'High street store', 'Neon logo'] },
  { level: 3, title: 'Studio', revenue: 75_000, reputation: 45, unlocks: ['Chiplets, micro-LED and periscope cameras', 'Batches of 100'] },
  { level: 4, title: 'Factory', revenue: 220_000, reputation: 52, unlocks: ['Pro parts', 'Flagship store'] },
  { level: 5, title: 'Foundry', revenue: 600_000, reputation: 60, unlocks: ['Batches of 250', 'Top target specs'] },
  { level: 6, title: 'Icon', revenue: 1_500_000, reputation: 70, unlocks: ['Bragging rights'] },
];

export const levelSpec = (level: number): LevelSpec =>
  LEVELS.find((l) => l.level === level) ?? (LEVELS[0] as LevelSpec);

/** Levels are never lost, so this returns the higher of current and earned. */
export const calculateLevel = (state: Pick<GameState, 'level' | 'lifetimeRevenue' | 'reputation'>): number => {
  let level = state.level;
  for (const next of LEVELS) {
    if (next.level === level + 1 && state.lifetimeRevenue >= next.revenue && state.reputation >= next.reputation) level = next.level;
  }
  return level;
};

export interface LevelProgress {
  next: LevelSpec | null;
  /** 0-1. */
  share: number;
  missing: 'revenue' | 'reputation' | null;
}

export const levelProgress = (state: Pick<GameState, 'level' | 'lifetimeRevenue' | 'reputation'>): LevelProgress => {
  const next = LEVELS.find((l) => l.level === state.level + 1) ?? null;
  if (!next) return { next: null, share: 1, missing: null };
  const start = levelSpec(state.level).revenue;
  const share = clamp((state.lifetimeRevenue - start) / (next.revenue - start), 0, 1);
  return { next, share, missing: share < 1 ? 'revenue' : state.reputation < next.reputation ? 'reputation' : null };
};

export interface Batch {
  quantity: number;
  discount: number;
  minLevel: number;
}

export const BATCHES: Batch[] = [
  { quantity: 1, discount: 0, minLevel: 1 },
  { quantity: 5, discount: 0.02, minLevel: 1 },
  { quantity: 10, discount: 0.05, minLevel: 1 },
  { quantity: 25, discount: 0.09, minLevel: 1 },
  { quantity: 50, discount: 0.13, minLevel: 2 },
  { quantity: 100, discount: 0.17, minLevel: 3 },
  { quantity: 250, discount: 0.21, minLevel: 5 },
];

/** Discount for any quantity, using the largest batch size reached. */
export const batchDiscount = (quantity: number): number =>
  BATCHES.filter((b) => b.quantity <= quantity).reduce((best, b) => Math.max(best, b.discount), 0);

export const batchCost = (unitCost: number, quantity: number): number =>
  Math.round(unitCost * quantity * (1 - batchDiscount(quantity)) * 100) / 100;

export const LOAN_AMOUNT = 20_000;
export const LOAN_REPAYMENT = 1_200;
export const LOAN_TOTAL = 23_000;
export const LOAN_CASH_CEILING = 6_000;
/** Share of unit cost recovered when leftover stock is cleared. */
export const SALVAGE_RATE = 0.45;
export const RENAME_LIMIT = 28;

export interface Burn {
  rent: number;
  upkeep: number;
  loan: number;
  daily: number;
  monthly: number;
}

export const calculateBurn = (state: GameState): Burn => {
  const appeal = calculateStoreAppeal(state);
  const loan = Math.min(state.loanBalance, LOAN_REPAYMENT);
  const daily = appeal.rentPerDay + appeal.upkeepPerDay + loan;
  return { rent: appeal.rentPerDay, upkeep: appeal.upkeepPerDay, loan, daily, monthly: daily * 30 };
};

/** Stock valued at what it cost to build. */
export const inventoryValue = (state: Pick<GameState, 'devices' | 'parts' | 'systems'>): number =>
  sum(state.devices.filter((d) => d.stock > 0).map((d) => d.stock * statsForBuild(d, state).unitCost));

export interface PortfolioSummary {
  portfolio: Portfolio;
  drafts: number;
  active: number;
  discontinued: number;
  stock: number;
  revenue: number;
  unitsSold: number;
  rating: number | null;
}

export const summarisePortfolio = (portfolio: Portfolio, devices: Device[]): PortfolioSummary => {
  const mine = devices.filter((d) => d.portfolioId === portfolio.id);
  const ratings = sum(mine.map((d) => d.ratingCount));
  return {
    portfolio,
    drafts: mine.filter((d) => d.status === 'draft').length,
    active: mine.filter((d) => d.status === 'active').length,
    discontinued: mine.filter((d) => d.status === 'discontinued').length,
    stock: sum(mine.map((d) => d.stock)),
    revenue: sum(mine.map((d) => d.revenue)),
    unitsSold: sum(mine.map((d) => d.unitsSold)),
    rating: ratings > 0 ? sum(mine.map((d) => d.ratingSum)) / ratings : null,
  };
};

/** Reviews nudge reputation. It gets harder to move near either end. */
export const reputationAfter = (reputation: number, review: Pick<Review, 'rating' | 'reason'>): number => {
  const strength = review.reason === 'purchase' ? 0.55 : review.reason === 'defect' ? 1.1 : 0.16;
  const push = (review.rating - 3) * strength;
  const room = push > 0 ? (100 - reputation) / 55 : reputation / 55;
  return clamp(reputation + push * Math.min(1.2, room), 0, 100);
};
