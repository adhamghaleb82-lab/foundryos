import {
  Building2,
  Check,
  CircleAlert,
  Cpu,
  FastForward,
  Layers,
  LoaderCircle,
  Menu,
  MessageSquareText,
  Package,
  Pause,
  Play,
  ReceiptText,
  Settings as SettingsIcon,
  Star,
  Store as StoreIcon,
  Wrench,
  X,
  type LucideIcon,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { levelProgress, levelSpec } from '../engine/economy';
import { formatClock } from '../engine/money';
import type { GameSpeed } from '../engine/types';
import { cx } from '../lib/cx';
import { useIsDesktop, useIsWide, useMoney } from '../lib/hooks';
import { setSpeed } from '../store/actions';
import { useStore } from '../store/createStore';
import { run, saveNow, saveStore, useGame } from '../store/gameStore';
import { dismissToast, go, toastStore, useView, type ViewId } from '../store/uiStore';
import { Segmented, Sheet } from './ui';

interface NavItem {
  id: ViewId;
  label: string;
  icon: LucideIcon;
}

const RAIL: NavItem[][] = [
  [
    { id: 'company', label: 'Company', icon: Building2 },
    { id: 'store', label: 'Storefront', icon: StoreIcon },
  ],
  [
    { id: 'parts', label: 'Parts', icon: Cpu },
    { id: 'os', label: 'OS studio', icon: Layers },
    { id: 'bench', label: 'Assembly bench', icon: Wrench },
    { id: 'portfolios', label: 'Portfolios', icon: Package },
  ],
  [
    { id: 'reviews', label: 'Reviews', icon: MessageSquareText },
    { id: 'ledger', label: 'Ledger', icon: ReceiptText },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ],
];

/** Parts and OS share one tab on phones, with a switch at the top of the page. */
const TABS: (NavItem & { also?: ViewId })[] = [
  { id: 'company', label: 'Company', icon: Building2 },
  { id: 'parts', also: 'os', label: 'Workshop', icon: Cpu },
  { id: 'bench', label: 'Bench', icon: Wrench },
  { id: 'portfolios', label: 'Portfolios', icon: Package },
  { id: 'store', label: 'Store', icon: StoreIcon },
];

export const SpeedControl = ({ dark = false }: { dark?: boolean }) => {
  const speed = useGame((s) => s.speed);
  const options: { value: GameSpeed; icon: ReactNode; title: string }[] = [
    { value: 0, icon: <Pause size={16} fill="currentColor" />, title: 'Pause' },
    { value: 1, icon: <Play size={16} fill="currentColor" />, title: 'Normal speed' },
    { value: 2, icon: <FastForward size={16} fill="currentColor" />, title: 'Double speed' },
  ];
  if (!dark) {
    return (
      <Segmented
        label="Game speed"
        value={speed}
        onChange={(value) => run((s) => setSpeed(s, value))}
        options={options.map((o) => ({ value: o.value, title: o.title, label: <>{o.icon}{o.value > 0 && <span>{o.value}x</span>}</> }))}
      />
    );
  }
  return (
    <div role="group" aria-label="Game speed" className="flex gap-0.5 rounded-[9px] bg-white/8 p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          type="button"
          aria-label={o.title}
          title={o.title}
          aria-pressed={speed === o.value}
          onClick={() => run((s) => setSpeed(s, o.value))}
          className={cx('grid h-8 w-9 place-items-center rounded-[7px]', speed === o.value ? 'bg-strip-ink text-strip' : 'text-strip-dim hover:text-strip-ink')}
        >
          {o.icon}
        </button>
      ))}
    </div>
  );
};

const SaveBadge = () => {
  const status = useStore(saveStore, (s) => s);
  const view =
    status === 'saved'
      ? { icon: <Check size={15} strokeWidth={2.6} />, label: 'Saved' }
      : status === 'saving'
        ? { icon: <LoaderCircle size={15} className="animate-spin" />, label: 'Saving' }
        : { icon: <CircleAlert size={15} />, label: 'Not saved' };
  return (
    <button
      type="button"
      onClick={saveNow}
      title={`${view.label}. Select to save now.`}
      className={cx('flex h-9 items-center gap-1.5 rounded-[9px] px-1.5 text-[13px]', status === 'error' || status === 'elsewhere' ? 'text-[#ff9b91]' : 'text-strip-dim')}
    >
      {view.icon}
      <span className="sr-only w-[58px] text-left sm:not-sr-only sm:w-[58px]">{view.label}</span>
    </button>
  );
};

const Readout = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="shrink-0 whitespace-nowrap">
    <div className="text-[11.5px] leading-tight text-strip-dim">{label}</div>
    <div className="text-[16px] font-semibold leading-tight text-strip-ink">{children}</div>
  </div>
);

