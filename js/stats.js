import {
  activityCategory,
  addDays,
  categoryOrderIndex,
  dur,
  getAllCategories,
  getCategoryMeta,
  sdur,
  ymd,
} from './presets.js';

export function computeTimeSplit(entries, now = new Date(), { dayOffset = 0, weekOffset = 0 } = {}) {
  const safeDayOff = Math.min(0, Math.trunc(Number(dayOffset) || 0));
  const safeWeekOff = Math.min(0, Math.trunc(Number(weekOffset) || 0));
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const targetDay = addDays(t0, safeDayOff);
  const thisMon = addDays(t0, -((t0.getDay() + 6) % 7));
  const targetMon = addDays(thisMon, safeWeekOff * 7);
  const targetWeekEnd = safeWeekOff === 0 ? t0 : addDays(targetMon, 6);
  const range = {
    day: { from: ymd(targetDay), to: ymd(targetDay) },
    week: { from: ymd(targetMon), to: ymd(targetWeekEnd) },
  };
  const periods = { day: 1440, week: 10080 };
  const result = { day: [], week: [] };

  for (const span of ['day', 'week']) {
    const by = new Map();
    for (const e of entries) {
      if (!e || !e.date || e.date < range[span].from || e.date > range[span].to) continue;
      const key = e.activity.toLowerCase();
      const cur = by.get(key) || { activity: e.activity, minutes: 0, category: activityCategory(e.activity) };
      cur.minutes += Number(e.minutes) || 0;
      by.set(key, cur);
    }
    result[span] = [...by.values()]
      .sort((a, b) => {
        const ca = categoryOrderIndex(a.category);
        const cb = categoryOrderIndex(b.category);
        if (ca !== cb) return ca - cb;
        return b.minutes - a.minutes;
      })
      .map((o) => ({
        span,
        activity: o.activity,
        category: o.category,
        minutes: Math.round(o.minutes),
        short: sdur(o.minutes),
        pct: Math.round((1000 * o.minutes) / periods[span]) / 10,
      }));
  }

  return result;
}

export function computeTimeTotal(split, now = new Date(), { dayOffset = 0, weekOffset = 0 } = {}) {
  const safeDayOff = Math.min(0, Math.trunc(Number(dayOffset) || 0));
  const safeWeekOff = Math.min(0, Math.trunc(Number(weekOffset) || 0));
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const elapsedToday = Math.max(0, Math.round((now - t0) / 60000));
  const dayGone = safeDayOff < 0 ? 1440 : elapsedToday;
  const weekGone = safeWeekOff < 0 ? 10080 : (elapsedToday + 1440 * ((t0.getDay() + 6) % 7));

  const out = {};
  for (const span of ['day', 'week']) {
    const period = span === 'day' ? 1440 : 10080;
    const gone = span === 'day' ? dayGone : weekGone;
    const recorded = Math.round((split[span] || []).reduce((s, r) => s + r.minutes, 0));
    const unrec = Math.max(0, gone - recorded);
    const left = Math.max(0, period - Math.max(gone, recorded));
    out[span] = {
      span,
      minutes: recorded,
      short: sdur(recorded),
      elapsed: gone,
      unrec,
      unrecShort: sdur(unrec),
      unrecPct: Math.round((1000 * unrec) / period) / 10,
      left,
      period,
    };
  }
  return out;
}

