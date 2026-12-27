import { CirclePlus, FilePlus2, Lock, Power, Save, Sparkles, Trash2, Wand2 } from 'lucide-react';
import { useState } from 'react';
import { CATEGORY_ICON, DeviceThumb, ExplodedView } from '../components/art';
import { BatchPicker } from '../components/BuildUnits';
import { Badge, Button, Choice, Confirm, EmptyState, Field, Meter, Notice, PageHeader, Panel, PriceInput, Select, Sheet, Stat } from '../components/ui';
import { SummaryRow } from '../components/WizardFrame';
import { CATALOG } from '../engine/catalog';
import { CATEGORIES, CATEGORY_IDS, slotLabel, slotsFor, subScoreLabel, TIER_LABEL, type SubScoreId } from '../engine/categories';
import { resolveOs, resolveParts, runBootTest, statsForBuild, suggestPrice, validateDevice, validateHardware } from '../engine/devices';
import { batchCost } from '../engine/economy';
import { formatPercent, formatTemp, formatWatts, formatWeight, fromDisplay, toDisplay } from '../engine/money';
import { checkOsCompatibility, osThemeColor } from '../engine/os';
import { describeCapacity } from '../engine/parts';
import { FINISHES, STARTER_BLUEPRINTS } from '../engine/starter';
import type { DeviceBuild, DeviceCategory, Part, SlotId } from '../engine/types';
import { useMoney } from '../lib/hooks';
import { newBench, releaseFromBench, saveDraft, setBench } from '../store/actions';
import { changeBench } from '../store/bench';
import { run, useGame } from '../store/gameStore';
import { go, openPartWizard } from '../store/uiStore';
import { OsBadge } from './OsView';

const SCORE_ORDER: SubScoreId[] = ['performance', 'media', 'endurance', 'build', 'thermal', 'software'];

const Section = ({ n, title, note, action, children }: { n: number; title: string; note?: string; action?: React.ReactNode; children: React.ReactNode }) => (
  <Panel className="p-5">
    <div className="mb-4 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
      <div className="flex gap-3">
        <span className="mt-px grid size-6 shrink-0 place-items-center rounded-[7px] bg-ink text-[13.5px] font-bold text-panel">{n}</span>
        <div>
          <h2 className="text-[18px]">{title}</h2>
          {note && <p className="mt-0.5 text-[14px] text-ink-2">{note}</p>}
        </div>
      </div>
      {action}
    </div>
    {children}
  </Panel>
);

/* ---------- Part picker ---------- */

const PartPicker = ({ build, slot, onPick, onClose }: { build: DeviceBuild; slot: SlotId; onPick: (partId: string | undefined) => void; onClose: () => void }) => {
  const money = useMoney();
  const state = useGame((s) => s);
  const label = slotLabel(build.category, slot);
  const current = build.parts[slot];
  const fits = (p: Part): boolean => p.slot === slot && p.categories.includes(build.category);
  const custom = state.parts.filter(fits);
  const stock = CATALOG.filter(fits);

  const row = (p: Part) => {
    // Only surface trouble this choice would cause, not slots that are still empty.
    const trouble = validateHardware({ ...build, parts: { ...build.parts, [slot]: p.id } }, state, state.level).find((i) => (i.code === 'thermal' || i.code === 'power') && i.severity === 'error');
    const locked = p.minLevel > state.level;
    const facts = [`Score ${p.performance}`, p.power > 0 ? `${formatWatts(p.power)} draw` : null, p.heat > 0 ? `${formatWatts(p.heat)} heat` : null, `${formatPercent(p.yield)} yield`].filter(Boolean).join(', ');
    return (
      <Choice
        key={p.id}
        selected={current === p.id}
        locked={locked ? `Unlocks at company level ${p.minLevel}` : null}
        title={
          <span className="flex flex-wrap items-center gap-1.5">
            {p.name}
            {p.origin === 'custom' ? <Badge tone="accent">Custom</Badge> : <Badge>{TIER_LABEL[p.tier]}</Badge>}
            {locked && <Lock size={14} className="text-ink-3" aria-hidden />}
          </span>
        }
        note={
          <>
            {describeCapacity(p.capacity) && <span className="block text-ink">{describeCapacity(p.capacity)}</span>}
            <span className="block">{facts}</span>
            {trouble && <span className="mt-1 block font-semibold text-bad">{trouble.message}</span>}
          </>
        }
        aside={money.format(p.cost)}
        onSelect={() => {
          onPick(p.id);
          onClose();
        }}
      />
    );
  };

  return (
    <Sheet
      wide
      title={`Choose ${/^[aeiou]/i.test(label) || label === 'SoC' || label === 'SiP' ? 'an' : 'a'} ${label === label.toUpperCase() || label.startsWith('S') ? label : label.toLowerCase()}`}
      onClose={onClose}
      footer={
        <>
          {current && (
            <Button
              tone="danger"
              onClick={() => {
                onPick(undefined);
                onClose();
              }}
            >
              <Trash2 size={16} aria-hidden /> Remove part
            </Button>
          )}
          <Button
            tone="primary"
            onClick={() => {
              onClose();
              openPartWizard({ category: build.category, slot, forBench: true });
            }}
          >
            <CirclePlus size={17} aria-hidden /> Design your own
          </Button>
        </>
      }
    >
      <p className="mb-4 text-ink-2">{slotsFor(build.category).find((s) => s.id === slot)?.hint}</p>
      {custom.length > 0 && (
        <>
          <h3 className="mb-2 text-[15px]">Your parts</h3>
          <div className="mb-5 grid gap-2">{custom.map(row)}</div>
        </>
      )}
      <h3 className="mb-2 text-[15px]">Stock parts</h3>
      <div className="grid gap-2">{stock.map(row)}</div>
    </Sheet>
  );
};

