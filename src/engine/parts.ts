import { CATEGORIES } from './categories';
import { getCatalogPart, referenceParts } from './catalog';
import { clamp, lerp, round } from './math';
import type {
  DeviceCategory,
  GameState,
  Issue,
  Part,
  PartCapacity,
  PartRecipe,
  RndBudgetId,
  SlotId,
  Tier,
} from './types';

/** Multipliers applied to the interpolated reference design. 1 means "no change". */
interface Modifiers {
  cost?: number;
  power?: number;
  heat?: number;
  performance?: number;
  capacity?: number;
  /** Added to yield, e.g. -0.03. */
  yield?: number;
  /** Added to durability. */
  durability?: number;
}

export interface DesignOption {
  id: string;
  label: string;
  note: string;
  minLevel: number;
  mods: Modifiers;
}

export const ARCHITECTURES: Record<SlotId, DesignOption[]> = {
  cpu: [
    { id: 'cpu-efficiency', label: 'Efficiency cluster', note: 'Small cores. Cool and frugal, slower at peak.', minLevel: 1, mods: { performance: 0.9, power: 0.74, heat: 0.72, cost: 0.9, yield: 0.015 } },
    { id: 'cpu-hybrid', label: 'Hybrid cores', note: 'Big cores for bursts, small cores for idle.', minLevel: 1, mods: {} },
    { id: 'cpu-wide', label: 'Wide cores', note: 'Highest single-thread speed. Runs hot.', minLevel: 2, mods: { performance: 1.12, power: 1.24, heat: 1.28, cost: 1.14, yield: -0.02 } },
    { id: 'cpu-chiplet', label: 'Chiplet tiles', note: 'Several small dies. Better yield, pricier packaging.', minLevel: 3, mods: { performance: 1.08, power: 1.08, heat: 1.06, cost: 1.1, yield: 0.03 } },
  ],
  gpu: [
    { id: 'gpu-tile', label: 'Tile-based renderer', note: 'Saves bandwidth and power.', minLevel: 1, mods: { performance: 0.9, power: 0.76, heat: 0.76, cost: 0.92 } },
    { id: 'gpu-unified', label: 'Unified shader array', note: 'A balanced, proven design.', minLevel: 1, mods: {} },
    { id: 'gpu-compute', label: 'Compute array', note: 'Ray tracing and AI throughput at a power cost.', minLevel: 3, mods: { performance: 1.13, power: 1.22, heat: 1.24, cost: 1.18, yield: -0.02 } },
  ],
  display: [
    { id: 'display-lcd', label: 'IPS LCD', note: 'Cheap and durable. Lower contrast.', minLevel: 1, mods: { performance: 0.88, power: 1.1, cost: 0.72, yield: 0.015, durability: 4 } },
    { id: 'display-oled', label: 'LTPO OLED', note: 'Deep blacks and a variable refresh rate.', minLevel: 1, mods: {} },
    { id: 'display-microled', label: 'Micro-LED', note: 'Brightest and longest lived. Hard to make.', minLevel: 3, mods: { performance: 1.13, power: 0.88, cost: 1.42, yield: -0.05, durability: 10 } },
  ],
  battery: [
    { id: 'battery-pouch', label: 'Lithium-polymer pouch', note: 'Simple and high yield.', minLevel: 1, mods: { capacity: 0.95, cost: 0.86, yield: 0.01 } },
    { id: 'battery-stacked', label: 'Stacked cell', note: 'Fills odd shapes and charges faster.', minLevel: 1, mods: { capacity: 1.04, performance: 1.03, cost: 1.06 } },
    { id: 'battery-silicon', label: 'Silicon-carbon anode', note: 'Best density. Swells if pushed.', minLevel: 2, mods: { capacity: 1.17, performance: 1.08, cost: 1.3, yield: -0.025, durability: -5 } },
  ],
  camera: [
    { id: 'camera-single', label: 'One large sensor', note: 'Great light gathering, one focal length.', minLevel: 1, mods: { performance: 0.94, cost: 0.8, power: 0.85, yield: 0.015 } },
    { id: 'camera-dual', label: 'Dual lens', note: 'Wide plus main. The safe choice.', minLevel: 1, mods: {} },
    { id: 'camera-periscope', label: 'Folded periscope', note: 'Real zoom with delicate moving prisms.', minLevel: 3, mods: { performance: 1.13, cost: 1.26, power: 1.12, yield: -0.03, durability: -6 } },
  ],
  stylusAudio: [
    { id: 'sa-speakers', label: 'Speaker array', note: 'Loud and clear. No stylus.', minLevel: 1, mods: { performance: 0.9, cost: 0.75, yield: 0.01 } },
    { id: 'sa-active', label: 'Active stylus digitiser', note: 'Pressure and tilt at 240 Hz.', minLevel: 1, mods: {} },
    { id: 'sa-haptic', label: 'Haptic stylus + spatial audio', note: 'Feels like paper. Costs like it too.', minLevel: 3, mods: { performance: 1.12, cost: 1.3, power: 1.15, yield: -0.02 } },
  ],
  sensors: [
    { id: 'sensor-optical', label: 'Optical pulse + motion', note: 'The basics, reliably.', minLevel: 1, mods: { performance: 0.9, power: 0.8, cost: 0.78, yield: 0.01 } },
    { id: 'sensor-multiband', label: 'Multi-band health array', note: 'Adds blood oxygen and temperature.', minLevel: 1, mods: {} },
    { id: 'sensor-clinical', label: 'Clinical ECG array', note: 'Medical-grade traces. Tight tolerances.', minLevel: 3, mods: { performance: 1.13, power: 1.18, cost: 1.3, yield: -0.03 } },
  ],
  memory: [
    { id: 'memory-discrete', label: 'Separate packages', note: 'Low cost and easy to source.', minLevel: 1, mods: { performance: 0.92, cost: 0.86, power: 1.06, yield: 0.01 } },
    { id: 'memory-stacked', label: 'Stacked package', note: 'RAM over storage. Shorter traces.', minLevel: 1, mods: {} },
    { id: 'memory-unified', label: 'Unified on-package', note: 'Shared by CPU and GPU. Fast and costly.', minLevel: 2, mods: { performance: 1.12, cost: 1.24, power: 0.9, yield: -0.02 } },
  ],
  ram: [
    { id: 'ram-value', label: 'JEDEC modules', note: 'Standard timings, no tuning.', minLevel: 1, mods: { performance: 0.92, cost: 0.86, yield: 0.01 } },
    { id: 'ram-xmp', label: 'Overclocked modules', note: 'Binned chips with a heat spreader.', minLevel: 1, mods: { performance: 1.04, power: 1.1, cost: 1.06 } },
    { id: 'ram-clocked', label: 'Clock-driver modules', note: 'Stable at the highest speeds.', minLevel: 3, mods: { performance: 1.12, cost: 1.24, yield: -0.015 } },
  ],
  storage: [
    { id: 'storage-qlc', label: 'QLC flash', note: 'Most capacity per dollar.', minLevel: 1, mods: { performance: 0.88, capacity: 1.2, cost: 0.88, durability: -8 } },
    { id: 'storage-tlc', label: 'TLC flash', note: 'Balanced speed and endurance.', minLevel: 1, mods: {} },
    { id: 'storage-slc', label: 'SLC-cached Gen5', note: 'Instant loads, smaller drive.', minLevel: 2, mods: { performance: 1.14, capacity: 0.85, cost: 1.2, heat: 1.2, durability: 8 } },
  ],
  motherboard: [
    { id: 'mb-value', label: '4-layer board', note: 'Fine for modest CPUs.', minLevel: 1, mods: { performance: 0.9, cost: 0.8, yield: 0.01 } },
    { id: 'mb-main', label: '6-layer board', note: 'Clean power and room to expand.', minLevel: 1, mods: {} },
    { id: 'mb-work', label: '8-layer board', note: 'Workstation power delivery.', minLevel: 3, mods: { performance: 1.12, cost: 1.25, power: 1.08, yield: -0.015, durability: 6 } },
  ],
  psu: [
    { id: 'psu-llc', label: 'Resonant LLC', note: 'Proven topology.', minLevel: 1, mods: { cost: 0.9, heat: 1.1 } },
    { id: 'psu-modular', label: 'Modular resonant', note: 'Tidy cables and quieter.', minLevel: 1, mods: { performance: 1.05, cost: 1.05 } },
    { id: 'psu-gan', label: 'GaN digital', note: 'Smaller, cooler, dearer.', minLevel: 3, mods: { performance: 1.12, heat: 0.68, cost: 1.28, capacity: 1.05, yield: -0.01 } },
  ],
  cooling: [
    { id: 'cooling-pipes', label: 'Heat pipes', note: 'Reliable and cheap.', minLevel: 1, mods: { capacity: 0.94, cost: 0.85, yield: 0.01, durability: 6 } },
    { id: 'cooling-vapour', label: 'Vapour chamber', note: 'Spreads heat evenly.', minLevel: 1, mods: { capacity: 1.08, performance: 1.04, cost: 1.12 } },
    { id: 'cooling-liquid', label: 'Liquid loop', note: 'Highest capacity. More to go wrong.', minLevel: 2, mods: { capacity: 1.26, performance: 1.1, cost: 1.35, power: 1.3, yield: -0.025, durability: -8 } },
  ],
  chassis: [
    { id: 'chassis-stamped', label: 'Stamped frame', note: 'Fast to make at volume.', minLevel: 1, mods: { performance: 0.9, cost: 0.78, yield: 0.015 } },
    { id: 'chassis-unibody', label: 'Machined unibody', note: 'Rigid, seamless and slow to mill.', minLevel: 1, mods: { performance: 1.04, cost: 1.1, durability: 4 } },
    { id: 'chassis-composite', label: 'Structural composite', note: 'Light and stiff. Tricky layup.', minLevel: 3, mods: { performance: 1.12, cost: 1.28, durability: 10, yield: -0.03 } },
  ],
};