const Strip = ({ onMenu }: { onMenu: () => void }) => {
  const money = useMoney();
  const cash = useGame((s) => s.cash);
  const reputation = useGame((s) => s.reputation);
  const level = useGame((s) => s.level);
  const lifetimeRevenue = useGame((s) => s.lifetimeRevenue);
  const company = useGame((s) => s.companyName);
  const day = useGame((s) => s.clock.day);
  const minute = useGame((s) => s.clock.minute);
  const today = useGame((s) => s.today);
  const desktop = useIsDesktop();
  // Full amounts need room for long currencies, so smaller windows get the short form.
  const amount = useIsWide() ? money.format : money.compact;
  const progress = levelProgress({ level, reputation, lifetimeRevenue });
  return (
    <header className="safe-top safe-x sticky top-0 z-30 bg-strip shadow-[0_1px_0_rgb(0_0_0/0.4)] text-strip-ink">
      <div className="flex h-14 items-center gap-5 xl:gap-8">
        {desktop && <div className="w-[188px] min-w-0 truncate text-[16px] font-semibold [font-stretch:114%]">{company}</div>}
        <Readout label="Cash">
          <span className={cash < 0 ? 'text-[#ff9b91]' : undefined}>{amount(cash)}</span>
        </Readout>
        {desktop && <Readout label="Sales today">{amount(today.revenue)}</Readout>}
        <Readout label="Reputation">
          <span className="inline-flex items-center gap-1">
            <Star size={13} fill="currentColor" aria-hidden />
            {Math.round(reputation)}
          </span>
        </Readout>
        <Readout label={desktop ? `Level ${level}` : 'Level'}>
          {desktop ? (
            <span className="flex items-center gap-2.5">
              {levelSpec(level).title}
              <span className="h-1.5 w-20 overflow-hidden rounded-[3px] bg-white/15" title={progress.next ? `${Math.round(progress.share * 100)}% of the way to ${progress.next.title}` : 'Top level'}>
                <span className="block h-full bg-strip-ink" style={{ width: `${progress.share * 100}%` }} />
              </span>
            </span>
          ) : (
            level
          )}
        </Readout>
        <div className="ml-auto flex items-center gap-2 lg:gap-4">
          {desktop && (
            <>
              <Readout label={`Day ${day}`}>{formatClock(minute)}</Readout>
              <SpeedControl dark />
            </>
          )}
          <SaveBadge />
          {!desktop && (
            <button type="button" onClick={onMenu} aria-label="More" className="-mr-2 grid size-11 place-items-center rounded-[9px] text-strip-ink">
              <Menu size={22} />
            </button>
          )}
        </div>
      </div>
    </header>
  );
};

const Rail = ({ view }: { view: ViewId }) => (
  <nav aria-label="Main" className="sticky top-[calc(56px+env(safe-area-inset-top))] flex h-[calc(100dvh-56px-env(safe-area-inset-top))] w-[220px] shrink-0 flex-col gap-5 overflow-y-auto border-r border-line py-5 pl-[max(12px,env(safe-area-inset-left))] pr-3">
    {RAIL.map((group, i) => (
      <ul key={i} className="flex flex-col gap-0.5">
        {group.map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <button
              type="button"
              onClick={() => go(id)}
              aria-current={view === id ? 'page' : undefined}
              className={cx(
                'flex h-10 w-full items-center gap-3 rounded-[9px] px-3 text-left font-semibold',
                view === id ? 'bg-raised text-ink shadow-[var(--edge),var(--shadow)]' : 'text-ink-2 hover:bg-sunk hover:text-ink',
              )}
            >
              <Icon size={18} aria-hidden className={view === id ? 'text-accent' : undefined} />
              {label}
            </button>
          </li>
        ))}
      </ul>
    ))}
  </nav>
);

const TabBar = ({ view }: { view: ViewId }) => (
  <nav aria-label="Main" className="glass safe-bottom fixed inset-x-0 bottom-0 z-30 border-t border-line pl-[env(safe-area-inset-left)] pr-[env(safe-area-inset-right)]">
    <ul className="mx-auto flex max-w-[560px]">
      {TABS.map(({ id, also, label, icon: Icon }) => {
        const active = view === id || view === also;
        return (
          <li key={id} className="flex-1">
            <button
              type="button"
              onClick={() => go(id)}
              aria-current={active ? 'page' : undefined}
              className={cx('flex h-[54px] w-full flex-col items-center justify-center gap-0.5 text-[11.5px] font-semibold', active ? 'text-accent' : 'text-ink-2')}
            >
              <Icon size={22} strokeWidth={active ? 2.3 : 1.9} aria-hidden />
              {label}
            </button>
          </li>
        );
      })}
    </ul>
  </nav>
);

