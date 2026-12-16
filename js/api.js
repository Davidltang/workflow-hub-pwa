import { formatLocalIso, ymd } from './presets.js';

const CFG_KEY = 'wfh_config_v1';

export function loadConfig() {
  try {
    const raw = localStorage.getItem(CFG_KEY);
    if (!raw) return { hubUrl: '', token: '' };
    const parsed = JSON.parse(raw);
    return {
      hubUrl: String(parsed.hubUrl || '').trim(),
      token: String(parsed.token || '').trim(),
    };
  } catch {
    return { hubUrl: '', token: '' };
  }
}

export function saveConfig(cfg) {
  const clean = {
    hubUrl: String(cfg?.hubUrl || '').trim(),
    token: String(cfg?.token || '').trim(),
  };
  try {
    localStorage.setItem(CFG_KEY, JSON.stringify(clean));
  } catch {
    // ignore
  }
  return clean;
}

export function clearConfig() {
  try {
    localStorage.removeItem(CFG_KEY);
  } catch {
    // ignore
  }
  return { hubUrl: '', token: '' };
}

export function isConfigured(cfg) {
  return Boolean(cfg && cfg.hubUrl && cfg.token);
}

async function parseJsonResponse(res) {
  const text = await res.text();
  if (!text) {
    throw new Error(`服务端返回空响应（HTTP ${res.status}）`);
  }
  try {
    return JSON.parse(text);
  } catch {
    const snippet = text.trim().slice(0, 140).toLowerCase();
    if (snippet.includes('<!doctype') || snippet.includes('<html') || snippet.includes('accounts.google.com')) {
      throw new Error('Apps Script 返回了网页而非 JSON，请确认部署权限设为「Anyone（所有人）」且 URL 为 /exec');
    }
    throw new Error(`无法解析服务端 JSON（HTTP ${res.status}）`);
  }
}

export function normalizeEntries(rawDays) {
  const list = [];
  for (const row of Array.isArray(rawDays) ? rawDays : []) {
    if (!row) continue;
    if (Array.isArray(row.entries)) {
      const date = String(row.date || row.id || '').slice(0, 10);
      for (const e of row.entries) {
        const mins = Number(e?.minutes);
        const act = String(e?.activity || '').trim();
        if (act && Number.isFinite(mins) && mins > 0) {
          list.push({
            date,
            timestamp: String(e.at || e.timestamp || ''),
            activity: act,
            minutes: mins,
            source: String(e.source || ''),
            note: String(e.note || ''),
          });
        }
      }
    } else {
      const mins = Number(row.minutes);
      const act = String(row.activity || '').trim();
      const date = String(row.date || '').slice(0, 10) || (row.timestamp ? String(row.timestamp).slice(0, 10) : '');
      if (act && Number.isFinite(mins) && mins > 0) {
        list.push({
          date,
          timestamp: String(row.timestamp || row.at || ''),
          activity: act,
          minutes: mins,
          source: String(row.source || ''),
          note: String(row.note || ''),
        });
      }
    }
  }
  return list.sort((a, b) => `${b.date}|${b.timestamp}`.localeCompare(`${a.date}|${a.timestamp}`));
}

export async function fetchSnapshot(cfg) {
  let url;
  try {
    url = new URL(cfg.hubUrl);
  } catch {
    throw new Error('Web App URL 格式无效');
  }
  url.searchParams.set('action', 'snapshot');
  url.searchParams.set('token', cfg.token);
  url.searchParams.set('skipGoogleCal', '1');

  const res = await fetch(url.toString(), {
    method: 'GET',
    mode: 'cors',
    redirect: 'follow',
  });
  const data = await parseJsonResponse(res);
  if (!data.ok) {
    throw new Error(data.error || '读取快照失败');
  }
  if (data.service && !('time_days' in data)) {
    throw new Error('后端 Code.gs 尚未更新部署，请在 Apps Script 中创建新版本并重新部署');
  }
  return {
    entries: normalizeEntries(data.time_days),
    goals: Array.isArray(data.time_goals) ? data.time_goals : [],
    activities: Array.isArray(data.time_activities) ? data.time_activities : [],
    sessions: Array.isArray(data.ai_sessions) ? data.ai_sessions : [],
    usage: Array.isArray(data.ai_usage) ? data.ai_usage : [],
    calendarEvents: Array.isArray(data.calendar_events) ? data.calendar_events : [],
    routines: Array.isArray(data.routines) ? data.routines : [],
    todos: Array.isArray(data.todos) ? data.todos : [],
    expenses: Array.isArray(data.expenses) ? data.expenses : [],
    budgets: Array.isArray(data.budgets) ? data.budgets : [],
    accounts: Array.isArray(data.accounts) ? data.accounts : [],
    quotas: Array.isArray(data.ai_quota) ? data.ai_quota : [],
    fx: data.fx && typeof data.fx === 'object' ? data.fx : null,
    serverTime: String(data.serverTime || ''),
    // Snapshot keys the deployed Apps Script did not return (an older deployment)
    missing: ['calendar_events', 'todos', 'routines', 'expenses', 'budgets', 'accounts', 'ai_quota'].filter((k) => !Array.isArray(data[k])),
    calendarError: String(data.calendar_error || data.calendarError || ''),
  };
}

