import { CATEGORIES, slotLabel, type SubScoreId } from './categories';
import { clamp, round, sum } from './math';
import { calculateOsEffects, calculateOsFootprint, checkOsCompatibility, type OsCompatibility } from './os';
import { findPart } from './parts';
import type {
  Device,
  DeviceBuild,
  DeviceCategory,
  GameState,
  Issue,
  OperatingSystem,
  Part,
  SlotId,
} from './types';

export interface DeviceStats {
  /** True when every slot is filled. */
  complete: boolean;
  /** Parts plus assembly, before scrap. USD. */
  billOfMaterials: number;
  /** What one sellable unit costs once failed units are scrapped. USD. */
  unitCost: number;
  /** Share of units that fail final inspection, 0-1. */
  defectRate: number;
  /** Share of sold units that come back, 0-1. */
  returnRate: number;
  peakPower: number;
  powerLimit: number;
  powerRatio: number;
  heat: number;
  coolingCapacity: number;
  thermalRatio: number;
  surfaceTempC: number;
  batteryHours: number | null;
  weightGrams: number;
  ramGb: number;
  storageGb: number;
  scores: Record<SubScoreId, number>;
  overall: number;
  /** What the market thinks a fair price is. USD. */
  marketValue: number;
  /** Partner income per sale as a share of price. */
  partnerRate: number;
}

const VALUE_GROWTH = 0.043;

export const calculateMarketValue = (category: DeviceCategory, score: number): number =>
  CATEGORIES[category].valueAt45 * Math.exp(VALUE_GROWTH * (score - 45));

/** Price that ends in 9 and sits at market value. */
export const suggestPrice = (stats: Pick<DeviceStats, 'marketValue' | 'unitCost'>): number => {
  const target = Math.max(stats.marketValue, stats.unitCost * 1.15);
  const step = target < 200 ? 10 : target < 1000 ? 10 : 50;
  return Math.max(9, Math.round(target / step) * step - 1);
};

const scoreThermals = (ratio: number): number => {
  if (ratio <= 0.6) return 100;
  if (ratio <= 1) return 100 - ((ratio - 0.6) / 0.4) * 42;
  return clamp(58 - ((ratio - 1) / 0.3) * 48, 0, 58);
};

const mixScore = (parts: Map<SlotId, Part>, mix: Partial<Record<SlotId, number>>): number =>
  sum(Object.entries(mix).map(([slot, w]) => (parts.get(slot as SlotId)?.performance ?? 0) * w));

/** The single source of truth for what a device does and costs. */
export const calculateDeviceStats = (
  category: DeviceCategory,
  parts: Part[],
  os: OperatingSystem | null,
): DeviceStats => {
  const spec = CATEGORIES[category];
  const bySlot = new Map(parts.map((p) => [p.slot, p]));
  const complete = spec.slots.every((s) => bySlot.has(s.id));
  const fx = os ? calculateOsEffects(os) : null;

  const billOfMaterials = spec.baseCost + sum(parts.map((p) => p.cost));
  const passRate = parts.reduce((acc, p) => acc * (1 - (1 - p.yield) * 0.25), 1);
  const defectRate = clamp(1 - passRate, 0, 0.6);
  const unitCost = billOfMaterials / (1 - defectRate);

  const peakPower = sum(parts.map((p) => p.power));
  const psuWatts = sum(parts.map((p) => p.capacity.psuWatts ?? 0));
  const powerLimit = spec.powerLimit ?? psuWatts * 0.9;
  const powerRatio = powerLimit > 0 ? peakPower / powerLimit : 0;

  const heat = sum(parts.map((p) => p.heat)) * (fx?.heat ?? 1);
  const coolingCapacity = spec.passiveCooling + sum(parts.map((p) => p.capacity.coolingWatts ?? 0));
  const thermalRatio = heat / coolingCapacity;
  const throttle = thermalRatio > 1 ? 1 / thermalRatio : 1;
  const surfaceTempC = category === 'pc' ? 32 + thermalRatio * 46 : 25 + thermalRatio * 19;

  const batteryWh = sum(parts.map((p) => p.capacity.batteryWh ?? 0));
  // Discrete GPUs sleep most of the day, so they count for less in everyday draw.
  const everydayDraw = sum(parts.map((p) => p.power * (p.slot === 'gpu' ? 0.45 : 1))) * spec.duty;
  const batteryHours =
    spec.targetHours === null || batteryWh === 0 || everydayDraw === 0
      ? null
      : (batteryWh * 0.92 * (fx?.battery ?? 1)) / everydayDraw;

  const ramGb = sum(parts.map((p) => p.capacity.ramGb ?? 0));
  const storageGb = sum(parts.map((p) => p.capacity.storageGb ?? 0));
  const memoryPressure =
    os && ramGb > 0 ? clamp((calculateOsFootprint(os, category).ramGb / ramGb - 0.6) / 0.4, 0, 1) : 0;

  const chassis = bySlot.get('chassis');
  const averageDurability = parts.length > 0 ? sum(parts.map((p) => p.durability)) / parts.length : 0;

  const scores: Record<SubScoreId, number> = {
    performance: clamp(mixScore(bySlot, spec.performanceMix) * (fx?.performance ?? 1) * throttle * (1 - memoryPressure * 0.2), 0, 100),
    media: clamp(mixScore(bySlot, spec.mediaMix), 0, 100),
    endurance:
      spec.targetHours === null
        ? psuWatts > 0
          ? clamp(100 - Math.max(0, powerRatio - 0.45) * 100, 0, 100)
          : 0
        : clamp(((batteryHours ?? 0) / spec.targetHours) * 70, 0, 100),
    build: chassis ? clamp(chassis.performance * 0.6 + averageDurability * 0.4, 0, 100) : 0,
    thermal: parts.length > 0 ? scoreThermals(thermalRatio) : 0,
    software: fx ? clamp(fx.ux - memoryPressure * 18, 0, 100) : 0,
  };
  for (const key of Object.keys(scores) as SubScoreId[]) scores[key] = Math.round(scores[key]);

  const overall = Math.round(
    sum((Object.keys(scores) as SubScoreId[]).map((key) => scores[key] * spec.weights[key])),
  );
  const returnRate = clamp(defectRate * 0.35 * (1.4 - averageDurability / 100) * (fx?.defects ?? 1), 0, 0.4);

  return {
    complete,
    billOfMaterials: round(billOfMaterials, 2),
    unitCost: round(unitCost, 2),
    defectRate: round(defectRate, 4),
    returnRate: round(returnRate, 4),
    peakPower: round(peakPower, 3),
    powerLimit: round(powerLimit, 2),
    powerRatio,
    heat: round(heat, 3),
    coolingCapacity: round(coolingCapacity, 2),
    thermalRatio,
    surfaceTempC: round(surfaceTempC, 1),
    batteryHours: batteryHours === null ? null : round(batteryHours, 1),
    weightGrams: Math.round(
      spec.bodyGrams + batteryWh * (category === 'watch' ? 5 : 4.1) + sum(parts.map((p) => (p.slot === 'cooling' ? (p.capacity.coolingWatts ?? 0) * 3 : 0))) + (chassis?.performance ?? 0) * spec.bodyGrams * 0.002,
    ),
    ramGb,
    storageGb,
    scores,
    overall,
    marketValue: round(calculateMarketValue(category, overall), 2),
    partnerRate: fx?.partnerRate ?? 0,
  };
};

