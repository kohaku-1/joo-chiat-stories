import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../components/Icon';
import { LOGO_URL, STAMP_PERANAKAN_URL } from '../art/art';
import { navigate } from '../router';
import { t } from '../i18n';
import LoopAnimation from './LoopAnimation';
import { STEPS } from './steps';
import { playChime } from './chime';
import { burstConfetti } from './confetti';
import {
  subscribe,
  getTour,
  acceptTour,
  startSteps,
  goToStep,
  showFinish,
  closeTour,
  prefersReducedMotion,
} from './store';
import './onboarding.css';

// The first-visit tutorial, over the real Home screen:
//   prompt (looping film)  ->  welcome (confetti + chime)  ->  coach marks  ->  finish.
// Loaded on demand by TutorialHost. State lives in ./store (outside React), so a language
// switch, which remounts the app, does not lose the step.
//
// Coach marks: a dim with a spotlight cut-out around the target, a numbered badge, an arrow
// drawn from the card, and the card itself, placed on whichever side of the target has room.
// The card never covers its target: if neither side fits, the page scrolls to make room and,
// as a last resort, the card's text scrolls inside it.

const GAP = 56; // card to spotlight, room for the arrow
const SHORT_GAP = 36; // the same for a compact card: a shorter arrow, more room for the words
const SHORT_SCREEN = 540; // at this height or less (a phone on its side) the coach card is always compact
const GLIDE_MS = 480; // spotlight move between steps (travel curve)
const MARGIN = 12; // from the screen (and the app column) edges
const CLOSE_MS = 220;
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' ']);
// Word joiner: keeps a button's icon on the same line as the word next to it (.ob-btn-in).
const NO_BREAK = '\u2060';
const FOCUSABLE = 'button:not([disabled]), [href], input, select, textarea, [tabindex]:not([tabindex="-1"])';

// Static confetti for reduced motion (x, y, rotation, colour, round?) on a 280 x 150 box.
const SPRINKLE = [
  [22, 40, 20, '#D1427F'], [48, 104, -30, '#0F5E57', 1], [62, 18, 60, '#E1B24C'], [30, 128, 10, '#1F4E8C'],
  [218, 30, -20, '#1F4E8C', 1], [252, 70, 40, '#D1427F'], [236, 118, -50, '#E1B24C'], [200, 8, 15, '#0F5E57'],
  [12, 86, -60, '#E1B24C', 1], [266, 22, 70, '#2E8C7E'], [84, 136, 35, '#E9579B', 1], [194, 136, -15, '#3B6FB6'],
];

// cubic-bezier() as a function of time, for the spotlight glide (house token: travel).
function bezier(x1, y1, x2, y2) {
  const cx = 3 * x1;
  const bx = 3 * (x2 - x1) - cx;
  const ax = 1 - cx - bx;
  const cy = 3 * y1;
  const by = 3 * (y2 - y1) - cy;
  const ay = 1 - cy - by;
  const at = (a, b, c, t) => ((a * t + b) * t + c) * t;
  return (x) => {
    let t = x;
    for (let i = 0; i < 8; i++) {
      const slope = (3 * ax * t + 2 * bx) * t + cx;
      if (Math.abs(slope) < 1e-6) break;
      t -= (at(ax, bx, cx, t) - x) / slope;
    }
    return at(ay, by, cy, Math.min(1, Math.max(0, t)));
  };
}
const easeTravel = bezier(0.65, 0, 0.35, 1);
const mix = (a, b, k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, w: a.w + (b.w - a.w) * k, h: a.h + (b.h - a.h) * k, r: a.r + (b.r - a.r) * k });
const f1 = (n) => Math.round(n * 10) / 10;
function roundedRect({ x, y, w, h, r: radius }) {
  if (w < 0.5 || h < 0.5) return '';
  const r = Math.max(0, Math.min(radius, w / 2, h / 2));
  const [X, Y, W, H, R] = [x, y, w, h, r].map(f1);
  return `M${f1(X + R)} ${Y}H${f1(X + W - R)}A${R} ${R} 0 0 1 ${f1(X + W)} ${f1(Y + R)}V${f1(Y + H - R)}A${R} ${R} 0 0 1 ${f1(X + W - R)} ${f1(Y + H)}H${f1(X + R)}A${R} ${R} 0 0 1 ${X} ${f1(Y + H - R)}V${f1(Y + R)}A${R} ${R} 0 0 1 ${f1(X + R)} ${Y}Z`;
}

