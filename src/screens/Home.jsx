import Icon from '../components/Icon';
import { EventCard, SpotCard } from '../components/Common';
import { navigate } from '../router';
import { SEASONS, CURRENT_SEASON, SPOTS, upcoming } from '../content';
import { STREET_URL, AZULEJO_URL, LOGO_URL, STAMP_PERANAKAN_URL } from '../art/art';
import { usePassport } from '../store';

const STEPS = [
  ['scan', 'Scan', 'Point the Lens at a heritage spot'],
  ['book', 'Discover', 'See how it looked and hear its stories'],
  ['calendar', 'Join', 'Go to the event happening right there'],
];

export default function Home() {
  const season = SEASONS[CURRENT_SEASON];
  const nextSeason = SEASONS.eurasian;
  const { stamps } = usePassport();
  const count = Object.keys(stamps).length;
  const events = upcoming().slice(0, 2);

  return (
    <div className="screen home">
      <header className="topbar">
        <div className="brand">
          <img src={LOGO_URL} alt="" />
          <span>Joo Chiat Stories</span>
        </div>
        <button type="button" className="icon-btn" onClick={() => navigate('/share')} aria-label="Show a QR code to share the app">
          <Icon name="qr" />
        </button>
      </header>

      <section className="hero">
        <div className="hero-top">
          <span className="chip chip-gold">Now · Season {season.number}</span>
          <span className="hero-dates">{season.dates}</span>
        </div>
        <h1>{season.name}</h1>
        <p>{season.tagline}</p>
        <div className="hero-art">
          <img src={STREET_URL} alt="Illustration of colourful Peranakan terrace houses" />
        </div>
        <button type="button" className="btn btn-primary btn-block btn-lg" onClick={() => navigate('/lens')}>
          <Icon name="scan" /> Open Heritage Lens
        </button>
      </section>

      <section className="steps">
        {STEPS.map(([icon, title, text], i) => (
          <div className="step" key={title}>
            <div className="step-icon"><Icon name={icon} /></div>
            <b>{i + 1}. {title}</b>
            <span>{text}</span>
          </div>
        ))}
      </section>

      <section className="section">
        <div className="section-head"><h2>Spots in the Lens</h2></div>
        <div className="stack">
          {Object.values(SPOTS).map((s) => (
            <SpotCard key={s.id} spot={s} scanned={Boolean(stamps[s.id])} />
          ))}
        </div>
      </section>

      <section className="section">
        <div className="section-head">
          <h2>Coming up</h2>
          <button type="button" className="link" onClick={() => navigate('/events')}>
            All events <Icon name="right" size={16} />
          </button>
        </div>
        <p className="section-sub">Every other Saturday, at the spots in the Lens.</p>
        <div className="stack">
          {events.map((e) => <EventCard key={e.id} event={e} />)}
        </div>
      </section>

      <section className="section">
        <button type="button" className="passport-mini" onClick={() => navigate('/passport')}>
          <img src={STAMP_PERANAKAN_URL} alt="" className={count ? '' : 'faded'} />
          <div>
            <b>Heritage Passport</b>
            <span>{count ? `${count} of 2 stamps collected` : 'Scan a spot to collect your first stamp'}</span>
          </div>
          <Icon name="right" className="chev" />
        </button>
      </section>

      <section className="section">
        <button
          type="button"
          className="next-season"
          style={{ backgroundImage: `url("${AZULEJO_URL}")` }}
          onClick={() => navigate('/season/eurasian')}
        >
          <div className="next-season-inner">
            <span className="chip chip-blue">Next · Season 2 · {nextSeason.dates}</span>
            <h3>{nextSeason.name}</h3>
            <p>{nextSeason.tagline}</p>
            <span className="link">Preview the next season <Icon name="right" size={16} /></span>
          </div>
        </button>
      </section>

      <footer className="foot">
        A prototype by Team High5 for PROID × URA Identity Nodes. Illustrations and events are samples for demonstration.
      </footer>
    </div>
  );
}
