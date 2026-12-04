import { useEffect, useState } from 'react';
import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { navigate, appUrl } from '../router';
import { rewardProgress, useBadges, usePassport } from '../store';
import { BADGES, EVENTS, REWARDS } from '../content';
import { BADGE_URL } from '../art/art';
import { useQr } from './Share';
import './voucher.css';

// Opened by scanning the host's QR code at the workshop: awards the event badge.
export function CheckIn({ id }) {
  const badge = BADGES[id];
  const { award, badges } = useBadges();
  const { stamps } = usePassport();
  const [already] = useState(() => Boolean(badges[id]));
  useEffect(() => {
    if (badge) award(id);
  }, [id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!badge) {
    return (
      <div className="screen">
        <TopBar title="Check in" />
        <section className="section"><p>This check-in code isn’t valid.</p></section>
      </div>
    );
  }
  // A reward that needs this badge and now has everything (the Lens stamp too).
  const reward = Object.values(REWARDS).find(
    (r) => r.requires.some((q) => q.kind === 'badge' && q.id === id) && rewardProgress(r, stamps, badges).unlocked,
  );
  return (
    <div className="screen">
      <TopBar title="Check in" back="/passport" />
      <section className="section checkin">
        <img className="checkin-badge" src={BADGE_URL} alt="Kueh Chang Maker badge" />
        <span className="chip chip-gold">{already ? 'Already collected' : 'Badge collected'}</span>
        <h1>{badge.name}</h1>
        <p>{badge.text}</p>
        {reward && (
          <div className="offer-box checkin-reward">
            <Icon name="ticket" />
            <div>
              <b>You’ve unlocked a reward</b>
              <p>{reward.offer} at {reward.business}. It’s a concept voucher for this prototype.</p>
              <button type="button" className="link small" onClick={() => navigate('/passport')}>
                See your reward <Icon name="right" size={14} />
              </button>
            </div>
          </div>
        )}
        <button type="button" className="btn btn-primary btn-block" onClick={() => navigate('/passport')}>
          <Icon name="passport" /> See it in your passport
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
      <TopBar title="Workshop check-in" back={event ? `/event/${event.id}` : '/events'} />
      <section className="section share">
        <span className="chip chip-gold">For the host</span>
        <h1>Scan to collect your badge</h1>
        <p>{event ? event.title : 'Workshop'}: show this at the table so attendees can check in.</p>
        <div className="qr-box">{qr && <img src={qr} alt="Check-in QR code" />}</div>
      </section>
    </div>
  );
}
