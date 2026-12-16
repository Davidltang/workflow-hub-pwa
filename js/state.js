import {
  clearConfig,
  createCalendarEvent,
  deleteActivity,
  deleteBudget,
  deleteCalendarEvent,
  deleteExpense,
  deleteGoal,
  deleteRoutine,
  deleteTime,
  deleteTodo,
  fetchCalendar,
  fetchFxRate,
  fetchPublicFxRate,
  fetchSnapshot,
  importTimeBatch,
  isConfigured,
  loadConfig,
  logTime,
  normalizeEntries,
  saveConfig,
  toggleRoutine,
  toggleTodo,
  updateCalendarEvent,
  updateTime,
  upsertActivity,
  upsertBudget,
  upsertExpense,
  upsertGoal,
  upsertRoutine,
  upsertTodo,
} from './api.js';
import { calendarDays } from './calendar.js';
import { createMockSnapshot } from './mock.js';
import { DEFAULT_FX_RATE, convertCurrency, normalizeRate } from './money.js';
import { addDays, combineDateAndTimeIso, formatLocalIso, hm, setCustomActivities, ymd } from './presets.js';

const THEME_KEY = 'wfh_theme_v1';
const DEMO_KEY = 'wfh_demo_state_v2';
const CAL_VIEW_KEY = 'wfh_cal_view_v1';
const CURRENCY_KEY = 'wfh_currency_v1';
const LIVE_CACHE_KEY = 'wfh_live_cache_v1';

function loadCurrencyPref() {
  try {
    return localStorage.getItem(CURRENCY_KEY) === 'CNY' ? 'CNY' : 'JPY';
  } catch {
    return 'JPY';
  }
}

function saveCurrencyPref(cur) {
  try {
    localStorage.setItem(CURRENCY_KEY, cur === 'CNY' ? 'CNY' : 'JPY');
  } catch {
    // ignore
  }
}

function loadLiveCache() {
  try {
    const raw = localStorage.getItem(LIVE_CACHE_KEY);
    if (!raw) return null;
    const p = JSON.parse(raw);
    if (!p || !Array.isArray(p.entries)) return null;
    return {
      entries: p.entries,
      goals: Array.isArray(p.goals) ? p.goals : [],
      customActivities: Array.isArray(p.customActivities) ? p.customActivities : [],
      sessions: Array.isArray(p.sessions) ? p.sessions : [],
      usage: Array.isArray(p.usage) ? p.usage : [],
      calendarEvents: Array.isArray(p.calendarEvents) ? p.calendarEvents : [],
      routines: Array.isArray(p.routines) ? p.routines : [],
      todos: Array.isArray(p.todos) ? p.todos : [],
      expenses: Array.isArray(p.expenses) ? p.expenses : [],
      budgets: Array.isArray(p.budgets) ? p.budgets : [],
      fx: p.fx && typeof p.fx === 'object' ? p.fx : { cnyToJpy: DEFAULT_FX_RATE, updatedAt: '', source: '' },
      serverTime: String(p.serverTime || ''),
    };
  } catch {
    return null;
  }
}

function loadCalView() {
  try {
    return localStorage.getItem(CAL_VIEW_KEY) === 'week' ? 'week' : '3day';
  } catch {
    return '3day';
  }
}

function saveCalView(view) {
  try {
    localStorage.setItem(CAL_VIEW_KEY, view);
  } catch {
    // ignore
  }
}

const emptyCalApi = () => ({ status: 'idle', loading: false, error: '', from: '', to: '', events: [], calendar: '' });

function buildRawEvent(input) {
  const base = {
    title: String(input.title || '').trim(),
    cal: 'Google',
    location: String(input.location || '').trim(),
    description: String(input.description || '').trim(),
  };
  if (input.allDay) {
    return { ...base, allDay: true, start: input.date, end: shiftYmd(input.date, 1) };
  }
  const endDate = input.endTime <= input.startTime ? shiftYmd(input.date, 1) : input.date;
  return {
    ...base,
    allDay: false,
    start: combineDateAndTimeIso(input.date, input.startTime),
    end: combineDateAndTimeIso(endDate, input.endTime),
  };
}

function shiftYmd(dateStr, days) {
  const [y, m, d] = String(dateStr).split('-').map(Number);
  const base = y && m && d ? new Date(y, m - 1, d) : new Date();
  return ymd(addDays(base, days));
}

function loadTheme() {
  try {
    return localStorage.getItem(THEME_KEY) || '';
  } catch {
    return '';
  }
}

function saveTheme(theme) {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // ignore
  }
}

function loadDemoSnapshot() {
  try {
    const raw = localStorage.getItem(DEMO_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.entries) && Array.isArray(parsed.goals)) {
        return {
          entries: parsed.entries,
          goals: parsed.goals,
          customActivities: Array.isArray(parsed.customActivities) ? parsed.customActivities : [],
          sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
          usage: Array.isArray(parsed.usage) ? parsed.usage : [],
          calendarEvents: Array.isArray(parsed.calendarEvents) ? parsed.calendarEvents : [],
          routines: Array.isArray(parsed.routines) ? parsed.routines : [],
          todos: Array.isArray(parsed.todos) ? parsed.todos : [],
          expenses: Array.isArray(parsed.expenses) ? parsed.expenses : [],
          budgets: Array.isArray(parsed.budgets) ? parsed.budgets : [],
          fx: parsed.fx && typeof parsed.fx === 'object' ? parsed.fx : { cnyToJpy: DEFAULT_FX_RATE, updatedAt: '', source: 'demo' },
          serverTime: String(parsed.serverTime || ''),
        };
      }
    }
  } catch {
    // ignore
  }
  const fresh = createMockSnapshot();
  return {
    entries: normalizeEntries(fresh.time_days),
    goals: fresh.time_goals,
    customActivities: fresh.time_activities || [],
    sessions: fresh.ai_sessions,
    usage: fresh.ai_usage,
    calendarEvents: fresh.calendar_events,
    routines: fresh.routines,
    todos: fresh.todos,
    expenses: fresh.expenses || [],
    budgets: fresh.budgets || [],
    fx: fresh.fx || { cnyToJpy: DEFAULT_FX_RATE, updatedAt: '', source: 'demo' },
    serverTime: fresh.serverTime,
  };
}