type MaterialGroup = 'silicon' | 'optics' | 'cell' | 'electrical' | 'thermal' | 'structural';

const MATERIAL_GROUP: Record<SlotId, MaterialGroup> = {
  cpu: 'silicon',
  gpu: 'silicon',
  memory: 'silicon',
  ram: 'silicon',
  storage: 'silicon',
  display: 'optics',
  camera: 'optics',
  sensors: 'optics',
  stylusAudio: 'electrical',
  battery: 'cell',
  motherboard: 'electrical',
  psu: 'electrical',
  cooling: 'thermal',
  chassis: 'structural',
};

export const MATERIAL_HEADING: Record<MaterialGroup, string> = {
  silicon: 'Process node',
  optics: 'Cover and optics',
  cell: 'Cell casing',
  electrical: 'Board and wiring',
  thermal: 'Heat spreader',
  structural: 'Body material',
};

const MATERIALS: Record<MaterialGroup, DesignOption[]> = {
  silicon: [
    { id: 'si-12', label: 'Mature 12 nm', note: 'Excellent yield, more heat.', minLevel: 1, mods: { performance: 0.93, power: 1.14, heat: 1.16, cost: 0.8, yield: 0.02 } },
    { id: 'si-5', label: 'Refined 5 nm', note: 'The balanced choice.', minLevel: 1, mods: {} },
    { id: 'si-3', label: 'Leading-edge 3 nm', note: 'Cooler and faster. Costly wafers.', minLevel: 2, mods: { performance: 1.07, power: 0.82, heat: 0.8, cost: 1.32, yield: -0.04 } },
  ],
  optics: [
    { id: 'op-soda', label: 'Soda-lime glass', note: 'Cheap. Scratches easily.', minLevel: 1, mods: { cost: 0.86, durability: -12, yield: 0.01 } },
    { id: 'op-alu', label: 'Aluminosilicate glass', note: 'Tough and clear.', minLevel: 1, mods: {} },
    { id: 'op-sapphire', label: 'Sapphire crystal', note: 'Nearly scratch-proof.', minLevel: 2, mods: { cost: 1.26, durability: 18, performance: 1.02, yield: -0.02 } },
  ],
  cell: [
    { id: 'cell-foil', label: 'Laminate foil', note: 'Light, needs protection.', minLevel: 1, mods: { cost: 0.92, durability: -6 } },
    { id: 'cell-alu', label: 'Aluminium can', note: 'Safer and stiffer.', minLevel: 1, mods: {} },
    { id: 'cell-steel', label: 'Steel can', note: 'Packs more in and lasts longer.', minLevel: 2, mods: { cost: 1.16, durability: 14, capacity: 1.04, yield: -0.01 } },
  ],
  electrical: [
    { id: 'el-fr4', label: 'Standard FR-4', note: 'Everyday board stock.', minLevel: 1, mods: { cost: 0.9, performance: 0.96 } },
    { id: 'el-lowloss', label: 'Low-loss laminate', note: 'Cleaner signals.', minLevel: 1, mods: {} },
    { id: 'el-ceramic', label: 'Ceramic + thick copper', note: 'Cool and long lived.', minLevel: 2, mods: { cost: 1.2, performance: 1.05, heat: 0.86, durability: 10, yield: -0.01 } },
  ],
  thermal: [
    { id: 'th-alu', label: 'Aluminium fins', note: 'Light and affordable.', minLevel: 1, mods: { cost: 0.86, capacity: 0.94 } },
    { id: 'th-copper', label: 'Copper base', note: 'Moves heat quickly.', minLevel: 1, mods: {} },
    { id: 'th-graphite', label: 'Graphite composite', note: 'Best conductivity per gram.', minLevel: 2, mods: { cost: 1.24, capacity: 1.12, yield: -0.015 } },
  ],
  structural: [
    { id: 'st-polymer', label: 'Recycled polymer', note: 'Low cost. Traps heat.', minLevel: 1, mods: { cost: 0.66, performance: 0.9, durability: -10, capacity: 0.6, yield: 0.01 } },
    { id: 'st-alu', label: '6061 aluminium', note: 'Stiff, light and conductive.', minLevel: 1, mods: {} },
    { id: 'st-titanium', label: 'Grade 5 titanium', note: 'Toughest finish. Slow to machine.', minLevel: 2, mods: { cost: 1.42, performance: 1.1, durability: 16, capacity: 0.95, yield: -0.03 } },
  ],
};

