import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { SEASONS, SPOTS, NEXT_SEASON_EVENTS } from '../content';
import { AZULEJO_URL } from '../art/art';
import { navigate } from '../router';

export default function SeasonTeaser({ id = 'eurasian' }) {
  const season = SEASONS[id] || SEASONS.eurasian;
  const spot = Object.values(SPOTS).find((s) => s.season === season.id);

  return (
    <div className="screen">
      <TopBar title="Next season" />
      <section className="teaser-hero" style={{ backgroundImage: `url("${AZULEJO_URL}")` }}>
        <div className="teaser-inner">
          <span className="chip chip-blue">Season {season.number} · {season.dates}</span>
          <h1>{season.name}</h1>
          <p>{season.tagline}</p>
        </div>
      </section>

      <section className="section">
        <div className="callout soft">
          <Icon name="refresh" />
          <div>
            <b>Same streets, a new story every season</b>
            <p>Every few months the app turns to a different community. The Lens, events and passport stamps all change to match.</p>
          </div>
        </div>
      </section>

      {spot && (
        <section className="section">
          <h2>New in the Lens</h2>
          <div className="locked-spot">
            <div className="spot-thumb azulejo"><img src={AZULEJO_URL} alt="" /></div>
            <div>
              <b>{spot.name}</b>
              <span><Icon name="pin" size={14} />{spot.street} · {spot.area}</span>
              <p>{spot.summary}</p>
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <h2>Coming events</h2>
        <div className="stack">
          {NEXT_SEASON_EVENTS.map((e) => (
            <div className="event-card locked" key={e.title}>
              <div className="date-block kind-next"><Icon name="lock" size={18} /></div>
              <div className="event-body">
                <span className="tag kind-next">{e.kind}</span>
                <h3>{e.title}</h3>
                <p><Icon name="calendar" size={14} />{e.when}</p>
              </div>
            </div>
          ))}
        </div>
        <p className="notice"><Icon name="info" size={16} /> Preview screen. Season 2 opens in March 2027.</p>
      </section>

      <section className="section">
        <button type="button" className="btn btn-ghost btn-block" onClick={() => navigate('/')}>
          Back to the Peranakan Season
        </button>
      </section>
    </div>
  );
}
