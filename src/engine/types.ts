/** Every shape the game persists or passes between modules. No logic lives here. */

export type DeviceCategory = 'phone' | 'tablet' | 'watch' | 'laptop' | 'pc';

export type SlotId =
  | 'cpu'
  | 'gpu'
  | 'display'
  | 'battery'
  | 'camera'
  | 'stylusAudio'
  | 'sensors'
  | 'memory'
  | 'ram'
  | 'storage'
  | 'motherboard'
  | 'psu'
  | 'cooling'
  | 'chassis';

export type Tier = 'budget' | 'midrange' | 'flagship' | 'pro';

/** Physical capacities a part can contribute. Absent means "does not contribute". */
export interface PartCapacity {
  ramGb?: number;
  storageGb?: number;
  batteryWh?: number;
  psuWatts?: number;
  coolingWatts?: number;
}

export interface Part {
  id: string;
  name: string;
  slot: SlotId;
  categories: DeviceCategory[];
  tier: Tier;
  origin: 'catalog' | 'custom';
  /** Unit cost in USD. */
  cost: number;
  /** Peak draw in watts. */
  power: number;
  /** Heat released at sustained load, in watts. */
  heat: number;
  /** 0-100, relative to other parts for the same slot and category. */
  performance: number;
  /** Fraction of units that pass inspection, 0-1. */
  yield: number;
  /** 0-100. */
  durability: number;
  capacity: PartCapacity;
  /** Company level needed to buy this part. */
  minLevel: number;
  recipe?: PartRecipe;
  createdDay?: number;
}

export type RndBudgetId = 'lean' | 'standard' | 'deep';

export interface PartTuning {
  /** -5 favours efficiency, +5 favours clock speed / peak output. */
  clock: number;
  /** -5 favours low cost, +5 favours yield. */
  yieldBias: number;
  /** 0-10 points spent on durability. */
  durability: number;
}

export interface PartRecipe {
  name: string;
  category: DeviceCategory;
  alsoFits: DeviceCategory[];
  slot: SlotId;
  architectureId: string;
  materialId: string;
  /** 0-100 position between the budget and pro reference designs. */
  target: number;
  rndBudget: RndBudgetId;
  tuning: PartTuning;
}

export type KernelId = 'micro' | 'hybrid' | 'monolithic';
export type OsThemeId = 'cobalt' | 'ember' | 'moss' | 'mono' | 'plum';

export type OsFeatureId =
  | 'battery'
  | 'scheduler'
  | 'ai'
  | 'security'
  | 'customization'
  | 'bundledApps';

/** Each feature is 0-5. */
export type OsFeatures = Record<OsFeatureId, number>;

export interface OsThreshold {
  ramGb: number;
  storageGb: number;
  /** Minimum CPU performance score, 0-100. */
  cpu: number;
}

export interface OsDraft {
  name: string;
  version: string;
  codename: string;
  theme: OsThemeId;
  kernel: KernelId;
  targets: DeviceCategory[];
  thresholds: Record<DeviceCategory, OsThreshold>;
  features: OsFeatures;
}

export interface OperatingSystem extends OsDraft {
  id: string;
  /** 0-100, set at compile time from the QA result. */
  stability: number;
  publishedDay: number;
  archived: boolean;
}

export type DeviceStatus = 'draft' | 'active' | 'discontinued';
export type FinishId = 'graphite' | 'silver' | 'cobalt' | 'ember' | 'moss' | 'sand';

export type DeviceParts = Partial<Record<SlotId, string>>;

/** What the assembly bench edits. */
export interface DeviceBuild {
  name: string;
  category: DeviceCategory;
  parts: DeviceParts;
  osId: string | null;
  price: number;
  portfolioId: string;
  finish: FinishId;
}

export interface Device extends DeviceBuild {
  id: string;
  status: DeviceStatus;
  stock: number;
  unitsBuilt: number;
  unitsSold: number;
  revenue: number;
  ratingSum: number;
  ratingCount: number;
  createdDay: number;
}

