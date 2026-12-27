import { CATEGORY_IDS, TIERS } from './categories';
import type { DeviceCategory, Part, PartCapacity, SlotId, Tier } from './types';

/**
 * Stock parts. One row per tier, budget to pro:
 * [name, cost, power W, heat W, performance, yield, durability, capacity]
 */
type Row = readonly [string, number, number, number, number, number, number, PartCapacity?];
type Rows = readonly [Row, Row, Row, Row];

const PHONE = {
  cpu: [
    ['Ember E1', 18, 2.2, 1.9, 30, 0.97, 60],
    ['Ember M3', 38, 3.0, 2.6, 54, 0.95, 62],
    ['Forge F5', 82, 4.0, 3.5, 79, 0.91, 64],
    ['Forge X1', 128, 4.8, 4.3, 95, 0.86, 64],
  ],
  display: [
    ['LCD 6.1" 60 Hz', 16, 0.9, 0.5, 32, 0.97, 50],
    ['OLED 6.3" 90 Hz', 36, 1.0, 0.5, 56, 0.95, 56],
    ['LTPO OLED 6.5" 120 Hz', 72, 1.1, 0.6, 80, 0.92, 64],
    ['LTPO OLED 6.7" 144 Hz', 104, 1.3, 0.7, 94, 0.88, 70],
  ],
  battery: [
    ['Pouch cell 14 Wh', 7, 0, 0.2, 35, 0.98, 55, { batteryWh: 14 }],
    ['Pouch cell 17 Wh', 11, 0, 0.25, 53, 0.97, 60, { batteryWh: 17 }],
    ['Stacked cell 20 Wh', 19, 0, 0.3, 76, 0.95, 66, { batteryWh: 20 }],
    ['Silicon-carbon 23 Wh', 30, 0, 0.3, 92, 0.92, 70, { batteryWh: 23 }],
  ],
  camera: [
    ['Single 12 MP', 9, 0.4, 0.2, 28, 0.97, 55],
    ['Dual 50 MP', 22, 0.5, 0.3, 54, 0.95, 58],
    ['Triple 50 MP + tele', 48, 0.7, 0.4, 79, 0.92, 60],
    ['Quad 200 MP + periscope', 78, 0.9, 0.5, 95, 0.87, 60],
  ],
  memory: [
    ['4 GB + 64 GB', 14, 0.3, 0.2, 30, 0.98, 70, { ramGb: 4, storageGb: 64 }],
    ['8 GB + 128 GB', 27, 0.35, 0.25, 54, 0.97, 72, { ramGb: 8, storageGb: 128 }],
    ['12 GB + 256 GB', 48, 0.4, 0.3, 78, 0.95, 74, { ramGb: 12, storageGb: 256 }],
    ['16 GB + 512 GB', 78, 0.5, 0.35, 95, 0.92, 75, { ramGb: 16, storageGb: 512 }],
  ],
  chassis: [
    ['Moulded polycarbonate', 8, 0, 0, 30, 0.98, 48, { coolingWatts: 0 }],
    ['Aluminium frame', 18, 0, 0, 55, 0.96, 64, { coolingWatts: 0.8 }],
    ['Steel and glass', 36, 0, 0, 78, 0.93, 74, { coolingWatts: 1.4 }],
    ['Grade 5 titanium', 62, 0, 0, 94, 0.88, 90, { coolingWatts: 1.6 }],
  ],
} satisfies Partial<Record<SlotId, Rows>>;

