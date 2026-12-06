import { useRef, useState } from 'react';
import Icon from '../components/Icon';
import { TopBar } from '../components/Common';
import { navigate } from '../router';
import { REWARDS } from '../content';
import { rewardProgress, useBadges, usePassport, useVouchers } from '../store';
import { t, langInfo, getLang } from '../i18n';
import './voucher.css';

// Tamil gets a 24-hour clock: Intl's ta-SG 12-hour times end in the English "PM".
const when = (ts) =>
  new Date(ts).toLocaleString(langInfo().htmlLang, {
    day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit',
    ...(getLang() === 'ta' ? { hourCycle: 'h23' } : {}),
  });

// The partner is a real restaurant that has not agreed to anything, so every voucher says so.
const disclaimer = (r) => t('voucher.disclaimer', { business: r.business });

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
              <span>{t('voucher.collectedOn', { when: when(q.at) })}</span>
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
        <span className="reward-kicker">{t('voucher.examplePartner')} <i>{t('voucher.concept')}</i></span>
        <div className="reward-head">
          {reward.photo && <img className="reward-photo" src={reward.photo} alt="" width="56" height="56" />}
          <div>
            <h3>{reward.offer}</h3>
            <p className="reward-biz">{reward.business}</p>
          </div>
        </div>
        {(state === 'locked' || state === 'ready') && (
          <>
            <p className="reward-lead">{unlocked ? t('voucher.haveBoth') : t('voucher.unlocksWhen')}</p>
            <RewardChecklist reqs={reqs} />
          </>
        )}
        {state === 'ready' && (
          <button type="button" className="btn btn-primary btn-block" onClick={() => { vouchers.claim(id); open(); }}>
            <Icon name="ticket" /> {t('voucher.claim')}
          </button>
        )}
        {state === 'claimed' && (
          <button type="button" className="btn btn-ghost btn-block" onClick={open}>
            <Icon name="ticket" /> {t('voucher.open')}
          </button>
        )}
        {state === 'used' && (
          <button type="button" className="link small muted" onClick={open}>
            {t('voucher.usedOn', { when: when(v.usedAt) })}
          </button>
        )}
      </div>
      <div className="reward-stub" aria-hidden="true">
        {state === 'locked' ? <Icon name="lock" size={18} /> : null}
        <b>{reward.discount}</b>
        <span>{t('voucher.off')}</span>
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
        <TopBar title={t('voucher.title')} back="/passport" settings />
        <section className="section"><p>{t('voucher.notFound')}</p></section>
      </div>
    );
  }

  const { reqs, unlocked } = rewardProgress(reward, stamps, badges);
  const v = vouchers[id];
  // The header holds the language and text-size buttons, so the "Sample" label moved onto the
  // locked card; the voucher itself already says it (watermark, "Example partner", "Demo only").
  const top = <TopBar title={t('voucher.title')} back="/passport" settings />;

  if (!v && !unlocked) {
    return (
      <div className="screen">
        {top}
        <section className="section first">
          <div className="reward-locked">
            <div className="reward-locked-head">
              <span className="reward-locked-icon"><Icon name="lock" /></span>
              <span className="sample-badge">{t('common.sample')}</span>
            </div>
            <h1>{t('voucher.locked')}</h1>
            <p>{t('voucher.lockedText', { offer: reward.offer, business: reward.business })}</p>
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
            <span className="voucher-label">{t('voucher.examplePartner')}</span>
            <h1 className="voucher-biz">{reward.business}</h1>
            <p className="voucher-addr"><Icon name="pin" size={14} />{reward.address}</p>
            <p className="voucher-near">{reward.near}</p>
          </div>
          <div className="voucher-body">
            {v?.usedAt && (
              <span className={`voucher-used ${justUsed ? 'fresh' : ''}`} aria-hidden="true">
                {t('voucher.used')}<small>{when(v.usedAt)}</small>
              </span>
            )}
            <h2 id="voucher-offer" className="voucher-offer">{reward.offer}</h2>
            <div className="voucher-dish-row">
              {reward.photo && <img className="voucher-photo" src={reward.photo} alt={t('voucher.photoAlt')} width="72" height="72" />}
              <p className="voucher-dish">{reward.dish}</p>
            </div>
            <div className="voucher-meta">
              <div>
                <small>{t('voucher.code')}</small>
                {v ? <code className="voucher-code">{v.code}</code> : <span className="voucher-code empty">{t('voucher.claimForCode')}</span>}
              </div>
              <div className="voucher-valid">
                <small>{t('voucher.valid')}</small>
                <b>{t('voucher.demoOnly')}</b>
              </div>
            </div>
            <p className="voucher-note"><Icon name="info" size={16} />{disclaimer(reward)}</p>
          </div>
          <span className="voucher-mark" aria-hidden="true">{t('common.sample')}</span>
        </article>
      </section>

      <section className="section voucher-actions">
        {!v && (
          <button type="button" className="btn btn-primary btn-block btn-lg" onClick={() => claim(id)}>
            <Icon name="ticket" /> {t('voucher.claim')}
          </button>
        )}
        {v && !v.usedAt && (
          <button type="button" className="btn btn-primary btn-block btn-lg" onClick={openRedeem}>
            {t('voucher.redeem')}
          </button>
        )}
        <p className="voucher-status" role="status">
          {v?.usedAt ? t('voucher.markedUsed', { when: when(v.usedAt) }) : ''}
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
          <h2 id="redeem-title">{t('voucher.dialogTitle')}</h2>
          <p id="redeem-text">{t('voucher.dialogText')}</p>
          <div className="voucher-dialog-actions">
            <button type="button" ref={confirm} className="btn btn-primary btn-block" onClick={use}>{t('voucher.markUsed')}</button>
            <button type="button" className="btn btn-ghost btn-block" onClick={close}>{t('common.cancel')}</button>
          </div>
        </div>
      </dialog>
    </div>
  );
}
