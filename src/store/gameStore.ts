import type { GameState } from '../engine/types';
import { levelSpec } from '../engine/economy';
import { isStandalone, isTouch } from '../lib/platform';
import type { Outcome } from './actions';
import { createStore, useStore } from './createStore';
import { exportFileName, loadGame, parseSave, SAVE_KEY } from './persistence';
import { toast } from './uiStore';

const loaded = loadGame(window.localStorage);
export const gameStore = createStore<GameState>(loaded.state);
export const loadProblem = loaded.problem;

export const useGame = <S>(selector: (state: GameState) => S): S => useStore(gameStore, selector);

/* ---------- Autosave ---------- */

export type SaveStatus = 'saved' | 'saving' | 'error' | 'elsewhere';
export const saveStore = createStore<SaveStatus>('saved');

const SAVE_DELAY_MS = 700;
let timer: number | undefined;
let paused = false;

/** Clock ticks and visitor counts change constantly. They ride along with the next real save. */
export const withoutAutosave = (change: () => void): void => {
  paused = true;
  try {
    change();
  } finally {
    paused = false;
  }
};

export const saveNow = (): void => {
  window.clearTimeout(timer);
  timer = undefined;
  if (saveStore.get() === 'elsewhere') return;
  try {
    window.localStorage.setItem(SAVE_KEY, JSON.stringify(gameStore.get()));
    saveStore.set('saved');
  } catch {
    saveStore.set('error');
  }
};

/** Start saving on every change. Returns a cleanup function. */
export const startAutosave = (): (() => void) => {
  const stop = gameStore.subscribe(() => {
    if (paused || saveStore.get() === 'elsewhere' || timer !== undefined) return;
    saveStore.set('saving');
    timer = window.setTimeout(saveNow, SAVE_DELAY_MS);
  });
  // iOS can kill a home-screen app without warning, so flush whenever it is hidden.
  const flush = (): void => {
    if (document.visibilityState === 'hidden' && gameStore.get().founded) saveNow();
  };
  const flushAlways = (): void => {
    if (gameStore.get().founded) saveNow();
  };
  // Another tab saved over us. Stop writing so the two do not fight.
  const onStorage = (event: StorageEvent): void => {
    if (event.key === SAVE_KEY && event.newValue !== null) {
      window.clearTimeout(timer);
      timer = undefined;
      saveStore.set('elsewhere');
    }
  };
  document.addEventListener('visibilitychange', flush);
  window.addEventListener('pagehide', flushAlways);
  window.addEventListener('storage', onStorage);
  return () => {
    stop();
    document.removeEventListener('visibilitychange', flush);
    window.removeEventListener('pagehide', flushAlways);
    window.removeEventListener('storage', onStorage);
  };
};

/* ---------- Dispatch ---------- */

/** Commit new state and announce level-ups, whichever action caused them. */
export const commit = (next: GameState): void => {
  const before = gameStore.get();
  gameStore.set(next);
  if (next.level > before.level && next.founded && before.founded) {
    const spec = levelSpec(next.level);
    toast(`Level ${spec.level}: ${spec.title}. New unlocks: ${spec.unlocks.join(', ')}.`, 'good');
  }
};

/** Run a pure action against the live state. Returns the new id on success. */
export const run = (
  action: (state: GameState) => Outcome,
  options: { quiet?: boolean } = {},
): { ok: true; id: string | undefined } | { ok: false; reason: string } => {
  const outcome = action(gameStore.get());
  if (!outcome.ok) {
    if (!options.quiet) toast(outcome.reason, 'bad');
    return outcome;
  }
  commit(outcome.state);
  if (outcome.message && !options.quiet) toast(outcome.message, 'good');
  return { ok: true, id: outcome.id };
};

/* ---------- Backup ---------- */

const download = (file: File): void => {
  const url = URL.createObjectURL(file);
  const link = document.createElement('a');
  link.href = url;
  link.download = file.name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
};

export const exportSave = async (): Promise<void> => {
  const state = gameStore.get();
  const file = new File([JSON.stringify(state, null, 2)], exportFileName(state), { type: 'application/json' });
  // Installed iPhone apps have no download manager, so hand the file to the share sheet there.
  if (isStandalone() && isTouch() && navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file] });
      return;
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
    }
  }
  download(file);
};

export const importSave = async (file: File): Promise<{ ok: true; name: string } | { ok: false; reason: string }> => {
  try {
    const state = parseSave(await file.text());
    gameStore.set(state);
    saveNow();
    return { ok: true, name: state.companyName };
  } catch (error) {
    return { ok: false, reason: error instanceof Error ? error.message : 'That file could not be read.' };
  }
};
