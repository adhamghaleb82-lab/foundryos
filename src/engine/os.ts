import { CATEGORIES, CATEGORY_IDS } from './categories';
import { clamp, round, sum } from './math';
import type {
  DeviceCategory,
  KernelId,
  OperatingSystem,
  OsDraft,
  OsFeatureId,
  OsFeatures,
  OsThemeId,
  OsThreshold,
  Part,
} from './types';

export interface KernelSpec {
  id: KernelId;
  label: string;
  note: string;
  ramGb: number;
  storageGb: number;
  battery: number;
  performance: number;
  ux: number;
}

export const KERNELS: Record<KernelId, KernelSpec> = {
  micro: { id: 'micro', label: 'Microkernel', note: 'Smallest and most isolated. Slightly slower.', ramGb: 0.5, storageGb: 4, battery: 0.02, performance: -0.03, ux: 1 },
  hybrid: { id: 'hybrid', label: 'Hybrid kernel', note: 'Balanced footprint and speed.', ramGb: 0.8, storageGb: 7, battery: 0, performance: 0, ux: 0 },
  monolithic: { id: 'monolithic', label: 'Monolithic kernel', note: 'Fastest path to hardware. Larger and hungrier.', ramGb: 1.1, storageGb: 9, battery: -0.03, performance: 0.05, ux: 0 },
};

export interface OsFeatureSpec {
  id: OsFeatureId;
  label: string;
  gain: string;
  cost: string;
  usesPoints: boolean;
}

export const OS_FEATURES: OsFeatureSpec[] = [
  { id: 'battery', label: 'Battery optimisation', gain: 'Longer battery life', cost: 'engineering points', usesPoints: true },
  { id: 'scheduler', label: 'Gaming and compute scheduler', gain: 'Faster under load', cost: 'more heat', usesPoints: true },
  { id: 'ai', label: 'Assistant and AI layer', gain: 'Big experience boost', cost: 'RAM, storage and battery', usesPoints: true },
  { id: 'security', label: 'Security and privacy', gain: 'Trust, fewer defects', cost: 'a little speed', usesPoints: true },
  { id: 'customization', label: 'Customisation', gain: 'Better experience, designers love it', cost: 'some RAM', usesPoints: true },
  { id: 'bundledApps', label: 'Bundled partner apps', gain: 'Partner income on every sale', cost: 'RAM, battery and goodwill', usesPoints: false },
];

export const OS_THEMES: { id: OsThemeId; label: string; color: string }[] = [
  { id: 'cobalt', label: 'Cobalt', color: '#2C64E3' },
  { id: 'ember', label: 'Ember', color: '#D9542B' },
  { id: 'moss', label: 'Moss', color: '#3E8E5A' },
  { id: 'mono', label: 'Mono', color: '#5D6A73' },
  { id: 'plum', label: 'Plum', color: '#8A4BAF' },
];

export const osThemeColor = (id: OsThemeId): string =>
  OS_THEMES.find((t) => t.id === id)?.color ?? '#2C64E3';

/** Engineering points available for features. Bundled apps are free. */
export const osPointsForLevel = (level: number): number => 11 + (level - 1) * 2;

export const osPointsUsed = (features: OsFeatures): number =>
  sum(OS_FEATURES.filter((f) => f.usesPoints).map((f) => features[f.id]));

export interface OsFootprint {
  ramGb: number;
  storageGb: number;
  /** CPU score below which the OS feels slow. */
  cpu: number;
}

export const calculateOsFootprint = (
  os: Pick<OsDraft, 'kernel' | 'features'>,
  category: DeviceCategory,
): OsFootprint => {
  const k = KERNELS[os.kernel];
  const f = os.features;
  const scale = CATEGORIES[category].osScale;
  const ram = k.ramGb + f.ai * 0.35 + f.customization * 0.12 + f.security * 0.06 + f.bundledApps * 0.3 - f.battery * 0.04;
  const storage = k.storageGb + f.ai * 2.2 + f.customization * 0.8 + f.security * 0.4 + f.bundledApps * 2.5;
  return {
    ramGb: round(Math.max(0.3, ram) * scale, 2),
    storageGb: round(storage * scale, 1),
    cpu: Math.round(8 + f.ai * 5 + f.customization * 2 + f.bundledApps * 2),
  };
};

export interface OsEffects {
  /** Multipliers, 1 means neutral. */
  battery: number;
  performance: number;
  heat: number;
  defects: number;
  /** 0-100. */
  ux: number;
  /** Share of sale price paid by app partners. */
  partnerRate: number;
}

