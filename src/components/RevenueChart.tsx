import { useEffect, useRef, useState } from 'react';
import { fromDisplay, toDisplay } from '../engine/money';
import type { DayRecord } from '../engine/types';
import type { Money } from '../lib/hooks';

const HEIGHT = 190;
const BASE = 160;
const TOP = 12;

const niceCeiling = (value: number): number => {
  if (value <= 0) return 100;
  const power = 10 ** Math.floor(Math.log10(value));
  return ([1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((m) => m * power >= value) ?? 10) * power;
};

/** Money in per day for the last two weeks. Today is still filling up, so it is outlined. */
export const RevenueChart = ({ history, today, money }: { history: DayRecord[]; today: DayRecord; money: Money }) => {
  const [active, setActive] = useState<number | null>(null);
  const holder = useRef<HTMLDivElement>(null);
  // Drawn at its real pixel width, so labels keep their size on every screen.
  const [width, setWidth] = useState(320);
  useEffect(() => {
    const el = holder.current;
    if (!el) return;
    const observer = new ResizeObserver(() => setWidth(Math.max(240, el.clientWidth)));
    observer.observe(el);
    return () => observer.disconnect();
  }, []);
  const days = [...history.slice(-13), today];
  // Round in the player's currency, so the axis reads 300K and not 288K.
  const max = fromDisplay(niceCeiling(toDisplay(Math.max(...days.map((d) => d.revenue)), money.currency)), money.currency);
  const ticks = [0, 0.5, 1].map((share) => ({ value: max * share, label: money.compact(max * share) }));
  const left = Math.max(...ticks.map((t) => t.label.length)) * 7.4 + 12;
  const step = (width - left) / Math.max(days.length, 7);
  /** Narrow screens label every second or third day, counted back from today. */
  const labelEvery = Math.ceil(38 / step);
  const barWidth = Math.min(28, step * 0.62);
  const y = (v: number): number => BASE - (v / max) * (BASE - TOP);
  const shown = active === null ? null : days[active];
  return (
    <div ref={holder}>
      <div className="flex h-6 items-baseline gap-x-4 text-[14px] text-ink-2" aria-live="off">
        {shown ? (
          <>
            <span className="font-semibold text-ink">
              Day {shown.day}: {money.format(shown.revenue)}
            </span>
            <span>
              {shown.units} sold to {shown.visitors} visitors
            </span>
          </>
        ) : (
          <span>Select a day for details</span>
        )}
      </div>
      <svg viewBox={`0 0 ${width} ${HEIGHT}`} width={width} height={HEIGHT} className="block max-w-full" role="img" aria-label={`Money in per day. ${days.map((d) => `Day ${d.day}: ${money.format(d.revenue)}`).join('. ')}`} onPointerLeave={() => setActive(null)}>
        {ticks.map((t) => (
          <g key={t.value}>
            <line x1={left} x2={width} y1={y(t.value)} y2={y(t.value)} stroke="var(--line)" />
            <text x={left - 8} y={y(t.value) + 4} textAnchor="end" fontSize="12.5" fill="var(--ink-3)">
              {t.label}
            </text>
          </g>
        ))}
        {days.map((d, i) => {
          const x = left + i * step + (step - barWidth) / 2;
          const top = y(d.revenue);
          const h = BASE - top;
          const r = Math.min(4, h);
          const isToday = i === days.length - 1;
          const bar = `M${x} ${BASE}V${top + r}q0 ${-r} ${r} ${-r}h${barWidth - 2 * r}q${r} 0 ${r} ${r}V${BASE}Z`;
          return (
            <g key={d.day}>
              {h > 0.5 && (
                <path d={bar} fill={isToday ? 'var(--accent-soft)' : 'var(--accent)'} stroke={isToday ? 'var(--accent)' : 'none'} strokeWidth="1.5" opacity={active === null || active === i ? 1 : 0.5} />
              )}
              {(days.length - 1 - i) % labelEvery === 0 && (
                <text x={isToday ? Math.min(x + barWidth / 2, width - 18) : x + barWidth / 2} y={BASE + 19} textAnchor="middle" fontSize="12.5" fill={active === i ? 'var(--ink)' : 'var(--ink-3)'}>
                  {isToday ? 'Today' : d.day}
                </text>
              )}
              <rect x={left + i * step} y={0} width={step} height={HEIGHT} fill="transparent" onPointerEnter={() => setActive(i)} onPointerDown={() => setActive(i)} />
            </g>
          );
        })}
      </svg>
    </div>
  );
};
