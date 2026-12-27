import { AlertTriangle, Check, ChevronDown, CircleX, Info, Minus, Plus, X } from 'lucide-react';
import { useEffect, useId, useRef, useState, type ButtonHTMLAttributes, type CSSProperties, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { cx } from '../lib/cx';

/* ---------- Buttons ---------- */

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  tone?: 'default' | 'primary' | 'quiet' | 'danger';
  small?: boolean;
}

export const Button = ({ tone = 'default', small = false, className, type = 'button', ...rest }: ButtonProps) => (
  <button
    type={type}
    className={cx('btn', tone === 'primary' && 'btn-primary', tone === 'quiet' && 'btn-quiet', tone === 'danger' && 'btn-danger', small && 'btn-sm', className)}
    {...rest}
  />
);

export const IconButton = ({ label, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { label: string }) => (
  <button
    type="button"
    aria-label={label}
    title={label}
    className={cx('grid size-11 shrink-0 place-items-center rounded-[9px] text-ink-2 hover:bg-sunk hover:text-ink disabled:opacity-40', className)}
    {...rest}
  >
    {children}
  </button>
);

/* ---------- Layout ---------- */

export const Panel = ({ className, children, ...rest }: { className?: string; children: ReactNode } & React.HTMLAttributes<HTMLElement>) => (
  <section className={cx('panel', className)} {...rest}>
    {children}
  </section>
);

export const PageHeader = ({ title, note, actions }: { title: string; note?: ReactNode; actions?: ReactNode }) => (
  <header className="mb-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-3 lg:mb-6">
    <div className="min-w-0">
      <h1 className="text-[26px] lg:text-[32px]">{title}</h1>
      {note && <p className="mt-1 max-w-[60ch] text-ink-2">{note}</p>}
    </div>
    {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
  </header>
);

export const EmptyState = ({ title, children, action }: { title: string; children?: ReactNode; action?: ReactNode }) => (
  <div className="rounded-[14px] border border-dashed border-line-strong px-5 py-8 text-center">
    <p className="font-semibold">{title}</p>
    {children && <p className="mx-auto mt-1 max-w-[46ch] text-ink-2">{children}</p>}
    {action && <div className="mt-4 flex justify-center">{action}</div>}
  </div>
);

/* ---------- Status ---------- */

export type Tone = 'neutral' | 'good' | 'warn' | 'bad' | 'accent';
const BADGE: Record<Tone, string> = {
  neutral: 'bg-sunk text-ink-2',
  good: 'bg-good-soft text-good',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  accent: 'bg-accent-soft text-accent',
};

export const Badge = ({ tone = 'neutral', children }: { tone?: Tone; children: ReactNode }) => (
  <span className={cx('inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-0.5 text-[12.5px] font-semibold', BADGE[tone])}>{children}</span>
);

export const Notice = ({ tone, children, action }: { tone: 'good' | 'warn' | 'bad' | 'info'; children: ReactNode; action?: ReactNode }) => {
  const Icon = tone === 'good' ? Check : tone === 'warn' ? AlertTriangle : tone === 'bad' ? CircleX : Info;
  const color = tone === 'good' ? 'bg-good-soft text-good' : tone === 'warn' ? 'bg-warn-soft text-warn' : tone === 'bad' ? 'bg-bad-soft text-bad' : 'bg-accent-soft text-accent';
  return (
    <div className={cx('flex items-start gap-2.5 rounded-[9px] px-3 py-2.5 text-[14px]', color)}>
      <Icon size={17} className="mt-[2px] shrink-0" aria-hidden />
      <div className="min-w-0 flex-1 text-ink">{children}</div>
      {action}
    </div>
  );
};

/** Horizontal gauge. The number is always printed, so colour is never the only signal. */
export const Meter = ({ label, value, display, tone = 'accent', max = 100 }: { label: ReactNode; value: number; display?: ReactNode; tone?: Tone; max?: number }) => {
  const share = Math.min(1, Math.max(0, value / max));
  const fill = tone === 'good' ? 'bg-good' : tone === 'warn' ? 'bg-warn' : tone === 'bad' ? 'bg-bad' : tone === 'neutral' ? 'bg-ink-3' : 'bg-accent';
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3 text-[14px]">
        <span className="min-w-0 text-ink-2">{label}</span>
        <span className="shrink-0 whitespace-nowrap font-semibold">{display ?? Math.round(value)}</span>
      </div>
      <div className="mt-1 h-1.5 overflow-hidden rounded-[3px] bg-line-strong">
        <div className={cx('h-full rounded-[3px] transition-[width] duration-200', fill)} style={{ width: `${share * 100}%` }} />
      </div>
    </div>
  );
};

export const Stat = ({ label, value, note, tone }: { label: string; value: ReactNode; note?: ReactNode; tone?: 'good' | 'bad' }) => (
  <div className="min-w-0">
    <dt className="text-[13px] text-ink-3">{label}</dt>
    <dd className={cx('text-[17px] font-semibold', tone === 'good' && 'text-good', tone === 'bad' && 'text-bad')}>{value}</dd>
    {note && <dd className="text-[13px] text-ink-2">{note}</dd>}
  </div>
);

/* ---------- Forms ---------- */

export const Field = ({ label, hint, error, children }: { label: string; hint?: ReactNode; error?: string | null; children: (props: { id: string; 'aria-describedby': string | undefined; 'aria-invalid': boolean }) => ReactNode }) => {
  const id = useId();
  const noteId = `${id}-note`;
  const note = error ?? hint;
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[14px] font-semibold">
        {label}
      </label>
      {children({ id, 'aria-describedby': note ? noteId : undefined, 'aria-invalid': Boolean(error) })}
      {note && (
        <p id={noteId} className={cx('mt-1.5 text-[13px]', error ? 'text-bad' : 'text-ink-2')}>
          {note}
        </p>
      )}
    </div>
  );
};

