import { addDays, weekdayShort, ymd } from './presets.js';

export const HOUR_PX = 44;
const MIN_VISUAL_MIN = 22; // shortest event height on the grid, in minutes

const CAL_META = {
  google: { label: 'Google', color: '#38BDF8' },
  outlook: { label: 'Outlook', color: '#F59E0B' },
  other: { label: '日历', color: '#A78BFA' },
};

const DATE_ONLY_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})$/;
const NAIVE_RE = /^(\d{4})-(\d{1,2})-(\d{1,2})[ T](\d{1,2}):(\d{2})(?::(\d{2}))?$/;

function startOfDay(d) {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

export function fromYmd(str) {
  const m = String(str || '').match(DATE_ONLY_RE);
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : startOfDay(new Date());
}

// Parses any date/time shape the backend might send into a local Date.
// Date-only strings ("2026-12-16") and zone-less strings ("2026-12-16 10:30")
// are read as local time on purpose: Safari rejects the space form and would
// otherwise treat date-only strings as UTC midnight.
export function parseWhen(v) {
  if (v === null || v === undefined || v === '') return null;
  if (v instanceof Date) return Number.isNaN(v.getTime()) ? null : { date: v, dateOnly: false };
  if (typeof v === 'number') {
    const d = new Date(v);
    return Number.isNaN(d.getTime()) ? null : { date: d, dateOnly: false };
  }
  if (typeof v === 'object') {
    if (v.dateTime) return parseWhen(v.dateTime);
    if (v.date) return parseWhen(v.date);
    return null;
  }
  const s = String(v).trim();
  let m = s.match(DATE_ONLY_RE);
  if (m) return { date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])), dateOnly: true };
  m = s.match(NAIVE_RE);
  if (m) {
    return {
      date: new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]), Number(m[4]), Number(m[5]), Number(m[6] || 0)),
      dateOnly: false,
    };
  }
  const d = new Date(s);
  return Number.isNaN(d.getTime()) ? null : { date: d, dateOnly: false };
}

export function dateKeyOf(v) {
  const p = parseWhen(v);
  return p ? ymd(p.date) : '';
}

function isTruthyFlag(v) {
  return v === true || v === 1 || /^(true|yes|1)$/i.test(String(v ?? ''));
}

function calKeyOf(raw) {
  const name = String(raw.cal ?? raw.calendar ?? raw.calendarName ?? raw.source ?? '').trim();
  if (/outlook|ics|school|学校/i.test(name)) return { key: 'outlook', name };
  if (!name || /google|gmail|primary|主日历/i.test(name)) return { key: 'google', name };
  return { key: 'other', name };
}

export function isGoogleRaw(raw) {
  return Boolean(raw) && typeof raw === 'object' && calKeyOf(raw).key === 'google';
}

export function normalizeCalendarEvents(list) {
  const events = [];
  let invalid = 0;
  const rows = Array.isArray(list) ? list : [];

  rows.forEach((raw, idx) => {
    if (!raw || typeof raw !== 'object') {
      invalid += 1;
      return;
    }
    const s = parseWhen(raw.start ?? raw.startTime ?? raw.start_time ?? raw.begin);
    if (!s) {
      invalid += 1;
      return;
    }
    const e = parseWhen(raw.end ?? raw.endTime ?? raw.end_time);
    const allDay = isTruthyFlag(raw.allDay ?? raw.all_day ?? raw.isAllDay) || s.dateOnly;

    let start = s.date;
    let end = e ? e.date : null;
    if (allDay) {
      start = startOfDay(start);
      if (e && !e.dateOnly && (e.date.getHours() || e.date.getMinutes())) {
        end = addDays(startOfDay(e.date), 1);
      } else {
        end = end ? startOfDay(end) : null;
      }
      if (!end || end <= start) end = addDays(start, 1);
    } else if (!end || end <= start) {
      end = new Date(start.getTime() + 30 * 60000);
    }

    const cal = calKeyOf(raw);
    const meta = CAL_META[cal.key];
    events.push({
      id: String(raw.id || `ev_${idx}`),
      title: String(raw.title ?? raw.summary ?? raw.name ?? '').trim() || '(无标题)',
      start,
      end,
      allDay,
      calKey: cal.key,
      calLabel: cal.key === 'other' ? cal.name : meta.label,
      color: meta.color,
      location: String(raw.location || '').trim(),
      description: String(raw.description || '').trim(),
      recurring: isTruthyFlag(raw.recurring),
    });
  });

  events.sort((a, b) => a.start - b.start || b.end - a.end);
  return { events, invalid, total: rows.length };
}

export function calendarDays(view, anchorYmd) {
  const anchor = fromYmd(anchorYmd);
  if (view === 'week') {
    const mon = addDays(anchor, -((anchor.getDay() + 6) % 7));
    return Array.from({ length: 7 }, (_, i) => addDays(mon, i));
  }
  return Array.from({ length: 3 }, (_, i) => addDays(anchor, i));
}

