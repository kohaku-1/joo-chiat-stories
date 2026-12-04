import Icon from './Icon';
import { navigate } from '../router';
import { fmtDate, slug } from '../content';
import { HOUSE_NOW_URL, AZULEJO_URL } from '../art/art';

export function TopBar({ title, back = '/', right = null }) {
  return (
    <header className="topbar sub">
      <button type="button" className="icon-btn" onClick={() => navigate(back)} aria-label="Back">
        <Icon name="left" />
      </button>
      <span className="topbar-title">{title}</span>
      {right || <span className="icon-btn-spacer" />}
    </header>
  );
}

export function EventCard({ event }) {
  const d = fmtDate(event.date);
  return (
    <button type="button" className="event-card" onClick={() => navigate(`/event/${event.id}`)}>
      <div className={`date-block kind-${slug(event.kind)}`}>
        <span>{d.dow}</span>
        <b>{d.day}</b>
        <span>{d.mon}</span>
      </div>
      <div className="event-body">
        <span className={`tag kind-${slug(event.kind)}`}>{event.kind}</span>
        <h3>{event.title}</h3>
        <p><Icon name="clock" size={14} />{event.time}</p>
        {event.offer && <p className="offer"><Icon name="tag" size={14} />{event.offer}</p>}
      </div>
      <Icon name="right" className="chev" />
    </button>
  );
}

export function SpotCard({ spot, scanned }) {
  const live = spot.status === 'live';
  return (
    <button
      type="button"
      className={`spot-card ${live ? '' : 'is-next'}`}
      onClick={() => navigate(live ? `/spot/${spot.id}` : `/season/${spot.season}`)}
    >
      <div className={`spot-thumb ${live ? '' : 'azulejo'}`}>
        <img src={live ? HOUSE_NOW_URL : AZULEJO_URL} alt="" />
      </div>
      <div className="spot-body">
        <span className={`chip ${live ? 'chip-pink' : 'chip-blue'}`}>
          {live ? (scanned ? <><Icon name="check" size={13} /> Scanned</> : 'In the Lens now') : 'Next season'}
        </span>
        <h3>{spot.name}</h3>
        <p><Icon name="pin" size={14} />{spot.street}</p>
      </div>
      <Icon name={live ? 'right' : 'lock'} className="chev" />
    </button>
  );
}

const NAV = [
  ['/', 'home', 'Home', /^\/(season\/.*)?$/],
  ['/spot/koon-seng', 'book', 'Stories', /^\/spot\//],
  ['/lens', 'scan', 'Lens', /^\/lens/],
  ['/events', 'calendar', 'Events', /^\/events?(\/|$)/],
  ['/passport', 'passport', 'Passport', /^\/(passport|voucher\/)/],
];

export function BottomNav({ route }) {
  const isActive = (p) => NAV.find((n) => n[0] === p)[3].test(route);
  const activeIndex = NAV.findIndex((n) => n[0] !== '/lens' && n[3].test(route));
  return (
    <nav className="bottom-nav" aria-label="Main">
      <span
        className="nav-indicator"
        aria-hidden="true"
        style={{ transform: `translateX(${Math.max(0, activeIndex) * 100}%)`, opacity: activeIndex < 0 ? 0 : 1 }}
      />
      {NAV.map(([path, icon, label]) => (
        <button
          key={path}
          type="button"
          className={`nav-item ${path === '/lens' ? 'nav-lens' : ''} ${isActive(path) ? 'active' : ''}`}
          aria-current={isActive(path) ? 'page' : undefined}
          onClick={() => navigate(path)}
        >
          <span className="nav-icon"><Icon name={icon} size={path === '/lens' ? 26 : 22} /></span>
          <span className="nav-label">{label}</span>
        </button>
      ))}
    </nav>
  );
}