export const calculateOsEffects = (
  os: Pick<OsDraft, 'kernel' | 'features'> & { stability?: number },
): OsEffects => {
  const k = KERNELS[os.kernel];
  const f = os.features;
  const stability = os.stability ?? 90;
  return {
    battery: 1 + k.battery + f.battery * 0.045 - f.ai * 0.015 - f.bundledApps * 0.015,
    performance: 1 + k.performance + f.scheduler * 0.03 - f.security * 0.008 - f.bundledApps * 0.015,
    heat: 1 + f.scheduler * 0.02 - f.battery * 0.01,
    defects: 1 - f.security * 0.04,
    ux: Math.round(
      clamp(
        34 + k.ux + f.ai * 4 + f.customization * 3.5 + f.security * 3.5 + f.battery * 1.5 + f.scheduler * 2 - f.bundledApps * 4 + (stability - 85) * 0.35,
        0,
        100,
      ),
    ),
    partnerRate: f.bundledApps * 0.009,
  };
};

export const RAM_CHOICES: Record<DeviceCategory, number[]> = {
  watch: [0.5, 1, 1.5, 2, 4],
  phone: [2, 3, 4, 6, 8, 12, 16],
  tablet: [2, 3, 4, 6, 8, 12, 16],
  laptop: [4, 6, 8, 12, 16, 24, 32],
  pc: [4, 6, 8, 12, 16, 24, 32],
};

export const STORAGE_CHOICES: Record<DeviceCategory, number[]> = {
  watch: [4, 8, 16, 32],
  phone: [16, 32, 64, 128, 256],
  tablet: [16, 32, 64, 128, 256],
  laptop: [32, 64, 128, 256, 512],
  pc: [32, 64, 128, 256, 500],
};

const firstAtLeast = (choices: number[], value: number): number =>
  choices.find((c) => c >= value) ?? choices[choices.length - 1] ?? value;

/** Smallest published requirement that still leaves the OS room to breathe. */
export const recommendedThreshold = (
  os: Pick<OsDraft, 'kernel' | 'features'>,
  category: DeviceCategory,
): OsThreshold => {
  const need = calculateOsFootprint(os, category);
  return {
    ramGb: firstAtLeast(RAM_CHOICES[category], need.ramGb * 1.25),
    storageGb: firstAtLeast(STORAGE_CHOICES[category], need.storageGb * 1.2),
    cpu: need.cpu,
  };
};

export const recommendedThresholds = (
  os: Pick<OsDraft, 'kernel' | 'features'>,
): Record<DeviceCategory, OsThreshold> =>
  Object.fromEntries(CATEGORY_IDS.map((c) => [c, recommendedThreshold(os, c)])) as Record<DeviceCategory, OsThreshold>;

export const defaultOsDraft = (): OsDraft => {
  const kernel: KernelId = 'hybrid';
  const features: OsFeatures = { battery: 2, scheduler: 2, ai: 2, security: 2, customization: 2, bundledApps: 0 };
  return {
    name: '',
    version: '1.0',
    codename: '',
    theme: 'cobalt',
    kernel,
    targets: ['phone'],
    thresholds: recommendedThresholds({ kernel, features }),
    features,
  };
};

export type QaStatus = 'pass' | 'warning' | 'error';

export interface QaCheck {
  id: string;
  label: string;
  status: QaStatus;
  detail: string;
  /** Applying the fix returns a corrected draft. */
  fix?: { label: string; draft: OsDraft };
}

export interface QaReport {
  checks: QaCheck[];
  errors: number;
  warnings: number;
  stability: number;
  compileCost: number;
}

const VERSION_PATTERN = /^\d{1,3}(\.\d{1,3}){1,2}$/;

