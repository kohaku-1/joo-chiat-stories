// Walk-in view of a Peranakan family home, opened from a front door in the
// Heritage Lens. Full-screen overlay; the 3D house loads on demand.
import { useCallback, useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { t } from '../i18n';
import './inside.css';

// A tip per room (keys into the ui dictionary, read at render).
const TIPS = {
  entrance: 'inside.tip.entrance',
  hall: 'inside.tip.hall',
  airwell: 'inside.tip.airwell',
};
const reduceMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches;

export default function InsideView({ onClose }) {
  const stageRef = useRef(null);
  const apiRef = useRef(null);
  const backRef = useRef(null);
  const roomsRef = useRef(null);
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

  // Long room names (Tamil, big text) can overflow the room bar: keep the current room in view.
  useEffect(() => {
    const nav = roomsRef.current;
    const on = nav?.querySelector('.on');
    if (!on || nav.scrollWidth <= nav.clientWidth) return;
    const left = on.offsetLeft - (nav.clientWidth - on.offsetWidth) / 2;
    nav.scrollTo({ left, behavior: reduceMotion() ? 'auto' : 'smooth' });
  }, [room, data.rooms.length]);

  const go = (id) => {
    setSel(null);
    setAtDoor(id === 'entrance');
    setRoom(id);
    apiRef.current?.goTo(id);
  };

  const here = data.hotspots.filter((h) => h.room === room);

  return (
    <div className={`inside${closing ? ' closing' : ''}`} role="dialog" aria-modal="true" aria-label={t('inside.dialog')}>
      <div className="inside-stage" ref={stageRef} />

      <header className="inside-top">
        <button type="button" ref={backRef} className="inside-back" onClick={close}>
          <Icon name="left" size={20} />
          <span>{t('inside.back')}</span>
        </button>
        <p className="inside-label">
          <span className="inside-label-long">{t('inside.label')}</span>
          <span className="inside-label-short" aria-hidden="true">
            {t('inside.labelShort')}
          </span>
        </p>
        {/* Re-keyed per room so the tip shows again for a few seconds. Sits
            under the label, clear of the floor arrows and the family. */}
        {state === 'ready' && !sel && TIPS[room] && (room !== 'entrance' || atDoor) && (
          <p className="inside-hint" key={room}>
            <span>{t(TIPS[room])}</span>
          </p>
        )}
      </header>

      {state === 'loading' && (
        <p className="inside-status" role="status">
          {t('inside.stepping')}
        </p>
      )}
      {state === 'error' && (
        <p className="inside-status" role="alert">
          {t('inside.error')}
        </p>
      )}

      {/* Keyboard and screen reader route to the same captions as the dots. */}
      <ul className="inside-sr" aria-label={t('inside.things')}>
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
            <small>{t('common.source', { source: sel.source })}</small>
          </div>
          <button type="button" className="icon-btn small" onClick={() => setSel(null)} aria-label={t('common.close')}>
            <Icon name="close" size={18} />
          </button>
        </div>
      )}

      {data.rooms.length > 0 && (
        <nav className="inside-rooms" ref={roomsRef} aria-label={t('inside.rooms')}>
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