// Centred dialogs keep their buttons in view; a hairline shows when the words scroll.
// Checked again when entrance animations end (their transforms count as overflow meanwhile).
function markOverflow(root) {
  const scroller = root?.querySelector('.ob-dialog > .ob-scroll');
  scroller?.parentElement.classList.toggle('is-overflowing', scroller.scrollHeight > scroller.clientHeight + 1);
}

// The app name in the welcome title stays on one line ("Welcome to / Joo Chiat Stories!",
// never "Welcome to Joo / Chiat Stories!"). When it is wider than the card (big text sizes),
// the title shrinks until it fits, down to BRAND_MIN rem (still well above body text); only
// below that may the name wrap, at that smaller size so the title stays short.
// Widths come from layout (offsetWidth), so the entrance animation's scale does not skew them.
const BRAND = /(Joo Chiat Stories\S*)/; // the name plus what is attached to it: "!", "！", "-க்கு"
const BRAND_MIN = 1.15;
function BrandTitle({ text }) {
  return text.split(BRAND).map((part, i) => (i % 2 ? <span key={i} className="ob-brand">{part}</span> : part));
}
function fitBrand(root) {
  const title = root?.querySelector('.ob-big');
  const brand = title?.querySelector('.ob-brand');
  if (!brand) return;
  title.style.fontSize = '';
  brand.classList.remove('is-wrapping');
  const room = title.clientWidth;
  const need = brand.offsetWidth;
  if (!room || need <= room) return;
  const size = num(getComputedStyle(title).fontSize);
  const min = BRAND_MIN * num(getComputedStyle(document.documentElement).fontSize);
  const fit = Math.floor(((size * room) / need) * 2) / 2; // to the half pixel, rounding down
  if (fit >= min) title.style.fontSize = `${fit}px`;
  else {
    title.style.fontSize = `${min}px`;
    brand.classList.add('is-wrapping');
  }
}

const num = (v) => parseFloat(v) || 0;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));
const closestToZero = (lo, hi) => (lo > hi ? null : lo > 0 ? lo : hi < 0 ? hi : 0);

function useReducedMotion() {
  const [reduced, setReduced] = useState(prefersReducedMotion);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)');
    if (!mq?.addEventListener) return undefined;
    const onChange = () => setReduced(prefersReducedMotion());
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);
  return reduced;
}

// Screen size, safe-area insets (the .ob padding carries env()) and the app column.
function measureFrame(root) {
  const vw = root.clientWidth;
  const vh = root.clientHeight;
  const cs = getComputedStyle(root);
  const app = document.querySelector('.app')?.getBoundingClientRect();
  const left = Math.max(app ? app.left : 0, num(cs.paddingLeft)) + MARGIN;
  const right = Math.min(app ? app.right : vw, vw - num(cs.paddingRight)) - MARGIN;
  return { vw, vh, top: num(cs.paddingTop) + MARGIN, bottom: vh - num(cs.paddingBottom) - MARGIN, left, right, gap: GAP };
}

// Where a page target can sit without hiding under the sticky header or the bottom nav.
function visibleZone(f) {
  const head = document.querySelector('.topbar')?.getBoundingClientRect();
  const nav = document.querySelector('.bottom-nav')?.getBoundingClientRect();
  return {
    top: Math.max(f.top, head ? head.bottom + 8 : 0),
    bottom: Math.min(f.bottom, nav && nav.height ? nav.top - 8 : f.bottom),
  };
}

