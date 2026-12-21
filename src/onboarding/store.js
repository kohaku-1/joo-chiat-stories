// Tour state sits outside React so a language switch, which remounts the app, keeps the step.
// phase: null (closed) | 'welcome' | 'tour'. Once answered, localStorage keeps 'done' or
// 'skipped' and the tour stops opening by itself; "Take the tour again" on Home replays it.

export const TOUR_KEY = 'jcs-tour';

const storage = () => (typeof window !== 'undefined' && window.localStorage) || null;
export function getSaved() {
  try {
    const v = storage()?.getItem(TOUR_KEY);
    return v === 'done' || v === 'skipped' ? v : null;
  } catch {
    return null;
  }
}
function save(value) {
  try {
    storage()?.setItem(TOUR_KEY, value);
  } catch {
    // Private mode: the tour may show again next visit, which is fine.
  }
}

let state = { phase: null, step: 0 };
let autoShown = false;
let returnFocus = null;

const listeners = new Set();
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export const getTour = () => state;
function set(patch) {
  state = { ...state, ...patch };
  listeners.forEach((fn) => fn());
}

export const shouldAutoShow = () => !autoShown && !state.phase && !getSaved();

export function autoShow() {
  if (!shouldAutoShow()) return false;
  autoShown = true;
  set({ phase: 'welcome', step: 0 });
  return true;
}

export function replayTour() {
  autoShown = true;
  returnFocus = typeof document !== 'undefined' ? document.activeElement : null;
  set({ phase: 'welcome', step: 0 });
}

export const startTour = () => set({ phase: 'tour', step: 0 });
export const goToStep = (step) => set({ step });

export function closeTour(result) {
  if (result) save(result);
  set({ phase: null, step: 0 });
  const saved = returnFocus;
  returnFocus = null;
  if (typeof document === 'undefined') return;
  const el = saved?.isConnected && saved !== document.body ? saved : document.querySelector('[data-tour="lens"]');
  el?.focus?.({ preventScroll: true });
}

// Closes without saving an answer, e.g. when the visitor leaves with the back button.
export function dismissTour() {
  returnFocus = null;
  set({ phase: null, step: 0 });
}
