// Calendar exports for events: Google Calendar links and iCalendar (.ics) files.
// Plain JS so the /api/calendar feed can use it under node too.
const SG_OFFSET_HOURS = 8;
const pad = (n) => String(n).padStart(2, '0');

export function eventTimes({ date, time }) {
  const [y, m, d] = date.split('-').map(Number);
  const [, sh, sm, eh, em] = time.match(/(\d{1,2}):(\d{2})\D+(\d{1,2}):(\d{2})/) || [null, 10, 0, 12, 0];
  const at = (h, min) => new Date(Date.UTC(y, m - 1, d, Number(h) - SG_OFFSET_HOURS, Number(min)));
  return { start: at(sh, sm), end: at(eh, em) };
}

const utc = (dt) =>
  `${dt.getUTCFullYear()}${pad(dt.getUTCMonth() + 1)}${pad(dt.getUTCDate())}T${pad(dt.getUTCHours())}${pad(dt.getUTCMinutes())}00Z`;

const where = (e) => (e.place ? `${e.place}, Singapore` : 'Joo Chiat, Singapore');
const about = (e, link) => [e.blurb, link].filter(Boolean).join('\n\n');

export function googleUrl(e, link) {
  const { start, end } = eventTimes(e);
  const q = new URLSearchParams({
    action: 'TEMPLATE',
    text: e.title,
    dates: `${utc(start)}/${utc(end)}`,
    details: about(e, link),
    location: where(e),
    ctz: 'Asia/Singapore',
  });
  return `https://calendar.google.com/calendar/render?${q}`;
}

export const googleSubscribeUrl = (feedUrl) =>
  `https://calendar.google.com/calendar/render?cid=${encodeURIComponent(feedUrl.replace(/^https?:/, 'webcal:'))}`;

const escape = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\r?\n/g, '\\n');

// Lines longer than 75 bytes continue on the next line after a space (RFC 5545).
function fold(line) {
  const bytes = (s) => new TextEncoder().encode(s).length;
  let out = '';
  let cur = '';
  for (const ch of line) {
    if (bytes(cur + ch) > (out ? 74 : 75)) {
      out += `${out ? '\r\n ' : ''}${cur}`;
      cur = '';
    }
    cur += ch;
  }
  return out ? `${out}\r\n ${cur}` : cur;
}

export function buildIcs(events, { link = () => '', name = 'Joo Chiat Stories', now = new Date() } = {}) {
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//Joo Chiat Stories//Events//EN',
    'CALSCALE:GREGORIAN',
    'METHOD:PUBLISH',
    `X-WR-CALNAME:${escape(name)}`,
    'X-WR-TIMEZONE:Asia/Singapore',
    'REFRESH-INTERVAL;VALUE=DURATION:PT6H',
    'X-PUBLISHED-TTL:PT6H',
  ];
  for (const e of events) {
    const { start, end } = eventTimes(e);
    const url = link(e.id);
    lines.push(
      'BEGIN:VEVENT',
      `UID:${e.id}@joo-chiat-stories`,
      `DTSTAMP:${utc(now)}`,
      `DTSTART:${utc(start)}`,
      `DTEND:${utc(end)}`,
      `SUMMARY:${escape(e.title)}`,
      `LOCATION:${escape(where(e))}`,
      `DESCRIPTION:${escape(about(e, url))}`,
      ...(url ? [`URL:${url}`] : []),
      `STATUS:${e.cancelled ? 'CANCELLED' : 'CONFIRMED'}`,
      'END:VEVENT',
    );
  }
  lines.push('END:VCALENDAR');
  return `${lines.map(fold).join('\r\n')}\r\n`;
}
