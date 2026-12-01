import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { navigate } from '../router';
import { usePassport } from '../store';
import { HOUSE_NOW_URL, STAMP_PERANAKAN_URL, STAMP_EURASIAN_URL } from '../art/art';
import { WALLET_PASS_URL } from '../config';

const STAMPS = [
  { id: 'koon-seng', name: 'Peranakan Houses', where: 'Koon Seng Road', img: STAMP_PERANAKAN_URL, season: 1, open: true },
  { id: 'eurasian-quarter', name: 'Eurasian Quarter', where: 'Ceylon Road · from Mar 2027', img: STAMP_EURASIAN_URL, season: 2, open: false },
];

export default function Passport() {
  const { stamps, has, reset } = usePassport();
  const count = Object.keys(stamps).length;

  return (
    <div className="screen">
      <TopBar title="Heritage Passport" />

      <section className="section">
        <div className="pass-card">
          <div className="pass-top">
            <span>HERITAGE PASSPORT</span>
            <span>JOO CHIAT STORIES</span>
          </div>
          <div className="pass-main">
            <div>
              <small>Season 1</small>
              <h2>Peranakan</h2>
              <p>{count} / {STAMPS.length} stamps</p>
            </div>
            <img src={HOUSE_NOW_URL} alt="" />
          </div>
          <div className="pass-foot">
            <span>Katong-Joo Chiat</span>
            <span>Dec 2026 – Feb 2027</span>
          </div>
        </div>
        {WALLET_PASS_URL ? (
          <a className="btn btn-wallet btn-block" href={WALLET_PASS_URL} target="_blank" rel="noreferrer">
            <Icon name="wallet" /> Add to Apple Wallet
          </a>
        ) : (
          <button type="button" className="btn btn-wallet btn-block" disabled>
            <Icon name="wallet" /> Apple Wallet card coming soon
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
                className={`stamp ${got ? 'got' : ''} ${s.open ? '' : 'locked'}`}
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
            <b>Heritage Hunt: coming soon</b>
            <p>Fun-fact pins will pop up near hidden spots as you walk around. Collect them here to fill your passport each season.</p>
          </div>
        </div>
      </section>

      {count > 0 && (
        <section className="section">
          <button type="button" className="link small muted" onClick={reset}>
            <Icon name="refresh" size={14} /> Reset demo progress
          </button>
        </section>
      )}
    </div>
  );
}