const TABLET = {
  cpu: [
    ['Ember E1 T', 20, 3.2, 2.8, 30, 0.97, 60],
    ['Ember M3 T', 42, 4.4, 3.8, 54, 0.95, 62],
    ['Forge F5 T', 90, 6.2, 5.4, 79, 0.91, 64],
    ['Forge X1 T', 140, 7.8, 6.8, 95, 0.86, 64],
  ],
  display: [
    ['LCD 10.1" 60 Hz', 30, 2.2, 1.0, 32, 0.96, 48],
    ['LCD 11" 120 Hz', 54, 2.4, 1.1, 55, 0.95, 54],
    ['OLED 11" 120 Hz', 104, 2.6, 1.2, 80, 0.91, 60],
    ['Tandem OLED 13"', 165, 3.2, 1.4, 95, 0.86, 64],
  ],
  battery: [
    ['Pouch cell 24 Wh', 14, 0, 0.3, 35, 0.98, 55, { batteryWh: 24 }],
    ['Pouch cell 29 Wh', 20, 0, 0.35, 53, 0.97, 60, { batteryWh: 29 }],
    ['Stacked cell 35 Wh', 28, 0, 0.4, 76, 0.95, 66, { batteryWh: 35 }],
    ['Silicon-carbon 41 Wh', 40, 0, 0.4, 92, 0.92, 70, { batteryWh: 41 }],
  ],
  stylusAudio: [
    ['Stereo speakers', 6, 0.3, 0.2, 28, 0.98, 60],
    ['Quad speakers', 14, 0.4, 0.2, 53, 0.97, 62],
    ['Quad speakers + active stylus', 34, 0.5, 0.3, 79, 0.94, 64],
    ['Spatial audio + haptic stylus', 56, 0.6, 0.3, 95, 0.9, 64],
  ],
  memory: [
    ['4 GB + 64 GB', 14, 0.3, 0.2, 30, 0.98, 70, { ramGb: 4, storageGb: 64 }],
    ['8 GB + 128 GB', 27, 0.4, 0.25, 54, 0.97, 72, { ramGb: 8, storageGb: 128 }],
    ['12 GB + 256 GB', 48, 0.5, 0.3, 78, 0.95, 74, { ramGb: 12, storageGb: 256 }],
    ['16 GB + 1 TB', 96, 0.6, 0.4, 95, 0.92, 75, { ramGb: 16, storageGb: 1024 }],
  ],
  chassis: [
    ['Reinforced polymer', 12, 0, 0, 30, 0.98, 46, { coolingWatts: 0 }],
    ['Folded aluminium', 26, 0, 0, 55, 0.96, 62, { coolingWatts: 1.5 }],
    ['CNC aluminium', 48, 0, 0, 78, 0.93, 74, { coolingWatts: 2.4 }],
    ['CNC titanium', 82, 0, 0, 94, 0.88, 88, { coolingWatts: 2.8 }],
  ],
} satisfies Partial<Record<SlotId, Rows>>;

const WATCH = {
  cpu: [
    ['Spark S1', 11, 0.16, 0.13, 30, 0.97, 62],
    ['Spark S2', 21, 0.21, 0.17, 54, 0.95, 64],
    ['Spark S4', 40, 0.28, 0.23, 79, 0.91, 66],
    ['Spark Ultra', 62, 0.34, 0.28, 95, 0.86, 66],
  ],
  display: [
    ['Micro-OLED 600 nit', 10, 0.1, 0.04, 33, 0.97, 52],
    ['Micro-OLED 1,000 nit', 19, 0.12, 0.05, 56, 0.95, 60],
    ['Micro-OLED 2,000 nit AOD', 36, 0.14, 0.05, 80, 0.92, 70],
    ['Micro-OLED 3,000 nit sapphire', 55, 0.17, 0.06, 95, 0.87, 88],
  ],
  battery: [
    ['Coin pack 1.0 Wh', 4, 0, 0.01, 35, 0.98, 55, { batteryWh: 1.0 }],
    ['Coin pack 1.2 Wh', 6, 0, 0.01, 53, 0.97, 60, { batteryWh: 1.2 }],
    ['Curved cell 1.5 Wh', 10, 0, 0.01, 76, 0.95, 66, { batteryWh: 1.5 }],
    ['Curved cell 1.9 Wh', 16, 0, 0.02, 92, 0.92, 70, { batteryWh: 1.9 }],
  ],
  sensors: [
    ['Motion + pulse', 5, 0.03, 0.01, 29, 0.98, 62],
    ['Motion + pulse + SpO2', 12, 0.04, 0.02, 54, 0.96, 64],
    ['ECG + temperature', 25, 0.06, 0.02, 79, 0.93, 66],
    ['Clinical array + dual GPS', 42, 0.08, 0.03, 95, 0.88, 68],
  ],
  memory: [
    ['1 GB + 8 GB', 5, 0.02, 0.01, 30, 0.98, 70, { ramGb: 1, storageGb: 8 }],
    ['1.5 GB + 16 GB', 9, 0.025, 0.01, 54, 0.97, 72, { ramGb: 1.5, storageGb: 16 }],
    ['2 GB + 32 GB', 15, 0.03, 0.015, 78, 0.95, 74, { ramGb: 2, storageGb: 32 }],
    ['4 GB + 64 GB', 26, 0.04, 0.02, 95, 0.92, 75, { ramGb: 4, storageGb: 64 }],
  ],
  chassis: [
    ['Fibre-filled polymer', 5, 0, 0, 30, 0.98, 50, { coolingWatts: 0 }],
    ['Aluminium case', 12, 0, 0, 55, 0.96, 62, { coolingWatts: 0.06 }],
    ['Polished steel case', 24, 0, 0, 79, 0.93, 78, { coolingWatts: 0.09 }],
    ['Titanium case', 44, 0, 0, 95, 0.88, 92, { coolingWatts: 0.12 }],
  ],
} satisfies Partial<Record<SlotId, Rows>>;

