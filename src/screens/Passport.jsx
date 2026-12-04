import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import SaveProgress from '../components/SaveProgress';
import { navigate } from '../router';
import { useBadges, useLocalState, usePassport, useVouchers } from '../store';
import { getUsername } from '../sync';
import { WALLET_HERO_URL, LOGO_URL, STAMP_PERANAKAN_URL, STAMP_EURASIAN_URL, BADGE_URL, BADGE_LOCKED_URL } from '../art/art';
import { WALLET_PASS_URL, WALLET_ADD_URL, CARD } from '../config';
import { BADGES, REWARDS } from '../content';
import { RewardCard } from './Voucher';

// iPhone/iPad (including iPadOS, which reports itself as a Mac with touch).
const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const STAMPS = [
  { id: 'koon-seng', name: 'Peranakan Houses', where: 'Koon Seng Road', img: STAMP_PERANAKAN_URL, open: true },
  { id: 'eurasian-quarter', name: 'Eurasian Quarter', where: 'Ceylon Road · from Mar 2027', img: STAMP_EURASIAN_URL, open: false },
];

const when = (ts) =>
  new Date(ts).toLocaleString('en-SG', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

export default function Passport() {
  const { stamps, has, reset } = usePassport();
  const badgeState = useBadges();
  const voucherState = useVouchers();
  const [seen, setSeen] = useLocalState('jcs-stamps-seen', {});
  // Stamps collected since the last visit get a "stamped" animation, once.
  const [fresh] = useState(() => [...Object.keys(stamps), ...Object.keys(badgeState.badges)].filter((id) => !seen[id]));
  useEffect(() => {
    if (fresh.length) setSeen((s) => ({ ...s, ...Object.fromEntries(fresh.map((id) => [id, true])) }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const [apple] = useState(isApple);
  const [user, setUser] = useState(getUsername);
  useEffect(() => {
    const on = () => setUser(getUsername());
    window.addEventListener('jcs-sync', on);
    return () => window.removeEventListener('jcs-sync', on);
  }, []);

  const count = Object.keys(stamps).length;
  const collectedAt = stamps['koon-seng'];

  return (
    <div className="screen">
      <TopBar title="Heritage Passport" />

      <section className="section first">
        <div className={`pass-card gold ${collectedAt ? '' : 'unclaimed'}`}>
          <div className="pass-row">
            <div className="pass-brand">
              <img src={LOGO_URL} alt="" />
              <span>Joo Chiat<br /><em>Stories</em></span>
            </div>
            <div className="pass-field right">
              <small>No.</small>
              <b className="pass-no">{CARD.number}</b>
            </div>
          </div>
          <div className="pass-strip" style={{ backgroundImage: `url("${WALLET_HERO_URL}")` }}>
            <small>{CARD.edition} · {CARD.season}</small>
            <strong>Peranakan</strong>
          </div>
          <div className="pass-row">
            <div className="pass-field">
              <small>Collected at</small>
              <b>{CARD.place}</b>
            </div>
            <div className="pass-field right">
              <small>Collected</small>
              <b>{collectedAt ? when(collectedAt) : 'Not yet'}</b>
            </div>
          </div>
          <div className="pass-foot-row">
            <span>Collector: {user ? `@${user}` : 'this device'}</span>
            <span>{count} of {STAMPS.length} stamps</span>
          </div>
        </div>
        {!collectedAt && (
          <p className="pass-hint"><Icon name="scan" size={14} /> Scan the Peranakan houses with the Lens to claim card No. {CARD.number}.</p>
        )}
        {WALLET_PASS_URL &&
          (apple ? (
            <a className="btn btn-wallet btn-block" href={WALLET_ADD_URL || WALLET_PASS_URL}>
              <Icon name="wallet" /> Add to Apple Wallet
            </a>
          ) : (
            <>
              <a className="btn btn-wallet btn-block" href={WALLET_PASS_URL} target="_blank" rel="noreferrer">
                <Icon name="wallet" /> Get the Wallet card
              </a>
              <p className="wallet-note">The card is for Apple Wallet. On other phones the link shows it with its QR code.</p>
            </>
          ))}
      </section>

      <section className="section">
        <SaveProgress />
      </section>

      <section className="section">
        <h2>Your stamps</h2>
        <div className="stamp-grid">
          {STAMPS.map((s) => {
            const got = has(s.id);
            return (
              <button
                type="button"
                key={s.id}
                className={`stamp ${got ? 'got' : ''} ${got && fresh.includes(s.id) ? 'fresh' : ''} ${s.open ? '' : 'locked'}`}
                onClick={() => navigate(s.open ? (got ? `/spot/${s.id}` : '/lens') : '/season/eurasian')}
              >
                <div className="stamp-img">
                  <img src={s.img} alt="" />
                  {!s.open && <span className="stamp-lock"><Icon name="lock" size={18} /></span>}
                </div>
                <b>{s.name}</b>
                <span>{got ? when(stamps[s.id]) : s.open ? 'Scan to collect' : s.where}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="section">
        <h2>Event badges</h2>
        <div className="stamp-grid">
          {Object.entries(BADGES).map(([id, b]) => {
            const got = badgeState.has(id);
            return (
              <button
                type="button"
                key={id}
                className={`stamp badge ${got ? 'got' : ''} ${got && fresh.includes(id) ? 'fresh' : ''}`}
                onClick={() => navigate(`/event/${b.event}`)}
              >
                <div className="stamp-img badge-img">
                  <img src={got ? BADGE_URL : BADGE_LOCKED_URL} alt="" />
                </div>
                <b>{b.name}</b>
                <span>{got ? when(badgeState.badges[id]) : b.how}</span>
              </button>
            );
          })}
          <div className="stamp badge soon">
            <div className="stamp-img badge-img"><img src={BADGE_LOCKED_URL} alt="" /></div>
            <b>More each season</b>
            <span>One badge per hands-on event</span>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>Rewards</h2>
        <p className="section-sub">Get the Lens stamp and the workshop badge to unlock a dessert voucher nearby. It’s a concept for this prototype, not a real offer.</p>
        <div className="stack">
          {Object.entries(REWARDS).map(([id, r]) => (
            <RewardCard key={id} id={id} reward={r} stamps={stamps} badges={badgeState.badges} vouchers={voucherState} />
          ))}
        </div>
      </section>

      <section className="section">
        <div className="callout soft">
          <Icon name="sparkle" />
          <div>
            <b>Heritage Hunt, coming soon</b>
            <p>Fun-fact pins will appear near hidden spots as you walk around. Collect them here each season.</p>
          </div>
        </div>
      </section>

      {(count > 0 || Object.keys(badgeState.badges).length > 0 || Object.keys(voucherState.vouchers).length > 0) && (
        <section className="section">
          <button type="button" className="link small muted" onClick={() => { reset(); badgeState.reset(); voucherState.reset(); setSeen({}); }}>
            <Icon name="refresh" size={14} /> Reset demo progress on this device
          </button>
        </section>
      )}
    </div>
  );
}
