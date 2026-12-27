import { Minus, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { FIXTURES, footprintSize, placementProblem, roomSpec } from '../engine/storefront';
import type { Fixture } from '../engine/types';
import { formatMoney, formatMoneyTag } from '../engine/money';
import { gameStore, useGame } from '../store/gameStore';
import { onFrame, simulation } from '../sim/loop';
import { StoreRenderer } from '../sim/renderer';

interface Props {
  arranging: boolean;
  selectedId: string | null;
  /** The piece waiting to be placed, at its current position. */
  placing: Fixture | null;
  onSelect: (id: string | null) => void;
  /** Live mode: a display was tapped. */
  onOpenDisplay: (id: string) => void;
  onPreview: (fixture: Fixture) => void;
  onPlace: (fixture: Fixture) => void;
  onMove: (id: string, x: number, y: number, rot: 0 | 1) => void;
  onRotate: () => void;
  onRemove: () => void;
  onCancel: () => void;
}

interface Drag {
  pointer: number;
  startX: number;
  startY: number;
  lastX: number;
  lastY: number;
  moved: boolean;
  fixture: Fixture | null;
  grabX: number;
  grabY: number;
}

const ZOOMS = [1, 1.5, 2.1];

export const StoreCanvas = (props: Props) => {
  const { arranging, selectedId, placing } = props;
  const wrap = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const renderer = useRef<StoreRenderer | null>(null);
  const drag = useRef<Drag | null>(null);
  /** Position of the piece being dragged. Kept out of React so dragging stays smooth. */
  const dragged = useRef<Fixture | null>(null);
  const latest = useRef(props);
  latest.current = props;
  const tier = useGame((s) => s.room.tier);
  const [zoomIndex, setZoomIndex] = useState(0);

  useEffect(() => {
    const element = canvas.current;
    const holder = wrap.current;
    if (!element || !holder) return;
    const r = new StoreRenderer(element);
    renderer.current = r;
    const measure = (): void => {
      const width = holder.clientWidth;
      const room = gameStore.get().room;
      const limit = window.innerWidth >= 1024 ? Math.max(360, window.innerHeight - 220) : window.innerHeight * 0.62;
      const height = Math.round(Math.min(StoreRenderer.idealHeight(width, room), limit));
      holder.style.height = `${height}px`;
      r.resize(width, height);
    };
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(holder);
    window.addEventListener('resize', measure);
    let accent = '#1a4fc4';
    const stop = onFrame(() => {
      const state = gameStore.get();
      const p = latest.current;
      const active = dragged.current ?? p.placing;
      accent = getComputedStyle(document.documentElement).getPropertyValue('--accent').trim() || accent;
      r.draw(simulation, state, {
        arranging: p.arranging,
        selectedId: p.selectedId,
        ghost: active ? { fixture: active, ok: placementProblem(active, state.room, state.fixtures) === null } : null,
        formatPrice: (usd) => formatMoney(usd, state.settings.currency),
        formatPriceShort: (usd) => formatMoneyTag(usd, state.settings.currency),
        accent,
      });
    });
    return () => {
      stop();
      observer.disconnect();
      window.removeEventListener('resize', measure);
      renderer.current = null;
    };
  }, [tier]);

  useEffect(() => {
    const r = renderer.current;
    if (r) r.zoom = ZOOMS[zoomIndex] ?? 1;
  }, [zoomIndex, tier]);

  const point = (e: React.PointerEvent): { x: number; y: number } => {
    const box = e.currentTarget.getBoundingClientRect();
    return { x: e.clientX - box.left, y: e.clientY - box.top };
  };

  /** Where a piece lands when its grabbed cell is under the pointer. */
  const target = (fixture: Fixture, x: number, y: number, grabX = 0, grabY = 0): Fixture => {
    const r = renderer.current;
    const { room } = gameStore.get();
    if (!r) return fixture;
    if (FIXTURES[fixture.kind].mount === 'wall') return { ...fixture, ...r.wallAt(x, room) };
    const { cols, rows } = roomSpec(room);
    const { w, d } = footprintSize(fixture);
    const cell = r.cellAt(x, y);
    return { ...fixture, x: Math.min(cols - w, Math.max(0, cell.x - grabX)), y: Math.min(rows - d, Math.max(0, cell.y - grabY)) };
  };

  const onPointerDown = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const r = renderer.current;
    if (!r || e.button !== 0) return;
    const { x, y } = point(e);
    const state = gameStore.get();
    const hit = arranging && !placing ? r.fixtureAt(x, y, state.fixtures, state.room) : null;
    const cell = r.cellAt(x, y);
    const inFootprint = hit ? { gx: Math.min(footprintSize(hit).w - 1, Math.max(0, cell.x - hit.x)), gy: Math.min(footprintSize(hit).d - 1, Math.max(0, cell.y - hit.y)) } : { gx: 0, gy: 0 };
    drag.current = { pointer: e.pointerId, startX: x, startY: y, lastX: x, lastY: y, moved: false, fixture: hit, grabX: inFootprint.gx, grabY: inFootprint.gy };
    if (arranging || zoomIndex > 0) e.currentTarget.setPointerCapture(e.pointerId);
  };

  const onPointerMove = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const { x, y } = point(e);
    const d = drag.current;
    const r = renderer.current;
    if (!r) return;
    if (!d) {
      if (placing && e.pointerType === 'mouse') props.onPreview(target(placing, x, y));
      return;
    }
    if (d.pointer !== e.pointerId) return;
    if (!d.moved && Math.hypot(x - d.startX, y - d.startY) > 7) {
      d.moved = true;
      if (d.fixture) props.onSelect(d.fixture.id);
    }
    if (d.moved) {
      if (d.fixture) dragged.current = target(d.fixture, x, y, d.grabX, d.grabY);
      else if (placing) props.onPreview(target(placing, x, y));
      else if (zoomIndex > 0) {
        r.panX += x - d.lastX;
        r.panY += y - d.lastY;
      }
    }
    d.lastX = x;
    d.lastY = y;
  };

  const onPointerUp = (e: React.PointerEvent<HTMLCanvasElement>): void => {
    const d = drag.current;
    const r = renderer.current;
    drag.current = null;
    if (!d || !r || d.pointer !== e.pointerId) return;
    const { x, y } = point(e);
    if (placing) {
      props.onPlace(target(placing, x, y));
      return;
    }
    if (dragged.current && d.fixture) {
      const to = dragged.current;
      dragged.current = null;
      props.onMove(d.fixture.id, to.x, to.y, to.rot);
      return;
    }
    if (d.moved) return;
    if (arranging) {
      props.onSelect(d.fixture?.id ?? null);
      return;
    }
    const state = gameStore.get();
    const hit = r.fixtureAt(x, y, state.fixtures, state.room);
    if (hit && FIXTURES[hit.kind].stands > 0) props.onOpenDisplay(hit.id);
  };

  const onPointerCancel = (): void => {
    drag.current = null;
    dragged.current = null;
  };

  const onKeyDown = (e: React.KeyboardEvent): void => {
    if (!arranging) return;
    const active = placing ?? gameStore.get().fixtures.find((f) => f.id === selectedId) ?? null;
    if (!active) return;
    const wall = FIXTURES[active.kind].mount === 'wall';
    const step = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] }[e.key];
    if (step) {
      e.preventDefault();
      const [dx = 0, dy = 0] = step;
      const next: Fixture = wall ? (active.rot === 0 ? { ...active, x: active.x + (dx || dy) } : { ...active, y: active.y + (dx || dy) }) : { ...active, x: active.x + dx, y: active.y + dy };
      if (placing) props.onPreview(next);
      else props.onMove(active.id, next.x, next.y, next.rot);
    } else if (e.key === 'Enter' && placing) {
      e.preventDefault();
      props.onPlace(placing);
    } else if (e.key.toLowerCase() === 'r') props.onRotate();
    else if ((e.key === 'Delete' || e.key === 'Backspace') && !placing) props.onRemove();
    else if (e.key === 'Escape') props.onCancel();
  };

  return (
    <div ref={wrap} className="relative overflow-hidden rounded-[14px] border border-line bg-[linear-gradient(#aebbc2,#d5dcdf)] dark:bg-[linear-gradient(#1a2227,#2a343a)]">
      <canvas
        ref={canvas}
        tabIndex={0}
        role="application"
        aria-label={arranging ? 'Shop floor. Use arrow keys to move the selected piece, R to rotate, Delete to sell.' : 'Live view of your shop. Display stands are also listed beside it.'}
        className="absolute inset-0 size-full"
        style={{ touchAction: arranging || zoomIndex > 0 ? 'none' : 'pan-y', cursor: arranging ? (placing ? 'copy' : 'grab') : zoomIndex > 0 ? 'move' : 'default' }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerCancel}
        onKeyDown={onKeyDown}
      />
      <div className="absolute right-2 top-2 flex flex-col overflow-hidden rounded-[9px] border border-black/10 bg-white/90 text-[#11181c] shadow-[var(--shadow)]">
        <button type="button" aria-label="Zoom in" disabled={zoomIndex >= ZOOMS.length - 1} onClick={() => setZoomIndex((z) => z + 1)} className="grid size-10 place-items-center disabled:opacity-35">
          <Plus size={18} />
        </button>
        <button type="button" aria-label="Zoom out" disabled={zoomIndex <= 0} onClick={() => setZoomIndex((z) => z - 1)} className="grid size-10 place-items-center border-t border-black/10 disabled:opacity-35">
          <Minus size={18} />
        </button>
      </div>
    </div>
  );
};
