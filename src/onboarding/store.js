// Tutorial state, as plain JS (no React). It lives outside React on purpose: a language
// switch remounts the whole app (see src/i18n), and the tour must carry on where it was.
//
// phase: null (closed) | 'prompt' | 'welcome' | 'tour' | 'finish'
// step:  index into STEPS while phase === 'tour'
//
// localStorage `jcs-tour` = 'done' | 'skipped' once the visitor has answered, so the
// tutorial never opens by itself again. "Take the tour again" on Home replays it.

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
    /* private mode: the tour may show again next visit, which is fine */
  }
}

let state = { phase: null, step: 0, from: null };
let autoShown = false; // at most one automatic prompt per page load
let returnFocus = null; // element to refocus when the tour closes (the replay link)

const listeners = new Set();
export function subscribe(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
export const getTour = () => state;
function set(patch) {
  // `from` remembers the previous phase so the next one can join it without a flash.
  state = { ...state, from: state.phase, ...patch };
  listeners.forEach((fn) => fn());
}

/** True when the prompt should open by itself on Home. */
export const shouldAutoShow = () => !autoShown && !state.phase && !getSaved();

/** Opens the prompt once per page load for a first-time visitor (called from Home only). */
export function autoShow() {
  if (!shouldAutoShow()) return false;
  autoShown = true;
  set({ phase: 'prompt', step: 0 });
  return true;
}

/** "Take the tour again": the full flow, from the prompt. */
export function replayTour() {
  autoShown = true;
  returnFocus = typeof document !== 'undefined' ? document.activeElement : null;
  set({ phase: 'prompt', step: 0 });
}

export const acceptTour = () => set({ phase: 'welcome' });
export const startSteps = () => set({ phase: 'tour', step: 0 });
export const goToStep = (step) => set({ step });
export const showFinish = () => set({ phase: 'finish' });

// After the automatic prompt there is no element to go back to, so focus goes to the Lens
// button (the first thing the tour points at) instead of dropping to the top of the page.
const FALLBACK_FOCUS = '[data-tour="lens"]';

/** Closes the tutorial and remembers the answer ('done' or 'skipped'). */
export function closeTour(result) {
  if (result) save(result);
  set({ phase: null, step: 0 });
  const saved = returnFocus;
  returnFocus = null;
  if (typeof document === 'undefined') return;
  // The overlay is still mounted here (React re-renders after this); Tutorial stops its focus
  // trap while closing, so this focus holds when the overlay goes.
  const el = saved?.isConnected && saved !== document.body ? saved : document.querySelector(FALLBACK_FOCUS);
  if (typeof el?.focus === 'function') el.focus({ preventScroll: true });
}

/** Closes without saving (the visitor left Home by other means, e.g. the back button). */
export function dismissTour() {
  returnFocus = null;
  set({ phase: null, step: 0 });
}

// Reduced motion: one switch for the JS (confetti, spotlight glide) and the CSS
// (.ob-reduced swaps the loop for a still frame). The CSS keys off the class only, so
// forcing this flag is enough to test the reduced version.
export const prefersReducedMotion = () =>
  typeof window !== 'undefined' && !!window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
