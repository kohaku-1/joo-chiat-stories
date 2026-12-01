import Icon from '../components/Icon';
import { EventCard, TopBar } from '../components/Common';
import { EVENTS, SEASONS, CURRENT_SEASON, fmtDate, todayISO } from '../content';
import { navigate } from '../router';

export default function Events() {
  const season = SEASONS[CURRENT_SEASON];
  const today = todayISO();
  const groups = [];
  for (const e of EVENTS) {
    const label = fmtDate(e.date).monthYear;
    let g = groups.find((x) => x.label === label);
    if (!g) {
      g = { label, items: [] };
      groups.push(g);
    }
    g.items.push(e);
  }

  return (
    <div className="screen">
      <TopBar title="Events" />
      <section className="section page-intro">
        <span className="chip chip-gold">Season {season.number} · {season.name}</span>
        <h1>Every other Saturday</h1>
        <p>Hands-on activities run with the people of Katong-Joo Chiat, at the same spots you scan in the Lens.</p>
        <div className="notice"><Icon name="info" size={16} /> Sample events for this prototype</div>
      </section>

      {groups.map((g) => (
        <section className="section" key={g.label}>
          <h2 className="month">{g.label}</h2>
          <div className="stack">
            {g.items.map((e) => (
              <div key={e.id} className={e.date < today ? 'past' : ''}>
                <EventCard event={e} />
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="section">
        <button type="button" className="next-mini" onClick={() => navigate('/season/eurasian')}>
          <Icon name="calendar" />
          <span>From March 2027, the Eurasian Season brings new events.</span>
          <Icon name="right" className="chev" />
        </button>
      </section>
    </div>
  );
}
