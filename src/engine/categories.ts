import type { DeviceCategory, SlotId, Tier } from './types';

export interface SlotSpec {
  id: SlotId;
  label: string;
  /** One line that tells the player what this slot decides. */
  hint: string;
}

export type SubScoreId = 'performance' | 'media' | 'endurance' | 'build' | 'thermal' | 'software';

export interface CategorySpec {
  id: DeviceCategory;
  label: string;
  plural: string;
  slots: SlotSpec[];
  /** Assembly, packaging and test cost per unit, USD. */
  baseCost: number;
  /** Heat the body can shed with no dedicated cooling, watts. */
  passiveCooling: number;
  /** Peak board power the form factor can deliver, watts. Null when a PSU decides it. */
  powerLimit: number | null;
  /** Average draw as a share of peak draw. */
  duty: number;
  /** Battery life that counts as good, hours. Null for mains-powered devices. */
  targetHours: number | null;
  /** Market value of a device with an overall score of 45, USD. */
  valueAt45: number;
  /** Body weight before battery and cooling, grams. */
  bodyGrams: number;
  /** How the overall score is composed. Sums to 1. */
  weights: Record<SubScoreId, number>;
  /** Which slots make up "performance" and "media", with weights. */
  performanceMix: Partial<Record<SlotId, number>>;
  mediaMix: Partial<Record<SlotId, number>>;
  /** Scale of OS memory and storage footprint on this class. */
  osScale: number;
}

export const CATEGORY_IDS: readonly DeviceCategory[] = ['phone', 'tablet', 'watch', 'laptop', 'pc'];
export const TIERS: readonly Tier[] = ['budget', 'midrange', 'flagship', 'pro'];

export const TIER_LABEL: Record<Tier, string> = {
  budget: 'Budget',
  midrange: 'Midrange',
  flagship: 'Flagship',
  pro: 'Pro',
};

