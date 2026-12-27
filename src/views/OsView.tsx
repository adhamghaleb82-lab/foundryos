import { Archive, ArchiveRestore, CircleAlert, CircleCheck, CircleDashed, Copy, Hammer, Plus, TriangleAlert, Wrench } from 'lucide-react';
import { useEffect, useState } from 'react';
import { CATEGORY_ICON } from '../components/art';
import { WorkshopSwitch } from '../components/shell';
import { Badge, Button, Choice, EmptyState, Field, IconButton, Meter, Notice, PageHeader, Panel, Select, Slider, Stat, Stepper } from '../components/ui';
import { WizardFrame, type WizardStep } from '../components/WizardFrame';
import { CATEGORIES, CATEGORY_IDS } from '../engine/categories';
import { formatPercent } from '../engine/money';
import {
  calculateOsEffects,
  calculateOsFootprint,
  defaultOsDraft,
  KERNELS,
  nextVersion,
  OS_FEATURES,
  OS_THEMES,
  osPointsForLevel,
  osPointsUsed,
  osThemeColor,
  RAM_CHOICES,
  recommendedThreshold,
  runOsQa,
  STORAGE_CHOICES,
  withThresholds,
} from '../engine/os';
import type { DeviceCategory, OperatingSystem, OsDraft, OsFeatureId, OsThreshold } from '../engine/types';
import { useMoney } from '../lib/hooks';
import { publishOs, toggleOsArchived } from '../store/actions';
import { run, useGame } from '../store/gameStore';

/** A small mock of the system in its own theme colour. */
export const OsBadge = ({ os, size = 48 }: { os: Pick<OsDraft, 'theme' | 'name'>; size?: number }) => {
  const color = osThemeColor(os.theme);
  return (
    <span aria-hidden className="grid shrink-0 place-items-center rounded-[26%] font-bold text-white [font-stretch:122%]" style={{ width: size, height: size, fontSize: size * 0.42, background: color, boxShadow: 'inset 0 1px 0 rgb(255 255 255 / 0.35), inset 0 -8px 14px rgb(0 0 0 / 0.2)' }}>
      {(os.name.trim()[0] ?? 'O').toUpperCase()}
    </span>
  );
};

const signedPercent = (multiplier: number): string => {
  const v = Math.round((multiplier - 1) * 1000) / 10;
  return `${v > 0 ? '+' : ''}${v}%`;
};

