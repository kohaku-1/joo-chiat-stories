import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { EVENTS, SPOTS, fmtDate, slug } from '../content';
import { HOUSE_NOW_URL, BADGE_URL, BADGE_LOCKED_URL } from '../art/art';
import { navigate } from '../router';
import { useBadges, useLocalState } from '../store';

export default function EventDetail({ id }) {
  const e = EVENTS.find((x) => x.id === id);
  const [interested, setInterested] = useLocalState('jcs-interested', {});
  const badges = useBadges();
  if (!e) {
    return (
      <div className="screen">
        <TopBar title="Event" back="/events" />
        <section className="section"><p>That event couldn’t be found.</p></section>
      </div>
    );
  }
  const spot = SPOTS[e.spot];
  const d = fmtDate(e.date);
  const on = Boolean(interested[e.id]);

  return (
    <div className="screen has-cta">
      <TopBar title="Event" back="/events" right={<span className="sample-badge">Sample</span>} />

      <section className={`event-hero kind-${slug(e.kind)}`}>
        <span className="tag light">{e.kind}</span>
        <h1>{e.title}</h1>
        <p>{e.blurb}</p>
      </section>

      <section className="section facts">
        <div><Icon name="calendar" /><span>{d.full}</span></div>
        <div><Icon name="clock" /><span>{e.time}</span></div>
        <div><Icon name="pin" /><span>{e.place}</span></div>
        <div><Icon name="users" /><span>Run with {e.host}</span></div>
        <div><Icon name="ticket" /><span>{e.price}{e.capacity ? ` · ${e.capacity} places` : ''}</span></div>
      </section>

      <section className="section">
        <h2>What you’ll do</h2>
        <ul className="do-list">
          {e.doList.map((x) => (
            <li key={x}><Icon name="check" size={18} />{x}</li>
          ))}
        </ul>
      </section>

      {e.offer && (
        <section className="section">
          <div className="offer-box">
            <Icon name="tag" />
            <div>
              <b>App offer</b>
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
              <b>{badges.has(e.badge) ? 'Badge collected' : 'Collect the event badge'}</b>
              <p>{badges.has(e.badge) ? 'It’s in your Heritage Passport.' : 'At the workshop, scan the host’s check-in QR code to add this badge to your passport.'}</p>
              <button type="button" className="link small" onClick={() => navigate(`/checkin-qr/${e.badge}`)}>
                Host: show the check-in QR <Icon name="right" size={14} />
              </button>
            </div>
          </div>
        </section>
      )}

      <section className="section">
        <h2>Where it happens</h2>
        <button type="button" className="spot-link" onClick={() => navigate(`/spot/${spot.id}`)}>
          <img src={HOUSE_NOW_URL} alt="" />
          <div>
            <b>{spot.name}</b>
            <span>{spot.street} · Read its story before you go</span>
          </div>
          <Icon name="right" className="chev" />
        </button>
      </section>

      <div className="sticky-cta">
        <button
          type="button"
          className={`btn btn-block btn-lg ${on ? 'btn-ghost' : 'btn-primary'}`}
          onClick={() => setInterested((s) => ({ ...s, [e.id]: !s[e.id] }))}
        >
          <span className="pop" key={on ? 'on' : 'off'}><Icon name={on ? 'check' : 'heart'} /></span>
          {on ? 'You’re interested' : 'I’m interested'}
        </button>
      </div>
    </div>
  );
}