export async function fetchPublicFxRate() {
  if (typeof fetch !== 'function') {
    throw new Error('当前环境不支持网络请求');
  }
  const endpoints = [
    { url: 'https://open.er-api.com/v6/latest/CNY', source: 'open.er-api.com' },
    { url: 'https://api.frankfurter.app/latest?from=CNY&to=JPY', source: 'frankfurter.app' },
  ];
  let lastErr = null;
  for (const ep of endpoints) {
    try {
      const res = await fetch(ep.url, { method: 'GET', mode: 'cors' });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      const jpy = Number(data?.rates?.JPY);
      if (Number.isFinite(jpy) && jpy > 5 && jpy < 100) {
        return {
          cnyToJpy: Math.round(jpy * 10000) / 10000,
          updatedAt: new Date().toISOString(),
          source: ep.source,
        };
      }
    } catch (err) {
      lastErr = err;
    }
  }
  throw lastErr || new Error('获取公开汇率失败');
}

export async function fetchFxRate(cfg, { force = true } = {}) {
  try {
    const url = new URL(cfg.hubUrl);
    url.searchParams.set('action', 'fx_rate');
    url.searchParams.set('token', cfg.token);
    if (force) url.searchParams.set('force', '1');
    const res = await fetch(url.toString(), { method: 'GET', mode: 'cors', redirect: 'follow' });
    const data = await parseJsonResponse(res);
    if (data && data.ok && data.fx && data.fx.source !== 'fallback' && Number(data.fx.cnyToJpy) > 5) {
      return data.fx;
    }
  } catch {
    // fall through to public CORS FX rate
  }
  return fetchPublicFxRate();
}

// Google Calendar via the optional Calendar.gs hook (GET ?action=calendar).
// An older backend without the hook answers something else: report unsupported.
export async function fetchCalendar(cfg, from, to) {
  let url;
  try {
    url = new URL(cfg.hubUrl);
  } catch {
    throw new Error('Web App URL 格式无效');
  }
  url.searchParams.set('action', 'calendar');
  url.searchParams.set('token', cfg.token);
  url.searchParams.set('from', from);
  url.searchParams.set('to', to);
  const res = await fetch(url.toString(), { method: 'GET', mode: 'cors', redirect: 'follow' });
  let data;
  try {
    data = await parseJsonResponse(res);
  } catch {
    return { supported: false };
  }
  if (!data || data.source !== 'calendar_gs') return { supported: false };
  if (!data.ok) return { supported: true, ok: false, error: String(data.error || '读取 Google 日历失败') };
  return {
    supported: true,
    ok: true,
    events: Array.isArray(data.events) ? data.events : [],
    calendar: String(data.calendar || ''),
  };
}

export function createCalendarEvent(cfg, ev) {
  return postHub(cfg, { ...ev, action: 'create_event' });
}

export function updateCalendarEvent(cfg, ev) {
  return postHub(cfg, { ...ev, action: 'update_event' });
}

export function deleteCalendarEvent(cfg, id) {
  return postHub(cfg, { action: 'delete_event', id });
}

export async function postHub(cfg, payload) {
  const res = await fetch(cfg.hubUrl, {
    method: 'POST',
    mode: 'cors',
    redirect: 'follow',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ ...payload, token: cfg.token }),
  });
  const data = await parseJsonResponse(res);
  if (!data.ok) {
    throw new Error(data.error || '请求失败');
  }
  return data;
}

