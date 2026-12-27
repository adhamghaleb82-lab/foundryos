import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Check, Hammer, RotateCw, Trash2, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { BuildUnitsSheet } from '../components/BuildUnits';
import { SpeedControl } from '../components/shell';
import { StoreCanvas } from '../components/StoreCanvas';
import { Stars } from '../components/Stars';
import { Badge, Button, Confirm, IconButton, Meter, Notice, PageHeader, Panel, Segmented, Select, Sheet, Stat } from '../components/ui';
import { CATEGORIES } from '../engine/categories';
import { formatClock } from '../engine/money';
import { PERSONAS } from '../engine/npc';
import { calculateStoreAppeal, devicesOnDisplay, findOpenSpot, FIXTURES, ROOM_TIERS, roomSpec, type FixtureSpec } from '../engine/storefront';
import type { Fixture, FixtureKind, FloorStyle, WallStyle } from '../engine/types';
import { cx } from '../lib/cx';
import { useIsDesktop, useMoney } from '../lib/hooks';
import { arrangingStore } from '../sim/loop';
import { assignDevice, moveFixture, placeFixture, sellFixture, styleRoom, upgradeRoom } from '../store/actions';
import { useStore } from '../store/createStore';
import { gameStore, run, useGame } from '../store/gameStore';
import { go, toast } from '../store/uiStore';

const GROUPS: FixtureSpec['group'][] = ['Display', 'Signage', 'Comfort', 'Lighting', 'Greenery', 'Wall'];

/* ---------- Stands ---------- */

const StandSelect = ({ fixture, name, index }: { fixture: Fixture; name: string; index: number }) => {
  const portfolios = useGame((s) => s.portfolios);
  const devices = useGame((s) => s.devices);
  const money = useMoney();
  const value = fixture.deviceIds[index] ?? '';
  return (
    <Select aria-label={fixture.deviceIds.length > 1 ? `${name}, stand ${index + 1}` : name} value={value} onChange={(e) => run((s) => assignDevice(s, fixture.id, index, e.target.value === '' ? null : e.target.value))}>
      <option value="">Empty stand</option>
      {portfolios
        .filter((p) => !p.archived)
        .map((p) => {
          const list = devices.filter((d) => d.portfolioId === p.id && d.status === 'active');
          return list.length > 0 ? (
            <optgroup key={p.id} label={p.name}>
              {list.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.name}, {money.format(d.price)}, {d.stock} left
                </option>
              ))}
            </optgroup>
          ) : null;
        })}
    </Select>
  );
};

const standNames = (fixtures: Fixture[]): { fixture: Fixture; name: string }[] => {
  const counts = new Map<FixtureKind, number>();
  return fixtures
    .filter((f) => FIXTURES[f.kind].stands > 0)
    .map((fixture) => {
      const n = (counts.get(fixture.kind) ?? 0) + 1;
      counts.set(fixture.kind, n);
      return { fixture, name: `${FIXTURES[fixture.kind].label} ${n}` };
    });
};

const DisplaySheet = ({ fixture, name, onClose }: { fixture: Fixture; name: string; onClose: () => void }) => {
  const hasActive = useGame((s) => s.devices.some((d) => d.status === 'active'));
  return (
    <Sheet title={name} onClose={onClose} footer={<Button tone="primary" onClick={onClose}>Done</Button>}>
      {!hasActive && (
        <div className="mb-4">
          <Notice tone="info" action={<button type="button" className="font-semibold text-accent" onClick={() => { onClose(); go('bench'); }}>Open bench</button>}>
            Only released devices can go on display.
          </Notice>
        </div>
      )}
      <div className="grid gap-3">
        {fixture.deviceIds.map((_, i) => (
          <div key={i}>
            {fixture.deviceIds.length > 1 && <p className="mb-1.5 text-[14px] font-semibold">Stand {i + 1}</p>}
            <StandSelect fixture={fixture} name={name} index={i} />
          </div>
        ))}
      </div>
    </Sheet>
  );
};

