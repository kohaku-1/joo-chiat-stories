import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { useCounters } from '../store';
import { BADGES, EVENTS, REWARDS, SPOTS } from '../content';

// Reads editable totals from Firestore (rn in english, but the rules are lang-agnostic)
export default function Stats() {
  const stats = useCounters(true);
  const n = (name) => stats.totals[name] ?? 0;
  const rows = stats && [
    ['users', 'Visitors', n('visitors')],
    ...Object.values(SPOTS).map((s) => ['scan', `Stamps · ${s.name}`, n(`stamp.${s.id}`)]),
    ...EVENTS.map((e) => ['heart', `Interested · ${e.title}`, n(`interest.${e.id}`)]),
    ...EVENTS.map((e) => ['calendar', `Added to calendar · ${e.title}`, n(`added.${e.id}`)]),
    ['calendar', 'Subscribed to the season', n('added.season')],
    ...Object.entries(BADGES).map(([id, b]) => ['check', `Check-ins · ${b.name}`, n(`checkin.${id}`)]),
    ...Object.entries(REWARDS).flatMap(([id, r]) => [
      ['ticket', `Vouchers claimed · ${r.dish}`, n(`voucher-claimed.${id}`)],
      ['ticket', `Vouchers used · ${r.dish}`, n(`voucher-used.${id}`)],
    ]),
  ];

  return (
    <div className="screen">
      <TopBar title="Stats" />
      <section className="section facts">
        {stats === undefined && <p>Loading…</p>}
        {stats === null && <p>No totals: Firebase isn’t set up here, or you’re offline.</p>}
        {rows?.map(([icon, label, value]) => (
          <div key={label}><Icon name={icon} /><span>{label}: <b>{value}</b></span></div>
        ))}
      </section>
    </div>
  );
}
