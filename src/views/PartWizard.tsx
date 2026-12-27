import { CircleCheck, CircleDashed, FlaskConical, TriangleAlert } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORY_ICON } from '../components/art';
import { Badge, Button, Choice, Field, Meter, Notice, Panel, Segmented, Slider, Stat } from '../components/ui';
import { WizardFrame, type WizardStep } from '../components/WizardFrame';
import { CATEGORIES, CATEGORY_IDS, slotLabel, slotsFor, TIER_LABEL } from '../engine/categories';
import { formatPercent, formatWatts } from '../engine/money';
import {
  ARCHITECTURES,
  calculateCustomPart,
  defaultRecipe,
  describeCapacity,
  getRndBudget,
  materialHeading,
  materialsFor,
  maxTargetForLevel,
  RND_BUDGETS,
  shareableWith,
  tuningPointsUsed,
} from '../engine/parts';
import { referenceParts } from '../engine/catalog';
import type { DeviceCategory, PartRecipe, PartTuning, SlotId } from '../engine/types';
import { useMoney } from '../lib/hooks';
import { createPart, setBench } from '../store/actions';
import { gameStore, run, useGame } from '../store/gameStore';
import { go, type WizardRequest } from '../store/uiStore';

const signed = (v: number): string => (v > 0 ? `+${v}` : String(v));

