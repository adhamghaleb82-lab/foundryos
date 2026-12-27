import { ArrowLeft, ArrowRight, Check, X } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { cx } from '../lib/cx';
import { Button, IconButton, Notice } from './ui';

export interface WizardStep {
  id: string;
  title: string;
  /** Plain-language help shown beside the controls. */
  guide: string;
  content: ReactNode;
  /** Why the player cannot continue yet. Null means the step is complete. */
  blocker: string | null;
}

interface Props {
  title: string;
  steps: WizardStep[];
  current: number;
  onStep: (index: number) => void;
  aside: ReactNode;
  /** Headline numbers pinned above the buttons on small screens, where the aside is out of view. */
  summary: { label: string; value: ReactNode; tone?: 'warn' | 'bad' }[];
  finish: { label: string; run: () => void };
  onExit: () => void;
}

export const SummaryRow = ({ items }: { items: Props['summary'] }) => (
  <dl className="mb-2.5 grid grid-flow-col gap-2 px-1.5 lg:hidden">
    {items.map((i) => (
      <div key={i.label} className="min-w-0">
        <dt className="truncate text-[12px] leading-tight text-ink-2">{i.label}</dt>
        <dd className={cx('truncate text-[15.5px] font-semibold leading-tight', i.tone === 'bad' && 'text-bad', i.tone === 'warn' && 'text-warn')}>{i.value}</dd>
      </div>
    ))}
  </dl>
);

/** Shared frame for guided creation: numbered steps, one task at a time, live numbers alongside. */
export const WizardFrame = ({ title, steps, current, onStep, aside, summary, finish, onExit }: Props) => {
  const step = steps[current] as WizardStep;
  const heading = useRef<HTMLHeadingElement>(null);
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) {
      mounted.current = true;
      return;
    }
    window.scrollTo(0, 0);
    heading.current?.focus({ preventScroll: true });
  }, [current]);
  const reachable = (i: number): boolean => steps.slice(0, i).every((s) => s.blocker === null);
  const last = current === steps.length - 1;
  return (
    <div>
      <div className="mb-4 flex items-center justify-between gap-3">
        <h1 className="text-[24px] lg:text-[30px]">{title}</h1>
        <IconButton label="Close without saving" onClick={onExit}>
          <X size={21} />
        </IconButton>
      </div>
      <ol className="mb-5 flex gap-1.5" aria-label="Steps">
        {steps.map((s, i) => {
          const complete = i < current && s.blocker === null;
          return (
            <li key={s.id} className="min-w-0 flex-1">
              <button type="button" disabled={!reachable(i)} aria-current={i === current ? 'step' : undefined} onClick={() => onStep(i)} className="group w-full rounded-[6px] text-left disabled:cursor-not-allowed">
                <span className={cx('block h-1.5 rounded-[3px]', i === current ? 'bg-accent' : complete ? 'bg-ink-3' : 'bg-line-strong')} />
                <span className={cx('mt-1.5 flex items-center gap-1 text-[13px]', i === current ? 'font-semibold text-ink' : 'text-ink-3')}>
                  {complete ? <Check size={14} className="shrink-0" aria-label="Done" /> : <span>{i + 1}</span>}
                  <span className="hidden truncate sm:inline">{s.title}</span>
                </span>
              </button>
            </li>
          );
        })}
      </ol>
      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-6">
        <div className="min-w-0">
          <div className="panel p-5 lg:p-6">
            <h2 ref={heading} tabIndex={-1} className="text-[20px] outline-none">
              {step.title}
            </h2>
            <p className="mb-5 mt-1 max-w-[62ch] text-ink-2">{step.guide}</p>
            {step.content}
          </div>
        </div>
        <aside className="lg:sticky lg:top-[calc(80px+env(safe-area-inset-top))] lg:self-start">{aside}</aside>
      </div>
      <div className="glass sticky bottom-[calc(62px+env(safe-area-inset-bottom))] z-20 mt-4 rounded-[14px] border border-line p-2.5 shadow-[var(--shadow)] lg:bottom-4">
        <SummaryRow items={summary} />
        {step.blocker && (
          <div className="mb-2.5">
            <Notice tone="info">{step.blocker}</Notice>
          </div>
        )}
        <div className="flex justify-between gap-3">
          <Button onClick={() => (current === 0 ? onExit() : onStep(current - 1))}>
            <ArrowLeft size={17} aria-hidden /> {current === 0 ? 'Cancel' : 'Back'}
          </Button>
          <Button tone="primary" disabled={step.blocker !== null} onClick={() => (last ? finish.run() : onStep(current + 1))} className="min-w-[132px]">
            {last ? finish.label : 'Continue'} {!last && <ArrowRight size={17} aria-hidden />}
          </Button>
        </div>
      </div>
    </div>
  );
};
