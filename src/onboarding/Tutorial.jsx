import { useCallback, useEffect, useId, useRef, useSyncExternalStore } from 'react';
import { createPortal } from 'react-dom';
import Icon from '../components/Icon';
import { navigate } from '../router';
import { t } from '../i18n';
import { STEPS } from './steps';
import { subscribe, getTour, startTour, goToStep, closeTour } from './store';
import './onboarding.css';

const PAD = 6; // spotlight around the target
const GAP = 16; // spotlight to card, room for the caret
const EDGE = 12; // card to screen edge
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' ']);
const LAST = STEPS.length - 1;

const next = () => {
  const { step } = getTour();
  if (step < LAST) goToStep(step + 1);
  else closeTour('done');
};
const back = () => {
  const { step } = getTour();
  if (step > 0) goToStep(step - 1);
};
const skip = () => closeTour('skipped');

const px = (v) => `${Math.round(v)}px`;
const clamp = (v, lo, hi) => Math.min(Math.max(v, lo), Math.max(lo, hi));

export default function Tutorial({ route }) {
  const { phase, step } = useSyncExternalStore(subscribe, getTour, getTour);
  const id = useId();
  const rootRef = useRef(null);
  const spotRef = useRef(null);
  const cardRef = useRef(null);
  const primaryRef = useRef(null);
  const lockY = useRef(null);

  const s = phase === 'tour' ? STEPS[step] : null;
  const here = Boolean(s) && route === s.route;

  useEffect(() => {
    if (s && !here) navigate(s.route);
  }, [s, here]);

  // Scroll the target into view if needed, then put the spotlight on it and the card beside it.
  const place = useCallback(() => {
    const spot = spotRef.current;
    const card = cardRef.current;
    const el = here && document.querySelector(s.target);
    if (!spot) return;
    if (!el || !card) {
      Object.assign(spot.style, { left: '50%', top: '50%', width: '0px', height: '0px' });
      spot.classList.remove('is-on');
      return;
    }

    const vh = window.innerHeight;
    const safe = getComputedStyle(rootRef.current);
    const minTop = EDGE + parseFloat(safe.paddingTop);
    const maxBottom = vh - EDGE - parseFloat(safe.paddingBottom);
    const head = document.querySelector('.topbar')?.getBoundingClientRect();
    const nav = document.querySelector('.bottom-nav')?.getBoundingClientRect();
    const zoneTop = (head ? head.bottom : 0) + 8;
    const zoneBottom = (nav ? nav.top : vh) - 8;

    const col = (document.querySelector('.app') || document.body).getBoundingClientRect();
    const left = Math.max(col.left, 0) + 16;
    const width = Math.min(col.right, window.innerWidth) - 16 - left;
    card.style.left = px(left);
    card.style.width = px(width);
    const ch = card.offsetHeight;

    let r = el.getBoundingClientRect();
    const fitsBelow = () => r.bottom + PAD + GAP + ch <= maxBottom;
    const fitsAbove = () => r.top - PAD - GAP - ch >= minTop;
    const inZone = r.top - PAD >= zoneTop && r.bottom + PAD <= zoneBottom;
    if (!inZone || !(fitsBelow() || fitsAbove())) {
      // Target at the top with the card under it, or at the bottom with the card over it:
      // whichever fits, or else covers less of the target (big text on a small phone).
      const h = r.height + 2 * PAD;
      const overBelow = zoneTop + h + GAP + ch - maxBottom;
      const overAbove = minTop + ch + GAP - (zoneBottom - h);
      const want = overBelow <= 0 || overBelow <= overAbove ? zoneTop : Math.max(zoneTop, zoneBottom - h);
      window.scrollTo({ top: window.scrollY + r.top - PAD - want, behavior: 'instant' });
      r = el.getBoundingClientRect();
    }
    lockY.current = window.scrollY;

    const radius = parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0;
    const box = { x: r.left - PAD, y: r.top - PAD, w: r.width + 2 * PAD, h: r.height + 2 * PAD };
    Object.assign(spot.style, {
      left: px(box.x),
      top: px(box.y),
      width: px(box.w),
      height: px(box.h),
      borderRadius: px(Math.min(radius + PAD, box.h / 2)),
    });
    spot.classList.add('is-on');

    const below = fitsBelow() || (!fitsAbove() && maxBottom - r.bottom > r.top - minTop);
    const top = below ? box.y + box.h + GAP : box.y - GAP - ch;
    card.style.top = px(clamp(top, minTop, maxBottom - ch));
    card.style.setProperty('--caret', px(clamp(r.left + r.width / 2 - left, 24, width - 24)));
    card.dataset.place = below ? 'below' : 'above';
    if (!card.contains(document.activeElement)) primaryRef.current?.focus({ preventScroll: true });
  }, [s, here]);

  useEffect(() => {
    lockY.current = null;
    let raf = requestAnimationFrame(place);
    const again = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(place);
    };
    // Entrance animations move the target without resizing anything, so wait for them too.
    const ro = new ResizeObserver(again);
    ro.observe(document.body);
    window.addEventListener('resize', again);
    document.addEventListener('animationend', again, true);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
      window.removeEventListener('resize', again);
      document.removeEventListener('animationend', again, true);
    };
  }, [place, phase, step]);

  useEffect(() => {
    if (phase === 'welcome') primaryRef.current?.focus({ preventScroll: true });
  }, [phase]);

  // Lock the page while the tour is open: no scrolling, and keyboard focus stays in the card.
  useEffect(() => {
    const root = rootRef.current;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        skip();
      } else if (e.key === 'Tab') {
        const items = [...root.querySelectorAll('button')];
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

  const nextStep = STEPS[step + 1];
  const nextLabel = step === LAST
    ? t('tour.done')
    : nextStep.route !== s?.route ? t('tour.nextTo', { page: t(nextStep.label) }) : t('tour.next');

  return createPortal(
    <div ref={rootRef} className="tour">
      <div ref={spotRef} className="tour-spot" aria-hidden="true" />

      {phase === 'welcome' && (
        <div className="tour-sheet" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`}>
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
          <button ref={primaryRef} type="button" className="btn btn-primary btn-block btn-lg" onClick={startTour}>
            {t('tour.welcome.start')}
          </button>
          <button type="button" className="btn btn-block tour-later" onClick={skip}>
            {t('tour.welcome.later')}
          </button>
        </div>
      )}

      {here && (
        <div key={step} ref={cardRef} className="tour-card" role="dialog" aria-modal="true" aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`}>
          <div className="tour-top">
            <span className="tour-bar" aria-hidden="true">
              {STEPS.map((x, i) => <span key={x.id} className={i <= step ? 'is-done' : ''} />)}
            </span>
            <span className="tour-count">{t('tour.count', { step: step + 1, total: STEPS.length })}</span>
            <button type="button" className="tour-skip" onClick={skip}>{t('tour.skip')}</button>
          </div>
          {s.soon && <span className="chip chip-gold">{t('tour.soon')}</span>}
          <h2 id={`${id}-t`}>{t(`tour.${s.id}.title`)}</h2>
          <p id={`${id}-d`}>{t(`tour.${s.id}.text`)}</p>
          <div className="tour-nav">
            {step > 0 && (
              <button type="button" className="btn btn-ghost tour-back" onClick={back} aria-label={t('tour.back')}>
                <Icon name="left" />
              </button>
            )}
            <button ref={primaryRef} type="button" className="btn btn-primary tour-next" onClick={next}>
              {nextLabel} <Icon name={step === LAST ? 'check' : 'right'} size={18} />
            </button>
          </div>
        </div>
      )}
    </div>,
    document.body,
  );
}
