import {
  clearConfig,
  createCalendarEvent,
  deleteAccount,
  deleteActivity,
  deleteBudget,
  deleteCalendarEvent,
  deleteExpense,
  deleteGoal,
  deleteQuota,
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
  upsertAccount,
  upsertActivity,
  upsertBudget,
  upsertExpense,
  upsertGoal,
  upsertQuota,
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
const SYNC_QUEUE_KEY = 'wfh_sync_queue_v1';
const CARD_ORDER_KEY = 'wfh_card_order_v1';

export const REST_SHOWN_DEFAULT = 3; // compact AI sessions listed before 「显示更多」

export const DEFAULT_CARD_ORDERS = {
  log: ['log_main', 'log_donuts', 'log_goals'],
  schedule: ['sched_grid', 'sched_agenda', 'sched_todos', 'sched_routines'],
  agents: ['ag_quota', 'ag_sessions', 'ag_usage'],
  money: ['money_log', 'money_summary', 'money_charts', 'money_accounts', 'money_tx'],
  stats: ['stats_cat', 'stats_rank', 'stats_trend', 'stats_heatmap'],
};

function normalizeTabOrder(tab, rawArr) {
  const def = DEFAULT_CARD_ORDERS[tab] || [];
  if (!Array.isArray(rawArr) || !rawArr.length) return def.slice();
  const seen = new Set();
  const out = [];
  for (const id of rawArr) {
    if (def.includes(id) && !seen.has(id)) {
      seen.add(id);
      out.push(id);
    }
  }
  for (const id of def) {
    if (!seen.has(id)) out.push(id);
  }
  return out;
}

function loadCardOrders() {
  const base = {};
  for (const tab of Object.keys(DEFAULT_CARD_ORDERS)) {
    base[tab] = DEFAULT_CARD_ORDERS[tab].slice();
  }
  try {
    const raw = localStorage.getItem(CARD_ORDER_KEY);
    if (!raw) return base;
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object') {
      for (const tab of Object.keys(DEFAULT_CARD_ORDERS)) {
        base[tab] = normalizeTabOrder(tab, parsed[tab]);
      }
    }
  } catch {
    // ignore
  }
  return base;
}

function saveCardOrders(orders) {
  try {
    localStorage.setItem(CARD_ORDER_KEY, JSON.stringify(orders));
  } catch {
    // ignore
  }
}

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
      accounts: Array.isArray(p.accounts) ? p.accounts : [],
      quotas: Array.isArray(p.quotas) ? p.quotas : [],
      fx: p.fx && typeof p.fx === 'object' ? p.fx : { cnyToJpy: DEFAULT_FX_RATE, updatedAt: '', source: '' },
      serverTime: String(p.serverTime || ''),
      calApiEvents: Array.isArray(p.calApiEvents) ? p.calApiEvents : null,
      calApiFrom: String(p.calApiFrom || ''),
      calApiTo: String(p.calApiTo || ''),
      calApiCalendar: String(p.calApiCalendar || ''),
      lastSyncedAt: String(p.lastSyncedAt || ''),
    };
  } catch {
    return null;
  }
}