export const materialsFor = (slot: SlotId): DesignOption[] => MATERIALS[MATERIAL_GROUP[slot]];
export const materialHeading = (slot: SlotId): string => MATERIAL_HEADING[MATERIAL_GROUP[slot]];

export interface RndBudget {
  id: RndBudgetId;
  label: string;
  points: number;
  baseCost: number;
  minLevel: number;
}

export const RND_BUDGETS: RndBudget[] = [
  { id: 'lean', label: 'Lean', points: 7, baseCost: 2500, minLevel: 1 },
  { id: 'standard', label: 'Standard', points: 13, baseCost: 7000, minLevel: 1 },
  { id: 'deep', label: 'Deep', points: 20, baseCost: 18000, minLevel: 2 },
];

export const getRndBudget = (id: RndBudgetId): RndBudget =>
  RND_BUDGETS.find((b) => b.id === id) ?? (RND_BUDGETS[0] as RndBudget);

/** Which extra device classes a blueprint can also be certified for. */
const SHAREABLE: Partial<Record<SlotId, DeviceCategory[]>> = {
  cpu: ['phone', 'tablet'],
  memory: ['phone', 'tablet'],
  display: ['tablet', 'laptop'],
};

export const shareableWith = (category: DeviceCategory, slot: SlotId): DeviceCategory[] => {
  const group = SHAREABLE[slot];
  return group?.includes(category) ? group.filter((c) => c !== category) : [];
};

