import { CATEGORIES, type SubScoreId } from './categories';
import { calculateMarketValue, type DeviceStats } from './devices';
import { clamp, lerp, pick, pickWeighted, type Rng } from './math';
import type { Device, DeviceCategory, OperatingSystem, OsFeatureId, PersonaId, Review, ReviewReason } from './types';

export interface PersonaSpec {
  id: PersonaId;
  label: string;
  /** Multiplies the typical budget for a device class. */
  budget: number;
  /** Above 1 means prices sting more. */
  priceSensitivity: number;
  patienceSeconds: number;
  /** Cells per second. */
  walkSpeed: number;
  wants: Record<DeviceCategory, number>;
  weights: Record<SubScoreId, number>;
  osPreference: OsFeatureId;
  osPreferenceLabel: string;
  shirt: string;
}

export const PERSONAS: Record<PersonaId, PersonaSpec> = {
  student: {
    id: 'student', label: 'Student', budget: 0.8, priceSensitivity: 1.25, patienceSeconds: 34, walkSpeed: 1.75,
    wants: { phone: 4, tablet: 2, watch: 1, laptop: 4, pc: 0.6 },
    weights: { performance: 0.2, media: 0.15, endurance: 0.3, build: 0.1, thermal: 0.05, software: 0.2 },
    osPreference: 'battery', osPreferenceLabel: 'long battery life', shirt: '#E0A100',
  },
  gamer: {
    id: 'gamer', label: 'Gamer', budget: 1.3, priceSensitivity: 1, patienceSeconds: 38, walkSpeed: 1.7,
    wants: { phone: 2, tablet: 0.6, watch: 0.3, laptop: 3, pc: 5 },
    weights: { performance: 0.55, media: 0.15, endurance: 0.05, build: 0.05, thermal: 0.12, software: 0.08 },
    osPreference: 'scheduler', osPreferenceLabel: 'a gaming scheduler', shirt: '#7A4FD0',
  },
  designer: {
    id: 'designer', label: 'Designer', budget: 1.5, priceSensitivity: 0.9, patienceSeconds: 44, walkSpeed: 1.45,
    wants: { phone: 1, tablet: 4, watch: 0.6, laptop: 4, pc: 1.5 },
    weights: { performance: 0.2, media: 0.45, endurance: 0.08, build: 0.12, thermal: 0.03, software: 0.12 },
    osPreference: 'customization', osPreferenceLabel: 'deep customisation', shirt: '#D4553A',
  },
  commuter: {
    id: 'commuter', label: 'Commuter', budget: 1, priceSensitivity: 1.1, patienceSeconds: 26, walkSpeed: 2.05,
    wants: { phone: 4, tablet: 1.5, watch: 4, laptop: 1, pc: 0.1 },
    weights: { performance: 0.1, media: 0.15, endurance: 0.45, build: 0.15, thermal: 0.02, software: 0.13 },
    osPreference: 'battery', osPreferenceLabel: 'long battery life', shirt: '#2F7F8C',
  },
  enthusiast: {
    id: 'enthusiast', label: 'Tech enthusiast', budget: 2, priceSensitivity: 0.8, patienceSeconds: 50, walkSpeed: 1.6,
    wants: { phone: 2, tablet: 1.5, watch: 2, laptop: 2, pc: 2 },
    weights: { performance: 0.35, media: 0.25, endurance: 0.08, build: 0.1, thermal: 0.07, software: 0.15 },
    osPreference: 'ai', osPreferenceLabel: 'a capable assistant', shirt: '#2C64E3',
  },
  minimalist: {
    id: 'minimalist', label: 'Minimalist', budget: 1.25, priceSensitivity: 1, patienceSeconds: 32, walkSpeed: 1.4,
    wants: { phone: 2, tablet: 1, watch: 3, laptop: 2, pc: 0.3 },
    weights: { performance: 0.1, media: 0.15, endurance: 0.15, build: 0.4, thermal: 0.02, software: 0.18 },
    osPreference: 'security', osPreferenceLabel: 'strong privacy', shirt: '#6A747B',
  },
};

export const PERSONA_IDS = Object.keys(PERSONAS) as PersonaId[];

