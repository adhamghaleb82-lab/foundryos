import { CATEGORIES, CATEGORY_IDS } from './categories';
import { catalogId } from './catalog';
import { calculateDeviceStats, resolveParts, suggestPrice } from './devices';
import { recommendedThresholds, runOsQa } from './os';
import { calculateCustomPart } from './parts';
import type {
  Device,
  DeviceBuild,
  DeviceCategory,
  DeviceParts,
  FinishId,
  Fixture,
  GameState,
  OperatingSystem,
  OsDraft,
  Part,
  PartRecipe,
  Portfolio,
  SlotId,
  Tier,
} from './types';

/** Fill every slot of a device class with stock parts from one tier. */
export const starterParts = (category: DeviceCategory, tier: Tier): DeviceParts =>
  Object.fromEntries(CATEGORIES[category].slots.map((s) => [s.id, catalogId(category, s.id, tier)])) as DeviceParts;

export interface StarterBlueprint {
  id: string;
  label: string;
  note: string;
  category: DeviceCategory;
  parts: DeviceParts;
}

const swap = (parts: DeviceParts, changes: DeviceParts): DeviceParts => ({ ...parts, ...changes });

/** One-click builds on the assembly bench. All of them pass hardware checks at level 1. */
export const STARTER_BLUEPRINTS: StarterBlueprint[] = [
  { id: 'phone-value', label: 'Value phone', note: 'Lowest cost to build', category: 'phone', parts: starterParts('phone', 'budget') },
  { id: 'phone-daily', label: 'Daily phone', note: 'Balanced midrange', category: 'phone', parts: starterParts('phone', 'midrange') },
  { id: 'tablet-value', label: 'Couch tablet', note: 'Lowest cost to build', category: 'tablet', parts: starterParts('tablet', 'budget') },
  { id: 'tablet-daily', label: 'Sketch tablet', note: 'Balanced midrange', category: 'tablet', parts: starterParts('tablet', 'midrange') },
  { id: 'watch-value', label: 'Fitness band', note: 'Lowest cost to build', category: 'watch', parts: starterParts('watch', 'budget') },
  { id: 'watch-daily', label: 'Daily watch', note: 'Balanced midrange', category: 'watch', parts: starterParts('watch', 'midrange') },
  { id: 'laptop-value', label: 'Study laptop', note: 'Long battery, integrated graphics', category: 'laptop', parts: swap(starterParts('laptop', 'budget'), { battery: catalogId('laptop', 'battery', 'midrange') }) },
  { id: 'laptop-daily', label: 'Work laptop', note: 'Balanced midrange', category: 'laptop', parts: starterParts('laptop', 'midrange') },
  { id: 'pc-value', label: 'Family PC', note: 'Lowest cost to build', category: 'pc', parts: starterParts('pc', 'budget') },
  { id: 'pc-daily', label: 'Gaming PC', note: 'Balanced midrange', category: 'pc', parts: starterParts('pc', 'midrange') },
];

export const FINISHES: { id: FinishId; label: string; color: string; edge: string }[] = [
  { id: 'graphite', label: 'Graphite', color: '#3B444B', edge: '#20272C' },
  { id: 'silver', label: 'Silver', color: '#C9D0D5', edge: '#9BA5AC' },
  { id: 'cobalt', label: 'Cobalt', color: '#3D66BF', edge: '#26458A' },
  { id: 'ember', label: 'Ember', color: '#C9593A', edge: '#8F3A23' },
  { id: 'moss', label: 'Moss', color: '#567D5E', edge: '#37553E' },
  { id: 'sand', label: 'Sand', color: '#CDB994', edge: '#A08D69' },
];

export const finishColor = (id: FinishId): { color: string; edge: string } =>
  FINISHES.find((f) => f.id === id) ?? { color: '#3B444B', edge: '#20272C' };

/** The empty shop every company starts with. */
export const emptyShopFixtures = (): Fixture[] => [
  { id: 'fix_checkout', kind: 'checkout', x: 5, y: 1, rot: 0, deviceIds: [] },
];

export const makeEmptyBuild = (category: DeviceCategory, portfolioId: string): DeviceBuild => ({
  name: '',
  category,
  parts: {},
  osId: null,
  price: 0,
  portfolioId,
  finish: 'graphite',
});

