/**
 * Every change to the company, written as pure functions: state in, outcome out.
 * A refused action returns the exact reason so the UI never has to guess.
 */
import {
  batchCost,
  BATCHES,
  calculateBurn,
  calculateLevel,
  LOAN_AMOUNT,
  LOAN_CASH_CEILING,
  LOAN_REPAYMENT,
  LOAN_TOTAL,
  RENAME_LIMIT,
  reputationAfter,
  SALVAGE_RATE,
} from '../engine/economy';
import { statsForBuild, suggestPrice, validateDevice } from '../engine/devices';
import { formatMoney } from '../engine/money';
import { runOsQa } from '../engine/os';
import { calculateCustomPart } from '../engine/parts';
import { applyStarterKit, makeEmptyBuild } from '../engine/starter';
import { FIXTURES, placementProblem, ROOM_TIERS } from '../engine/storefront';
import type {
  CurrencyId,
  Device,
  DeviceBuild,
  DeviceCategory,
  Fixture,
  FixtureKind,
  GameSpeed,
  GameState,
  LedgerKind,
  OsDraft,
  PartRecipe,
  PersonaId,
  Review,
  Room,
  Settings,
} from '../engine/types';
import { createInitialState, OPENING_MINUTE } from './initialState';

export type Outcome =
  | { ok: true; state: GameState; message?: string; id?: string }
  | { ok: false; reason: string };

const done = (state: GameState, message?: string, id?: string): Outcome => ({
  ok: true,
  state,
  ...(message !== undefined ? { message } : {}),
  ...(id !== undefined ? { id } : {}),
});
const refuse = (reason: string): Outcome => ({ ok: false, reason });

const LEDGER_LIMIT = 300;
const REVIEW_LIMIT = 200;
const HISTORY_LIMIT = 60;

const takeId = (state: GameState, prefix: string): [string, GameState] => [
  `${prefix}_${state.nextId}`,
  { ...state, nextId: state.nextId + 1 },
];

/** Move money and write the ledger line together, so the two never disagree. */
const post = (state: GameState, kind: LedgerKind, label: string, amount: number, deviceId?: string): GameState => {
  const [id, next] = takeId(state, 'led');
  const entry = { id, day: state.clock.day, minute: state.clock.minute, kind, label, amount, ...(deviceId ? { deviceId } : {}) };
  return {
    ...next,
    cash: Math.round((state.cash + amount) * 100) / 100,
    ledger: [entry, ...state.ledger].slice(0, LEDGER_LIMIT),
    today:
      kind === 'loan'
        ? state.today
        : amount >= 0
          ? { ...state.today, revenue: state.today.revenue + amount }
          : { ...state.today, spending: state.today.spending - amount },
  };
};

const cannotAfford = (state: GameState, cost: number): string | null =>
  cost > state.cash
    ? `Not enough cash. This costs ${formatMoney(cost, state.settings.currency)} and you have ${formatMoney(state.cash, state.settings.currency)}.`
    : null;

const updateDevice = (state: GameState, id: string, change: (d: Device) => Device): GameState => ({
  ...state,
  devices: state.devices.map((d) => (d.id === id ? change(d) : d)),
});

const clearFromDisplays = (state: GameState, ids: Set<string>): GameState => ({
  ...state,
  fixtures: state.fixtures.map((f) =>
    f.deviceIds.some((id) => id !== null && ids.has(id))
      ? { ...f, deviceIds: f.deviceIds.map((id) => (id !== null && ids.has(id) ? null : id)) }
      : f,
  ),
});

const checkLevel = (state: GameState): GameState => {
  const level = calculateLevel(state);
  return level === state.level ? state : { ...state, level };
};

/* ---------- Company ---------- */

export const foundCompany = (
  state: GameState,
  input: { name: string; currency: CurrencyId; starterKit: boolean },
): Outcome => {
  const name = input.name.trim();
  if (name === '') return refuse('Give your company a name.');
  const fresh = createInitialState({ ...state.settings, currency: input.currency });
  const founded: GameState = { ...fresh, companyName: name.slice(0, RENAME_LIMIT), founded: true };
  return done(input.starterKit ? applyStarterKit(founded) : founded, `${name} is open for business`);
};