function loadSyncQueue() {
  try {
    const raw = localStorage.getItem(SYNC_QUEUE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveSyncQueue(queue) {
  try {
    if (!queue.length) localStorage.removeItem(SYNC_QUEUE_KEY);
    else localStorage.setItem(SYNC_QUEUE_KEY, JSON.stringify(queue));
  } catch {
    // ignore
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
          accounts: Array.isArray(parsed.accounts) ? parsed.accounts : [],
          quotas: Array.isArray(parsed.quotas) ? parsed.quotas : [],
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
    accounts: fresh.accounts || [],
    quotas: fresh.ai_quota || [],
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
      accounts: state.accounts,
      quotas: state.quotas,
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
  const syncQueue = demo ? [] : loadSyncQueue();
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
        accounts: [],
        quotas: [],
        fx: { cnyToJpy: DEFAULT_FX_RATE, updatedAt: '', source: '' },
        serverTime: '',
        calApiEvents: null,
        calApiFrom: '',
        calApiTo: '',
        calApiCalendar: '',
        lastSyncedAt: '',
      });

  setCustomActivities(initial.customActivities);

  const initialCalApi = !demo && Array.isArray(initial.calApiEvents)
    ? {
        status: 'ok',
        loading: false,
        error: '',
        from: initial.calApiFrom || '',
        to: initial.calApiTo || '',
        events: initial.calApiEvents,
        calendar: initial.calApiCalendar || '',
      }
    : emptyCalApi();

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
    accounts: initial.accounts || [],
    quotas: initial.quotas || [],
    cardOrders: loadCardOrders(),
    layoutEditMode: false,
    fx: initial.fx,
    serverTime: initial.serverTime,
    lastSyncedAt: initial.lastSyncedAt || '',
    pendingSyncCount: syncQueue.length,
    snapshotMissing: [],
    calendarError: '',
    calApi: initialCalApi, // Google Calendar via Calendar.gs (?action=calendar)
    syncing: false,
    syncError: syncQueue.length && syncQueue[0]?.lastError ? syncQueue[0].lastError : '',
    activeSheetActivity: '',
    activeSheetNote: '',
    editingEntry: null,
    activityModal: { open: false, defaultCategory: 'work', editingId: '' },
    restShownCount: REST_SHOWN_DEFAULT,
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
        accounts: state.accounts,
        quotas: state.quotas,
        fx: state.fx,
        serverTime: state.serverTime,
        calApiEvents: state.calApi.status === 'ok' ? state.calApi.events : null,
        calApiFrom: state.calApi.from || '',
        calApiTo: state.calApi.to || '',
        calApiCalendar: state.calApi.calendar || '',
        lastSyncedAt: state.lastSyncedAt || '',
      }));
    } catch {
      // ignore
    }
  };

  const persistAll = () => {
    persistDemoIfNeeded(state);
    persistLiveCache();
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
    state.accounts = snap.accounts || [];
    state.quotas = snap.quotas || [];
    if (snap.fx && snap.fx.source !== 'fallback' && Number(snap.fx.cnyToJpy) > 5) {
      state.fx = snap.fx;
    }
    state.serverTime = snap.serverTime || '';
    state.snapshotMissing = snap.missing || [];
    state.calendarError = snap.calendarError || '';
  };

  let fxPending = null;
  const fxNeedsRefreshNow = () => {
    const curFx = state.fx;
    const ageMs = curFx?.updatedAt ? Date.now() - Date.parse(curFx.updatedAt) : Infinity;
    return !curFx || curFx.source === 'fallback' || !curFx.updatedAt || !Number.isFinite(ageMs) || ageMs > 6 * 3600000;
  };

  const ensureFreshFx = async (force = false) => {
    if (typeof fetch !== 'function') return state.fx;
    if (!force && !fxNeedsRefreshNow()) return state.fx;
    if (fxPending) return fxPending;
    fxPending = fetchPublicFxRate()
      .then((fx) => {
        if (fx && Number(fx.cnyToJpy) > 5) {
          state.fx = fx;
          persistAll();
          notify();
        }
        return fx;
      })
      .catch(() => state.fx)
      .finally(() => { fxPending = null; });
    return fxPending;
  };

  // ---------- Persistent Local-First Sync Queue ----------
  let bgToastHandler = null;
  let flushPromise = null;
  let retryTimer = 0;

  const reconcileTempId = (list, tempId, savedObj) => {
    if (!tempId || !savedObj || !savedObj.id || String(tempId) === String(savedObj.id)) return list;
    const sid = String(savedObj.id);
    for (const q of syncQueue) {
      if (q?.args && String(q.args.id || '') === String(tempId)) {
        q.args.id = sid;
      }
      if (q?.args?.event && String(q.args.event.id || '') === String(tempId)) {
        q.args.event.id = sid;
      }
    }
    return list.map((item) => (String(item.id || '') === String(tempId) ? { ...item, ...savedObj } : item));
  };

  const executeQueueJob = async (job) => {
    const a = job.args || {};
    switch (job.op) {
      case 'log_time':
        return logTime(state.config, a.entry);
      case 'update_time':
        return updateTime(state.config, a.orig, a.next);
      case 'delete_time':
        return deleteTime(state.config, a.entry);
      case 'upsert_goal': {
        const res = await upsertGoal(state.config, a.goal);
        if (res.goal) state.goals = reconcileTempId(state.goals, a.goal.id, res.goal);
        return res;
      }
      case 'delete_goal':
        return deleteGoal(state.config, a.goal);
      case 'upsert_activity': {
        const res = await upsertActivity(state.config, a.act);
        if (res.activity) {
          state.customActivities = reconcileTempId(state.customActivities, a.act.id, res.activity);
          setCustomActivities(state.customActivities);
        }
        return res;
      }
      case 'delete_activity':
        return deleteActivity(state.config, a.act);
      case 'upsert_routine': {
        const res = await upsertRoutine(state.config, a.rt);
        if (res.routine) state.routines = reconcileTempId(state.routines, a.rt.id, res.routine);
        return res;
      }
      case 'toggle_routine':
        return toggleRoutine(state.config, a.id, a.doneDate);
      case 'delete_routine':
        return deleteRoutine(state.config, a.id);
      case 'upsert_todo': {
        const res = await upsertTodo(state.config, a.todo, Boolean(a.addCalendarReminder));
        if (res.todo) state.todos = reconcileTempId(state.todos, a.todo.id, res.todo);
        if (res.calendarWarning && bgToastHandler) bgToastHandler(res.calendarWarning, 'bad');
        return res;
      }
      case 'toggle_todo':
        return toggleTodo(state.config, a.id, a.done);
      case 'delete_todo':
        return deleteTodo(state.config, a.id);
      case 'upsert_expense': {
        const expPayload = { ...a.expense };
        if (job.meta?.fxNeedsRefresh) {
          const freshFx = await ensureFreshFx(true);
          if (freshFx && freshFx.source !== 'fallback' && Number(freshFx.cnyToJpy) > 5) {
            const newRate = Math.round(Number(freshFx.cnyToJpy) * 10000) / 10000;
            expPayload.rateCnyToJpy = newRate;
            expPayload.forceRate = true;
            state.expenses = state.expenses.map((e) => (
              String(e.id || '') === String(expPayload.id)
                ? {
                    ...e,
                    rateCnyToJpy: newRate,
                    amountJpy: e.currency === 'JPY' ? e.amount : convertCurrency(e.amount, 'CNY', 'JPY', newRate),
                    amountCny: e.currency === 'CNY' ? e.amount : convertCurrency(e.amount, 'JPY', 'CNY', newRate),
                  }
                : e
            ));
          }
        }
        const res = await upsertExpense(state.config, expPayload);
        if (res.expense) state.expenses = reconcileTempId(state.expenses, expPayload.id, res.expense);
        return res;
      }
      case 'delete_expense':
        return deleteExpense(state.config, a.id);
      case 'upsert_budget': {
        const res = await upsertBudget(state.config, a.budget);
        if (res.budget) state.budgets = reconcileTempId(state.budgets, a.budget.id, res.budget);
        return res;
      }
      case 'delete_budget':
        return deleteBudget(state.config, a.budget);
      case 'upsert_account': {
        const res = await upsertAccount(state.config, a.account);
        if (res.account) state.accounts = reconcileTempId(state.accounts, a.account.id, res.account);
        return res;
      }
      case 'delete_account':
        return deleteAccount(state.config, a.account);
      case 'upsert_quota': {
        const res = await upsertQuota(state.config, a.quota);
        const savedQ = res.quota || (Array.isArray(res.items) ? res.items[0] : null);
        if (savedQ) state.quotas = reconcileTempId(state.quotas, a.quota.id, savedQ);
        return res;
      }
      case 'delete_quota':
        return deleteQuota(state.config, a.quota);
      case 'create_event': {
        const res = await createCalendarEvent(state.config, a.payload);
        if (res.event && state.calApi.status === 'ok') {
          state.calApi = {
            ...state.calApi,
            events: reconcileTempId(state.calApi.events, a.tempId, res.event),
          };
        }
        return res;
      }
      case 'update_event': {
        const res = await updateCalendarEvent(state.config, a.payload);
        if (res.event && state.calApi.status === 'ok') {
          state.calApi = {
            ...state.calApi,
            events: state.calApi.events.map((e) => (String(e.id) === String(res.event.id) ? res.event : e)),
          };
        }
        return res;
      }
      case 'delete_event':
        return deleteCalendarEvent(state.config, a.id);
      default:
        return { ok: true };
    }
  };

  const flushSyncQueue = async () => {
    if (state.isDemo || !isConfigured(state.config) || !syncQueue.length) {
      state.pendingSyncCount = syncQueue.length;
      return true;
    }
    if (flushPromise) return flushPromise;

    clearTimeout(retryTimer);
    flushPromise = (async () => {
      state.syncing = true;
      state.syncError = '';
      notify();

      while (syncQueue.length > 0) {
        const job = syncQueue[0];
        try {
          await executeQueueJob(job);
          syncQueue.shift();
          saveSyncQueue(syncQueue);
          state.pendingSyncCount = syncQueue.length;
          state.syncError = '';
          persistLiveCache();
          notify();
        } catch (err) {
          job.attempts = (job.attempts || 0) + 1;
          job.lastError = err?.message || '同步失败';
          saveSyncQueue(syncQueue);
          state.syncing = false;
          state.pendingSyncCount = syncQueue.length;
          state.syncError = `有 ${syncQueue.length} 项待同步（${job.lastError}）`;
          notify();
          const backoffMs = Math.min(40000, 5000 * Math.pow(2, Math.min(3, job.attempts - 1)));
          if (typeof setTimeout === 'function') {
            clearTimeout(retryTimer);
            retryTimer = setTimeout(() => { flushSyncQueue(); }, backoffMs);
          }
          return false;
        }
      }

      state.syncing = false;
      state.syncError = '';
      state.pendingSyncCount = 0;
      state.lastSyncedAt = new Date().toISOString();
      persistLiveCache();
      notify();
      return true;
    })().finally(() => {
      flushPromise = null;
    });

    return flushPromise;
  };

  const enqueueSync = (op, args, meta = {}, onToast = null) => {
    if (onToast) bgToastHandler = onToast;
    if (state.isDemo) return;
    syncQueue.push({
      qid: `q_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      op,
      args,
      meta,
      createdAt: Date.now(),
      attempts: 0,
      lastError: '',
    });
    saveSyncQueue(syncQueue);
    state.pendingSyncCount = syncQueue.length;
    state.syncError = '';
    persistLiveCache();
    notify();
    flushSyncQueue();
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
      const hasPendingCal = syncQueue.some((j) => j.op === 'create_event' || j.op === 'update_event' || j.op === 'delete_event');
      if (!r.supported) {
        state.calApi = { ...emptyCalApi(), status: 'missing' };
      } else if (!r.ok) {
        state.calApi = { ...emptyCalApi(), status: 'error', error: r.error };
      } else if (!hasPendingCal) {
        state.calApi = { ...emptyCalApi(), status: 'ok', from, to, events: r.events, calendar: r.calendar };
        persistLiveCache();
      } else {
        state.calApi = { ...state.calApi, loading: false };
      }
    } catch (err) {
      if (reqId !== calReqSeq) return;
      if (state.calApi.status === 'ok') {
        state.calApi = { ...state.calApi, loading: false };
      } else {
        state.calApi = { ...state.calApi, loading: false, status: 'error', error: err.message || '读取 Google 日历失败' };
      }
    }
    notify();
  };

  const getEventList = () => (state.isDemo ? state.calendarEvents : state.calApi.events);
  const setEventList = (list) => {
    if (state.isDemo) state.calendarEvents = list;
    else state.calApi = { ...state.calApi, events: list };
  };
  const canWriteCalendar = () => state.isDemo || state.calApi.status === 'ok';

  return {
    state,
    loadCalendar,
    flushSyncQueue,
    ensureFreshFx,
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
    saveCalendarEvent(input, { onToast } = {}) {
      if (!canWriteCalendar()) {
        if (onToast) onToast('需要先完成 Google 日历连接', 'bad');
        return false;
      }
      const isNew = !input.id;
      const tempId = input.id || `usr_${Date.now()}`;
      const local = { ...buildRawEvent(input), id: tempId };
      const prev = getEventList().slice();
      setEventList(isNew ? prev.concat(local) : prev.map((e) => (String(e.id) === String(input.id) ? local : e)));
      persistAll();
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
      enqueueSync(isNew ? 'create_event' : 'update_event', { payload, tempId }, {}, onToast);
      if (onToast) onToast(isNew ? `已记录日程：${local.title}` : `已更新：${local.title}`, 'ok');
      return true;
    },
    removeCalendarEvent(id, { onToast } = {}) {
      if (!canWriteCalendar()) return false;
      const prev = getEventList().slice();
      setEventList(prev.filter((e) => String(e.id) !== String(id)));
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('delete_event', { id }, {}, onToast);
      }
      if (onToast) onToast('已删除日程', 'ok');
      return true;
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
    collapseSessions() {
      state.restShownCount = REST_SHOWN_DEFAULT;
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
        accounts: fresh.accounts || [],
        quotas: fresh.ai_quota || [],
        fx: fresh.fx,
        serverTime: fresh.serverTime,
      });
      persistDemoIfNeeded(state);
      notify();
    },
    async refresh({ silent = false, onToast } = {}) {
      if (onToast) bgToastHandler = onToast;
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
        if (!silent && onToast) onToast('演示数据已刷新', 'ok');
        return true;
      }

      if (syncQueue.length > 0) {
        const drained = await flushSyncQueue();
        if (!drained || syncQueue.length > 0) {
          if (!silent && onToast) onToast(state.syncError || '仍有本地改动待同步', 'bad');
          return false;
        }
      }

      state.syncing = true;
      state.syncError = '';
      notify();
      const calPromise = loadCalendar({ force: true });
      ensureFreshFx();
      try {
        const snap = await fetchSnapshot(state.config);
        if (syncQueue.length === 0) {
          applySnapshot(snap);
          state.lastSyncedAt = new Date().toISOString();
          persistLiveCache();
        }
        state.syncing = false;
        notify();
        if (!silent && onToast) onToast(`已同步 · ${snap.entries.length} 条记录`, 'ok');
        await calPromise;
        return true;
      } catch (err) {
        state.syncing = false;
        state.syncError = err.message || '同步失败';
        notify();
        if (!silent && onToast) onToast(state.syncError, 'bad');
        await calPromise;
        return false;
      }
    },
    async applyConfig(nextCfg, { onToast } = {}) {
      const saved = saveConfig(nextCfg);
      state.config = saved;
      state.calApi = emptyCalApi();
      syncQueue.length = 0;
      saveSyncQueue(syncQueue);
      state.pendingSyncCount = 0;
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
      state.pendingSyncCount = 0;
      state.calApi = emptyCalApi();
      syncQueue.length = 0;
      saveSyncQueue(syncQueue);
      try {
        localStorage.removeItem(LIVE_CACHE_KEY);
      } catch {
        // ignore
      }
      applySnapshot(loadDemoSnapshot());
      notify();
    },
    addTimeEntries(items, { onToast } = {}) {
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
      persistAll();
      notify();

      if (!state.isDemo) {
        for (const entry of added) enqueueSync('log_time', { entry }, {}, onToast);
      }
      return true;
    },
    updateTimeEntry(entry, nextValues, { onToast } = {}) {
      const orig = { ...entry };
      const nextDate = nextValues.date || entry.date;
      const nextTime = nextValues.time || hm(entry.timestamp) || '12:00';
      const nextTs = combineDateAndTimeIso(nextDate, nextTime);

      entry.activity = nextValues.activity;
      entry.date = nextDate;
      entry.timestamp = nextTs;
      entry.minutes = Math.round(Number(nextValues.minutes));
      entry.note = String(nextValues.note || '').trim();
      sortEntries();
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync(
          'update_time',
          {
            orig,
            next: {
              activity: entry.activity,
              minutes: entry.minutes,
              date: entry.date,
              time: nextTime,
              timestamp: entry.timestamp,
              note: entry.note,
            },
          },
          {},
          onToast,
        );
      }
      if (onToast) onToast(`已更新 ${entry.activity}`, 'ok');
      return true;
    },
    removeTimeEntry(entry, { onToast } = {}) {
      const idx = state.entries.indexOf(entry);
      if (idx < 0) return false;
      state.entries.splice(idx, 1);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('delete_time', { entry: { ...entry } }, {}, onToast);
      }
      if (onToast) onToast(`已删除 ${entry.activity}`, 'ok');
      return true;
    },
    saveGoal(goalInput, { onToast } = {}) {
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
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('upsert_goal', { goal: nextGoal }, {}, onToast);
      }
      if (onToast) onToast(isEdit ? `已更新目标：${nextGoal.activity}` : `已添加目标：${nextGoal.activity}`, 'ok');
      return true;
    },
    removeGoal(goal, { onToast } = {}) {
      const idx = state.goals.indexOf(goal);
      if (idx < 0) return false;
      state.goals.splice(idx, 1);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('delete_goal', { goal: { ...goal } }, {}, onToast);
      }
      if (onToast) onToast(`已删除目标：${goal.activity}`, 'ok');
      return true;
    },
    saveCustomActivity(actInput, { onToast } = {}) {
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
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('upsert_activity', { act: nextAct }, {}, onToast);
      }
      if (onToast) onToast(`已保存活动：${nextAct.name}`, 'ok');
      return true;
    },
    removeCustomActivity(act, { onToast } = {}) {
      state.customActivities = state.customActivities.filter((a) => a !== act && a.id !== act.id);
      setCustomActivities(state.customActivities);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('delete_activity', { act: { ...act } }, {}, onToast);
      }
      if (onToast) onToast(`已删除活动：${act.name}`, 'ok');
      return true;
    },
    saveRoutine(rtInput, { onToast } = {}) {
      const rt = {
        id: rtInput.id || `rt_${Date.now()}`,
        title: String(rtInput.title || '').trim(),
        activity: String(rtInput.activity || '').trim(),
        defaultMinutes: Math.max(1, Math.round(Number(rtInput.defaultMinutes || 15))),
        lastDoneDate: rtInput.lastDoneDate || '',
      };
      state.routines = state.routines.concat(rt);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('upsert_routine', { rt }, {}, onToast);
      }
      if (onToast) onToast(`已添加 Routine：${rt.title}`, 'ok');
      return true;
    },
    toggleRoutineDone(rt, { onToast } = {}) {
      const todayStr = ymd(new Date());
      const nextDate = rt.lastDoneDate === todayStr ? '' : todayStr;
      rt.lastDoneDate = nextDate;
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('toggle_routine', { id: rt.id, doneDate: nextDate }, {}, onToast);
      }
      return nextDate === todayStr;
    },
    removeRoutine(rt, { onToast } = {}) {
      const idx = state.routines.indexOf(rt);
      if (idx < 0) return false;
      state.routines.splice(idx, 1);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('delete_routine', { id: rt.id }, {}, onToast);
      }
      if (onToast) onToast('已删除 Routine', 'ok');
      return true;
    },
    saveTodo(todoInput, addCalendarReminder = false, { onToast } = {}) {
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
      state.todos = [todo].concat(state.todos);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('upsert_todo', { todo, addCalendarReminder: Boolean(addCalendarReminder) }, {}, onToast);
      }
      if (onToast) {
        onToast(
          addCalendarReminder && state.isDemo
            ? '已添加待办（演示模式：未写入真实日历）'
            : addCalendarReminder
              ? '已添加待办 · 后台推送日历提醒'
              : '已添加待办',
          'ok',
        );
      }
      return true;
    },
    toggleTodoDone(todo, { onToast } = {}) {
      todo.done = !todo.done;
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('toggle_todo', { id: todo.id, done: todo.done }, {}, onToast);
      }
      return todo.done;
    },
    removeTodo(todo, { onToast } = {}) {
      const idx = state.todos.indexOf(todo);
      if (idx < 0) return false;
      state.todos.splice(idx, 1);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('delete_todo', { id: todo.id }, {}, onToast);
      }
      if (onToast) onToast('已删除待办', 'ok');
      return true;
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
          persistAll();
          notify();
          if (onToast) onToast(`实时汇率已更新：1 CNY = ${fx.cnyToJpy} JPY`, 'ok');
        }
        return fx;
      } catch (err) {
        if (onToast) onToast(`更新汇率失败：${err.message}`, 'bad');
        return null;
      }
    },
    saveExpense(input, { onToast } = {}) {
      const rawAmt = Number(input.amount);
      if (!Number.isFinite(rawAmt) || rawAmt <= 0) return false;
      const flow = input.flow === 'in' ? 'in' : 'out';
      const currency = String(input.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
      const amount = currency === 'JPY' ? Math.round(rawAmt) : Math.round(rawAmt * 100) / 100;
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

      const accountId = String(input.accountId || '').trim();
      const matchedAcc = accountId
        ? state.accounts.find((a) => String(a.id || '') === accountId)
        : null;
      const accountName = matchedAcc
        ? matchedAcc.name
        : String(accountId ? (input.accountName || '') : '').trim();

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
        accountId,
        accountName,
      };

      const applySignedDelta = (accId, signedDeltaInAccCur) => {
        if (!accId || !signedDeltaInAccCur) return;
        const aIdx = state.accounts.findIndex((a) => String(a.id || '') === String(accId));
        if (aIdx < 0) return;
        const acc = state.accounts[aIdx];
        const aCur = String(acc.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
        const rawNext = Number(acc.balance || 0) + signedDeltaInAccCur;
        const nextBal = aCur === 'JPY' ? Math.round(rawNext) : Math.round(rawNext * 100) / 100;
        const updatedAcc = {
          ...acc,
          balance: nextBal,
          updatedAt: formatLocalIso(new Date()),
        };
        state.accounts = state.accounts.map((a, i) => (i === aIdx ? updatedAcc : a));
        if (!state.isDemo) {
          enqueueSync('upsert_account', { account: updatedAcc }, {}, onToast);
        }
      };

      const signedInTargetCur = (tx, targetCur, fallbackRate) => {
        if (!tx || !(Number(tx.amount) > 0)) return 0;
        const r = normalizeRate(tx.rateCnyToJpy || fallbackRate);
        const absVal = convertCurrency(tx.amount, tx.currency, targetCur, r);
        return tx.flow === 'in' ? absVal : -absVal;
      };

      if (isEdit && existing.accountId && existing.accountId === accountId) {
        const curAcc = state.accounts.find((a) => String(a.id || '') === accountId);
        if (curAcc) {
          const aCur = String(curAcc.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
          const delta = signedInTargetCur(nextExp, aCur, rate) - signedInTargetCur(existing, aCur, rate);
          if (delta !== 0) applySignedDelta(accountId, delta);
        }
      } else {
        if (isEdit && existing.accountId) {
          const prevAcc = state.accounts.find((a) => String(a.id || '') === String(existing.accountId));
          if (prevAcc) {
            const pCur = String(prevAcc.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
            applySignedDelta(existing.accountId, -signedInTargetCur(existing, pCur, rate));
          }
        }
        if (accountId && matchedAcc) {
          const nCur = String(matchedAcc.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
          applySignedDelta(accountId, signedInTargetCur(nextExp, nCur, rate));
        }
      }

      state.expenses = isEdit
        ? state.expenses.map((e, i) => (i === idx ? nextExp : e))
        : [nextExp].concat(state.expenses);
      persistAll();
      notify();

      if (!state.isDemo) {
        const fxAgeMs = state.fx?.updatedAt ? Date.now() - Date.parse(state.fx.updatedAt) : Infinity;
        const fxStale = !isEdit && (!state.fx?.updatedAt || state.fx.source === 'fallback' || !Number.isFinite(fxAgeMs) || fxAgeMs > 3600000);
        enqueueSync('upsert_expense', { expense: nextExp }, { fxNeedsRefresh: fxStale }, onToast);
      }
      if (onToast) {
        const accSuffix = accountName ? ` · ${accountName}` : '';
        onToast(isEdit ? `已更新账目${accSuffix}` : `已记一笔：${nextExp.category}${accSuffix}`, 'ok');
      }
      return true;
    },
    removeExpense(exp, { onToast } = {}) {
      const idx = state.expenses.indexOf(exp);
      if (idx < 0) return false;
      state.expenses.splice(idx, 1);

      if (exp.accountId) {
        const aIdx = state.accounts.findIndex((a) => String(a.id || '') === String(exp.accountId));
        if (aIdx >= 0) {
          const acc = state.accounts[aIdx];
          const aCur = String(acc.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
          const r = normalizeRate(exp.rateCnyToJpy || state.fx?.cnyToJpy);
          const absVal = convertCurrency(exp.amount, exp.currency, aCur, r);
          const reversal = exp.flow === 'in' ? -absVal : absVal;
          const rawNext = Number(acc.balance || 0) + reversal;
          const nextBal = aCur === 'JPY' ? Math.round(rawNext) : Math.round(rawNext * 100) / 100;
          const updatedAcc = {
            ...acc,
            balance: nextBal,
            updatedAt: formatLocalIso(new Date()),
          };
          state.accounts = state.accounts.map((a, i) => (i === aIdx ? updatedAcc : a));
          if (!state.isDemo) {
            enqueueSync('upsert_account', { account: updatedAcc }, {}, onToast);
          }
        }
      }

      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('delete_expense', { id: exp.id }, {}, onToast);
      }
      if (onToast) onToast('已删除这笔记录', 'ok');
      return true;
    },
    saveBudget(input, { onToast } = {}) {
      const category = String(input.category || '').trim();
      const rawAmt = Number(input.amount);
      if (!category || !Number.isFinite(rawAmt) || rawAmt <= 0) return false;
      const currency = String(input.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
      const amount = currency === 'JPY' ? Math.round(rawAmt) : Math.round(rawAmt * 100) / 100;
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
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('upsert_budget', { budget: nextBudget }, {}, onToast);
      }
      if (onToast) onToast(`已保存预算：${category === 'total' ? '总预算' : category}`, 'ok');
      return true;
    },
    removeBudget(budget, { onToast } = {}) {
      const idx = state.budgets.indexOf(budget);
      if (idx < 0) return false;
      state.budgets.splice(idx, 1);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('delete_budget', { budget: { ...budget } }, {}, onToast);
      }
      if (onToast) onToast('已删除预算', 'ok');
      return true;
    },
    saveAccount(input, { onToast } = {}) {
      const name = String(input.name || '').trim();
      const rawBal = Number(input.balance);
      if (!name || !Number.isFinite(rawBal)) return false;
      const currency = String(input.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
      const balance = currency === 'JPY' ? Math.round(rawBal) : Math.round(rawBal * 100) / 100;
      const idx = state.accounts.findIndex(
        (a) => (input.id && String(a.id) === String(input.id)) || String(a.name).toLowerCase() === name.toLowerCase(),
      );
      const isEdit = idx >= 0;
      const nextAcc = {
        id: input.id || (isEdit && state.accounts[idx].id) || `acc_${Date.now()}`,
        name,
        emoji: String(input.emoji || (isEdit && state.accounts[idx].emoji) || '💳').trim(),
        balance,
        currency,
        updatedAt: formatLocalIso(new Date()),
      };
      state.accounts = isEdit
        ? state.accounts.map((a, i) => (i === idx ? nextAcc : a))
        : state.accounts.concat(nextAcc);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('upsert_account', { account: nextAcc }, {}, onToast);
      }
      if (onToast) onToast(`已更新余额：${nextAcc.name}`, 'ok');
      return true;
    },
    // 余额转换: move money from one account to another. Only the two balances change;
    // it is not income or spending. toAmount is what arrives (it can differ when the
    // currencies differ, e.g. a private CNY→JPY exchange). Returns the amounts used, or null.
    transferBalance(input, { onToast } = {}) {
      const fromId = String(input.fromId || '');
      const toId = String(input.toId || '');
      if (!fromId || !toId || fromId === toId) return null;
      const fromAcc = state.accounts.find((a) => String(a.id || '') === fromId);
      const toAcc = state.accounts.find((a) => String(a.id || '') === toId);
      if (!fromAcc || !toAcc) return null;
      const curOf = (acc) => (String(acc.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY');
      const roundIn = (v, cur) => (cur === 'JPY' ? Math.round(v) : Math.round(v * 100) / 100);
      const fromCur = curOf(fromAcc);
      const toCur = curOf(toAcc);
      const fromAmount = roundIn(Number(input.fromAmount), fromCur);
      const toAmount = fromCur === toCur ? fromAmount : roundIn(Number(input.toAmount), toCur);
      if (!(fromAmount > 0) || !(toAmount > 0)) return null;

      const now = formatLocalIso(new Date());
      const nextFrom = { ...fromAcc, currency: fromCur, balance: roundIn(Number(fromAcc.balance || 0) - fromAmount, fromCur), updatedAt: now };
      const nextTo = { ...toAcc, currency: toCur, balance: roundIn(Number(toAcc.balance || 0) + toAmount, toCur), updatedAt: now };
      state.accounts = state.accounts.map((a) => {
        if (a === fromAcc) return nextFrom;
        if (a === toAcc) return nextTo;
        return a;
      });
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('upsert_account', { account: nextFrom }, {}, onToast);
        enqueueSync('upsert_account', { account: nextTo }, {}, onToast);
      }
      return { fromId, toId, fromAmount, toAmount, fromCur, toCur, from: nextFrom, to: nextTo };
    },
    removeAccount(acc, { onToast } = {}) {
      const idx = state.accounts.indexOf(acc);
      if (idx < 0) return false;
      state.accounts.splice(idx, 1);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('delete_account', { account: { ...acc } }, {}, onToast);
      }
      if (onToast) onToast(`已删除账户：${acc.name}`, 'ok');
      return true;
    },
    saveQuota(input, { onToast } = {}) {
      const provider = String(input.provider || '').trim();
      const label = String(input.label || '').trim();
      if (!provider || !label) return false;

      const idx = state.quotas.findIndex(
        (q) => (input.id && String(q.id || '') === String(input.id))
          || (String(q.provider || '').toLowerCase() === provider.toLowerCase()
            && String(q.label || '').toLowerCase() === label.toLowerCase()),
      );
      const isEdit = idx >= 0;
      const existing = isEdit ? state.quotas[idx] : null;
      const rawUsed = (input.used === '' || input.used === null || input.used === undefined) ? null : Number(input.used);
      const rawLimit = (input.limit === '' || input.limit === null || input.limit === undefined) ? null : Number(input.limit);
      const used = rawUsed !== null && Number.isFinite(rawUsed) ? rawUsed : null;
      const limit = rawLimit !== null && Number.isFinite(rawLimit) ? rawLimit : null;

      let pct = (input.percentUsed === '' || input.percentUsed === null || input.percentUsed === undefined)
        ? null
        : Number(input.percentUsed);
      if (pct === null || !Number.isFinite(pct)) {
        pct = used !== null && limit !== null && limit > 0 ? Math.round((used / limit) * 1000) / 10 : null;
      } else {
        pct = Math.round(pct * 10) / 10;
      }

      const slug = provider.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'ai';
      const nextQuota = {
        id: input.id || (existing && existing.id) || `q_${slug}_${Date.now()}`,
        provider,
        label,
        percentUsed: pct,
        used,
        limit,
        unit: String(input.unit || 'percent').trim() || 'percent',
        resetsAt: String(input.resetsAt || '').trim(),
        snapshotAt: String(input.snapshotAt || formatLocalIso(new Date())).trim(),
        note: String(input.note || '').trim(),
      };

      state.quotas = isEdit
        ? state.quotas.map((q, i) => (i === idx ? nextQuota : q))
        : state.quotas.concat(nextQuota);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('upsert_quota', { quota: nextQuota }, {}, onToast);
      }
      if (onToast) onToast(`已保存额度：${provider} · ${label}`, 'ok');
      return true;
    },
    removeQuota(quota, { onToast } = {}) {
      const idx = state.quotas.indexOf(quota);
      if (idx < 0) return false;
      state.quotas.splice(idx, 1);
      persistAll();
      notify();

      if (!state.isDemo) {
        enqueueSync('delete_quota', { quota: { ...quota } }, {}, onToast);
      }
      if (onToast) onToast(`已删除额度：${quota.label}`, 'ok');
      return true;
    },
    toggleLayoutEdit(forceVal) {
      state.layoutEditMode = typeof forceVal === 'boolean' ? forceVal : !state.layoutEditMode;
      notify();
    },
    getCardOrder(tab) {
      return normalizeTabOrder(tab, state.cardOrders?.[tab]);
    },
    moveCard(tab, cardId, delta) {
      const cur = normalizeTabOrder(tab, state.cardOrders?.[tab]);
      const idx = cur.indexOf(cardId);
      const nextIdx = idx + delta;
      if (idx < 0 || nextIdx < 0 || nextIdx >= cur.length) return false;
      const swapped = cur.slice();
      [swapped[idx], swapped[nextIdx]] = [swapped[nextIdx], swapped[idx]];
      state.cardOrders = { ...state.cardOrders, [tab]: swapped };
      saveCardOrders(state.cardOrders);
      notify();
      return true;
    },
    resetCardOrder(tab) {
      const def = (DEFAULT_CARD_ORDERS[tab] || []).slice();
      state.cardOrders = { ...state.cardOrders, [tab]: def };
      saveCardOrders(state.cardOrders);
      notify();
    },
  };
}