type Library = Pick<GameState, 'parts' | 'systems'>;

export const resolveParts = (build: Pick<DeviceBuild, 'parts'>, library: Pick<Library, 'parts'>): Part[] =>
  Object.values(build.parts)
    .map((id) => findPart(library, id))
    .filter((p): p is Part => p !== undefined);

export const resolveOs = (build: Pick<DeviceBuild, 'osId'>, library: Pick<Library, 'systems'>): OperatingSystem | null =>
  library.systems.find((o) => o.id === build.osId) ?? null;

export const statsForBuild = (build: DeviceBuild, library: Library): DeviceStats =>
  calculateDeviceStats(build.category, resolveParts(build, library), resolveOs(build, library));

/** Problems with the hardware alone. Used while parts are still being chosen. */
export const validateHardware = (build: DeviceBuild, library: Library, level: number): Issue[] => {
  const issues: Issue[] = [];
  const spec = CATEGORIES[build.category];
  const parts = resolveParts(build, library);
  const bySlot = new Map(parts.map((p) => [p.slot, p]));

  for (const slot of spec.slots) {
    const part = bySlot.get(slot.id);
    if (!part) {
      issues.push({ severity: 'error', code: 'missing-slot', slot: slot.id, message: `${slot.label} is empty. Choose a part.` });
    } else if (!part.categories.includes(build.category)) {
      issues.push({ severity: 'error', code: 'wrong-category', slot: slot.id, message: `${part.name} does not fit a ${spec.label.toLowerCase()}.` });
    } else if (part.minLevel > level) {
      issues.push({ severity: 'error', code: 'part-level', slot: slot.id, message: `${part.name} unlocks at company level ${part.minLevel}.` });
    }
  }

  const stats = calculateDeviceStats(build.category, parts, resolveOs(build, library));
  const hasSupply = spec.powerLimit !== null || bySlot.has('psu');
  if (hasSupply && stats.powerRatio > 1) {
    issues.push({ severity: 'error', code: 'power', message: `Draws ${round(stats.peakPower, 2)} W at peak but only ${round(stats.powerLimit, 2)} W is available. ${spec.powerLimit === null ? 'Fit a larger power supply.' : 'Choose parts that draw less.'}` });
  } else if (hasSupply && stats.powerRatio > 0.9) {
    issues.push({ severity: 'warning', code: 'power', message: `Peak draw uses ${Math.round(stats.powerRatio * 100)}% of the power budget.` });
  }

  const coolingReady = !spec.slots.some((s) => s.id === 'cooling') || bySlot.has('cooling');
  if (coolingReady && stats.thermalRatio > 1.25) {
    issues.push({ severity: 'error', code: 'thermal', message: `Overheats: ${round(stats.heat, 2)} W of heat against ${round(stats.coolingCapacity, 2)} W of cooling. Improve cooling or choose a cooler processor.` });
  } else if (coolingReady && stats.thermalRatio > 1) {
    issues.push({ severity: 'warning', code: 'thermal', message: `Throttles under load. Heat is ${Math.round((stats.thermalRatio - 1) * 100)}% above what the cooling can shed.` });
  }

  const cpu = bySlot.get('cpu');
  const gpu = bySlot.get('gpu');
  if (cpu && gpu && Math.abs(cpu.performance - gpu.performance) > 32) {
    const slow = cpu.performance < gpu.performance ? 'cpu' : 'gpu';
    issues.push({ severity: 'warning', code: 'bottleneck', slot: slow, message: `The ${slotLabel(build.category, slow)} holds the ${slow === 'cpu' ? 'GPU' : 'CPU'} back. Match their tiers for better value.` });
  }
  const memory = bySlot.get('memory') ?? bySlot.get('ram');
  if (cpu && memory && cpu.performance - memory.performance > 38) {
    issues.push({ severity: 'warning', code: 'bottleneck', slot: memory.slot, message: 'Memory is slow for this processor.' });
  }
  if (stats.complete && spec.targetHours !== null && (stats.batteryHours ?? 0) < spec.targetHours * 0.65) {
    issues.push({ severity: 'warning', code: 'battery', slot: 'battery', message: `Lasts ${stats.batteryHours} hours. Shoppers expect about ${spec.targetHours}.` });
  }
  return issues;
};

