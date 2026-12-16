import { addDays, getActivityMeta, getAllActivities, weekdayShort, ymd } from './presets.js';

export const HOUR_PX = 44;
const MIN_VISUAL_MIN = 22; // shortest event height on the grid, in minutes

const CAL_META = {
  google: { label: 'Google', color: '#38BDF8' },
  outlook: { label: 'Outlook', color: '#F59E0B' },
  other: { label: '日历', color: '#A78BFA' },
};

// Events whose activity can't be told get a neutral gray.
export const OTHER_ACTIVITY = { name: 'Other', emoji: '•', color: '#94A3B8' };

// Title keywords beyond each activity's own name and aliases (earliest match in the title wins).
const TITLE_KEYWORDS = [
  ['Study', ['class', 'homework', 'lecture', 'exam', 'course', 'assignment', '上课', '作业', '考试', '讲座']],
  ['Research', ['lab', 'experiment', '实验室', '组会']],
  ['Maimai', ['maimai', '舞萌']],
  ['Food', ['lunch', 'dinner', 'breakfast', 'brunch', 'meal']],
  ['Chores', ['aeon', 'shopping', 'grocery', 'groceries', 'supermarket', 'laundry', '购物', '买菜', '超市']],
  ['Sleep', ['nap']],
  ['Shower', ['bath']],
  ['Walking', ['walk']],
  ['Travel', ['flight', 'trip']],
  ['Gaming', ['game']],
  ['Watching', ['movie', 'film', 'anime']],
];

const ACTIVITY_LINE_RE = /^[ \t]*(?:activity|活动)[ \t]*[:：][ \t]*(.+?)[ \t]*$/im;
const ASCII_RE = /^[\x20-\x7e]+$/;

let keywordCache = { acts: null, matchers: [] };

function escapeRe(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

// Matchers are rebuilt whenever the activity registry changes (custom activities from the Sheet).
function titleMatchers() {
  const acts = getAllActivities();
  if (keywordCache.acts === acts) return keywordCache.matchers;
  const byName = new Map(acts.map((a) => [a.name.toLowerCase(), a]));
  const pairs = [];
  for (const act of acts) {
    pairs.push([act, act.name]);
    for (const alias of act.aliases || []) if ([...String(alias)].length >= 2) pairs.push([act, String(alias)]);
  }
  for (const [name, words] of TITLE_KEYWORDS) {
    const act = byName.get(name.toLowerCase());
    if (act) for (const w of words) pairs.push([act, w]);
  }
  const seen = new Set();
  const matchers = [];
  for (const [act, word] of pairs) {
    const kw = word.trim().toLowerCase();
    if (!kw || seen.has(kw)) continue;
    seen.add(kw);
    // ASCII words must stand alone ("lab" matches "Lab meeting", not "label"); plural -s/-es is allowed.
    const re = ASCII_RE.test(kw) ? new RegExp(`(^|[^a-z0-9])(${escapeRe(kw)})(?:e?s)?(?=[^a-z0-9]|$)`, 'i') : null;
    matchers.push({ act, kw, re });
  }
  keywordCache = { acts, matchers };
  return matchers;
}

function activityInfo(act, source) {
  return { name: act.name, emoji: act.emoji || '•', color: act.color, source };
}

/**
 * Which time-log activity an event belongs to:
 * 1. an "Activity: <name>" line in the description (names and aliases both work),
 * 2. else the earliest keyword found in the title,
 * 3. else "Other" (gray).
 * source is 'note' | 'title' | 'none'.
 */
export function eventActivity(title, description) {
  const line = ACTIVITY_LINE_RE.exec(String(description || ''));
  if (line) {
    const wanted = line[1].trim();
    if (/^other$|^其他$/i.test(wanted)) return { ...OTHER_ACTIVITY, source: 'note' };
    const meta = getActivityMeta(wanted);
    if (meta) return activityInfo(meta, 'note');
  }
  const text = String(title || '');
  const lower = text.toLowerCase();
  let best = null;
  for (const m of titleMatchers()) {
    let pos = -1;
    if (m.re) {
      const hit = m.re.exec(text);
      if (hit) pos = hit.index + hit[1].length;
    } else {
      pos = lower.indexOf(m.kw);
    }
    if (pos < 0) continue;
    if (!best || pos < best.pos || (pos === best.pos && m.kw.length > best.len)) best = { pos, len: m.kw.length, act: m.act };
  }
  if (best) return activityInfo(best.act, 'title');
  return { ...OTHER_ACTIVITY, source: 'none' };
}

// Activities shown in the given days, in the app's activity order, with Other last.
export function activityLegend(events, days) {
  const present = new Map();
  for (const ev of eventsInRange(events, days)) {
    if (!present.has(ev.activity)) present.set(ev.activity, { name: ev.activity, color: ev.color, emoji: ev.activityEmoji });
  }
  const order = new Map(getAllActivities().map((a, i) => [a.name, i]));
  return [...present.values()].sort((a, b) => (order.get(a.name) ?? 999) - (order.get(b.name) ?? 999));
}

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
    const title = String(raw.title ?? raw.summary ?? raw.name ?? '').trim() || '(无标题)';
    const description = String(raw.description || '').trim();
    const act = eventActivity(title, description);
    events.push({
      id: String(raw.id || `ev_${idx}`),
      title,
      start,
      end,
      allDay,
      calKey: cal.key,
      calLabel: cal.key === 'other' ? cal.name : meta.label,
      calColor: meta.color,
      activity: act.name,
      activityEmoji: act.emoji,
      activitySource: act.source,
      color: act.color,
      location: String(raw.location || '').trim(),
      description,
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
        chip.setAttribute('aria-label', `${ev.title}（${ev.activity}）`);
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
      block.setAttribute('aria-label', `${ev.title}（${ev.activity}）${clock(ev.start)}–${clock(ev.end)}`);

      // Fit title / activity / time / location to the block height so nothing is cut mid-line.
      // Priority: one title line, then the activity label, then the time, then more title lines.
      const titleLineH = compact ? 11.4 : 13.2;
      const metaLineH = compact ? 10.8 : 12;
      let room = heightPx - 4 - titleLineH;
      const showAct = room >= metaLineH + 1;
      if (showAct) room -= metaLineH + 1;
      const showTime = room >= metaLineH + 1;
      if (showTime) room -= metaLineH + 1;
      const showLoc = !compact && Boolean(ev.location) && room >= titleLineH + metaLineH + 1;
      if (showLoc) room -= metaLineH + 1;
      const titleLines = 1 + Math.max(0, Math.floor(room / titleLineH));
      const titleEl = node('span', 'cal-ev-title', ev.title);
      titleEl.style.setProperty('-webkit-line-clamp', String(titleLines));
      block.appendChild(titleEl);
      if (showAct) block.appendChild(node('span', 'cal-ev-act', ev.activity));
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
