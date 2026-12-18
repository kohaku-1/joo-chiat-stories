import { useEffect, useId, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal, flushSync } from 'react-dom';
import Icon from '../components/Icon';
import { navigate } from '../router';
import { t } from '../i18n';
import { STEPS } from './steps';
import { subscribe, getTour, startTour, goToStep, closeTour } from './store';
import './onboarding.css';

const PAD = 6; // spotlight around the target
const GAP = 16; // spotlight to card, room for the caret
const EDGE = 12; // card to screen edge
const MOVE_MS = 380;
const FADE_MS = 180;
const EASE = 'cubic-bezier(0.65, 0, 0.35, 1)';
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' ']);
const LAST = STEPS.length - 1;

const reduced = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
const frame = () => new Promise((r) => requestAnimationFrame(r));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const px = (v) => `${Math.round(v)}px`;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
const dot = (b) => ({ x: b.x + b.w / 2, y: b.y + b.h / 2, w: 0, h: 0, r: 0 });
const holeCss = (b) => ({ left: px(b.x), top: px(b.y), width: px(b.w), height: px(b.h), borderRadius: px(b.r) });

const next = () => {
  const { step } = getTour();
  if (step < LAST) goToStep(step + 1);
  else end('done');
};
const back = () => {
  const { step } = getTour();
  if (step > 0) goToStep(step - 1);
};
const skip = () => end('skipped');

// Fade the whole overlay away, then close.
async function end(result) {
  const root = document.querySelector('.tour');
  if (!root || root.dataset.closing) return;
  root.dataset.closing = 'true';
  if (!reduced()) await root.animate([{ opacity: 1 }, { opacity: 0 }], { duration: FADE_MS, fill: 'forwards' }).finished;
  closeTour(result);
}

const shifts = (a, el) => {
  const fx = a.effect;
  const pseudo = fx?.pseudoElement;
  return fx?.target?.contains?.(el) && fx.getComputedTiming().endTime !== Infinity && (!pseudo || pseudo.startsWith('::view-transition'));
};
function settle(el) {
  const moving = document
    .getAnimations()
    .filter((a) => shifts(a, el))
    .map((a) => a.finished.catch(() => {}));
  const loading = [...document.images]
    .filter((img) => !img.complete && img.loading !== 'lazy' && img.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING)
    .map(
      (img) =>
        new Promise((r) => {
          img.addEventListener('load', r, { once: true });
          img.addEventListener('error', r, { once: true });
        }),
    );
  return Promise.race([Promise.all([...moving, ...loading]), wait(900)]);
}

// The screen the card and spotlight can use.
function frameOf(root) {
  const vh = window.innerHeight;
  const safe = getComputedStyle(root);
  const head = document.querySelector('.topbar')?.getBoundingClientRect();
  const nav = document.querySelector('.bottom-nav')?.getBoundingClientRect();
  return {
    minTop: EDGE + parseFloat(safe.paddingTop),
    maxBottom: vh - EDGE - parseFloat(safe.paddingBottom),
    zoneTop: (head ? head.bottom : 0) + 8,
    zoneBottom: (nav ? nav.top : vh) - 8,
  };
}

// How far to scroll so the target clears the header and nav and the card fits beside it.
function scrollNeeded(el, ch, f) {
  const r = el.getBoundingClientRect();
  const fits = r.bottom + PAD + GAP + ch <= f.maxBottom || r.top - PAD - GAP - ch >= f.minTop;
  if (r.top - PAD >= f.zoneTop && r.bottom + PAD <= f.zoneBottom && fits) return 0;
  const h = r.height + 2 * PAD;
  const overBelow = f.zoneTop + h + GAP + ch - f.maxBottom;
  const overAbove = f.minTop + ch + GAP - (f.zoneBottom - h);
  const want = overBelow <= 0 || overBelow <= overAbove ? f.zoneTop : Math.max(f.zoneTop, f.zoneBottom - h);
  return r.top - PAD - want;
}

function fitCard(card) {
  const col = (document.querySelector('.app') || document.body).getBoundingClientRect();
  const left = Math.max(col.left, 0) + 16;
  const width = Math.min(col.right, window.innerWidth) - 16 - left;
  card.style.left = px(left);
  card.style.width = px(width);
  return { left, width, ch: card.offsetHeight };
}