export const Select = ({ className, children, ...rest }: React.SelectHTMLAttributes<HTMLSelectElement>) => (
  <span className="relative block">
    <select className={cx('field appearance-none pr-9', className)} {...rest}>
      {children}
    </select>
    <ChevronDown size={17} aria-hidden className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-3" />
  </span>
);

interface SliderProps {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  display?: ReactNode;
  low?: string;
  high?: string;
  onChange: (value: number) => void;
}

export const Slider = ({ label, value, min, max, step = 1, display, low, high, onChange }: SliderProps) => {
  const id = useId();
  const at = ((value - min) / (max - min)) * 100;
  // A slider that crosses zero fills outward from the middle.
  const zero = min < 0 ? ((0 - min) / (max - min)) * 100 : 0;
  const style = { '--from': `${Math.min(at, zero)}%`, '--to': `${Math.max(at, zero)}%` } as CSSProperties;
  return (
    <div>
      <div className="flex items-baseline justify-between gap-3">
        <label htmlFor={id} className="font-semibold">
          {label}
        </label>
        <span className="text-[14px] font-semibold text-accent">{display ?? value}</span>
      </div>
      <input id={id} type="range" className="slider" min={min} max={max} step={step} value={value} style={style} onChange={(e) => onChange(Number(e.target.value))} />
      {(low || high) && (
        <div className="-mt-1.5 flex justify-between gap-4 text-[13px] text-ink-3">
          <span>{low}</span>
          <span className="text-right">{high}</span>
        </div>
      )}
    </div>
  );
};

export const Stepper = ({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (value: number) => void }) => (
  <div className="flex items-center gap-1" role="group" aria-label={label}>
    <IconButton label={`Lower ${label}`} disabled={value <= min} onClick={() => onChange(value - 1)} className="border border-line-strong bg-raised">
      <Minus size={16} />
    </IconButton>
    <span className="w-7 text-center text-[17px] font-semibold" aria-live="polite">
      {value}
    </span>
    <IconButton label={`Raise ${label}`} disabled={value >= max} onClick={() => onChange(value + 1)} className="border border-line-strong bg-raised">
      <Plus size={16} />
    </IconButton>
  </div>
);

export const Segmented = <T extends string | number>({ label, value, options, onChange, className }: { label: string; value: T; options: { value: T; label: ReactNode; title?: string }[]; onChange: (value: T) => void; className?: string }) => (
  <div role="group" aria-label={label} className={cx('flex rounded-[10px] border border-line bg-sunk p-[3px]', className)}>
    {options.map((o) => (
      <button
        key={String(o.value)}
        type="button"
        title={o.title}
        aria-label={o.title}
        aria-pressed={o.value === value}
        onClick={() => onChange(o.value)}
        className={cx(
          'flex min-h-[38px] flex-1 items-center justify-center gap-1.5 whitespace-nowrap rounded-[7px] px-1.5 text-[14px] sm:px-3 font-semibold',
          o.value === value ? 'bg-raised text-ink shadow-[var(--edge),0_1px_2px_rgb(0_0_0/0.14)]' : 'text-ink-2 hover:text-ink',
        )}
      >
        {o.label}
      </button>
    ))}
  </div>
);