function persistDemoIfNeeded(state) {
  if (!state.isDemo) return;
  try {
    localStorage.setItem(DEMO_KEY, JSON.stringify({
      entries: state.entries,
      goals: state.goals,
      customActivities: state.customActivities,
      sessions: state.sessions,
      usage: state.usage,
      calendarEvents: state.calendarEvents,
      routines: state.routines,
      todos: state.todos,
      expenses: state.expenses,
      budgets: state.budgets,
      fx: state.fx,
      serverTime: state.serverTime,
    }));
  } catch {
    // ignore
  }
}

export function createStore() {
  const config = loadConfig();
  const demo = !isConfigured(config);
  const liveCached = !demo ? loadLiveCache() : null;
  const initial = demo
    ? loadDemoSnapshot()
    : (liveCached || {
        entries: [],
        goals: [],
        customActivities: [],
        sessions: [],
        usage: [],
        calendarEvents: [],
        routines: [],
        todos: [],
        expenses: [],
        budgets: [],
        fx: { cnyToJpy: DEFAULT_FX_RATE, updatedAt: '', source: '' },
        serverTime: '',
      });

  setCustomActivities(initial.customActivities);

  const state = {
    config,
    isDemo: demo,
    theme: loadTheme(),
    tab: 'log', // 'log' | 'schedule' | 'agents' | 'money' | 'stats'
    selectedDate: ymd(new Date()),
    recentScope: 'today', // 'today' | 'all'
    donutDayOffset: 0, // 0 = today, -1 = yesterday, ...
    donutWeekOffset: 0, // 0 = this week, -1 = last week, ...
    calView: loadCalView(), // '3day' | 'week'
    calAnchor: ymd(new Date()),
    todoFilter: 'open', // 'open' | 'done'
    displayCurrency: loadCurrencyPref(), // 'JPY' | 'CNY'
    moneyMonthOffset: 0, // 0 = this month, -1 = last month, ...
    moneyFlowFilter: 'all', // 'all' | 'out' | 'in'
    statsRange: 'this_week', // 'this_week' | 'last_week' | 'last_30d'
    trendMode: 'category', // 'category' | 'activity'
    heatmapActivity: 'Research',
    entries: initial.entries,
    goals: initial.goals,
    customActivities: initial.customActivities,
    sessions: initial.sessions,
    usage: initial.usage,
    calendarEvents: initial.calendarEvents,
    routines: initial.routines,
    todos: initial.todos,
    expenses: initial.expenses,
    budgets: initial.budgets,
    fx: initial.fx,
    serverTime: initial.serverTime,
    snapshotMissing: [],
    calendarError: '',
    calApi: emptyCalApi(), // Google Calendar via Calendar.gs (?action=calendar)
    syncing: false,
    syncError: '',
    activeSheetActivity: '',
    activeSheetNote: '',
    editingEntry: null,
    activityModal: { open: false, defaultCategory: 'work', editingId: '' },
    restShownCount: 3,
  };

  const persistLiveCache = () => {
    if (state.isDemo) return;
    try {
      localStorage.setItem(LIVE_CACHE_KEY, JSON.stringify({
        entries: state.entries,
        goals: state.goals,
        customActivities: state.customActivities,
        sessions: state.sessions,
        usage: state.usage,
        calendarEvents: state.calendarEvents,
        routines: state.routines,
        todos: state.todos,
        expenses: state.expenses,
        budgets: state.budgets,
        fx: state.fx,
        serverTime: state.serverTime,
      }));
    } catch {
      // ignore
    }
  };

  const listeners = new Set();
  const notify = () => {
    for (const fn of listeners) fn(state);
  };

  const sortEntries = () => {
    state.entries.sort((a, b) => `${b.date}|${b.timestamp}`.localeCompare(`${a.date}|${a.timestamp}`));
  };

  const applySnapshot = (snap) => {
    state.entries = snap.entries;
    state.goals = snap.goals;
    state.customActivities = snap.customActivities || snap.activities || [];
    setCustomActivities(state.customActivities);
    state.sessions = snap.sessions;
    state.usage = snap.usage;
    state.calendarEvents = snap.calendarEvents || [];
    state.routines = snap.routines || [];
    state.todos = snap.todos || [];
    state.expenses = snap.expenses || [];
    state.budgets = snap.budgets || [];
    if (snap.fx && snap.fx.source !== 'fallback' && Number(snap.fx.cnyToJpy) > 5) {
      state.fx = snap.fx;
    }
    state.serverTime = snap.serverTime || '';
    state.snapshotMissing = snap.missing || [];
    state.calendarError = snap.calendarError || '';
  };

  let fxPending = null;
  const ensureFreshFx = async () => {
    const curFx = state.fx;
    const ageMs = curFx?.updatedAt ? Date.now() - Date.parse(curFx.updatedAt) : Infinity;
    const needsRefresh = !curFx || curFx.source === 'fallback' || !curFx.updatedAt || !Number.isFinite(ageMs) || ageMs > 6 * 3600000;
    if (!needsRefresh || typeof fetch !== 'function') return curFx;
    if (fxPending) return fxPending;
    fxPending = fetchPublicFxRate()
      .then((fx) => {
        if (fx && Number(fx.cnyToJpy) > 5) {
          state.fx = fx;
          persistDemoIfNeeded(state);
          persistLiveCache();
          notify();
        }
        return fx;
      })
      .catch(() => curFx)
      .finally(() => { fxPending = null; });
    return fxPending;
  };

  let calReqSeq = 0;
  const loadCalendar = async ({ force = false } = {}) => {
    if (state.isDemo || !isConfigured(state.config)) return;
    const days = calendarDays(state.calView, state.calAnchor);
    const first = days[0];
    const last = days[days.length - 1];
    const c = state.calApi;
    if (!force) {
      if (c.status === 'missing' || c.loading) return;
      if (c.status === 'ok' && c.from <= ymd(first) && c.to >= ymd(last)) return;
    }
    const from = ymd(addDays(first, -28));
    const to = ymd(addDays(last, 63));
    const reqId = ++calReqSeq;
    state.calApi = { ...c, loading: true, status: c.status === 'idle' ? 'loading' : c.status };
    notify();
    try {
      const r = await fetchCalendar(state.config, from, to);
      if (reqId !== calReqSeq) return;
      if (!r.supported) state.calApi = { ...emptyCalApi(), status: 'missing' };
      else if (!r.ok) state.calApi = { ...emptyCalApi(), status: 'error', error: r.error };
      else state.calApi = { ...emptyCalApi(), status: 'ok', from, to, events: r.events, calendar: r.calendar };
    } catch (err) {
      if (reqId !== calReqSeq) return;
      state.calApi = { ...state.calApi, loading: false, status: 'error', error: err.message || '读取 Google 日历失败' };
    }
    notify();
  };

  // Events that "+ 日程" edits: the local demo list, or the Google Calendar list.
  const getEventList = () => (state.isDemo ? state.calendarEvents : state.calApi.events);
  const setEventList = (list) => {
    if (state.isDemo) state.calendarEvents = list;
    else state.calApi = { ...state.calApi, events: list };
  };
  const canWriteCalendar = () => state.isDemo || state.calApi.status === 'ok';

  return {
    state,
    loadCalendar,
    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
    setTab(tab) {
      state.tab = tab === 'todo' ? 'schedule' : tab;
      notify();
    },
    setTheme(theme) {
      state.theme = theme;
      saveTheme(theme);
      notify();
    },
    setSelectedDate(dateStr) {
      state.selectedDate = dateStr || ymd(new Date());
      notify();
    },
    setRecentScope(scope) {
      state.recentScope = scope;
      notify();
    },
    setCalView(view) {
      state.calView = view === 'week' ? 'week' : '3day';
      saveCalView(state.calView);
      notify();
      loadCalendar();
    },
    shiftCal(direction) {
      state.calAnchor = shiftYmd(state.calAnchor, direction * (state.calView === 'week' ? 7 : 3));
      notify();
      loadCalendar();
    },
    calToday() {
      state.calAnchor = ymd(new Date());
      notify();
      loadCalendar();
    },
    async saveCalendarEvent(input, { onToast } = {}) {
      if (!canWriteCalendar()) {
        if (onToast) onToast('需要先在 Apps Script 安装日历接口（Calendar.gs）', 'bad');
        return false;
      }
      const isNew = !input.id;
      const prev = getEventList().slice();
      const local = { ...buildRawEvent(input), id: input.id || `usr_${Date.now()}` };
      setEventList(isNew ? prev.concat(local) : prev.map((e) => (String(e.id) === String(input.id) ? local : e)));
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) onToast(isNew ? '已添加日程（演示模式：未写入 Google 日历）' : '已更新日程', 'ok');
        return true;
      }

      const payload = {
        id: input.id || '',
        title: local.title,
        allDay: local.allDay,
        date: input.date,
        start: local.start,
        end: local.end,
        location: local.location,
        description: local.description,
      };
      try {
        const res = await (isNew ? createCalendarEvent : updateCalendarEvent)(state.config, payload);
        const saved = res.event || local;
        // The list may have been reloaded while saving: drop the temp/old copy, then add the saved one.
        setEventList(getEventList().filter((e) => e !== local && String(e.id) !== String(saved.id)).concat(saved));
        notify();
        if (onToast) onToast(isNew ? `已添加到 Google 日历：${local.title}` : `已更新：${local.title}`, 'ok');
        return true;
      } catch (err) {
        setEventList(prev);
        notify();
        if (onToast) onToast(`保存日程失败：${err.message}`, 'bad');
        return false;
      }
    },
    async removeCalendarEvent(id, { onToast } = {}) {
      if (!canWriteCalendar()) return false;
      const prev = getEventList().slice();
      setEventList(prev.filter((e) => String(e.id) !== String(id)));
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) onToast('已删除日程', 'ok');
        return true;
      }
      try {
        await deleteCalendarEvent(state.config, id);
        if (onToast) onToast('已从 Google 日历删除', 'ok');
        return true;
      } catch (err) {
        setEventList(prev);
        notify();
        if (onToast) onToast(`删除日程失败：${err.message}`, 'bad');
        return false;
      }
    },
    setTodoFilter(filter) {
      state.todoFilter = filter;
      notify();
    },
    setDisplayCurrency(cur) {
      state.displayCurrency = cur === 'CNY' ? 'CNY' : 'JPY';
      saveCurrencyPref(state.displayCurrency);
      notify();
    },
    shiftMoneyMonth(delta) {
      const next = Math.min(0, state.moneyMonthOffset + delta);
      if (next !== state.moneyMonthOffset) {
        state.moneyMonthOffset = next;
        notify();
      }
    },
    resetMoneyMonth() {
      if (state.moneyMonthOffset !== 0) {
        state.moneyMonthOffset = 0;
        notify();
      }
    },
    setMoneyFlowFilter(filter) {
      state.moneyFlowFilter = filter === 'in' || filter === 'out' ? filter : 'all';
      notify();
    },
    setStatsRange(range) {
      state.statsRange = range;
      notify();
    },
    setTrendMode(mode) {
      state.trendMode = mode;
      notify();
    },
    setHeatmapActivity(act) {
      state.heatmapActivity = act || 'Research';
      notify();
    },
    shiftDonutDay(delta) {
      const next = Math.min(0, state.donutDayOffset + delta);
      if (next !== state.donutDayOffset) {
        state.donutDayOffset = next;
        notify();
      }
    },
    resetDonutDay() {
      if (state.donutDayOffset !== 0) {
        state.donutDayOffset = 0;
        notify();
      }
    },
    shiftDonutWeek(delta) {
      const next = Math.min(0, state.donutWeekOffset + delta);
      if (next !== state.donutWeekOffset) {
        state.donutWeekOffset = next;
        notify();
      }
    },
    resetDonutWeek() {
      if (state.donutWeekOffset !== 0) {
        state.donutWeekOffset = 0;
        notify();
      }
    },
    openSheet(activity, prefillNote = '') {
      state.activeSheetActivity = activity;
      state.activeSheetNote = prefillNote;
      notify();
    },
    closeSheet() {
      state.activeSheetActivity = '';
      state.activeSheetNote = '';
      notify();
    },
    openEditEntry(entry) {
      state.editingEntry = entry;
      notify();
    },
    closeEditEntry() {
      state.editingEntry = null;
      notify();
    },
    openActivityModal(defaultCategory = 'work', editingId = '') {
      state.activityModal = { open: true, defaultCategory, editingId };
      notify();
    },
    closeActivityModal() {
      state.activityModal = { open: false, defaultCategory: 'work', editingId: '' };
      notify();
    },
    showMoreSessions() {
      state.restShownCount += 5;
      notify();
    },
    resetDemoData() {
      try {
        localStorage.removeItem(DEMO_KEY);
      } catch {
        // ignore
      }
      const fresh = createMockSnapshot();
      applySnapshot({
        entries: normalizeEntries(fresh.time_days),
        goals: fresh.time_goals,
        customActivities: fresh.time_activities,
        sessions: fresh.ai_sessions,
        usage: fresh.ai_usage,
        calendarEvents: fresh.calendar_events,
        routines: fresh.routines,
        todos: fresh.todos,
        expenses: fresh.expenses || [],
        budgets: fresh.budgets || [],
        fx: fresh.fx,
        serverTime: fresh.serverTime,
      });
      persistDemoIfNeeded(state);
      notify();
    },
    async refresh({ onToast } = {}) {
      if (state.isDemo) {
        const fresh = createMockSnapshot();
        state.sessions = fresh.ai_sessions;
        state.usage = fresh.ai_usage;
        state.calendarEvents = fresh.calendar_events.concat(
          state.calendarEvents.filter((e) => String(e?.id || '').startsWith('usr_')),
        );
        if (fresh.fx) state.fx = fresh.fx;
        state.serverTime = fresh.serverTime;
        persistDemoIfNeeded(state);
        notify();
        if (onToast) onToast('演示数据已刷新', 'ok');
        return true;
      }
      state.syncing = true;
      state.syncError = '';
      notify();
      const calPromise = loadCalendar({ force: true });
      ensureFreshFx();
      try {
        const snap = await fetchSnapshot(state.config);
        applySnapshot(snap);
        state.syncing = false;
        persistLiveCache();
        notify();
        if (onToast) onToast(`已同步 · ${snap.entries.length} 条记录`, 'ok');
        await calPromise;
        return true;
      } catch (err) {
        state.syncing = false;
        state.syncError = err.message || '同步失败';
        notify();
        if (onToast) onToast(state.syncError, 'bad');
        await calPromise;
        return false;
      }
    },
    async applyConfig(nextCfg, { onToast } = {}) {
      const saved = saveConfig(nextCfg);
      state.config = saved;
      state.calApi = emptyCalApi();
      if (!isConfigured(saved)) {
        state.isDemo = true;
        applySnapshot(loadDemoSnapshot());
        notify();
        return true;
      }
      state.isDemo = false;
      return this.refresh({ onToast });
    },
    disconnectDemo() {
      state.config = clearConfig();
      state.isDemo = true;
      state.syncError = '';
      state.calApi = emptyCalApi();
      try {
        localStorage.removeItem(LIVE_CACHE_KEY);
      } catch {
        // ignore
      }
      applySnapshot(loadDemoSnapshot());
      notify();
    },
    async addTimeEntries(items, { onToast } = {}) {
      if (!items.length) return false;
      const nowMs = Date.now();
      const added = items.map((item, idx) => {
        const date = item.date || state.selectedDate || ymd(new Date());
        const ts = item.timestamp
          ? item.timestamp
          : item.time
            ? combineDateAndTimeIso(date, item.time)
            : formatLocalIso(new Date(nowMs + idx));
        return {
          date,
          timestamp: ts,
          activity: item.activity,
          minutes: Math.round(item.minutes),
          source: state.isDemo ? 'Demo' : 'PWA',
          note: item.note || '',
        };
      });

      state.entries = added.concat(state.entries);
      sortEntries();
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) return true;

      try {
        for (const entry of added) {
          const res = await logTime(state.config, entry);
          if (res.timestamp) entry.timestamp = res.timestamp;
          if (res.date) entry.date = res.date;
        }
        sortEntries();
        notify();
        return true;
      } catch (err) {
        const addedSet = new Set(added);
        state.entries = state.entries.filter((e) => !addedSet.has(e));
        notify();
        if (onToast) onToast(`保存失败：${err.message}`, 'bad');
        return false;
      }
    },
    async updateTimeEntry(entry, nextValues, { onToast } = {}) {
      const origSnapshot = { ...entry };
      const nextDate = nextValues.date || entry.date;
      const nextTime = nextValues.time || hm(entry.timestamp) || '12:00';
      const nextTs = combineDateAndTimeIso(nextDate, nextTime);

      entry.activity = nextValues.activity;
      entry.date = nextDate;
      entry.timestamp = nextTs;
      entry.minutes = Math.round(Number(nextValues.minutes));
      entry.note = String(nextValues.note || '').trim();
      sortEntries();
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) onToast(`已更新 ${entry.activity}`, 'ok');
        return true;
      }

      try {
        const res = await updateTime(state.config, origSnapshot, {
          activity: entry.activity,
          minutes: entry.minutes,
          date: entry.date,
          time: nextTime,
          timestamp: entry.timestamp,
          note: entry.note,
        });
        if (res.entry) {
          entry.date = res.entry.date || entry.date;
          entry.timestamp = res.entry.timestamp || entry.timestamp;
        }
        sortEntries();
        notify();
        if (onToast) onToast(`已更新 ${entry.activity}`, 'ok');
        return true;
      } catch (err) {
        Object.assign(entry, origSnapshot);
        sortEntries();
        notify();
        if (onToast) onToast(`更新失败：${err.message}`, 'bad');
        return false;
      }
    },
    async removeTimeEntry(entry, { onToast } = {}) {
      const idx = state.entries.indexOf(entry);
      if (idx < 0) return false;
      state.entries.splice(idx, 1);
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) onToast(`已删除 ${entry.activity}`, 'ok');
        return true;
      }

      try {
        await deleteTime(state.config, entry);
        if (onToast) onToast(`已删除 ${entry.activity}`, 'ok');
        return true;
      } catch (err) {
        state.entries.splice(idx, 0, entry);
        sortEntries();
        notify();
        if (onToast) onToast(`删除失败：${err.message}`, 'bad');
        return false;
      }
    },
    async saveGoal(goalInput, { onToast } = {}) {
      const prevGoals = state.goals.map((g) => ({ ...g }));
      const period = goalInput.period === 'week' ? 'week' : 'day';
      const kind = goalInput.kind === 'max' ? 'max' : 'min';
      const actLower = String(goalInput.activity || '').trim().toLowerCase();
      let existingIdx = goalInput.id
        ? state.goals.findIndex((g) => String(g.id || '') === String(goalInput.id))
        : -1;
      if (existingIdx < 0 && !goalInput.id) {
        existingIdx = state.goals.findIndex(
          (g) => String(g.activity || '').trim().toLowerCase() === actLower && g.period === period && g.kind === kind,
        );
      }
      const isEdit = existingIdx >= 0;
      const existing = isEdit ? state.goals[existingIdx] : null;
      const nextGoal = {
        id: goalInput.id || (existing && existing.id) || `g_${Date.now()}`,
        activity: goalInput.activity,
        period,
        kind,
        minutes: Math.round(Number(goalInput.minutes)),
        since: goalInput.since || (existing && existing.since) || ymd(new Date()),
      };

      if (isEdit) {
        state.goals = state.goals.map((g, idx) => (idx === existingIdx ? nextGoal : g));
      } else {
        state.goals = state.goals.concat(nextGoal);
      }
      persistDemoIfNeeded(state);
      notify();

      const doneMsg = isEdit ? `已更新目标：${nextGoal.activity}` : `已添加目标：${nextGoal.activity}`;
      if (state.isDemo) {
        if (onToast) onToast(doneMsg, 'ok');
        return true;
      }

      try {
        const res = await upsertGoal(state.config, nextGoal);
        if (res.goal && res.goal.id) nextGoal.id = res.goal.id;
        notify();
        if (onToast) onToast(doneMsg, 'ok');
        return true;
      } catch (err) {
        state.goals = prevGoals;
        notify();
        if (onToast) onToast(`保存目标失败：${err.message}`, 'bad');
        return false;
      }
    },
    async removeGoal(goal, { onToast } = {}) {
      const idx = state.goals.indexOf(goal);
      if (idx < 0) return false;
      state.goals.splice(idx, 1);
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) onToast(`已删除目标：${goal.activity}`, 'ok');
        return true;
      }

      try {
        await deleteGoal(state.config, goal);
        if (onToast) onToast(`已删除目标：${goal.activity}`, 'ok');
        return true;
      } catch (err) {
        state.goals.splice(idx, 0, goal);
        notify();
        if (onToast) onToast(`删除目标失败：${err.message}`, 'bad');
        return false;
      }
    },
    async saveCustomActivity(actInput, { onToast } = {}) {
      const prev = state.customActivities.map((a) => ({ ...a }));
      const nextAct = {
        id: actInput.id || `act_${Date.now()}`,
        name: String(actInput.name || '').trim(),
        emoji: String(actInput.emoji || '✨').trim(),
        color: String(actInput.color || '#6fd6e8').trim(),
        category: String(actInput.category || 'work').trim().toLowerCase(),
        categoryLabel: String(actInput.categoryLabel || '').trim(),
        categoryColor: String(actInput.categoryColor || '').trim(),
        aliases: String(actInput.aliases || '').trim(),
      };
      const existingIdx = state.customActivities.findIndex(
        (a) => a.id === nextAct.id || a.name.toLowerCase() === nextAct.name.toLowerCase(),
      );
      if (existingIdx >= 0) state.customActivities[existingIdx] = nextAct;
      else state.customActivities = state.customActivities.concat(nextAct);

      setCustomActivities(state.customActivities);
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) onToast(`已保存活动：${nextAct.name}`, 'ok');
        return true;
      }

      try {
        const res = await upsertActivity(state.config, nextAct);
        if (res.activity && res.activity.id) nextAct.id = res.activity.id;
        setCustomActivities(state.customActivities);
        notify();
        if (onToast) onToast(`已保存活动：${nextAct.name}`, 'ok');
        return true;
      } catch (err) {
        state.customActivities = prev;
        setCustomActivities(prev);
        notify();
        if (onToast) onToast(`保存活动失败：${err.message}`, 'bad');
        return false;
      }
    },
    async removeCustomActivity(act, { onToast } = {}) {
      const prev = state.customActivities.slice();
      state.customActivities = state.customActivities.filter((a) => a !== act && a.id !== act.id);
      setCustomActivities(state.customActivities);
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) onToast(`已删除活动：${act.name}`, 'ok');
        return true;
      }

      try {
        await deleteActivity(state.config, act);
        if (onToast) onToast(`已删除活动：${act.name}`, 'ok');
        return true;
      } catch (err) {
        state.customActivities = prev;
        setCustomActivities(prev);
        notify();
        if (onToast) onToast(`删除活动失败：${err.message}`, 'bad');
        return false;
      }
    },
    async saveRoutine(rtInput, { onToast } = {}) {
      const rt = {
        id: rtInput.id || `rt_${Date.now()}`,
        title: String(rtInput.title || '').trim(),
        activity: String(rtInput.activity || '').trim(),
        defaultMinutes: Math.max(1, Math.round(Number(rtInput.defaultMinutes || 15))),
        lastDoneDate: rtInput.lastDoneDate || '',
      };
      const prev = state.routines.slice();
      state.routines = state.routines.concat(rt);
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) onToast(`已添加 Routine：${rt.title}`, 'ok');
        return true;
      }

      try {
        const res = await upsertRoutine(state.config, rt);
        if (res.routine && res.routine.id) rt.id = res.routine.id;
        notify();
        if (onToast) onToast(`已添加 Routine：${rt.title}`, 'ok');
        return true;
      } catch (err) {
        state.routines = prev;
        notify();
        if (onToast) onToast(`添加失败：${err.message}`, 'bad');
        return false;
      }
    },
    async toggleRoutineDone(rt, { onToast } = {}) {
      const todayStr = ymd(new Date());
      const prevDate = rt.lastDoneDate;
      const nextDate = prevDate === todayStr ? '' : todayStr;
      rt.lastDoneDate = nextDate;
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) return nextDate === todayStr;

      try {
        await toggleRoutine(state.config, rt.id, nextDate);
        return nextDate === todayStr;
      } catch (err) {
        rt.lastDoneDate = prevDate;
        notify();
        if (onToast) onToast(`更新 Routine 失败：${err.message}`, 'bad');
        return false;
      }
    },
    async removeRoutine(rt, { onToast } = {}) {
      const idx = state.routines.indexOf(rt);
      if (idx < 0) return false;
      state.routines.splice(idx, 1);
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) onToast('已删除 Routine', 'ok');
        return true;
      }

      try {
        await deleteRoutine(state.config, rt.id);
        if (onToast) onToast('已删除 Routine', 'ok');
        return true;
      } catch (err) {
        state.routines.splice(idx, 0, rt);
        notify();
        if (onToast) onToast(`删除失败：${err.message}`, 'bad');
        return false;
      }
    },
    async saveTodo(todoInput, addCalendarReminder = false, { onToast } = {}) {
      const todo = {
        id: todoInput.id || `td_${Date.now()}`,
        title: String(todoInput.title || '').trim(),
        dueDate: String(todoInput.dueDate || '').trim(),
        dueTime: String(todoInput.dueTime || '').trim(),
        activity: String(todoInput.activity || '').trim(),
        done: Boolean(todoInput.done),
        calendarEventId: addCalendarReminder && state.isDemo ? `demo_cal_${Date.now()}` : '',
        createdAt: formatLocalIso(new Date()),
      };
      const prev = state.todos.slice();
      state.todos = [todo].concat(state.todos);
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) {
          onToast(
            addCalendarReminder ? '已添加待办（演示模式：未写入真实日历）' : '已添加待办',
            'ok',
          );
        }
        return true;
      }

      try {
        const res = await upsertTodo(state.config, todo, addCalendarReminder);
        if (res.todo) Object.assign(todo, res.todo);
        notify();
        if (res.calendarWarning) {
          if (onToast) onToast(res.calendarWarning, 'bad');
        } else if (onToast) {
          onToast(todo.calendarEventId ? '已添加待办并推送到 Google 日历提醒' : '已添加待办', 'ok');
        }
        return true;
      } catch (err) {
        state.todos = prev;
        notify();
        if (onToast) onToast(`添加待办失败：${err.message}`, 'bad');
        return false;
      }
    },
    async toggleTodoDone(todo, { onToast } = {}) {
      const prev = todo.done;
      todo.done = !prev;
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) return todo.done;

      try {
        await toggleTodo(state.config, todo.id, todo.done);
        return todo.done;
      } catch (err) {
        todo.done = prev;
        notify();
        if (onToast) onToast(`更新待办失败：${err.message}`, 'bad');
        return prev;
      }
    },
    async removeTodo(todo, { onToast } = {}) {
      const idx = state.todos.indexOf(todo);
      if (idx < 0) return false;
      state.todos.splice(idx, 1);
      persistDemoIfNeeded(state);
      notify();

      if (state.isDemo) {
        if (onToast) onToast('已删除待办', 'ok');
        return true;
      }

      try {
        await deleteTodo(state.config, todo.id);
        if (onToast) onToast('已删除待办', 'ok');
        return true;
      } catch (err) {
        state.todos.splice(idx, 0, todo);
        notify();
        if (onToast) onToast(`删除失败：${err.message}`, 'bad');
        return false;
      }
    },
    async importClaudeEntries(parsedEntries, parsedGoals = [], { onToast } = {}) {
      const makeKey = (e) => {
        const ms = Date.parse(e.timestamp || '');
        const sec = Number.isFinite(ms) ? String(Math.round(ms / 1000)) : String(e.timestamp || '');
        return `${e.date}|${sec}|${String(e.activity || '').trim().toLowerCase()}|${Math.round(Number(e.minutes) || 0)}`;
      };

      const seen = new Set(state.entries.map(makeKey));
      const newEntries = [];
      let skipped = 0;
      for (const e of Array.isArray(parsedEntries) ? parsedEntries : []) {
        const key = makeKey(e);
        if (seen.has(key)) {
          skipped += 1;
          continue;
        }
        seen.add(key);
        newEntries.push(e);
      }

      if (state.isDemo) {
        state.entries = newEntries.concat(state.entries);
        sortEntries();
        let goalsAdded = 0;
        for (const g of Array.isArray(parsedGoals) ? parsedGoals : []) {
          const dup = state.goals.some(
            (x) => x.activity.toLowerCase() === g.activity.toLowerCase() && x.period === g.period && x.kind === g.kind,
          );
          if (!dup) {
            state.goals = state.goals.concat({ ...g, id: g.id || `g_${Date.now()}_${goalsAdded}` });
            goalsAdded += 1;
          }
        }
        persistDemoIfNeeded(state);
        notify();
        const msg = `演示模式已导入 ${newEntries.length} 条记录（跳过 ${skipped} 条重复）`;
        if (onToast) onToast(msg, 'ok');
        return { ok: true, imported: newEntries.length, skipped };
      }

      try {
        const res = await importTimeBatch(state.config, parsedEntries);
        for (const g of Array.isArray(parsedGoals) ? parsedGoals : []) {
          await upsertGoal(state.config, g);
        }
        await this.refresh();
        const msg = `已导入 ${res.imported ?? newEntries.length} 条记录（跳过 ${res.skipped ?? skipped} 条重复）`;
        if (onToast) onToast(msg, 'ok');
        return res;
      } catch (err) {
        if (onToast) onToast(`导入失败：${err.message}`, 'bad');
        throw err;
      }
    },
    async refreshFxRate({ onToast } = {}) {
      try {
        const fx = state.isDemo
          ? await fetchPublicFxRate()
          : await fetchFxRate(state.config, { force: true });
        if (fx && Number(fx.cnyToJpy) > 5) {
          state.fx = fx;
          persistDemoIfNeeded(state);
          persistLiveCache();
          notify();
          if (onToast) onToast(`实时汇率已更新：1 CNY = ${fx.cnyToJpy} JPY`, 'ok');
        }
        return fx;
      } catch (err) {
        if (onToast) onToast(`更新汇率失败：${err.message}`, 'bad');
        return null;
      }
    },
    async saveExpense(input, { onToast } = {}) {
      const rawAmt = Number(input.amount);
      if (!Number.isFinite(rawAmt) || rawAmt <= 0) return false;
      const flow = input.flow === 'in' ? 'in' : 'out';
      const currency = String(input.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
      const amount = currency === 'JPY' ? Math.round(rawAmt) : Math.round(rawAmt * 100) / 100;
      const prevList = state.expenses.map((e) => ({ ...e }));
      const idx = input.id ? state.expenses.findIndex((e) => String(e.id || '') === String(input.id)) : -1;
      const isEdit = idx >= 0;
      const existing = isEdit ? state.expenses[idx] : null;
      const rate = isEdit && !input.forceRate
        ? normalizeRate(existing.rateCnyToJpy || state.fx?.cnyToJpy)
        : normalizeRate(input.rateCnyToJpy || state.fx?.cnyToJpy);
      const amountJpy = currency === 'JPY' ? amount : convertCurrency(amount, 'CNY', 'JPY', rate);
      const amountCny = currency === 'CNY' ? amount : convertCurrency(amount, 'JPY', 'CNY', rate);
      const dateStr = input.date || (existing && existing.date) || ymd(new Date());
      const tsStr = input.timestamp
        || (existing && existing.date === dateStr && existing.timestamp)
        || (dateStr === ymd(new Date()) ? formatLocalIso(new Date()) : combineDateAndTimeIso(dateStr, '12:00'));

      const nextExp = {
        id: input.id || `exp_${Date.now()}`,
        date: dateStr,
        timestamp: tsStr,
        flow,
        amount,
        currency,
        rateCnyToJpy: Math.round(rate * 10000) / 10000,
        amountJpy,
        amountCny,
        category: String(input.category || (flow === 'in' ? '收入' : '其他')).trim(),
        note: String(input.note || '').trim(),
        source: state.isDemo ? 'Demo' : (existing?.source || 'PWA'),
      };

      state.expenses = isEdit
        ? state.expenses.map((e, i) => (i === idx ? nextExp : e))
        : [nextExp].concat(state.expenses);
      persistDemoIfNeeded(state);
      persistLiveCache();
      notify();

      if (state.isDemo) {
        if (onToast) onToast(isEdit ? '已更新账目' : `已记一笔：${nextExp.category}`, 'ok');
        return true;
      }

      try {
        const res = await upsertExpense(state.config, nextExp);
        if (res.expense) {
          state.expenses = state.expenses.map((e) => (e === nextExp || String(e.id) === String(nextExp.id) ? res.expense : e));
          persistLiveCache();
          notify();
        }
        if (onToast) onToast(isEdit ? '已更新账目' : `已记一笔：${nextExp.category}`, 'ok');
        return true;
      } catch (err) {
        state.expenses = prevList;
        persistLiveCache();
        notify();
        if (onToast) onToast(`记账失败：${err.message}`, 'bad');
        return false;
      }
    },
    async removeExpense(exp, { onToast } = {}) {
      const idx = state.expenses.indexOf(exp);
      if (idx < 0) return false;
      state.expenses.splice(idx, 1);
      persistDemoIfNeeded(state);
      persistLiveCache();
      notify();

      if (state.isDemo) {
        if (onToast) onToast('已删除这笔记录', 'ok');
        return true;
      }
      try {
        await deleteExpense(state.config, exp.id);
        if (onToast) onToast('已删除这笔记录', 'ok');
        return true;
      } catch (err) {
        state.expenses.splice(idx, 0, exp);
        persistLiveCache();
        notify();
        if (onToast) onToast(`删除失败：${err.message}`, 'bad');
        return false;
      }
    },
    async saveBudget(input, { onToast } = {}) {
      const category = String(input.category || '').trim();
      const rawAmt = Number(input.amount);
      if (!category || !Number.isFinite(rawAmt) || rawAmt <= 0) return false;
      const currency = String(input.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
      const amount = currency === 'JPY' ? Math.round(rawAmt) : Math.round(rawAmt * 100) / 100;
      const prev = state.budgets.map((b) => ({ ...b }));
      const idx = state.budgets.findIndex(
        (b) => (input.id && String(b.id) === String(input.id)) || String(b.category).toLowerCase() === category.toLowerCase(),
      );
      const isEdit = idx >= 0;
      const nextBudget = {
        id: input.id || (isEdit && state.budgets[idx].id) || `bdg_${Date.now()}`,
        category,
        amount,
        currency,
      };
      state.budgets = isEdit
        ? state.budgets.map((b, i) => (i === idx ? nextBudget : b))
        : state.budgets.concat(nextBudget);
      persistDemoIfNeeded(state);
      persistLiveCache();
      notify();

      if (state.isDemo) {
        if (onToast) onToast(`已保存预算：${category === 'total' ? '总预算' : category}`, 'ok');
        return true;
      }
      try {
        const res = await upsertBudget(state.config, nextBudget);
        if (res.budget && res.budget.id) nextBudget.id = res.budget.id;
        persistLiveCache();
        notify();
        if (onToast) onToast(`已保存预算：${category === 'total' ? '总预算' : category}`, 'ok');
        return true;
      } catch (err) {
        state.budgets = prev;
        persistLiveCache();
        notify();
        if (onToast) onToast(`保存预算失败：${err.message}`, 'bad');
        return false;
      }
    },
    async removeBudget(budget, { onToast } = {}) {
      const idx = state.budgets.indexOf(budget);
      if (idx < 0) return false;
      state.budgets.splice(idx, 1);
      persistDemoIfNeeded(state);
      persistLiveCache();
      notify();

      if (state.isDemo) {
        if (onToast) onToast('已删除预算', 'ok');
        return true;
      }
      try {
        await deleteBudget(state.config, budget);
        if (onToast) onToast('已删除预算', 'ok');
        return true;
      } catch (err) {
        state.budgets.splice(idx, 0, budget);
        persistLiveCache();
        notify();
        if (onToast) onToast(`删除预算失败：${err.message}`, 'bad');
        return false;
      }
    },
  };
}