function pad2(n) {
  return String(n).padStart(2, '0');
}

export function clock(d) {
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`;
}

export function dayLabel(d) {
  return `${d.getMonth() + 1}月${d.getDate()}日 ${weekdayShort(d)}`;
}

export function rangeLabel(days) {
  const a = days[0];
  const b = days[days.length - 1];
  const yearPrefix = a.getFullYear() !== new Date().getFullYear() ? `${a.getFullYear()}年` : '';
  if (a.getMonth() === b.getMonth()) {
    return `${yearPrefix}${a.getMonth() + 1}月${a.getDate()}日 – ${b.getDate()}日`;
  }
  return `${yearPrefix}${a.getMonth() + 1}月${a.getDate()}日 – ${b.getMonth() + 1}月${b.getDate()}日`;
}

export function formatEventWhen(ev) {
  if (ev.allDay) {
    const lastDay = addDays(ev.end, -1);
    return ymd(lastDay) === ymd(ev.start)
      ? `${dayLabel(ev.start)} · 全天`
      : `${dayLabel(ev.start)} – ${dayLabel(lastDay)} · 全天`;
  }
  if (ymd(ev.start) === ymd(new Date(ev.end.getTime() - 1))) {
    return `${dayLabel(ev.start)} · ${clock(ev.start)} – ${clock(ev.end)}`;
  }
  return `${dayLabel(ev.start)} ${clock(ev.start)} – ${dayLabel(ev.end)} ${clock(ev.end)}`;
}

export function eventsInRange(events, days) {
  const from = startOfDay(days[0]);
  const to = addDays(startOfDay(days[days.length - 1]), 1);
  return events.filter((ev) => ev.start < to && ev.end > from);
}

// Places overlapping timed segments side by side, like Google Calendar.
function layoutColumns(segs) {
  segs.sort((a, b) => a.startMin - b.startMin || b.endMin - a.endMin);
  const out = [];
  let cluster = [];
  let clusterEnd = -1;
  const flush = () => {
    const colEnds = [];
    for (const s of cluster) {
      let c = colEnds.findIndex((end) => end <= s.startMin);
      if (c < 0) {
        c = colEnds.length;
        colEnds.push(s.visEnd);
      } else {
        colEnds[c] = s.visEnd;
      }
      s.col = c;
    }
    for (const s of cluster) s.cols = colEnds.length;
    out.push(...cluster);
    cluster = [];
    clusterEnd = -1;
  };
  for (const s of segs) {
    if (cluster.length && s.startMin >= clusterEnd) flush();
    cluster.push(s);
    clusterEnd = Math.max(clusterEnd, s.visEnd);
  }
  if (cluster.length) flush();
  return out;
}

function segmentsForDay(events, day) {
  const d0 = startOfDay(day);
  const d1 = addDays(d0, 1);
  const segs = [];
  for (const ev of events) {
    if (ev.allDay || ev.start >= d1 || ev.end <= d0) continue;
    const s = ev.start > d0 ? ev.start : d0;
    const e = ev.end < d1 ? ev.end : d1;
    const startMin = (s - d0) / 60000;
    const endMin = (e - d0) / 60000;
    segs.push({
      ev,
      startMin,
      endMin,
      visEnd: Math.min(1440, Math.max(endMin, startMin + MIN_VISUAL_MIN)),
    });
  }
  return layoutColumns(segs);
}

function allDayForDay(events, day) {
  const d0 = startOfDay(day);
  const d1 = addDays(d0, 1);
  return events.filter((ev) => ev.allDay && ev.start < d1 && ev.end > d0);
}

function node(tag, className, text) {
  const n = document.createElement(tag);
  if (className) n.className = className;
  if (text !== undefined && text !== null) n.textContent = text;
  return n;
}

export function defaultScrollTop(days, events, now = new Date()) {
  const todayKey = ymd(now);
  if (days.some((d) => ymd(d) === todayKey)) {
    const hours = now.getHours() + now.getMinutes() / 60;
    return Math.max(0, (hours - 1.5) * HOUR_PX);
  }
  const first = eventsInRange(events, days).find((ev) => !ev.allDay);
  const hour = first ? Math.max(0, first.start.getHours() - 0.5) : 7;
  return Math.min(hour, 16) * HOUR_PX;
}

// Renders a 0:00–24:00 time grid for the given days. Returns the scroll container.
export function renderTimeGrid(container, { days, events, view = '3day', now = new Date(), onEventTap, onSlotTap }) {
  container.replaceChildren();
  container.classList.toggle('week', view === 'week');
  container.style.setProperty('--days', String(days.length));
  container.style.setProperty('--hour-h', `${HOUR_PX}px`);

  const todayKey = ymd(now);
  const compact = view === 'week';
  const tap = (ev) => () => { if (onEventTap) onEventTap(ev); };

  // Day header row
  const headRow = node('div', 'cal-head-row');
  headRow.appendChild(node('div', 'cal-gutter-head'));
  for (const d of days) {
    const head = node('div', `cal-day-head${ymd(d) === todayKey ? ' today' : ''}`);
    head.append(
      node('span', 'wk', weekdayShort(d).replace('周', compact ? '' : '周')),
      node('span', 'num', String(d.getDate())),
    );
    headRow.appendChild(head);
  }
  container.appendChild(headRow);

  // All-day row (only when needed)
  const allDayLists = days.map((d) => allDayForDay(events, d));
  if (allDayLists.some((l) => l.length)) {
    const row = node('div', 'cal-allday-row');
    row.appendChild(node('div', 'cal-gutter-label', '全天'));
    allDayLists.forEach((list) => {
      const cell = node('div', 'cal-allday-cell');
      const maxShown = 2;
      list.slice(0, list.length > maxShown + 1 ? maxShown : list.length).forEach((ev) => {
        const chip = node('button', 'cal-chip', ev.title);
        chip.type = 'button';
        chip.style.setProperty('--ev-c', ev.color);
        chip.addEventListener('click', tap(ev));
        cell.appendChild(chip);
      });
      if (list.length > maxShown + 1) {
        const more = node('button', 'cal-chip more', `+${list.length - maxShown}`);
        more.type = 'button';
        more.style.setProperty('--ev-c', 'var(--muted)');
        more.addEventListener('click', tap(list[maxShown]));
        cell.appendChild(more);
      }
      row.appendChild(cell);
    });
    container.appendChild(row);
  }

  // Scrollable 24h body
  const scroller = node('div', 'cal-scroll');
  const body = node('div', 'cal-body');
  body.style.height = `${24 * HOUR_PX}px`;

  const gutter = node('div', 'cal-gutter');
  for (let h = 1; h < 24; h++) {
    const lbl = node('span', 'cal-hour', `${h}:00`);
    lbl.style.top = `${h * HOUR_PX}px`;
    gutter.appendChild(lbl);
  }
  body.appendChild(gutter);

  for (const d of days) {
    const isToday = ymd(d) === todayKey;
    const col = node('div', `cal-col${isToday ? ' today' : ''}`);
    for (const seg of segmentsForDay(events, d)) {
      const { ev } = seg;
      const block = node('button', `cal-ev${ev.end <= now ? ' past' : ''}`);
      block.type = 'button';
      const heightPx = Math.max(14, ((seg.visEnd - seg.startMin) / 60) * HOUR_PX - 1);
      block.style.setProperty('--ev-c', ev.color);
      block.style.top = `${(seg.startMin / 60) * HOUR_PX}px`;
      block.style.height = `${heightPx}px`;
      block.style.left = `calc(${(seg.col / seg.cols) * 100}% + 1px)`;
      block.style.width = `calc(${100 / seg.cols}% - 2px)`;
      block.setAttribute('aria-label', `${ev.title} ${clock(ev.start)}–${clock(ev.end)}`);

      // Fit title / time / location to the block height so nothing is cut mid-line.
      const titleLineH = compact ? 11.4 : 13.2;
      const metaLineH = compact ? 10.8 : 12;
      const avail = heightPx - 4;
      const showTime = avail >= titleLineH + metaLineH + 1;
      const showLoc = !compact && Boolean(ev.location) && avail >= titleLineH * 2 + metaLineH * 2 + 2;
      const titleLines = Math.max(
        1,
        Math.floor((avail - (showTime ? metaLineH + 1 : 0) - (showLoc ? metaLineH + 1 : 0)) / titleLineH),
      );
      const titleEl = node('span', 'cal-ev-title', ev.title);
      titleEl.style.setProperty('-webkit-line-clamp', String(titleLines));
      block.appendChild(titleEl);
      if (showTime) {
        const timeText = compact ? clock(ev.start) : `${clock(ev.start)}–${clock(ev.end)}`;
        block.appendChild(node('span', 'cal-ev-time', timeText));
      }
      if (showLoc) block.appendChild(node('span', 'cal-ev-loc', ev.location));
      block.addEventListener('click', tap(ev));
      col.appendChild(block);
    }
    if (onSlotTap) {
      // Tap an empty slot to create an event there (rounded down to the half hour).
      col.addEventListener('click', (e) => {
        if (e.target.closest('.cal-ev')) return;
        const rect = col.getBoundingClientRect();
        const mins = Math.floor(((e.clientY - rect.top) / HOUR_PX) * 2) * 30;
        onSlotTap(d, Math.min(1410, Math.max(0, mins)));
      });
    }
    if (isToday) {
      const nowLine = node('div', 'cal-now');
      nowLine.style.top = `${((now.getHours() * 60 + now.getMinutes()) / 60) * HOUR_PX}px`;
      col.appendChild(nowLine);
    }
    body.appendChild(col);
  }

  scroller.appendChild(body);
  container.appendChild(scroller);
  return scroller;
}