export interface Portfolio {
  id: string;
  name: string;
  tagline: string;
  archived: boolean;
  featured: boolean;
  createdDay: number;
}

export type FixtureKind =
  | 'table'
  | 'pedestal'
  | 'kiosk'
  | 'bench'
  | 'stool'
  | 'lamp'
  | 'tracklight'
  | 'fern'
  | 'palm'
  | 'checkout'
  | 'sign'
  | 'neon'
  | 'poster'
  | 'shelf'
  | 'clock';

export interface Fixture {
  id: string;
  kind: FixtureKind;
  x: number;
  y: number;
  /** Floor items: 0 = wide along x, 1 = wide along y. Wall items: 0 = back-right wall, 1 = back-left wall. */
  rot: 0 | 1;
  /** One entry per display stand on the fixture. */
  deviceIds: (string | null)[];
}

export type FloorStyle = 'concrete' | 'oak' | 'terrazzo';
export type WallStyle = 'chalk' | 'sage' | 'graphite';

export interface Room {
  tier: number;
  floor: FloorStyle;
  wall: WallStyle;
}

export type PersonaId =
  | 'student'
  | 'gamer'
  | 'designer'
  | 'commuter'
  | 'enthusiast'
  | 'minimalist';

export type ReviewReason =
  | 'purchase'
  | 'defect'
  | 'price'
  | 'quality'
  | 'no_category'
  | 'sold_out'
  | 'empty_store'
  | 'queue';

export interface Review {
  id: string;
  day: number;
  persona: PersonaId;
  deviceId: string | null;
  deviceName: string | null;
  rating: 1 | 2 | 3 | 4 | 5;
  reason: ReviewReason;
  text: string;
}

export type LedgerKind =
  | 'sale'
  | 'manufacture'
  | 'rnd'
  | 'os'
  | 'store'
  | 'rent'
  | 'refund'
  | 'loan'
  | 'salvage';

export interface LedgerEntry {
  id: string;
  day: number;
  minute: number;
  kind: LedgerKind;
  label: string;
  /** Positive is money in, negative is money out. USD. */
  amount: number;
  deviceId?: string;
}

export interface DayRecord {
  day: number;
  revenue: number;
  spending: number;
  units: number;
  visitors: number;
  closingCash: number;
}

export interface PendingReturn {
  deviceId: string;
  price: number;
  persona: PersonaId;
}

export type ThemePref = 'light' | 'dark' | 'system';
export type CurrencyId = 'USD' | 'EUR' | 'GBP' | 'EGP';
export type UnitSystem = 'metric' | 'imperial';
export type GameSpeed = 0 | 1 | 2;

export interface Settings {
  theme: ThemePref;
  currency: CurrencyId;
  units: UnitSystem;
}

export interface GameState {
  schemaVersion: number;
  companyName: string;
  founded: boolean;
  cash: number;
  reputation: number;
  level: number;
  lifetimeRevenue: number;
  loanBalance: number;
  clock: { day: number; minute: number };
  speed: GameSpeed;
  nextId: number;
  parts: Part[];
  systems: OperatingSystem[];
  devices: Device[];
  portfolios: Portfolio[];
  activePortfolioId: string;
  fixtures: Fixture[];
  room: Room;
  reviews: Review[];
  ledger: LedgerEntry[];
  history: DayRecord[];
  /** Faulty units already sold. Owners bring them back at the end of the day. */
  pendingReturns: PendingReturn[];
  today: { revenue: number; spending: number; units: number; visitors: number };
  /** The build currently open on the assembly bench, so a reload never loses it. */
  bench: { build: DeviceBuild; editingId: string | null };
  settings: Settings;
}

export interface Issue {
  severity: 'error' | 'warning';
  /** Stable identifier so the UI can attach a fix. */
  code: string;
  message: string;
  slot?: SlotId;
}