/** A selectable card for mutually exclusive design choices. */
export const Choice = ({ selected, locked, title, note, aside, onSelect }: { selected: boolean; locked?: string | null; title: ReactNode; note?: ReactNode; aside?: ReactNode; onSelect: () => void }) => (
  <button
    type="button"
    aria-pressed={selected}
    disabled={Boolean(locked)}
    onClick={onSelect}
    className={cx(
      'flex w-full items-start gap-3 rounded-[10px] border px-3.5 py-3 text-left transition-colors disabled:opacity-55',
      selected ? 'border-accent bg-accent-soft' : 'border-line-strong bg-raised hover:border-ink-3',
    )}
  >
    <span aria-hidden className={cx('mt-0.5 grid size-[18px] shrink-0 place-items-center rounded-full border', selected ? 'border-accent bg-accent text-accent-ink' : 'border-line-strong')}>
      {selected && <Check size={12} strokeWidth={3.5} />}
    </span>
    <span className="min-w-0 flex-1">
      <span className="block font-semibold">{title}</span>
      {(locked ?? note) && <span className="mt-0.5 block text-[14px] text-ink-2">{locked ?? note}</span>}
    </span>
    {aside && <span className="shrink-0 text-right text-[14px] font-semibold">{aside}</span>}
  </button>
);

/* ---------- Dialogs ---------- */

/** Bottom sheet on phones, centred dialog on wider screens. Focus stays inside. */
export const Sheet = ({ title, onClose, children, footer, wide = false }: { title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; wide?: boolean }) => {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  useEffect(() => {
    const dialog = ref.current;
    if (dialog && !dialog.open) dialog.showModal();
    const overflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = overflow;
      dialog?.close();
    };
  }, []);
  return createPortal(
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={(e) => {
        if (e.target === ref.current) onClose();
      }}
      className="m-0 h-dvh max-h-none w-full max-w-none bg-transparent p-0 text-ink backdrop:bg-black/45"
    >
      <div className="pointer-events-none flex h-full flex-col justify-end sm:items-center sm:justify-center sm:p-6">
        <div className={cx('animate-sheet pointer-events-auto flex max-h-[calc(100dvh-env(safe-area-inset-top)-20px)] w-full flex-col rounded-t-[20px] border border-line bg-panel shadow-[var(--shadow-high)] sm:rounded-[18px]', wide ? 'sm:max-w-[760px]' : 'sm:max-w-[500px]')}>
          <div className="flex items-center justify-between gap-4 border-b border-line py-2 pl-5 pr-2">
            <h2 id={titleId} className="text-[18px]">
              {title}
            </h2>
            <IconButton label="Close" onClick={onClose}>
              <X size={20} />
            </IconButton>
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
          {footer ? <div className="flex flex-wrap justify-end gap-2 border-t border-line px-5 pb-[max(16px,env(safe-area-inset-bottom))] pt-3 sm:pb-4">{footer}</div> : <div className="safe-bottom sm:hidden" />}
        </div>
      </div>
    </dialog>,
    document.body,
  );
};

export const Confirm = ({ title, children, action, onConfirm, onClose }: { title: string; children: ReactNode; action: string; onConfirm: () => void; onClose: () => void }) => (
  <Sheet
    title={title}
    onClose={onClose}
    footer={
      <>
        <Button onClick={onClose}>Cancel</Button>
        <Button
          tone="primary"
          onClick={() => {
            onConfirm();
            onClose();
          }}
        >
          {action}
        </Button>
      </>
    }
  >
    <div className="text-ink-2">{children}</div>
  </Sheet>
);

/* ---------- Money input ---------- */

/** Edits a USD amount in the player's own currency. */
export const PriceInput = ({ usd, toDisplay, fromDisplay, prefix, onChange, ...rest }: { usd: number; toDisplay: (usd: number) => number; fromDisplay: (value: number) => number; prefix: string; onChange: (usd: number) => void } & Omit<React.InputHTMLAttributes<HTMLInputElement>, 'onChange' | 'value' | 'prefix'>) => {
  const [draft, setDraft] = useState<string | null>(null);
  return (
    <span className="relative block">
      <span aria-hidden className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-3">
        {prefix}
      </span>
      <input
        {...rest}
        type="text"
        inputMode="numeric"
        className="field pl-14 font-semibold"
        value={draft ?? (usd > 0 ? String(toDisplay(usd)) : '')}
        placeholder="0"
        onChange={(e) => {
          const digits = e.target.value.replace(/[^\d]/g, '').slice(0, 9);
          setDraft(digits);
          onChange(digits === '' ? 0 : fromDisplay(Number(digits)));
        }}
        onBlur={() => setDraft(null)}
      />
    </span>
  );
};