export const renameCompany = (state: GameState, name: string): Outcome =>
  name.trim() === '' ? refuse('Give your company a name.') : done({ ...state, companyName: name.trim().slice(0, RENAME_LIMIT) }, 'Company renamed');

export const updateSettings = (state: GameState, change: Partial<Settings>): Outcome =>
  done({ ...state, settings: { ...state.settings, ...change } });

export const setSpeed = (state: GameState, speed: GameSpeed): Outcome => done({ ...state, speed });

export const takeLoan = (state: GameState): Outcome => {
  if (state.loanBalance > 0) return refuse('Repay the current loan first.');
  if (state.cash >= LOAN_CASH_CEILING) return refuse('The bank only lends when cash is low.');
  return done({ ...post(state, 'loan', 'Bridge loan received', LOAN_AMOUNT), loanBalance: LOAN_TOTAL }, 'Loan added to your cash');
};

export const repayLoan = (state: GameState): Outcome => {
  if (state.loanBalance <= 0) return refuse('There is no loan to repay.');
  const problem = cannotAfford(state, state.loanBalance);
  if (problem) return refuse(problem);
  return done({ ...post(state, 'loan', 'Loan repaid in full', -state.loanBalance), loanBalance: 0 }, 'Loan repaid');
};

/* ---------- Parts ---------- */

export const createPart = (state: GameState, recipe: PartRecipe): Outcome => {
  const name = recipe.name.trim();
  if (name === '') return refuse('Name the blueprint before saving it.');
  if (state.parts.some((p) => p.name.toLowerCase() === name.toLowerCase())) return refuse(`You already have a part called ${name}.`);
  const preview = calculateCustomPart(recipe, state.level);
  const blocker = preview.issues.find((i) => i.severity === 'error');
  if (blocker) return refuse(blocker.message);
  const problem = cannotAfford(state, preview.rndCost);
  if (problem) return refuse(problem);
  const [id, next] = takeId(state, 'part');
  const paid = post(next, 'rnd', `R&D: ${name}`, -preview.rndCost);
  return done({ ...paid, parts: [{ ...preview.part, id, createdDay: state.clock.day }, ...paid.parts] }, `${name} saved to the part library`, id);
};

export const deletePart = (state: GameState, id: string): Outcome => {
  const part = state.parts.find((p) => p.id === id);
  if (!part) return refuse('That part no longer exists.');
  const user = state.devices.find((d) => Object.values(d.parts).includes(id));
  if (user) return refuse(`${part.name} is used in ${user.name}, so it has to stay.`);
  const bench = Object.values(state.bench.build.parts).includes(id)
    ? { ...state.bench, build: { ...state.bench.build, parts: Object.fromEntries(Object.entries(state.bench.build.parts).filter(([, v]) => v !== id)) } }
    : state.bench;
  return done({ ...state, bench, parts: state.parts.filter((p) => p.id !== id) }, `${part.name} deleted`);
};

/* ---------- Operating systems ---------- */

export const publishOs = (state: GameState, draft: OsDraft): Outcome => {
  const report = runOsQa(draft, state.level, state.systems);
  const blocker = report.checks.find((c) => c.status === 'error');
  if (blocker) return refuse(blocker.detail);
  const problem = cannotAfford(state, report.compileCost);
  if (problem) return refuse(problem);
  const [id, next] = takeId(state, 'os');
  const label = `${draft.name.trim()} ${draft.version.trim()}`;
  const paid = post(next, 'os', `Compiled ${label}`, -report.compileCost);
  return done(
    {
      ...paid,
      systems: [
        { ...draft, name: draft.name.trim(), version: draft.version.trim(), codename: draft.codename.trim(), id, stability: report.stability, publishedDay: state.clock.day, archived: false },
        ...paid.systems,
      ],
    },
    `${label} published to the OS library`,
    id,
  );
};

export const toggleOsArchived = (state: GameState, id: string): Outcome => {
  const os = state.systems.find((o) => o.id === id);
  if (!os) return refuse('That system no longer exists.');
  return done(
    { ...state, systems: state.systems.map((o) => (o.id === id ? { ...o, archived: !o.archived } : o)) },
    os.archived ? `${os.name} ${os.version} restored` : `${os.name} ${os.version} archived. Devices that use it keep working.`,
  );
};

/* ---------- Assembly bench ---------- */

