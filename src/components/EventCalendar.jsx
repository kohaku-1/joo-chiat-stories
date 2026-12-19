import { useState } from 'react';
import Icon from './Icon';
import { EVENTS, KIND_GROUP, todayISO, fmtDate } from '../content';
import { navigate } from '../router';
import { useLocalState } from '../store';
import { t, langInfo } from '../i18n';
import './calendar.css';

const GROUPS = ['handson', 'food', 'walk'];
const MAX_CHIPS = 2;
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const fmt = (date, opts) => date.toLocaleDateString(langInfo().htmlLang, opts);
const groupOf = (e) => KIND_GROUP[e.kindId];

function monthsOf(events) {
  return [...new Set(events.map((e) => e.date.slice(0, 7)))].sort().map((key) => {
    const [y, m] = key.split('-').map(Number);
    return { key, y, m: m - 1 };
  });
}

function AgendaEvent({ event, today, nextId, tour, added }) {
  const tag = event.date === today ? t('calendar.today') : event.id === nextId ? t('calendar.nextUp') : null;
  return (
    <button
      type="button"
      className={`agenda-event group-${groupOf(event)} ${event.date < today ? 'is-past' : ''}`}
      data-tour={tour}
      onClick={() => navigate(`/event/${event.id}`)}
    >
      <span className="agenda-event-main">
        <b>{event.title}</b>
        <span>{event.time} · {event.place}</span>
      </span>
      {tag && <span className="agenda-tag">{tag}</span>}
      {added && <Icon name="check" size={16} className="agenda-added" />}
    </button>
  );
}

export default function EventCalendar({ events = EVENTS, 'data-tour': tour }) {
  const today = todayISO();
  const nextId = events.find((e) => e.date >= today)?.id;
  const focusId = nextId ?? events.at(-1)?.id;
  const months = monthsOf(events);
  const focusKey = events.find((e) => e.id === focusId)?.date.slice(0, 7);
  const [monthIdx, setMonthIdx] = useState(Math.max(0, months.findIndex((x) => x.key === focusKey)));
  const [selected, setSelected] = useState(null);
  const [added] = useLocalState('jcs-calendar', {});
  if (!months.length) return null;

  const M = months[monthIdx];
  const first = new Date(M.y, M.m, 1);
  const offset = (first.getDay() + 6) % 7;
  const days = new Date(M.y, M.m + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => new Date(M.y, M.m, i - offset + 1));
  const weekdays = Array.from({ length: 7 }, (_, i) => fmt(new Date(2024, 0, 1 + i), { weekday: 'short' }));
  const byDate = {};
  for (const e of events) (byDate[e.date] ||= []).push(e);

  const todayIdx = months.findIndex((x) => x.key === today.slice(0, 7));
  const go = (i) => {
    setMonthIdx(i);
    setSelected(null);
  };
  const agendaDates = selected ? [selected] : Object.keys(byDate).filter((d) => d.startsWith(M.key)).sort();

  return (
    <div className="cal">
      <div className="cal-card">
        <div className="cal-head">
          <h2 aria-live="polite">{fmt(first, { month: 'long', year: 'numeric' })}</h2>
          {todayIdx >= 0 && (
            <button type="button" className="cal-today-btn" onClick={() => go(todayIdx)}>{t('calendar.today')}</button>
          )}
          <button type="button" className="icon-btn" aria-label={t('calendar.prev')} disabled={monthIdx === 0} onClick={() => go(monthIdx - 1)}>
            <Icon name="left" />
          </button>
          <button type="button" className="icon-btn" aria-label={t('calendar.next')} disabled={monthIdx === months.length - 1} onClick={() => go(monthIdx + 1)}>
            <Icon name="right" />
          </button>
        </div>

        <div className="cal-grid cal-weekdays" aria-hidden="true">
          {weekdays.map((w) => <span key={w}>{w}</span>)}
        </div>
        <div className="cal-grid cal-month">
          {cells.map((d) => {
            const date = isoOf(d);
            const inMonth = d.getMonth() === M.m;
            const evs = inMonth ? byDate[date] || [] : [];
            const label = [
              fmt(d, { weekday: 'long', day: 'numeric', month: 'long' }),
              date === today && t('calendar.today'),
              evs.length ? evs.map((e) => e.title).join('; ') : t('calendar.noEvents'),
            ].filter(Boolean).join(', ');
            const cls = ['cal-cell', !inMonth && 'is-outside', date === today && 'is-today', date < today && 'is-past', date === selected && 'is-selected'];
            return (
              <button
                key={date}
                type="button"
                className={cls.filter(Boolean).join(' ')}
                aria-label={label}
                aria-pressed={date === selected}
                disabled={!inMonth}
                onClick={() => setSelected(date === selected ? null : date)}
              >
                <span className="cal-num">{d.getDate()}</span>
                {evs.slice(0, MAX_CHIPS).map((e) => (
                  <span key={e.id} className={`cal-chip group-${groupOf(e)}`}>{e.title}</span>
                ))}
                {evs.length > MAX_CHIPS && <span className="cal-more">{t('calendar.more', { count: evs.length - MAX_CHIPS })}</span>}
              </button>
            );
          })}
        </div>

        <div className="cal-legend">
          {GROUPS.map((g) => (
            <span key={g}><i className={`group-${g}`} />{t(`calendar.group.${g}`)}</span>
          ))}
        </div>
      </div>

      <div className="agenda" aria-live="polite">
        {selected && (
          <button type="button" className="link small agenda-back" onClick={() => setSelected(null)}>
            <Icon name="left" size={16} /> {t('calendar.wholeMonth', { month: fmt(first, { month: 'long' }) })}
          </button>
        )}
        {agendaDates.map((date) => {
          const d = fmtDate(date);
          const evs = byDate[date] || [];
          return (
            <div key={date} className={`agenda-day ${date === today ? 'is-today' : ''}`}>
              <div className="agenda-date">
                <span>{d.dow}</span>
                <b>{d.day}</b>
              </div>
              <div className="agenda-events">
                {evs.length ? (
                  evs.map((e) => (
                    <AgendaEvent key={e.id} event={e} today={today} nextId={nextId} tour={e.id === focusId ? tour : undefined} added={Boolean(added[e.id])} />
                  ))
                ) : (
                  <p className="agenda-empty">{t('calendar.nothing')}</p>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