const tierForTarget = (target: number): Tier =>
  target < 28 ? 'budget' : target < 55 ? 'midrange' : target < 82 ? 'flagship' : 'pro';

/** Highest target spec a company of this level may attempt. */
export const maxTargetForLevel = (level: number): number => clamp(55 + (level - 1) * 15, 55, 100);

export const tuningPointsUsed = (recipe: Pick<PartRecipe, 'tuning'>): number =>
  Math.abs(recipe.tuning.clock) + Math.abs(recipe.tuning.yieldBias) + recipe.tuning.durability;

/**
 * Reads the four catalog designs as anchor points (target 10, 40, 70, 95) and
 * interpolates between them, so custom parts stay on the same balance curve.
 */
const ANCHORS = [10, 40, 70, 95] as const;

const interpolate = (category: DeviceCategory, slot: SlotId, target: number): Part => {
  const refs = referenceParts(category, slot);
  const [first, , , last] = refs;
  if (!first || !last) throw new Error(`${slot} is not a slot on ${category}`);
  let i = ANCHORS.findIndex((a) => target <= a);
  if (i === -1) i = ANCHORS.length - 1;
  i = Math.max(1, i);
  const lo = refs[i - 1] ?? first;
  const hi = refs[i] ?? last;
  const a = ANCHORS[i - 1] ?? 10;
  const b = ANCHORS[i] ?? 95;
  const t = clamp((target - a) / (b - a), -0.3, 1.2);
  const mix = (key: 'cost' | 'power' | 'heat' | 'performance' | 'yield' | 'durability') =>
    lerp(lo[key], hi[key], t);
  const capacity: PartCapacity = {};
  for (const key of Object.keys(lo.capacity) as (keyof PartCapacity)[]) {
    capacity[key] = Math.max(0, lerp(lo.capacity[key] ?? 0, hi.capacity[key] ?? 0, t));
  }
  return {
    ...lo,
    cost: Math.max(1, mix('cost')),
    power: Math.max(0, mix('power')),
    heat: Math.max(0, mix('heat')),
    performance: mix('performance'),
    yield: mix('yield'),
    durability: mix('durability'),
    capacity,
  };
};