export const setBench = (state: GameState, build: DeviceBuild): Outcome => done({ ...state, bench: { ...state.bench, build } });

const usablePortfolio = (state: GameState): string => {
  const active = state.portfolios.find((p) => p.id === state.activePortfolioId && !p.archived);
  return active?.id ?? state.portfolios.find((p) => !p.archived)?.id ?? state.activePortfolioId;
};

export const newBench = (state: GameState, category: DeviceCategory): Outcome =>
  done({ ...state, bench: { build: makeEmptyBuild(category, usablePortfolio(state)), editingId: null } });

export const toBuild = (d: Device): DeviceBuild => ({
  name: d.name,
  category: d.category,
  parts: d.parts,
  osId: d.osId,
  price: d.price,
  portfolioId: d.portfolioId,
  finish: d.finish,
});

export const openOnBench = (state: GameState, id: string): Outcome => {
  const device = state.devices.find((d) => d.id === id);
  if (!device) return refuse('That device no longer exists.');
  if (device.status !== 'draft') return refuse('Published hardware is locked. Clone it to make a new revision.');
  return done({ ...state, bench: { build: toBuild(device), editingId: id } });
};

/** Put back a bench that was just replaced. */
export const restoreBench = (state: GameState, bench: GameState['bench']): Outcome =>
  done({ ...state, bench: { ...bench, editingId: state.devices.some((d) => d.id === bench.editingId && d.status === 'draft') ? bench.editingId : null } }, 'Your build is back on the bench');

const uniqueName = (state: GameState, base: string): string => {
  const names = new Set(state.devices.map((d) => d.name.toLowerCase()));
  const stem = base.replace(/ \d+$/, '');
  let n = 2;
  while (names.has(`${stem} ${n}`.toLowerCase())) n += 1;
  return `${stem} ${n}`;
};

export const cloneToBench = (state: GameState, id: string): Outcome => {
  const device = state.devices.find((d) => d.id === id);
  if (!device) return refuse('That device no longer exists.');
  const portfolio = state.portfolios.find((p) => p.id === device.portfolioId);
  return done({
    ...state,
    bench: {
      editingId: null,
      build: { ...toBuild(device), name: uniqueName(state, device.name), portfolioId: portfolio?.archived ? usablePortfolio(state) : device.portfolioId },
    },
  });
};

/** Save the bench to its portfolio. Drafts may be incomplete, but need a name. */
export const saveDraft = (state: GameState): Outcome => {
  const { build, editingId } = state.bench;
  const name = build.name.trim();
  if (name === '') return refuse('Name the device before saving it.');
  const clash = state.devices.some((d) => d.id !== editingId && d.status !== 'discontinued' && d.name.toLowerCase() === name.toLowerCase());
  if (clash) return refuse(`Another device is already called ${name}.`);
  const portfolio = state.portfolios.find((p) => p.id === build.portfolioId);
  if (!portfolio || portfolio.archived) return refuse('Choose an active portfolio for this device.');
  const clean = { ...build, name };

  const existing = state.devices.find((d) => d.id === editingId);
  if (existing) {
    if (existing.status !== 'draft') return refuse('Published hardware is locked. Clone it to make a new revision.');
    return done({ ...updateDevice(state, existing.id, (d) => ({ ...d, ...clean })), bench: { build: clean, editingId: existing.id } }, `${name} saved`, existing.id);
  }
  const [id, next] = takeId(state, 'dev');
  const device: Device = { ...clean, id, status: 'draft', stock: 0, unitsBuilt: 0, unitsSold: 0, revenue: 0, ratingSum: 0, ratingCount: 0, createdDay: state.clock.day };
  return done({ ...next, devices: [device, ...next.devices], bench: { build: clean, editingId: id } }, `${name} saved to ${portfolio.name}`, id);
};

export const publishDevice = (state: GameState, id: string): Outcome => {
  const device = state.devices.find((d) => d.id === id);
  if (!device) return refuse('That device no longer exists.');
  if (device.status === 'active') return refuse(`${device.name} is already in the catalog.`);
  const portfolio = state.portfolios.find((p) => p.id === device.portfolioId);
  if (!portfolio || portfolio.archived) return refuse('Restore its portfolio before publishing.');
  const blocker = validateDevice(device, state, id).find((i) => i.severity === 'error');
  if (blocker) return refuse(blocker.message);
  return done(updateDevice(state, id, (d) => ({ ...d, status: 'active' })), `${device.name} is in the ${portfolio.name} catalog`, id);
};