const starterOs = (): OperatingSystem => {
  const kernel = 'hybrid' as const;
  const features = { battery: 2, scheduler: 2, ai: 2, security: 2, customization: 3, bundledApps: 0 };
  const draft: OsDraft = {
    name: 'Kiln OS',
    version: '1.0',
    codename: 'First Fire',
    theme: 'cobalt',
    kernel,
    targets: [...CATEGORY_IDS],
    features,
    thresholds: recommendedThresholds({ kernel, features }),
  };
  return { ...draft, id: 'os_starter', stability: runOsQa(draft, 1, []).stability, publishedDay: 1, archived: false };
};

const starterSoc = (): Part => {
  const recipe: PartRecipe = {
    name: 'Kiln K1',
    category: 'phone',
    alsoFits: [],
    slot: 'cpu',
    architectureId: 'cpu-hybrid',
    materialId: 'si-5',
    target: 48,
    rndBudget: 'lean',
    tuning: { clock: 1, yieldBias: 2, durability: 1 },
  };
  return { ...calculateCustomPart(recipe, 1).part, id: 'part_starter_soc', createdDay: 1 };
};

/** Give a new company a working range, a stocked shop and one custom part to study. */
export const applyStarterKit = (state: GameState): GameState => {
  const os = starterOs();
  const soc = starterSoc();
  const portfolios: Portfolio[] = [
    { id: 'pf_core', name: 'Everyday Core', tagline: 'Dependable devices for most people', archived: false, featured: true, createdDay: 1 },
    { id: 'pf_creator', name: 'Creator Studio', tagline: 'Screens and power for making things', archived: false, featured: false, createdDay: 1 },
    { id: 'pf_pocket', name: 'Pocket Gaming', tagline: 'Fast phones for play', archived: false, featured: false, createdDay: 1 },
  ];

  const device = (
    id: string,
    name: string,
    category: DeviceCategory,
    portfolioId: string,
    finish: FinishId,
    status: Device['status'],
    stock: number,
    overrides: DeviceParts = {},
    osId: string | null = os.id,
  ): Device => {
    const build: DeviceBuild = { name, category, parts: swap(starterParts(category, 'midrange'), overrides), osId, price: 0, portfolioId, finish };
    const stats = calculateDeviceStats(category, resolveParts(build, { parts: [soc] }), os);
    return {
      ...build,
      id,
      price: suggestPrice(stats),
      status,
      stock,
      unitsBuilt: stock,
      unitsSold: 0,
      revenue: 0,
      ratingSum: 0,
      ratingCount: 0,
      createdDay: 1,
    };
  };

  const custom: Partial<Record<SlotId, string>> = { cpu: soc.id };
  const devices: Device[] = [
    device('dev_phone', 'Arc One', 'phone', 'pf_core', 'cobalt', 'active', 12, custom),
    device('dev_watch', 'Arc Band', 'watch', 'pf_core', 'ember', 'active', 12),
    device('dev_laptop', 'Arc Book', 'laptop', 'pf_creator', 'silver', 'active', 6),
    device('dev_tablet', 'Arc Slate', 'tablet', 'pf_creator', 'graphite', 'active', 6),
    device('dev_pc', 'Arc Tower', 'pc', 'pf_creator', 'graphite', 'draft', 0),
    device('dev_pocket', 'Pocket Arcade', 'phone', 'pf_pocket', 'moss', 'draft', 0, {}, null),
  ];

  const fixtures: Fixture[] = [
    ...emptyShopFixtures(),
    { id: 'fix_s1', kind: 'table', x: 1, y: 1, rot: 0, deviceIds: ['dev_phone', 'dev_watch'] },
    { id: 'fix_s2', kind: 'table', x: 1, y: 4, rot: 0, deviceIds: ['dev_tablet', null] },
    { id: 'fix_s3', kind: 'pedestal', x: 6, y: 4, rot: 0, deviceIds: ['dev_laptop'] },
    { id: 'fix_s4', kind: 'palm', x: 0, y: 0, rot: 0, deviceIds: [] },
    { id: 'fix_s5', kind: 'fern', x: 7, y: 6, rot: 0, deviceIds: [] },
    { id: 'fix_s6', kind: 'sign', x: 2, y: 6, rot: 0, deviceIds: [] },
    { id: 'fix_s7', kind: 'poster', x: 2, y: 0, rot: 0, deviceIds: [] },
    { id: 'fix_s8', kind: 'tracklight', x: 0, y: 2, rot: 1, deviceIds: [] },
  ];

  return {
    ...state,
    cash: 60_000,
    parts: [soc],
    systems: [os],
    portfolios,
    activePortfolioId: 'pf_core',
    devices,
    fixtures,
    bench: { build: makeEmptyBuild('phone', 'pf_core'), editingId: null },
  };
};