export const CATEGORIES: Record<DeviceCategory, CategorySpec> = {
  phone: {
    id: 'phone',
    label: 'Phone',
    plural: 'Phones',
    slots: [
      { id: 'cpu', label: 'SoC', hint: 'Sets speed. The largest source of heat.' },
      { id: 'display', label: 'Display', hint: 'What shoppers notice first.' },
      { id: 'battery', label: 'Battery', hint: 'More watt-hours, longer days, more weight.' },
      { id: 'camera', label: 'Camera module', hint: 'Half of the media score.' },
      { id: 'memory', label: 'Memory and storage', hint: 'Decides which operating systems fit.' },
      { id: 'chassis', label: 'Chassis', hint: 'Feel, durability and some cooling.' },
    ],
    baseCost: 22,
    passiveCooling: 5.5,
    powerLimit: 9,
    duty: 0.2,
    targetHours: 16,
    valueAt45: 205,
    bodyGrams: 118,
    weights: { performance: 0.24, media: 0.3, endurance: 0.14, build: 0.14, thermal: 0.04, software: 0.14 },
    performanceMix: { cpu: 0.75, memory: 0.25 },
    mediaMix: { display: 0.5, camera: 0.5 },
    osScale: 1,
  },
  tablet: {
    id: 'tablet',
    label: 'Tablet',
    plural: 'Tablets',
    slots: [
      { id: 'cpu', label: 'SoC', hint: 'Sets speed. The larger body sheds more heat than a phone.' },
      { id: 'display', label: 'Display', hint: 'The main reason to buy a tablet, and the main power draw.' },
      { id: 'battery', label: 'Battery', hint: 'Feeds a large panel, so size it generously.' },
      { id: 'stylusAudio', label: 'Stylus and audio', hint: 'Designers look here first.' },
      { id: 'memory', label: 'Memory and storage', hint: 'Decides which operating systems fit.' },
      { id: 'chassis', label: 'Chassis', hint: 'Rigidity, feel and heat spreading.' },
    ],
    baseCost: 30,
    passiveCooling: 8,
    powerLimit: 15,
    duty: 0.28,
    targetHours: 11,
    valueAt45: 225,
    bodyGrams: 290,
    weights: { performance: 0.24, media: 0.32, endurance: 0.13, build: 0.12, thermal: 0.04, software: 0.15 },
    performanceMix: { cpu: 0.75, memory: 0.25 },
    mediaMix: { display: 0.62, stylusAudio: 0.38 },
    osScale: 1.1,
  },
  watch: {
    id: 'watch',
    label: 'Watch',
    plural: 'Watches',
    slots: [
      { id: 'cpu', label: 'SiP', hint: 'A whole computer in one package. Milliwatts matter.' },
      { id: 'display', label: 'Micro-OLED display', hint: 'Brightness outdoors and always-on draw.' },
      { id: 'battery', label: 'Compact battery', hint: 'Every tenth of a watt-hour shows.' },
      { id: 'sensors', label: 'Sensor array', hint: 'Health and motion tracking.' },
      { id: 'memory', label: 'Memory and storage', hint: 'Small, so the OS has to be lean.' },
      { id: 'chassis', label: 'Case', hint: 'It is jewellery. Material counts.' },
    ],
    baseCost: 14,
    passiveCooling: 0.42,
    powerLimit: 0.85,
    duty: 0.075,
    targetHours: 32,
    valueAt45: 100,
    bodyGrams: 22,
    weights: { performance: 0.16, media: 0.3, endurance: 0.18, build: 0.2, thermal: 0.03, software: 0.13 },
    performanceMix: { cpu: 0.75, memory: 0.25 },
    mediaMix: { display: 0.45, sensors: 0.55 },
    osScale: 0.22,
  },
  laptop: {
    id: 'laptop',
    label: 'Laptop',
    plural: 'Laptops',
    slots: [
      { id: 'cpu', label: 'CPU', hint: 'Everyday speed. Pair it with enough cooling.' },
      { id: 'gpu', label: 'GPU or integrated', hint: 'Integrated runs cool. Discrete wins gamers.' },
      { id: 'display', label: 'Display', hint: 'Resolution, refresh rate and colour.' },
      { id: 'battery', label: 'Battery', hint: 'Airlines cap it at 100 Wh.' },
      { id: 'cooling', label: 'Cooling', hint: 'Must exceed the combined CPU and GPU heat.' },
      { id: 'memory', label: 'Memory and storage', hint: 'Headroom for the OS and its apps.' },
      { id: 'chassis', label: 'Chassis', hint: 'Rigidity, feel and some cooling.' },
    ],
    baseCost: 60,
    passiveCooling: 8,
    powerLimit: 120,
    duty: 0.13,
    targetHours: 9.5,
    valueAt45: 470,
    bodyGrams: 860,
    weights: { performance: 0.34, media: 0.18, endurance: 0.13, build: 0.13, thermal: 0.07, software: 0.15 },
    performanceMix: { cpu: 0.42, gpu: 0.36, memory: 0.22 },
    mediaMix: { display: 1 },
    osScale: 1.9,
  },
  pc: {
    id: 'pc',
    label: 'PC',
    plural: 'PCs',
    slots: [
      { id: 'cpu', label: 'CPU', hint: 'Compute speed. Check the cooler rating.' },
      { id: 'gpu', label: 'GPU', hint: 'The part gamers pay for, and the biggest draw.' },
      { id: 'motherboard', label: 'Motherboard', hint: 'Expansion and power delivery quality.' },
      { id: 'ram', label: 'RAM', hint: 'Headroom for the OS and games.' },
      { id: 'storage', label: 'Storage', hint: 'Capacity and load times.' },
      { id: 'psu', label: 'Power supply', hint: 'Must cover peak draw with margin.' },
      { id: 'cooling', label: 'Cooling', hint: 'Must exceed total heat.' },
      { id: 'chassis', label: 'Case', hint: 'Airflow and looks.' },
    ],
    baseCost: 45,
    passiveCooling: 25,
    powerLimit: null,
    duty: 0.35,
    targetHours: null,
    valueAt45: 680,
    bodyGrams: 7400,
    weights: { performance: 0.5, media: 0.1, endurance: 0.08, build: 0.12, thermal: 0.08, software: 0.12 },
    performanceMix: { cpu: 0.36, gpu: 0.46, ram: 0.18 },
    mediaMix: { motherboard: 0.5, storage: 0.5 },
    osScale: 2.1,
  },
};

export const slotsFor = (category: DeviceCategory): SlotSpec[] => CATEGORIES[category].slots;

export const slotLabel = (category: DeviceCategory, slot: SlotId): string =>
  CATEGORIES[category].slots.find((s) => s.id === slot)?.label ?? slot;

/** Names of the sub-scores as the player reads them. They differ slightly per class. */
export const subScoreLabel = (category: DeviceCategory, id: SubScoreId): string => {
  switch (id) {
    case 'performance':
      return 'Performance';
    case 'media':
      return category === 'phone'
        ? 'Display and camera'
        : category === 'tablet'
          ? 'Display and stylus'
          : category === 'watch'
            ? 'Display and sensors'
            : category === 'laptop'
              ? 'Display'
              : 'Expansion and storage';
    case 'endurance':
      return category === 'pc' ? 'Power headroom' : 'Battery life';
    case 'build':
      return 'Build quality';
    case 'thermal':
      return 'Thermals';
    case 'software':
      return 'Software';
  }
};
