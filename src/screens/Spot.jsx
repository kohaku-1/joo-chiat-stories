import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { TopBar, EventCard } from '../components/Common';
import { navigate } from '../router';
import { SPOTS, HOTSPOTS, STORY, SOURCES, nextEventAt } from '../content';
import { HOUSE_NOW_URL, HOUSE_THEN_URL } from '../art/art';
import { usePassport } from '../store';
import SeasonTeaser from './SeasonTeaser';

const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - (-2 * t + 2) ** 3 / 2);

function ThenNow() {
  const [v, setV] = useState(50);
  const raf = useRef(0);

  // One gentle nudge on arrival so people see the image can be dragged.
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const keys = [50, 30, 68, 50];
    const seg = 520;
    let start = 0;
    const tick = (t) => {
      if (!start) start = t + 450;
      const e = t - start;
      if (e >= 0) {
        const i = Math.min(keys.length - 2, Math.floor(e / seg));
        const p = Math.min(1, (e - i * seg) / seg);
        setV(keys[i] + (keys[i + 1] - keys[i]) * easeInOut(p));
        if (e >= seg * (keys.length - 1)) return;
      }
      raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf.current);
  }, []);

  const stopHint = () => cancelAnimationFrame(raf.current);

  return (
    <div className="thennow" onPointerDown={stopHint}>
      <img src={HOUSE_NOW_URL} alt="Illustration of a Peranakan terrace house today" />
      <img
        src={HOUSE_THEN_URL}
        alt="The same house imagined in the 1930s"
        style={{ clipPath: `inset(0 ${100 - v}% 0 0)` }}
      />
      <div className="thennow-handle" style={{ left: `${v}%` }}><span><Icon name="left" size={14} /><Icon name="right" size={14} /></span></div>
      <span className="thennow-label l">1930s</span>
      <span className="thennow-label r">Today</span>
      <input
        type="range"
        min="0"
        max="100"
        value={v}
        onChange={(e) => {
          stopHint();
          setV(Number(e.target.value));
        }}
        aria-label="Drag to compare the 1930s with today"
      />
    </div>
  );
}

export default function Spot({ id }) {
  const spot = SPOTS[id];
  const { has } = usePassport();
  if (!spot) return <SeasonTeaser id="eurasian" />;
  if (spot.status !== 'live') return <SeasonTeaser id={spot.season} />;
  const next = nextEventAt(spot.id);
  const scanned = has(spot.id);

  return (
    <div className="screen">
      <TopBar title="Stories" />

      <section className="spot-hero">
        <ThenNow />
      </section>

      <section className="section spot-intro">
        <span className="chip chip-pink">Season 1 · Peranakan</span>
        <h1>{spot.name}</h1>
        <p className="meta"><Icon name="pin" size={16} />{spot.street} ({spot.area.replace(/^Off/, 'off')}) · {spot.era}</p>
        <p>{spot.summary}</p>
        <button type="button" className={`btn btn-block ${scanned ? 'btn-ghost' : 'btn-primary'}`} onClick={() => navigate('/lens')}>
          <Icon name={scanned ? 'check' : 'scan'} />
          {scanned ? 'Scanned · open the Lens again' : 'See five eras with the Lens'}
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={() => navigate('/lens?mode=walk')}>
          <Icon name="street" /> Walk the street through five eras
        </button>
      </section>

      <section className="section">
        <div className="callout">
          <Icon name="heart" />
          <div>
            <b>These are homes</b>
            <p>Admire them from across the road, keep your voice low, and never step past a pintu pagar for a photo.</p>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Reading the facade</h2>
        <ol className="feature-list">
          {HOTSPOTS.map((h) => (
            <li key={h.n}>
              <span className="num">{h.n}</span>
              <div>
                <b>{h.title}</b>
                <p>{h.text}</p>
              </div>
            </li>
          ))}
        </ol>
      </section>

      {STORY.map((c) => (
        <section className="section story" key={c.title}>
          <h2>{c.title}</h2>
          {c.body.map((p) => <p key={p.slice(0, 20)}>{p}</p>)}
        </section>
      ))}

      {next && (
        <section className="section">
          <h2>Happening here</h2>
          <EventCard event={next} />
        </section>
      )}

      <section className="section">
        <div className="voices">
          <Icon name="users" />
          <div>
            <b>Voices of Joo Chiat</b>
            <p>Each season, residents and shop owners co-write a chapter here: their memories, recipes and family stories, in their own words.</p>
          </div>
        </div>
      </section>

      <section className="section sources">
        <h3>Sources</h3>
        <ul>
          {SOURCES.map((s) => <li key={s}>{s}</li>)}
          <li>Illustrations drawn for this prototype; the 1930s view is an artist’s impression.</li>
        </ul>
      </section>
    </div>
  );
}
