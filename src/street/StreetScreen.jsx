import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { navigate } from '../router';
import { ERAS, FACTS } from './eras';
import { initAudio, setAmbience } from './audio';

const isTouch = () => typeof window !== 'undefined' && ('ontouchstart' in window || navigator.maxTouchPoints > 0);

function LifeSize({ url, era, onClose }) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let alive = true;
    import('@google/model-viewer').then(() => alive && setReady(true));
    return () => {
      alive = false;
    };
  }, []);
  return (
    <div className="ar-overlay">
      <div className="ar-overlay-top">
        <button type="button" className="icon-btn dark" onClick={onClose} aria-label="Close life-size view">
          <Icon name="close" />
        </button>
        <div className="lens-title">
          <b>Life-size houses</b>
          <span>{era.label} · four terraces, 22 m wide</span>
        </div>
        <span className="icon-btn-spacer" />
      </div>
      {ready && url ? (
        <model-viewer
          src={url}
          ar
          ar-modes="webxr quick-look"
          ar-scale="auto"
          camera-controls
          auto-rotate
          camera-orbit="25deg 80deg 30m"
          shadow-intensity="0.6"
          exposure="1.05"
          alt="3D model of four Peranakan terrace houses"
          style={{ width: '100%', height: '100%', background: 'transparent' }}
        >
          <button slot="ar-button" type="button" className="btn btn-primary ar-place-btn">
            <Icon name="camera" /> Place them in your space
          </button>
        </model-viewer>
      ) : (
        <div className="street-loading"><span className="spinner" /> Building the model…</div>
      )}
      <p className="ar-overlay-note">On a phone, tap the button to stand in front of the houses at full size. Pinch to resize.</p>
    </div>
  );
}