const LAPTOP = {
  cpu: [
    ['Anvil 4C', 55, 15, 13, 30, 0.96, 66],
    ['Anvil 8C', 105, 22, 20, 54, 0.94, 66],
    ['Anvil 12C', 210, 32, 29, 79, 0.9, 66],
    ['Anvil 16C Max', 330, 42, 38, 95, 0.85, 66],
  ],
  gpu: [
    ['Integrated graphics', 12, 5, 4, 22, 0.98, 70],
    ['Integrated XL', 45, 12, 11, 48, 0.96, 70],
    ['Discrete 8 GB', 150, 32, 29, 79, 0.91, 66],
    ['Discrete 16 GB', 260, 45, 41, 95, 0.86, 64],
  ],
  display: [
    ['14" FHD 60 Hz', 42, 3, 1, 32, 0.97, 54],
    ['14" 2.5K 120 Hz', 78, 4, 1.3, 56, 0.95, 58],
    ['14" 3K OLED', 145, 5, 1.6, 80, 0.91, 60],
    ['16" mini-LED HDR', 215, 6.5, 2, 95, 0.87, 64],
  ],
  battery: [
    ['45 Wh pack', 28, 0, 0.4, 35, 0.98, 56, { batteryWh: 45 }],
    ['60 Wh pack', 38, 0, 0.5, 53, 0.97, 60, { batteryWh: 60 }],
    ['78 Wh pack', 56, 0, 0.6, 76, 0.95, 64, { batteryWh: 78 }],
    ['96 Wh pack', 78, 0, 0.7, 92, 0.92, 66, { batteryWh: 96 }],
  ],
  cooling: [
    ['Single fan, 1 pipe', 9, 1, 0, 32, 0.98, 60, { coolingWatts: 16 }],
    ['Dual fan, 2 pipes', 20, 1.5, 0, 55, 0.96, 62, { coolingWatts: 32 }],
    ['Vapour chamber', 42, 2, 0, 79, 0.93, 66, { coolingWatts: 60 }],
    ['Liquid-metal chamber', 70, 2.5, 0, 94, 0.89, 66, { coolingWatts: 86 }],
  ],
  memory: [
    ['8 GB + 256 GB', 32, 1, 0.8, 30, 0.98, 72, { ramGb: 8, storageGb: 256 }],
    ['16 GB + 512 GB', 58, 1.2, 1, 54, 0.97, 74, { ramGb: 16, storageGb: 512 }],
    ['32 GB + 1 TB', 112, 1.6, 1.4, 79, 0.95, 75, { ramGb: 32, storageGb: 1024 }],
    ['64 GB + 2 TB', 205, 2, 1.8, 95, 0.92, 76, { ramGb: 64, storageGb: 2048 }],
  ],
  chassis: [
    ['ABS shell', 22, 0, 0, 30, 0.98, 46, { coolingWatts: 0 }],
    ['Stamped aluminium', 48, 0, 0, 55, 0.96, 62, { coolingWatts: 3 }],
    ['Magnesium alloy', 88, 0, 0, 78, 0.93, 76, { coolingWatts: 5 }],
    ['CNC unibody', 140, 0, 0, 95, 0.89, 88, { coolingWatts: 6 }],
  ],
} satisfies Partial<Record<SlotId, Rows>>;

