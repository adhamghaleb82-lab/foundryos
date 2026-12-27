import type { GameState } from '../engine/types';
import { restoreBench, toBuild, type Outcome } from './actions';
import { gameStore, run } from './gameStore';
import { toast } from './uiStore';

/** True when the bench holds work that is not saved as a draft. */
export const benchHasUnsavedWork = (state: GameState): boolean => {
  const { build, editingId } = state.bench;
  if (Object.keys(build.parts).length === 0 && build.name.trim() === '') return false;
  const saved = state.devices.find((d) => d.id === editingId);
  return !saved || JSON.stringify(toBuild(saved)) !== JSON.stringify(build);
};

/** Swap what is on the bench. Unsaved work can be brought back from the toast. */
export const changeBench = (action: (state: GameState) => Outcome): ReturnType<typeof run> => {
  const before = gameStore.get();
  const result = run(action);
  if (result.ok && benchHasUnsavedWork(before)) {
    toast('The unsaved build on your bench was replaced.', 'info', { label: 'Undo', run: () => run((s) => restoreBench(s, before.bench)) });
  }
  return result;
};