export default function StreetScreen() {
  const wrapRef = useRef(null);
  const canvasRef = useRef(null);
  const engineRef = useRef(null);
  const barRef = useRef(null);
  const [loaded, setLoaded] = useState(0);
  const [ready, setReady] = useState(false);
  const [era, setEra] = useState(0);
  const [flash, setFlash] = useState(null);
  const [paused, setPaused] = useState(false);
  const [sound, setSound] = useState(false);
  const [gyro, setGyro] = useState(false);
  const [fact, setFact] = useState(null);
  const [hint, setHint] = useState(true);
  const [life, setLife] = useState(null);
  const [error, setError] = useState('');
  const [more, setMore] = useState(false);
  const [painted, setPainted] = useState(true);

  useEffect(() => {
    let alive = true;
    let raf = 0;
    (async () => {
      try {
        const { createStreet } = await import('./engine');
        const eng = await createStreet({
          canvas: canvasRef.current,
          container: wrapRef.current,
          onLoad: (p) => alive && setLoaded(p),
          onEra: (k) => {
            if (!alive) return;
            setEra(k);
            setFlash({ k, id: Date.now() });
          },
          onPick: (key) => alive && setFact(FACTS[key] ? { key, ...FACTS[key] } : null),
        });
        if (!alive) {
          eng.dispose();
          return;
        }
        engineRef.current = eng;
        setReady(true);
        eng.start();
        const tick = () => {
          if (barRef.current) barRef.current.style.setProperty('--p', eng.progress());
          raf = requestAnimationFrame(tick);
        };
        tick();
      } catch (e) {
        console.error(e);
        if (alive) setError('This device couldn’t start the 3D street. Try another browser.');
      }
    })();
    const t = setTimeout(() => setHint(false), 6000);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
      clearTimeout(t);
      engineRef.current?.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (!flash) return undefined;
    const t = setTimeout(() => setFlash(null), 1300);
    return () => clearTimeout(t);
  }, [flash]);

  const eng = engineRef.current;
  const current = ERAS[era];

  const togglePause = () => {
    if (!eng) return;
    eng.setPaused(!paused);
    setPaused(!paused);
  };
  const toggleSound = () => {
    if (sound) {
      setAmbience('none');
      setSound(false);
      return;
    }
    if (initAudio()) {
      setSound(true);
      eng?.refreshSound();
    }
  };
  const toggleGyro = async () => {
    if (!eng) return;
    const ok = await eng.enableGyro(!gyro);
    if (ok) setGyro(!gyro);
  };
  const openLife = async () => {
    if (!eng) return;
    eng.setPaused(true);
    setPaused(true);
    setLife({ url: null });
    try {
      const url = await eng.exportLifeSize();
      setLife({ url });
    } catch (e) {
      console.error(e);
      setLife(null);
    }
  };
  const closeLife = () => {
    if (life?.url) URL.revokeObjectURL(life.url);
    setLife(null);
  };

  return (
    <div className="street">
      <div className="street-stage" ref={wrapRef}>
        <canvas ref={canvasRef} className="street-canvas" />
      </div>

      {!ready && (
        <div className="street-loading full">
          <div className="street-loading-card">
            <b>Building Koon Seng Road…</b>
            <div className="load-bar"><span style={{ width: `${Math.round(loaded * 100)}%` }} /></div>
            <span>{error || 'Ten houses on each side, five eras, one minute.'}</span>
          </div>
        </div>
      )}

      <header className="lens-top">
        <button type="button" className="icon-btn dark" onClick={() => navigate('/')} aria-label="Close">
          <Icon name="close" />
        </button>
        <div className="lens-title">
          <b>Koon Seng Road</b>
          <span>Time machine · 1-minute loop</span>
        </div>
        <div className="street-top-actions">
          <button
            type="button"
            className={`icon-btn dark ${painted ? 'on' : ''}`}
            onClick={() => {
              eng?.setPainted(!painted);
              setPainted(!painted);
            }}
            aria-label={painted ? 'Switch to the clean view' : 'Switch to the painted view'}
          >
            <Icon name="brush" />
          </button>
          <button type="button" className="icon-btn dark" onClick={openLife} aria-label="View the houses life-size">
            <Icon name="cube" />
          </button>
          <button type="button" className={`icon-btn dark ${sound ? 'on' : ''}`} onClick={toggleSound} aria-label={sound ? 'Turn sound off' : 'Turn sound on'}>
            <Icon name={sound ? 'sound' : 'mute'} />
          </button>
          {isTouch() && (
            <button type="button" className={`icon-btn dark ${gyro ? 'on' : ''}`} onClick={toggleGyro} aria-label="Look around by moving your phone">
              <Icon name="compass" />
            </button>
          )}
        </div>
      </header>

      {flash && (
        <div className="era-flash" key={flash.id} aria-hidden="true">
          <span>{ERAS[flash.k].label}</span>
        </div>
      )}

      {ready && hint && (
        <div className="street-hint">
          <Icon name="hand" size={18} /> Drag to look around · tap people to learn more
        </div>
      )}

      {ready && (
        <div className="street-sheet">
          {fact ? (
            <div className="fact-card" key={fact.key}>
              <div>
                <b>{fact.title}</b>
                <p>{fact.text}</p>
                <small>Source: {fact.source}</small>
                {fact.link && (
                  <button type="button" className="link small" onClick={() => navigate(fact.link)}>
                    See the event <Icon name="right" size={14} />
                  </button>
                )}
              </div>
              <button type="button" className="icon-btn small" onClick={() => setFact(null)} aria-label="Close">
                <Icon name="close" size={16} />
              </button>
            </div>
          ) : (
            <button type="button" className={`era-card ${more ? 'open' : ''}`} key={current.id} onClick={() => setMore((v) => !v)} aria-expanded={more}>
              <div className="era-card-head">
                <span className="chip chip-gold">{current.years}</span>
                <h3>{current.title}</h3>
                <Icon name={more ? 'close' : 'info'} size={18} className="era-more" />
              </div>
              <p>{current.caption}</p>
              {more && <small>Source: {current.source}</small>}
            </button>
          )}

          <div className="era-timeline" ref={barRef}>
            <div className="era-track"><span className="era-progress" /></div>
            <div className="era-row">
              <button type="button" className="icon-btn" onClick={togglePause} aria-label={paused ? 'Play' : 'Pause'}>
                <Icon name={paused ? 'play' : 'pause'} />
              </button>
              <div className="era-chips">
                {ERAS.map((e, i) => (
                  <button
                    type="button"
                    key={e.id}
                    className={`era-chip ${i === era ? 'active' : ''}`}
                    onClick={() => {
                      eng?.jumpToEra(i);
                      setFact(null);
                    }}
                  >
                    {e.id}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {life && <LifeSize url={life.url} era={current} onClose={closeLife} />}
    </div>
  );
}