// The hole stays EDGE px inside the screen so the ring drawn 4px around it (plus its stroke)
// is never cut off, e.g. on the Passport tab at the far right of the bottom nav.
const EDGE = 6;

function spotFor(el, step, f) {
  const r = el.getBoundingClientRect();
  const pad = step.pad ?? 6;
  const x1 = Math.max(EDGE, r.left - pad);
  const y1 = Math.max(EDGE, r.top - pad);
  const x2 = Math.min(f.vw - EDGE, r.right + pad);
  const y2 = Math.min(f.vh - EDGE, r.bottom + pad);
  return { x: x1, y: y1, w: Math.max(2, x2 - x1), h: Math.max(2, y2 - y1), r: step.radius ?? 16 };
}

// How far the target should move on screen (positive = down) so it is clear of the header
// and nav with room for the card on one side; the least scrolling that works wins.
function planScroll(s, cardH, f, zone, prefer) {
  const se = document.scrollingElement || document.documentElement;
  const y = window.scrollY;
  const maxScroll = Math.max(0, se.scrollHeight - se.clientHeight);
  const fit = (d) => clamp(d, y - maxScroll, y); // the new scroll position stays on the page
  const option = (place, lo, hi, fallback) => {
    const want = closestToZero(lo, hi);
    const d = fit(want ?? fallback);
    const top = s.y + d;
    const bottom = s.y + s.h + d;
    const room = place === 'below' ? f.bottom - bottom - f.gap : top - f.gap - f.top;
    const clear = top >= zone.top - 1 && bottom <= zone.bottom + 1;
    return { place, d, room, clear };
  };
  const clearLo = zone.top - s.y;
  const clearHi = zone.bottom - (s.y + s.h);
  const below = option('below', clearLo, Math.min(clearHi, f.bottom - f.gap - cardH - (s.y + s.h)), clearLo);
  const above = option('above', Math.max(clearLo, f.top + f.gap + cardH - s.y), clearHi, clearHi);
  if (prefer === 'above') return above;
  const fits = [below, above].filter((o) => o.clear && o.room >= cardH);
  if (fits.length) return fits.reduce((a, b) => (Math.abs(b.d) < Math.abs(a.d) ? b : a));
  const clear = [below, above].filter((o) => o.clear);
  return (clear.length ? clear : [below, above]).reduce((a, b) => (b.room > a.room ? b : a));
}

