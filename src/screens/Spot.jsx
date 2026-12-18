import { useEffect, useRef, useState } from 'react';
import Icon from '../components/Icon';
import { TopBar, EventCard } from '../components/Common';
import { navigate } from '../router';
import { SPOTS, SEASONS, HOTSPOTS, STORY, SOURCES, nextEventAt } from '../content';
import { HOUSE_NOW_URL, HOUSE_THEN_URL } from '../art/art';
import { usePassport } from '../store';
import SeasonTeaser from './SeasonTeaser';
import { t, getLang } from '../i18n';

// The area sits in brackets mid-line, so en and ms ("Off …", "Berhampiran …") start it lower case;
// the other scripts have no case. zh uses full-width brackets via spot.meta.
const midLine = (s) => (['en', 'ms'].includes(getLang()) ? s.charAt(0).toLowerCase() + s.slice(1) : s);

const easeInOut = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);

function ThenNow() {
  const [v, setV] = useState(50);
  const raf = useRef(0);

  // One gentle nudge on arrival so people see the image can be dragged.
  useEffect(() => {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return undefined;
    const keys = [50, 30, 68, 50];
    const seg = 520;
    let start = 0;
    const tick = (now) => {
      if (!start) start = now + 450;
      const e = now - start;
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
    <div className="thennow" data-tour="then-now" onPointerDown={stopHint}>
      <img src={HOUSE_NOW_URL} alt={t('stories.nowAlt')} />
      <img
        src={HOUSE_THEN_URL}
        alt={t('stories.thenAlt')}
        style={{ clipPath: `inset(0 ${100 - v}% 0 0)` }}
      />
      <div className="thennow-handle" style={{ left: `${v}%` }}><span><Icon name="left" size={14} /><Icon name="right" size={14} /></span></div>
      <span className="thennow-label l">{t('stories.then')}</span>
      <span className="thennow-label r">{t('stories.today')}</span>
      <input
        type="range"
        min="0"
        max="100"
        value={v}
        onChange={(e) => {
          stopHint();
          setV(Number(e.target.value));
        }}
        aria-label={t('stories.compare')}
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
      <TopBar title={t('nav.stories')} settings />

      <section className="spot-hero">
        <ThenNow />
      </section>

      <section className="section spot-intro">
        <span className="chip chip-pink">{t('stories.seasonChip', { number: SEASONS[spot.season].number })}</span>
        <h1>{spot.name}</h1>
        <p className="meta"><Icon name="pin" size={16} />{t('spot.meta', { street: spot.street, area: midLine(spot.area), era: spot.era })}</p>
        <p>{spot.summary}</p>
        <button type="button" className={`btn btn-block ${scanned ? 'btn-ghost' : 'btn-primary'}`} onClick={() => navigate('/lens')}>
          <Icon name={scanned ? 'check' : 'scan'} />
          {scanned ? t('stories.scannedAgain') : t('stories.seeEras')}
        </button>
        <button type="button" className="btn btn-ghost btn-block" onClick={() => navigate('/lens?mode=walk')}>
          <Icon name="street" /> {t('stories.walk')}
        </button>
      </section>

      <section className="section">
        <div className="callout">
          <Icon name="heart" />
          <div>
            <b>{t('stories.homes.title')}</b>
            <p>{t('stories.homes.text')}</p>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>{t('stories.facade')}</h2>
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
          <h2>{t('stories.happeningHere')}</h2>
          <EventCard event={next} />
        </section>
      )}

      <section className="section">
        <div className="voices">
          <Icon name="users" />
          <div>
            <b>{t('stories.voices.title')}</b>
            <p>{t('stories.voices.text')}</p>
          </div>
        </div>
      </section>

      <section className="section sources">
        <h3>{t('stories.sources')}</h3>
        <ul>
          {SOURCES.map((s) => <li key={s}>{s}</li>)}
          <li>{t('stories.artNote')}</li>
        </ul>
      </section>
    </div>
  );
}
