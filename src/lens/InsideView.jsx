// Walk-in view of a Peranakan family home, opened from a front door in the
// Heritage Lens. Full-screen overlay; the 3D house loads on demand.
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import './inside.css';

const LABEL = 'A typical Peranakan family home of the early 1900s, based on museum collections.';
const LABEL_SHORT = 'A typical Peranakan home of the early 1900s';
const TIPS = {
  entrance: "This is the pintu pagar, the half door. Tap it to go in.",
  hall: 'Drag to look around. Tap the glowing dots or the family.',
  airwell: 'Look up through the air well and tap the sky to make it rain.',
};
const reduceMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function InsideView({ onClose }) {
  const stageRef = useRef(null);
  const apiRef = useRef(null);
  const backRef = useRef(null);
  const [data, setData] = useState({ rooms: [], hotspots: [] });
  const [room, setRoom] = useState('entrance');
  const [sel, setSel] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | error
  const [closing, setClosing] = useState(false);
  // The view walks in through the entrance by itself; its tip only shows
  // when the visitor goes back there.
  const [atDoor, setAtDoor] = useState(false);
  const closingRef = useRef(false);
  const selRef = useRef(null);
  useEffect(() => {
    selRef.current = sel;
    // Keep the view still while a caption is open.
    apiRef.current?.hold(!!sel);
  }, [sel]);

  const close = useCallback(() => {
    if (closingRef.current) return;
    closingRef.current = true;
    setClosing(true);
    setTimeout(() => onClose?.(), reduceMotion() ? 0 : 250);
  }, [onClose]);

  useEffect(() => {
    // A fresh canvas per mount: StrictMode mounts twice and each visit gets
    // its own WebGL context, which interior.dispose() releases.
    const stage = stageRef.current;
    const canvas = document.createElement('canvas');
    canvas.className = 'inside-canvas';
    canvas.setAttribute('aria-hidden', 'true');
    stage.appendChild(canvas);
    let dead = false;
    let api = null;
    import('../world/interior.js')
      .then(async (m) => {
        if (dead) return;
        setData({ rooms: m.ROOMS, hotspots: m.HOTSPOTS });
        api = await m.createInterior({
          canvas,
          container: stage,
          onSelect: (h) => !dead && setSel(h),
          onRoom: (id) => !dead && setRoom(id),
        });
        if (dead) return api.dispose();
        apiRef.current = api;
        api.start();
        setState('ready');
      })
      .catch((err) => {
        console.error(err);
        if (!dead) setState('error');
      });
    return () => {
      dead = true;
      api?.dispose();
      apiRef.current = null;
      canvas.remove();
    };
  }, []);

  useEffect(() => {
    backRef.current?.focus({ preventScroll: true });
  }, []);

  // Escape closes the caption first, then the view.
  useEffect(() => {
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (selRef.current) setSel(null);
      else close();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [close]);

  const go = (id) => {
    setSel(null);
    setAtDoor(id === 'entrance');
    setRoom(id);
    apiRef.current?.goTo(id);
  };

  const here = data.hotspots.filter((h) => h.room === room);

  return (
    <div className={`inside${closing ? ' closing' : ''}`} role="dialog" aria-modal="true" aria-label="Inside a Peranakan family home">
      <div className="inside-stage" ref={stageRef} />

      <header className="inside-top">
        <button type="button" ref={backRef} className="inside-back" onClick={close}>
          <Icon name="left" size={20} />
          <span>Back to the street</span>
        </button>
        <p className="inside-label">
          <span className="inside-label-long">{LABEL}</span>
          <span className="inside-label-short" aria-hidden="true">
            {LABEL_SHORT}
          </span>
        </p>
        {/* Re-keyed per room so the tip shows again for a few seconds. Sits
            under the label, clear of the floor arrows and the family. */}
        {state === 'ready' && !sel && TIPS[room] && (room !== 'entrance' || atDoor) && (
          <p className="inside-hint" key={room}>
            <span>{TIPS[room]}</span>
          </p>
        )}
      </header>

      {state === 'loading' && (
        <p className="inside-status" role="status">
          Stepping inside...
        </p>
      )}
      {state === 'error' && (
        <p className="inside-status" role="alert">
          The house could not load on this device.
        </p>
      )}

      {/* Keyboard and screen reader route to the same captions as the dots. */}
      <ul className="inside-sr" aria-label="Things to see in this room">
        {here.map((h) => (
          <li key={h.id}>
            <button type="button" onClick={() => setSel(h)}>
              {h.title}
            </button>
          </li>
        ))}
      </ul>

      {sel && (
        <div className="inside-card" role="dialog" aria-label={sel.title} key={sel.id + (sel.who || '')}>
          <div>
            {sel.who && <span className="inside-who">{sel.who}</span>}
            <b>{sel.title}</b>
            <p>{sel.text}</p>
            <small>Source: {sel.source}</small>
          </div>
          <button type="button" className="icon-btn small" onClick={() => setSel(null)} aria-label="Close">
            <Icon name="close" size={18} />
          </button>
        </div>
      )}

      {data.rooms.length > 0 && (
        <nav className="inside-rooms" aria-label="Rooms">
          {data.rooms.map((r) => (
            <button type="button" key={r.id} className={r.id === room ? 'on' : ''} aria-current={r.id === room ? 'location' : undefined} onClick={() => go(r.id)}>
              {r.label}
            </button>
          ))}
        </nav>
      )}
    </div>
  );
}
