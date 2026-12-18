import { useState } from 'react';
import Icon from './Icon';
import { EVENTS, KIND_GROUP, todayISO, fmtDate } from '../content';
import { navigate } from '../router';
import { t, langInfo } from '../i18n';
import './calendar.css';

const pad = (n) => String(n).padStart(2, '0');
const iso = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
const parse = (s) => new Date(`${s}T00:00:00`);
const daysFrom = (a, b) => Math.round((parse(b) - parse(a)) / 86400000);
const fmt = (date, opts) => date.toLocaleDateString(langInfo().htmlLang, opts);

function monthsOf(events) {
  const keys = [...new Set(events.map((e) => e.date.slice(0, 7)))].sort();
  return keys.map((key) => {
    const [y, m] = key.split('-').map(Number);
    return { key, y, m: m - 1 };
  });
}

function status(e, today, nextId) {
  if (e.date < today) return { label: t('calendar.done'), tone: 'done' };
  const n = daysFrom(today, e.date);
  if (n === 0) return { label: t('calendar.today'), tone: 'next' };
  if (e.id === nextId) return { label: t('calendar.nextUp'), tone: 'next' };
  if (n === 1) return { label: t('calendar.tomorrow'), tone: 'soon' };
  return { label: t('calendar.inDays', { count: n }), tone: 'soon' };
}

function CalendarRow({ event, today, nextId, tour }) {
  const d = fmtDate(event.date);
  const group = KIND_GROUP[event.kindId];
  const s = status(event, today, nextId);
  return (
    <button type="button" className="event-card cal-row" data-tour={tour} onClick={() => navigate(`/event/${event.id}`)}>
      <div className={`date-block group-${group}`}>
        <span>{d.dow}</span>
        <b>{d.day}</b>
      </div>
      <div className="event-body">
        <span className={`cal-group group-${group}`}>{t(`calendar.group.${group}`)}</span>
        <h3>{event.title}</h3>
        <p><Icon name="clock" size={14} />{event.time}</p>
      </div>
      <div className="cal-row-end">
        <span className={`cal-status ${s.tone}`}>{s.label}</span>
        <Icon name="right" className="chev" />
      </div>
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
  if (!months.length) return null;

  const M = months[monthIdx];
  const monthDate = new Date(M.y, M.m, 1);
  const monthLabel = fmt(monthDate, { month: 'long', year: 'numeric' });
  const monthShort = fmt(monthDate, { month: 'short' });
  const monthEvents = events.filter((e) => e.date.startsWith(M.key));
  const byDate = {};
  for (const e of monthEvents) (byDate[e.date] ||= []).push(e);

  const offset = (monthDate.getDay() + 6) % 7;
  const days = new Date(M.y, M.m + 1, 0).getDate();
  const cells = Array.from({ length: Math.ceil((offset + days) / 7) * 7 }, (_, i) => i - offset + 1);
  const weekdays = Array.from({ length: 7 }, (_, i) => fmt(new Date(2024, 0, 1 + i), { weekday: 'short' }));

  const shown = selected ? byDate[selected] || [] : monthEvents;
  const count = shown.length === 1 ? t('calendar.count.one') : t('calendar.count.other', { count: shown.length });

  const pickMonth = (i) => {
    setMonthIdx(i);
    setSelected(null);
  };

  return (
    <div className="cal">
      <div className="cal-tabs" role="tablist" aria-label={t('calendar.months')}>
        {months.map((x, i) => (
          <button
            key={x.key}
            type="button"
            role="tab"
            aria-selected={i === monthIdx}
            className={i === monthIdx ? 'active' : ''}
            onClick={() => pickMonth(i)}
          >
            {fmt(new Date(x.y, x.m, 1), { month: 'short' })}
          </button>
        ))}
      </div>

      <div className="cal-card">
        <div className="cal-grid cal-weekdays" aria-hidden="true">
          {weekdays.map((w) => <span key={w}>{w}</span>)}
        </div>
        <div className="cal-grid">
          {cells.map((day, i) => {
            if (day < 1 || day > days) return <span key={i} />;
            const date = iso(M.y, M.m, day);
            const evs = byDate[date] || [];
            const isToday = date === today;
            const label = [
              fmt(parse(date), { weekday: 'long', day: 'numeric', month: 'long' }),
              isToday && t('calendar.today'),
              evs.length ? evs.map((e) => `${t(`calendar.group.${KIND_GROUP[e.kindId]}`)}: ${e.title}`).join('; ') : t('calendar.noEvents'),
            ].filter(Boolean).join(', ');
            const cls = ['cal-day', evs.length && 'has-events', isToday && 'is-today', date < today && 'is-past', date === selected && 'is-selected'];
            return (
              <button
                key={date}
                type="button"
                className={cls.filter(Boolean).join(' ')}
                aria-label={label}
                aria-pressed={date === selected}
                onClick={() => setSelected(date)}
              >
                <span>{day}</span>
                <span className="cal-dots">
                  {evs.map((e) => <i key={e.id} className={`group-${KIND_GROUP[e.kindId]}`} />)}
                </span>
              </button>
            );
          })}
        </div>
        <div className="cal-legend">
          {['handson', 'food', 'walk'].map((g) => (
            <span key={g}><i className={`group-${g}`} />{t(`calendar.group.${g}`)}</span>
          ))}
          <span><i className="today" />{t('calendar.today')}</span>
        </div>
      </div>
      {!selected && <p className="cal-hint">{t('calendar.hint')}</p>}

      <div className="cal-list" aria-live="polite">
        <h2 className="month">{selected ? fmtDate(selected).full : t('calendar.inMonth', { month: monthLabel })}</h2>
        <p className="section-sub">
          {selected ? `${shown.length ? `${count} · ` : ''}${t('calendar.showMonth', { month: monthShort })}` : count}
        </p>
        {selected && !shown.length && <div className="cal-empty">{t('calendar.nothing')}</div>}
        <div className="stack">
          {shown.map((e) => <CalendarRow key={e.id} event={e} today={today} nextId={nextId} tour={e.id === focusId ? tour : undefined} />)}
        </div>
      </div>
    </div>
  );
}