export const manufacture = (state: GameState, id: string, quantity: number): Outcome => {
  const device = state.devices.find((d) => d.id === id);
  if (!device) return refuse('That device no longer exists.');
  if (device.status !== 'active') return refuse('Publish the device before building units.');
  if (!Number.isInteger(quantity) || quantity < 1) return refuse('Build at least one unit.');
  if (state.portfolios.find((p) => p.id === device.portfolioId)?.archived) return refuse('Restore its portfolio before building more.');
  const largest = Math.max(...BATCHES.filter((b) => b.minLevel <= state.level).map((b) => b.quantity));
  if (quantity > largest) return refuse(`Your line can build ${largest} units per batch at level ${state.level}.`);
  const cost = batchCost(statsForBuild(device, state).unitCost, quantity);
  const problem = cannotAfford(state, cost);
  if (problem) return refuse(problem);
  const paid = post(state, 'manufacture', `Built ${quantity} × ${device.name}`, -cost, id);
  return done(
    updateDevice(paid, id, (d) => ({ ...d, stock: d.stock + quantity, unitsBuilt: d.unitsBuilt + quantity })),
    `${quantity} ${quantity === 1 ? 'unit' : 'units'} of ${device.name} built`,
    id,
  );
};

/** Save, publish and optionally build the first batch in one step. */
export const releaseFromBench = (state: GameState, quantity: number): Outcome => {
  const blocker = validateDevice(state.bench.build, state, state.bench.editingId).find((i) => i.severity === 'error');
  if (blocker) return refuse(blocker.message);
  const saved = saveDraft(state);
  if (!saved.ok || !saved.id) return saved;
  const published = publishDevice(saved.state, saved.id);
  if (!published.ok) return published;
  let current = published.state;
  if (quantity > 0) {
    const built = manufacture(current, saved.id, quantity);
    if (!built.ok) return built;
    current = built.state;
  }
  const name = state.bench.build.name.trim();
  const home = current.devices.find((d) => d.id === saved.id)?.portfolioId ?? current.activePortfolioId;
  return done(
    { ...current, activePortfolioId: home, bench: { build: makeEmptyBuild(state.bench.build.category, state.bench.build.portfolioId), editingId: null } },
    quantity > 0 ? `${name} released with ${quantity} in stock` : `${name} released`,
    saved.id,
  );
};

export const setPrice = (state: GameState, id: string, price: number): Outcome => {
  if (!Number.isFinite(price) || price <= 0) return refuse('Set a price above zero.');
  const device = state.devices.find((d) => d.id === id);
  if (!device) return refuse('That device no longer exists.');
  return done(updateDevice(state, id, (d) => ({ ...d, price: Math.round(price * 100) / 100 })), `${device.name} repriced`);
};

export const moveDevice = (state: GameState, id: string, portfolioId: string): Outcome => {
  const target = state.portfolios.find((p) => p.id === portfolioId);
  const device = state.devices.find((d) => d.id === id);
  if (!target || !device) return refuse('That portfolio no longer exists.');
  if (target.archived) return refuse('Restore that portfolio first.');
  return done(updateDevice(state, id, (d) => ({ ...d, portfolioId })), `${device.name} moved to ${target.name}`);
};

/** Stop selling a device. Leftover stock is cleared at a fixed share of cost. */
export const discontinueDevice = (state: GameState, id: string): Outcome => {
  const device = state.devices.find((d) => d.id === id);
  if (!device) return refuse('That device no longer exists.');
  if (device.status !== 'active') return refuse('Only catalog devices can be discontinued.');
  const salvage = Math.round(device.stock * statsForBuild(device, state).unitCost * SALVAGE_RATE);
  const cleared = salvage > 0 ? post(state, 'salvage', `Cleared ${device.stock} × ${device.name}`, salvage, id) : state;
  return done(
    clearFromDisplays(updateDevice(cleared, id, (d) => ({ ...d, status: 'discontinued', stock: 0 })), new Set([id])),
    `${device.name} discontinued`,
  );
};

