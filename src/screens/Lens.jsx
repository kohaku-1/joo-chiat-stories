// The Heritage Lens: point the camera at the Koon Seng Road houses (or the
// printed card) and the street grows out of them, era by era. Without a
// camera, walk the same street on screen.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import EraBar, { EraNote } from '../components/EraBar';
import { navigate } from '../router';
import { usePassport, useBadges, useVouchers, rewardProgress } from '../store';
import { REWARDS } from '../content';
import { ERAS, ERA_SECONDS, FACTS } from '../world/eras';
import { TARGET } from '../world/units';
import { STAMP_PERANAKAN_URL } from '../art/art';
import './lens.css';

const SPOT_ID = 'koon-seng';
const REWARD_ID = 'sago-gula-melaka';
const query = () => new URLSearchParams(window.location.hash.split('?')[1] || '');

export default function Lens({ walk = false }) {
  const stageRef = useRef(null);
  const engineRef = useRef(null);
  const toastTimer = useRef(0);
  const q = query();
  const [mode, setMode] = useState(walk || q.get('mode') === 'walk' ? 'walk' : 'intro'); // intro | ar | walk
  const [arEngine, setArEngine] = useState(q.get('ar') || 'auto');
  const [status, setStatus] = useState({ state: 'idle' });
  const [locked, setLocked] = useState(false);
  const [eraIndex, setEraIndex] = useState(0);
  const [playing, setPlaying] = useState(true);
  const [elapsed, setElapsed] = useState(0);
  const [noteOpen, setNoteOpen] = useState(false);
  const [fact, setFact] = useState(null);
  const [toast, setToast] = useState(null);
  const passport = usePassport();
  const { badges } = useBadges();
  const { vouchers } = useVouchers();
  const eraIndexRef = useRef(0);

  const showToast = useCallback((t) => {
    setToast({ ...t, id: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), t.action ? 6000 : 3200);
  }, []);

  // Latest values for engine callbacks without restarting the engine.
  const live = useRef({});
  useLayoutEffect(() => {
    live.current = { passport, badges, vouchers, showToast };
    eraIndexRef.current = eraIndex;
  });

  const onLock = useCallback(() => {
    setLocked(true);
    const { passport: pp, badges: bb, vouchers: vv, showToast: toastFn } = live.current;
    if (pp.has(SPOT_ID)) return;
    pp.collect(SPOT_ID);
    toastFn({ stamp: true, msg: 'Stamp collected: Peranakan Houses' });
    const reward = REWARDS[REWARD_ID];
    const { unlocked } = rewardProgress(reward, { ...pp.stamps, [SPOT_ID]: Date.now() }, bb);
    if (unlocked && !vv[REWARD_ID]) {
      setTimeout(() => toastFn({ msg: `Reward unlocked: ${reward.offer}`, action: { label: 'See it', to: '/passport' } }), 3300);
    }
  }, []);

  const onPick = useCallback((hit) => setFact(hit?.kind === 'fact' && FACTS[hit.key] ? { key: hit.key, ...FACTS[hit.key] } : null), []);

  // Start the engine for the current mode.
  useEffect(() => {
    if (mode === 'intro') return undefined;
    let dead = false;
    let engine = null;
    setLocked(false);
    setStatus({ state: 'loading' });
    (async () => {
      try {
        const m = await import('../lens/engines.js');
        if (dead) return;
        if (mode === 'walk') {
          engine = await m.createWalkEngine({ container: stageRef.current, onPick, eraIndex: 0 });
          engine.start();
          setStatus({ state: 'walking' });
        } else {
          engine = await m.createArEngine({ container: stageRef.current, engine: arEngine, onStatus: (s) => !dead && setStatus(s), onLock, onPick });
          if (dead) return engine.dispose();
          await engine.start();
        }
        if (dead) return engine.dispose();
        engineRef.current = engine;
        engine.setEra(eraIndexRef.current);
      } catch (err) {
        console.error(err);
        if (!dead) setStatus({ state: 'error', message: err?.message || 'The Lens could not start.' });
      }
    })();
    return () => {
      dead = true;
      engineRef.current = null;
      engine?.dispose();
    };
  }, [mode, arEngine, onLock, onPick]);

  useEffect(() => {
    engineRef.current?.setEra(eraIndex);
  }, [eraIndex]);

  // Era clock: the street moves back in time every ERA_SECONDS while playing.
  const running = mode === 'walk' || (mode === 'ar' && locked);
  useEffect(() => {
    if (!playing || !running) return undefined;
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const step = (now - last) / 1000;
      last = now;
      setElapsed((e) => {
        if (e + step < ERA_SECONDS) return e + step;
        setEraIndex((i) => (i + 1) % ERAS.length);
        return 0;
      });
    }, 100);
    return () => clearInterval(id);
  }, [playing, running]);

  const selectEra = (k) => {
    setEraIndex(k);
    setElapsed(0);
  };

  useEffect(() => () => clearTimeout(toastTimer.current), []);

  const era = ERAS[eraIndex];
  const progress = (eraIndex + elapsed / ERA_SECONDS) / ERAS.length;
  const searching = mode === 'ar' && !locked && status.state !== 'error';
  const startAr = (engine) => {
    setArEngine(engine);
    setMode('ar');
  };

  return (
    <div className="lens lens-v2">
      <div className="lens-stage" ref={stageRef} />

      <header className="lens-top">
        <button type="button" className="icon-btn dark" onClick={() => navigate('/')} aria-label="Close the Lens">
          <Icon name="close" />
        </button>
        <div className="lens-title">
          <b>Heritage Lens</b>
          <span>{mode === 'walk' ? 'Walking Koon Seng Road' : arEngine === 'sim' ? 'Demo card' : 'Koon Seng Road'}</span>
        </div>
        {mode === 'ar' && locked ? (
          <button type="button" className="icon-btn dark" onClick={() => engineRef.current?.replay?.()} aria-label="Play the street growing again">
            <Icon name="refresh" />
          </button>
        ) : mode === 'walk' ? (
          <button type="button" className="icon-btn dark" onClick={() => setMode('intro')} aria-label="Use the camera instead">
            <Icon name="camera" />
          </button>
        ) : (
          <span className="icon-btn-spacer" />
        )}
      </header>

      {searching && (
        <div className="lens-finder" aria-live="polite">
          <div className="lens-finder-frame">
            <img src={TARGET.url} alt="" />
          </div>
          <p>
            {status.state === 'loading' || status.state === 'needs-permission'
              ? status.message || 'Starting the camera…'
              : 'Fit the upper floors of the two houses (or the card) inside the frame'}
          </p>
          <button type="button" className="btn btn-ghost btn-sm lens-finder-walk" onClick={() => setMode('walk')}>
            <Icon name="street" /> Walk the street instead
          </button>
        </div>
      )}

      {status.state === 'error' && mode !== 'intro' && (
        <div className="lens-intro">
          <div className="lens-intro-card">
            <h2>The Lens couldn’t start</h2>
            <p>{status.message}</p>
            <div className="intro-actions">
              <button type="button" className="btn btn-primary btn-block" onClick={() => setMode('walk')}>
                <Icon name="street" /> Walk the street instead
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={() => startAr('sim')}>
                <Icon name="image" /> Try the demo card
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && (
        <div className="toast" key={toast.id} role="status">
          {toast.stamp ? <img className="toast-stamp" src={STAMP_PERANAKAN_URL} alt="" /> : <Icon name="sparkle" size={18} />}
          {toast.msg}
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
            <div className="lens-intro-target">
              <img src={TARGET.url} alt="The upper floors of two Peranakan houses on Koon Seng Road" />
            </div>
            <h2>Step into Koon Seng Road</h2>
            <p>Point your camera at the upper floors of these two houses, or at the printed card, and watch five eras of Peranakan life grow out of them.</p>
            <div className="intro-actions">
              <button type="button" className="btn btn-primary btn-block" onClick={() => startAr('auto')}>
                <Icon name="camera" /> Start camera
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={() => setMode('walk')}>
                <Icon name="street" /> Walk the street instead
              </button>
            </div>
            <p className="intro-note">
              <Icon name="info" size={16} />
              These are people’s homes. Use the Lens from across the street.
            </p>
            <div className="lens-intro-links">
              <button type="button" className="link small" onClick={() => navigate('/print')}>
                <Icon name="printer" size={16} /> Print the card
              </button>
              <button type="button" className="link small" onClick={() => startAr('sim')}>
                <Icon name="image" size={16} /> Try the demo card
              </button>
            </div>
          </div>
        </div>
      )}

      {fact && (
        <div className="lens-fact" role="dialog" aria-label={fact.title}>
          <div>
            <b>{fact.title}</b>
            <p>{fact.text}</p>
            {fact.source && <small>Source: {fact.source}</small>}
            {fact.link && (
              <button type="button" className="link small" onClick={() => navigate(fact.link)}>
                Find out more <Icon name="right" size={14} />
              </button>
            )}
          </div>
          <button type="button" className="icon-btn small" onClick={() => setFact(null)} aria-label="Close">
            <Icon name="close" size={16} />
          </button>
        </div>
      )}

      {running && !fact && (
        <>
          <EraNote era={era} open={noteOpen} onToggle={() => setNoteOpen((v) => !v)} />
          <EraBar eras={ERAS} index={eraIndex} progress={progress} playing={playing} onSelect={selectEra} onTogglePlay={() => setPlaying((p) => !p)} />
        </>
      )}
      {running && mode === 'walk' && <p className="lens-hint">Drag to look. Use the pad or WASD to walk. Tap people to learn more.</p>}
    </div>
  );
}
