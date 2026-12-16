import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import SaveProgress from '../components/SaveProgress';
import { navigate } from '../router';
import { useBadges, useLocalState, usePassport, useVouchers } from '../store';
import { getUsername } from '../sync';
import { WALLET_HERO_URL, LOGO_URL, STAMP_PERANAKAN_URL, STAMP_EURASIAN_URL, BADGE_URL, BADGE_LOCKED_URL } from '../art/art';
import { WALLET_PASS_URL, WALLET_ADD_URL, CARD } from '../config';
import { BADGES, REWARDS, SEASONS, SPOTS } from '../content';
import { RewardCard } from './Voucher';
import { t, langInfo, getLang } from '../i18n';
import './passport.css';

// iPhone/iPad (including iPadOS, which reports itself as a Mac with touch).
const isApple = () =>
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

// Names and streets come from SPOTS at render, so they follow the current language.
const STAMPS = [
  { id: 'koon-seng', img: STAMP_PERANAKAN_URL, open: true },
  { id: 'eurasian-quarter', img: STAMP_EURASIAN_URL, open: false, from: '2027-03-01' },
];

// Tamil gets a 24-hour clock: Intl's ta-SG 12-hour times end in the English "PM".
const when = (ts) =>
  new Date(ts).toLocaleString(langInfo().htmlLang, {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
    ...(getLang() === 'ta' ? { hourCycle: 'h23' } : {}),
  });
const monthYear = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString(langInfo().htmlLang, { month: 'short', year: 'numeric' });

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
      <TopBar title={t('passport.title')} settings />

      <section className="section first">
        <div className={`pass-card gold ${collectedAt ? '' : 'unclaimed'}`} data-tour="pass">
          <div className="pass-row">
            <div className="pass-brand">
              <img src={LOGO_URL} alt="" />
              <span>Joo Chiat<br /><em>Stories</em></span>
            </div>
            <div className="pass-field right">
              <small>{t('passport.card.no')}</small>
              <b className="pass-no">{CARD.number}</b>
            </div>
          </div>
          <div className="pass-strip" style={{ backgroundImage: `url("${WALLET_HERO_URL}")` }}>
            <small>{t('passport.card.edition')} · {t('passport.card.season', { number: SEASONS.peranakan.number })}</small>
            <strong>{t('passport.card.peranakan')}</strong>
          </div>
          <div className="pass-row">
            <div className="pass-field">
              <small>{t('passport.card.collectedAt')}</small>
              <b>{SPOTS['koon-seng'].street}</b>
            </div>
            <div className="pass-field right">
              <small>{t('passport.card.collected')}</small>
              <b>{collectedAt ? when(collectedAt) : t('passport.card.notYet')}</b>
            </div>
          </div>
          <div className="pass-foot-row">
            <span>{t('passport.card.collector', { name: user ? `@${user}` : t('passport.card.thisDevice') })}</span>
            <span>{t('passport.card.stamps', { count, total: STAMPS.length })}</span>
          </div>
        </div>
        {!collectedAt && (
          <p className="pass-hint"><Icon name="scan" size={14} /> {t('passport.hint', { number: CARD.number })}</p>
        )}
        {WALLET_PASS_URL &&
          (apple ? (
            <a className="btn btn-wallet btn-block" href={WALLET_ADD_URL || WALLET_PASS_URL}>
              <Icon name="wallet" /> {t('passport.wallet.apple')}
            </a>
          ) : (
            <>
              <a className="btn btn-wallet btn-block" href={WALLET_PASS_URL} target="_blank" rel="noreferrer">
                <Icon name="wallet" /> {t('passport.wallet.get')}
              </a>
              <p className="wallet-note">{t('passport.wallet.note')}</p>
            </>
          ))}
      </section>

      <section className="section">
        <SaveProgress />
      </section>

      <section className="section">
        <h2>{t('passport.stamps')}</h2>
        <div className="stamp-grid">
          {STAMPS.map((s) => {
            const got = has(s.id);
            const spot = SPOTS[s.id];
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
                <b>{spot.name}</b>
                <span>{got ? when(stamps[s.id]) : s.open ? t('passport.scanToCollect') : t('passport.stampFrom', { street: spot.street, date: monthYear(s.from) })}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="section">
        <h2>{t('passport.badges')}</h2>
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
            <b>{t('passport.moreBadges')}</b>
            <span>{t('passport.moreBadgesText')}</span>
          </div>
        </div>
      </section>

      <section className="section">
        <h2>{t('passport.rewards')}</h2>
        <p className="section-sub">{t('passport.rewardsSub')}</p>
        <div className="stack">
          {Object.entries(REWARDS).map(([id, r]) => (
            <RewardCard key={id} id={id} reward={r} stamps={stamps} badges={badgeState.badges} vouchers={voucherState} />
          ))}
        </div>
      </section>

      <section className="section">
        <div className="callout soft" data-tour="hunt">
          <Icon name="sparkle" />
          <div>
            <b>{t('passport.hunt.title')}</b>
            <p>{t('passport.hunt.text')}</p>
          </div>
        </div>
      </section>

      {(count > 0 || Object.keys(badgeState.badges).length > 0 || Object.keys(voucherState.vouchers).length > 0) && (
        <section className="section">
          <button type="button" className="link small muted" onClick={() => { reset(); badgeState.reset(); voucherState.reset(); setSeen({}); }}>
            <Icon name="refresh" size={14} /> {t('passport.reset')}
          </button>
        </section>
      )}
    </div>
  );
}
