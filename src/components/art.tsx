/** Drawn hardware. Everything here is SVG so it stays sharp and themeable. */
import { Laptop, Monitor, Smartphone, Tablet, Watch, type LucideIcon } from 'lucide-react';
import { CATEGORIES } from '../engine/categories';
import { finishColor } from '../engine/starter';
import type { DeviceCategory, FinishId, Part, SlotId, Tier } from '../engine/types';
import { cx } from '../lib/cx';

export const CATEGORY_ICON: Record<DeviceCategory, LucideIcon> = { phone: Smartphone, tablet: Tablet, watch: Watch, laptop: Laptop, pc: Monitor };

/** Front view of a finished device in its chosen colour. */
export const DeviceThumb = ({ category, finish, glow = '#2C64E3', className }: { category: DeviceCategory; finish: FinishId; glow?: string; className?: string }) => {
  const { color, edge } = finishColor(finish);
  const screen = '#0d1317';
  return (
    <svg viewBox="0 0 64 64" className={cx('size-14 shrink-0', className)} aria-hidden>
      {category === 'phone' && (
        <>
          <rect x="19" y="6" width="26" height="52" rx="6" fill={color} stroke={edge} strokeWidth="1.5" />
          <rect x="21.5" y="8.5" width="21" height="47" rx="4" fill={screen} />
          <rect x="28" y="11" width="8" height="2.4" rx="1.2" fill={edge} />
          <path d="M21.5 42c7-7 14 3 21-5v14.500a4 4 0 0 1-4 4h-13a4 4 0 0 1-4-4z" fill={glow} />
        </>
      )}
      {category === 'tablet' && (
        <>
          <rect x="12" y="8" width="40" height="48" rx="5" fill={color} stroke={edge} strokeWidth="1.5" />
          <rect x="15.5" y="11.5" width="33" height="41" rx="2.5" fill={screen} />
          <path d="M15.5 40c11-9 22 4 33-6v16a2.5 2.5 0 0 1-2.5 2.500h-28a2.5 2.5 0 0 1-2.5-2.500z" fill={glow} />
        </>
      )}
      {category === 'watch' && (
        <>
          <path d="M23 20 25 5h14l2 15zM23 44l2 15h14l2-15z" fill={edge} />
          <rect x="17" y="17" width="30" height="30" rx="9" fill={color} stroke={edge} strokeWidth="1.5" />
          <rect x="47" y="27" width="3" height="9" rx="1.5" fill={edge} />
          <rect x="20.5" y="20.5" width="23" height="23" rx="6" fill={screen} />
          <path d="M32 25v7l5 3" stroke={glow} strokeWidth="2.6" fill="none" strokeLinecap="round" strokeLinejoin="round" />
        </>
      )}
      {category === 'laptop' && (
        <>
          <rect x="12" y="13" width="40" height="29" rx="3" fill={color} stroke={edge} strokeWidth="1.5" />
          <rect x="14.5" y="15.5" width="35" height="24" rx="1.5" fill={screen} />
          <path d="M14.5 32c12-8 23 3 35-5v11a1.5 1.5 0 0 1-1.5 1.500h-32a1.5 1.5 0 0 1-1.5-1.500z" fill={glow} />
          <path d="M6 43h52l-3 6a2 2 0 0 1-1.8 1H10.800A2 2 0 0 1 9 49z" fill={color} stroke={edge} strokeWidth="1.5" />
        </>
      )}
      {category === 'pc' && (
        <>
          <rect x="17" y="6" width="30" height="50" rx="4" fill={color} stroke={edge} strokeWidth="1.5" />
          <rect x="20.5" y="10" width="23" height="36" rx="2" fill={screen} />
          <circle cx="32" cy="20" r="6.5" fill="none" stroke={glow} strokeWidth="2.4" />
          <circle cx="32" cy="36" r="6.5" fill="none" stroke={glow} strokeWidth="2.4" />
          <circle cx="40" cy="51" r="1.6" fill={glow} />
          <path d="M20 58h6M38 58h6" stroke={edge} strokeWidth="3" strokeLinecap="round" />
        </>
      )}
    </svg>
  );
};

/* ---------- Exploded view ---------- */