const OsBuilder = ({ initial, onClose }: { initial: OsDraft; onClose: () => void }) => {
  const money = useMoney();
  const level = useGame((s) => s.level);
  const cash = useGame((s) => s.cash);
  const systems = useGame((s) => s.systems);
  const [step, setStep] = useState(0);
  const [draft, setDraft] = useState<OsDraft>(initial);
  const [compiled, setCompiled] = useState<string | null>(null);
  const [progress, setProgress] = useState<number | null>(null);

  const report = runOsQa(draft, level, systems);
  const key = JSON.stringify(draft);
  const isCompiled = compiled === key;
  const effects = calculateOsEffects({ ...draft, stability: report.stability });
  const points = osPointsForLevel(level);
  const used = osPointsUsed(draft.features);
  const identity = report.checks.find((c) => c.id === 'identity');

  const update = (change: Partial<OsDraft>): void => setDraft((d) => ({ ...d, ...change }));
  const setFeature = (id: OsFeatureId, value: number): void => setDraft((d) => withThresholds({ ...d, features: { ...d.features, [id]: value } }));
  const setThreshold = (c: DeviceCategory, change: Partial<OsThreshold>): void => setDraft((d) => ({ ...d, thresholds: { ...d.thresholds, [c]: { ...d.thresholds[c], ...change } } }));

  useEffect(() => {
    if (progress === null) return;
    if (progress >= report.checks.length) {
      setCompiled(key);
      setProgress(null);
      return;
    }
    const timer = window.setTimeout(() => setProgress((p) => (p === null ? null : p + 1)), 170);
    return () => window.clearTimeout(timer);
  }, [progress, report.checks.length, key]);

  const publish = (): void => {
    const result = run((s) => publishOs(s, draft));
    if (result.ok) onClose();
  };

  const steps: WizardStep[] = [
    {
      id: 'identity',
      title: 'Give it an identity',
      guide: 'The name and version appear on every device that runs it. Versions let you improve a system without touching devices already on sale.',
      blocker: identity?.status === 'error' ? identity.detail : null,
      content: (
        <div className="grid gap-5">
          <div className="grid gap-5 sm:grid-cols-[1fr_130px]">
            <Field label="System name">{(props) => <input {...props} className="field" maxLength={22} value={draft.name} placeholder="Kiln OS" onChange={(e) => update({ name: e.target.value })} />}</Field>
            <Field label="Version">{(props) => <input {...props} className="field" inputMode="decimal" maxLength={11} value={draft.version} placeholder="1.0" onChange={(e) => update({ version: e.target.value })} />}</Field>
          </div>
          <Field label="Codename" hint="Optional. Only your team sees it.">{(props) => <input {...props} className="field" maxLength={22} value={draft.codename} placeholder="First Fire" onChange={(e) => update({ codename: e.target.value })} />}</Field>
          <fieldset>
            <legend className="mb-2 text-[14px] font-semibold">Accent theme</legend>
            <div className="flex flex-wrap gap-2">
              {OS_THEMES.map((t) => (
                <button key={t.id} type="button" aria-pressed={draft.theme === t.id} onClick={() => update({ theme: t.id })} className={`flex min-h-11 items-center gap-2 rounded-[9px] border px-3 font-semibold ${draft.theme === t.id ? 'border-accent bg-accent-soft' : 'border-line-strong bg-raised'}`}>
                  <span className="size-4 rounded-[5px]" style={{ background: t.color }} aria-hidden />
                  {t.label}
                </button>
              ))}
            </div>
          </fieldset>
        </div>
      ),
    },
    {
      id: 'targets',
      title: 'Choose the kernel and targets',
      guide: 'The kernel decides the base footprint. Targets decide which devices can run the system. Smaller devices have far less memory to spare.',
      blocker: draft.targets.length === 0 ? 'Choose at least one device class.' : null,
      content: (
        <div className="grid gap-6">
          <fieldset>
            <legend className="mb-2 font-semibold">Kernel</legend>
            <div className="grid gap-2 sm:grid-cols-3">
              {Object.values(KERNELS).map((k) => (
                <Choice key={k.id} selected={draft.kernel === k.id} title={k.label} note={k.note} onSelect={() => setDraft((d) => withThresholds({ ...d, kernel: k.id }))} />
              ))}
            </div>
          </fieldset>
          <fieldset>
            <legend className="mb-2 font-semibold">Device classes</legend>
            <div className="grid grid-cols-5 gap-2">
              {CATEGORY_IDS.map((c) => {
                const Icon = CATEGORY_ICON[c];
                const on = draft.targets.includes(c);
                return (
                  <button key={c} type="button" aria-pressed={on} onClick={() => update({ targets: on ? draft.targets.filter((t) => t !== c) : CATEGORY_IDS.filter((t) => t === c || draft.targets.includes(t)) })} className={`flex min-h-[68px] flex-col items-center justify-center gap-1.5 rounded-[10px] border text-[13px] font-semibold ${on ? 'border-accent bg-accent-soft' : 'border-line-strong bg-raised'}`}>
                    <Icon size={21} aria-hidden />
                    {CATEGORIES[c].label}
                  </button>
                );
              })}
            </div>
          </fieldset>
          {draft.targets.length > 0 && (
            <div>
              <div className="mb-2 flex items-center justify-between gap-3">
                <p className="font-semibold">Minimum hardware</p>
                <Button small tone="quiet" onClick={() => setDraft((d) => ({ ...d, thresholds: { ...d.thresholds, ...Object.fromEntries(d.targets.map((t) => [t, recommendedThreshold(d, t)])) } }))}>
                  Use recommended
                </Button>
              </div>
              <ul className="grid gap-3">
                {draft.targets.map((c) => {
                  const t = draft.thresholds[c];
                  return (
                    <li key={c} className="rounded-[10px] border border-line-strong bg-raised p-3.5">
                      <p className="mb-2 font-semibold">{CATEGORIES[c].label}</p>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-[120px_120px_1fr]">
                        <label className="text-[13px] text-ink-2">
                          RAM
                          <Select value={t.ramGb} onChange={(e) => setThreshold(c, { ramGb: Number(e.target.value) })}>
                            {RAM_CHOICES[c].map((v) => <option key={v} value={v}>{v} GB</option>)}
                          </Select>
                        </label>
                        <label className="text-[13px] text-ink-2">
                          Storage
                          <Select value={t.storageGb} onChange={(e) => setThreshold(c, { storageGb: Number(e.target.value) })}>
                            {STORAGE_CHOICES[c].map((v) => <option key={v} value={v}>{v} GB</option>)}
                          </Select>
                        </label>
                        <div className="col-span-2 sm:col-span-1">
                          <Slider label="CPU score" value={t.cpu} min={0} max={80} onChange={(cpu) => setThreshold(c, { cpu })} />
                        </div>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>
      ),
    },
    {
      id: 'features',
      title: 'Balance the features',
      guide: 'Every strength has a price. Spend engineering points where your buyers care, and keep the memory footprint in check.',
      blocker: used > points ? `Features need ${used} points and your team has ${points}. Lower something to continue.` : null,
      content: (
        <div className="grid gap-5">
          <Meter label="Engineering points used" value={used} max={points} display={`${used} of ${points}`} tone={used > points ? 'bad' : used === points ? 'warn' : 'accent'} />
          <ul className="divide-y divide-line">
            {OS_FEATURES.map((f) => (
              <li key={f.id} className="flex flex-wrap items-center justify-between gap-x-6 gap-y-2 py-3.5">
                <div className="min-w-[210px] flex-1">
                  <p className="font-semibold">{f.label}</p>
                  <p className="text-[14px] text-ink-2">
                    {f.gain}. Costs {f.cost}.
                  </p>
                </div>
                <Stepper label={f.label} value={draft.features[f.id]} min={0} max={f.usesPoints ? Math.min(5, draft.features[f.id] + Math.max(0, points - used)) : 5} onChange={(v) => setFeature(f.id, v)} />
              </li>
            ))}
          </ul>
        </div>
      ),
    },
    {
      id: 'build',
      title: 'Compile and check',
      guide: 'Compiling runs every compatibility check. Errors must be fixed. Warnings are allowed but lower stability, which slows boot and hurts the experience.',
      blocker: !isCompiled ? 'Compile the image to continue.' : report.errors > 0 ? `Fix ${report.errors} ${report.errors === 1 ? 'error' : 'errors'}, then compile again.` : report.compileCost > cash ? `Publishing costs ${money.format(report.compileCost)} and you have ${money.format(cash)}.` : null,
      content: (
        <div className="grid gap-5">
          <ul className="divide-y divide-line rounded-[10px] border border-line-strong bg-raised">
            {report.checks.map((c, i) => {
              const done = isCompiled || (progress !== null && i < progress);
              const Icon = !done ? CircleDashed : c.status === 'pass' ? CircleCheck : c.status === 'warning' ? TriangleAlert : CircleAlert;
              const color = !done ? 'text-ink-3' : c.status === 'pass' ? 'text-good' : c.status === 'warning' ? 'text-warn' : 'text-bad';
              return (
                <li key={c.id} className="flex flex-wrap items-center gap-x-3 gap-y-2 px-4 py-3">
                  <Icon size={19} className={`shrink-0 ${color} ${progress === i ? 'animate-spin' : ''}`} aria-label={done ? c.status : 'waiting'} />
                  <div className="min-w-[180px] flex-1">
                    <p className="font-semibold">{c.label}</p>
                    {done && <p className="text-[14px] text-ink-2">{c.detail}</p>}
                  </div>
                  {done && c.fix && (
                    <Button small onClick={() => { const fixed = c.fix?.draft; if (fixed) { setDraft(fixed); setCompiled(JSON.stringify(fixed)); } }}>
                      <Wrench size={15} aria-hidden /> {c.fix.label}
                    </Button>
                  )}
                </li>
              );
            })}
          </ul>
          <div className="flex flex-wrap items-center gap-4">
            <Button tone={isCompiled ? 'default' : 'primary'} disabled={progress !== null} onClick={() => { setCompiled(null); setProgress(0); }}>
              <Hammer size={17} aria-hidden /> {progress !== null ? 'Compiling' : isCompiled ? 'Compile again' : 'Compile image'}
            </Button>
            <p className="text-[14px] text-ink-2">Publishing costs {money.format(report.compileCost)}.</p>
          </div>
          {isCompiled && report.errors === 0 && (
            <Notice tone={report.warnings > 0 ? 'warn' : 'good'}>
              {report.warnings > 0 ? `Compiled with ${report.warnings} ${report.warnings === 1 ? 'warning' : 'warnings'}. Stability is ${report.stability}. You can publish now or fix them first.` : `Compiled cleanly. Stability is ${report.stability}.`}
            </Notice>
          )}
        </div>
      ),
    },
  ];

  return (
    <WizardFrame
      title="Build an operating system"
      steps={steps}
      current={step}
      onStep={setStep}
      onExit={onClose}
      finish={{ label: 'Publish', run: publish }}
      summary={[
        { label: 'Experience', value: effects.ux },
        { label: 'Stability', value: report.stability },
        { label: 'Battery', value: signedPercent(effects.battery) },
        { label: 'Points', value: `${used} of ${points}`, ...(used > points ? { tone: 'bad' as const } : {}) },
      ]}
      aside={
        <Panel className="p-5">
          <div className="flex items-center gap-3">
            <OsBadge os={draft} />
            <div className="min-w-0">
              <p className="truncate text-[17px] font-semibold">{draft.name.trim() || 'Unnamed system'}</p>
              <p className="text-[14px] text-ink-2">
                {draft.version || 'No version'}
                {draft.codename.trim() && `, ${draft.codename.trim()}`}
              </p>
            </div>
          </div>
          <div className="mt-4 grid gap-3">
            <Meter label="User experience" value={effects.ux} tone={effects.ux >= 65 ? 'good' : effects.ux >= 45 ? 'accent' : 'warn'} />
            <Meter label="Stability" value={report.stability} tone={report.stability >= 80 ? 'good' : 'warn'} />
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-x-5 gap-y-3">
            <Stat label="Battery life" value={signedPercent(effects.battery)} />
            <Stat label="Speed" value={signedPercent(effects.performance)} />
            <Stat label="Heat" value={signedPercent(effects.heat)} />
            <Stat label="Partner income" value={effects.partnerRate > 0 ? `${formatPercent(effects.partnerRate, 1)} of price` : 'None'} />
          </dl>
          {draft.targets.length > 0 && (
            <div className="mt-4 border-t border-line pt-3">
              <p className="mb-1.5 text-[14px] font-semibold">Footprint</p>
              <ul className="grid gap-1 text-[14px]">
                {draft.targets.map((t) => {
                  const f = calculateOsFootprint(draft, t);
                  return (
                    <li key={t} className="flex justify-between gap-3">
                      <span className="text-ink-2">{CATEGORIES[t].label}</span>
                      <span>
                        {f.ramGb} GB RAM, {f.storageGb} GB storage
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </Panel>
      }
    />
  );
};

const toDraft = (os: OperatingSystem): OsDraft => ({ name: os.name, version: os.version, codename: os.codename, theme: os.theme, kernel: os.kernel, targets: os.targets, thresholds: os.thresholds, features: os.features });

export const OsView = () => {
  const systems = useGame((s) => s.systems);
  const devices = useGame((s) => s.devices);
  const [building, setBuilding] = useState<OsDraft | null>(null);
  const [showArchived, setShowArchived] = useState(false);
  if (building) return <OsBuilder initial={building} onClose={() => setBuilding(null)} />;

  const visible = systems.filter((o) => o.archived === showArchived);
  const archivedCount = systems.filter((o) => o.archived).length;
  return (
    <>
      <WorkshopSwitch view="os" />
      <PageHeader
        title="OS studio"
        note="Build a system once, then flash it onto any compatible device at the bench."
        actions={
          <Button tone="primary" onClick={() => setBuilding(defaultOsDraft())}>
            <Plus size={18} aria-hidden /> Build an OS
          </Button>
        }
      />
      {archivedCount > 0 && (
        <Button small tone="quiet" className="mb-3 -ml-3" onClick={() => setShowArchived((v) => !v)}>
          {showArchived ? 'Show current systems' : `Show archived (${archivedCount})`}
        </Button>
      )}
      {visible.length === 0 ? (
        <EmptyState title={showArchived ? 'Nothing archived' : 'No systems published yet'} action={!showArchived && <Button tone="primary" onClick={() => setBuilding(defaultOsDraft())}>Build your first OS</Button>}>
          {showArchived ? undefined : 'Every device needs an operating system. The defaults compile without errors, so you only need a name.'}
        </EmptyState>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2">
          {visible.map((os) => {
            const fx = calculateOsEffects(os);
            const using = devices.filter((d) => d.osId === os.id).length;
            return (
              <Panel key={os.id} className="p-5">
                <div className="flex items-start gap-3.5">
                  <OsBadge os={os} />
                  <div className="min-w-0 flex-1">
                    <h2 className="truncate text-[18px]">
                      {os.name} {os.version}
                    </h2>
                    <p className="text-[14px] text-ink-2">
                      {KERNELS[os.kernel].label}
                      {os.codename && `, ${os.codename}`}
                    </p>
                  </div>
                  <IconButton label={os.archived ? 'Restore' : 'Archive'} onClick={() => run((s) => toggleOsArchived(s, os.id))} className="-mr-2 -mt-1">
                    {os.archived ? <ArchiveRestore size={18} /> : <Archive size={18} />}
                  </IconButton>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {os.targets.map((t) => (
                    <Badge key={t}>{CATEGORIES[t].label}</Badge>
                  ))}
                  {using > 0 && <Badge tone="good">On {using} {using === 1 ? 'device' : 'devices'}</Badge>}
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2">
                  <Meter label="User experience" value={fx.ux} tone={fx.ux >= 65 ? 'good' : 'accent'} />
                  <Meter label="Stability" value={os.stability} tone={os.stability >= 80 ? 'good' : 'warn'} />
                </div>
                <dl className="mt-4 grid grid-cols-3 gap-4">
                  <Stat label="Battery" value={signedPercent(fx.battery)} />
                  <Stat label="Speed" value={signedPercent(fx.performance)} />
                  <Stat label="Partner income" value={fx.partnerRate > 0 ? formatPercent(fx.partnerRate, 1) : 'None'} />
                </dl>
                <Button small className="mt-4" onClick={() => setBuilding({ ...toDraft(os), version: nextVersion(os.version, systems.filter((o) => o.name === os.name).map((o) => o.version)) })}>
                  <Copy size={15} aria-hidden /> Start next version
                </Button>
              </Panel>
            );
          })}
        </div>
      )}
    </>
  );
};