export const PartWizard = ({ request, onClose }: { request: WizardRequest; onClose: () => void }) => {
  const money = useMoney();
  const level = useGame((s) => s.level);
  const cash = useGame((s) => s.cash);
  const parts = useGame((s) => s.parts);
  const [step, setStep] = useState(0);
  const [recipe, setRecipe] = useState<PartRecipe>(() => defaultRecipe(request.category, request.slot));
  /** The recipe the last prototype test was run on. Any edit makes it stale. */
  const [tested, setTested] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const preview = calculateCustomPart(recipe, level);
  const { part, issues } = preview;
  const errors = issues.filter((i) => i.severity === 'error');
  const warnings = issues.filter((i) => i.severity === 'warning');
  const designKey = JSON.stringify({ ...recipe, name: '' });
  const passed = tested === designKey;
  const category = CATEGORIES[recipe.category];
  const label = slotLabel(recipe.category, recipe.slot);

  const update = (change: Partial<PartRecipe>): void => setRecipe((r) => ({ ...r, ...change }));
  const tune = (key: keyof PartTuning, value: number): void => {
    // Stop at the budget instead of letting a slider spend points that do not exist.
    setRecipe((r) => {
      const next = { ...r, tuning: { ...r.tuning, [key]: value } };
      const budget = getRndBudget(r.rndBudget).points;
      while (tuningPointsUsed(next) > budget && next.tuning[key] !== 0) {
        next.tuning = { ...next.tuning, [key]: next.tuning[key] - Math.sign(next.tuning[key]) };
      }
      return next;
    });
  };
  const chooseSlot = (cat: DeviceCategory, slot: SlotId): void => setRecipe((r) => ({ ...defaultRecipe(cat, slot), name: r.name }));

  const checks = [
    { label: 'Fits the slot and connector', detail: `${category.label}, ${label}` },
    { label: 'Unit cost estimate', detail: `${money.format(part.cost)} per unit` },
    { label: 'Thermal soak', detail: part.heat > 0 ? `${formatWatts(part.heat)} of heat at full load` : 'Releases no heat' },
    { label: 'Yield sample', detail: `${formatPercent(preview.defectRisk, 1)} of units fail inspection` },
    { label: 'Drop and wear', detail: `Durability ${part.durability} of 100` },
  ];
  useEffect(() => {
    if (progress === null) return;
    if (progress >= checks.length) {
      setTested(designKey);
      setProgress(null);
      return;
    }
    const timer = window.setTimeout(() => setProgress((p) => (p === null ? null : p + 1)), 240);
    return () => window.clearTimeout(timer);
  }, [progress, checks.length, designKey]);

  const cleanName = recipe.name.trim();
  const nameTaken = parts.some((p) => p.name.toLowerCase() === cleanName.toLowerCase());
  const nameProblem = cleanName === '' ? 'Name the blueprint to continue.' : nameTaken ? `You already have a part called ${cleanName}.` : null;
  const firstError = (codes: string[]): string | null => errors.find((e) => codes.includes(e.code))?.message ?? null;

  const save = (): void => {
    const result = run((s) => createPart(s, recipe));
    if (!result.ok || !result.id) return;
    const id = result.id;
    const { build } = gameStore.get().bench;
    if (request.forBench && part.categories.includes(build.category) && slotsFor(build.category).some((s) => s.id === recipe.slot)) {
      run((s) => setBench(s, { ...s.bench.build, parts: { ...s.bench.build.parts, [recipe.slot]: id } }), { quiet: true });
      onClose();
      go('bench');
      return;
    }
    onClose();
  };

  const refs = referenceParts(recipe.category, recipe.slot);
  const share = shareableWith(recipe.category, recipe.slot);
  const steps: WizardStep[] = [
    {
      id: 'fit',
      title: 'Choose where it fits',
      guide: 'A part is made for one device class and one slot. Start with the device you want to improve.',
      blocker: firstError(['slot']),
      content: (
        <div className="grid gap-5">
          <div className="grid grid-cols-5 gap-2" role="group" aria-label="Device class">
            {CATEGORY_IDS.map((c) => {
              const Icon = CATEGORY_ICON[c];
              const active = recipe.category === c;
              return (
                <button key={c} type="button" aria-pressed={active} onClick={() => chooseSlot(c, (slotsFor(c).find((s) => s.id === recipe.slot) ?? slotsFor(c)[0])?.id ?? 'cpu')} className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-[10px] border text-[13px] font-semibold ${active ? 'border-accent bg-accent-soft' : 'border-line-strong bg-raised'}`}>
                  <Icon size={21} aria-hidden />
                  {CATEGORIES[c].label}
                </button>
              );
            })}
          </div>
          <div className="grid gap-2 sm:grid-cols-2">
            {slotsFor(recipe.category).map((s) => (
              <Choice key={s.id} selected={recipe.slot === s.id} title={s.label} note={s.hint} onSelect={() => chooseSlot(recipe.category, s.id)} />
            ))}
          </div>
          {share.length > 0 && (
            <div>
              <p className="mb-2 font-semibold">Also certify it for</p>
              <div className="flex flex-wrap gap-2">
                {share.map((c) => {
                  const on = recipe.alsoFits.includes(c);
                  return (
                    <Button key={c} small tone={on ? 'primary' : 'default'} aria-pressed={on} onClick={() => update({ alsoFits: on ? recipe.alsoFits.filter((x) => x !== c) : [...recipe.alsoFits, c] })}>
                      {CATEGORIES[c].plural}
                    </Button>
                  );
                })}
              </div>
              <p className="mt-2 text-[14px] text-ink-2">Adds 6% to unit and R&D cost, and lets you use one blueprint in both.</p>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'design',
      title: 'Pick the design and target',
      guide: 'The architecture and material set the character of the part. The target decides how ambitious it is. Watch the live numbers as you choose.',
      blocker: firstError(['arch-level', 'material-level', 'target-level']),
      content: (
        <div className="grid gap-6">
          <fieldset>
            <legend className="mb-2 font-semibold">Architecture</legend>
            <div className="grid gap-2 sm:grid-cols-2">
              {ARCHITECTURES[recipe.slot].map((a) => (
                <Choice key={a.id} selected={recipe.architectureId === a.id} locked={a.minLevel > level ? `Unlocks at level ${a.minLevel}` : null} title={a.label} note={a.note} onSelect={() => update({ architectureId: a.id })} />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 font-semibold">{materialHeading(recipe.slot)}</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {materialsFor(recipe.slot).map((m) => (
                <Choice key={m.id} selected={recipe.materialId === m.id} locked={m.minLevel > level ? `Unlocks at level ${m.minLevel}` : null} title={m.label} note={m.note} onSelect={() => update({ materialId: m.id })} />
              ))}
            </div>
          </fieldset>
          <div>
            <Slider label="Target spec" value={recipe.target} min={0} max={maxTargetForLevel(level)} step={1} display={`${recipe.target}, ${TIER_LABEL[part.tier]}${describeCapacity(part.capacity) ? `, ${describeCapacity(part.capacity)}` : ''}`} low="Simple and cheap" high={level < 4 ? `Level ${level} limit` : 'State of the art'} onChange={(target) => update({ target })} />
          </div>
        </div>
      ),
    },
    {
      id: 'tune',
      title: 'Tune it within your R&D budget',
      guide: 'Moving any slider away from the middle spends engineering points. A larger budget buys more points.',
      blocker: firstError(['points', 'budget-level']),
      content: (
        <div className="grid gap-6">
          <fieldset>
            <legend className="mb-2 font-semibold">R&D budget</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {RND_BUDGETS.map((b) => (
                <Choice key={b.id} selected={recipe.rndBudget === b.id} locked={b.minLevel > level ? `Unlocks at level ${b.minLevel}` : null} title={b.label} note={`${b.points} points`} aside={money.compact(b.baseCost)} onSelect={() => {
                  const over = tuningPointsUsed(recipe) > b.points;
                  update({ rndBudget: b.id, ...(over ? { tuning: defaultRecipe(recipe.category, recipe.slot).tuning } : {}) });
                }} />
              ))}
            </div>
          </fieldset>
          <Meter label="Engineering points used" value={preview.pointsUsed} max={preview.pointsTotal} display={`${preview.pointsUsed} of ${preview.pointsTotal}`} tone={preview.pointsUsed >= preview.pointsTotal ? 'warn' : 'accent'} />
          <Slider label="Speed or efficiency" value={recipe.tuning.clock} min={-5} max={5} display={signed(recipe.tuning.clock)} low="Cooler, frugal" high="Faster, hotter" onChange={(v) => tune('clock', v)} />
          <Slider label="Cost or yield" value={recipe.tuning.yieldBias} min={-5} max={5} display={signed(recipe.tuning.yieldBias)} low="Cheaper units" high="Fewer defects" onChange={(v) => tune('yieldBias', v)} />
          <Slider label="Durability" value={recipe.tuning.durability} min={0} max={10} display={recipe.tuning.durability} low="Standard" high="Hardened" onChange={(v) => tune('durability', v)} />
        </div>
      ),
    },
    {
      id: 'prototype',
      title: 'Test the prototype',
      guide: 'Build one sample and run it through quality control. If you change the design later, test it again.',
      blocker: errors[0]?.message ?? (!passed ? 'Run the prototype test to continue.' : nameProblem),
      content: (
        <div className="grid gap-5">
          <ul className="divide-y divide-line rounded-[10px] border border-line-strong bg-raised">
            {checks.map((c, i) => {
              const finished = passed || (progress !== null && i < progress);
              return (
                <li key={c.label} className="flex items-center gap-3 px-4 py-3">
                  {finished ? <CircleCheck size={19} className="shrink-0 text-good" aria-label="Done" /> : <CircleDashed size={19} className={`shrink-0 text-ink-3 ${progress === i ? 'animate-spin' : ''}`} aria-label="Waiting" />}
                  <span className="grid flex-1 gap-x-4 sm:flex sm:items-baseline sm:justify-between">
                    <span className="font-semibold">{c.label}</span>
                    <span className="text-[14px] text-ink-2 sm:text-right">{finished ? c.detail : 'Not tested yet'}</span>
                  </span>
                </li>
              );
            })}
          </ul>
          <Button tone={passed ? 'default' : 'primary'} disabled={progress !== null || errors.length > 0} onClick={() => { setTested(null); setProgress(0); }} className="justify-self-start">
            <FlaskConical size={17} aria-hidden /> {progress !== null ? 'Testing' : passed ? 'Test again' : 'Run prototype test'}
          </Button>
          {passed && (
            <>
              <Notice tone={warnings.length > 0 ? 'warn' : 'good'}>
                {warnings.length > 0 ? `The prototype works, with ${warnings.length} ${warnings.length === 1 ? 'warning' : 'warnings'}. You can continue or go back and adjust.` : 'The prototype passed every check.'}
              </Notice>
              <Field label="Blueprint name" hint={cleanName !== '' && !nameTaken ? 'This name appears in your part library and on patents.' : undefined} error={nameTaken ? nameProblem : null}>
                {(props) => <input {...props} className="field" maxLength={28} value={recipe.name} placeholder={`${refs[1]?.name.split(' ')[0] ?? 'Forge'} ${recipe.target}`} onChange={(e) => update({ name: e.target.value })} />}
              </Field>
            </>
          )}
        </div>
      ),
    },
    {
      id: 'save',
      title: 'Save the blueprint',
      guide: 'Saving pays the one-time R&D cost. After that you can use the part in any matching device, as often as you like.',
      blocker: errors[0]?.message ?? (!passed ? 'The design changed. Go back and test it again.' : nameProblem ?? (preview.rndCost > cash ? `R&D costs ${money.format(preview.rndCost)} and you have ${money.format(cash)}.` : null)),
      content: (
        <div className="grid gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[20px] font-semibold">{cleanName}</span>
            <Badge tone="accent">Custom</Badge>
            <Badge>{TIER_LABEL[part.tier]}</Badge>
          </div>
          <dl className="grid grid-cols-2 gap-x-6 gap-y-4 sm:grid-cols-3">
            <Stat label="R&D cost, once" value={money.format(preview.rndCost)} />
            <Stat label="Unit cost" value={money.format(part.cost)} />
            <Stat label="Defect risk" value={formatPercent(preview.defectRisk, 1)} />
            <Stat label="Fits" value={part.categories.map((c) => CATEGORIES[c].label).join(', ')} />
            <Stat label="Slot" value={label} />
            <Stat label="Cash after" value={money.format(cash - preview.rndCost)} tone={cash < preview.rndCost ? 'bad' : undefined} />
          </dl>
          {request.forBench && <Notice tone="info">This part will be fitted to the build on your bench.</Notice>}
        </div>
      ),
    },
  ];

  const [compare, setCompare] = useState(1);
  const reference = refs[compare];
  return (
    <WizardFrame
      title="Design a part"
      steps={steps}
      current={step}
      onStep={setStep}
      onExit={onClose}
      finish={{ label: 'Save blueprint', run: save }}
      summary={[
        { label: 'Performance', value: part.performance },
        { label: 'Unit cost', value: money.format(part.cost) },
        { label: 'Heat', value: part.heat > 0 ? formatWatts(part.heat) : 'None', ...(issues.some((i) => i.code === 'thermal') ? { tone: 'warn' as const } : {}) },
        { label: 'Yield', value: formatPercent(part.yield), ...(part.yield < 0.86 ? { tone: 'bad' as const } : {}) },
      ]}
      aside={
        <Panel className="p-5">
          <h2 className="text-[17px]">Live numbers</h2>
          <p className="text-[14px] text-ink-2">
            {category.label}, {label}
          </p>
          <div className="mt-4 grid gap-3">
            <Meter label="Performance" value={part.performance} />
            <Meter label="Durability" value={part.durability} />
            <Meter label="Yield" value={part.yield * 100} display={formatPercent(part.yield, 1)} tone={part.yield < 0.86 ? 'bad' : part.yield < 0.92 ? 'warn' : 'good'} />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3">
            <Stat label="Unit cost" value={money.format(part.cost)} />
            <Stat label="R&D cost" value={money.format(preview.rndCost)} />
            <Stat label="Peak draw" value={part.power > 0 ? formatWatts(part.power) : 'None'} />
            <Stat label="Heat" value={part.heat > 0 ? formatWatts(part.heat) : 'None'} />
            {describeCapacity(part.capacity) && (
              <div className="col-span-2">
                <Stat label="Capacity" value={describeCapacity(part.capacity)} />
              </div>
            )}
          </dl>
          {[...errors, ...warnings].length > 0 && (
            <div className="mt-4 grid gap-2">
              {[...errors, ...warnings].map((i) => (
                <Notice key={i.code} tone={i.severity === 'error' ? 'bad' : 'warn'}>
                  {i.message}
                </Notice>
              ))}
            </div>
          )}
          {reference && (
            <div className="mt-5 border-t border-line pt-4">
              <p className="mb-2 text-[14px] font-semibold">Against stock parts</p>
              <Segmented label="Stock tier to compare" value={compare} onChange={setCompare} options={refs.map((r, i) => ({ value: i, label: TIER_LABEL[r.tier], title: `${TIER_LABEL[r.tier]}: ${r.name}` }))} />
              <p className="mt-2.5 text-[14px] text-ink-2">
                {reference.name}: performance <b className="text-ink">{signed(part.performance - reference.performance)}</b>, cost <b className="text-ink">{part.cost >= reference.cost ? '+' : '−'}{money.format(Math.abs(part.cost - reference.cost))}</b>
                {reference.heat > 0 && (
                  <>
                    , heat <b className="text-ink">{signed(Math.round((part.heat / reference.heat - 1) * 100))}%</b>
                  </>
                )}
              </p>
              {part.performance <= reference.performance && part.cost >= reference.cost && (
                <p className="mt-2 flex gap-1.5 text-[14px] text-warn">
                  <TriangleAlert size={16} className="mt-0.5 shrink-0" aria-hidden /> The stock part is cheaper and at least as fast.
                </p>
              )}
            </div>
          )}
        </Panel>
      }
    />
  );
};
