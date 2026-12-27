import { createStore, useStore } from './createStore';

/* ---------- Navigation. The hash keeps back, forward and reload working. ---------- */

export const VIEWS = ['company', 'parts', 'os', 'bench', 'portfolios', 'store', 'reviews', 'ledger', 'settings'] as const;
export type ViewId = (typeof VIEWS)[number];

const readHash = (): ViewId => {
  const id = window.location.hash.replace(/^#\/?/, '');
  return (VIEWS as readonly string[]).includes(id) ? (id as ViewId) : 'company';
};

export const viewStore = createStore<ViewId>(readHash());
window.addEventListener('hashchange', () => {
  viewStore.set(readHash());
  window.scrollTo(0, 0);
});

export const go = (view: ViewId): void => {
  if (readHash() === view) viewStore.set(view);
  else window.location.hash = `/${view}`;
};
export const useView = (): ViewId => useStore(viewStore, (v) => v);

/* ---------- Toasts ---------- */

export type ToastTone = 'good' | 'bad' | 'info';
export interface Toast {
  id: number;
  text: string;
  tone: ToastTone;
  action?: { label: string; run: () => void };
}

export const toastStore = createStore<Toast[]>([]);
let nextToast = 1;

export const dismissToast = (id: number): void => toastStore.set((all) => all.filter((t) => t.id !== id));

/** Toasts fade by themselves. Ones that need an answer pass `sticky`. */
export const toast = (text: string, tone: ToastTone = 'info', action?: Toast['action'], sticky = false): void => {
  const id = nextToast++;
  toastStore.set((all) => [...all.filter((t) => t.text !== text), { id, text, tone, ...(action ? { action } : {}) }].slice(-3));
  if (!sticky) window.setTimeout(() => dismissToast(id), action ? 10_000 : tone === 'bad' ? 6000 : 3600);
};

/* ---------- Part wizard hand-off. The bench can ask for a part and get it back. ---------- */

export interface WizardRequest {
  category: import('../engine/types').DeviceCategory;
  slot: import('../engine/types').SlotId;
  /** Fit the finished part to the open build and return there. */
  forBench: boolean;
}

export const partWizardStore = createStore<WizardRequest | null>(null);

export const openPartWizard = (request: WizardRequest): void => {
  partWizardStore.set(request);
  go('parts');
};