/** Stacking order, top layer first. */
const STACK: Record<DeviceCategory, SlotId[]> = {
  phone: ['display', 'camera', 'cpu', 'memory', 'battery', 'chassis'],
  tablet: ['display', 'stylusAudio', 'cpu', 'memory', 'battery', 'chassis'],
  watch: ['display', 'cpu', 'memory', 'battery', 'sensors', 'chassis'],
  laptop: ['display', 'cooling', 'cpu', 'gpu', 'memory', 'battery', 'chassis'],
  pc: ['cooling', 'cpu', 'gpu', 'ram', 'storage', 'motherboard', 'psu', 'chassis'],
};

/** Plate size per class, in drawing units along each isometric axis. */
const PLATE: Record<DeviceCategory, readonly [number, number]> = { phone: [56, 100], tablet: [80, 100], watch: [66, 66], laptop: [104, 78], pc: [90, 90] };

type Shape = readonly [x: number, y: number, w: number, d: number, h: number];
/** Component outlines on each plate, as shares of the plate. Height is in units. */
const DETAIL: Record<SlotId, Shape[]> = {
  display: [],
  chassis: [],
  battery: [[0.12, 0.16, 0.76, 0.68, 5]],
  cpu: [[0.3, 0.3, 0.4, 0.34, 4]],
  gpu: [[0.14, 0.22, 0.72, 0.4, 5]],
  camera: [[0.12, 0.08, 0.32, 0.18, 5], [0.12, 0.32, 0.32, 0.18, 5]],
  stylusAudio: [[0.08, 0.06, 0.84, 0.08, 4], [0.08, 0.86, 0.84, 0.08, 4]],
  sensors: [[0.24, 0.24, 0.22, 0.22, 3], [0.54, 0.24, 0.22, 0.22, 3], [0.24, 0.54, 0.22, 0.22, 3], [0.54, 0.54, 0.22, 0.22, 3]],
  memory: [[0.16, 0.24, 0.28, 0.24, 3], [0.54, 0.24, 0.28, 0.24, 3]],
  ram: [[0.2, 0.12, 0.09, 0.76, 9], [0.38, 0.12, 0.09, 0.76, 9]],
  storage: [[0.22, 0.4, 0.56, 0.18, 3]],
  motherboard: [[0.12, 0.12, 0.3, 0.3, 3], [0.56, 0.12, 0.1, 0.6, 5], [0.14, 0.68, 0.34, 0.12, 4]],
  psu: [[0.14, 0.2, 0.72, 0.6, 9]],
  cooling: [[0.1, 0.14, 0.36, 0.72, 6], [0.54, 0.14, 0.36, 0.72, 6]],
};

const TIER_FILL: Record<Tier, string> = {
  budget: 'color-mix(in oklab, var(--raised), var(--ink) 14%)',
  midrange: 'color-mix(in oklab, var(--raised), var(--ink) 26%)',
  flagship: 'color-mix(in oklab, var(--raised), var(--ink) 42%)',
  pro: 'color-mix(in oklab, var(--raised), var(--ink) 60%)',
};

const COS = 0.866;
const SIN = 0.5;

/** Three visible faces of an isometric box. */
const boxPaths = (ox: number, oy: number, x: number, y: number, w: number, d: number, h: number) => {
  const p = (px: number, py: number, z: number): string => `${(ox + (px - py) * COS).toFixed(1)} ${(oy + (px + py) * SIN - z).toFixed(1)}`;
  return {
    top: `M${p(x, y, h)}L${p(x + w, y, h)}L${p(x + w, y + d, h)}L${p(x, y + d, h)}Z`,
    left: `M${p(x, y + d, h)}L${p(x + w, y + d, h)}L${p(x + w, y + d, 0)}L${p(x, y + d, 0)}Z`,
    right: `M${p(x + w, y, h)}L${p(x + w, y + d, h)}L${p(x + w, y + d, 0)}L${p(x + w, y, 0)}Z`,
  };
};

const Box = ({ at, fill, x, y, w, d, h }: { at: readonly [number, number]; fill: string; x: number; y: number; w: number; d: number; h: number }) => {
  const f = boxPaths(at[0], at[1], x, y, w, d, h);
  return (
    <>
      <path d={f.top} fill={fill} />
      <path d={f.left} fill={`color-mix(in oklab, ${fill}, #000 22%)`} />
      <path d={f.right} fill={`color-mix(in oklab, ${fill}, #000 36%)`} />
    </>
  );
};