/* ---------- Bench ---------- */

export const BenchView = () => {
  const money = useMoney();
  const state = useGame((s) => s);
  const { build, editingId } = state.bench;
  const [picking, setPicking] = useState<SlotId | null>(null);
  const [quantity, setQuantity] = useState(10);
  const [releasing, setReleasing] = useState(false);

  const spec = CATEGORIES[build.category];
  const parts = resolveParts(build, state);
  const bySlot = Object.fromEntries(parts.map((p) => [p.slot, p])) as Partial<Record<SlotId, Part>>;
  const os = resolveOs(build, state);
  const stats = statsForBuild(build, state);
  const boot = runBootTest(build, state);
  const issues = validateDevice(build, state, editingId);
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const filled = parts.length;
  const total = spec.slots.length;
  const systems = state.systems.filter((o) => !o.archived || o.id === build.osId);
  const compatible = systems.map((o) => ({ os: o, compat: checkOsCompatibility(o, build.category, parts) })).sort((a, b) => Number(b.compat.status !== 'incompatible') - Number(a.compat.status !== 'incompatible'));
  const suggested = suggestPrice(stats);
  const portfolios = state.portfolios.filter((p) => !p.archived);
  const cost = quantity > 0 ? batchCost(stats.unitCost, quantity) : 0;
  const tooDear = cost > state.cash;

  const update = (change: Partial<DeviceBuild>): void => void run((s) => setBench(s, { ...s.bench.build, ...change }), { quiet: true });
  const switchTo = (category: DeviceCategory): void => {
    if (category !== build.category) changeBench((s) => newBench(s, category));
  };
  const setPart = (slot: SlotId, id: string | undefined): void => {
    const next = { ...build.parts };
    if (id === undefined) delete next[slot];
    else next[slot] = id;
    update({ parts: next });
  };
  const release = (): void => {
    const result = run((s) => releaseFromBench(s, quantity));
    setReleasing(false);
    if (result.ok) go('portfolios');
  };

  return (
    <>
      <PageHeader
        title="Assembly bench"
        note={editingId ? `Editing the draft ${state.devices.find((d) => d.id === editingId)?.name ?? ''}.` : 'Fill every slot, flash a system, then set a price and build.'}
        actions={
          <>
            <Button onClick={() => changeBench((s) => newBench(s, build.category))}>
              <FilePlus2 size={17} aria-hidden /> New build
            </Button>
            <Button onClick={() => run(saveDraft)}>
              <Save size={17} aria-hidden /> Save draft
            </Button>
          </>
        }
      />
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_320px] lg:gap-5 xl:grid-cols-[minmax(0,1fr)_350px]">
        <div className="grid min-w-0 gap-4 lg:gap-5">
          <Section n={1} title="Device class">
            <div className="grid grid-cols-5 gap-2" role="group" aria-label="Device class">
              {CATEGORY_IDS.map((c) => {
                const Icon = CATEGORY_ICON[c];
                return (
                  <button key={c} type="button" aria-pressed={build.category === c} onClick={() => switchTo(c)} className={`flex min-h-[64px] flex-col items-center justify-center gap-1.5 rounded-[10px] border text-[13px] font-semibold ${build.category === c ? 'border-accent bg-accent-soft' : 'border-line-strong bg-raised'}`}>
                    <Icon size={21} aria-hidden />
                    {CATEGORIES[c].label}
                  </button>
                );
              })}
            </div>
          </Section>

          <Section n={2} title="Parts" note={`${filled} of ${total} slots filled`}>
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <span className="flex items-center gap-1.5 text-[14px] text-ink-2">
                <Wand2 size={15} aria-hidden /> Fill with
              </span>
              {STARTER_BLUEPRINTS.filter((b) => b.category === build.category).map((b) => (
                <Button key={b.id} small title={b.note} onClick={() => update({ parts: b.parts })}>
                  {b.label}
                </Button>
              ))}
              {filled > 0 && (
                <Button small tone="quiet" onClick={() => update({ parts: {} })}>
                  Clear
                </Button>
              )}
            </div>
            <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] xl:items-start">
              <div className="mx-auto w-full max-w-[440px]">
                <ExplodedView category={build.category} parts={bySlot} selected={picking} finish={build.finish} onSelect={setPicking} />
              </div>
              <ul className="divide-y divide-line rounded-[10px] border border-line-strong bg-raised">
                {spec.slots.map((s) => {
                  const part = bySlot[s.id];
                  return (
                    <li key={s.id}>
                      <button type="button" onClick={() => setPicking(s.id)} className="flex min-h-[58px] w-full items-center gap-3 px-3.5 py-2.5 text-left hover:bg-sunk">
                        <span aria-hidden className={`size-2.5 shrink-0 rounded-[3px] ${part ? (part.origin === 'custom' ? 'bg-accent' : 'bg-ink-2') : 'border-[1.5px] border-dashed border-ink-3'}`} />
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13px] text-ink-2">{s.label}</span>
                          <span className={`block truncate font-semibold ${part ? '' : 'text-accent'}`}>{part ? part.name : 'Choose a part'}</span>
                        </span>
                        {part && <span className="text-[14px] font-semibold">{money.format(part.cost)}</span>}
                      </button>
                    </li>
                  );
                })}
              </ul>
            </div>
          </Section>

          <Section n={3} title="Operating system" note="Pick a system to flash. The boot test runs as soon as it fits.">
            {systems.length === 0 ? (
              <EmptyState title="You have no operating system yet" action={<Button tone="primary" onClick={() => go('os')}>Open OS studio</Button>}>
                Your build stays on the bench while you make one.
              </EmptyState>
            ) : (
              <div className="grid gap-2">
                {compatible.map(({ os: o, compat }) => (
                  <Choice
                    key={o.id}
                    selected={build.osId === o.id}
                    locked={compat.status === 'incompatible' && build.osId !== o.id ? compat.reasons[0] : null}
                    title={
                      <span className="flex items-center gap-2.5">
                        <OsBadge os={o} size={26} />
                        {o.name} {o.version}
                      </span>
                    }
                    note={
                      compat.status === 'compatible'
                        ? `Leaves ${compat.ramFreeGb} of ${compat.ramTotalGb} GB RAM and ${compat.storageFreeGb} of ${compat.storageTotalGb} GB storage free`
                        : (compat.reasons[0] ?? '')
                    }
                    aside={compat.status === 'compatible' ? `${compat.score}% match` : undefined}
                    onSelect={() => update({ osId: build.osId === o.id ? null : o.id })}
                  />
                ))}
              </div>
            )}
            {os && (
              <div className="mt-4">
                {boot ? (
                  <div className="rounded-[10px] bg-strip p-4 text-strip-ink">
                    <p className="flex items-center gap-2 font-semibold">
                      <Power size={16} style={{ color: '#72d79b' }} aria-hidden /> Boot test passed
                    </p>
                    <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      {[
                        ['Boot time', `${boot.bootSeconds} s`],
                        ['Thermal score', boot.thermalScore],
                        ['Experience', boot.uxRating],
                        ['Compatibility', `${boot.compatibility.score}%`],
                      ].map(([k, v]) => (
                        <div key={k}>
                          <dt className="text-[13px] text-strip-dim">{k}</dt>
                          <dd className="text-[20px] font-semibold">{v}</dd>
                        </div>
                      ))}
                    </dl>
                    <p className="mt-3 text-[14px] text-strip-dim">{boot.verdict}</p>
                  </div>
                ) : (
                  <Notice tone="warn">{checkOsCompatibility(os, build.category, parts).reasons[0] ?? 'Fill the remaining slots to run the boot test.'}</Notice>
                )}
              </div>
            )}
          </Section>

          <Section n={4} title="Name, price and stock">
            <div className="grid gap-5 sm:grid-cols-2">
              <Field label="Device name" error={build.name.trim() !== '' ? (errors.find((e) => e.code === 'name-taken')?.message ?? null) : null}>
                {(props) => <input {...props} className="field" maxLength={26} value={build.name} placeholder={`Arc ${spec.label}`} onChange={(e) => update({ name: e.target.value })} />}
              </Field>
              <Field label="Portfolio">
                {(props) => (
                  <Select {...props} value={build.portfolioId} onChange={(e) => update({ portfolioId: e.target.value })}>
                    {portfolios.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </Select>
                )}
              </Field>
              <Field label="Price" hint={stats.complete && os ? `Market value is about ${money.format(stats.marketValue)}.` : 'Finish the parts and system to see market value.'}>
                {(props) => (
                  <span className="flex gap-2">
                    <span className="flex-1">
                      <PriceInput {...props} usd={build.price} prefix={money.currency} toDisplay={(v) => toDisplay(v, money.currency)} fromDisplay={(v) => fromDisplay(v, money.currency)} onChange={(price) => update({ price })} />
                    </span>
                    <Button disabled={!stats.complete || !os} onClick={() => update({ price: suggested })} title={`Use ${money.format(suggested)}`}>
                      <Sparkles size={16} aria-hidden /> Suggest
                    </Button>
                  </span>
                )}
              </Field>
              <fieldset>
                <legend className="mb-1.5 text-[14px] font-semibold">Finish</legend>
                <div className="flex flex-wrap gap-2">
                  {FINISHES.map((f) => (
                    <button key={f.id} type="button" aria-label={f.label} title={f.label} aria-pressed={build.finish === f.id} onClick={() => update({ finish: f.id })} className={`grid size-11 place-items-center rounded-[10px] border-2 ${build.finish === f.id ? 'border-accent' : 'border-transparent'}`}>
                      <span className="size-8 rounded-[7px] border border-line-strong" style={{ background: f.color }} />
                    </button>
                  ))}
                </div>
              </fieldset>
            </div>
            <p className="mb-2 mt-6 text-[14px] font-semibold">First batch</p>
            <BatchPicker allowNone unitCost={stats.unitCost} quantity={quantity} onChange={setQuantity} />
          </Section>
        </div>

        <aside id="bench-review" className="grid scroll-mt-[calc(72px+env(safe-area-inset-top))] gap-4 self-start lg:sticky lg:top-[calc(80px+env(safe-area-inset-top))]">
          <Panel className="p-5">
            <div className="flex items-center gap-3">
              <DeviceThumb category={build.category} finish={build.finish} {...(os ? { glow: osThemeColor(os.theme) } : {})} />
              <div className="min-w-0 flex-1">
                <h2 className="truncate text-[18px]">{build.name.trim() || `Unnamed ${spec.label === 'PC' ? 'PC' : spec.label.toLowerCase()}`}</h2>
                <p className="text-[14px] text-ink-2">{errors.length === 0 ? 'Ready to release' : `${errors.length} ${errors.length === 1 ? 'thing' : 'things'} to fix`}</p>
              </div>
              <div className="text-right">
                <div className="text-[28px] font-bold leading-none [font-stretch:114%]">{stats.complete ? stats.overall : '–'}</div>
                <div className="text-[12.5px] text-ink-3">Overall</div>
              </div>
            </div>
            <div className="mt-4 grid gap-2.5">
              {SCORE_ORDER.map((id) => (
                <Meter key={id} label={subScoreLabel(build.category, id)} value={stats.scores[id]} />
              ))}
            </div>
            <div className="mt-4 grid gap-2.5 border-t border-line pt-4">
              <Meter label="Power budget" value={stats.powerRatio * 100} display={stats.powerLimit > 0 ? `${formatWatts(stats.peakPower)} of ${formatWatts(stats.powerLimit)}` : 'No supply yet'} tone={stats.powerRatio > 1 ? 'bad' : stats.powerRatio > 0.9 ? 'warn' : 'good'} />
              <Meter label="Heat against cooling" value={stats.thermalRatio * 100} display={`${formatWatts(stats.heat)} of ${formatWatts(stats.coolingCapacity)}`} tone={stats.thermalRatio > 1.25 ? 'bad' : stats.thermalRatio > 1 ? 'warn' : 'good'} />
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3 border-t border-line pt-4">
              <Stat label="Unit cost" value={money.format(stats.unitCost)} />
              <Stat label="Profit per sale" value={build.price > 0 ? money.format(build.price - stats.unitCost) : 'Set a price'} tone={build.price > 0 ? (build.price < stats.unitCost ? 'bad' : 'good') : undefined} />
              <Stat label="Defect rate" value={formatPercent(stats.defectRate, 1)} />
              <Stat label={build.category === 'pc' ? 'Core temperature' : 'Surface temperature'} value={formatTemp(stats.surfaceTempC, state.settings.units)} />
              {spec.targetHours !== null && <Stat label="Battery life" value={stats.batteryHours === null ? 'No battery' : `${stats.batteryHours} h`} />}
              <Stat label="Weight" value={formatWeight(stats.weightGrams, state.settings.units)} />
            </dl>
          </Panel>
          <Panel className="p-5">
            {issues.length > 0 ? (
              <>
                <h2 className="mb-3 text-[17px]">{errors.length > 0 ? 'Before you can release' : 'Worth a look'}</h2>
                <ul className="grid gap-2">
                  {[...errors, ...warnings].map((i, n) => (
                    <li key={`${i.code}-${i.slot ?? n}`}>
                      <Notice
                        tone={i.severity === 'error' ? 'bad' : 'warn'}
                        action={
                          i.slot ? (
                            <button type="button" className="min-h-6 shrink-0 font-semibold text-accent" onClick={() => setPicking(i.slot as SlotId)}>
                              Fix
                            </button>
                          ) : undefined
                        }
                      >
                        {i.message}
                      </Notice>
                    </li>
                  ))}
                </ul>
              </>
            ) : (
              <Notice tone="good">Every check passed.</Notice>
            )}
            <Button tone="primary" className="mt-4 w-full" disabled={errors.length > 0 || tooDear} onClick={() => setReleasing(true)}>
              {quantity > 0 ? `Release and build ${quantity}` : 'Release to catalog'}
            </Button>
            <p className={`mt-2 text-[14px] ${tooDear ? 'text-bad' : 'text-ink-2'}`}>
              {errors.length > 0 ? 'Fix the items above to release. You can save a draft any time.' : tooDear ? `This batch costs ${money.format(cost)} and you have ${money.format(state.cash)}.` : quantity > 0 ? `The first batch costs ${money.format(cost)}.` : 'You can build units later from Portfolios.'}
            </p>
          </Panel>
        </aside>
      </div>

      <button
        type="button"
        onClick={() => document.getElementById('bench-review')?.scrollIntoView({ behavior: 'smooth', block: 'start' })}
        className="glass sticky bottom-[calc(62px+env(safe-area-inset-bottom))] z-20 mt-4 block w-full rounded-[14px] border border-line px-2.5 pt-2.5 text-left shadow-[var(--shadow)] lg:hidden"
      >
        <SummaryRow
          items={[
            { label: 'Overall', value: stats.complete ? stats.overall : '–' },
            { label: 'Unit cost', value: money.format(stats.unitCost) },
            { label: 'Profit', value: build.price > 0 ? money.format(build.price - stats.unitCost) : '–', ...(build.price > 0 && build.price < stats.unitCost ? { tone: 'bad' as const } : {}) },
            { label: 'Checks', value: errors.length > 0 ? `${errors.length} to fix` : 'All passed', ...(errors.length > 0 ? { tone: 'warn' as const } : {}) },
          ]}
        />
      </button>

      {picking && <PartPicker build={build} slot={picking} onPick={(id) => setPart(picking, id)} onClose={() => setPicking(null)} />}
      {releasing && (
        <Confirm title={`Release ${build.name.trim()}?`} action="Release" onClose={() => setReleasing(false)} onConfirm={release}>
          The hardware and system are locked once released. You can still change the price, build more units or clone it into a new revision.
        </Confirm>
      )}
    </>
  );
};