export const reviveDevice = (state: GameState, id: string): Outcome => {
  const device = state.devices.find((d) => d.id === id);
  if (!device || device.status !== 'discontinued') return refuse('Only discontinued devices can return.');
  return publishDevice(state, id);
};

export const deleteDraft = (state: GameState, id: string): Outcome => {
  const device = state.devices.find((d) => d.id === id);
  if (!device) return refuse('That device no longer exists.');
  if (device.status !== 'draft') return refuse('Only drafts can be deleted. Discontinue the device instead.');
  const bench = state.bench.editingId === id ? { ...state.bench, editingId: null } : state.bench;
  return done({ ...state, bench, devices: state.devices.filter((d) => d.id !== id) }, `${device.name} deleted`);
};

/* ---------- Portfolios ---------- */

const portfolioNameProblem = (state: GameState, name: string, selfId?: string): string | null => {
  const clean = name.trim();
  if (clean === '') return 'Give the portfolio a name.';
  if (state.portfolios.some((p) => p.id !== selfId && p.name.toLowerCase() === clean.toLowerCase())) return `You already have a portfolio called ${clean}.`;
  return null;
};

export const createPortfolio = (state: GameState, name: string, tagline: string): Outcome => {
  const problem = portfolioNameProblem(state, name);
  if (problem) return refuse(problem);
  const [id, next] = takeId(state, 'pf');
  const portfolio = { id, name: name.trim().slice(0, RENAME_LIMIT), tagline: tagline.trim().slice(0, 60), archived: false, featured: false, createdDay: state.clock.day };
  return done({ ...next, portfolios: [...next.portfolios, portfolio], activePortfolioId: id }, `${portfolio.name} created`, id);
};

export const renamePortfolio = (state: GameState, id: string, name: string, tagline: string): Outcome => {
  const problem = portfolioNameProblem(state, name, id);
  if (problem) return refuse(problem);
  return done(
    { ...state, portfolios: state.portfolios.map((p) => (p.id === id ? { ...p, name: name.trim().slice(0, RENAME_LIMIT), tagline: tagline.trim().slice(0, 60) } : p)) },
    'Portfolio updated',
  );
};

export const selectPortfolio = (state: GameState, id: string): Outcome =>
  state.portfolios.some((p) => p.id === id) ? done({ ...state, activePortfolioId: id }) : refuse('That portfolio no longer exists.');

export const togglePortfolioFeatured = (state: GameState, id: string): Outcome => {
  const p = state.portfolios.find((x) => x.id === id);
  if (!p) return refuse('That portfolio no longer exists.');
  if (p.archived) return refuse('Restore the portfolio before featuring it.');
  return done(
    { ...state, portfolios: state.portfolios.map((x) => (x.id === id ? { ...x, featured: !x.featured } : x)) },
    p.featured ? `${p.name} is no longer featured` : `${p.name} is featured. Its displays draw more traffic.`,
  );
};

export const archivePortfolio = (state: GameState, id: string): Outcome => {
  const p = state.portfolios.find((x) => x.id === id);
  if (!p) return refuse('That portfolio no longer exists.');
  const others = state.portfolios.filter((x) => x.id !== id && !x.archived);
  const fallback = others[0];
  if (!fallback) return refuse('Keep at least one active portfolio.');
  const ids = new Set(state.devices.filter((d) => d.portfolioId === id).map((d) => d.id));
  const cleared = clearFromDisplays(state, ids);
  const benchBuild = state.bench.build.portfolioId === id ? { ...state.bench.build, portfolioId: fallback.id } : state.bench.build;
  return done(
    {
      ...cleared,
      portfolios: state.portfolios.map((x) => (x.id === id ? { ...x, archived: true, featured: false } : x)),
      activePortfolioId: state.activePortfolioId === id ? fallback.id : state.activePortfolioId,
      bench: { ...state.bench, build: benchBuild },
    },
    `${p.name} archived and taken off display`,
  );
};

export const restorePortfolio = (state: GameState, id: string): Outcome => {
  const p = state.portfolios.find((x) => x.id === id);
  if (!p) return refuse('That portfolio no longer exists.');
  return done({ ...state, portfolios: state.portfolios.map((x) => (x.id === id ? { ...x, archived: false } : x)), activePortfolioId: id }, `${p.name} restored`);
};

/* ---------- Storefront ---------- */