export function computeGoalProgress(entries, goals, now = new Date()) {
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const mon = addDays(t0, -((t0.getDay() + 6) % 7));
  const byDay = new Map();

  for (const e of entries) {
    if (!e || !e.date || !e.activity) continue;
    const k = `${e.date}|${e.activity.toLowerCase()}`;
    byDay.set(k, (byDay.get(k) || 0) + (Number(e.minutes) || 0));
  }

  const sumRange = (actLower, startDate, daysCount) => {
    let sum = 0;
    for (let i = 0; i < daysCount; i++) {
      sum += byDay.get(`${ymd(addDays(startDate, i))}|${actLower}`) || 0;
    }
    return sum;
  };

  return (Array.isArray(goals) ? goals : [])
    .filter((g) => g && g.activity && Number(g.minutes) > 0)
    .map((g) => {
      const activity = String(g.activity).trim();
      const actLower = activity.toLowerCase();
      const target = Math.round(Number(g.minutes));
      const isWeek = g.period === 'week';
      const isMax = g.kind === 'max';
      const ok = (v) => (isMax ? v <= target : v >= target);
      const since = /^\d{4}-\d{2}-\d{2}$/.test(String(g.since || '')) ? String(g.since) : ymd(t0);
      const done = Math.round(isWeek ? sumRange(actLower, mon, 7) : sumRange(actLower, t0, 1));

      let streak = 0;
      let p = isWeek ? addDays(mon, -7) : addDays(t0, -1);
      while (streak < 400) {
        const endStr = ymd(isWeek ? addDays(p, 6) : p);
        if (endStr < since) break;
        const val = isWeek ? sumRange(actLower, p, 7) : sumRange(actLower, p, 1);
        if (!ok(val)) break;
        streak += 1;
        p = addDays(p, isWeek ? -7 : -1);
      }
      if (!isMax && ok(done)) streak += 1;

      const met = ok(done);
      return {
        id: String(g.id || ''),
        activity,
        period: isWeek ? 'week' : 'day',
        kind: isMax ? 'max' : 'min',
        target,
        targetDur: dur(target),
        done,
        doneDur: dur(done),
        pct: Math.round((100 * done) / target),
        met,
        gap: dur(Math.abs(target - done)),
        streak,
      };
    })
    .sort((a, b) => (a.period === b.period ? a.activity.localeCompare(b.activity) : a.period === 'day' ? -1 : 1));
}

function summarizeWindow(entries, fromStr, toStr, dayCount) {
  const catMin = new Map();
  const actMap = new Map();
  const activeDateSet = new Set();
  let totalMin = 0;
  let sleepMin = 0;

  for (const e of entries) {
    if (!e || !e.date || e.date < fromStr || e.date > toStr) continue;
    const mins = Number(e.minutes) || 0;
    if (mins <= 0) continue;
    const cat = activityCategory(e.activity);
    totalMin += mins;
    activeDateSet.add(e.date);
    catMin.set(cat, (catMin.get(cat) || 0) + mins);
    if (e.activity.toLowerCase() === 'sleep') sleepMin += mins;

    const ak = e.activity.toLowerCase();
    const cur = actMap.get(ak) || { activity: e.activity, category: cat, minutes: 0 };
    cur.minutes += mins;
    actMap.set(ak, cur);
  }

  const workMin = catMin.get('work') || 0;
  const denom = Math.max(1, dayCount);
  const categories = getAllCategories()
    .map((c) => {
      const m = Math.round(catMin.get(c.id) || 0);
      return {
        ...c,
        minutes: m,
        short: sdur(m),
        pct: totalMin > 0 ? Math.round((1000 * m) / totalMin) / 10 : 0,
      };
    })
    .filter((c) => c.minutes > 0 || ['work', 'life', 'joy', 'travel'].includes(c.id));

  const activities = [...actMap.values()]
    .sort((a, b) => b.minutes - a.minutes)
    .map((a) => ({
      ...a,
      minutes: Math.round(a.minutes),
      short: sdur(a.minutes),
      pctOfRecorded: totalMin > 0 ? Math.round((1000 * a.minutes) / totalMin) / 10 : 0,
    }));

  return {
    totalMin: Math.round(totalMin),
    activeDays: activeDateSet.size,
    avgWorkMin: Math.round(workMin / denom),
    avgSleepMin: Math.round(sleepMin / denom),
    avgTotalMin: Math.round(totalMin / denom),
    categories,
    activities,
  };
}