function layout(el, card, root) {
  const f = frameOf(root);
  const { left, width, ch } = fitCard(card);
  const dy = scrollNeeded(el, ch, f);
  if (Math.abs(dy) > 0.5) window.scrollTo({ top: window.scrollY + dy, behavior: 'instant' });
  const r = el.getBoundingClientRect();
  const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
  const hole = { x: r.left - PAD, y: r.top - PAD, w: r.width + 2 * PAD, h: r.height + 2 * PAD };
  hole.r = Math.min(radius + PAD, hole.h / 2);
  const roomBelow = f.maxBottom - (hole.y + hole.h + GAP);
  const roomAbove = hole.y - GAP - f.minTop;
  const below = roomBelow >= ch || (roomAbove < ch && roomBelow > roomAbove);
  const top = clamp(below ? hole.y + hole.h + GAP : hole.y - GAP - ch, f.minTop, f.maxBottom - ch);
  return { hole, top, place: below ? 'below' : 'above', caret: clamp(r.left + r.width / 2 - left, 24, width - 24) };
}

function placeCard(card, { top, place, caret }) {
  card.style.top = px(top);
  card.style.setProperty('--caret', px(caret));
  card.dataset.place = place;
}

export default function Tutorial({ route }) {
  const { phase, step } = useSyncExternalStore(subscribe, getTour, getTour);
  const [view, setView] = useState({ step: null, shown: false });
  const id = useId();
  const rootRef = useRef(null);
  const spotRef = useRef(null);
  const sheetRef = useRef(null);
  const cardRef = useRef(null);
  const primaryRef = useRef(null);
  const routeRef = useRef(route);
  const holeRef = useRef(null);
  const idleRef = useRef(false);
  const lockY = useRef(null);

  useEffect(() => {
    routeRef.current = route;
  }, [route]);

  const setHole = (b) => {
    holeRef.current = b;
    Object.assign(spotRef.current.style, holeCss(b));
  };
  const moveHole = (to) => {
    const spot = spotRef.current;
    const now = spot.getBoundingClientRect();
    const from = { x: now.left, y: now.top, w: now.width, h: now.height, r: parseFloat(getComputedStyle(spot).borderTopLeftRadius) || 0 };
    spot.getAnimations().forEach((a) => a instanceof CSSAnimation || a.cancel());
    setHole(to);
    if (reduced()) return Promise.resolve();
    return spot.animate([holeCss(from), holeCss(to)], { duration: MOVE_MS, easing: EASE }).finished.catch(() => {});
  };

  useEffect(() => {
    setHole({ x: window.innerWidth / 2, y: window.innerHeight / 2, w: 0, h: 0, r: 0 });
  }, []);

  // Each step: fade the card out, close the spotlight if the page has to change or scroll, move
  // there under the dim, then open the spotlight on the target and fade the card back in.
  useEffect(() => {
    if (phase !== 'tour') return undefined;
    let cancelled = false;
    const alive = () => !cancelled;
    const s = STEPS[step];
    idleRef.current = false;
    lockY.current = null;

    (async () => {
      const spot = spotRef.current;
      const wasShown = Boolean(cardRef.current?.classList.contains('is-shown'));
      spot.classList.remove('is-on');
      setView((v) => (v.shown ? { ...v, shown: false } : v));
      if (wasShown) await wait(FADE_MS);
      const open = () => holeRef.current.w > 0;

      if (routeRef.current !== s.route) {
        if (open()) await moveHole(dot(holeRef.current));
        if (!alive()) return;
        navigate(s.route);
      }
      let el = null;
      for (let i = 0; i < 150 && alive() && !el; i++) {
        el = routeRef.current === s.route && document.querySelector(s.target);
        if (!el) await frame();
      }
      if (!el || !alive()) return;
      await settle(el);
      if (!alive()) return;

      flushSync(() => setView({ step, shown: false }));
      const card = cardRef.current;
      const f = frameOf(rootRef.current);
      if (open() && Math.abs(scrollNeeded(el, fitCard(card).ch, f)) > 0.5) {
        await moveHole(dot(holeRef.current));
        if (!alive()) return;
      }
      const fit = layout(el, card, rootRef.current);
      lockY.current = window.scrollY;
      if (!open()) setHole(dot(fit.hole));
      await moveHole(fit.hole);
      if (!alive()) return;

      placeCard(card, fit);
      setView({ step, shown: true });
      spot.classList.add('is-on');
      idleRef.current = true;
    })();

    return () => {
      cancelled = true;
    };
  }, [phase, step]);

  // Keep the spotlight on its target through resizes and late layout shifts, once settled.
  useEffect(() => {
    let raf = 0;
    const again = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = idleRef.current && document.querySelector(STEPS[getTour().step].target);
        if (!el || !cardRef.current) return;
        const fit = layout(el, cardRef.current, rootRef.current);
        lockY.current = window.scrollY;
        setHole(fit.hole);
        placeCard(cardRef.current, fit);
      });
    };
    const ro = new ResizeObserver(again);
    ro.observe(document.body);
    window.addEventListener('resize', again);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', again);
    };
  }, []);

  useEffect(() => {
    if (phase === 'welcome' || view.shown) primaryRef.current?.focus({ preventScroll: true });
  }, [phase, view.shown]);

  // Lock the page while the tour is open: no scrolling, and keyboard focus stays in the card.
  useEffect(() => {
    const root = rootRef.current;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        skip();
      } else if (e.key === 'Tab') {
        const items = [...root.querySelectorAll('button')].filter((b) => b.checkVisibility?.({ visibilityProperty: true }) ?? true);
        const i = items.indexOf(document.activeElement);
        if (i < 0 || (e.shiftKey ? i === 0 : i === items.length - 1)) {
          e.preventDefault();
          items[e.shiftKey ? items.length - 1 : 0]?.focus();
        }
      } else if (getTour().phase === 'tour' && (e.key === 'ArrowRight' || e.key === 'ArrowLeft') && !e.altKey && !e.metaKey && !e.ctrlKey) {
        e.preventDefault();
        if (e.key === 'ArrowRight') next();
        else back();
      } else if (SCROLL_KEYS.has(e.key) && !(e.key === ' ' && e.target.closest?.('button'))) {
        e.preventDefault();
      }
    };
    const onScroll = () => {
      if (lockY.current !== null && Math.abs(window.scrollY - lockY.current) > 1) window.scrollTo(0, lockY.current);
    };
    const stop = (e) => e.preventDefault();
    document.addEventListener('keydown', onKey, true);
    window.addEventListener('scroll', onScroll, { passive: true });
    root.addEventListener('wheel', stop, { passive: false });
    root.addEventListener('touchmove', stop, { passive: false });
    return () => {
      document.removeEventListener('keydown', onKey, true);
      window.removeEventListener('scroll', onScroll);
      root.removeEventListener('wheel', stop);
      root.removeEventListener('touchmove', stop);
    };
  }, []);

  const start = async () => {
    const sheet = sheetRef.current;
    if (sheet && !reduced()) {
      await sheet.animate([{ transform: 'none' }, { transform: 'translateY(100%)' }], { duration: 260, easing: EASE, fill: 'forwards' }).finished;
    }
    startTour();
  };

  const s = view.step === null ? null : STEPS[view.step];
  const nextStep = STEPS[view.step + 1];
  const nextLabel = !s
    ? ''
    : view.step === LAST
      ? t('tour.done')
      : nextStep.route !== s.route ? t('tour.nextTo', { page: t(nextStep.label) }) : t('tour.next');

  return createPortal(
    <div ref={rootRef} className="tour">
      <div ref={spotRef} className="tour-spot" aria-hidden="true" />

      {phase === 'welcome' && (
        <div ref={sheetRef} className="tour-sheet" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`}>
          <span className="chip chip-gold">{t('tour.welcome.chip')}</span>
          <h2 id={`${id}-t`}>{t('tour.welcome.title')}</h2>
          <p id={`${id}-d`}>{t('tour.welcome.text', { count: STEPS.length })}</p>
          <ol className="tour-stops">
            {STEPS.map((x) => (
              <li key={x.id} className={x.soon ? 'is-soon' : ''}>
                <span className="tour-stop-icon"><Icon name={x.icon} /></span>
                <span>
                  {t(x.label)}
                  {x.soon && <small>{t('tour.soon')}</small>}
                </span>
              </li>
            ))}
          </ol>
          <button ref={primaryRef} type="button" className="btn btn-primary btn-block btn-lg" onClick={start}>
            {t('tour.welcome.start')}
          </button>
          <button type="button" className="btn btn-block tour-later" onClick={skip}>
            {t('tour.welcome.later')}
          </button>
        </div>
      )}

      {phase === 'tour' && s && (
        <div
          ref={cardRef}
          className={`tour-card ${view.shown ? 'is-shown' : ''}`}
          role="dialog"
          aria-modal="true"
          aria-labelledby={`${id}-t`}
          aria-describedby={`${id}-d`}
        >
          <div className="tour-top">
            <span className="tour-bar" aria-hidden="true">
              {STEPS.map((x, i) => <span key={x.id} className={i <= view.step ? 'is-done' : ''} />)}
            </span>
            <span className="tour-count">{t('tour.count', { step: view.step + 1, total: STEPS.length })}</span>
            <button type="button" className="tour-skip" onClick={skip}>{t('tour.skip')}</button>
          </div>
          {s.soon && <span className="chip chip-gold">{t('tour.soon')}</span>}
          <h2 id={`${id}-t`}>{t(`tour.${s.id}.title`)}</h2>
          <p id={`${id}-d`}>{t(`tour.${s.id}.text`)}</p>
          <div className="tour-nav">
            {view.step > 0 && (
              <button type="button" className="btn btn-ghost tour-back" onClick={back} aria-label={t('tour.back')}>
                <Icon name="left" />
              </button>
            )}
            <button ref={primaryRef} type="button" className="btn btn-primary tour-next" onClick={next}>
              {nextLabel} <Icon name={view.step === LAST ? 'check' : 'right'} size={18} />
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
