/** One animation loop drives the simulation and any canvas that wants to draw it. */
import { endDay, recordReview, recordSale, recordVisitor, setClock } from '../store/actions';
import { commit, gameStore, withoutAutosave } from '../store/gameStore';
import { createStore } from '../store/createStore';
import { StoreSimulation } from './StoreSimulation';

export const simulation = new StoreSimulation({
  getState: gameStore.get,
  onVisitor: () => withoutAutosave(() => commit(recordVisitor(gameStore.get()))),
  onSale: (deviceId, buyer) => {
    const outcome = recordSale(gameStore.get(), deviceId, buyer);
    if (outcome.ok) commit(outcome.state);
    return outcome.ok;
  },
  onReview: (review) => commit(recordReview(gameStore.get(), review)),
  onClock: (minute) => withoutAutosave(() => commit(setClock(gameStore.get(), minute))),
  onDayEnd: () => commit(endDay(gameStore.get())),
});

/** True while the player rearranges the shop. Time stands still. */
export const arrangingStore = createStore(false);

type FrameListener = (now: number) => void;
const listeners = new Set<FrameListener>();

export const onFrame = (listener: FrameListener): (() => void) => {
  listeners.add(listener);
  return () => listeners.delete(listener);
};

export const startLoop = (): (() => void) => {
  let frame = 0;
  let last = performance.now();
  const loop = (now: number): void => {
    // Clamp so returning to a background tab does not fast-forward the shop.
    const seconds = Math.min(0.1, Math.max(0, (now - last) / 1000));
    last = now;
    const state = gameStore.get();
    if (state.founded && state.speed > 0 && !arrangingStore.get()) simulation.step(seconds * state.speed);
    listeners.forEach((l) => l(now));
    frame = requestAnimationFrame(loop);
  };
  frame = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(frame);
};

// The loop holds live state, so a hot-swapped copy would run beside the old one. Reload instead.
if (import.meta.hot) import.meta.hot.accept(() => window.location.reload());