export function computePeriodAnalytics(entries, range = 'this_week', now = new Date()) {
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const thisMon = addDays(t0, -((t0.getDay() + 6) % 7));
  const elapsedThisWeek = Math.max(1, ((t0.getDay() + 6) % 7) + 1);

  let from;
  let to;
  let days;
  let prevFrom;
  let prevTo;
  let prevDays;

  if (range === 'last_week') {
    const lastMon = addDays(thisMon, -7);
    const lastSun = addDays(thisMon, -1);
    from = ymd(lastMon);
    to = ymd(lastSun);
    days = 7;
    prevFrom = ymd(addDays(lastMon, -7));
    prevTo = ymd(addDays(lastMon, -1));
    prevDays = 7;
  } else if (range === 'last_30d') {
    from = ymd(addDays(t0, -29));
    to = ymd(t0);
    days = 30;
    prevFrom = ymd(addDays(t0, -59));
    prevTo = ymd(addDays(t0, -30));
    prevDays = 30;
  } else {
    from = ymd(thisMon);
    to = ymd(t0);
    days = elapsedThisWeek;
    prevFrom = ymd(addDays(thisMon, -7));
    prevTo = ymd(addDays(thisMon, -7 + elapsedThisWeek - 1));
    prevDays = elapsedThisWeek;
  }

  const cur = summarizeWindow(entries, from, to, days);
  const prev = summarizeWindow(entries, prevFrom, prevTo, prevDays);

  return {
    range,
    from,
    to,
    days,
    categories: cur.categories,
    activities: cur.activities,
    insights: {
      totalMin: cur.totalMin,
      totalShort: sdur(cur.totalMin),
      avgTotalMin: cur.avgTotalMin,
      avgTotalShort: sdur(cur.avgTotalMin),
      activeDays: cur.activeDays,
      avgWorkMin: cur.avgWorkMin,
      avgWorkShort: sdur(cur.avgWorkMin),
      avgWorkDeltaMin: prev.totalMin > 0 ? cur.avgWorkMin - prev.avgWorkMin : null,
      avgSleepMin: cur.avgSleepMin,
      avgSleepShort: sdur(cur.avgSleepMin),
      avgSleepDeltaMin: prev.totalMin > 0 ? cur.avgSleepMin - prev.avgSleepMin : null,
    },
  };
}

export function computeTimeTrend(entries, now = new Date(), daysCount = 14, mode = 'category') {
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    days.push(ymd(addDays(t0, -i)));
  }
  const daySet = new Set(days);
  const win = entries.filter((e) => e && daySet.has(e.date));
  if (!win.length) {
    return { mode, days, series: [], names: new Map(), colors: new Map(), rows: [], maxHours: 0, hasData: false };
  }

  const tot = new Map();
  const names = new Map();
  const colors = new Map();

  if (mode === 'category') {
    for (const c of getAllCategories()) {
      names.set(c.id, `${c.label}`);
      colors.set(c.id, c.color);
    }
    for (const r of win) {
      const cid = activityCategory(r.activity);
      if (!names.has(cid)) {
        const meta = getCategoryMeta(cid);
        names.set(cid, meta.label);
        colors.set(cid, meta.color);
      }
      tot.set(cid, (tot.get(cid) || 0) + r.minutes);
    }
    const series = getAllCategories()
      .map((c) => c.id)
      .filter((id) => (tot.get(id) || 0) > 0);
    for (const k of tot.keys()) {
      if (!series.includes(k)) series.push(k);
    }

    const byDate = new Map(days.map((d) => {
      const obj = { date: d, totalHours: 0 };
      series.forEach((k) => { obj[k] = 0; });
      return [d, obj];
    }));
    for (const r of win) {
      const row = byDate.get(r.date);
      if (!row) continue;
      const cid = activityCategory(r.activity);
      const hrs = r.minutes / 60;
      row[cid] += hrs;
      row.totalHours += hrs;
    }
    const rows = days.map((d) => byDate.get(d));
    const maxHours = Math.max(1, ...rows.map((r) => r.totalHours));
    return { mode, days, series, names, colors, rows, maxHours, hasData: true };
  }

  // Activity mode: top 6 + __other
  for (const r of win) {
    const k = r.activity.toLowerCase();
    tot.set(k, (tot.get(k) || 0) + r.minutes);
    if (!names.has(k)) names.set(k, r.activity);
  }
  const keys = [...tot.keys()].sort((a, b) => tot.get(b) - tot.get(a));
  const top = keys.slice(0, 6);
  const series = keys.length > 6 ? top.concat('__other') : top;
  const topSet = new Set(top);

  const byDate = new Map(days.map((d) => {
    const obj = { date: d, totalHours: 0 };
    series.forEach((k) => { obj[k] = 0; });
    return [d, obj];
  }));
  for (const r of win) {
    const row = byDate.get(r.date);
    if (!row) continue;
    const k = r.activity.toLowerCase();
    const bucket = topSet.has(k) ? k : '__other';
    const hrs = r.minutes / 60;
    row[bucket] += hrs;
    row.totalHours += hrs;
  }
  const rows = days.map((d) => byDate.get(d));
  const maxHours = Math.max(1, ...rows.map((r) => r.totalHours));
  return { mode, days, series, names, colors, rows, maxHours, hasData: true };
}