export interface Shopper {
  persona: PersonaId;
  wants: DeviceCategory;
  /** Most this shopper will spend, USD. */
  budget: number;
  patienceSeconds: number;
  /** 0.9-1.15. How impressed this person is by good hardware. */
  enthusiasm: number;
}

/** What a mid-range device of this class sells for. Budgets scale from it. */
const typicalPrice = (category: DeviceCategory): number => calculateMarketValue(category, 62);

export const createShopper = (rng: Rng): Shopper => {
  const persona = pick(rng, PERSONA_IDS);
  const spec = PERSONAS[persona];
  const wants = pickWeighted(rng, Object.entries(spec.wants) as [DeviceCategory, number][]);
  return {
    persona,
    wants,
    budget: Math.round(typicalPrice(wants) * spec.budget * lerp(0.75, 1.5, rng())),
    patienceSeconds: spec.patienceSeconds * lerp(0.85, 1.2, rng()),
    enthusiasm: lerp(0.92, 1.16, rng()),
  };
};

export interface Willingness {
  /** Chance of buying on this look, 0-1. */
  probability: number;
  /** What the device is worth to this person, USD. */
  perceivedValue: number;
  verdict: 'keen' | 'over_budget' | 'overpriced' | 'underwhelmed';
  /** The sub-score that swayed them most. */
  highlight: SubScoreId;
  weakest: SubScoreId;
}

/** Decides whether a shopper wants a device at its current price. */
export const calculateNpcWillingness = (
  shopper: Shopper,
  category: DeviceCategory,
  stats: Pick<DeviceStats, 'overall' | 'scores'>,
  os: Pick<OperatingSystem, 'features'> | null,
  price: number,
  store: { conversion: number; prestige: number; reputation: number },
): Willingness => {
  const persona = PERSONAS[shopper.persona];
  const ids = Object.keys(persona.weights) as SubScoreId[];
  const fit = ids.reduce((t, id) => t + persona.weights[id] * stats.scores[id], 0);
  const osMatch = os ? (os.features[persona.osPreference] - 2) * 1.6 : -10;
  const score = clamp(stats.overall * 0.55 + fit * 0.45 + osMatch, 0, 100);

  const ambience = 1 + (store.conversion - 40) * 0.0022 + (store.prestige - 40) * 0.0012;
  const trust = 0.86 + store.reputation * 0.0028;
  const perceivedValue = calculateMarketValue(category, score) * shopper.enthusiasm * ambience * trust;

  const byImpact = [...ids].sort((a, b) => persona.weights[b] * (stats.scores[b] - 50) - persona.weights[a] * (stats.scores[a] - 50));
  const highlight = byImpact[0] ?? 'performance';
  const weakest = byImpact[byImpact.length - 1] ?? 'performance';

  if (price > shopper.budget) {
    return { probability: 0, perceivedValue, verdict: 'over_budget', highlight, weakest };
  }
  const ratio = perceivedValue / Math.max(1, price);
  const probability = clamp(1 / (1 + Math.exp(-(ratio - 0.98) * 6.5 * persona.priceSensitivity)), 0.01, 0.97);
  const verdict = ratio >= 0.95 ? 'keen' : score < 45 ? 'underwhelmed' : 'overpriced';
  return { probability, perceivedValue, verdict, highlight, weakest };
};

const LOVE: Record<SubScoreId, string[]> = {
  performance: ['This {c} is properly fast', 'No stutter at all on this {c}'],
  media: ['That display is gorgeous', 'Look how sharp this {c} is'],
  endurance: ['Love the battery life on this {c}', 'This {c} would last my whole day'],
  build: ['Feels so solid in the hand', 'The finish on this {c} is lovely'],
  thermal: ['Stays cool even under load', 'Barely warm. Impressive'],
  software: ['The software feels great', '{os} is really smooth'],
};
const MEH: Record<SubScoreId, string[]> = {
  performance: ['Feels a bit slow', 'I need more power than this'],
  media: ['The screen looks washed out', 'I expected a sharper picture'],
  endurance: ['It would be flat by lunch', 'I need longer battery life'],
  build: ['Feels a bit plasticky', 'The build creaks a little'],
  thermal: ['It gets hot in the hand', 'Those fans are loud'],
  software: ['The software feels dated', 'I would miss my old system'],
};