export function logTime(cfg, entry) {
  return postHub(cfg, {
    action: 'log_time',
    activity: entry.activity,
    minutes: entry.minutes,
    date: entry.date || ymd(new Date()),
    timestamp: entry.timestamp || formatLocalIso(new Date()),
    source: entry.source || 'PWA',
    note: entry.note || '',
  });
}

export function updateTime(cfg, origEntry, updated) {
  return postHub(cfg, {
    action: 'update_time',
    origTimestamp: origEntry.timestamp,
    origActivity: origEntry.activity,
    origMinutes: origEntry.minutes,
    activity: updated.activity,
    minutes: updated.minutes,
    date: updated.date,
    timestamp: updated.timestamp,
    note: updated.note || '',
    source: updated.source || origEntry.source || 'PWA',
  });
}

export function deleteTime(cfg, entry) {
  return postHub(cfg, {
    action: 'delete_time',
    timestamp: entry.timestamp,
    activity: entry.activity,
    minutes: entry.minutes,
  });
}

export function upsertGoal(cfg, goal) {
  return postHub(cfg, {
    action: 'upsert_goal',
    id: goal.id || '',
    activity: goal.activity,
    period: goal.period,
    kind: goal.kind,
    minutes: goal.minutes,
    since: goal.since,
  });
}

export function deleteGoal(cfg, goal) {
  return postHub(cfg, {
    action: 'delete_goal',
    id: goal.id || '',
    activity: goal.activity,
    period: goal.period,
    kind: goal.kind,
  });
}

export function upsertActivity(cfg, act) {
  return postHub(cfg, {
    action: 'upsert_activity',
    id: act.id || '',
    name: act.name,
    emoji: act.emoji,
    color: act.color,
    category: act.category,
    categoryLabel: act.categoryLabel || '',
    categoryColor: act.categoryColor || '',
    aliases: Array.isArray(act.aliases) ? act.aliases.join(' ') : String(act.aliases || ''),
  });
}

export function deleteActivity(cfg, act) {
  return postHub(cfg, {
    action: 'delete_activity',
    id: act.id || '',
    name: act.name || '',
  });
}

export function upsertRoutine(cfg, routine) {
  return postHub(cfg, {
    action: 'upsert_routine',
    id: routine.id || '',
    title: routine.title,
    activity: routine.activity || '',
    defaultMinutes: routine.defaultMinutes || 15,
    lastDoneDate: routine.lastDoneDate || '',
  });
}

export function toggleRoutine(cfg, id, doneDate) {
  return postHub(cfg, {
    action: 'toggle_routine',
    id,
    doneDate: doneDate || '',
  });
}

export function deleteRoutine(cfg, id) {
  return postHub(cfg, {
    action: 'delete_routine',
    id,
  });
}

export function upsertTodo(cfg, todo, addCalendarReminder = false) {
  return postHub(cfg, {
    action: 'upsert_todo',
    id: todo.id || '',
    title: todo.title,
    dueDate: todo.dueDate || '',
    dueTime: todo.dueTime || '',
    activity: todo.activity || '',
    done: Boolean(todo.done),
    calendarEventId: todo.calendarEventId || '',
    createdAt: todo.createdAt || '',
    addCalendarReminder: Boolean(addCalendarReminder),
  });
}

export function toggleTodo(cfg, id, done) {
  return postHub(cfg, {
    action: 'toggle_todo',
    id,
    done: Boolean(done),
  });
}

export function deleteTodo(cfg, id) {
  return postHub(cfg, {
    action: 'delete_todo',
    id,
  });
}

export function upsertExpense(cfg, expense) {
  return postHub(cfg, {
    action: 'upsert_expense',
    id: expense.id || '',
    date: expense.date || ymd(new Date()),
    timestamp: expense.timestamp || '',
    flow: expense.flow || 'out',
    amount: expense.amount,
    currency: expense.currency || 'JPY',
    rateCnyToJpy: expense.rateCnyToJpy,
    forceRate: Boolean(expense.forceRate),
    category: expense.category || '其他',
    note: expense.note || '',
    source: expense.source || 'PWA',
    accountId: expense.accountId || '',
    accountName: expense.accountName || '',
  });
}

export function deleteExpense(cfg, id) {
  return postHub(cfg, {
    action: 'delete_expense',
    id,
  });
}