export function computeActivityHeatmap(entries, activityName, now = new Date(), daysCount = 30) {
  const target = String(activityName || '').trim().toLowerCase();
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const dayMins = new Map();

  for (const e of entries) {
    if (!e || !e.date || !e.activity) continue;
    if (e.activity.toLowerCase() === target) {
      dayMins.set(e.date, (dayMins.get(e.date) || 0) + (Number(e.minutes) || 0));
    }
  }

  const cells = [];
  let maxMinutes = 0;
  let totalMinutes = 0;
  let activeDays = 0;

  for (let i = daysCount - 1; i >= 0; i--) {
    const d = addDays(t0, -i);
    const dStr = ymd(d);
    const mins = Math.round(dayMins.get(dStr) || 0);
    if (mins > maxMinutes) maxMinutes = mins;
    if (mins > 0) activeDays += 1;
    totalMinutes += mins;
    cells.push({
      date: dStr,
      weekday: (d.getDay() + 6) % 7, // 0=Mon .. 6=Sun
      minutes: mins,
      level: 0,
    });
  }

  if (maxMinutes > 0) {
    for (const c of cells) {
      if (c.minutes <= 0) {
        c.level = 0;
      } else {
        const ratio = c.minutes / maxMinutes;
        c.level = ratio <= 0.25 ? 1 : ratio <= 0.5 ? 2 : ratio <= 0.75 ? 3 : 4;
      }
    }
  }

  return {
    activity: activityName,
    cells,
    activeDays,
    totalMinutes,
    totalShort: sdur(totalMinutes),
    maxMinutes,
  };
}

// Provider family of a model name: 'claude', 'gemini' (Antigravity runs Gemini models) or 'other'.
export function usageFamily(model) {
  const m = String(model || '').toLowerCase();
  if (m.includes('claude')) return 'claude';
  if (m.includes('gemini')) return 'gemini';
  return 'other';
}

const emptyFamilies = () => ({
  claude: { input: 0, output: 0 },
  gemini: { input: 0, output: 0 },
  other: { input: 0, output: 0 },
});