export default function Tutorial() {
  const tour = useSyncExternalStore(subscribe, getTour, getTour);
  const { phase, step } = tour;
  const reduced = useReducedMotion();
  const uid = useId();
  const rootRef = useRef(null);
  const cardRef = useRef(null);
  const primaryRef = useRef(null);
  const closingRef = useRef(false);
  const [closing, setClosing] = useState(false);
  const placeRef = useRef({ step: -1, place: null });
  const shadeRef = useRef(null);
  const shownRef = useRef(null); // the hole as last drawn
  // Start as a point in the middle, so the first layout does not glide in from a corner.
  const [geo, setGeo] = useState(() => ({
    spot: { x: window.innerWidth / 2, y: window.innerHeight / 2, w: 0, h: 0, r: 0 },
    target: false,
    animate: false,
  }));

  const total = STEPS.length;
  const current = phase === 'tour' ? STEPS[step] : null;

  // Fade out, then close and remember the answer.
  const finish = useCallback(
    (result, after) => {
      if (closingRef.current) return;
      closingRef.current = true;
      setClosing(true);
      const done = () => {
        closeTour(result);
        after?.();
      };
      if (reduced) done();
      else window.setTimeout(done, CLOSE_MS);
    },
    [reduced],
  );
  const skip = useCallback(() => finish(getTour().phase === 'finish' ? 'done' : 'skipped'), [finish]);
  const next = useCallback(() => {
    const s = getTour().step;
    if (s < STEPS.length - 1) goToStep(s + 1);
    else showFinish();
  }, []);
  const back = useCallback(() => {
    const s = getTour().step;
    if (s > 0) goToStep(s - 1);
  }, []);

  // Place the spotlight, card, arrow and badge. mode: 'step' (glide, may scroll the page),
  // 'resize' (jump, may scroll), 'scroll' (jump, never scrolls).
  const relayout = useCallback((mode) => {
    const root = rootRef.current;
    if (!root) return;
    const f = measureFrame(root);
    const { phase: ph, step: i } = getTour();
    fitBrand(root);
    markOverflow(root);
    const s = ph === 'tour' ? STEPS[i] : null;
    const card = cardRef.current;
    const el = s && document.querySelector(s.target);
    const animate = mode === 'step';

    if (!s || !card || !el) {
      // No target: the spotlight closes to nothing in the middle (the whole screen is dim).
      if (card) {
        card.style.setProperty('--ob-cw', `${f.right - f.left}px`);
        card.style.maxHeight = `${f.bottom - f.top}px`;
        card.style.left = `${Math.max(f.left, (f.vw - card.offsetWidth) / 2)}px`;
        card.style.top = `${Math.max(f.top, (f.vh - card.offsetHeight) / 2)}px`;
      }
      const spot = { x: f.vw / 2, y: f.vh / 2, w: 0, h: 0, r: 0 };
      setGeo((g) => (g && !g.target && g.spot.x === spot.x && g.spot.y === spot.y ? g : { spot, target: false, animate }));
      return;
    }

    // Measure the card at its natural height for this width. If its words would have to scroll
    // inside it (Tamil at the largest size), it turns compact: no progress bar or "Main feature"
    // chip, tighter spacing and a shorter arrow, then it is placed again. A short screen (a phone
    // on its side) always gets the compact card.
    card.style.setProperty('--ob-cw', `${f.right - f.left}px`);
    card.style.maxHeight = 'none';
    const cardW = card.offsetWidth;
    const zone = visibleZone(f);
    const spot0 = spotFor(el, s, f);
    const plan = (compact) => {
      card.classList.toggle('is-compact', compact);
      const fc = { ...f, gap: compact ? SHORT_GAP : GAP };
      const cardH = card.offsetHeight;
      let place = s.place === 'above' ? 'above' : null;
      let d = 0;
      if (!s.fixed && mode !== 'scroll') {
        ({ place, d } = planScroll(spot0, cardH, fc, zone, s.place));
      } else if (mode === 'scroll' && placeRef.current.step === i) {
        place = placeRef.current.place; // keep the side while the page moves
      }
      const below = fc.bottom - (spot0.y + d + spot0.h) - fc.gap;
      const above = spot0.y + d - fc.gap - fc.top;
      if (!place) place = cardH <= below ? 'below' : cardH <= above || above > below ? 'above' : 'below';
      return { fc, cardH, place, d, fits: cardH <= (place === 'below' ? below : above) };
    };
    let p = plan(f.vh <= SHORT_SCREEN);
    if (!p.fits && !card.classList.contains('is-compact')) p = plan(true);
    const { fc, cardH, place } = p;

    let spot = spot0;
    if (Math.abs(p.d) > 0.5) {
      window.scrollTo({ top: window.scrollY - p.d, behavior: 'instant' });
      spot = spotFor(el, s, f);
    }
    const roomBelow = fc.bottom - (spot.y + spot.h) - fc.gap;
    const roomAbove = spot.y - fc.gap - fc.top;
    const room = place === 'below' ? roomBelow : roomAbove;
    const h = Math.max(0, Math.min(cardH, room, f.bottom - f.top));
    const cx = spot.x + spot.w / 2;
    const left = clamp(cx - cardW / 2, f.left, f.right - cardW);
    const top = clamp(place === 'below' ? spot.y + spot.h + fc.gap : spot.y - fc.gap - h, f.top, f.bottom - h);

    card.style.left = `${left}px`;
    card.style.top = `${top}px`;
    card.style.maxHeight = h < cardH ? `${h}px` : '';
    card.dataset.place = place;
    placeRef.current = { step: i, place };

    // Arrow: from the card edge to the spotlight edge, a soft S-curve ending straight on.
    const dir = place === 'below' ? -1 : 1; // the arrow points up (-1) or down (+1)
    const ex = clamp(cx, spot.x + 14, spot.x + spot.w - 14);
    const ey = place === 'below' ? spot.y + spot.h + 9 : spot.y - 9;
    const sx = clamp(ex + (ex > left + cardW / 2 ? -26 : 26), left + 30, left + cardW - 30);
    const sy = place === 'below' ? top - 6 : top + h + 6;
    const my = (sy + ey) / 2;
    const longEnough = (ey - sy) * dir > 18;
    const arrow = longEnough
      ? {
          line: `M${sx.toFixed(1)} ${sy.toFixed(1)} C${sx.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${my.toFixed(1)} ${ex.toFixed(1)} ${ey.toFixed(1)}`,
          head: `M${(ex - 6).toFixed(1)} ${(ey - 7 * dir).toFixed(1)} L${ex.toFixed(1)} ${ey.toFixed(1)} L${(ex + 6).toFixed(1)} ${(ey - 7 * dir).toFixed(1)}`,
          ny: 3 * dir,
        }
      : null;
    const badge = { x: clamp(spot.x - 13, 4, f.vw - 34), y: clamp(spot.y - 13, 4, f.vh - 34) };
    const name = el.getAttribute('aria-label') || el.textContent.replace(/\s+/g, ' ').trim();

    setGeo((g) => {
      const same =
        g?.target &&
        g.step === i &&
        ['x', 'y', 'w', 'h'].every((k) => Math.abs(g.spot[k] - spot[k]) < 0.5) &&
        g.arrow?.line === arrow?.line;
      return same ? g : { spot, arrow, badge, name, place, step: i, target: true, animate: animate || (g?.animate && g.step === i && mode !== 'scroll' && mode !== 'resize') };
    });
  }, []);

  // The dim is one SVG path (screen minus a rounded hole), so it renders the same in every
  // browser; the hole glides between targets on the travel curve.
  const drawShade = useCallback((s) => {
    const svg = shadeRef.current;
    if (!svg) return;
    shownRef.current = s;
    // The outer square is far bigger than any screen, so resizes never leave an undimmed strip.
    svg.firstChild.setAttribute('d', `M-9999 -9999H19999V19999H-9999Z${roundedRect(s)}`);
    const ring = { x: s.x - 4, y: s.y - 4, w: s.w + 8, h: s.h + 8 };
    const rx = Math.max(0, Math.min(s.r + 4, ring.w / 2, ring.h / 2));
    for (const el of svg.lastChild.children) {
      el.setAttribute('x', f1(ring.x));
      el.setAttribute('y', f1(ring.y));
      el.setAttribute('width', f1(Math.max(0, ring.w)));
      el.setAttribute('height', f1(Math.max(0, ring.h)));
      el.setAttribute('rx', f1(rx));
    }
  }, []);

  useLayoutEffect(() => {
    const to = geo.spot;
    const from = shownRef.current;
    if (!from || !geo.animate || reduced) {
      drawShade(to);
      return undefined;
    }
    let raf = 0;
    const t0 = performance.now();
    const tick = (now) => {
      const k = Math.min(1, (now - t0) / GLIDE_MS);
      drawShade(mix(from, to, easeTravel(k)));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    drawShade(from);
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [geo, reduced, drawShade]);

  // Before paint on every phase or step change, so nothing flashes in the wrong place.
  useLayoutEffect(() => {
    relayout('step');
  }, [phase, step, relayout]);

  // Keep everything on its target through resizes, rotation, scrolling and late layout shifts.
  useEffect(() => {
    let raf = 0;
    const later = (mode) => () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => relayout(mode));
    };
    const onResize = later('resize');
    const onScroll = later('scroll');
    window.addEventListener('resize', onResize);
    window.addEventListener('orientationchange', onResize);
    window.visualViewport?.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, { passive: true });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(onScroll) : null;
    ro?.observe(document.body);
    const el = current && document.querySelector(current.target);
    if (el) ro?.observe(el);
    document.fonts?.ready.then(onResize).catch(() => {});
    return () => {
      cancelAnimationFrame(raf);
      window.removeEventListener('resize', onResize);
      window.removeEventListener('orientationchange', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      ro?.disconnect();
    };
  }, [relayout, current]);

  // Focus the main button of each card (the live region below announces coach-mark steps).
  useEffect(() => {
    primaryRef.current?.focus({ preventScroll: true });
  }, [phase, step]);
  const announce = current ? t('tour.announce', { step: step + 1, total, title: t(current.title) }) : '';

  // Keyboard: Escape skips, Tab stays inside the card, arrows step through the tour, and the
  // page underneath does not scroll.
  useEffect(() => {
    const dialog = () => rootRef.current?.querySelector('[role="dialog"]');
    const scrollsInside = (node) => {
      for (let el = node; el && el !== rootRef.current; el = el.parentElement) {
        if (el.scrollHeight > el.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(el).overflowY)) return true;
      }
      return false;
    };
    const onKey = (e) => {
      const ph = getTour().phase;
      if (!ph) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        skip();
        return;
      }
      if (e.key === 'Tab') {
        const box = dialog();
        const items = box ? [...box.querySelectorAll(FOCUSABLE)].filter((n) => n.getClientRects().length) : [];
        if (!items.length) return;
        const first = items[0];
        const last = items[items.length - 1];
        const inside = box.contains(document.activeElement);
        if (e.shiftKey && (!inside || document.activeElement === first)) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && (!inside || document.activeElement === last)) {
          e.preventDefault();
          first.focus();
        }
        return;
      }
      if (ph === 'tour' && !e.altKey && !e.ctrlKey && !e.metaKey && !e.shiftKey) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          next();
          return;
        }
        if (e.key === 'ArrowLeft') {
          e.preventDefault();
          back();
          return;
        }
      }
      const onButton = e.target instanceof Element && e.target.closest('button');
      if (!SCROLL_KEYS.has(e.key) || (e.key === ' ' && onButton) || scrollsInside(e.target)) return;
      e.preventDefault();
      // The card's words scroll inside it when space is short. Focus sits on a card button,
      // outside that scroller, and Safari does not make scrollers focusable, so the reading
      // keys scroll the words here (and never the page underneath).
      const scroller = dialog()?.querySelector('.ob-coach-main, .ob-scroll');
      if (!scroller || scroller.scrollHeight <= scroller.clientHeight + 1 || e.key === ' ') return;
      const page = Math.max(40, scroller.clientHeight - 24);
      const top = { ArrowDown: 40, ArrowUp: -40, PageDown: page, PageUp: -page, Home: -scroller.scrollHeight, End: scroller.scrollHeight }[e.key];
      scroller.scrollBy({ top, behavior: prefersReducedMotion() ? 'instant' : 'smooth' });
    };
    // Anything that gets focus outside the overlay is sent back to the card, except while the
    // tutorial closes: then closeTour() hands focus back to the page (the replay link).
    const onFocusIn = (e) => {
      if (closingRef.current) return;
      if (rootRef.current && !rootRef.current.contains(e.target)) (primaryRef.current || dialog())?.focus({ preventScroll: true });
    };
    const root = rootRef.current;
    const onWheel = (e) => {
      if (!scrollsInside(e.target)) e.preventDefault();
    };
    document.addEventListener('keydown', onKey, true);
    document.addEventListener('focusin', onFocusIn);
    root?.addEventListener('wheel', onWheel, { passive: false });
    root?.addEventListener('touchmove', onWheel, { passive: false });
    return () => {
      document.removeEventListener('keydown', onKey, true);
      document.removeEventListener('focusin', onFocusIn);
      root?.removeEventListener('wheel', onWheel);
      root?.removeEventListener('touchmove', onWheel);
    };
  }, [skip, next, back]);

  // "Yes, show me": the chime and confetti start inside the tap, so audio is allowed to play.
  const onYes = (e) => {
    playChime();
    if (!reduced) {
      const r = e.currentTarget.getBoundingClientRect();
      burstConfetti({ x: r.left + r.width / 2, y: r.top + r.height / 2 });
    }
    acceptTour();
  };

  const ids = { title: `${uid}-title`, text: `${uid}-text` };
  const instant = geo.animate ? '' : 'ob-instant';

  let card = null;
  if (phase === 'prompt') {
    card = (
      <div className="ob-dialog ob-prompt" role="dialog" aria-modal="true" aria-labelledby={ids.title} aria-describedby={ids.text}>
        <button type="button" className="ob-round ob-x" onClick={skip} aria-label={t('tour.prompt.close')}>
          <Icon name="close" size={20} />
        </button>
        <div className="ob-scroll">
          <LoopAnimation />
          <div className="ob-prompt-body">
            <h2 id={ids.title}>{t('tour.prompt.title')}</h2>
            <p id={ids.text} className="ob-lead">{t('tour.prompt.text')}</p>
          </div>
        </div>
        <div className="ob-actions">
          <button ref={primaryRef} type="button" className="btn btn-primary btn-block btn-lg" onClick={onYes}>
            {t('tour.prompt.yes')}
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={skip}>
            {t('tour.prompt.no')}
          </button>
        </div>
      </div>
    );
  } else if (phase === 'welcome') {
    card = (
      <div className="ob-dialog ob-welcome" role="dialog" aria-modal="true" aria-labelledby={ids.title} aria-describedby={ids.text}>
        <div className="ob-scroll">
          {reduced && (
            <svg className="ob-sprinkle" viewBox="0 0 280 150" aria-hidden="true">
              {SPRINKLE.map(([x, y, rot, fill, round]) =>
                round ? (
                  <circle key={`${x}-${y}`} cx={x} cy={y} r="3.4" fill={fill} />
                ) : (
                  <rect key={`${x}-${y}`} x={x - 5} y={y - 2} width="10" height="4.4" rx="1" fill={fill} transform={`rotate(${rot} ${x} ${y})`} />
                ),
              )}
            </svg>
          )}
          <div className="ob-medal">
            <img src={LOGO_URL} alt="" />
          </div>
          <h2 id={ids.title} className="ob-big"><BrandTitle text={t('tour.welcome.title')} /></h2>
          <p id={ids.text} className="ob-lead">{t('tour.welcome.text')}</p>
        </div>
        <div className="ob-actions">
          <button ref={primaryRef} type="button" className="btn btn-primary btn-block btn-lg" onClick={startSteps}>
            <span className="ob-btn-in">{t('tour.welcome.start')}{NO_BREAK}<Icon name="right" size={18} className="ob-btn-trail" /></span>
          </button>
        </div>
      </div>
    );
  } else if (phase === 'tour' && current) {
    card = (
      <div
        key={step}
        ref={cardRef}
        className="ob-coach"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${ids.title}-count ${ids.title}`}
        aria-describedby={ids.text}
      >
        <div className="ob-coach-top">
          <span id={`${ids.title}-count`} className="ob-count">{t('tour.progress', { step: step + 1, total })}</span>
          <button type="button" className="ob-skip" onClick={skip}>{t('tour.skip')}</button>
        </div>
        <div className="ob-progress" style={{ '--ob-n': total }} aria-hidden="true">
          {STEPS.map((s, i) => (
            <span key={s.id} className={i < step ? 'is-done' : i === step ? 'is-current' : ''} />
          ))}
        </div>
        {/* Chip, title and text scroll together when space is short (a phone on its side);
            the progress row and Back / Next always stay in view. */}
        <div className="ob-coach-main">
          {current.chip && (
            <span className="chip chip-gold ob-chip-main">
              <Icon name="sparkle" size={14} /> {t(current.chip)}
            </span>
          )}
          <div className="ob-coach-head">
            <span className="ob-coach-icon" aria-hidden="true"><Icon name={current.icon} size={22} /></span>
            <h2 id={ids.title}>{t(current.title)}</h2>
          </div>
          <div id={ids.text} className="ob-coach-body">
            {(current.body || []).map((k) => <p key={k}>{t(k)}</p>)}
            {current.list && (
              <ul className="ob-list">
                {current.list.map(([icon, k]) => (
                  <li key={k}>
                    <span className="ob-list-icon" aria-hidden="true"><Icon name={icon} size={18} /></span>
                    <span>{t(k)}</span>
                  </li>
                ))}
              </ul>
            )}
            {geo.name && <p className="ob-sr">{t('tour.highlight', { name: geo.name })}</p>}
          </div>
        </div>
        <div className="ob-coach-nav">
          {step > 0 && (
            <button type="button" className="btn btn-ghost" onClick={back}>
              <Icon name="left" size={18} /> {t('tour.back')}
            </button>
          )}
          <button ref={primaryRef} type="button" className="btn btn-primary" onClick={next}>
            {t('tour.next')} <Icon name="right" size={18} />
          </button>
        </div>
      </div>
    );
  } else if (phase === 'finish') {
    card = (
      <div className="ob-dialog ob-finish" role="dialog" aria-modal="true" aria-labelledby={ids.title} aria-describedby={ids.text}>
        <div className="ob-scroll">
          <div className="ob-finish-art" aria-hidden="true">
            <img src={STAMP_PERANAKAN_URL} alt="" />
            <Icon name="sparkle" size={22} className="ob-spark-1" />
            <Icon name="sparkle" size={16} className="ob-spark-2" />
          </div>
          <h2 id={ids.title}>{t('tour.finish.title')}</h2>
          <p id={ids.text} className="ob-lead">{t('tour.finish.text')}</p>
        </div>
        <div className="ob-actions">
          <button
            ref={primaryRef}
            type="button"
            className="btn btn-primary btn-block btn-lg ob-btn-lens"
            onClick={() => finish('done', () => navigate('/lens'))}
          >
            <span className="ob-btn-in"><Icon name="scan" className="ob-btn-lead" />{NO_BREAK}{t('tour.finish.lens')}</span>
          </button>
          <button type="button" className="btn btn-ghost btn-block" onClick={() => finish('done')}>
            {t('tour.finish.explore')}
          </button>
        </div>
      </div>
    );
  }

  return createPortal(
    <div
      ref={rootRef}
      className={`ob ${reduced ? 'ob-reduced' : ''} ${closing ? 'is-closing' : ''}`}
      onAnimationEnd={() => markOverflow(rootRef.current)}
    >
      <div className="ob-block" aria-hidden="true" />
      <svg ref={shadeRef} className={`ob-shade ${geo.target ? 'has-target' : ''}`} aria-hidden="true">
        <path className="ob-shade-dim" fillRule="evenodd" />
        <g className="ob-ring-g">
          <rect className="ob-ring-glow" />
          <rect className="ob-ring" />
        </g>
      </svg>
      {phase === 'tour' && geo.target && (
        <>
          {geo.arrow && (
            <svg key={`arrow-${step}`} className="ob-arrow" aria-hidden="true" style={{ '--ob-ny': `${geo.arrow.ny}px` }}>
              <g className="ob-arrow-g">
                <path className="ob-arrow-shadow ob-arrow-line" d={geo.arrow.line} pathLength="1" />
                <path className="ob-arrow-shadow ob-arrow-head" d={geo.arrow.head} />
                <path className="ob-arrow-line" d={geo.arrow.line} pathLength="1" />
                <path className="ob-arrow-head" d={geo.arrow.head} />
              </g>
            </svg>
          )}
          <div className={`ob-badge ${instant}`} aria-hidden="true" style={{ transform: `translate(${geo.badge.x}px, ${geo.badge.y}px)` }}>
            <span key={step}>{step + 1}</span>
          </div>
        </>
      )}
      {card}
      <p className="ob-sr" aria-live="polite" aria-atomic="true">{announce}</p>
    </div>,
    document.body,
  );
}
