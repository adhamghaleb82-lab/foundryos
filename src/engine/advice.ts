import { LOAN_CASH_CEILING } from './economy';
import { calculateStoreAppeal, devicesOnDisplay } from './storefront';
import type { GameState } from './types';

export interface NextStep {
  id: string;
  title: string;
  detail: string;
  action: string;
  target: 'parts' | 'os' | 'bench' | 'portfolios' | 'store' | 'settings';
  /** Device the step is about, when there is one. */
  deviceId?: string;
}

/** The most useful things to do right now, best first. */
export const getNextSteps = (state: GameState): NextStep[] => {
  const steps: NextStep[] = [];
  const open = new Set(state.portfolios.filter((p) => !p.archived).map((p) => p.id));
  const mine = state.devices.filter((d) => open.has(d.portfolioId));
  const active = mine.filter((d) => d.status === 'active');
  const drafts = mine.filter((d) => d.status === 'draft');
  const shown = new Set(devicesOnDisplay(state).map((d) => d.id));
  const emptyStands = state.fixtures.reduce((n, f) => n + f.deviceIds.filter((id) => id === null).length, 0);

  if (state.cash < LOAN_CASH_CEILING && state.loanBalance === 0) {
    steps.push({ id: 'loan', title: 'Cash is running low', detail: 'The bank offers a bridge loan while you recover.', action: 'See the loan', target: 'settings' });
  }
  if (!state.systems.some((o) => !o.archived)) {
    steps.push({ id: 'os', title: 'Build your operating system', detail: 'No device can ship without one.', action: 'Open OS studio', target: 'os' });
  }
  for (const d of active.filter((x) => x.stock === 0).slice(0, 2)) {
    steps.push({ id: `stock-${d.id}`, title: `Restock ${d.name}`, detail: shown.has(d.id) ? 'It is on display with nothing left to sell.' : 'There are no units to sell.', action: 'Build units', target: 'portfolios', deviceId: d.id });
  }
  const hidden = active.find((d) => d.stock > 0 && !shown.has(d.id));
  if (hidden) {
    steps.push({ id: 'display', title: `Put ${hidden.name} on display`, detail: emptyStands > 0 ? 'Shoppers only buy what they can see, and you have a free stand.' : 'Shoppers only buy what they can see. Add a stand for it.', action: 'Open storefront', target: 'store' });
  }
  const draft = drafts[0];
  if (draft) {
    steps.push({ id: `draft-${draft.id}`, title: `Finish ${draft.name}`, detail: draft.osId ? 'The build is saved as a draft and ready to review.' : 'It still needs an operating system.', action: 'Open on bench', target: 'bench', deviceId: draft.id });
  } else if (active.length === 0) {
    steps.push({ id: 'bench', title: 'Assemble your first device', detail: 'Pick a starter blueprint to fill every slot in one tap.', action: 'Open bench', target: 'bench' });
  }
  if (state.parts.length === 0) {
    steps.push({ id: 'part', title: 'Design your first custom part', detail: 'The guide walks through it in five steps.', action: 'Start designing', target: 'parts' });
  }
  const tip = calculateStoreAppeal(state).tips[0];
  if (tip) steps.push({ id: 'tip', title: 'Improve the shop', detail: tip, action: 'Open storefront', target: 'store' });
  return steps.slice(0, 3);
};