export function computeUsageSummary(usage, now = new Date(), daysCount = 14) {
  const t0 = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const days = [];
  for (let i = daysCount - 1; i >= 0; i--) {
    days.push(ymd(addDays(t0, -i)));
  }

  const byDate = new Map(days.map((d) => [d, { date: d, input: 0, output: 0, cacheRead: 0, families: emptyFamilies() }]));
  const byModel = new Map();
  const totals = { input: 0, output: 0, cacheRead: 0 };
  const families = emptyFamilies();

  for (const u of Array.isArray(usage) ? usage : []) {
    if (!u || !u.date || String(u.date).toLowerCase() === 'total') continue;
    const inp = Number(u.input) || 0;
    const out = Number(u.output) || 0;
    const cr = Number(u.cacheRead) || 0;
    const row = byDate.get(String(u.date).slice(0, 10));
    if (row) {
      row.input += inp;
      row.output += out;
      row.cacheRead += cr;
      totals.input += inp;
      totals.output += out;
      totals.cacheRead += cr;

      const fam = usageFamily(u.model);
      row.families[fam].input += inp;
      row.families[fam].output += out;
      families[fam].input += inp;
      families[fam].output += out;

      const mdl = String(u.model || 'unknown');
      const cur = byModel.get(mdl) || { model: mdl, input: 0, output: 0, cacheRead: 0 };
      cur.input += inp;
      cur.output += out;
      cur.cacheRead += cr;
      byModel.set(mdl, cur);
    }
  }

  const rows = days.map((d) => byDate.get(d));
  const maxTokens = Math.max(1, ...rows.map((r) => r.input + r.output));
  const models = [...byModel.values()].sort((a, b) => (b.input + b.output) - (a.input + a.output));
  return { days, rows, totals, families, models, maxTokens, hasData: totals.input + totals.output + totals.cacheRead > 0 };
}

export function groupSessions(sessions) {
  // Two computers can report the same session (Windows keeps copies of WSL ones): show the most recent row.
  const newest = new Map();
  for (const s of Array.isArray(sessions) ? sessions : []) {
    if (!s || !(s.id || s.title)) continue;
    const key = s.id || s;
    const prev = newest.get(key);
    if (!prev || (+new Date(s.lastActive) || 0) > (+new Date(prev.lastActive) || 0)) newest.set(key, s);
  }
  const list = [...newest.values()];
  const ids = new Set(list.map((r) => r.id));
  const kids = new Map();
  const isKid = (r) => Boolean(r.parent && r.parent !== r.id && ids.has(r.parent));

  for (const r of list) {
    if (isKid(r)) {
      if (!kids.has(r.parent)) kids.set(r.parent, []);
      kids.get(r.parent).push(r);
    }
  }

  const latestTs = (r, depth = 0) => {
    const selfTs = +new Date(r.lastActive) || 0;
    if (depth >= 4) return selfTs;
    const childMax = (kids.get(r.id) || []).map((k) => latestTs(k, depth + 1));
    return Math.max(selfTs, ...childMax);
  };

  const isActive = (r, depth = 0) =>
    r.status === '进行中' || (depth < 4 && (kids.get(r.id) || []).some((k) => isActive(k, depth + 1)));

  const tops = list
    .filter((r) => !isKid(r))
    .map((r) => ({ r, t: latestTs(r, 0), active: isActive(r, 0) }))
    .sort((a, b) => b.t - a.t);

  const activeItems = tops.filter((x) => x.active);
  const inactiveItems = tops.filter((x) => !x.active);
  const hot = activeItems.length >= 2
    ? activeItems
    : activeItems.concat(inactiveItems.slice(0, Math.max(0, 2 - activeItems.length)));
  const hotSet = new Set(hot);
  const rest = tops.filter((x) => !hotSet.has(x));

  const snapshotAt = list.reduce((best, r) => (r.snapshotAt && r.snapshotAt > best ? r.snapshotAt : best), '');

  return {
    hot: hot.map((x) => x.r),
    rest: rest.map((x) => x.r),
    kids,
    isActive,
    activeCount: list.filter((r) => r.status === '进行中').length,
    totalCount: list.length,
    snapshotAt,
  };
}
