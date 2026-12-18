import Icon from '../components/Icon';
import { EventCard, TopBar } from '../components/Common';
import { EVENTS, SEASONS, CURRENT_SEASON, todayISO, upcoming } from '../content';
import { navigate } from '../router';
import { t, langInfo } from '../i18n';

// Month headings follow the reader's language ("December 2026", "2026年12月", ...).
const monthYear = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(langInfo().htmlLang, { month: 'long', year: 'numeric' });

export default function Events() {
  const season = SEASONS[CURRENT_SEASON];
  const next = SEASONS.eurasian;
  const today = todayISO();
  const nextId = upcoming()[0]?.id;
  const groups = [];
  for (const e of EVENTS) {
    const key = e.date.slice(0, 7);
    let g = groups.find((x) => x.key === key);
    if (!g) {
      g = { key, label: monthYear(e.date), items: [] };
      groups.push(g);
    }
    g.items.push(e);
  }

  return (
    <div className="screen">
      <TopBar title={t('nav.events')} settings />
      <section className="section page-intro">
        <span className="chip chip-gold">{t('events.seasonChip', { number: season.number, name: season.name })}</span>
        <h1>{t('events.title')}</h1>
        <p>{t('events.intro')}</p>
        <div className="notice"><Icon name="info" size={16} /> {t('events.sample')}</div>
      </section>

      {groups.map((g) => (
        <section className="section" key={g.key}>
          <h2 className="month">{g.label}</h2>
          <div className="stack">
            {g.items.map((e) => (
              <div key={e.id} className={e.date < today ? 'past' : ''}>
                <EventCard event={e} data-tour={e.id === nextId ? 'event' : undefined} />
              </div>
            ))}
          </div>
        </section>
      ))}

      <section className="section">
        <button type="button" className="next-mini" onClick={() => navigate('/season/eurasian')}>
          <Icon name="calendar" />
          <span>{t('events.nextSeason', { date: monthYear('2027-03-01'), season: next.name })}</span>
          <Icon name="right" className="chev" />
        </button>
      </section>
    </div>
  );
}
