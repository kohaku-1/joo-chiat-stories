import { useRef, useState } from 'react';
import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { navigate } from '../router';
import { REWARDS } from '../content';
import { rewardProgress, useBadges, usePassport, useVouchers } from '../store';
import './voucher.css';

const when = (ts) =>
  new Date(ts).toLocaleString('en-SG', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' });

// The partner is a real restaurant that has not agreed to anything, so every voucher says so.
const disclaimer = (r) =>
  `Concept voucher for a student prototype. Not a real offer and not redeemable. ${r.business} is an example partner and has not endorsed this project.`;

// What a reward needs: done items show when they were collected, the rest say how to get them.
export function RewardChecklist({ reqs }) {
  return (
    <ul className="reward-reqs">
      {reqs.map((q) => (
        <li key={`${q.kind}-${q.id}`} className={q.at ? 'done' : ''}>
          <span className="reward-tick" aria-hidden="true">{q.at ? <Icon name="check" size={14} strokeWidth={3} /> : null}</span>
          <div>
            <b>{q.label}</b>
            {q.at ? (
              <span>Collected {when(q.at)}</span>
            ) : (
              <button type="button" className="link small" onClick={() => navigate(q.link)}>
                {q.how} <Icon name="right" size={14} />
              </button>
            )}
          </div>
        </li>
      ))}
    </ul>
  );
}

// Ticket in the passport. `vouchers` is the screen's useVouchers() so claim and reset share one state.
export function RewardCard({ id, reward, stamps, badges, vouchers }) {
  const { reqs, unlocked } = rewardProgress(reward, stamps, badges);
  const v = vouchers.vouchers[id];
  const state = v?.usedAt ? 'used' : v ? 'claimed' : unlocked ? 'ready' : 'locked';
  const open = () => navigate(`/voucher/${id}`);
  return (
    <article className={`reward-card is-${state}`}>
      <div className="reward-main">
        <span className="reward-kicker">Example partner <i>Concept</i></span>
        <div className="reward-head">
          {reward.photo && <img className="reward-photo" src={reward.photo} alt="" width="56" height="56" />}
          <div>
            <h3>{reward.offer}</h3>
            <p className="reward-biz">{reward.business}</p>
          </div>
        </div>
        {(state === 'locked' || state === 'ready') && (
          <>
            <p className="reward-lead">{unlocked ? 'You have both:' : 'Unlocks when you have both:'}</p>
            <RewardChecklist reqs={reqs} />
          </>
        )}
        {state === 'ready' && (
          <button type="button" className="btn btn-primary btn-block" onClick={() => { vouchers.claim(id); open(); }}>
            <Icon name="ticket" /> Claim voucher
          </button>
        )}
        {state === 'claimed' && (
          <button type="button" className="btn btn-ghost btn-block" onClick={open}>
            <Icon name="ticket" /> Open voucher
          </button>
        )}
        {state === 'used' && (
          <button type="button" className="link small muted" onClick={open}>
            Used on {when(v.usedAt)}
          </button>
        )}
      </div>
      <div className="reward-stub" aria-hidden="true">
        {state === 'locked' ? <Icon name="lock" size={18} /> : null}
        <b>{reward.discount}</b>
        <span>off</span>
      </div>
    </article>
  );
}

export default function Voucher({ id }) {
  const reward = REWARDS[id];
  const { stamps } = usePassport();
  const { badges } = useBadges();
  const { vouchers, claim, markUsed } = useVouchers();
  const dialog = useRef(null);
  const confirm = useRef(null);
  const [justUsed, setJustUsed] = useState(false);

  if (!reward) {
    return (
      <div className="screen">
        <TopBar title="Reward" back="/passport" />
        <section className="section"><p>That reward couldn’t be found.</p></section>
      </div>
    );
  }

  const { reqs, unlocked } = rewardProgress(reward, stamps, badges);
  const v = vouchers[id];
  const top = <TopBar title="Reward" back="/passport" right={<span className="sample-badge">Sample</span>} />;

  if (!v && !unlocked) {
    return (
      <div className="screen">
        {top}
        <section className="section first">
          <div className="reward-locked">
            <span className="reward-locked-icon"><Icon name="lock" /></span>
            <h1>Reward locked</h1>
            <p>{reward.offer} at {reward.business}, an example partner. Collect both of these to unlock it.</p>
            <RewardChecklist reqs={reqs} />
          </div>
        </section>
      </div>
    );
  }

  // Native <dialog> keeps focus inside and closes on Escape.
  const openRedeem = () => {
    dialog.current.showModal();
    confirm.current.focus();
  };
  const close = () => dialog.current.close();
  const use = () => {
    markUsed(id);
    setJustUsed(true);
    close();
  };

  return (
    <div className="screen">
      {top}
      <section className="section first">
        <article className={`voucher ${v?.usedAt ? 'is-used' : ''}`} aria-labelledby="voucher-offer">
          <div className="voucher-top">
            <span className="voucher-label">Example partner</span>
            <h1 className="voucher-biz">{reward.business}</h1>
            <p className="voucher-addr"><Icon name="pin" size={14} />{reward.address}</p>
            <p className="voucher-near">{reward.near}</p>
          </div>
          <div className="voucher-body">
            {v?.usedAt && (
              <span className={`voucher-used ${justUsed ? 'fresh' : ''}`} aria-hidden="true">
                Used<small>{when(v.usedAt)}</small>
              </span>
            )}
            <h2 id="voucher-offer" className="voucher-offer">{reward.offer}</h2>
            <div className="voucher-dish-row">
              {reward.photo && <img className="voucher-photo" src={reward.photo} alt="A glass of sago gula melaka" width="72" height="72" />}
              <p className="voucher-dish">{reward.dish}</p>
            </div>
            <div className="voucher-meta">
              <div>
                <small>Code</small>
                {v ? <code className="voucher-code">{v.code}</code> : <span className="voucher-code empty">Claim to get a code</span>}
              </div>
              <div className="voucher-valid">
                <small>Valid</small>
                <b>Demo only</b>
              </div>
            </div>
            <p className="voucher-note"><Icon name="info" size={16} />{disclaimer(reward)}</p>
          </div>
          <span className="voucher-mark" aria-hidden="true">Sample</span>
        </article>
      </section>

      <section className="section voucher-actions">
        {!v && (
          <button type="button" className="btn btn-primary btn-block btn-lg" onClick={() => claim(id)}>
            <Icon name="ticket" /> Claim voucher
          </button>
        )}
        {v && !v.usedAt && (
          <button type="button" className="btn btn-primary btn-block btn-lg" onClick={openRedeem}>
            Redeem (demo)
          </button>
        )}
        <p className="voucher-status" role="status">
          {v?.usedAt ? `Marked as used on ${when(v.usedAt)}. This is a demo, so nothing was issued.` : ''}
        </p>
      </section>

      <dialog
        ref={dialog}
        className="voucher-dialog"
        aria-labelledby="redeem-title"
        aria-describedby="redeem-text"
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      >
        <div className="voucher-dialog-inner">
          <h2 id="redeem-title">At the counter</h2>
          <p id="redeem-text">In a live version, staff would mark this as used at the counter. Nothing is issued in this prototype.</p>
          <div className="voucher-dialog-actions">
            <button type="button" ref={confirm} className="btn btn-primary btn-block" onClick={use}>Mark as used (demo)</button>
            <button type="button" className="btn btn-ghost btn-block" onClick={close}>Cancel</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
