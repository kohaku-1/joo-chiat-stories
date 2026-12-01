import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { navigate } from '../router';
import { useLocalState, usePassport } from '../store';
import { WALLET_HERO_URL, LOGO_URL, STAMP_PERANAKAN_URL, STAMP_EURASIAN_URL } from '../art/art';
import { WALLET_PASS_URL, WALLET_ADD_URL } from '../config';

// iPhone/iPad (including iPadOS, which reports itself as a Mac with touch).
const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

const STAMPS = [
  { id: 'koon-seng', name: 'Peranakan Houses', where: 'Koon Seng Road', img: STAMP_PERANAKAN_URL, open: true },
  { id: 'eurasian-quarter', name: 'Eurasian Quarter', where: 'Ceylon Road · from Mar 2027', img: STAMP_EURASIAN_URL, open: false },
];

export default function Passport() {
  const { stamps, has, reset } = usePassport();
  const [seen, setSeen] = useLocalState('jcs-stamps-seen', {});
  // Stamps collected since the last visit get a "stamped" animation, once.
  const [fresh] = useState(() => Object.keys(stamps).filter((id) => !seen[id]));
  useEffect(() => {
    if (fresh.length) setSeen((s) => ({ ...s, ...Object.fromEntries(fresh.map((id) => [id, true])) }));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const count = Object.keys(stamps).length;
  const [apple] = useState(isApple);

  return (
    <div className="screen">
      <TopBar title="Heritage Passport" />

      <section className="section first">
        <div className="pass-card">
          <div className="pass-row">
            <div className="pass-brand">
              <img src={LOGO_URL} alt="" />
              <span>Joo Chiat<br /><em>Stories</em></span>
            </div>
            <div className="pass-field right">
              <small>Edition</small>
              <b>Season 1</b>
            </div>
          </div>
          <div className="pass-strip" style={{ backgroundImage: `url("${WALLET_HERO_URL}")` }}>
            <small>Heritage Passport</small>
            <strong>Peranakan</strong>
          </div>
          <div className="pass-row">
            <div className="pass-field">
              <small>Stamps</small>
              <b>{count} of {STAMPS.length}</b>
            </div>
            <div className="pass-field right">
              <small>Valid</small>
              <b>Dec 2026 – Feb 2027</b>
            </div>
          </div>
        </div>
        {WALLET_PASS_URL ? (
          apple ? (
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
          )
        ) : (
          <button type="button" className="btn btn-wallet btn-block" disabled>
            <Icon name="wallet" /> Wallet card coming soon
          </button>
        )}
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
                <span>{got ? 'Collected' : s.open ? 'Scan to collect' : s.where}</span>
              </button>
            );
          })}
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

      {count > 0 && (
        <section className="section">
          <button type="button" className="link small muted" onClick={() => { reset(); setSeen({}); }}>
            <Icon name="refresh" size={14} /> Reset demo progress
          </button>
        </section>
      )}
    </div>
  );
}
