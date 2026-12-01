import { useEffect, useMemo, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { navigate } from '../router';
import { useLocalState, usePassport } from '../store';
import { HOTSPOTS, SPOTS, nextEventAt, fmtDate } from '../content';
import { createDetector, sampleColor, drawMask, DEFAULT_TARGET } from '../lens/detector';
import { createBoxSmoother } from '../lens/smooth';
import {
  STAMP_PERANAKAN_URL,
  STREET_URL,
  STREET_W,
  STREET_H,
  PINK_HOUSE,
  HOUSE_THEN_STRETCH_URL,
  HOUSE_THEN_URL,
  HOUSE_NOW_URL,
  rasterize,
} from '../art/art';

const SPOT_ID = 'koon-seng';

function stopStream(ref) {
  if (ref.current) ref.current.getTracks().forEach((t) => t.stop());
  ref.current = null;
}

// Demo mode: an animated "printed card on a table" drawn into a canvas,
// so the same tracker runs without a camera (and anywhere you present).
function drawDemo(c, bmp, t, demoBox) {
  const ctx = c.getContext('2d');
  const W = c.width;
  const H = c.height;
  if (!W || !H) return;
  const s = t / 1000;
  ctx.fillStyle = '#CDB89C';
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = 'rgba(110,80,50,0.10)';
  ctx.lineWidth = Math.max(1, W / 300);
  for (let y = -20; y < H + 20; y += H / 18) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.bezierCurveTo(W * 0.3, y + 8, W * 0.6, y - 8, W, y + 4);
    ctx.stroke();
  }
  const houseW = Math.min(W * 0.6, H * 0.44 * (400 / 570));
  const k = houseW / 400; // px per street unit
  const pw = STREET_W * k;
  const ph = STREET_H * k;
  const hcx = (PINK_HOUSE.x0 + PINK_HOUSE.x1) / 2;
  const hcy = (PINK_HOUSE.y0 + PINK_HOUSE.y1) / 2;
  const ang = 0.035 * Math.sin(s * 0.8);
  const sc = 1 + 0.035 * Math.sin(s * 0.55);
  const cx = W / 2 + W * 0.025 * Math.sin(s * 0.9);
  const cy = H * 0.35 + H * 0.012 * Math.cos(s * 0.7);
  const m = pw * 0.025;

  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(ang);
  ctx.scale(sc, sc);
  ctx.shadowColor = 'rgba(40,25,15,0.35)';
  ctx.shadowBlur = 40;
  ctx.fillStyle = '#FFFDF8';
  ctx.fillRect(-hcx * k - m, -hcy * k - m, pw + 2 * m, ph + 2 * m);
  ctx.shadowBlur = 0;
  ctx.drawImage(bmp, -hcx * k, -hcy * k, pw, ph);
  ctx.restore();

  // Where the pink house ended up (used if the tracker cannot read pixels).
  const cos = Math.cos(ang) * sc;
  const sin = Math.sin(ang) * sc;
  const pts = [
    [PINK_HOUSE.x0, PINK_HOUSE.y0], [PINK_HOUSE.x1, PINK_HOUSE.y0],
    [PINK_HOUSE.x1, PINK_HOUSE.y1], [PINK_HOUSE.x0, PINK_HOUSE.y1],
  ].map(([x, y]) => {
    const lx = (x - hcx) * k;
    const ly = (y - hcy) * k;
    return [cx + lx * cos - ly * sin, cy + lx * sin + ly * cos];
  });
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  demoBox.current = {
    x0: Math.min(...xs) / W, x1: Math.max(...xs) / W,
    y0: Math.min(...ys) / H, y1: Math.max(...ys) / H,
  };
}