const RAM_STEPS = [0.5, 1, 1.5, 2, 3, 4, 6, 8, 12, 16, 24, 32, 48, 64, 96, 128, 192];
const STORAGE_STEPS = [4, 8, 16, 32, 64, 128, 256, 512, 1024, 2048, 4096, 8192];
const snapTo = (steps: number[], value: number): number =>
  steps.reduce((best, s) => (Math.abs(s - value) < Math.abs(best - value) ? s : best), steps[0] ?? value);

/** Clean capacities to values a data sheet would print. */
const tidyCapacity = (raw: PartCapacity): PartCapacity => {
  const out: PartCapacity = {};
  if (raw.ramGb !== undefined) out.ramGb = snapTo(RAM_STEPS, raw.ramGb);
  if (raw.storageGb !== undefined) out.storageGb = snapTo(STORAGE_STEPS, raw.storageGb);
  if (raw.batteryWh !== undefined) out.batteryWh = round(raw.batteryWh, raw.batteryWh < 5 ? 2 : 1);
  if (raw.psuWatts !== undefined) out.psuWatts = Math.round(raw.psuWatts / 10) * 10;
  if (raw.coolingWatts !== undefined) out.coolingWatts = round(raw.coolingWatts, raw.coolingWatts < 2 ? 2 : 1);
  return out;
};

export interface PartPreview {
  part: Omit<Part, 'id'>;
  /** One-time engineering cost, USD. */
  rndCost: number;
  /** Chance that a finished unit fails inspection, 0-1. */
  defectRisk: number;
  pointsUsed: number;
  pointsTotal: number;
  issues: Issue[];
}

const findOption = (options: DesignOption[], id: string): DesignOption =>
  options.find((o) => o.id === id) ?? (options[0] as DesignOption);