const MoreSheet = ({ onClose }: { onClose: () => void }) => {
  const company = useGame((s) => s.companyName);
  const day = useGame((s) => s.clock.day);
  const minute = useGame((s) => s.clock.minute);
  const open = (id: ViewId): void => {
    onClose();
    go(id);
  };
  const items = RAIL[2] ?? [];
  return (
    <Sheet title={company} onClose={onClose}>
      <div className="mb-4 flex items-center justify-between gap-4">
        <span className="font-semibold">
          Day {day}, {formatClock(minute)}
        </span>
        <div className="w-[190px]">
          <SpeedControl />
        </div>
      </div>
      <ul className="divide-y divide-line border-t border-line">
        {items.map(({ id, label, icon: Icon }) => (
          <li key={id}>
            <button type="button" onClick={() => open(id)} className="flex h-14 w-full items-center gap-3.5 text-left text-[16px] font-semibold">
              <Icon size={20} className="text-ink-2" aria-hidden />
              {label}
            </button>
          </li>
        ))}
      </ul>
    </Sheet>
  );
};

/** Workshop switch shown above Parts and OS on small screens. */
export const WorkshopSwitch = ({ view }: { view: 'parts' | 'os' }) => {
  const desktop = useIsDesktop();
  if (desktop) return null;
  return (
    <Segmented
      label="Workshop section"
      className="mb-4"
      value={view}
      onChange={(v) => go(v)}
      options={[
        { value: 'parts', label: 'Parts' },
        { value: 'os', label: 'Operating systems' },
      ]}
    />
  );
};

const Toasts = () => {
  const toasts = useStore(toastStore, (t) => t);
  return (
    <div aria-live="polite" className="pointer-events-none fixed inset-x-0 top-[calc(env(safe-area-inset-top)+64px)] z-[60] flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div key={t.id} className="animate-toast pointer-events-auto flex max-w-[460px] items-center gap-2 rounded-[12px] border border-white/10 bg-strip py-1.5 pl-4 pr-1.5 text-[14.5px] text-strip-ink shadow-[var(--shadow-high)]">
          {t.tone === 'good' && <Check size={17} className="shrink-0 text-[#72d79b]" aria-hidden />}
          {t.tone === 'bad' && <CircleAlert size={17} className="shrink-0 text-[#ff9b91]" aria-hidden />}
          <span className="py-1.5">{t.text}</span>
          {t.action && (
            <button
              type="button"
              className="min-h-9 shrink-0 rounded-[7px] bg-strip-ink px-3 font-semibold text-strip"
              onClick={() => {
                t.action?.run();
                dismissToast(t.id);
              }}
            >
              {t.action.label}
            </button>
          )}
          <button type="button" aria-label="Dismiss" onClick={() => dismissToast(t.id)} className="grid size-9 shrink-0 place-items-center rounded-[7px] text-strip-dim hover:text-strip-ink">
            <X size={16} />
          </button>
        </div>
      ))}
    </div>
  );
};

const ElsewhereBanner = () => {
  const status = useStore(saveStore, (s) => s);
  if (status !== 'elsewhere' && status !== 'error') return null;
  return (
    <div role="alert" className="safe-x flex flex-wrap items-center justify-center gap-x-4 gap-y-2 bg-bad-soft py-2.5 text-center text-[14px]">
      {status === 'elsewhere' ? 'This company is open in another tab. Saving is off here so the two do not overwrite each other.' : 'Progress could not be saved. Storage may be full or blocked. Export a backup from Settings.'}
      {status === 'elsewhere' && (
        <button type="button" className="font-semibold text-accent underline" onClick={() => window.location.reload()}>
          Load the latest and play here
        </button>
      )}
    </div>
  );
};

export const AppShell = ({ children }: { children: ReactNode }) => {
  const view = useView();
  const desktop = useIsDesktop();
  const [menu, setMenu] = useState(false);
  return (
    <>
      <Strip onMenu={() => setMenu(true)} />
      <ElsewhereBanner />
      <div className="flex">
        {desktop && <Rail view={view} />}
        <main className={cx('min-w-0 flex-1 pt-5 lg:pt-7', desktop ? 'pb-12 pl-8 pr-[max(32px,env(safe-area-inset-right))]' : 'safe-x pb-[calc(env(safe-area-inset-bottom)+84px)]')}>
          <div className="mx-auto max-w-[1360px]">{children}</div>
        </main>
      </div>
      {!desktop && <TabBar view={view} />}
      {menu && <MoreSheet onClose={() => setMenu(false)} />}
    </>
  );
};

export { Toasts };