export const placeFixture = (state: GameState, kind: FixtureKind, x: number, y: number, rot: 0 | 1): Outcome => {
  const spec = FIXTURES[kind];
  if (kind === 'checkout') return refuse('A store has exactly one checkout. Move the one you have.');
  if (spec.minLevel > state.level) return refuse(`${spec.label} unlocks at company level ${spec.minLevel}.`);
  const problem = cannotAfford(state, spec.price);
  if (problem) return refuse(problem);
  const [id, next] = takeId(state, 'fix');
  const fixture: Fixture = { id, kind, x, y, rot, deviceIds: Array<string | null>(spec.stands).fill(null) };
  const blocked = placementProblem(fixture, state.room, state.fixtures);
  if (blocked) return refuse(blocked);
  const paid = post(next, 'store', `Bought ${spec.label.toLowerCase()}`, -spec.price);
  return done({ ...paid, fixtures: [...paid.fixtures, fixture] }, `${spec.label} placed`, id);
};

export const moveFixture = (state: GameState, id: string, x: number, y: number, rot: 0 | 1): Outcome => {
  const fixture = state.fixtures.find((f) => f.id === id);
  if (!fixture) return refuse('That piece no longer exists.');
  if (fixture.x === x && fixture.y === y && fixture.rot === rot) return done(state);
  const moved = { ...fixture, x, y, rot };
  const blocked = placementProblem(moved, state.room, state.fixtures);
  if (blocked) return refuse(blocked);
  return done({ ...state, fixtures: state.fixtures.map((f) => (f.id === id ? moved : f)) });
};

export const sellFixture = (state: GameState, id: string): Outcome => {
  const fixture = state.fixtures.find((f) => f.id === id);
  if (!fixture) return refuse('That piece no longer exists.');
  if (fixture.kind === 'checkout') return refuse('The store needs its checkout. You can move it instead.');
  const spec = FIXTURES[fixture.kind];
  const refund = Math.round(spec.price * 0.5);
  const paid = post(state, 'store', `Sold ${spec.label.toLowerCase()}`, refund);
  return done({ ...paid, fixtures: paid.fixtures.filter((f) => f.id !== id) }, `${spec.label} sold`);
};

export const assignDevice = (state: GameState, fixtureId: string, stand: number, deviceId: string | null): Outcome => {
  const fixture = state.fixtures.find((f) => f.id === fixtureId);
  if (!fixture || stand < 0 || stand >= fixture.deviceIds.length) return refuse('That stand no longer exists.');
  if (deviceId !== null) {
    const device = state.devices.find((d) => d.id === deviceId);
    if (!device) return refuse('That device no longer exists.');
    if (device.status !== 'active') return refuse(`${device.name} is not in the catalog yet. Publish it first.`);
    if (state.portfolios.find((p) => p.id === device.portfolioId)?.archived) return refuse(`${device.name} belongs to an archived portfolio.`);
  }
  return done({
    ...state,
    fixtures: state.fixtures.map((f) => (f.id === fixtureId ? { ...f, deviceIds: f.deviceIds.map((d, i) => (i === stand ? deviceId : d)) } : f)),
  });
};

export const upgradeRoom = (state: GameState): Outcome => {
  const next = ROOM_TIERS.find((t) => t.tier === state.room.tier + 1);
  if (!next) return refuse('This is the largest store available.');
  if (state.level < next.minLevel) return refuse(`${next.label} unlocks at company level ${next.minLevel}.`);
  const problem = cannotAfford(state, next.upgradeCost);
  if (problem) return refuse(problem);
  const room: Room = { ...state.room, tier: next.tier };
  // The doorway moves when the room grows, so shift anything now standing in it.
  let fixtures = state.fixtures;
  for (const f of state.fixtures) {
    if (placementProblem(f, room, fixtures) === null) continue;
    let placed: Fixture | null = null;
    for (let y = 0; y < next.rows && !placed; y++) {
      for (let x = 0; x < next.cols && !placed; x++) {
        const candidate = { ...f, x, y };
        if (placementProblem(candidate, room, fixtures) === null) placed = candidate;
      }
    }
    if (placed) {
      const spot = placed;
      fixtures = fixtures.map((x) => (x.id === f.id ? spot : x));
    }
  }
  return done({ ...post(state, 'store', `Moved to ${next.label.toLowerCase()}`, -next.upgradeCost), room, fixtures }, `Welcome to your ${next.label.toLowerCase()}`);
};