export default function Lens() {
  const stageRef = useRef(null);
  const videoRef = useRef(null);
  const demoRef = useRef(null);
  const freezeRef = useRef(null);
  const boxRef = useRef(null);
  const debugRef = useRef(null);
  const streamRef = useRef(null);
  const bmpRef = useRef(null);
  const frozenRef = useRef(false);
  const lockedRef = useRef(false);
  const lastRef = useRef(null);
  const demoBoxRef = useRef(null);
  const taintedRef = useRef(false);
  const toastTimer = useRef(0);
  const [smoother] = useState(createBoxSmoother);

  const [phase, setPhase] = useState('intro'); // intro | starting | live | error
  const [source, setSource] = useState(null); // camera | demo
  const [locked, setLocked] = useState(false);
  const [frozen, setFrozen] = useState(false);
  const [thenAmt, setThenAmt] = useState(0.9);
  const [hotspot, setHotspot] = useState(null);
  const [calibrating, setCalibrating] = useState(false);
  const [target, setTarget] = useLocalState('jcs-lens-target-v2', DEFAULT_TARGET);
  const [error, setError] = useState('');
  const [toast, setToast] = useState(null);
  const { has, collect } = usePassport();

  const spot = SPOTS[SPOT_ID];
  const next = nextEventAt(SPOT_ID);
  const nextDate = next ? fmtDate(next.date) : null;
  const debug = useMemo(() => /debug/.test(window.location.hash + window.location.search), []);
  const customColour = target.hue !== DEFAULT_TARGET.hue;

  const showToast = (msg, stamp = false) => {
    setToast({ msg, stamp, id: Date.now() });
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 2900);
  };

  // Place the AR box over the tracked area, matching the media's object-fit: cover.
  const placeBox = () => {
    const last = lastRef.current;
    const stage = stageRef.current;
    const el = boxRef.current;
    if (!last || !stage || !el) return;
    const cw = stage.clientWidth;
    const ch = stage.clientHeight;
    const scale = Math.max(cw / last.sw, ch / last.sh);
    const dw = last.sw * scale;
    const dh = last.sh * scale;
    const ox = (cw - dw) / 2;
    const oy = (ch - dh) / 2;
    const b = last.box;
    el.style.transform = `translate3d(${ox + b.x0 * dw}px, ${oy + b.y0 * dh}px, 0)`;
    el.style.width = `${(b.x1 - b.x0) * dw}px`;
    el.style.height = `${(b.y1 - b.y0) * dh}px`;
  };

  useEffect(() => () => {
    stopStream(streamRef);
    clearTimeout(toastTimer.current);
  }, []);

  // Turn the 1930s SVG into a bitmap once, so resizing it every frame is cheap.
  const [thenSrc, setThenSrc] = useState(HOUSE_THEN_STRETCH_URL);
  useEffect(() => {
    let cancelled = false;
    rasterize(HOUSE_THEN_URL, 800, 1140)
      .then((c) => {
        if (!cancelled) setThenSrc(c.toDataURL('image/png'));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    window.addEventListener('resize', placeBox);
    return () => window.removeEventListener('resize', placeBox);
  }, []);

  // Attach the camera stream once the <video> exists.
  useEffect(() => {
    if (source === 'camera' && phase === 'live' && videoRef.current && streamRef.current) {
      const v = videoRef.current;
      v.srcObject = streamRef.current;
      v.muted = true;
      v.setAttribute('playsinline', '');
      v.play().catch(() => {});
    }
  }, [source, phase]);

  // Size the demo canvas to the screen.
  useEffect(() => {
    if (source !== 'demo' || phase !== 'live') return undefined;
    const fit = () => {
      const c = demoRef.current;
      const st = stageRef.current;
      if (!c || !st) return;
      const dpr = Math.min(2, window.devicePixelRatio || 1);
      c.width = Math.round(st.clientWidth * dpr);
      c.height = Math.round(st.clientHeight * dpr);
    };
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, [source, phase]);

  // Tracking loop.
  useEffect(() => {
    if (phase !== 'live') return undefined;
    const det = createDetector(target);
    let raf = 0;
    let alive = true;
    const loop = (t) => {
      if (!alive) return;
      const isDemo = source === 'demo';
      const src = isDemo ? demoRef.current : videoRef.current;
      if (isDemo && src && bmpRef.current) drawDemo(src, bmpRef.current, t, demoBoxRef);
      if (src && !frozenRef.current) {
        const sw = isDemo ? src.width : src.videoWidth;
        const sh = isDemo ? src.height : src.videoHeight;
        if (sw && sh) {
          let r = null;
          if (!taintedRef.current) {
            try {
              r = det.process(src, sw, sh);
            } catch {
              taintedRef.current = true;
            }
          }
          if (taintedRef.current) {
            r = isDemo && demoBoxRef.current
              ? { locked: true, box: demoBoxRef.current }
              : { locked: false, box: null };
          }
          if (r.box) {
            if (r.locked && !lockedRef.current) smoother.reset();
            const box = r.locked ? smoother.filter(r.box, t) : r.box;
            lastRef.current = { box, sw, sh };
            placeBox();
          }
          if (r.locked !== lockedRef.current) {
            lockedRef.current = r.locked;
            setLocked(r.locked);
          }
          if (debug && debugRef.current && !taintedRef.current) drawMask(debugRef.current, det);
        }
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => {
      alive = false;
      cancelAnimationFrame(raf);
    };
  }, [phase, source, target, debug]);

  // First lock: stamp the passport.
  useEffect(() => {
    if (!locked) return;
    try {
      navigator.vibrate?.(14);
    } catch {
      /* not supported */
    }
    if (!has(SPOT_ID)) {
      collect(SPOT_ID);
      showToast('Stamp collected: Peranakan Houses', true);
    }
  }, [locked]); // eslint-disable-line react-hooks/exhaustive-deps

  const resetTracking = () => {
    taintedRef.current = false;
    lockedRef.current = false;
    frozenRef.current = false;
    lastRef.current = null;
    setLocked(false);
    setFrozen(false);
    setHotspot(null);
    setCalibrating(false);
  };

  const startCamera = async () => {
    resetTracking();
    setError('');
    if (!navigator.mediaDevices?.getUserMedia) {
      setError(
        window.isSecureContext
          ? 'This browser can’t open the camera. Try Safari or Chrome, or use the demo.'
          : 'The camera only works on a secure (https) link. Use the demo for now.',
      );
      setPhase('error');
      return;
    }
    setPhase('starting');
    try {
      stopStream(streamRef);
      streamRef.current = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: { ideal: 'environment' }, width: { ideal: 1280 }, height: { ideal: 720 } },
        audio: false,
      });
      setSource('camera');
      setPhase('live');
    } catch (e) {
      const msg = {
        NotAllowedError: 'Camera access was blocked. Allow the camera in your browser settings, or try the demo.',
        NotFoundError: 'No camera was found on this device. Try the demo instead.',
        NotReadableError: 'Another app is using the camera. Close it and try again, or use the demo.',
      }[e?.name];
      setError(msg || 'The camera couldn’t start. Try again, or use the demo.');
      setPhase('error');
    }
  };

  const startDemo = async () => {
    stopStream(streamRef);
    resetTracking();
    setError('');
    setPhase('starting');
    try {
      if (!bmpRef.current) bmpRef.current = await rasterize(STREET_URL, 1800, 1140);
    } catch {
      /* the demo will still show the table */
    }
    setSource('demo');
    setPhase('live');
  };

  const toggleFreeze = () => {
    if (frozenRef.current) {
      frozenRef.current = false;
      setFrozen(false);
      return;
    }
    const isDemo = source === 'demo';
    const src = isDemo ? demoRef.current : videoRef.current;
    const c = freezeRef.current;
    if (!src || !c) return;
    const sw = isDemo ? src.width : src.videoWidth;
    const sh = isDemo ? src.height : src.videoHeight;
    c.width = sw;
    c.height = sh;
    c.getContext('2d').drawImage(src, 0, 0, sw, sh);
    frozenRef.current = true;
    setFrozen(true);
  };

  const onStageClick = (e) => {
    if (!calibrating) return;
    const isDemo = source === 'demo';
    const src = isDemo ? demoRef.current : videoRef.current;
    const stage = stageRef.current;
    if (!src || !stage) return;
    const sw = isDemo ? src.width : src.videoWidth;
    const sh = isDemo ? src.height : src.videoHeight;
    const rect = stage.getBoundingClientRect();
    const scale = Math.max(rect.width / sw, rect.height / sh);
    const dw = sw * scale;
    const dh = sh * scale;
    const nx = (e.clientX - rect.left - (rect.width - dw) / 2) / dw;
    const ny = (e.clientY - rect.top - (rect.height - dh) / 2) / dh;
    try {
      const c = sampleColor(src, sw, sh, nx, ny);
      if (c.s < 0.22 || c.v < 0.22) {
        showToast('That colour is too pale or dark. Tap a strong colour.');
        return;
      }
      setTarget({ ...DEFAULT_TARGET, hue: Math.round(c.h), pad: null });
      setCalibrating(false);
      showToast('Got it. Tracking this colour now.');
    } catch {
      showToast('Couldn’t read the colour. Try again.');
    }
  };

  const showAr = locked || frozen;
  const live = phase === 'live';

  return (
    <div className="lens">
      <div className="lens-stage" ref={stageRef} onClick={onStageClick}>
        {live && source === 'camera' && <video ref={videoRef} className="lens-media" playsInline muted autoPlay />}
        {live && source === 'demo' && <canvas ref={demoRef} className="lens-media" />}
        <canvas ref={freezeRef} className="lens-media" style={{ display: frozen ? 'block' : 'none' }} />

        <div ref={boxRef} className={`ar-box ${showAr && live ? 'on' : ''}`}>
          <img className="ar-then" src={thenSrc} alt="" style={{ opacity: thenAmt }} />
          <span className="ar-sweep" />
          <span className="ar-corner tl" />
          <span className="ar-corner tr" />
          <span className="ar-corner bl" />
          <span className="ar-corner br" />
          <span className="ar-tag">{thenAmt > 0.5 ? 'c. 1930s' : 'Today'}</span>
          {HOTSPOTS.map((h, i) => (
            <button
              key={h.n}
              type="button"
              className={`ar-pin ${hotspot?.n === h.n ? 'active' : ''}`}
              style={{ left: `${h.x * 100}%`, top: `${h.y * 100}%`, '--i': i }}
              onClick={(e) => {
                e.stopPropagation();
                setHotspot(h);
              }}
              aria-label={h.title}
            >
              {h.n}
            </button>
          ))}
        </div>

        {live && !showAr && !calibrating && (
          <div className="reticle" aria-hidden="true">
            <i /><i /><i /><i />
            <span className="reticle-line" />
          </div>
        )}
        {calibrating && <div className="calib-hint"><Icon name="hand" /> Tap the pink on your card</div>}
        {debug && <canvas ref={debugRef} className="debug-mask" />}
      </div>

      <header className="lens-top">
        <button type="button" className="icon-btn dark" onClick={() => navigate('/')} aria-label="Close the Lens">
          <Icon name="close" />
        </button>
        <div className="lens-title">
          <b>Heritage Lens</b>
          <span>{source === 'demo' ? 'Demo mode' : 'Season 1 · Peranakan'}</span>
        </div>
        {live ? (
          <button
            type="button"
            className={`icon-btn dark ${calibrating ? 'on' : ''}`}
            onClick={() => setCalibrating((v) => !v)}
            aria-label="Tune the tracked colour"
          >
            <Icon name="drop" />
          </button>
        ) : (
          <span className="icon-btn-spacer" />
        )}
      </header>

      {toast && (
        <div className="toast" key={toast.id} role="status">
          {toast.stamp ? <img className="toast-stamp" src={STAMP_PERANAKAN_URL} alt="" /> : <Icon name="check" size={18} />}
          {toast.msg}
        </div>
      )}

      {(phase === 'intro' || phase === 'starting' || phase === 'error') && (
        <div className="lens-intro">
          <div className="lens-intro-card">
            <div className="intro-art">
              <img src={HOUSE_NOW_URL} alt="" />
              <span className="intro-scan" />
            </div>
            {phase === 'error' ? (
              <>
                <h2>Camera not available</h2>
                <p>{error}</p>
              </>
            ) : (
              <>
                <h2>Point at the pink house</h2>
                <p>
                  Hold your phone over the <b>Heritage Lens card</b>. When the Lens spots the pink Peranakan house,
                  you’ll see how it looked in the 1930s.
                </p>
              </>
            )}
            <div className="intro-actions">
              <button type="button" className="btn btn-primary btn-block" onClick={startCamera} disabled={phase === 'starting'}>
                <Icon name="camera" />
                {phase === 'starting' ? 'Starting…' : phase === 'error' ? 'Try the camera again' : 'Start camera'}
              </button>
              <button type="button" className="btn btn-ghost btn-block" onClick={startDemo} disabled={phase === 'starting'}>
                <Icon name="image" />
                No card? Try the demo
              </button>
            </div>
            <p className="intro-note">
              <Icon name="info" size={16} />
              On Koon Seng Road, scan the Lens marker from across the street. These are people’s homes.
            </p>
            <button type="button" className="link small" onClick={() => navigate('/print')}>
              <Icon name="printer" size={16} /> Print the Heritage Lens card
            </button>
          </div>
        </div>
      )}

      {live && (
        <div className={`lens-sheet ${showAr ? 'found' : ''}`}>
          {showAr ? (
            <div className="sheet-body" key="found">
              <div className="sheet-head">
                <div>
                  <span className="chip chip-pink"><Icon name="sparkle" size={14} /> Spot found</span>
                  <h3>{spot.name}</h3>
                  <p>{spot.street} · {spot.era}</p>
                </div>
                <button type="button" className="icon-btn" onClick={toggleFreeze} aria-label={frozen ? 'Go back to live view' : 'Hold this view'}>
                  <Icon name={frozen ? 'play' : 'pause'} />
                </button>
              </div>

              {hotspot ? (
                <div className="hotspot-card" key={hotspot.n}>
                  <span className="num">{hotspot.n}</span>
                  <div>
                    <b>{hotspot.title}</b>
                    <p>{hotspot.text}</p>
                  </div>
                  <button type="button" className="icon-btn small" onClick={() => setHotspot(null)} aria-label="Close">
                    <Icon name="close" size={16} />
                  </button>
                </div>
              ) : (
                <p className="sheet-hint" key="hint">Tap a numbered pin to see what that detail means{frozen ? '' : '. Pause to hold the view'}.</p>
              )}

              <label className="then-slider">
                <span>Today</span>
                <input
                  type="range"
                  min="0"
                  max="100"
                  value={Math.round(thenAmt * 100)}
                  onChange={(e) => setThenAmt(Number(e.target.value) / 100)}
                  aria-label="Blend between today and the 1930s"
                />
                <span>1930s</span>
              </label>

              <div className="sheet-actions">
                <button type="button" className="btn btn-ghost" onClick={() => navigate(`/spot/${SPOT_ID}`)}>
                  <Icon name="book" /> Story
                </button>
                {next && (
                  <button type="button" className="btn btn-primary grow" onClick={() => navigate(`/event/${next.id}`)}>
                    <Icon name="calendar" />
                    <span className="btn-two-line">
                      <small>Happening here · {nextDate.dow} {nextDate.day} {nextDate.mon}</small>
                      {next.title}
                    </span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="sheet-body" key="scan">
              <p className="scan-hint">
                {calibrating
                  ? 'Tap the colour you want the Lens to follow.'
                  : 'Looking for the pink Peranakan house… fill about a third of the screen with it.'}
              </p>
              <div className="sheet-actions">
                {source === 'camera' ? (
                  <button type="button" className="btn btn-ghost grow" onClick={startDemo}>
                    <Icon name="image" /> Try the demo
                  </button>
                ) : (
                  <button type="button" className="btn btn-ghost grow" onClick={startCamera}>
                    <Icon name="camera" /> Use my camera
                  </button>
                )}
                {customColour && (
                  <button type="button" className="btn btn-ghost" onClick={() => { setTarget(DEFAULT_TARGET); showToast('Back to the default pink.'); }}>
                    <Icon name="refresh" /> Reset colour
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
