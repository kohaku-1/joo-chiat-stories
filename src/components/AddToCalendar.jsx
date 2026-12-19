import { useRef, useState } from 'react';
import Icon from './Icon';
import { fmtDate } from '../content';
import { appUrl } from '../router';
import { useLocalState } from '../store';
import { buildIcs, googleSubscribeUrl, googleUrl } from '../calendar/ics';
import { t } from '../i18n';
import './addcal.css';

const SEASON = 'season';
const feedUrl = () => `${window.location.origin}/api/calendar`;

function download(event) {
  const ics = buildIcs([event], { link: (id) => appUrl(`/event/${id}`) });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
  a.download = `${event.id}.ics`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

function Option({ icon, label, text, onClick }) {
  return (
    <button type="button" className="addcal-option" onClick={onClick}>
      <span className="addcal-icon"><Icon name={icon} /></span>
      <span>
        <b>{label}</b>
        <small>{text}</small>
      </span>
      <Icon name="right" className="chev" />
    </button>
  );
}

export default function AddToCalendar({ event }) {
  const dialog = useRef(null);
  const [added, setAdded] = useLocalState('jcs-calendar', {});
  const [season, setSeason] = useState(!event);
  const key = event ? event.id : SEASON;
  const done = Boolean(added[key]);

  const open = () => {
    setSeason(!event);
    dialog.current.showModal();
  };
  const close = () => dialog.current.close();
  const mark = (k) => setAdded((s) => (s[k] ? s : { ...s, [k]: Date.now() }));
  const run = (k, action) => {
    action();
    mark(k);
    close();
  };

  return (
    <>
      <button type="button" className={`btn btn-block addcal-btn ${done ? 'is-done' : ''}`} onClick={open}>
        <Icon name={done ? 'check' : 'calendar'} /> {done ? t(event ? 'addcal.added' : 'addcal.seasonAdded') : t(event ? 'addcal.button' : 'addcal.seasonButton')}
      </button>

      <dialog
        ref={dialog}
        className="addcal-dialog"
        aria-labelledby="addcal-title"
        onClick={(e) => { if (e.target === e.currentTarget) close(); }}
      >
        <div className="addcal-inner">
          <h2 id="addcal-title">{t(season ? 'addcal.seasonTitle' : 'addcal.title')}</h2>
          {!season && <p className="addcal-what">{event.title} · {fmtDate(event.date).full} · {event.time}</p>}
          {season && <p className="addcal-what">{t('addcal.subText')}</p>}
          <div className="addcal-options">
            {season ? (
              <>
                <Option icon="calendar" label={t('addcal.google')} text={t('addcal.googleSub')}
                  onClick={() => run(SEASON, () => window.open(googleSubscribeUrl(feedUrl()), '_blank', 'noopener'))} />
                <Option icon="refresh" label={t('addcal.file')} text={t('addcal.fileSub')}
                  onClick={() => run(SEASON, () => { window.location.href = feedUrl().replace(/^https?:/, 'webcal:'); })} />
              </>
            ) : (
              <>
                <Option icon="calendar" label={t('addcal.google')} text={t('addcal.googleText')}
                  onClick={() => run(event.id, () => window.open(googleUrl(event, appUrl(`/event/${event.id}`)), '_blank', 'noopener'))} />
                <Option icon="download" label={t('addcal.file')} text={t('addcal.fileText')}
                  onClick={() => run(event.id, () => download(event))} />
                <Option icon="refresh" label={t('addcal.season')} text={t('addcal.subText')} onClick={() => setSeason(true)} />
              </>
            )}
          </div>
          <button type="button" className="btn btn-ghost btn-block" onClick={close}>{t('common.close')}</button>
        </div>
      </dialog>
    </>
  );
}