export function upsertBudget(cfg, budget) {
  return postHub(cfg, {
    action: 'upsert_budget',
    id: budget.id || '',
    category: budget.category,
    amount: budget.amount,
    currency: budget.currency || 'JPY',
  });
}

export function deleteBudget(cfg, budget) {
  return postHub(cfg, {
    action: 'delete_budget',
    id: budget.id || '',
    category: budget.category || '',
  });
}

export function upsertAccount(cfg, account) {
  return postHub(cfg, {
    action: 'upsert_account',
    id: account.id || '',
    name: account.name,
    emoji: account.emoji || '💳',
    balance: account.balance,
    currency: account.currency || 'JPY',
    updatedAt: account.updatedAt || '',
  });
}

export function deleteAccount(cfg, account) {
  return postHub(cfg, {
    action: 'delete_account',
    id: account.id || '',
    name: account.name || '',
  });
}

export function upsertQuota(cfg, quota) {
  return postHub(cfg, {
    action: 'upsert_quota',
    id: quota.id || '',
    provider: quota.provider,
    label: quota.label,
    percentUsed: quota.percentUsed,
    used: quota.used,
    limit: quota.limit,
    unit: quota.unit || 'percent',
    resetsAt: quota.resetsAt || '',
    snapshotAt: quota.snapshotAt || '',
    note: quota.note || '',
  });
}

export function deleteQuota(cfg, quota) {
  return postHub(cfg, {
    action: 'delete_quota',
    id: quota.id || '',
    provider: quota.provider || '',
    label: quota.label || '',
  });
}

export function importTimeBatch(cfg, entries) {
  return postHub(cfg, {
    action: 'import_time_batch',
    entries,
  });
}

export function parseClaudeExportJson(rawJson) {
  const data = typeof rawJson === 'string' ? JSON.parse(rawJson) : rawJson;
  if (!data || typeof data !== 'object') {
    throw new Error('JSON 内容格式无效');
  }
  const entries = [];
  const goals = [];

  if (data.collections && typeof data.collections === 'object') {
    for (const [colKey, docs] of Object.entries(data.collections)) {
      if (!Array.isArray(docs)) continue;
      if (colKey.endsWith('/time/days')) {
        for (const doc of docs) {
          const dData = doc?.data || {};
          const dateStr = String(dData.date || doc?.id || '').slice(0, 10);
          for (const e of Array.isArray(dData.entries) ? dData.entries : []) {
            const act = String(e?.activity || '').trim();
            const mins = Math.round(Number(e?.minutes));
            if (!act || !Number.isFinite(mins) || mins <= 0 || !dateStr) continue;
            const dt = e.at ? new Date(e.at) : null;
            const ts = dt && !Number.isNaN(dt.getTime()) ? formatLocalIso(dt) : String(e.at || '');
            entries.push({
              date: dateStr,
              timestamp: ts,
              activity: act,
              minutes: mins,
              source: 'Claude Export',
              note: String(e.note || ''),
            });
          }
        }
      } else if (colKey.endsWith('/time/goals')) {
        for (const doc of docs) {
          const g = doc?.data || {};
          const act = String(g.activity || '').trim();
          const mins = Math.round(Number(g.minutes));
          if (!act || !Number.isFinite(mins) || mins <= 0) continue;
          goals.push({
            id: String(doc?.id || ''),
            activity: act,
            period: g.period === 'week' ? 'week' : 'day',
            kind: g.kind === 'max' ? 'max' : 'min',
            minutes: mins,
            since: String(g.since || '').slice(0, 10),
          });
        }
      }
    }
  } else if (Array.isArray(data.time_days)) {
    entries.push(...normalizeEntries(data.time_days));
    if (Array.isArray(data.time_goals)) goals.push(...data.time_goals);
  } else if (Array.isArray(data)) {
    entries.push(...normalizeEntries(data));
  }

  return { entries, goals };
}

export async function testConnection(cfg) {
  const snap = await fetchSnapshot(cfg);
  return {
    ok: true,
    entriesCount: snap.entries.length,
    goalsCount: snap.goals.length,
    activitiesCount: snap.activities.length,
    eventsCount: snap.calendarEvents.length,
    todosCount: snap.todos.length,
    sessionsCount: snap.sessions.length,
    usageCount: snap.usage.length,
    serverTime: snap.serverTime,
  };
}
