import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { navigate, appUrl } from '../router';
import { rewardProgress, useBadges, usePassport } from '../store';
import { BADGES, EVENTS, REWARDS } from '../content';
import { BADGE_URL } from '../art/art';
import { useQr } from './Share';
import { t } from '../i18n';
import './voucher.css';

// "Badge collected" or "Already collected" is decided once per arrival on this screen and
// kept outside React: a language switch remounts the screen after the badge was awarded, and
// must not turn "Badge collected" into "Already collected". Any navigation (a hash change)
// ends the arrival; a language switch keeps the hash.
let arrival = null; // { id, already }
window.addEventListener('hashchange', () => {
  arrival = null;
});

// Opened by scanning the host's QR code at the workshop: awards the event badge.
export function CheckIn({ id }) {
  const badge = BADGES[id];
  const { award, badges } = useBadges();
  const { stamps } = usePassport();
  const [already] = useState(() => {
    if (arrival?.id !== id) arrival = { id, already: Boolean(badges[id]) };
    return arrival.already;
  });
  useEffect(() => {
    if (badge) award(id);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!badge) {
    return (
      <div className="screen">
        <TopBar title={t('checkin.title')} settings />
        <section className="section"><p>{t('checkin.invalid')}</p></section>
      </div>
    );
  }
  // A reward that needs this badge and now has everything (the Lens stamp too).
  const reward = Object.values(REWARDS).find(
    (r) => r.requires.some((q) => q.kind === 'badge' && q.id === id) && rewardProgress(r, stamps, badges).unlocked,
  );
  return (
    <div className="screen">
      <TopBar title={t('checkin.title')} back="/passport" settings />
      <section className="section checkin">
        <img className="checkin-badge" src={BADGE_URL} alt={t('checkin.badgeAlt', { name: badge.name })} />
        <span className="chip chip-gold">{already ? t('checkin.already') : t('checkin.collected')}</span>
        <h1>{badge.name}</h1>
        <p>{badge.text}</p>
        {reward && (
          <div className="offer-box checkin-reward">
            <Icon name="ticket" />
            <div>
              <b>{t('checkin.rewardTitle')}</b>
              <p>{t('checkin.rewardText', { offer: reward.offer, business: reward.business })}</p>
              <button type="button" className="link small" onClick={() => navigate('/passport')}>
                {t('checkin.seeReward')} <Icon name="right" size={14} />
              </button>
            </div>
          </div>
        )}
        <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/passport')}>
          <Icon name="passport" /> {t('checkin.seePassport')}
        </button>
      </section>
    </div>
  );
}

// Shown on the host's phone or a printed card at the event table.
export function CheckInQr({ id }) {
  const event = EVENTS.find((e) => e.badge === id || e.id === id);
  const url = appUrl(`/checkin/${id}`);
  const qr = useQr(url, 520);
  return (
    <div className="screen">
      <TopBar title={t('checkin.qrTitle')} back={event ? `/event/${event.id}` : '/events'} settings />
      <section className="section share">
        <span className="chip chip-gold">{t('checkin.forHost')}</span>
        <h1>{t('checkin.qrHeading')}</h1>
        <p>{t('checkin.qrText', { title: event ? event.title : t('checkin.workshop') })}</p>
        <div className="qr-box">{qr && <img src={qr} alt={t('checkin.qrAlt')} />}</div>
      </section>
    </div>
  );
}