/** Every rule an OS must meet before it can be published. */
export const runOsQa = (
  draft: OsDraft,
  level: number,
  published: Pick<OperatingSystem, 'name' | 'version'>[],
): QaReport => {
  const checks: QaCheck[] = [];
  const { features: f } = draft;
  const name = draft.name.trim();

  const taken = published.some(
    (o) => o.name.toLowerCase() === name.toLowerCase() && o.version === draft.version.trim(),
  );
  checks.push(
    name === ''
      ? { id: 'identity', label: 'Name and version', status: 'error', detail: 'Give the system a name in step 1.' }
      : !VERSION_PATTERN.test(draft.version.trim())
        ? { id: 'identity', label: 'Name and version', status: 'error', detail: `"${draft.version}" is not a version number. Use digits and dots, such as 1.0 or 2.1.3.`, fix: { label: 'Use 1.0', draft: { ...draft, version: '1.0' } } }
        : taken
          ? { id: 'identity', label: 'Name and version', status: 'error', detail: `${name} ${draft.version} is already published.`, fix: { label: `Use ${nextVersion(draft.version, published.filter((o) => o.name.toLowerCase() === name.toLowerCase()).map((o) => o.version))}`, draft: { ...draft, version: nextVersion(draft.version, published.filter((o) => o.name.toLowerCase() === name.toLowerCase()).map((o) => o.version)) } } }
          : { id: 'identity', label: 'Name and version', status: 'pass', detail: `${name} ${draft.version}` },
  );

  checks.push(
    draft.targets.length === 0
      ? { id: 'targets', label: 'Device targets', status: 'error', detail: 'Choose at least one device class in step 2.', fix: { label: 'Target phones', draft: { ...draft, targets: ['phone'] } } }
      : { id: 'targets', label: 'Device targets', status: 'pass', detail: draft.targets.map((t) => CATEGORIES[t].plural).join(', ') },
  );

  const used = osPointsUsed(f);
  const available = osPointsForLevel(level);
  checks.push(
    used > available
      ? { id: 'points', label: 'Engineering capacity', status: 'error', detail: `Features need ${used} points. Your team has ${available}.`, fix: { label: 'Trim features to fit', draft: withThresholds({ ...draft, features: trimFeatures(f, available) }) } }
      : { id: 'points', label: 'Engineering capacity', status: 'pass', detail: `${used} of ${available} points used` },
  );

  for (const target of draft.targets) {
    const need = calculateOsFootprint(draft, target);
    const floor = draft.thresholds[target];
    const rec = recommendedThreshold(draft, target);
    const label = `${CATEGORIES[target].label} requirements`;
    const fixed: OsDraft = { ...draft, thresholds: { ...draft.thresholds, [target]: rec } };
    if (floor.ramGb < need.ramGb) {
      checks.push({ id: `floor-${target}`, label, status: 'error', detail: `The image needs ${need.ramGb} GB of RAM but you allow ${floor.ramGb} GB devices.`, fix: { label: `Require ${rec.ramGb} GB`, draft: fixed } });
    } else if (floor.storageGb < need.storageGb) {
      checks.push({ id: `floor-${target}`, label, status: 'error', detail: `The image takes ${need.storageGb} GB but you allow ${floor.storageGb} GB devices.`, fix: { label: `Require ${rec.storageGb} GB`, draft: fixed } });
    } else if (floor.cpu < need.cpu) {
      checks.push({ id: `floor-${target}`, label, status: 'warning', detail: `Feels slow below a CPU score of ${need.cpu}. You allow ${floor.cpu}.`, fix: { label: `Require ${need.cpu}`, draft: { ...draft, thresholds: { ...draft.thresholds, [target]: { ...floor, cpu: need.cpu } } } } });
    } else {
      checks.push({ id: `floor-${target}`, label, status: 'pass', detail: `Image uses ${need.ramGb} GB RAM and ${need.storageGb} GB storage` });
    }
  }

  checks.push(
    f.ai >= 3 && f.security < 2
      ? { id: 'privacy', label: 'Privacy review', status: 'warning', detail: 'A strong assistant with weak privacy controls draws complaints.', fix: { label: 'Raise security to 2', draft: withThresholds({ ...draft, features: { ...f, security: 2 } }) } }
      : { id: 'privacy', label: 'Privacy review', status: 'pass', detail: 'Assistant and privacy levels match' },
  );
  checks.push(
    f.scheduler >= 4 && f.battery >= 4
      ? { id: 'governor', label: 'Power governor', status: 'warning', detail: 'The compute scheduler and battery saver fight for control.', fix: { label: 'Lower scheduler to 3', draft: { ...draft, features: { ...f, scheduler: 3 } } } }
      : { id: 'governor', label: 'Power governor', status: 'pass', detail: 'No conflicting power policies' },
  );
  checks.push(
    f.bundledApps >= 3
      ? { id: 'bloat', label: 'Bundled apps', status: 'warning', detail: 'Reviewers will call this bloated.', fix: { label: 'Cut to 2', draft: withThresholds({ ...draft, features: { ...f, bundledApps: 2 } }) } }
      : { id: 'bloat', label: 'Bundled apps', status: 'pass', detail: f.bundledApps === 0 ? 'None' : `Level ${f.bundledApps}, within reason` },
  );

  const errors = checks.filter((c) => c.status === 'error').length;
  const warnings = checks.filter((c) => c.status === 'warning').length;
  const stability = Math.round(clamp(99 - warnings * 11 - used * 0.35 - draft.targets.length * 0.8, 30, 99));
  const compileCost = 1500 + used * 160 + draft.targets.length * 450;
  return { checks, errors, warnings, stability, compileCost };
};

