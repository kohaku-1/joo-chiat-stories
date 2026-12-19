import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import EventCalendar from '../components/EventCalendar';
import AddToCalendar from '../components/AddToCalendar';
import { useEvents } from '../calendar/useEvents';
import { SEASONS, CURRENT_SEASON } from '../content';
import { navigate } from '../router';
import { t, langInfo } from '../i18n';

// Month headings follow the reader's language ("December 2026", "2026年12月", ...).
const monthYear = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(langInfo().htmlLang, { month: 'long', year: 'numeric' });

export default function Events() {
  const season = SEASONS[CURRENT_SEASON];
  const next = SEASONS.eurasian;
  const events = useEvents();
  return (
    <div className="screen">
      <TopBar title={t('nav.events')} settings />
      <section className="section page-intro">
        <span className="chip chip-gold">{t('events.seasonChip', { number: season.number, name: season.name })}</span>
        <h1>{t('events.title')}</h1>
        <p>{t('events.intro')}</p>
      </section>

      <section className="section">
        <EventCalendar events={events} data-tour="event" />
        <div className="season-add">
          <AddToCalendar />
        </div>
      </section>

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