export const styleRoom = (state: GameState, change: Partial<Pick<Room, 'floor' | 'wall'>>): Outcome =>
  done({ ...state, room: { ...state.room, ...change } });

/* ---------- Simulation events ---------- */

export type NewReview = Omit<Review, 'id' | 'day'>;

export const recordReview = (state: GameState, review: NewReview): GameState => {
  const [id, next] = takeId(state, 'rev');
  const counted = review.deviceId !== null && (review.reason === 'purchase' || review.reason === 'defect');
  const base: GameState = {
    ...next,
    reputation: reputationAfter(state.reputation, review),
    reviews: [{ ...review, id, day: state.clock.day }, ...state.reviews].slice(0, REVIEW_LIMIT),
  };
  return counted && review.deviceId
    ? updateDevice(base, review.deviceId, (d) => ({ ...d, ratingSum: d.ratingSum + review.rating, ratingCount: d.ratingCount + 1 }))
    : base;
};

export const recordVisitor = (state: GameState): GameState => ({
  ...state,
  today: { ...state.today, visitors: state.today.visitors + 1 },
});

/** Ring up one unit. Refuses if the last one went while the shopper queued. */
export const recordSale = (
  state: GameState,
  deviceId: string,
  buyer: { persona: PersonaId; review: NewReview | null; defective: boolean },
): Outcome => {
  const device = state.devices.find((d) => d.id === deviceId);
  if (!device || device.status !== 'active') return refuse('That device is no longer for sale.');
  if (device.stock <= 0) return refuse(`${device.name} is sold out.`);
  const partner = device.price * statsForBuild(device, state).partnerRate;
  const total = Math.round((device.price + partner) * 100) / 100;
  let next = post(state, 'sale', partner > 0 ? `Sold ${device.name} (with partner income)` : `Sold ${device.name}`, total, deviceId);
  next = updateDevice(next, deviceId, (d) => ({ ...d, stock: d.stock - 1, unitsSold: d.unitsSold + 1, revenue: d.revenue + total }));
  next = { ...next, lifetimeRevenue: next.lifetimeRevenue + total, today: { ...next.today, units: next.today.units + 1 } };
  if (buyer.review) next = recordReview(next, buyer.review);
  if (buyer.defective) next = { ...next, pendingReturns: [...next.pendingReturns, { deviceId, price: device.price, persona: buyer.persona }] };
  return done(checkLevel(next));
};

export const setClock = (state: GameState, minute: number): GameState => ({ ...state, clock: { ...state.clock, minute } });

/** Close the books: refunds, rent, upkeep, loan payment, then a new morning. */
export const endDay = (state: GameState): GameState => {
  let next = state;
  for (const r of state.pendingReturns) {
    const device = next.devices.find((d) => d.id === r.deviceId);
    const name = device?.name ?? 'a device';
    next = post(next, 'refund', `Refund: faulty ${name}`, -r.price, r.deviceId);
    next = recordReview(next, {
      persona: r.persona,
      deviceId: device ? r.deviceId : null,
      deviceName: name,
      rating: 1,
      reason: 'defect',
      text: `My ${name} was faulty and went back within a day.`,
    });
  }
  const burn = calculateBurn(next);
  next = post(next, 'rent', 'Rent and upkeep', -(burn.rent + burn.upkeep));
  if (next.loanBalance > 0) {
    const payment = Math.min(next.loanBalance, LOAN_REPAYMENT);
    next = { ...post(next, 'loan', 'Loan repayment', -payment), loanBalance: next.loanBalance - payment };
  }
  const record = {
    day: state.clock.day,
    revenue: next.today.revenue,
    spending: next.today.spending,
    units: next.today.units,
    visitors: next.today.visitors,
    closingCash: next.cash,
  };
  return checkLevel({
    ...next,
    pendingReturns: [],
    history: [...next.history, record].slice(-HISTORY_LIMIT),
    today: { revenue: 0, spending: 0, units: 0, visitors: 0 },
    clock: { day: state.clock.day + 1, minute: OPENING_MINUTE },
  });
};

/** Price the bench at market value. */
export const benchSuggestedPrice = (state: GameState): number => suggestPrice(statsForBuild(state.bench.build, state));