/** Keep requirements at least as high as the image needs after a feature change. */
export const withThresholds = (draft: OsDraft): OsDraft => {
  const rec = recommendedThresholds(draft);
  const thresholds = { ...draft.thresholds };
  for (const c of CATEGORY_IDS) {
    const need = calculateOsFootprint(draft, c);
    const now = thresholds[c];
    thresholds[c] = {
      ramGb: now.ramGb < need.ramGb ? rec[c].ramGb : now.ramGb,
      storageGb: now.storageGb < need.storageGb ? rec[c].storageGb : now.storageGb,
      cpu: Math.max(now.cpu, need.cpu),
    };
  }
  return { ...draft, thresholds };
};

const trimFeatures = (features: OsFeatures, points: number): OsFeatures => {
  const next = { ...features };
  while (osPointsUsed(next) > points) {
    const top = OS_FEATURES.filter((s) => s.usesPoints).sort((a, b) => next[b.id] - next[a.id])[0];
    if (!top || next[top.id] === 0) break;
    next[top.id] -= 1;
  }
  return next;
};

/** Bump the last number until the version is unused. */
export const nextVersion = (version: string, taken: string[]): string => {
  const parts = VERSION_PATTERN.test(version) ? version.split('.').map(Number) : [1, 0];
  const last = parts.length - 1;
  let candidate = parts.join('.');
  while (taken.includes(candidate) || candidate === version) {
    parts[last] = (parts[last] ?? 0) + 1;
    candidate = parts.join('.');
  }
  return candidate;
};

export interface OsCompatibility {
  /** "unknown" means parts that decide the answer are not chosen yet. */
  status: 'compatible' | 'incompatible' | 'unknown';
  /** 0-100. */
  score: number;
  reasons: string[];
  ramNeededGb: number;
  ramTotalGb: number;
  /** RAM left for apps once the system is running. */
  ramFreeGb: number;
  storageNeededGb: number;
  storageTotalGb: number;
  storageFreeGb: number;
  cpuFloor: number;
  cpuScore: number;
}

export const checkOsCompatibility = (
  os: OperatingSystem,
  category: DeviceCategory,
  parts: Part[],
): OsCompatibility => {
  const need = calculateOsFootprint(os, category);
  const floor = os.thresholds[category];
  const ramNeededGb = Math.max(floor.ramGb, need.ramGb);
  const storageNeededGb = Math.max(floor.storageGb, need.storageGb);
  const ramTotalGb = sum(parts.map((p) => p.capacity.ramGb ?? 0));
  const storageTotalGb = sum(parts.map((p) => p.capacity.storageGb ?? 0));
  const cpu = parts.find((p) => p.slot === 'cpu');
  const cpuScore = cpu?.performance ?? 0;
  const ramFreeGb = Math.round(Math.max(0, ramTotalGb - need.ramGb) * 10) / 10;
  const storageFreeGb = Math.round(Math.max(0, storageTotalGb - need.storageGb));
  const base = { ramNeededGb, ramTotalGb, ramFreeGb, storageNeededGb, storageTotalGb, storageFreeGb, cpuFloor: floor.cpu, cpuScore };
  const label = CATEGORIES[category].label;

  if (!os.targets.includes(category)) {
    return { ...base, status: 'incompatible', score: 0, reasons: [`${os.name} ${os.version} was not built for ${CATEGORIES[category].plural.toLowerCase()}. Publish a version that targets ${label}.`] };
  }

  const reasons: string[] = [];
  const hasMemory = parts.some((p) => p.capacity.ramGb !== undefined);
  const hasStorage = parts.some((p) => p.capacity.storageGb !== undefined);
  if (hasMemory && ramTotalGb < ramNeededGb) reasons.push(`Needs ${ramNeededGb} GB of RAM. This build has ${ramTotalGb} GB.`);
  if (hasStorage && storageTotalGb < storageNeededGb) reasons.push(`Needs ${storageNeededGb} GB of storage. This build has ${storageTotalGb} GB.`);
  if (cpu && cpuScore < floor.cpu) reasons.push(`Needs a CPU score of ${floor.cpu}. This one scores ${cpuScore}.`);
  if (reasons.length > 0) return { ...base, status: 'incompatible', score: 0, reasons };

  if (!hasMemory || !hasStorage || !cpu) {
    return { ...base, status: 'unknown', score: 0, reasons: ['Choose the processor and memory first to check this system.'] };
  }

  const ramRoom = clamp((ramTotalGb - need.ramGb) / Math.max(0.1, need.ramGb), 0, 1);
  const storageRoom = clamp((storageTotalGb - need.storageGb) / Math.max(1, need.storageGb * 2), 0, 1);
  const cpuRoom = clamp((cpuScore - need.cpu) / 40, 0, 1);
  const score = Math.round(40 + ramRoom * 28 + storageRoom * 12 + cpuRoom * 20);
  return { ...base, status: 'compatible', score, reasons: [] };
};
