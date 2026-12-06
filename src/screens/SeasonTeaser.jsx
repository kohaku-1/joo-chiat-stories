import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { SEASONS, SPOTS, NEXT_SEASON_EVENTS } from '../content';
import { AZULEJO_URL } from '../art/art';
import { navigate } from '../router';
import { t, langInfo } from '../i18n';

const monthYear = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(langInfo().htmlLang, { month: 'long', year: 'numeric' });

export default function SeasonTeaser({ id = 'eurasian' }) {
  const season = SEASONS[id] || SEASONS.eurasian;
  const spot = Object.values(SPOTS).find((s) => s.season === season.id);

  return (
    <div className="screen">
      <TopBar title={t('common.nextSeason')} settings />
      <section className="teaser-hero" style={{ backgroundImage: `url("${AZULEJO_URL}")` }}>
        <div className="teaser-inner">
          <span className="chip chip-blue">{t('teaser.chip', { number: season.number, dates: season.dates })}</span>
          <h1>{season.name}</h1>
          <p>{season.tagline}</p>
        </div>
      </section>

      <section className="section">
        <div className="callout soft">
          <Icon name="refresh" />
          <div>
            <b>{t('teaser.sameTitle')}</b>
            <p>{t('teaser.sameText')}</p>
          </div>
        </div>
      </section>

      {spot && (
        <section className="section">
          <h2>{t('teaser.newInLens')}</h2>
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
        <h2>{t('teaser.comingEvents')}</h2>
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
        <p className="notice"><Icon name="info" size={16} /> {t('teaser.preview', { number: SEASONS.eurasian.number, date: monthYear('2027-03-01') })}</p>
      </section>

      <section className="section">
        <button type="button" className="btn btn-ghost btn-block" onClick={() => navigate('/')}>
          {t('teaser.back', { season: SEASONS.peranakan.name })}
        </button>
      </section>
    </div>
  );
}
