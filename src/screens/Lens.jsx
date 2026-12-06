// The Heritage Lens: point the camera at the Koon Seng Road houses (or the
// printed card) and the street grows out of them, era by era. Without a
// camera, walk the same street on screen. Tap a front door to go inside.
import { lazy, Suspense, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import EraBar, { EraNote } from '../components/EraBar';
import { navigate } from '../router';
import { usePassport, useBadges, useVouchers, rewardProgress } from '../store';
import { REWARDS, SPOTS } from '../content';
import { ERAS, ERA_SECONDS, FACTS } from '../world/eras';
import { TARGET } from '../world/units';
import { STAMP_PERANAKAN_URL } from '../art/art';
import { t, getLang } from '../i18n';
import './lens.css';

const InsideView = lazy(() => import('../lens/InsideView'));

const SPOT_ID = 'koon-seng';
const REWARD_ID = 'sago-gula-melaka';
const hashQuery = () => new URLSearchParams(window.location.hash.split('?')[1] || '');
// The trackers read ?ar= from the real query string; the hash route may carry it too.
const urlEngine = () => new URLSearchParams(window.location.search).get('ar') || hashQuery().get('ar');
const touch = () => window.matchMedia?.('(pointer: coarse)').matches;
// iOS grants motion sensors (needed for walking around the AR street) only
// inside a tap, and the engine finishes loading after the first tap is gone.
const motionNeedsTap = () => touch() && typeof globalThis.DeviceOrientationEvent?.requestPermission === 'function';

// Hint keys; t() runs when a hint is shown, so it uses the current language.
const PLACED = {
  table: 'lens.placed.table',
  wall: 'lens.placed.wall',
};
const TAP_HINT = 'lens.hint.tap';

// The trackers report errors in English. English readers keep the exact line; other
// languages get the matching translated line (or a general one).
const ERROR_KEYS = [
  [/blocked/i, 'lens.error.blocked'],
  [/no (rear )?camera/i, 'lens.error.noCamera'],
  [/cannot open the camera/i, 'lens.error.browser'],
  [/camera could not start|close other apps/i, 'lens.error.busy'],
  [/stopped working/i, 'lens.error.stopped'],
  [/tracking data/i, 'lens.error.data'],
  [/could not start|cannot run|needs a phone/i, 'lens.error.unsupported'],
];
function errorText(message) {
  if (getLang() === 'en') return message || t('lens.error.generic');
  const hit = message && ERROR_KEYS.find(([re]) => re.test(message));
  return t(hit ? hit[1] : 'lens.error.generic');
}

// Long translations and big text can wrap the header and the toast onto more lines.
// Their sizes go to CSS variables on the Lens root (lens.css), so the hint pill, the
// toast and the intro card always sit clear of them.
const measure = (name, read, watch = () => []) => (el) => {
  if (!el || typeof ResizeObserver === 'undefined') return undefined;
  const root = el.parentElement;
  const ro = new ResizeObserver(() => root.style.setProperty(name, `${read(el)}px`));
  [el, ...watch(root)].forEach((node) => node && ro.observe(node));
  return () => ro.disconnect();
};
const measureTop = measure('--lens-top-h', (el) => el.offsetHeight);
// The toast hangs under the header, so it is measured again when either one resizes.
const measureToast = measure('--lens-toast-b', (el) => el.offsetTop + el.offsetHeight, (root) => [root.querySelector('.lens-top')]);

// Searching viewfinder and the intro thumbnail share the same corner frame.
function Finder({ className = '', alt = '' }) {
  return (
    <div className={`lens-vf ${className}`}>
      <img src={TARGET.url} alt={alt} />
      <i />
      <i />
      <i />
      <i />
    </div>
  );
}

export default function Lens({ walk = false }) {
  const stageRef = useRef(null);
  const engineRef = useRef(null);
  const doorRef = useRef(null);
  const toastTimers = useRef([]);
  const hintTimers = useRef([]);
  const seq = useRef(0); // one counter for toast and hint keys, so they never collide
  const [mode, setMode] = useState(walk || hashQuery().get('mode') === 'walk' ? 'walk' : 'intro'); // intro | ar | walk
  const [arEngine, setArEngine] = useState(urlEngine() || 'auto');
  const [attempt, setAttempt] = useState(0);
  const [status, setStatus] = useState({ state: 'idle' });
  const [needsTap, setNeedsTap] = useState(false);
  const [locked, setLocked] = useState(false);
  const [worldLocked, setWorldLocked] = useState(false);
  const [eraIndex, setEraIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [noteOpen, setNoteOpen] = useState(false);
  const [fact, setFact] = useState(null);
  const [toast, setToast] = useState(null);
  const [hint, setHint] = useState(null);
  const [door, setDoor] = useState(null); // { house, inside }
  const passport = usePassport();
  const { badges } = useBadges();
  const { vouchers } = useVouchers();
  const eraIndexRef = useRef(0);
  const clock = useRef(0); // seconds into the current era

  const showToast = useCallback((item, delay = 0) => {
    const id = setTimeout(() => {
      setToast({ ...item, id: ++seq.current });
      toastTimers.current.push(setTimeout(() => setToast(null), item.action ? 6000 : 3200));
    }, delay);
    toastTimers.current.push(id);
  }, []);

  // Short hints, one after another, each for a few seconds. `keys` are ui dictionary keys.
  const showHints = useCallback((keys) => {
    hintTimers.current.forEach(clearTimeout);
    hintTimers.current = [];
    keys.forEach((key, k) => hintTimers.current.push(setTimeout(() => setHint({ text: t(key), id: ++seq.current }), k * 4500)));
    hintTimers.current.push(setTimeout(() => setHint(null), keys.length * 4500));
  }, []);

  // Latest values for engine callbacks without restarting the engine.
  const live = useRef({});
  useLayoutEffect(() => {
    live.current = { passport, badges, vouchers, mode };
    eraIndexRef.current = eraIndex;
  });

  const onLock = useCallback(() => {
    setLocked(true);
    const { passport: pp, badges: bb, vouchers: vv } = live.current;
    if (pp.has(SPOT_ID)) return;
    pp.collect(SPOT_ID);
    showToast({ stamp: true, msg: t('lens.toast.stamp', { name: SPOTS[SPOT_ID].name }) });
    const reward = REWARDS[REWARD_ID];
    const { unlocked } = rewardProgress(reward, { ...pp.stamps, [SPOT_ID]: Date.now() }, bb);
    if (unlocked && !vv[REWARD_ID]) showToast({ msg: t('lens.toast.reward', { offer: reward.offer }), action: { label: t('lens.toast.seeIt'), to: '/passport' } }, 3300);
  }, [showToast]);

  const onPlacement = useCallback(
    (placement) => {
      setWorldLocked(!!engineRef.current?.tracker?.worldTracking);
      showHints([PLACED[placement] || PLACED.wall, TAP_HINT]);
    },
    [showHints],
  );

  // Door tap: swing it open, then step inside. The era clock and bar wait.
  const enterHouse = useCallback(async (house) => {
    const engine = engineRef.current;
    if (!engine || doorRef.current) return;
    doorRef.current = { house };
    setFact(null);
    setHint(null);
    setDoor({ house, inside: false });
    try {
      await engine.openDoor(house);
    } catch (err) {
      console.error(err);
    }
    if (doorRef.current?.house !== house || engineRef.current !== engine) return;
    // The walk view is hidden behind the house; no need to keep drawing it.
    // (The AR engine keeps running so the camera and tracking stay warm.)
    if (live.current.mode === 'walk') engine.stop();
    setDoor({ house, inside: true });
  }, []);

  const leaveHouse = useCallback(() => {
    const d = doorRef.current;
    doorRef.current = null;
    setDoor(null);
    const engine = engineRef.current;
    if (!d || !engine) return;
    if (live.current.mode === 'walk') engine.start();
    engine.closeDoor(d.house);
  }, []);

  const onPick = useCallback(
    (hit) => {
      if (doorRef.current) return;
      if (hit?.kind === 'door') enterHouse(hit.house);
      else setFact(hit?.kind === 'fact' && FACTS[hit.key] ? { key: hit.key, ...FACTS[hit.key] } : null);
    },
    [enterHouse],
  );

  const startEngine = useCallback(async () => {
    const engine = engineRef.current;
    if (!engine) return;
    setNeedsTap(false);
    try {
      await engine.start();
    } catch (err) {
      console.error(err);
      if (engineRef.current === engine) setStatus((s) => (s.state === 'error' ? s : { state: 'error', message: err?.message }));
    }
  }, []);

  // Start the engine for the current mode.
  useEffect(() => {
    if (mode === 'intro') return undefined;
    let dead = false;
    let engine = null;
    setLocked(false);
    setNeedsTap(false);
    setStatus({ state: 'loading' });
    // A disposed engine can still be finishing a camera prompt; ignore it.
    const pick = (hit) => !dead && onPick(hit);
    (async () => {
      try {
        const m = await import('../lens/engines.js');
        if (dead) return;
        if (mode === 'walk') {
          engine = await m.createWalkEngine({ container: stageRef.current, onPick: pick, eraIndex: eraIndexRef.current });
          if (dead) return engine.dispose();
          engineRef.current = engine;
          engine.start();
          setStatus({ state: 'walking' });
          showHints([touch() ? 'lens.hint.walkTouch' : 'lens.hint.walkKeys', TAP_HINT]);
        } else {
          engine = await m.createArEngine({
            container: stageRef.current,
            engine: arEngine,
            eraIndex: eraIndexRef.current,
            onStatus: (s) => !dead && setStatus(s),
            onLock: (p) => !dead && onLock(p),
            onPlacement: (p) => !dead && onPlacement(p),
            onPick: pick,
          });
          if (dead) return engine.dispose();
          engineRef.current = engine;
          if (motionNeedsTap() && !(urlEngine() || arEngine).startsWith('sim')) setNeedsTap(true);
          else await startEngine();
        }
      } catch (err) {
        console.error(err);
        if (!dead) setStatus({ state: 'error', message: err?.message });
      }
    })();
    return () => {
      dead = true;
      engineRef.current = null;
      doorRef.current = null;
      setDoor(null);
      engine?.dispose();
    };
  }, [mode, arEngine, attempt, onLock, onPlacement, onPick, startEngine, showHints]);

  useEffect(() => {
    engineRef.current?.setEra(eraIndex);
  }, [eraIndex]);

  // Era clock: the street moves back in time every ERA_SECONDS while playing.
  // It holds while a fact card is open, so the card keeps matching the street.
  // It also holds while the street is out of sight (card lost, tab hidden).
  const running = (mode === 'walk' || (mode === 'ar' && locked)) && !door;
  const cardLost = mode === 'ar' && locked && !worldLocked && status.state === 'lost';
  const ticking = playing && running && !fact && !cardLost;
  useEffect(() => {
    if (!ticking) return undefined;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = (now - last) / 1000;
      last = now;
      if (document.hidden) return;
      clock.current += dt;
      // Kept out of state updaters: StrictMode runs those twice and skipped eras.
      if (clock.current >= ERA_SECONDS) {
        clock.current = 0;
        setEraIndex((i) => (i + 1) % ERAS.length);
      }
      setElapsed(clock.current);
    }, 100);
    return () => clearInterval(id);
  }, [ticking]);

  // Escape closes a fact card (the inside view handles its own Escape).
  useEffect(() => {
    if (!fact) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape' && !doorRef.current) setFact(null);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [fact]);

  useEffect(
    () => () => {
      toastTimers.current.forEach(clearTimeout);
      hintTimers.current.forEach(clearTimeout);
    },
    [],
  );

  const selectEra = (k) => {
    clock.current = 0;
    setEraIndex(k);
    setElapsed(0);
  };
  const startAr = (engine) => {
    setStatus({ state: 'loading' });
    setArEngine(engine);
    setAttempt((a) => a + 1);
    setMode('ar');
  };
  const goWalk = () => {
    setStatus({ state: 'loading' });
    setMode('walk');
  };
  const replay = () => {
    engineRef.current?.replay?.();
    setFact(null);
  };

  const era = ERAS[eraIndex];
  const progress = (eraIndex + elapsed / ERA_SECONDS) / ERAS.length;
  const failed = status.state === 'error' && mode !== 'intro';
  const searching = mode === 'ar' && !locked && !failed;
  const lost = cardLost && !door;
  const demo = (urlEngine() || arEngine).startsWith('sim');
  const chrome = !door; // street controls hide while a door opens and inside

  let finderText = t('lens.finder.fit');
  if (needsTap) finderText = t('lens.finder.tap');
  else if (status.state === 'loading' || status.state === 'idle') finderText = t('lens.finder.starting');
  else if (status.state === 'needs-permission') finderText = t('lens.finder.allow');

  return (
    <div className={`lens lens-v2${door ? ' is-inside' : ''}`}>
      <div className="lens-stage" ref={stageRef} />

      {chrome && (
        <header className="lens-top" ref={measureTop}>
          <button type="button" className="icon-btn dark" onClick={() => navigate('/')} aria-label={t('lens.close')}>
            <Icon name="close" />
          </button>
          <div className="lens-title">
            <b>{t('lens.title')}</b>
            <span>{mode === 'walk' ? t('lens.walking') : demo ? t('lens.demo') : t('lens.street')}</span>
          </div>
          <div className="lens-top-actions">
            {mode === 'ar' && locked && (
              <button type="button" className="icon-btn dark" onClick={replay} aria-label={t('lens.replay')}>
                <Icon name="refresh" />
              </button>
            )}
            {mode === 'ar' && (
              <button type="button" className="icon-btn dark" onClick={goWalk} aria-label={t('lens.toWalk')}>
                <Icon name="street" />
              </button>
            )}
            {mode === 'walk' && (
              <button type="button" className="icon-btn dark" onClick={() => startAr(urlEngine() || 'auto')} aria-label={t('lens.toCamera')}>
                <Icon name="camera" />
              </button>
            )}
            {mode === 'intro' && <span className="icon-btn-spacer" />}
          </div>
        </header>
      )}

      {searching && (
        <div className="lens-finder">
          <Finder className="lens-finder-frame" />
          <p aria-live="polite">{finderText}</p>
          {needsTap ? (
            <button type="button" className="btn btn-primary lens-finder-go" onClick={startEngine}>
              <Icon name="camera" /> {t('lens.finder.start')}
            </button>
          ) : (
            <button type="button" className="btn lens-finder-walk" onClick={goWalk}>
              <Icon name="street" /> {t('lens.walkInstead')}
            </button>
          )}
        </div>
      )}

      {failed && (
        <div className="lens-intro">
          <div className="lens-intro-card lens-error" role="alert">
            <h2>{t('lens.error.title')}</h2>
            <p>{errorText(status.message)}</p>
            <p className="lens-error-note">{t('lens.error.note')}</p>
            <div className="intro-actions">
              <button type="button" className="btn btn-primary btn-block" onClick={goWalk}>
                <Icon name="street" /> {t('lens.walkInstead')}
              </button>
              {mode === 'ar' && (
                <button type="button" className="btn btn-ghost btn-block" onClick={() => startAr(arEngine)}>
                  <Icon name="refresh" /> {t('lens.error.retry')}
                </button>
              )}
              {!demo && (
                <button type="button" className="link small" onClick={() => startAr('sim')}>
                  <Icon name="image" size={16} /> {t('lens.tryDemo')}
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {chrome && hint && !fact && (
        <p className={`lens-pill${toast ? ' lens-pill-low' : ''}`} key={`hint-${hint.id}`} role="status">
          {hint.text}
        </p>
      )}
      {chrome && lost && !hint && (
        <p className="lens-pill lens-pill-lost" role="status">
          {t('lens.hint.lost')}
        </p>
      )}

      {toast && (
        <div className="toast" key={`toast-${toast.id}`} role="status" ref={measureToast}>
          {toast.stamp ? <img className="toast-stamp" src={STAMP_PERANAKAN_URL} alt="" /> : <Icon name="sparkle" size={18} />}
          <span>{toast.msg}</span>
          {toast.action && (
            <button type="button" className="toast-action" onClick={() => navigate(toast.action.to)}>
              {toast.action.label}
            </button>
          )}
        </div>
      )}

      {mode === 'intro' && (
        <div className="lens-intro">
          <div className="lens-intro-card">
            <Finder className="lens-intro-target" alt={t('lens.intro.alt')} />
            <h2>{t('lens.intro.title')}</h2>
            <p>{t('lens.intro.text')}</p>
            <div className="intro-actions">
              <button type="button" className="btn btn-primary btn-block" onClick={() => startAr(urlEngine() || 'auto')}>
                <Icon name="camera" /> {t('lens.intro.start')}
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={goWalk}>
                <Icon name="street" /> {t('lens.walkInstead')}
              </button>
            </div>
            <p className="intro-note">
              <Icon name="info" size={16} />
              {t('lens.intro.note')}
            </p>
            <div className="lens-intro-links">
              <button type="button" className="link small" onClick={() => navigate('/print')}>
                <Icon name="printer" size={16} /> {t('lens.intro.print')}
              </button>
              <button type="button" className="link small" onClick={() => startAr('sim')}>
                <Icon name="image" size={16} /> {t('lens.tryDemo')}
              </button>
            </div>
          </div>
        </div>
      )}

      {chrome && fact && (
        <div className="lens-fact" role="dialog" aria-label={fact.title} key={fact.key}>
          <div>
            <b>{fact.title}</b>
            <p>{fact.text}</p>
            {fact.source && <small>{t('common.source', { source: fact.source })}</small>}
            {fact.link && (
              <button type="button" className="link small" onClick={() => navigate(fact.link)}>
                {t('lens.fact.more')} <Icon name="right" size={14} />
              </button>
            )}
          </div>
          <button type="button" className="icon-btn small" onClick={() => setFact(null)} aria-label={t('common.close')}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}

      {running && !fact && (
        <>
          <EraNote era={era} open={noteOpen} onToggle={() => setNoteOpen((v) => !v)} />
          <EraBar eras={ERAS} index={eraIndex} progress={progress} playing={playing} onSelect={selectEra} onTogglePlay={() => setPlaying((p) => !p)} />
        </>
      )}

      {door?.inside && (
        <Suspense fallback={<p className="lens-pill lens-pill-center">{t('inside.stepping')}</p>}>
          <InsideView onClose={leaveHouse} />
        </Suspense>
      )}
    </div>
  );
}