const PC = {
  cpu: [
    ['Anvil D6', 85, 65, 60, 31, 0.97, 72],
    ['Anvil D8', 165, 90, 84, 55, 0.95, 72],
    ['Anvil D12', 310, 125, 118, 80, 0.92, 72],
    ['Anvil D24 HX', 480, 170, 160, 96, 0.87, 70],
  ],
  gpu: [
    ['Raster 60', 110, 75, 70, 28, 0.97, 70],
    ['Raster 70', 260, 160, 150, 55, 0.95, 70],
    ['Raster 80', 560, 250, 235, 81, 0.91, 68],
    ['Raster 90 Ti', 980, 340, 320, 97, 0.86, 66],
  ],
  motherboard: [
    ['mATX value board', 60, 20, 12, 32, 0.98, 64],
    ['ATX mainstream board', 110, 25, 15, 55, 0.97, 70],
    ['ATX creator board', 190, 30, 18, 79, 0.95, 76],
    ['E-ATX workstation board', 310, 38, 22, 95, 0.92, 80],
  ],
  ram: [
    ['16 GB DDR5', 32, 4, 3, 30, 0.98, 76, { ramGb: 16 }],
    ['32 GB DDR5', 62, 6, 4, 55, 0.97, 76, { ramGb: 32 }],
    ['64 GB DDR5', 120, 9, 6, 79, 0.96, 77, { ramGb: 64 }],
    ['128 GB DDR5', 240, 14, 10, 95, 0.93, 77, { ramGb: 128 }],
  ],
  storage: [
    ['500 GB NVMe', 26, 3, 2, 30, 0.98, 70, { storageGb: 500 }],
    ['1 TB NVMe', 52, 5, 4, 55, 0.97, 72, { storageGb: 1000 }],
    ['2 TB NVMe Gen5', 98, 7, 6, 79, 0.96, 74, { storageGb: 2000 }],
    ['4 TB NVMe Gen5', 190, 9, 8, 95, 0.94, 76, { storageGb: 4000 }],
  ],
  psu: [
    ['450 W Bronze', 38, 0, 12, 32, 0.98, 62, { psuWatts: 450 }],
    ['650 W Gold', 64, 0, 16, 56, 0.97, 72, { psuWatts: 650 }],
    ['850 W Gold modular', 112, 0, 20, 79, 0.96, 80, { psuWatts: 850 }],
    ['1,200 W Titanium', 200, 0, 26, 95, 0.94, 88, { psuWatts: 1200 }],
  ],
  cooling: [
    ['Single tower', 20, 3, 0, 32, 0.98, 74, { coolingWatts: 170 }],
    ['Dual tower', 46, 5, 0, 56, 0.97, 76, { coolingWatts: 290 }],
    ['280 mm liquid loop', 98, 10, 0, 79, 0.94, 70, { coolingWatts: 430 }],
    ['420 mm liquid loop', 190, 16, 0, 95, 0.9, 70, { coolingWatts: 620 }],
  ],
  chassis: [
    ['Mesh steel mini tower', 34, 0, 0, 32, 0.98, 66, { coolingWatts: 15 }],
    ['Mesh steel mid tower', 62, 0, 0, 55, 0.97, 72, { coolingWatts: 35 }],
    ['Glass and aluminium tower', 110, 0, 0, 79, 0.95, 78, { coolingWatts: 55 }],
    ['CNC aluminium showcase', 190, 0, 0, 95, 0.92, 86, { coolingWatts: 75 }],
  ],
} satisfies Partial<Record<SlotId, Rows>>;

const TABLES: Record<DeviceCategory, Partial<Record<SlotId, Rows>>> = {
  phone: PHONE,
  tablet: TABLET,
  watch: WATCH,
  laptop: LAPTOP,
  pc: PC,
};

const TIER_LEVEL: Record<Tier, number> = { budget: 1, midrange: 1, flagship: 2, pro: 4 };

const toPart = (category: DeviceCategory, slot: SlotId, tier: Tier, row: Row): Part => ({
  id: `cat_${category}_${slot}_${tier}`,
  name: row[0],
  slot,
  categories: [category],
  tier,
  origin: 'catalog',
  cost: row[1],
  power: row[2],
  heat: row[3],
  performance: row[4],
  yield: row[5],
  durability: row[6],
  capacity: row[7] ?? {},
  minLevel: TIER_LEVEL[tier],
});

export const CATALOG: readonly Part[] = CATEGORY_IDS.flatMap((category) =>
  Object.entries(TABLES[category]).flatMap(([slot, rows]) =>
    TIERS.map((tier, i) => toPart(category, slot as SlotId, tier, rows[i] as Row)),
  ),
);

const BY_ID = new Map(CATALOG.map((part) => [part.id, part]));

export const catalogId = (category: DeviceCategory, slot: SlotId, tier: Tier): string =>
  `cat_${category}_${slot}_${tier}`;

export const getCatalogPart = (id: string): Part | undefined => BY_ID.get(id);

/** The four reference designs for a slot, budget to pro. */
export const referenceParts = (category: DeviceCategory, slot: SlotId): Part[] =>
  TIERS.map((tier) => BY_ID.get(catalogId(category, slot, tier))).filter(
    (part): part is Part => part !== undefined,
  );