const fill = (text: string, category: DeviceCategory, osName: string | null): string => {
  const noun = category === 'pc' ? 'PC' : CATEGORIES[category].label.toLowerCase();
  return text.replace('{c}', noun).replace('{os}', osName ?? 'The software');
};

export const loveLine = (rng: Rng, category: DeviceCategory, id: SubScoreId, osName: string | null): string => {
  // A PC has no battery, so praise its power headroom instead.
  if (category === 'pc' && id === 'endurance') return 'Plenty of power headroom in here';
  if (category === 'pc' && id === 'media') return 'So much room for storage';
  return fill(pick(rng, LOVE[id]), category, osName);
};
export const mehLine = (rng: Rng, category: DeviceCategory, id: SubScoreId): string => {
  if (category === 'pc' && id === 'endurance') return 'That power supply is stretched';
  if (category === 'pc' && id === 'media') return 'Not enough storage for me';
  return fill(pick(rng, MEH[id]), category, null);
};
export const priceLine = (rng: Rng, verdict: 'over_budget' | 'overpriced'): string =>
  verdict === 'over_budget'
    ? pick(rng, ['Too pricey for my budget', 'More than I can spend', 'Maybe when it is on sale'])
    : pick(rng, ['Nice, but not at that price', 'I have seen better value', 'Not worth that much to me']);
export const missingLine = (category: DeviceCategory): string =>
  `No ${category === 'pc' ? 'PCs' : CATEGORIES[category].plural.toLowerCase()} here?`;

/** Turn the end of a visit into a star rating and a sentence for the log. */
export const writeReview = (
  rng: Rng,
  shopper: Shopper,
  outcome: { reason: ReviewReason; device: Device | null; stats: DeviceStats | null; os: OperatingSystem | null; will: Willingness | null },
): Pick<Review, 'persona' | 'deviceId' | 'deviceName' | 'rating' | 'reason' | 'text'> => {
  const persona = PERSONAS[shopper.persona];
  const base = {
    persona: shopper.persona,
    deviceId: outcome.device?.id ?? null,
    deviceName: outcome.device?.name ?? null,
    reason: outcome.reason,
  };
  const { device, stats, os, will } = outcome;
  switch (outcome.reason) {
    case 'purchase': {
      if (!device || !stats || !will) return { ...base, rating: 4, text: 'Happy with my purchase.' };
      const ratio = will.perceivedValue / device.price;
      const raw = 1.6 + stats.overall / 32 + (ratio - 1) * 1.8 + (rng() - 0.5) * 0.9;
      const rating = clamp(Math.round(raw), 2, 5) as Review['rating'];
      const like = loveLine(rng, device.category, will.highlight, os?.name ?? null);
      const text =
        rating >= 5 ? `${like}. Would buy again.` : rating === 4 ? `${like}. Good value too.` : `Does the job. ${mehLine(rng, device.category, will.weakest)}.`;
      return { ...base, rating, text };
    }
    case 'defect':
      return { ...base, rating: 1, text: `Arrived faulty and I had to return it. Disappointing for ${device?.name ?? 'this brand'}.` };
    case 'price':
      return { ...base, rating: 3, text: `Liked ${device?.name ?? 'it'}, but the price was too high for me.` };
    case 'quality':
      return { ...base, rating: 2, text: device && will ? `${mehLine(rng, device.category, will.weakest)}. I wanted ${persona.osPreferenceLabel}.` : 'Nothing stood out.' };
    case 'no_category':
      return { ...base, rating: 3, text: `Friendly shop, but no ${shopper.wants === 'pc' ? 'PCs' : CATEGORIES[shopper.wants].plural.toLowerCase()} to try.` };
    case 'sold_out':
      return { ...base, rating: 2, text: `Came for ${device?.name ?? 'a device'} and it was sold out.` };
    case 'empty_store':
      return { ...base, rating: 1, text: 'There was nothing on display.' };
    case 'queue':
      return { ...base, rating: 2, text: 'Wanted to buy, but the queue took too long.' };
  }
};