/** The single formula behind the custom part wizard: recipe in, finished numbers out. */
export const calculateCustomPart = (recipe: PartRecipe, level: number): PartPreview => {
  const spec = CATEGORIES[recipe.category];
  const base = interpolate(recipe.category, recipe.slot, recipe.target);
  const arch = findOption(ARCHITECTURES[recipe.slot], recipe.architectureId);
  const material = findOption(materialsFor(recipe.slot), recipe.materialId);
  const budget = getRndBudget(recipe.rndBudget);
  const { clock, yieldBias, durability } = recipe.tuning;

  const mul = (key: 'cost' | 'power' | 'heat' | 'performance' | 'capacity'): number =>
    (arch.mods[key] ?? 1) * (material.mods[key] ?? 1);
  const add = (key: 'yield' | 'durability'): number =>
    (arch.mods[key] ?? 0) + (material.mods[key] ?? 0);

  // Certifying one blueprint for several device classes costs a little per unit.
  const sharing = 1 + recipe.alsoFits.length * 0.06;
  // For capacity parts, pushing "clock" means pushing output rather than frequency.
  const performance = clamp(base.performance * mul('performance') * (1 + clock * 0.018), 5, 100);
  const cost = base.cost * mul('cost') * sharing * (1 + yieldBias * 0.024) * (1 + durability * 0.012);
  const power = base.power * mul('power') * (1 + clock * 0.045);
  const heat = base.heat * mul('heat') * (1 + clock * 0.055);
  const yieldRate = clamp(base.yield + add('yield') + yieldBias * 0.009 - Math.max(0, clock) * 0.005, 0.5, 0.995);
  const toughness = clamp(base.durability + add('durability') + durability * 2.6, 10, 100);

  const capacity: PartCapacity = {};
  for (const key of Object.keys(base.capacity) as (keyof PartCapacity)[]) {
    const tuned = key === 'ramGb' || key === 'storageGb' ? 1 : 1 + clock * 0.012;
    capacity[key] = (base.capacity[key] ?? 0) * mul('capacity') * tuned;
  }

  const pointsUsed = tuningPointsUsed(recipe);
  const ambition = (recipe.target / 100) ** 2 * 14000;
  const scale = recipe.category === 'pc' || recipe.category === 'laptop' ? 1.25 : recipe.category === 'watch' ? 0.8 : 1;
  const rndCost = Math.round(((budget.baseCost + ambition) * scale * sharing) / 100) * 100;

  const part: Omit<Part, 'id'> = {
    name: recipe.name.trim(),
    slot: recipe.slot,
    categories: [recipe.category, ...recipe.alsoFits],
    tier: tierForTarget(recipe.target),
    origin: 'custom',
    cost: round(Math.max(1, cost), 2),
    power: round(power, power < 2 ? 3 : 1),
    heat: round(heat, heat < 2 ? 3 : 1),
    performance: Math.round(performance),
    yield: round(yieldRate, 3),
    durability: Math.round(toughness),
    capacity: tidyCapacity(capacity),
    minLevel: 1,
    recipe,
  };

  const issues: Issue[] = [];
  if (!spec.slots.some((s) => s.id === recipe.slot)) {
    issues.push({ severity: 'error', code: 'slot', message: `${spec.label} has no ${recipe.slot} slot.` });
  }
  if (arch.minLevel > level) {
    issues.push({ severity: 'error', code: 'arch-level', message: `${arch.label} unlocks at company level ${arch.minLevel}.` });
  }
  if (material.minLevel > level) {
    issues.push({ severity: 'error', code: 'material-level', message: `${material.label} unlocks at company level ${material.minLevel}.` });
  }
  if (budget.minLevel > level) {
    issues.push({ severity: 'error', code: 'budget-level', message: `The ${budget.label} R&D budget unlocks at company level ${budget.minLevel}.` });
  }
  if (recipe.target > maxTargetForLevel(level)) {
    issues.push({ severity: 'error', code: 'target-level', message: `Your team can reach a target of ${maxTargetForLevel(level)} at level ${level}. Lower the target spec.` });
  }
  if (pointsUsed > budget.points) {
    issues.push({ severity: 'error', code: 'points', message: `Tuning uses ${pointsUsed} points but the ${budget.label} budget has ${budget.points}. Lower a slider or raise the budget.` });
  }

  const thermalShare = heat / spec.passiveCooling;
  if (recipe.slot === 'cpu' && (recipe.category === 'phone' || recipe.category === 'tablet' || recipe.category === 'watch')) {
    if (thermalShare > 0.85) {
      issues.push({ severity: 'warning', code: 'thermal', message: `Heat takes ${Math.round(thermalShare * 100)}% of what a bare ${spec.label.toLowerCase()} body can shed. Expect throttling unless the chassis helps.` });
    }
  } else if ((recipe.slot === 'cpu' || recipe.slot === 'gpu') && thermalShare > 1.5) {
    issues.push({ severity: 'warning', code: 'thermal', message: `Releases ${round(heat, 0)} W. Pair it with cooling rated well above that.` });
  }
  if (spec.powerLimit !== null && power > spec.powerLimit * 0.6) {
    issues.push({ severity: 'warning', code: 'power', message: `Draws ${Math.round((power / spec.powerLimit) * 100)}% of the ${spec.label.toLowerCase()} power budget by itself.` });
  }
  if (yieldRate < 0.86) {
    issues.push({ severity: 'warning', code: 'yield', message: `Only ${Math.round(yieldRate * 100)}% of units pass. Move the cost slider toward yield, or pick a calmer design.` });
  }
  if (toughness < 45) {
    issues.push({ severity: 'warning', code: 'durability', message: 'Fragile. Owners will return broken units and leave poor reviews.' });
  }
  const speedParts = recipe.slot === 'cpu' || recipe.slot === 'gpu';
  if (speedParts && recipe.target >= 60 && arch.mods.performance !== undefined && arch.mods.performance < 1) {
    issues.push({ severity: 'warning', code: 'bottleneck', message: `${arch.label} limits this target. A faster architecture reaches it with less cost.` });
  }

  return { part, rndCost, defectRisk: round(1 - yieldRate, 3), pointsUsed, pointsTotal: budget.points, issues };
};