/** The device pulled apart. Each layer is a slot: outlined while empty, solid once filled. */
export const ExplodedView = ({ category, parts, selected, finish, onSelect }: { category: DeviceCategory; parts: Partial<Record<SlotId, Part>>; selected: SlotId | null; finish: FinishId; onSelect: (slot: SlotId) => void }) => {
  const stack = STACK[category];
  const [w, d] = PLATE[category];
  const gap = stack.length > 7 ? 41 : stack.length > 6 ? 46 : 52;
  const plateHeight = (w + d) * SIN;
  const originX = 12 + d * COS;
  const right = originX + w * COS;
  const height = plateHeight + gap * (stack.length - 1) + 34;
  const { color } = finishColor(finish);
  return (
    <svg viewBox={`0 0 340 ${height}`} className="block w-full select-none" role="group" aria-label={`Exploded view of the ${CATEGORIES[category].label.toLowerCase()}`}>
      {[...stack].reverse().map((slot) => {
        const index = stack.indexOf(slot);
        const y = 18 + index * gap;
        const part = parts[slot];
        const spec = CATEGORIES[category].slots.find((s) => s.id === slot);
        const active = selected === slot;
        const fill = !part ? 'none' : slot === 'chassis' ? color : slot === 'display' ? '#141c22' : part.origin === 'custom' ? 'var(--accent)' : TIER_FILL[part.tier];
        const at = [originX, y] as const;
        const outline = boxPaths(originX, y, 0, 0, w, d, 4);
        const labelY = y + plateHeight / 2;
        return (
          <g
            key={slot}
            role="button"
            tabIndex={0}
            aria-label={`${spec?.label ?? slot}: ${part ? part.name : 'empty'}`}
            aria-pressed={active}
            className="cursor-pointer outline-none [&:focus-visible_.ring]:stroke-accent [&:hover_.ring]:stroke-ink-3"
            onClick={() => onSelect(slot)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onSelect(slot);
              }
            }}
          >
            {part ? (
              <>
                <Box at={at} fill={slot === 'chassis' || slot === 'display' ? fill : 'color-mix(in oklab, var(--panel), var(--ink) 9%)'} x={0} y={0} w={w} d={d} h={4} />
                {DETAIL[slot].map(([sx, sy, sw, sd, sh], i) => (
                  <Box key={i} at={[originX, y - 4]} fill={fill} x={sx * w} y={sy * d} w={sw * w} d={sd * d} h={sh} />
                ))}
                {slot === 'display' && <path d={boxPaths(originX, y, w * 0.06, d * 0.06, w * 0.88, d * 0.88, 4).top} fill="var(--accent)" opacity="0.34" />}
              </>
            ) : (
              <path d={outline.top} fill="var(--sunk)" fillOpacity="0.75" stroke="var(--line-strong)" strokeWidth="1.2" strokeDasharray="4 4" />
            )}
            <path d={outline.top} className="ring" fill="transparent" strokeWidth={active ? 2.4 : 1.2} stroke={active ? 'var(--accent)' : part ? 'var(--line)' : 'transparent'} />
            <path d={`M${right - 4} ${labelY - 2}H${right + 12}`} stroke={active ? 'var(--accent)' : 'var(--line-strong)'} strokeWidth="1.2" />
            <rect x={right + 12} y={labelY - 19} width={340 - right - 12} height="36" fill="transparent" />
            <text x={right + 17} y={labelY - 4} fontSize="12.5" fontWeight="650" fill={active ? 'var(--accent)' : 'var(--ink)'}>
              {spec?.label}
            </text>
            <text x={right + 17} y={labelY + 11} fontSize="11.5" fill={part ? 'var(--ink-2)' : 'var(--ink-3)'}>
              {part ? clip(part.name, Math.floor((340 - right - 17) / 6)) : 'Empty'}
            </text>
          </g>
        );
      })}
    </svg>
  );
};

const clip = (text: string, length: number): string => (text.length > length ? `${text.slice(0, length - 1).trimEnd()}…` : text);