/** Everything that stands between a build and the shop floor. */
export const validateDevice = (
  build: DeviceBuild,
  state: Pick<GameState, 'parts' | 'systems' | 'devices' | 'level'>,
  editingId: string | null = null,
): Issue[] => {
  const issues = validateHardware(build, state, state.level);
  const parts = resolveParts(build, state);
  const os = resolveOs(build, state);

  if (!os) {
    issues.push({ severity: 'error', code: 'no-os', message: 'No operating system is flashed.' });
  } else {
    const compat = checkOsCompatibility(os, build.category, parts);
    if (compat.status === 'incompatible') {
      for (const reason of compat.reasons) issues.push({ severity: 'error', code: 'os', message: reason });
    }
  }

  const name = build.name.trim();
  if (name === '') {
    issues.push({ severity: 'error', code: 'name', message: 'Name the device.' });
  } else if (
    state.devices.some(
      (d) => d.id !== editingId && d.status !== 'discontinued' && d.name.trim().toLowerCase() === name.toLowerCase(),
    )
  ) {
    issues.push({ severity: 'error', code: 'name-taken', message: `Another device is already called ${name}.` });
  }

  const stats = calculateDeviceStats(build.category, parts, os);
  if (!Number.isFinite(build.price) || build.price <= 0) {
    issues.push({ severity: 'error', code: 'price', message: 'Set a price above zero.' });
  } else if (stats.complete && build.price < stats.unitCost) {
    issues.push({ severity: 'warning', code: 'price-loss', message: 'The price is below what a unit costs to build. Every sale loses money.' });
  } else if (stats.complete && os && build.price > stats.marketValue * 1.3) {
    issues.push({ severity: 'warning', code: 'price-high', message: 'Priced well above market value. Most shoppers will walk away.' });
  }
  return issues;
};

export interface BootTest {
  bootSeconds: number;
  thermalScore: number;
  uxRating: number;
  compatibility: OsCompatibility;
  verdict: string;
}

const BASE_BOOT: Record<DeviceCategory, number> = { phone: 12, tablet: 13, watch: 15, laptop: 10, pc: 9 };

/** Null until the build has enough parts to power on. */
export const runBootTest = (build: DeviceBuild, library: Library): BootTest | null => {
  const os = resolveOs(build, library);
  if (!os) return null;
  const parts = resolveParts(build, library);
  const compatibility = checkOsCompatibility(os, build.category, parts);
  if (compatibility.status !== 'compatible') return null;
  const stats = calculateDeviceStats(build.category, parts, os);
  const load = calculateOsFootprint(os, build.category).ramGb / Math.max(0.1, stats.ramGb);
  const cpu = compatibility.cpuScore;
  const bootSeconds = round(BASE_BOOT[build.category] * (1.45 - (cpu / 100) * 0.95) * (1 + load * 0.5) * (1.9 - os.stability / 100), 1);
  const uxRating = Math.round(clamp(stats.scores.software * 0.7 + compatibility.score * 0.3 - Math.max(0, bootSeconds - 14), 0, 100));
  const verdict =
    uxRating >= 75 ? 'Smooth. Ready to sell.' : uxRating >= 55 ? 'Good. A little more headroom would help.' : 'Usable, but shoppers will notice the lag.';
  return { bootSeconds, thermalScore: stats.scores.thermal, uxRating, compatibility, verdict };
};

export const averageRating = (device: Pick<Device, 'ratingSum' | 'ratingCount'>): number | null =>
  device.ratingCount > 0 ? device.ratingSum / device.ratingCount : null;