/** Human-readable headline spec for a part, e.g. "17 Wh" or "8 GB + 128 GB". */
export const describeCapacity = (capacity: PartCapacity): string | null => {
  const gb = (v: number): string => (v >= 1000 ? `${round(v / (v % 1024 === 0 ? 1024 : 1000), 1)} TB` : `${v} GB`);
  const bits: string[] = [];
  if (capacity.ramGb !== undefined) bits.push(`${capacity.ramGb} GB RAM`);
  if (capacity.storageGb !== undefined) bits.push(`${gb(capacity.storageGb)} storage`);
  if (capacity.batteryWh !== undefined) bits.push(`${capacity.batteryWh} Wh`);
  if (capacity.psuWatts !== undefined) bits.push(`${capacity.psuWatts} W supply`);
  if (capacity.coolingWatts !== undefined && capacity.coolingWatts > 0) bits.push(`${capacity.coolingWatts} W cooling`);
  return bits.length > 0 ? bits.join(', ') : null;
};

export const findPart = (state: Pick<GameState, 'parts'>, id: string | undefined): Part | undefined =>
  id === undefined ? undefined : (getCatalogPart(id) ?? state.parts.find((p) => p.id === id));

export const defaultRecipe = (category: DeviceCategory, slot: SlotId): PartRecipe => ({
  name: '',
  category,
  alsoFits: [],
  slot,
  architectureId: (ARCHITECTURES[slot][1] ?? ARCHITECTURES[slot][0])?.id ?? '',
  materialId: (materialsFor(slot)[1] ?? materialsFor(slot)[0])?.id ?? '',
  target: 45,
  rndBudget: 'lean',
  tuning: { clock: 0, yieldBias: 1, durability: 2 },
});