/* ---------- View ---------- */

export const StoreView = () => {
  const state = useGame((s) => s);
  const money = useMoney();
  const desktop = useIsDesktop();
  const arranging = useStore(arrangingStore, (a) => a);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [placing, setPlacing] = useState<Fixture | null>(null);
  const [openDisplay, setOpenDisplay] = useState<string | null>(null);
  const [restocking, setRestocking] = useState<string | null>(null);
  const [upgrading, setUpgrading] = useState(false);
  const floor = useRef<HTMLDivElement>(null);
  const [group, setGroup] = useState<FixtureSpec['group']>('Display');

  const setArranging = (on: boolean): void => {
    arrangingStore.set(on);
    setSelectedId(null);
    setPlacing(null);
  };
  // Leaving the screen always reopens the shop.
  useEffect(() => () => arrangingStore.set(false), []);

  const appeal = calculateStoreAppeal(state);
  const room = roomSpec(state.room);
  const nextRoom = ROOM_TIERS.find((t) => t.tier === state.room.tier + 1);
  const selected = state.fixtures.find((f) => f.id === selectedId) ?? null;
  const stands = standNames(state.fixtures);
  const opened = stands.find((s) => s.fixture.id === openDisplay);
  const lowStock = devicesOnDisplay(state).filter((d) => d.stock <= 3).sort((a, b) => a.stock - b.stock);
  const restockTarget = state.devices.find((d) => d.id === restocking);

  const beginPlacing = (kind: FixtureKind): void => {
    const spot = findOpenSpot(kind, state.room, state.fixtures);
    if (!spot) {
      toast('There is no room for that. Move or sell something first.', 'bad');
      return;
    }
    setSelectedId(null);
    setPlacing(spot);
    // The catalog sits below the shop on phones, so bring the floor back into view.
    if (!desktop) floor.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };
  const place = (f: Fixture): void => {
    const result = run((s) => placeFixture(s, f.kind, f.x, f.y, f.rot), { quiet: true });
    if (!result.ok) {
      toast(result.reason, 'bad');
      setPlacing(f);
      return;
    }
    setPlacing(null);
    setSelectedId(result.id ?? null);
    toast(`${FIXTURES[f.kind].label} placed`, 'good');
  };
  const move = (id: string, x: number, y: number, rot: 0 | 1): void => void run((s) => moveFixture(s, id, x, y, rot));
  const rotate = (): void => {
    if (placing) setPlacing({ ...placing, rot: placing.rot === 0 ? 1 : 0 });
    else if (selected && FIXTURES[selected.kind].mount === 'floor') move(selected.id, selected.x, selected.y, selected.rot === 0 ? 1 : 0);
  };
  const remove = (): void => {
    if (selected && run((s) => sellFixture(s, selected.id)).ok) setSelectedId(null);
  };
  const nudge = (dx: number, dy: number): void => {
    const f = placing ?? selected;
    if (!f) return;
    const wall = FIXTURES[f.kind].mount === 'wall';
    const along = dx !== 0 ? dx : dy;
    const next = wall ? (f.rot === 0 ? { ...f, x: f.x + along } : { ...f, y: f.y + along }) : { ...f, x: f.x + dx, y: f.y + dy };
    if (placing) setPlacing(next);
    else move(f.id, next.x, next.y, next.rot);
  };

  const active = placing ?? selected;
  const activeSpec = active ? FIXTURES[active.kind] : null;
  const canRotate = activeSpec !== null && (activeSpec.mount === 'wall' ? placing !== null : activeSpec.w !== activeSpec.d);

  return (
    <>
      <PageHeader
        title={room.label}
        note={arranging ? 'The shop is closed while you rearrange. Time is paused.' : undefined}
        actions={
          <Button tone={arranging ? 'primary' : 'default'} onClick={() => setArranging(!arranging)}>
            {arranging ? <Check size={18} aria-hidden /> : <Hammer size={17} aria-hidden />} {arranging ? 'Done' : 'Arrange shop'}
          </Button>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_350px]">
        <div ref={floor} className="min-w-0 scroll-mt-[calc(72px+env(safe-area-inset-top))]">
          <StoreCanvas
            arranging={arranging}
            selectedId={selectedId}
            placing={placing}
            onSelect={setSelectedId}
            onOpenDisplay={setOpenDisplay}
            onPreview={setPlacing}
            onPlace={place}
            onMove={move}
            onRotate={rotate}
            onRemove={remove}
            onCancel={() => {
              setPlacing(null);
              setSelectedId(null);
            }}
          />

          {!arranging && (
            <div className="mt-3 flex flex-wrap items-center justify-between gap-x-5 gap-y-3">
              {!desktop && (
                <div className="flex w-full items-center justify-between gap-3">
                  <span className="font-semibold">
                    Day {state.clock.day}, {formatClock(state.clock.minute)}
                  </span>
                  <div className="w-[190px]">
                    <SpeedControl />
                  </div>
                </div>
              )}
              <dl className="flex w-full flex-wrap justify-between gap-x-5 gap-y-3 lg:justify-start lg:gap-x-9">
                <Stat label="Visitors today" value={state.today.visitors} />
                <Stat label="Sold today" value={state.today.units} />
                <Stat label="Sales today" value={money.format(state.today.revenue)} />
              </dl>
              {desktop && state.speed === 0 && <Badge tone="warn">Paused</Badge>}
            </div>
          )}

          {arranging && (
            <Panel className="mt-3 p-3.5">
              {active && activeSpec ? (
                <div className="flex flex-wrap items-center gap-2">
                  <div className="mr-auto min-w-[150px]">
                    <p className="font-semibold">{activeSpec.label}</p>
                    <p className="text-[14px] text-ink-2">{placing ? `Tap a tile to place it for ${money.format(activeSpec.price)}` : 'Drag it, or use the arrows'}</p>
                  </div>
                  <div className="flex gap-1">
                    <IconButton label="Move up the room" onClick={() => nudge(0, -1)} className="border border-line-strong bg-raised"><ArrowUp size={17} className="rotate-45" /></IconButton>
                    <IconButton label="Move down the room" onClick={() => nudge(0, 1)} className="border border-line-strong bg-raised"><ArrowDown size={17} className="rotate-45" /></IconButton>
                    <IconButton label="Move left" onClick={() => nudge(-1, 0)} className="border border-line-strong bg-raised"><ArrowLeft size={17} className="rotate-45" /></IconButton>
                    <IconButton label="Move right" onClick={() => nudge(1, 0)} className="border border-line-strong bg-raised"><ArrowRight size={17} className="rotate-45" /></IconButton>
                  </div>
                  {canRotate && (
                    <Button small onClick={rotate}>
                      <RotateCw size={16} aria-hidden /> {activeSpec.mount === 'wall' ? 'Other wall' : 'Rotate'}
                    </Button>
                  )}
                  {placing ? (
                    <>
                      <Button small onClick={() => setPlacing(null)}>
                        <X size={16} aria-hidden /> Cancel
                      </Button>
                      <Button small tone="primary" onClick={() => place(placing)}>
                        Place here
                      </Button>
                    </>
                  ) : (
                    selected && (
                      <>
                        {activeSpec.stands > 0 && (
                          <Button small onClick={() => setOpenDisplay(selected.id)}>
                            Assign devices
                          </Button>
                        )}
                        {selected.kind !== 'checkout' && (
                          <Button small tone="danger" onClick={remove}>
                            <Trash2 size={16} aria-hidden /> Sell for {money.format(activeSpec.price * 0.5)}
                          </Button>
                        )}
                      </>
                    )
                  )}
                </div>
              ) : (
                <p className="text-ink-2">Select a piece to move it, or add something from the catalog. The red tiles by the door must stay clear.</p>
              )}
            </Panel>
          )}
        </div>

        {arranging ? (
          <aside className="grid content-start gap-4">
            <Panel className="p-5">
              <h2 className="mb-3 text-[18px]">Furniture</h2>
              <div className="mb-3 flex flex-wrap gap-1.5" role="group" aria-label="Furniture type">
                {GROUPS.map((g) => (
                  <button key={g} type="button" aria-pressed={g === group} onClick={() => setGroup(g)} className={cx('min-h-10 rounded-[8px] px-3 text-[14px] font-semibold', g === group ? 'bg-ink text-panel' : 'bg-sunk text-ink-2')}>
                    {g}
                  </button>
                ))}
              </div>
              <ul className="grid gap-2">
                {Object.values(FIXTURES)
                  .filter((f) => f.group === group && f.kind !== 'checkout')
                  .map((f) => {
                    const locked = f.minLevel > state.level;
                    const short = f.price > state.cash;
                    return (
                      <li key={f.kind} className={cx('rounded-[10px] border bg-raised p-3', placing?.kind === f.kind ? 'border-accent' : 'border-line-strong')}>
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <p className="font-semibold">{f.label}</p>
                            <p className="text-[14px] text-ink-2">{f.note}</p>
                          </div>
                          <Button small disabled={locked || short} aria-label={locked ? `${f.label}, unlocks at level ${f.minLevel}` : `Place ${f.label} for ${money.format(f.price)}`} onClick={() => beginPlacing(f.kind)}>
                            {locked ? `Level ${f.minLevel}` : money.format(f.price)}
                          </Button>
                        </div>
                        <p className="mt-1.5 text-[13px] text-ink-3">
                          {[f.traffic > 0 && `traffic +${f.traffic}`, f.conversion > 0 && `conversion +${f.conversion}`, f.prestige > 0 && `prestige +${f.prestige}`, f.upkeep > 0 && `${money.format(f.upkeep)} a day`].filter(Boolean).join(', ').replace(/^./, (c) => c.toUpperCase())}
                        </p>
                      </li>
                    );
                  })}
              </ul>
            </Panel>
            <Panel className="grid gap-4 p-5">
              <h2 className="text-[18px]">Room</h2>
              <Segmented<FloorStyle> label="Floor" value={state.room.floor} onChange={(floor) => run((s) => styleRoom(s, { floor }))} options={[{ value: 'oak', label: 'Oak' }, { value: 'concrete', label: 'Concrete' }, { value: 'terrazzo', label: 'Terrazzo' }]} />
              <Segmented<WallStyle> label="Walls" value={state.room.wall} onChange={(wall) => run((s) => styleRoom(s, { wall }))} options={[{ value: 'chalk', label: 'Chalk' }, { value: 'sage', label: 'Sage' }, { value: 'graphite', label: 'Graphite' }]} />
              {nextRoom ? (
                <div className="border-t border-line pt-4">
                  <p className="font-semibold">{nextRoom.label}</p>
                  <p className="text-[14px] text-ink-2">
                    {nextRoom.cols} by {nextRoom.rows} floor, up to {nextRoom.visitors[1]} visitors a day. Rent is {money.format(nextRoom.rentPerDay)} a day.
                  </p>
                  <Button small className="mt-3" disabled={state.level < nextRoom.minLevel || state.cash < nextRoom.upgradeCost} onClick={() => setUpgrading(true)}>
                    {state.level < nextRoom.minLevel ? `Unlocks at level ${nextRoom.minLevel}` : `Move for ${money.format(nextRoom.upgradeCost)}`}
                  </Button>
                </div>
              ) : (
                <p className="text-[14px] text-ink-2">This is the largest store available.</p>
              )}
            </Panel>
          </aside>
        ) : (
          <aside className="grid content-start gap-4">
            {lowStock.length > 0 && (
              <Panel className="p-5">
                <h2 className="mb-2 text-[18px]">Restock</h2>
                <ul className="divide-y divide-line">
                  {lowStock.map((d) => (
                    <li key={d.id} className="flex items-center justify-between gap-3 py-2">
                      <div className="min-w-0">
                        <p className="truncate font-semibold">{d.name}</p>
                        <p className={cx('text-[14px]', d.stock === 0 ? 'text-bad' : 'text-warn')}>{d.stock === 0 ? 'Sold out' : `${d.stock} left`}</p>
                      </div>
                      <Button small tone={d.stock === 0 ? 'primary' : 'default'} onClick={() => setRestocking(d.id)}>
                        Build units
                      </Button>
                    </li>
                  ))}
                </ul>
              </Panel>
            )}
            <Panel className="p-5">
              <h2 className="mb-3 text-[18px]">On display</h2>
              {stands.length === 0 ? (
                <Notice tone="info" action={<button type="button" className="font-semibold text-accent" onClick={() => setArranging(true)}>Arrange</button>}>
                  Add a table, pedestal or kiosk to show devices.
                </Notice>
              ) : (
                <ul className="grid gap-3.5">
                  {stands.map(({ fixture, name }) => (
                    <li key={fixture.id}>
                      <p className="mb-1.5 text-[14px] text-ink-2">{name}</p>
                      <div className="grid gap-1.5">
                        {fixture.deviceIds.map((_, i) => (
                          <StandSelect key={i} fixture={fixture} name={name} index={i} />
                        ))}
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
            <Panel className="p-5">
              <h2 className="mb-3 text-[18px]">Shop appeal</h2>
              <div className="grid gap-3">
                <Meter label="Foot traffic" value={appeal.traffic} />
                <Meter label="Demo conversion" value={appeal.conversion} />
                <Meter label="Prestige" value={appeal.prestige} />
              </div>
              <dl className="mt-4 grid grid-cols-2 gap-4">
                <Stat label="Visitors expected" value={`${appeal.visitorsPerDay} a day`} />
                <Stat label="Rent and upkeep" value={`${money.format(appeal.rentPerDay + appeal.upkeepPerDay)} a day`} />
              </dl>
              {appeal.tips[0] && (
                <div className="mt-4">
                  <Notice tone="info">{appeal.tips[0]}</Notice>
                </div>
              )}
            </Panel>
            <Panel className="p-5">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-[18px]">Latest feedback</h2>
                <Button small tone="quiet" className="-mr-3" onClick={() => go('reviews')}>
                  See all
                </Button>
              </div>
              {state.reviews.length === 0 ? (
                <p className="text-ink-2">Reviews appear here as shoppers leave.</p>
              ) : (
                <ul className="divide-y divide-line">
                  {state.reviews.slice(0, 4).map((r) => (
                    <li key={r.id} className="py-2.5">
                      <div className="flex items-center justify-between gap-3">
                        <span className="text-[14px] font-semibold">{PERSONAS[r.persona].label}</span>
                        <Stars rating={r.rating} />
                      </div>
                      <p className="text-[14px] text-ink-2">{r.text}</p>
                    </li>
                  ))}
                </ul>
              )}
            </Panel>
          </aside>
        )}
      </div>

      {opened && <DisplaySheet fixture={opened.fixture} name={opened.name} onClose={() => setOpenDisplay(null)} />}
      {restockTarget && <BuildUnitsSheet device={restockTarget} onClose={() => setRestocking(null)} />}
      {upgrading && nextRoom && (
        <Confirm
          title={`Move to the ${nextRoom.label.toLowerCase()}?`}
          action={`Move for ${money.format(nextRoom.upgradeCost)}`}
          onClose={() => setUpgrading(false)}
          onConfirm={() => run(upgradeRoom)}
        >
          Your furniture comes with you. Rent rises from {money.format(room.rentPerDay)} to {money.format(nextRoom.rentPerDay)} a day, and you cannot move back.
        </Confirm>
      )}
      <p className="sr-only" aria-live="polite">
        {arranging ? 'Arranging' : `${gameStore.get().devices.filter((d) => d.status === 'active').length} device classes: ${[...new Set(devicesOnDisplay(state).map((d) => CATEGORIES[d.category].label))].join(', ')}`}
      </p>
    </>
  );
};
