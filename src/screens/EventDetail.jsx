import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { SPOTS, slug } from '../content';
import AddToCalendar from '../components/AddToCalendar';
import { useEvents } from '../calendar/useEvents';
import { HOUSE_NOW_URL, BADGE_URL, BADGE_LOCKED_URL } from '../art/art';
import { navigate } from '../router';
import { liveTotal, useBadges, useCounters, useLocalState } from '../store';
import { t, langInfo } from '../i18n';
import './event.css';

const fullDate = (iso) =>
  new Date(`${iso}T00:00:00`).toLocaleDateString(langInfo().htmlLang, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });

export default function EventDetail({ id }) {
  const e = useEvents().find((x) => x.id === id);
  const [interested, setInterested] = useLocalState('jcs-interested', {});
  const badges = useBadges();
  const stats = useCounters();
  if (!e) {
    return (
      <div className="screen">
        <TopBar title={t('eventDetail.title')} back="/events" settings />
        <section className="section"><p>{t('eventDetail.notFound')}</p></section>
      </div>
    );
  }
  const spot = SPOTS[e.spot];
  const on = Boolean(interested[e.id]);

  return (
    <div className="screen has-cta">
      <TopBar title={t('eventDetail.title')} back="/events" settings />

      <section className={`event-hero kind-${slug(e.kindId || e.kind)}`}>
        {/* The "Sample" label sits with the event, which leaves the header room for the language and text-size buttons. */}
        <div className="event-hero-tags">
          <span className="tag light">{e.kind}</span>
          <span className="sample-badge">{t('common.sample')}</span>
        </div>
        <h1>{e.title}</h1>
        <p>{e.blurb}</p>
      </section>

      <section className="section facts">
        <div><Icon name="calendar" /><span>{fullDate(e.date)}</span></div>
        <div><Icon name="clock" /><span>{e.time}</span></div>
        <div><Icon name="pin" /><span>{e.place}</span></div>
        <div><Icon name="users" /><span>{t('eventDetail.host', { host: e.host })}</span></div>
        <div><Icon name="ticket" /><span>{e.price}{e.capacity ? ` · ${t('eventDetail.places', { count: e.capacity })}` : ''}</span></div>
        {stats && (
          <div>
            <Icon name="heart" />
            <span>
              {t('eventDetail.interestCount', { count: liveTotal(stats, `interest.${e.id}`, on) })}
              {e.badge ? ` · ${t('eventDetail.checkedIn', { count: liveTotal(stats, `checkin.${e.badge}`, badges.has(e.badge)) })}` : ''}
            </span>
          </div>
        )}
      </section>

      <section className="section">
        <AddToCalendar event={e} />
      </section>

      {e.doList.length > 0 && (
        <section className="section">
          <h2>{t('eventDetail.whatYoullDo')}</h2>
          <ul className="do-list">
            {e.doList.map((x) => (
              <li key={x}><Icon name="check" size={18} />{x}</li>
            ))}
          </ul>
        </section>
      )}

      {e.offer && (
        <section className="section">
          <div className="offer-box">
            <Icon name="tag" />
            <div>
              <b>{t('eventDetail.offer')}</b>
              <p>{e.offer}</p>
            </div>
          </div>
        </section>
      )}

      {e.badge && (
        <section className="section">
          <div className="badge-callout">
            <img src={badges.has(e.badge) ? BADGE_URL : BADGE_LOCKED_URL} alt="" />
            <div>
              <b>{badges.has(e.badge) ? t('eventDetail.badgeGot') : t('eventDetail.badgeCollect')}</b>
              <p>{badges.has(e.badge) ? t('eventDetail.badgeGotText') : t('eventDetail.badgeHow')}</p>
              <button type="button" className="link small" onClick={() => navigate(`/checkin-qr/${e.badge}`)}>
                {t('eventDetail.hostQr')} <Icon name="right" size={14} />
              </button>
            </div>
          </div>
        </section>
      )}

      {spot && (
        <section className="section">
          <h2>{t('eventDetail.where')}</h2>
          <button type="button" className="spot-link" onClick={() => navigate(`/spot/${spot.id}`)}>
            <img src={HOUSE_NOW_URL} alt="" />
            <div>
              <b>{spot.name}</b>
              <span>{spot.street} · {t('eventDetail.readStory')}</span>
            </div>
            <Icon name="right" className="chev" />
          </button>
        </section>
      )}

      <div className="sticky-cta">
        <button
          type="button"
          className={`btn btn-block btn-lg ${on ? 'btn-ghost' : 'btn-primary'}`}
          onClick={() => setInterested((s) => ({ ...s, [e.id]: !s[e.id] }))}
        >
          <span className="pop" key={on ? 'on' : 'off'}><Icon name={on ? 'check' : 'heart'} /></span>
          {on ? t('eventDetail.interestedOn') : t('eventDetail.interested')}
        </button>
      </div>
    </div>
  );
}
