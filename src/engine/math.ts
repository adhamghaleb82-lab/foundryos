export const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

export const round = (value: number, digits = 0): number => {
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
};

export const sum = (values: number[]): number => values.reduce((total, v) => total + v, 0);

/** Random source. Injected everywhere so simulations are reproducible in tests. */
export type Rng = () => number;

/** Mulberry32: small, fast, good enough for a game. */
export const createRng = (seed: number): Rng => {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

export const pick = <T>(rng: Rng, items: readonly T[]): T => {
  const item = items[Math.floor(rng() * items.length)];
  if (item === undefined) throw new Error('pick() needs a non-empty list');
  return item;
};

export const pickWeighted = <T>(rng: Rng, entries: readonly (readonly [T, number])[]): T => {
  const total = sum(entries.map(([, w]) => w));
  let roll = rng() * total;
  for (const [item, weight] of entries) {
    roll -= weight;
    if (roll <= 0) return item;
  }
  const last = entries[entries.length - 1];
  if (!last) throw new Error('pickWeighted() needs a non-empty list');
  return last[0];
};
