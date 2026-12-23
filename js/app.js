import { isConfigured, parseClaudeExportJson, testConnection } from './api.js';
import {
  activityLegend,
  calendarDays,
  clock,
  dateKeyOf,
  defaultScrollTop,
  eventsInRange,
  formatEventWhen,
  isGoogleRaw,
  normalizeCalendarEvents,
  rangeLabel,
  renderTimeGrid,
} from './calendar.js';
import {
  renderCategoryBar,
  renderDonut,
  renderHeatmap,
  renderTimeTrend,
  renderUsageChart,
  USAGE_FAMILIES,
} from './charts.js';
import {
  ACCOUNT_EMOJI_CHOICES,
  EXPENSE_CATEGORIES,
  computeAccountsSummary,
  computeMoneySummary,
  convertCurrency,
  entryAmountIn,
  fmtAmt,
  fmtAmtCode,
  moneyCategoryMeta,
  normalizeRate,
  parseExpenseQuickText,
  renderMoneyDailyBar,
  renderMoneyDonut,
} from './money.js';
import { parseQuickText } from './parser.js';
import {
  COLOR_SWATCHES,
  EMOJI_CHOICES,
  EXTENDED_DURATIONS,
  QUICK_DURATIONS,
  activityColor,
  activityEmoji,
  addDays,
  agentColor,
  ago,
  canonicalActivity,
  combineDateAndTimeIso,
  dur,
  fmtTokens,
  getActivitiesByCategory,
  getAllActivities,
  getAllCategories,
  getCategoryMeta,
  hm,
  md,
  until,
  weekdayShort,
  ymd,
} from './presets.js';
import { createStore, REST_SHOWN_DEFAULT } from './state.js';
import {
  computeActivityHeatmap,
  computeGoalProgress,
  computePeriodAnalytics,
  computeTimeSplit,
  computeTimeTotal,
  computeTimeTrend,
  computeUsageSummary,
  groupSessions,
} from './stats.js';

const store = createStore();
const { state } = store;

// DOM refs
const rootEl = document.documentElement;
const metaThemeColor = document.getElementById('meta-theme-color');
const headerSubtitle = document.getElementById('header-subtitle');
const themeIcon = document.getElementById('theme-icon');
const btnLayout = document.getElementById('btn-layout');
const btnTheme = document.getElementById('btn-theme');
const btnRefresh = document.getElementById('btn-refresh');
const btnSettings = document.getElementById('btn-settings');
const connDot = document.getElementById('conn-dot');
const demoBanner = document.getElementById('demo-banner');
const syncErrBanner = document.getElementById('sync-err-banner');
const syncErrText = document.getElementById('sync-err-text');
const appMain = document.getElementById('app-main');
const ptrIndicator = document.getElementById('ptr-indicator');
const ptrText = document.getElementById('ptr-text');

const viewLog = document.getElementById('view-log');
const viewSchedule = document.getElementById('view-schedule');
const viewAgents = document.getElementById('view-agents');
const viewMoney = document.getElementById('view-money');
const viewStats = document.getElementById('view-stats');
const tabButtons = [...document.querySelectorAll('.tab-btn')];

// Duration Bottom Sheet refs
const sheetBackdrop = document.getElementById('sheet-backdrop');
const durationSheet = document.getElementById('duration-sheet');
const sheetEmoji = document.getElementById('sheet-emoji');
const sheetTitle = document.getElementById('sheet-title');
const sheetSub = document.getElementById('sheet-sub');
const sheetClose = document.getElementById('sheet-close');
const sheetPills = document.getElementById('sheet-pills');
const sheetCustomForm = document.getElementById('sheet-custom-form');
const sheetDate = document.getElementById('sheet-date');
const sheetTime = document.getElementById('sheet-time');
const sheetCustomMin = document.getElementById('sheet-custom-min');
const sheetNote = document.getElementById('sheet-note');

// Calendar Event Detail Sheet refs
const eventBackdrop = document.getElementById('event-backdrop');
const eventSheet = document.getElementById('event-sheet');
const eventTitle = document.getElementById('event-title');
const eventDetail = document.getElementById('event-detail');
const eventClose = document.getElementById('event-close');
const eventActions = document.getElementById('event-actions');
const eventEditBtn = document.getElementById('event-edit-btn');
const eventDeleteBtn = document.getElementById('event-delete-btn');
const eventReadonlyHint = document.getElementById('event-readonly-hint');

// New / Edit Calendar Event Sheet refs
const evformBackdrop = document.getElementById('evform-backdrop');
const evformSheet = document.getElementById('evform-sheet');
const evformTitle = document.getElementById('evform-title');
const evformClose = document.getElementById('evform-close');
const evform = document.getElementById('evform');
const evformName = document.getElementById('evform-name');
const evformDate = document.getElementById('evform-date');
const evformAllDay = document.getElementById('evform-allday');
const evformTimeRow = document.getElementById('evform-time-row');
const evformStart = document.getElementById('evform-start');
const evformEnd = document.getElementById('evform-end');
const evformLocation = document.getElementById('evform-location');
const evformDesc = document.getElementById('evform-desc');
const evformHint = document.getElementById('evform-hint');
const evformSave = document.getElementById('evform-save');

// Edit Entry Bottom Sheet refs
const editBackdrop = document.getElementById('edit-backdrop');
const editEntrySheet = document.getElementById('edit-entry-sheet');
const editClose = document.getElementById('edit-close');
const editEntryForm = document.getElementById('edit-entry-form');
const editActivity = document.getElementById('edit-activity');
const editDate = document.getElementById('edit-date');
const editTime = document.getElementById('edit-time');
const editMin = document.getElementById('edit-min');
const editNote = document.getElementById('edit-note');
const editDeleteBtn = document.getElementById('edit-delete-btn');

// Edit Goal Bottom Sheet refs
const goalBackdrop = document.getElementById('goal-backdrop');
const goalSheet = document.getElementById('goal-sheet');
const goalSheetClose = document.getElementById('goal-sheet-close');
const goalEditForm = document.getElementById('goal-edit-form');
const goalEditActivity = document.getElementById('goal-edit-activity');
const goalEditActList = document.getElementById('goal-edit-act-list');
const goalEditPeriod = document.getElementById('goal-edit-period');
const goalEditKind = document.getElementById('goal-edit-kind');
const goalEditMin = document.getElementById('goal-edit-min');
const goalEditMinHint = document.getElementById('goal-edit-min-hint');
const goalEditSince = document.getElementById('goal-edit-since');
const goalEditDelete = document.getElementById('goal-edit-delete');
const goalEditSave = document.getElementById('goal-edit-save');

// Expense Sheet refs
const expenseBackdrop = document.getElementById('expense-backdrop');
const expenseSheet = document.getElementById('expense-sheet');
const expenseSheetTitle = document.getElementById('expense-sheet-title');
const expenseSheetClose = document.getElementById('expense-sheet-close');
const expenseForm = document.getElementById('expense-form');
const expFlowOut = document.getElementById('exp-flow-out');
const expFlowIn = document.getElementById('exp-flow-in');
const expAmount = document.getElementById('exp-amount');
const expCurJpy = document.getElementById('exp-cur-jpy');
const expCurCny = document.getElementById('exp-cur-cny');
const expConvHint = document.getElementById('exp-conv-hint');
const expCatWrap = document.getElementById('exp-cat-wrap');
const expCatGrid = document.getElementById('exp-cat-grid');
const expAccountWrap = document.getElementById('exp-account-wrap');
const expAccountGrid = document.getElementById('exp-account-grid');
const expDate = document.getElementById('exp-date');
const expNote = document.getElementById('exp-note');
const expDeleteBtn = document.getElementById('exp-delete-btn');
const expSaveBtn = document.getElementById('exp-save-btn');

// Budget Sheet refs
const budgetBackdrop = document.getElementById('budget-backdrop');
const budgetSheet = document.getElementById('budget-sheet');
const budgetSheetTitle = document.getElementById('budget-sheet-title');
const budgetSheetClose = document.getElementById('budget-sheet-close');
const budgetForm = document.getElementById('budget-form');
const bdgCategory = document.getElementById('bdg-category');
const bdgAmount = document.getElementById('bdg-amount');
const bdgCurJpy = document.getElementById('bdg-cur-jpy');
const bdgCurCny = document.getElementById('bdg-cur-cny');
const bdgConvHint = document.getElementById('bdg-conv-hint');
const bdgDeleteBtn = document.getElementById('bdg-delete-btn');
const bdgSaveBtn = document.getElementById('bdg-save-btn');

// Balance Transfer (余额转换) Sheet refs
const transferBackdrop = document.getElementById('transfer-backdrop');
const transferSheet = document.getElementById('transfer-sheet');
const xferClose = document.getElementById('xfer-close');
const xferForm = document.getElementById('xfer-form');
const xferFromGrid = document.getElementById('xfer-from-grid');
const xferToGrid = document.getElementById('xfer-to-grid');
const xferFromAmt = document.getElementById('xfer-from-amt');
const xferToAmt = document.getElementById('xfer-to-amt');
const xferFromCur = document.getElementById('xfer-from-cur');
const xferToCur = document.getElementById('xfer-to-cur');
const xferToRow = document.getElementById('xfer-to-row');
const xferSwap = document.getElementById('xfer-swap');
const xferHint = document.getElementById('xfer-hint');
const xferSave = document.getElementById('xfer-save');

// Account Balance Sheet refs
const accountBackdrop = document.getElementById('account-backdrop');
const accountSheet = document.getElementById('account-sheet');
const accSheetTitle = document.getElementById('acc-sheet-title');
const accSheetClose = document.getElementById('acc-sheet-close');
const accountForm = document.getElementById('account-form');
const accName = document.getElementById('acc-name');
const accEmojiRow = document.getElementById('acc-emoji-row');
const accEmoji = document.getElementById('acc-emoji');
const accBalance = document.getElementById('acc-balance');
const accCurJpy = document.getElementById('acc-cur-jpy');
const accCurCny = document.getElementById('acc-cur-cny');
const accConvHint = document.getElementById('acc-conv-hint');
const accDeltaInput = document.getElementById('acc-delta-input');
const accDeltaSub = document.getElementById('acc-delta-sub');
const accDeltaAdd = document.getElementById('acc-delta-add');
const accDeleteBtn = document.getElementById('acc-delete-btn');
const accSaveBtn = document.getElementById('acc-save-btn');

// AI Quota Sheet refs
const quotaBackdrop = document.getElementById('quota-backdrop');
const quotaSheet = document.getElementById('quota-sheet');
const quotaSheetTitle = document.getElementById('quota-sheet-title');
const quotaSheetClose = document.getElementById('quota-sheet-close');
const quotaForm = document.getElementById('quota-form');
const quotaProvider = document.getElementById('quota-provider');
const quotaUnit = document.getElementById('quota-unit');
const quotaLabel = document.getElementById('quota-label');
const quotaPct = document.getElementById('quota-pct');
const quotaResets = document.getElementById('quota-resets');
const quotaUsed = document.getElementById('quota-used');
const quotaLimit = document.getElementById('quota-limit');
const quotaNote = document.getElementById('quota-note');
const quotaDeleteBtn = document.getElementById('quota-delete-btn');
const quotaSaveBtn = document.getElementById('quota-save-btn');

// Add / Manage Custom Activity Modal refs
const actBackdrop = document.getElementById('act-backdrop');
const activityModal = document.getElementById('activity-modal');
const actModalClose = document.getElementById('act-modal-close');
const actForm = document.getElementById('act-form');
const actName = document.getElementById('act-name');
const actCategory = document.getElementById('act-category');
const actNewCatRow = document.getElementById('act-new-cat-row');
const actNewCatName = document.getElementById('act-new-cat-name');
const actNewCatColor = document.getElementById('act-new-cat-color');
const actEmoji = document.getElementById('act-emoji');
const actEmojiGrid = document.getElementById('act-emoji-grid');
const actSwatchRow = document.getElementById('act-swatch-row');
const actColor = document.getElementById('act-color');
const actAliases = document.getElementById('act-aliases');
const actSaveBtn = document.getElementById('act-save-btn');
const actCustomWrap = document.getElementById('act-custom-wrap');
const actCustomList = document.getElementById('act-custom-list');

// Settings Modal refs
const settingsBackdrop = document.getElementById('settings-backdrop');
const settingsModal = document.getElementById('settings-modal');
const settingsClose = document.getElementById('settings-close');
const settingsForm = document.getElementById('settings-form');
const cfgUrl = document.getElementById('cfg-url');
const cfgToken = document.getElementById('cfg-token');
const cfgTheme = document.getElementById('cfg-theme');
const settingsStatus = document.getElementById('settings-status');
const btnTestConn = document.getElementById('btn-test-conn');
const btnSaveConn = document.getElementById('btn-save-conn');
const btnClearConn = document.getElementById('btn-clear-conn');
const btnResetDemo = document.getElementById('btn-reset-demo');
const btnImportJson = document.getElementById('btn-import-json');
const importJsonFile = document.getElementById('import-json-file');
const appVersionEl = document.getElementById('app-version');

// Toast refs
const toastEl = document.getElementById('toast');
const toastMsgEl = document.getElementById('toast-msg');
const toastActionBtn = document.getElementById('toast-action');
let toastTimer = 0;

// Transient UI state preserved across renders
let quickDraft = '';
let quickInputFocused = false;
let goalFormOpen = false;
let routineFormOpen = false;
let todoOptsOpen = false;
let breakdownOpen = false;
let moneyQuickDraft = '';
let moneyQuickFocused = false;

function el(tag, className, text) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

function showToast(msg, tone = 'ok', action = null) {
  clearTimeout(toastTimer);
  toastMsgEl.textContent = msg;
  toastEl.className = `toast ${tone}`;
  if (action && action.label && typeof action.onClick === 'function') {
    toastActionBtn.textContent = action.label;
    toastActionBtn.hidden = false;
    toastActionBtn.onclick = () => {
      toastEl.hidden = true;
      action.onClick();
    };
  } else {
    toastActionBtn.hidden = true;
    toastActionBtn.onclick = null;
  }
  toastEl.hidden = false;
  toastTimer = setTimeout(() => {
    toastEl.hidden = true;
  }, action ? 4800 : 3000);
}

function armDeleteButton(btn, onConfirm) {
  if (btn.dataset.armed === '1') {
    btn.disabled = true;
    onConfirm();
    return;
  }
  btn.dataset.armed = '1';
  btn.classList.add('armed');
  const orig = btn.textContent;
  btn.textContent = '确定？';
  setTimeout(() => {
    if (btn.isConnected && !btn.disabled) {
      btn.dataset.armed = '';
      btn.classList.remove('armed');
      btn.textContent = orig;
    }
  }, 3000);
}

function resolveEffectiveTheme(themePref) {
  if (themePref === 'night' || themePref === 'paper') return themePref;
  return window.matchMedia && window.matchMedia('(prefers-color-scheme: light)').matches ? 'paper' : 'night';
}

function applyTheme() {
  if (state.theme === 'night' || state.theme === 'paper') {
    rootEl.setAttribute('data-theme', state.theme);
  } else {
    rootEl.removeAttribute('data-theme');
  }
  const effective = resolveEffectiveTheme(state.theme);
  metaThemeColor.setAttribute('content', effective === 'paper' ? '#f6f1e7' : '#13152c');
  themeIcon.textContent = effective === 'paper' ? '☀️' : '🌙';
}

function renderHeader() {
  const todayText = new Date().toLocaleDateString('zh-CN', { month: 'long', day: 'numeric', weekday: 'short' });
  const split = computeTimeSplit(state.entries);
  const todaySum = split.day.reduce((s, r) => s + r.minutes, 0);
  const workingCount = state.sessions.filter((s) => s.status === '进行中').length;
  const syncText = !state.isDemo && state.pendingSyncCount > 0
    ? ` · ${state.syncing ? '同步中' : '待同步'} ${state.pendingSyncCount}`
    : '';
  headerSubtitle.textContent = `${todayText} · 今日已记 ${dur(todaySum)}${workingCount ? ` · ${workingCount} 个 AI` : ''}${syncText}`;

  btnRefresh.classList.toggle('spinning', state.syncing);
  btnLayout.classList.toggle('active', Boolean(state.layoutEditMode));
  connDot.className = `conn-dot ${
    state.isDemo ? 'demo' : state.syncError ? 'err' : state.pendingSyncCount > 0 ? 'pending' : 'ok'
  }`;
  demoBanner.hidden = !state.isDemo;
  syncErrBanner.hidden = state.isDemo || !state.syncError;
  if (state.syncError) syncErrText.textContent = state.syncError;
}

function appendOrderedCards(frag, tab, cardDefs) {
  const defMap = new Map(cardDefs.map((c) => [c.id, c]));
  const order = store.getCardOrder(tab);
  const ordered = [];
  const seen = new Set();
  for (const id of order) {
    const def = defMap.get(id);
    if (def && !seen.has(id)) {
      seen.add(id);
      ordered.push(def);
    }
  }
  for (const def of cardDefs) {
    if (!seen.has(def.id)) ordered.push(def);
  }

  if (state.layoutEditMode) {
    const bar = el('div', 'layout-edit-bar');
    bar.append(el('span', '', '调整当前页卡片顺序'));
    const actions = el('div', 'layout-edit-actions');
    const resetBtn = el('button', 'btn sm', '恢复默认');
    resetBtn.type = 'button';
    resetBtn.addEventListener('click', () => store.resetCardOrder(tab));
    const doneBtn = el('button', 'btn sm primary', '完成');
    doneBtn.type = 'button';
    doneBtn.addEventListener('click', () => store.toggleLayoutEdit(false));
    actions.append(resetBtn, doneBtn);
    bar.appendChild(actions);
    frag.appendChild(bar);
  }

  ordered.forEach((def, idx) => {
    if (state.layoutEditMode) {
      def.node.classList.add('is-reordering');
      const ctrlBar = el('div', 'card-order-bar');
      ctrlBar.appendChild(el('span', 'card-order-label', `#${idx + 1} · ${def.title}`));
      const btns = el('div', 'card-order-btns');
      const upBtn = el('button', 'btn sm', '↑ 上移');
      upBtn.type = 'button';
      upBtn.disabled = idx === 0;
      upBtn.addEventListener('click', () => store.moveCard(tab, def.id, -1));
      const dnBtn = el('button', 'btn sm', '↓ 下移');
      dnBtn.type = 'button';
      dnBtn.disabled = idx === ordered.length - 1;
      dnBtn.addEventListener('click', () => store.moveCard(tab, def.id, 1));
      btns.append(upBtn, dnBtn);
      ctrlBar.appendChild(btns);
      def.node.prepend(ctrlBar);
    }
    frag.appendChild(def.node);
  });
}

function renderSheet() {
  const act = state.activeSheetActivity;
  if (!act) {
    sheetBackdrop.hidden = true;
    durationSheet.hidden = true;
    return;
  }

  const color = activityColor(act);
  const todayStr = ymd(new Date());
  const nowTime = hm(new Date().toISOString()) || '12:00';
  durationSheet.style.setProperty('--act-c', color);
  sheetEmoji.textContent = activityEmoji(act);
  sheetEmoji.style.setProperty('--act-c', color);
  sheetTitle.textContent = act;
  sheetSub.textContent = state.selectedDate === todayStr ? '记到今天（可改日期与时间）' : `记到 ${md(state.selectedDate)}`;

  sheetDate.value = state.selectedDate || todayStr;
  sheetTime.value = nowTime;

  sheetPills.replaceChildren();
  const makePill = (m, label, extraClass = '') => {
    const btn = el('button', `dur-pill ${extraClass}`.trim(), label);
    btn.type = 'button';
    btn.addEventListener('click', async () => {
      const note = sheetNote.value.trim();
      const targetDate = sheetDate.value || state.selectedDate || todayStr;
      const targetTime = sheetTime.value || nowTime;
      store.closeSheet();
      const ok = await store.addTimeEntries(
        [{ date: targetDate, time: targetTime, activity: act, minutes: m, note }],
        { onToast: showToast },
      );
      if (ok) {
        showToast(`已记录 ${act} +${m}m`, 'ok');
      }
    });
    return btn;
  };

  for (const item of QUICK_DURATIONS) {
    sheetPills.appendChild(makePill(item.minutes, item.label));
  }
  const extWrap = el('div', 'ext-pills');
  for (const item of EXTENDED_DURATIONS) {
    extWrap.appendChild(makePill(item.minutes, item.label, 'sm'));
  }
  sheetPills.appendChild(extWrap);

  sheetCustomMin.value = '';
  sheetNote.value = state.activeSheetNote || '';
  sheetBackdrop.hidden = false;
  durationSheet.hidden = false;
}

function renderEditSheet() {
  const entry = state.editingEntry;
  if (!entry) {
    editBackdrop.hidden = true;
    editEntrySheet.hidden = true;
    return;
  }

  editActivity.replaceChildren();
  const allActs = getAllActivities();
  const hasEntryAct = allActs.some((a) => a.name.toLowerCase() === entry.activity.toLowerCase());
  for (const a of allActs) {
    const opt = document.createElement('option');
    opt.value = a.name;
    opt.textContent = `${a.emoji} ${a.name}`;
    editActivity.appendChild(opt);
  }
  if (!hasEntryAct) {
    const opt = document.createElement('option');
    opt.value = entry.activity;
    opt.textContent = entry.activity;
    editActivity.appendChild(opt);
  }
  editActivity.value = allActs.find((a) => a.name.toLowerCase() === entry.activity.toLowerCase())?.name || entry.activity;
  editDate.value = entry.date || ymd(new Date());
  editTime.value = hm(entry.timestamp) || '12:00';
  editMin.value = String(entry.minutes || 30);
  editNote.value = entry.note || '';

  editDeleteBtn.disabled = false;
  editDeleteBtn.dataset.armed = '';
  editDeleteBtn.classList.remove('armed');
  editDeleteBtn.textContent = '删除这条';

  editBackdrop.hidden = false;
  editEntrySheet.hidden = false;
}

let editingGoal = null;

function updateGoalMinHint() {
  const mins = Math.round(Number(goalEditMin.value));
  goalEditMinHint.textContent = Number.isFinite(mins) && mins > 0 ? `= ${dur(mins)}` : '';
}

function openGoalSheet(rawGoal) {
  if (!rawGoal) return;
  editingGoal = rawGoal;

  goalEditActList.replaceChildren();
  for (const a of getAllActivities()) {
    const opt = document.createElement('option');
    opt.value = a.name;
    goalEditActList.appendChild(opt);
  }

  goalEditActivity.value = rawGoal.activity || '';
  goalEditPeriod.value = rawGoal.period === 'week' ? 'week' : 'day';
  goalEditKind.value = rawGoal.kind === 'max' ? 'max' : 'min';
  goalEditMin.value = String(Math.round(Number(rawGoal.minutes) || 60));
  goalEditSince.value = /^\d{4}-\d{2}-\d{2}$/.test(String(rawGoal.since || '')) ? String(rawGoal.since) : '';
  updateGoalMinHint();

  goalEditSave.disabled = false;
  goalEditDelete.disabled = false;
  goalEditDelete.dataset.armed = '';
  goalEditDelete.classList.remove('armed');
  goalEditDelete.textContent = '删除目标';

  goalBackdrop.hidden = false;
  goalSheet.hidden = false;
}

function closeGoalSheet() {
  editingGoal = null;
  goalBackdrop.hidden = true;
  goalSheet.hidden = true;
}

let editingExpense = null;
let expSheetFlow = 'out';
let expSheetCur = 'JPY';
let expSheetCat = '餐饮';
let expSheetAccountId = '';

function syncExpenseSheetUI() {
  expFlowOut.classList.toggle('active', expSheetFlow === 'out');
  expFlowIn.classList.toggle('active', expSheetFlow === 'in');
  expCurJpy.classList.toggle('active', expSheetCur === 'JPY');
  expCurCny.classList.toggle('active', expSheetCur === 'CNY');
  expCatWrap.hidden = expSheetFlow === 'in';
  expAccountWrap.hidden = !state.accounts || state.accounts.length === 0;
  for (const btn of expCatGrid.querySelectorAll('.money-cat-chip')) {
    btn.classList.toggle('active', btn.dataset.cat === expSheetCat);
  }
  for (const btn of expAccountGrid.querySelectorAll('.exp-acc-chip')) {
    btn.classList.toggle('active', (btn.dataset.accId || '') === (expSheetAccountId || ''));
  }
  const amt = Number(expAmount.value);
  const rate = editingExpense
    ? normalizeRate(editingExpense.rateCnyToJpy || state.fx?.cnyToJpy)
    : normalizeRate(state.fx?.cnyToJpy);
  const matchedAcc = expSheetAccountId
    ? state.accounts.find((a) => String(a.id || '') === String(expSheetAccountId))
    : null;
  const accNote = matchedAcc
    ? ` · 将从「${matchedAcc.name}」${expSheetFlow === 'in' ? '增加' : '扣减'}余额`
    : '';
  if (Number.isFinite(amt) && amt > 0) {
    const other = expSheetCur === 'JPY' ? 'CNY' : 'JPY';
    const conv = convertCurrency(amt, expSheetCur, other, rate);
    expConvHint.textContent = `按${editingExpense ? '锁定' : '实时'}汇率 1 CNY = ${rate} JPY · 折合 ${fmtAmtCode(conv, other)}${accNote}`;
  } else {
    expConvHint.textContent = `当前实时汇率：1 CNY = ${rate} JPY（记账后永久锁定该笔汇率）${accNote}`;
  }
}

function renderExpenseCategoryGrid() {
  expCatGrid.replaceChildren();
  for (const c of EXPENSE_CATEGORIES) {
    const btn = el('button', `money-cat-chip${expSheetCat === c.id ? ' active' : ''}`, `${c.emoji} ${c.label}`);
    btn.type = 'button';
    btn.dataset.cat = c.id;
    btn.style.setProperty('--cat-c', c.color);
    btn.addEventListener('click', () => {
      expSheetCat = c.id;
      syncExpenseSheetUI();
    });
    expCatGrid.appendChild(btn);
  }
}

function renderExpenseAccountGrid() {
  expAccountGrid.replaceChildren();
  const noneBtn = el('button', `exp-acc-chip${!expSheetAccountId ? ' active' : ''}`, '不指定');
  noneBtn.type = 'button';
  noneBtn.dataset.accId = '';
  noneBtn.addEventListener('click', () => {
    expSheetAccountId = '';
    syncExpenseSheetUI();
  });
  expAccountGrid.appendChild(noneBtn);

  for (const acc of state.accounts || []) {
    const active = String(expSheetAccountId || '') === String(acc.id || '');
    const btn = el('button', `exp-acc-chip${active ? ' active' : ''}`, `${acc.emoji || '💳'} ${acc.name}`);
    btn.type = 'button';
    btn.dataset.accId = String(acc.id || '');
    btn.addEventListener('click', () => {
      expSheetAccountId = String(acc.id || '');
      if (!editingExpense && !String(expAmount.value || '').trim()) {
        expSheetCur = String(acc.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
      }
      syncExpenseSheetUI();
    });
    expAccountGrid.appendChild(btn);
  }
}

function openExpenseSheet({ expense = null, flow = 'out', category = '餐饮', currency = state.displayCurrency, note = '', accountId = '' } = {}) {
  editingExpense = expense;
  if (expense) {
    expenseSheetTitle.textContent = '修改账目';
    expSheetFlow = expense.flow === 'in' ? 'in' : 'out';
    expSheetCur = expense.currency === 'CNY' ? 'CNY' : 'JPY';
    expSheetCat = expense.category || '其他';
    expSheetAccountId = String(expense.accountId || '');
    expAmount.value = String(expense.amount);
    expDate.value = expense.date || ymd(new Date());
    expNote.value = expense.note || '';
    expDeleteBtn.hidden = false;
    expDeleteBtn.disabled = false;
    expDeleteBtn.dataset.armed = '';
    expDeleteBtn.classList.remove('armed');
    expDeleteBtn.textContent = '删除这笔';
  } else {
    expenseSheetTitle.textContent = flow === 'in' ? '记一笔收入 (流入)' : `记一笔 · ${category}`;
    expSheetFlow = flow === 'in' ? 'in' : 'out';
    expSheetCur = currency === 'CNY' ? 'CNY' : 'JPY';
    expSheetCat = flow === 'in' ? '收入' : (category || '餐饮');
    expSheetAccountId = String(accountId || '');
    expAmount.value = '';
    expDate.value = ymd(new Date());
    expNote.value = note || '';
    expDeleteBtn.hidden = true;
  }
  expSaveBtn.disabled = false;
  renderExpenseCategoryGrid();
  renderExpenseAccountGrid();
  syncExpenseSheetUI();
  expenseBackdrop.hidden = false;
  expenseSheet.hidden = false;
  setTimeout(() => expAmount.focus(), 60);
}

function closeExpenseSheet() {
  editingExpense = null;
  expenseBackdrop.hidden = true;
  expenseSheet.hidden = true;
}

let bdgSheetCur = 'JPY';
let editingBudgetRaw = null;

function syncBudgetSheetUI() {
  bdgCurJpy.classList.toggle('active', bdgSheetCur === 'JPY');
  bdgCurCny.classList.toggle('active', bdgSheetCur === 'CNY');
  const rate = normalizeRate(state.fx?.cnyToJpy);
  const amt = Number(bdgAmount.value);
  if (Number.isFinite(amt) && amt > 0) {
    const other = bdgSheetCur === 'JPY' ? 'CNY' : 'JPY';
    const conv = convertCurrency(amt, bdgSheetCur, other, rate);
    bdgConvHint.textContent = `按当前汇率 1 CNY = ${rate} JPY · 折合 ${fmtAmtCode(conv, other)}`;
  } else {
    bdgConvHint.textContent = `按当前汇率 1 CNY = ${rate} JPY 自动换算`;
  }
  const cat = bdgCategory.value;
  editingBudgetRaw = state.budgets.find((b) => String(b.category).toLowerCase() === cat.toLowerCase()) || null;
  bdgDeleteBtn.hidden = !editingBudgetRaw;
  bdgDeleteBtn.disabled = false;
  bdgDeleteBtn.dataset.armed = '';
  bdgDeleteBtn.classList.remove('armed');
  bdgDeleteBtn.textContent = '清除预算';
}

function openBudgetSheet(category = 'total') {
  bdgCategory.value = category || 'total';
  const existing = state.budgets.find((b) => String(b.category).toLowerCase() === bdgCategory.value.toLowerCase());
  editingBudgetRaw = existing || null;
  if (existing) {
    budgetSheetTitle.textContent = `修改预算 · ${bdgCategory.value === 'total' ? '总预算' : bdgCategory.value}`;
    bdgSheetCur = existing.currency === 'CNY' ? 'CNY' : 'JPY';
    bdgAmount.value = String(existing.amount);
  } else {
    budgetSheetTitle.textContent = `设置预算 · ${bdgCategory.value === 'total' ? '总预算' : bdgCategory.value}`;
    bdgSheetCur = state.displayCurrency;
    bdgAmount.value = '';
  }
  bdgSaveBtn.disabled = false;
  syncBudgetSheetUI();
  budgetBackdrop.hidden = false;
  budgetSheet.hidden = false;
}

function closeBudgetSheet() {
  editingBudgetRaw = null;
  budgetBackdrop.hidden = true;
  budgetSheet.hidden = true;
}

// ---------- 余额转换 (balance transfer between two accounts) ----------
let xferFromId = '';
let xferToId = '';
let xferToTouched = false; // the user typed the received amount themselves

const accCur = (acc) => (String(acc?.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY');
const findAccount = (id) => (state.accounts || []).find((a) => String(a.id || '') === String(id || '')) || null;

function readAmount(input) {
  const n = Number(String(input.value || '').replace(/,/g, ''));
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function renderXferGrid(grid, selectedId, disabledId, onPick) {
  grid.replaceChildren();
  for (const acc of state.accounts || []) {
    const id = String(acc.id || '');
    const btn = el('button', `exp-acc-chip${id === selectedId ? ' active' : ''}`, `${acc.emoji || '💳'} ${acc.name}`);
    btn.type = 'button';
    btn.disabled = id === disabledId;
    btn.addEventListener('click', () => onPick(id));
    grid.appendChild(btn);
  }
}

function syncTransferUI() {
  const from = findAccount(xferFromId);
  const to = findAccount(xferToId);
  renderXferGrid(xferFromGrid, xferFromId, xferToId, (id) => {
    xferFromId = id;
    xferToTouched = false;
    syncTransferUI();
  });
  renderXferGrid(xferToGrid, xferToId, xferFromId, (id) => {
    xferToId = id;
    xferToTouched = false;
    syncTransferUI();
  });

  const fromCur = from ? accCur(from) : '';
  const toCur = to ? accCur(to) : '';
  xferFromCur.textContent = fromCur || '—';
  xferToCur.textContent = toCur || '—';
  const crossCur = Boolean(from && to && fromCur !== toCur);
  xferToRow.hidden = !crossCur;

  const fromAmt = readAmount(xferFromAmt);
  const rate = normalizeRate(state.fx?.cnyToJpy);
  if (crossCur && !xferToTouched) {
    xferToAmt.value = fromAmt ? String(convertCurrency(fromAmt, fromCur, toCur, rate)) : '';
  }
  const toAmt = crossCur ? readAmount(xferToAmt) : fromAmt;

  const lines = [];
  if (from && to && fromAmt > 0 && toAmt > 0) {
    const after = (acc, delta) => fmtAmtCode(Number(acc.balance || 0) + delta, accCur(acc));
    lines.push(`${from.emoji || '💳'} ${from.name}：${fmtAmtCode(from.balance, fromCur)} → ${after(from, -fromAmt)}`);
    lines.push(`${to.emoji || '💳'} ${to.name}：${fmtAmtCode(to.balance, toCur)} → ${after(to, toAmt)}`);
    if (crossCur) {
      const cnyAmt = fromCur === 'CNY' ? fromAmt : toAmt;
      const jpyAmt = fromCur === 'JPY' ? fromAmt : toAmt;
      lines.push(`这次按 1 CNY = ${(jpyAmt / cnyAmt).toFixed(2)} JPY（实时汇率 ${rate}），转入金额可以改成实际拿到的数。`);
    }
  } else if (!from || !to) {
    lines.push('选好转出和转入的账户，填上金额。');
  }
  lines.push('只改这两个账户的余额，不算收入或支出。');
  xferHint.replaceChildren(...lines.flatMap((t, i) => (i ? [document.createElement('br'), document.createTextNode(t)] : [document.createTextNode(t)])));
  xferSave.disabled = !(from && to && from !== to && fromAmt > 0 && toAmt > 0);
}

function openTransferSheet(fromAcc = null) {
  xferFromId = fromAcc ? String(fromAcc.id || '') : '';
  xferToId = '';
  xferToTouched = false;
  xferFromAmt.value = '';
  xferToAmt.value = '';
  syncTransferUI();
  transferBackdrop.hidden = false;
  transferSheet.hidden = false;
}

function closeTransferSheet() {
  transferBackdrop.hidden = true;
  transferSheet.hidden = true;
}

let editingAccount = null;
let accSheetCur = 'JPY';

function syncAccountSheetUI() {
  accCurJpy.classList.toggle('active', accSheetCur === 'JPY');
  accCurCny.classList.toggle('active', accSheetCur === 'CNY');
  const rate = normalizeRate(state.fx?.cnyToJpy);
  const bal = Number(accBalance.value);
  if (Number.isFinite(bal)) {
    const other = accSheetCur === 'JPY' ? 'CNY' : 'JPY';
    const conv = convertCurrency(bal, accSheetCur, other, rate);
    accConvHint.textContent = `按实时汇率 1 CNY = ${rate} JPY · 折合 ${fmtAmtCode(conv, other)}`;
  } else {
    accConvHint.textContent = `按实时汇率 1 CNY = ${rate} JPY 自动换算`;
  }
}

function renderAccountEmojiPicker() {
  accEmojiRow.replaceChildren();
  for (const emo of ACCOUNT_EMOJI_CHOICES) {
    const b = el('button', 'emoji-pick', emo);
    b.type = 'button';
    b.addEventListener('click', () => { accEmoji.value = emo; });
    accEmojiRow.appendChild(b);
  }
}

function openAccountSheet(acc = null) {
  editingAccount = acc;
  if (acc) {
    accSheetTitle.textContent = `更新余额 · ${acc.name}`;
    accName.value = acc.name;
    accEmoji.value = acc.emoji || '💳';
    accSheetCur = acc.currency === 'CNY' ? 'CNY' : 'JPY';
    accBalance.value = String(acc.balance);
    accDeleteBtn.hidden = false;
    accDeleteBtn.disabled = false;
    accDeleteBtn.dataset.armed = '';
    accDeleteBtn.classList.remove('armed');
    accDeleteBtn.textContent = '删除账户';
  } else {
    accSheetTitle.textContent = '添加余额账户';
    accName.value = '';
    accEmoji.value = '💳';
    accSheetCur = state.displayCurrency;
    accBalance.value = '';
    accDeleteBtn.hidden = true;
  }
  accDeltaInput.value = '';
  accSaveBtn.disabled = false;
  renderAccountEmojiPicker();
  syncAccountSheetUI();
  accountBackdrop.hidden = false;
  accountSheet.hidden = false;
}

function closeAccountSheet() {
  editingAccount = null;
  accountBackdrop.hidden = true;
  accountSheet.hidden = true;
}

let editingQuota = null;

function toDatetimeLocalVal(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}T${p(d.getHours())}:${p(d.getMinutes())}`;
}

function openQuotaSheet(q = null, presetProvider = 'Claude', presetLabel = '') {
  editingQuota = q;
  if (q) {
    quotaSheetTitle.textContent = `修改额度 · ${q.provider}`;
    quotaProvider.value = q.provider || 'Claude';
    quotaUnit.value = q.unit || 'percent';
    quotaLabel.value = q.label || '';
    quotaPct.value = q.percentUsed !== null && q.percentUsed !== undefined ? String(q.percentUsed) : '';
    quotaUsed.value = q.used !== null && q.used !== undefined ? String(q.used) : '';
    quotaLimit.value = q.limit !== null && q.limit !== undefined ? String(q.limit) : '';
    quotaResets.value = toDatetimeLocalVal(q.resetsAt);
    quotaNote.value = q.note || '';
    quotaDeleteBtn.hidden = false;
    quotaDeleteBtn.disabled = false;
    quotaDeleteBtn.dataset.armed = '';
    quotaDeleteBtn.classList.remove('armed');
    quotaDeleteBtn.textContent = '删除此项';
  } else {
    quotaSheetTitle.textContent = '添加 / 更新 AI 额度';
    quotaProvider.value = presetProvider || 'Claude';
    quotaUnit.value = presetProvider === 'Anthropic' ? 'USD' : 'percent';
    quotaLabel.value = presetLabel || (presetProvider === 'Anthropic' ? 'API 本月花费' : presetProvider === 'Gemini' ? 'Gemini Pro 额度' : '5 小时额度');
    quotaPct.value = '';
    quotaUsed.value = '';
    quotaLimit.value = '';
    quotaResets.value = '';
    quotaNote.value = '';
    quotaDeleteBtn.hidden = true;
  }
  quotaSaveBtn.disabled = false;
  quotaBackdrop.hidden = false;
  quotaSheet.hidden = false;
}

function closeQuotaSheet() {
  editingQuota = null;
  quotaBackdrop.hidden = true;
  quotaSheet.hidden = true;
}

function renderActivityModal() {
  const modal = state.activityModal;
  if (!modal.open) {
    actBackdrop.hidden = true;
    activityModal.hidden = true;
    return;
  }

  const editing = modal.editingId
    ? state.customActivities.find((a) => a.id === modal.editingId)
    : null;

  actCategory.replaceChildren();
  for (const c of getAllCategories()) {
    const opt = document.createElement('option');
    opt.value = c.id;
    opt.textContent = `${c.label}（${c.zh}）`;
    actCategory.appendChild(opt);
  }
  const newOpt = document.createElement('option');
  newOpt.value = '__new__';
  newOpt.textContent = '+ 新建分类（如 Creative）';
  actCategory.appendChild(newOpt);

  if (editing) {
    actName.value = editing.name;
    actCategory.value = editing.category || 'work';
    actEmoji.value = editing.emoji || '✨';
    actColor.value = editing.color || '#F59E0B';
    actAliases.value = Array.isArray(editing.aliases) ? editing.aliases.join(' ') : (editing.aliases || '');
    actSaveBtn.textContent = '保存修改';
  } else {
    actName.value = '';
    actCategory.value = modal.defaultCategory || 'work';
    const catMeta = getCategoryMeta(actCategory.value);
    actEmoji.value = '✨';
    actColor.value = catMeta.color || '#F59E0B';
    actAliases.value = '';
    actSaveBtn.textContent = '添加活动';
  }
  actNewCatRow.hidden = actCategory.value !== '__new__';

  // Populate Emoji Grid
  actEmojiGrid.replaceChildren();
  for (const emo of EMOJI_CHOICES) {
    const b = el('button', 'emoji-pick', emo);
    b.type = 'button';
    b.addEventListener('click', () => { actEmoji.value = emo; });
    actEmojiGrid.appendChild(b);
  }

  // Populate Color Swatches (preserve color input at the end)
  [...actSwatchRow.querySelectorAll('.swatch-btn')].forEach((n) => n.remove());
  for (const hex of COLOR_SWATCHES) {
    const sw = el('button', 'swatch-btn');
    sw.type = 'button';
    sw.style.background = hex;
    sw.setAttribute('aria-label', hex);
    sw.addEventListener('click', () => { actColor.value = hex; });
    actSwatchRow.insertBefore(sw, actColor);
  }

  // Existing Custom Activities List
  if (state.customActivities.length) {
    actCustomWrap.hidden = false;
    actCustomList.replaceChildren();
    for (const act of state.customActivities) {
      const li = el('li', 'custom-act-row');
      const dot = el('span', 'entry-dot');
      dot.style.background = act.color;
      const lbl = el('span', 'custom-act-name', `${act.emoji} ${act.name} · ${getCategoryMeta(act.category).label}`);
      const editB = el('button', 'del-btn', '编辑');
      editB.type = 'button';
      editB.addEventListener('click', () => store.openActivityModal(act.category, act.id));
      const delB = el('button', 'del-btn', '删除');
      delB.type = 'button';
      delB.addEventListener('click', () => {
        armDeleteButton(delB, () => store.removeCustomActivity(act, { onToast: showToast }));
      });
      li.append(dot, lbl, editB, delB);
      actCustomList.appendChild(li);
    }
  } else {
    actCustomWrap.hidden = true;
  }

  actBackdrop.hidden = false;
  activityModal.hidden = false;
}

function bindDonutSwipe(slotEl, onPrev, onNext) {
  let sx = 0;
  let sy = 0;
  let tracking = false;
  slotEl.addEventListener('touchstart', (ev) => {
    if (ev.touches.length !== 1) {
      tracking = false;
      return;
    }
    sx = ev.touches[0].clientX;
    sy = ev.touches[0].clientY;
    tracking = true;
  }, { passive: true });
  slotEl.addEventListener('touchend', (ev) => {
    if (!tracking || !ev.changedTouches.length) return;
    tracking = false;
    const dx = ev.changedTouches[0].clientX - sx;
    const dy = ev.changedTouches[0].clientY - sy;
    if (Math.abs(dx) >= 32 && Math.abs(dx) > Math.abs(dy) * 1.2) {
      if (dx < 0) onPrev();
      else onNext();
    }
  }, { passive: true });
}

function buildDonutNav(labelText, offset, { prevAria, nextAria, resetAria, onPrev, onNext, onReset }) {
  const nav = el('div', 'donut-nav');
  const prevBtn = el('button', 'donut-nav-btn', '‹');
  prevBtn.type = 'button';
  prevBtn.setAttribute('aria-label', prevAria);
  prevBtn.addEventListener('click', onPrev);

  const lblBtn = el('button', `donut-nav-label${offset < 0 ? ' is-past' : ''}`, labelText);
  lblBtn.type = 'button';
  if (offset < 0) {
    lblBtn.title = resetAria;
    lblBtn.setAttribute('aria-label', resetAria);
    lblBtn.addEventListener('click', onReset);
  }

  const nextBtn = el('button', 'donut-nav-btn', '›');
  nextBtn.type = 'button';
  nextBtn.disabled = offset >= 0;
  nextBtn.setAttribute('aria-label', nextAria);
  nextBtn.addEventListener('click', onNext);

  nav.append(prevBtn, lblBtn, nextBtn);
  return nav;
}

function buildGoalSwipeRow(g, origGoal, swipeCtrl) {
  const ACTION_W = 116;
  const wrap = el('div', 'goal-swipe-wrap');

  const actions = el('div', 'goal-swipe-actions');
  const editSwipeBtn = el('button', 'goal-swipe-btn edit', '编辑');
  editSwipeBtn.type = 'button';
  const delSwipeBtn = el('button', 'goal-swipe-btn del', '删除');
  delSwipeBtn.type = 'button';
  actions.append(editSwipeBtn, delSwipeBtn);

  const card = el('div', 'goal-item goal-swipe-card');
  const top = el('div', 'goal-top');
  const actWrap = el('div', 'goal-act');
  actWrap.append(
    el('span', '', `${activityEmoji(g.activity)} ${g.activity}`),
    el('span', 'goal-rule', `${g.period === 'week' ? '每周' : '每天'}${g.kind === 'max' ? '最多' : '至少'} ${g.targetDur}`),
  );
  const badge = el(
    'span',
    g.kind === 'max' ? (g.met ? 'badge ok' : 'badge bad') : (g.met ? 'badge ok' : 'badge'),
    g.kind === 'max' ? (g.met ? '未超标' : '已超出') : (g.met ? '已达成' : '进行中'),
  );
  top.append(actWrap, badge);

  const bar = el('div', 'prog-track');
  const fill = el('i', 'prog-fill');
  fill.style.width = `${Math.min(100, g.pct)}%`;
  fill.style.background = g.kind === 'max'
    ? (g.met ? activityColor(g.activity) : 'var(--bad)')
    : (g.met ? 'var(--ok)' : activityColor(g.activity));
  bar.appendChild(fill);

  const foot = el('div', 'goal-foot');
  foot.append(
    el(
      'span',
      '',
      `${g.period === 'week' ? '本周' : '今天'} ${g.doneDur} · ${
        g.kind === 'max'
          ? (g.met ? `还剩 ${g.gap}` : `超出 ${g.gap}`)
          : (g.met ? '已达成' : `还差 ${g.gap}`)
      }`,
    ),
    el('span', 'goal-streak', g.streak > 0 ? `🔥 连续 ${g.streak} ${g.period === 'week' ? '周' : '天'}` : ''),
  );
  card.append(top, bar, foot);
  wrap.append(actions, card);

  let opened = false;
  const setSlide = (tx) => {
    card.classList.remove('dragging');
    card.style.transform = tx ? `translateX(${tx}px)` : '';
    opened = tx <= -ACTION_W / 2;
    wrap.classList.toggle('is-open', opened);
  };

  editSwipeBtn.addEventListener('click', () => {
    setSlide(0);
    swipeCtrl.clearIf(wrap);
    if (origGoal) openGoalSheet(origGoal);
  });
  delSwipeBtn.addEventListener('click', () => {
    if (!origGoal) return;
    armDeleteButton(delSwipeBtn, () => store.removeGoal(origGoal, { onToast: showToast }));
  });

  // Long-press (~420ms) opens edit sheet directly (cancelled on any scroll/drag > 10px)
  let lpTimer = 0;
  let glowTimer = 0;
  let lpX = 0;
  let lpY = 0;
  let longPressed = false;
  const clearPress = () => {
    clearTimeout(lpTimer);
    clearTimeout(glowTimer);
    card.classList.remove('pressing');
  };

  card.addEventListener('pointerdown', (ev) => {
    if (ev.button && ev.button !== 0) return;
    longPressed = false;
    lpX = ev.clientX;
    lpY = ev.clientY;
    glowTimer = setTimeout(() => card.classList.add('pressing'), 80);
    lpTimer = setTimeout(() => {
      longPressed = true;
      clearPress();
      swipeCtrl.closeAll();
      if (navigator.vibrate) navigator.vibrate(12);
      if (origGoal) openGoalSheet(origGoal);
    }, 420);
  });
  card.addEventListener('pointermove', (ev) => {
    if (Math.hypot(ev.clientX - lpX, ev.clientY - lpY) > 10) clearPress();
  });
  card.addEventListener('pointerup', clearPress);
  card.addEventListener('pointercancel', clearPress);
  card.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    if (!longPressed && goalSheet.hidden && origGoal) {
      swipeCtrl.closeAll();
      openGoalSheet(origGoal);
    }
  });

  // Horizontal swipe: left reveals Edit/Delete tray; right swipe on closed card opens Edit directly
  let sx = 0;
  let sy = 0;
  let baseTx = 0;
  let swipeMode = '';
  let lastDx = 0;

  card.addEventListener('touchstart', (ev) => {
    if (ev.touches.length !== 1) return;
    sx = ev.touches[0].clientX;
    sy = ev.touches[0].clientY;
    baseTx = opened ? -ACTION_W : 0;
    swipeMode = '';
    lastDx = 0;
  }, { passive: true });

  card.addEventListener('touchmove', (ev) => {
    if (ev.touches.length !== 1) return;
    const dx = ev.touches[0].clientX - sx;
    const dy = ev.touches[0].clientY - sy;
    if (!swipeMode) {
      if (Math.abs(dx) < 8 && Math.abs(dy) < 8) return;
      if (Math.abs(dx) > Math.abs(dy) * 1.2) {
        swipeMode = 'h';
        clearPress();
        swipeCtrl.closeOthers(wrap);
      } else {
        swipeMode = 'v';
        clearPress();
        return;
      }
    }
    if (swipeMode !== 'h') return;
    ev.preventDefault();
    lastDx = dx;
    const clamped = Math.max(-ACTION_W, Math.min(48, baseTx + dx));
    card.classList.add('dragging');
    card.style.transform = clamped ? `translateX(${clamped}px)` : '';
  }, { passive: false });

  const finishSwipe = () => {
    if (swipeMode !== 'h') return;
    swipeMode = '';
    if (baseTx === 0 && lastDx >= 46) {
      setSlide(0);
      if (origGoal) openGoalSheet(origGoal);
      return;
    }
    const finalTx = baseTx + lastDx;
    if (finalTx <= -44) {
      setSlide(-ACTION_W);
      swipeCtrl.setOpen(setSlide, wrap);
    } else {
      setSlide(0);
      swipeCtrl.clearIf(wrap);
    }
  };
  card.addEventListener('touchend', finishSwipe, { passive: true });
  card.addEventListener('touchcancel', finishSwipe, { passive: true });

  card.addEventListener('click', () => {
    if (longPressed) {
      longPressed = false;
      return;
    }
    if (opened) {
      setSlide(0);
      swipeCtrl.clearIf(wrap);
    }
  });

  return wrap;
}

function renderLogView() {
  const nowDate = new Date();
  const todayStr = ymd(nowDate);
  const donutOpts = { dayOffset: state.donutDayOffset, weekOffset: state.donutWeekOffset };
  const split = computeTimeSplit(state.entries, nowDate, donutOpts);
  const total = computeTimeTotal(split, nowDate, donutOpts);
  const todayTotal = state.entries
    .filter((e) => e.date === todayStr)
    .reduce((s, e) => s + (Number(e.minutes) || 0), 0);
  const goals = computeGoalProgress(state.entries, state.goals, nowDate);
  const groupedCats = getActivitiesByCategory();

  const frag = document.createDocumentFragment();

  // === Unified Card 1: Category Horizontal Rows + Quick Text + Compact Scrollable Recent Entries ===
  const logCard = el('section', 'card log-main-card');
  const head = el('div', 'card-head');
  const titleWrap = el('div');
  titleWrap.append(
    el('h2', 'card-title', '一键记录'),
    el('p', 'card-sub', `左右滑动分类选活动 · 今日 ${dur(todayTotal)}`),
  );

  const headRight = el('div', 'head-right-actions');
  const addActBtn = el('button', 'btn sm', '+ 活动');
  addActBtn.type = 'button';
  addActBtn.addEventListener('click', () => store.openActivityModal('work'));

  const dateWrap = el('label', 'date-chip');
  dateWrap.append(el('span', '', state.selectedDate === todayStr ? '今天' : md(state.selectedDate)));
  const dateInput = document.createElement('input');
  dateInput.type = 'date';
  dateInput.value = state.selectedDate;
  dateInput.setAttribute('aria-label', '选择记录日期');
  dateInput.addEventListener('change', () => {
    store.setSelectedDate(dateInput.value || todayStr);
  });
  dateWrap.appendChild(dateInput);
  headRight.append(addActBtn, dateWrap);
  head.append(titleWrap, headRight);
  logCard.appendChild(head);

  // Category horizontal swipe rows
  const catRows = el('div', 'cat-rows');
  for (const cat of groupedCats) {
    if (!cat.activities.length) continue;
    const row = el('div', 'cat-row');
    row.style.setProperty('--cat-c', cat.color);

    const rail = el('div', 'cat-rail');
    const tag = el('div', 'cat-tag');
    tag.append(el('span', 'cat-dot'), el('span', 'cat-name', cat.label));
    rail.appendChild(tag);

    for (const act of cat.activities) {
      const btn = el('button', 'act-tile');
      btn.type = 'button';
      btn.style.setProperty('--act-c', act.color);
      btn.setAttribute('aria-label', `记录 ${act.name}`);
      btn.append(el('span', 'act-circle sm', act.emoji), el('span', 'act-label', act.name));
      btn.addEventListener('click', () => store.openSheet(act.name));
      rail.appendChild(btn);
    }

    const addTile = el('button', 'act-tile add-tile');
    addTile.type = 'button';
    addTile.setAttribute('aria-label', `向 ${cat.label} 添加活动`);
    addTile.append(el('span', 'act-circle sm', '+'), el('span', 'act-label', '新增'));
    addTile.addEventListener('click', () => store.openActivityModal(cat.id));
    rail.appendChild(addTile);

    row.appendChild(rail);
    catRows.appendChild(row);
  }
  logCard.appendChild(catRows);

  // Quick Text Shorthand Form
  const quickForm = el('form', 'quick-form mt-sm');
  quickForm.autocomplete = 'off';
  const quickRow = el('div', 'quick-row');
  const quickInput = document.createElement('input');
  quickInput.type = 'text';
  quickInput.id = 'quick-text-input';
  quickInput.className = 'field-input';
  quickInput.placeholder = '速记：科研 90、旅行 2h、DJ 45m';
  quickInput.setAttribute('aria-label', '快捷文本记录');
  quickInput.enterKeyHint = 'send';
  quickInput.value = quickDraft;

  const quickSubmit = el('button', 'btn primary', '添加');
  quickSubmit.type = 'submit';
  quickRow.append(quickInput, quickSubmit);

  const previewEl = el('p', 'parse-preview');
  const updatePreview = () => {
    const val = quickInput.value.trim();
    if (!val) {
      previewEl.hidden = true;
      previewEl.textContent = '';
      return;
    }
    const parsed = parseQuickText(val, state.selectedDate);
    previewEl.hidden = false;
    previewEl.replaceChildren();
    if (parsed.items.length) {
      previewEl.appendChild(
        el(
          'span',
          'preview-ok',
          `将添加：${parsed.items
            .map((i) => `${i.activity} ${dur(i.minutes)}${i.date === todayStr ? '' : ` (${md(i.date)})`}`)
            .join(' · ')}`,
        ),
      );
    }
    if (parsed.bad.length) {
      previewEl.appendChild(
        el(
          'span',
          'preview-bad',
          `${parsed.items.length ? '；' : ''}未识别：${parsed.bad.map((b) => `「${b}」`).join('')}`,
        ),
      );
    }
  };

  quickInput.addEventListener('focus', () => { quickInputFocused = true; });
  quickInput.addEventListener('blur', () => { quickInputFocused = false; });
  quickInput.addEventListener('input', () => {
    quickDraft = quickInput.value;
    updatePreview();
  });

  quickForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const val = quickInput.value.trim();
    if (!val) return;
    const parsed = parseQuickText(val, state.selectedDate);
    if (!parsed.items.length || parsed.bad.length) {
      updatePreview();
      showToast('格式示例：「科研 90」「睡觉 7h」「旅行 2h」', 'bad');
      return;
    }
    quickSubmit.disabled = true;
    quickDraft = '';
    quickInput.value = '';
    updatePreview();
    const ok = await store.addTimeEntries(parsed.items, { onToast: showToast });
    quickSubmit.disabled = false;
    if (ok) {
      showToast(`已记录 ${parsed.items.map((i) => `${i.activity} +${i.minutes}m`).join(' · ')}`, 'ok');
    }
  });

  quickForm.append(quickRow, previewEl);
  updatePreview();
  logCard.appendChild(quickForm);

  // Embedded Compact Single-Line Scrollable Recent Entries inside Card 1
  const recentWrap = el('div', 'recent-embedded');
  const recentHead = el('div', 'recent-head');
  const showAll = state.recentScope === 'all';
  const filteredEntries = showAll
    ? state.entries.slice(0, 30)
    : state.entries.filter((e) => e.date === state.selectedDate);

  recentHead.append(
    el('span', 'recent-title', showAll ? `最近记录 (${filteredEntries.length})` : `${state.selectedDate === todayStr ? '今日记录' : md(state.selectedDate)} (${filteredEntries.length})`),
  );
  const scopeSeg = el('div', 'seg-ctrl micro');
  const bToday = el('button', `seg-btn${!showAll ? ' active' : ''}`, state.selectedDate === todayStr ? '今天' : md(state.selectedDate));
  bToday.type = 'button';
  bToday.addEventListener('click', () => store.setRecentScope('today'));
  const bAll = el('button', `seg-btn${showAll ? ' active' : ''}`, '全部');
  bAll.type = 'button';
  bAll.addEventListener('click', () => store.setRecentScope('all'));
  scopeSeg.append(bToday, bAll);
  recentHead.appendChild(scopeSeg);
  recentWrap.appendChild(recentHead);

  if (!filteredEntries.length) {
    recentWrap.appendChild(el('p', 'empty-msg compact', '还没有记录，点上方活动图标即可记时。'));
  } else {
    const scrollBox = el('div', 'recent-scroll');
    const ul = el('ul', 'compact-entry-list');
    for (const entry of filteredEntries) {
      const li = el('li', 'entry-line');
      const hit = el('button', 'entry-line-hit');
      hit.type = 'button';
      hit.setAttribute('aria-label', `编辑 ${entry.activity}`);

      const dot = el('span', 'entry-dot');
      dot.style.background = activityColor(entry.activity);
      const name = el('span', 'entry-line-act', entry.activity);
      const clockStr = hm(entry.timestamp);
      const meta = el(
        'span',
        'entry-line-meta',
        [showAll ? md(entry.date) : null, clockStr || null, entry.note || null].filter(Boolean).join(' · '),
      );
      const durVal = el('span', 'entry-line-dur', dur(entry.minutes));
      hit.append(dot, name, meta, durVal);
      hit.addEventListener('click', () => store.openEditEntry(entry));

      const delBtn = el('button', 'del-btn compact', '×');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', `删除 ${entry.activity}`);
      delBtn.addEventListener('click', () => {
        armDeleteButton(delBtn, () => store.removeTimeEntry(entry, { onToast: showToast }));
      });

      li.append(hit, delBtn);
      ul.appendChild(li);
    }
    scrollBox.appendChild(ul);
    recentWrap.appendChild(scrollBox);
  }
  logCard.appendChild(recentWrap);

  // === Card 2: Swipeable Day & Week Donuts (sorted by category) ===
  const t0 = new Date(nowDate.getFullYear(), nowDate.getMonth(), nowDate.getDate());
  const dayDate = addDays(t0, state.donutDayOffset);
  const dayYmd = ymd(dayDate);
  const dayShortTitle = state.donutDayOffset === 0 ? '今天' : state.donutDayOffset === -1 ? '昨天' : md(dayYmd);
  const dayNavLabel = state.donutDayOffset === 0 ? '今天' : state.donutDayOffset === -1 ? '昨天' : `${md(dayYmd)} ${weekdayShort(dayDate)}`;

  const thisMon = addDays(t0, -((t0.getDay() + 6) % 7));
  const weekMon = addDays(thisMon, state.donutWeekOffset * 7);
  const weekSun = addDays(weekMon, 6);
  const weekShortTitle = state.donutWeekOffset === 0 ? '本周' : state.donutWeekOffset === -1 ? '上周' : '该周';
  const weekNavLabel = state.donutWeekOffset === 0 ? '本周' : state.donutWeekOffset === -1 ? '上周' : `${md(ymd(weekMon))}–${md(ymd(weekSun))}`;

  const pieCard = el('section', 'card');
  const pieHead = el('div', 'card-head');
  pieHead.append(
    el('h2', 'card-title', '时间分配'),
    el('span', 'card-sub', '左滑切换日期 · 按分类排序'),
  );
  pieCard.appendChild(pieHead);

  const donutsRow = el('div', 'donuts-grid');
  const daySlot = el('div', 'donut-slot');
  const dayStage = el('div', 'donut-stage');
  daySlot.append(
    buildDonutNav(dayNavLabel, state.donutDayOffset, {
      prevAria: '查看前一天',
      nextAria: '查看后一天',
      resetAria: '回到今天',
      onPrev: () => store.shiftDonutDay(-1),
      onNext: () => store.shiftDonutDay(1),
      onReset: () => store.resetDonutDay(),
    }),
    dayStage,
  );
  bindDonutSwipe(daySlot, () => store.shiftDonutDay(-1), () => store.shiftDonutDay(1));

  const weekSlot = el('div', 'donut-slot');
  const weekStage = el('div', 'donut-stage');
  weekSlot.append(
    buildDonutNav(weekNavLabel, state.donutWeekOffset, {
      prevAria: '查看上一周',
      nextAria: '查看下一周',
      resetAria: '回到本周',
      onPrev: () => store.shiftDonutWeek(-1),
      onNext: () => store.shiftDonutWeek(1),
      onReset: () => store.resetDonutWeek(),
    }),
    weekStage,
  );
  bindDonutSwipe(weekSlot, () => store.shiftDonutWeek(-1), () => store.shiftDonutWeek(1));

  donutsRow.append(daySlot, weekSlot);
  pieCard.appendChild(donutsRow);

  renderDonut(dayStage, { title: dayShortTitle, span: 'day', items: split.day, total: total.day });
  renderDonut(weekStage, { title: weekShortTitle, span: 'week', items: split.week, total: total.week });

  // Collapsible quick breakdown inside Card 2
  const bdDetails = document.createElement('details');
  bdDetails.className = 'goal-add-details';
  bdDetails.open = breakdownOpen;
  bdDetails.addEventListener('toggle', () => { breakdownOpen = bdDetails.open; });
  const bdSum = document.createElement('summary');
  bdSum.textContent = `查看${dayShortTitle}明细`;
  bdDetails.appendChild(bdSum);

  const bdList = el('ul', 'breakdown-list mt-sm');
  if (!split.day.length) {
    bdList.appendChild(el('li', 'empty-msg', `${dayShortTitle}还没有记录。`));
  } else {
    for (const item of split.day) {
      const li = el('li', 'bd-row');
      li.style.setProperty('--act-c', activityColor(item.activity));
      const ic = el('span', 'act-circle sm', activityEmoji(item.activity));
      const info = el('div', 'bd-info');
      const top = el('div', 'bd-top');
      top.append(el('span', 'bd-name', item.activity), el('span', 'bd-val', `${item.short} · ${item.pct}%`));
      const bar = el('div', 'prog-track');
      const fill = el('i', 'prog-fill');
      fill.style.width = `${Math.min(100, item.pct)}%`;
      bar.appendChild(fill);
      info.append(top, bar);
      li.append(ic, info);
      bdList.appendChild(li);
    }
  }
  bdDetails.appendChild(bdList);
  pieCard.appendChild(bdDetails);

  // === Card 3: Goals ===
  const goalCard = el('section', 'card');
  const goalHead = el('div', 'card-head');
  goalHead.append(
    el('h2', 'card-title', '目标进度'),
    el('span', 'card-sub', `${goals.filter((g) => g.met).length}/${goals.length} 已达标 · 滑动或长按修改`),
  );
  goalCard.appendChild(goalHead);

  if (!goals.length) {
    goalCard.appendChild(el('p', 'empty-msg', '还没有目标，点下方「+ 添加目标」创建。'));
  } else {
    const goalsList = el('div', 'goals-list');
    let openResetFn = null;
    let openWrap = null;
    const swipeCtrl = {
      setOpen(resetFn, wrap) {
        if (openWrap && openWrap !== wrap && openResetFn) openResetFn(0);
        openResetFn = resetFn;
        openWrap = wrap;
      },
      closeOthers(wrap) {
        if (openWrap && openWrap !== wrap && openResetFn) {
          openResetFn(0);
          openResetFn = null;
          openWrap = null;
        }
      },
      closeAll() {
        if (openResetFn) openResetFn(0);
        openResetFn = null;
        openWrap = null;
      },
      clearIf(wrap) {
        if (openWrap === wrap) {
          openResetFn = null;
          openWrap = null;
        }
      },
    };
    for (const g of goals) {
      const origGoal = state.goals.find((raw) => String(raw.id || '') === g.id)
        || state.goals.find((raw) => raw.activity.toLowerCase() === g.activity.toLowerCase() && raw.period === g.period && raw.kind === g.kind);
      goalsList.appendChild(buildGoalSwipeRow(g, origGoal, swipeCtrl));
    }
    goalCard.appendChild(goalsList);
  }

  const details = document.createElement('details');
  details.className = 'goal-add-details';
  details.open = goalFormOpen;
  details.addEventListener('toggle', () => { goalFormOpen = details.open; });
  const summary = document.createElement('summary');
  summary.textContent = '+ 添加目标';
  details.appendChild(summary);

  const gForm = el('form', 'goal-form');
  gForm.autocomplete = 'off';
  const gAct = document.createElement('input');
  gAct.type = 'text';
  gAct.className = 'field-input';
  gAct.placeholder = '活动名称（如 Research、Sleep、刷手机）';
  gAct.setAttribute('list', 'goal-act-datalist');

  const dl = document.createElement('datalist');
  dl.id = 'goal-act-datalist';
  getAllActivities().forEach((a) => {
    const opt = document.createElement('option');
    opt.value = a.name;
    dl.appendChild(opt);
  });

  const gRow = el('div', 'goal-form-row');
  const gPeriod = document.createElement('select');
  gPeriod.className = 'field-input';
  gPeriod.innerHTML = '<option value="day">每天</option><option value="week">每周</option>';
  const gKind = document.createElement('select');
  gKind.className = 'field-input';
  gKind.innerHTML = '<option value="min">至少</option><option value="max">最多</option>';
  const gMin = document.createElement('input');
  gMin.type = 'number';
  gMin.className = 'field-input num';
  gMin.min = '1';
  gMin.inputMode = 'numeric';
  gMin.placeholder = '分钟';

  const gBtn = el('button', 'btn primary', '添加');
  gBtn.type = 'submit';
  gRow.append(gPeriod, gKind, gMin, gBtn);
  gForm.append(gAct, dl, gRow);

  gForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const actNameVal = canonicalActivity(gAct.value);
    const mins = Math.round(Number(gMin.value));
    if (!actNameVal || !Number.isFinite(mins) || mins <= 0) {
      showToast('请填写活动名称和大于 0 的分钟数', 'bad');
      return;
    }
    gBtn.disabled = true;
    const ok = await store.saveGoal(
      { activity: actNameVal, period: gPeriod.value, kind: gKind.value, minutes: mins },
      { onToast: showToast },
    );
    gBtn.disabled = false;
    if (ok) {
      goalFormOpen = false;
      gAct.value = '';
      gMin.value = '';
    }
  });

  details.appendChild(gForm);
  goalCard.appendChild(details);

  appendOrderedCards(frag, 'log', [
    { id: 'log_main', title: '一键记录', node: logCard },
    { id: 'log_donuts', title: '时间分配', node: pieCard },
    { id: 'log_goals', title: '目标进度', node: goalCard },
  ]);

  const selStart = quickInputFocused ? document.activeElement?.selectionStart : null;
  viewLog.replaceChildren(frag);
  if (quickInputFocused) {
    const newInput = document.getElementById('quick-text-input');
    if (newInput) {
      newInput.focus();
      if (typeof selStart === 'number') newInput.setSelectionRange(selStart, selStart);
    }
  }
}

function snapshotNotice(keys) {
  if (state.isDemo) return null;
  const missing = state.snapshotMissing.filter((k) => keys.includes(k));
  if (!missing.length) return null;
  const box = el('div', 'notice');
  box.append(
    el('b', '', `后端快照没有返回 ${missing.join('、')}`),
    el(
      'span',
      '',
      '线上部署的 Apps Script 还不是带日程/待办的版本，所以这里是空的。打开 Sheet →「扩展程序 → Apps Script」，确认 Code.gs 已更新，再点「部署 → 管理部署 → 编辑 → 版本：新版本 → 部署」。',
    ),
  );
  return box;
}

let calScrollTop = null;

// Raw events to draw: Google Calendar via Calendar.gs when it is installed (plus any
// non-Google entries from the snapshot, e.g. Outlook), otherwise the snapshot's list.
function rawCalendarEvents() {
  if (state.isDemo || state.calApi.status !== 'ok') return state.calendarEvents;
  return state.calApi.events.concat(state.calendarEvents.filter((raw) => !isGoogleRaw(raw)));
}

function canEditEvent(ev) {
  return ev.calKey === 'google' && !ev.recurring && (state.isDemo || state.calApi.status === 'ok');
}

let detailEvent = null;

function openEventSheet(ev) {
  detailEvent = ev;
  eventTitle.textContent = ev.title;
  const rows = [el('p', 'event-when', formatEventWhen(ev))];
  const metaRow = el('div', 'event-meta-row');
  const actPill = el('span', 'act-pill', `${ev.activityEmoji} ${ev.activity}`);
  actPill.style.setProperty('--ev-c', ev.color);
  metaRow.append(actPill, el('span', `cal-pill ${ev.calKey}`, ev.calLabel));
  if (ev.recurring) metaRow.appendChild(el('span', '', '🔁 重复日程'));
  if (ev.location) metaRow.appendChild(el('span', 'event-loc', `📍 ${ev.location}`));
  rows.push(metaRow);
  if (ev.description) rows.push(el('p', 'event-desc', ev.description));
  if (ev.activitySource !== 'note') {
    rows.push(
      el(
        'p',
        'hint-note',
        ev.activitySource === 'title'
          ? `活动「${ev.activity}」是按标题自动识别的。想指定别的，在备注里加一行「Activity: Study」这样的文字。`
          : '没从标题认出活动，所以显示为灰色 Other。在备注里加一行「Activity: Study」这样的文字就能指定。',
      ),
    );
  }
  eventDetail.replaceChildren(...rows);

  const editable = canEditEvent(ev);
  eventActions.hidden = !editable;
  eventDeleteBtn.disabled = false;
  eventDeleteBtn.dataset.armed = '';
  eventDeleteBtn.classList.remove('armed');
  eventDeleteBtn.textContent = '删除';
  eventReadonlyHint.hidden = editable || !(ev.recurring || ev.calKey !== 'google');
  eventReadonlyHint.textContent = ev.recurring
    ? '重复日程请在 Google 日历里修改。'
    : '这个日历的日程只能查看，不能在这里修改。';
  eventBackdrop.hidden = false;
  eventSheet.hidden = false;
}

function closeEventSheet() {
  detailEvent = null;
  eventBackdrop.hidden = true;
  eventSheet.hidden = true;
}

let editingEventId = '';

function pad2(n) {
  return String(n).padStart(2, '0');
}

function minutesToClock(mins) {
  const m = Math.max(0, Math.min(1439, Math.round(mins)));
  return `${pad2(Math.floor(m / 60))}:${pad2(m % 60)}`;
}

function clockToMinutes(str) {
  const m = /^(\d{1,2}):(\d{2})/.exec(String(str || ''));
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

function syncEvformAllDay() {
  evformTimeRow.hidden = evformAllDay.checked;
}

// Opens the new/edit sheet. Pass { ev } to edit, or { date, startMin } to prefill a new one.
function openEventForm({ ev = null, date = '', startMin = null } = {}) {
  closeEventSheet();
  editingEventId = ev ? ev.id : '';
  evformTitle.textContent = ev ? '编辑日程' : '新建日程';
  if (ev) {
    evformName.value = ev.title === '(无标题)' ? '' : ev.title;
    evformDate.value = ymd(ev.start);
    evformAllDay.checked = ev.allDay;
    evformStart.value = ev.allDay ? '09:00' : clock(ev.start);
    evformEnd.value = ev.allDay ? '10:00' : clock(ev.end);
    evformLocation.value = ev.location;
    evformDesc.value = ev.description;
  } else {
    const now = new Date();
    const start = startMin !== null ? startMin : Math.min(23 * 60, (now.getHours() + 1) * 60);
    evformName.value = '';
    evformDate.value = date || ymd(now);
    evformAllDay.checked = false;
    evformStart.value = minutesToClock(start);
    evformEnd.value = minutesToClock(Math.min(start + 60, 1439));
    evformLocation.value = '';
    evformDesc.value = '';
  }
  syncEvformAllDay();

  const writable = state.isDemo || state.calApi.status === 'ok';
  evformSave.disabled = !writable;
  evformSave.textContent = state.isDemo ? '保存（演示模式）' : '保存到 Google 日历';
  evformHint.hidden = writable && !state.isDemo;
  evformHint.textContent = state.isDemo
    ? '演示模式：日程只保存在本机，不会写入 Google 日历。'
    : state.calApi.status === 'loading'
      ? '正在连接 Google 日历，请稍候再保存…'
      : state.calApi.status === 'error'
        ? `暂时不能保存：读取 Google 日历失败（${state.calApi.error}）`
        : '还不能保存：需要先在 Apps Script 里安装日历接口（Calendar.gs）。';

  evformBackdrop.hidden = false;
  evformSheet.hidden = false;
}

function closeEventForm() {
  editingEventId = '';
  evformBackdrop.hidden = true;
  evformSheet.hidden = true;
}

function calendarStatusNotice(snapshotCount) {
  if (state.isDemo) return null;
  const c = state.calApi;
  if (c.status === 'error') {
    return el('div', 'notice bad', `读取 Google 日历失败：${c.error}`);
  }
  if (c.status === 'missing') {
    const box = el('div', 'notice');
    box.append(
      el('b', '', 'Google 日历接口（Calendar.gs）还没安装'),
      el(
        'span',
        '',
        `现在显示的是后端快照里的 calendar_events（${snapshotCount} 条）。安装 Calendar.gs 后，这里会直接读取 Google 主日历的全部日程，也能用「+ 日程」新建。`,
      ),
    );
    return box;
  }
  return null;
}

function renderScheduleView() {
  const now = new Date();
  const todayStr = ymd(now);
  const { events, invalid, total } = normalizeCalendarEvents(rawCalendarEvents());
  const days = calendarDays(state.calView, state.calAnchor);
  const frag = document.createDocumentFragment();

  // === Card 1: Time-Grid Calendar (3-day / week) ===
  const calCard = el('section', 'card cal-card');
  const calHead = el('div', 'card-head');
  const calTitle = el('div');
  const calSub = state.isDemo
    ? 'Google 主日历 + Outlook'
    : state.calApi.loading
      ? '正在读取 Google 日历…'
      : state.calApi.status === 'ok'
        ? `Google 日历已连接 · ${total} 条`
        : 'Google 主日历 + Outlook';
  calTitle.append(el('h2', 'card-title', '日程'), el('p', 'card-sub', calSub));
  const viewSeg = el('div', 'seg-ctrl');
  for (const v of [{ id: '3day', label: '3 天' }, { id: 'week', label: '周' }]) {
    const b = el('button', `seg-btn${state.calView === v.id ? ' active' : ''}`, v.label);
    b.type = 'button';
    b.addEventListener('click', () => store.setCalView(v.id));
    viewSeg.appendChild(b);
  }
  const addEvBtn = el('button', 'btn sm', '+ 日程');
  addEvBtn.type = 'button';
  addEvBtn.addEventListener('click', () => {
    const todayInRange = days.some((d) => ymd(d) === todayStr);
    openEventForm({ date: todayInRange ? todayStr : ymd(days[0]) });
  });
  const calHeadRight = el('div', 'head-right-actions');
  calHeadRight.append(addEvBtn, viewSeg);
  calHead.append(calTitle, calHeadRight);
  calCard.appendChild(calHead);

  const notice = snapshotNotice(['calendar_events']);
  if (notice) calCard.appendChild(notice);
  const calNotice = calendarStatusNotice(state.calendarEvents.length);
  if (calNotice) calCard.appendChild(calNotice);
  if (!state.isDemo && state.calendarError) {
    calCard.appendChild(el('div', 'notice bad', `日历读取出错：${state.calendarError}`));
  }
  if (invalid > 0) {
    calCard.appendChild(el('div', 'notice', `有 ${invalid}/${total} 条日程的时间格式无法识别，已跳过。`));
  }

  const nav = el('div', 'cal-nav');
  const prevBtn = el('button', 'cal-nav-btn', '‹');
  prevBtn.type = 'button';
  prevBtn.setAttribute('aria-label', '往前');
  prevBtn.addEventListener('click', () => store.shiftCal(-1));
  const nextBtn = el('button', 'cal-nav-btn', '›');
  nextBtn.type = 'button';
  nextBtn.setAttribute('aria-label', '往后');
  nextBtn.addEventListener('click', () => store.shiftCal(1));
  const todayBtn = el('button', 'btn sm', '今天');
  todayBtn.type = 'button';
  todayBtn.addEventListener('click', () => {
    calScrollTop = null;
    store.calToday();
  });
  nav.append(prevBtn, el('span', 'cal-range', rangeLabel(days)), nextBtn, todayBtn);
  calCard.appendChild(nav);

  const gridBox = el('div', 'cal-box');
  calCard.appendChild(gridBox);
  const legendItems = activityLegend(events, days);
  if (legendItems.length) {
    const legend = el('div', 'cal-legend');
    legend.setAttribute('aria-label', '活动颜色');
    for (const item of legendItems) {
      const tag = el('span', 'cal-legend-item', item.name);
      tag.style.setProperty('--ev-c', item.color);
      legend.appendChild(tag);
    }
    calCard.appendChild(legend);
  }

  // === Card 2: Agenda list for the visible range ===
  const visible = eventsInRange(events, days);
  const agCard = el('section', 'card');
  const agHead = el('div', 'card-head');
  agHead.append(el('h2', 'card-title', '日程列表'), el('span', 'card-sub', `${rangeLabel(days)} · ${visible.length} 条`));
  agCard.appendChild(agHead);
  if (!visible.length) {
    agCard.appendChild(el('p', 'empty-msg', total ? '这段时间没有日程。' : '还没有读取到任何日程。'));
  } else {
    for (const d of days) {
      const dKey = ymd(d);
      const dayEvents = visible.filter((ev) => {
        const startKey = ymd(ev.start);
        return startKey === dKey || (d === days[0] && startKey < dKey);
      });
      if (!dayEvents.length) continue;
      agCard.appendChild(el('div', `sched-day-label${dKey === todayStr ? ' today' : ''}`, `${md(dKey)} ${weekdayShort(d)}${dKey === todayStr ? ' · 今天' : ''}`));
      const list = el('div', 'sched-list');
      for (const ev of dayEvents) {
        const row = el('button', 'sched-row sched-btn');
        row.type = 'button';
        const timeCol = el('div', 'sched-time');
        if (ev.allDay) {
          timeCol.append(el('span', '', '全天'));
        } else {
          timeCol.append(el('span', '', clock(ev.start)), el('small', '', clock(ev.end)));
        }
        const bodyCol = el('div', 'sched-body');
        bodyCol.append(el('div', 'sched-title', ev.title));
        const metaLine = el('div', 'sched-loc');
        const actTag = el('span', 'sched-act', ev.activity);
        actTag.style.setProperty('--ev-c', ev.color);
        metaLine.appendChild(actTag);
        if (ev.location) metaLine.append(` · ${ev.location}`);
        bodyCol.append(metaLine);
        row.append(timeCol, bodyCol, el('span', `cal-pill ${ev.calKey}`, ev.calLabel));
        row.addEventListener('click', () => openEventSheet(ev));
        list.appendChild(row);
      }
      agCard.appendChild(list);
    }
  }
  const { noticeCard: tdNoticeCard, tdCard, rtCard } = buildTodoCards();
  if (tdNoticeCard) frag.appendChild(tdNoticeCard);
  appendOrderedCards(frag, 'schedule', [
    { id: 'sched_grid', title: '日程表', node: calCard },
    { id: 'sched_agenda', title: '日程列表', node: agCard },
    { id: 'sched_todos', title: '待办清单', node: tdCard },
    { id: 'sched_routines', title: '今日 Routine', node: rtCard },
  ]);

  viewSchedule.replaceChildren(frag);
  const scroller = renderTimeGrid(gridBox, {
    days,
    events,
    view: state.calView,
    now,
    onEventTap: openEventSheet,
    onSlotTap: (day, startMin) => openEventForm({ date: ymd(day), startMin }),
  });
  if (calScrollTop === null) calScrollTop = defaultScrollTop(days, events, now);
  scroller.scrollTop = calScrollTop;
  scroller.addEventListener('scroll', () => { calScrollTop = scroller.scrollTop; }, { passive: true });
}

function buildTodoCards() {
  const todayStr = ymd(new Date());

  let noticeCard = null;
  const notice = snapshotNotice(['todos', 'routines']);
  if (notice) {
    noticeCard = el('section', 'card');
    noticeCard.appendChild(notice);
  }

  // === Card 1: Todo List + Google Calendar Push Reminder ===
  const tdCard = el('section', 'card');
  const openCount = state.todos.filter((t) => !t.done).length;
  const doneCount = state.todos.filter((t) => t.done).length;
  const tdHead = el('div', 'card-head');
  tdHead.append(el('h2', 'card-title', '待办清单'));

  const tdSeg = el('div', 'seg-ctrl');
  const btnOpen = el('button', `seg-btn${state.todoFilter === 'open' ? ' active' : ''}`, `待办 ${openCount}`);
  btnOpen.type = 'button';
  btnOpen.addEventListener('click', () => store.setTodoFilter('open'));
  const btnDone = el('button', `seg-btn${state.todoFilter === 'done' ? ' active' : ''}`, `已完成 ${doneCount}`);
  btnDone.type = 'button';
  btnDone.addEventListener('click', () => store.setTodoFilter('done'));
  tdSeg.append(btnOpen, btnDone);
  tdHead.appendChild(tdSeg);
  tdCard.appendChild(tdHead);

  // Quick Todo Add Form
  const tdForm = el('form', 'todo-form');
  tdForm.autocomplete = 'off';
  const tdTopRow = el('div', 'quick-row');
  const tdTitle = document.createElement('input');
  tdTitle.type = 'text';
  tdTitle.className = 'field-input';
  tdTitle.placeholder = '添加待办事项…';
  const tdSubmit = el('button', 'btn primary', '添加');
  tdSubmit.type = 'submit';
  tdTopRow.append(tdTitle, tdSubmit);

  const tdOptsDet = document.createElement('details');
  tdOptsDet.className = 'todo-opts-details';
  tdOptsDet.open = todoOptsOpen;
  tdOptsDet.addEventListener('toggle', () => { todoOptsOpen = tdOptsDet.open; });
  const tdOptsSum = document.createElement('summary');
  tdOptsSum.textContent = '截止时间 · 关联活动 · 推送日历提醒';
  tdOptsDet.appendChild(tdOptsSum);

  const tdOptsBody = el('div', 'todo-opts-body');
  const tdDtRow = el('div', 'sheet-datetime-row');
  const tdDueDate = document.createElement('input');
  tdDueDate.type = 'date';
  tdDueDate.className = 'field-input';
  tdDueDate.value = todayStr;
  const tdDueTime = document.createElement('input');
  tdDueTime.type = 'time';
  tdDueTime.className = 'field-input';
  tdDueTime.value = '18:00';
  tdDtRow.append(tdDueDate, tdDueTime);

  const tdActSelect = document.createElement('select');
  tdActSelect.className = 'field-input';
  tdActSelect.innerHTML = '<option value="">关联活动（可选，方便完成后记时）</option>';
  getAllActivities().forEach((a) => {
    const o = document.createElement('option');
    o.value = a.name;
    o.textContent = `${a.emoji} ${a.name}`;
    tdActSelect.appendChild(o);
  });

  const tdCalLbl = el('label', 'cal-push-check');
  const tdCalChk = document.createElement('input');
  tdCalChk.type = 'checkbox';
  tdCalLbl.append(tdCalChk, el('span', '', '🔔 同时推送到 Google 日历提醒（到点 iPhone 原生通知）'));

  tdOptsBody.append(tdDtRow, tdActSelect, tdCalLbl);
  tdOptsDet.appendChild(tdOptsBody);
  tdForm.append(tdTopRow, tdOptsDet);

  tdForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const title = tdTitle.value.trim();
    if (!title) return;
    const pushCal = tdCalChk.checked;
    const dueD = tdOptsDet.open || pushCal ? tdDueDate.value : '';
    const dueT = tdOptsDet.open || pushCal ? tdDueTime.value : '';
    if (pushCal && (!dueD || !dueT)) {
      showToast('推送日历提醒需要设置日期和时间', 'bad');
      return;
    }
    tdSubmit.disabled = true;
    const ok = await store.saveTodo(
      {
        title,
        dueDate: dueD,
        dueTime: dueT,
        activity: tdActSelect.value,
      },
      pushCal,
      { onToast: showToast },
    );
    tdSubmit.disabled = false;
    if (ok) {
      tdTitle.value = '';
      tdCalChk.checked = false;
      todoOptsOpen = false;
    }
  });
  tdCard.appendChild(tdForm);

  // Filtered Todos List
  const visibleTodos = state.todos.filter((t) => (state.todoFilter === 'done' ? t.done : !t.done));
  if (!visibleTodos.length) {
    tdCard.appendChild(el('p', 'empty-msg mt-sm', state.todoFilter === 'done' ? '还没有已完成的待办。' : '待办清空啦！'));
  } else {
    const tdList = el('div', 'check-list mt-sm');
    for (const td of visibleTodos) {
      const row = el('div', `check-row${td.done ? ' is-done' : ''}`);
      const chkBtn = el('button', 'chk-btn');
      chkBtn.type = 'button';
      chkBtn.setAttribute('aria-pressed', String(td.done));

      const textCol = el('div', 'chk-text-col');
      textCol.appendChild(el('span', 'chk-title', td.title));
      const metaBits = [];
      if (td.dueDate) metaBits.push(`${md(dateKeyOf(td.dueDate) || td.dueDate)}${td.dueTime ? ` ${td.dueTime}` : ''}`);
      if (td.calendarEventId) metaBits.push('🔔 日历提醒');
      if (td.activity) metaBits.push(`${activityEmoji(td.activity)} ${td.activity}`);
      if (metaBits.length) {
        textCol.appendChild(el('span', 'chk-meta', metaBits.join(' · ')));
      }

      chkBtn.append(el('span', 'chk-box', td.done ? '✓' : ''), textCol);
      chkBtn.addEventListener('click', async () => {
        const nowDone = await store.toggleTodoDone(td, { onToast: showToast });
        if (nowDone) {
          const targetAct = td.activity || 'Research';
          showToast(`已完成：${td.title}`, 'ok', {
            label: '顺手记时 →',
            onClick: () => {
              store.setTab('log');
              store.openSheet(targetAct, td.title);
            },
          });
        }
      });

      const right = el('div', 'chk-actions');
      if (!td.done) {
        const logBtn = el('button', 'mini-act-chip', '⏱️');
        logBtn.type = 'button';
        logBtn.title = '顺手记时';
        logBtn.style.setProperty('--act-c', td.activity ? activityColor(td.activity) : 'var(--accent)');
        logBtn.addEventListener('click', () => {
          store.openSheet(td.activity || 'Research', td.title);
        });
        right.appendChild(logBtn);
      }
      const delBtn = el('button', 'del-btn compact', '×');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        armDeleteButton(delBtn, () => store.removeTodo(td, { onToast: showToast }));
      });
      right.appendChild(delBtn);

      row.append(chkBtn, right);
      tdList.appendChild(row);
    }
    tdCard.appendChild(tdList);
  }

  // === Card 2: Daily Routine (resets each day automatically) ===
  const rtCard = el('section', 'card');
  const doneToday = state.routines.filter((r) => r.lastDoneDate === todayStr).length;
  const rtHead = el('div', 'card-head');
  rtHead.append(
    el('h2', 'card-title', '今日 Routine'),
    el('span', 'card-sub', `${doneToday}/${state.routines.length} 已完成`),
  );
  rtCard.appendChild(rtHead);

  if (!state.routines.length) {
    rtCard.appendChild(el('p', 'empty-msg', '还没有每日 Routine，点下方添加。'));
  } else {
    const rtList = el('div', 'check-list');
    for (const rt of state.routines) {
      const checked = rt.lastDoneDate === todayStr;
      const row = el('div', `check-row${checked ? ' is-done' : ''}`);
      const chkBtn = el('button', 'chk-btn');
      chkBtn.type = 'button';
      chkBtn.setAttribute('aria-pressed', String(checked));
      chkBtn.append(
        el('span', 'chk-box', checked ? '✓' : ''),
        el('span', 'chk-title', rt.title),
      );
      chkBtn.addEventListener('click', () => store.toggleRoutineDone(rt, { onToast: showToast }));

      const right = el('div', 'chk-actions');
      if (rt.activity) {
        const logBtn = el('button', 'mini-act-chip', `${activityEmoji(rt.activity)} 记`);
        logBtn.type = 'button';
        logBtn.style.setProperty('--act-c', activityColor(rt.activity));
        logBtn.addEventListener('click', () => store.openSheet(rt.activity, rt.title));
        right.appendChild(logBtn);
      }
      const delBtn = el('button', 'del-btn compact', '×');
      delBtn.type = 'button';
      delBtn.addEventListener('click', () => {
        armDeleteButton(delBtn, () => store.removeRoutine(rt, { onToast: showToast }));
      });
      right.appendChild(delBtn);

      row.append(chkBtn, right);
      rtList.appendChild(row);
    }
    rtCard.appendChild(rtList);
  }

  const rtDet = document.createElement('details');
  rtDet.className = 'goal-add-details';
  rtDet.open = routineFormOpen;
  rtDet.addEventListener('toggle', () => { routineFormOpen = rtDet.open; });
  const rtSum = document.createElement('summary');
  rtSum.textContent = '+ 添加每日 Routine';
  rtDet.appendChild(rtSum);

  const rtForm = el('form', 'goal-form');
  rtForm.autocomplete = 'off';
  const rtTitle = document.createElement('input');
  rtTitle.type = 'text';
  rtTitle.className = 'field-input';
  rtTitle.placeholder = '如：早起喝水、睡前复盘 15 分钟';
  const rtRow = el('div', 'todo-opt-row');
  const rtAct = document.createElement('select');
  rtAct.className = 'field-input';
  rtAct.innerHTML = '<option value="">不关联活动</option>';
  getAllActivities().forEach((a) => {
    const o = document.createElement('option');
    o.value = a.name;
    o.textContent = `${a.emoji} ${a.name}`;
    rtAct.appendChild(o);
  });
  const rtAddBtn = el('button', 'btn primary', '添加');
  rtAddBtn.type = 'submit';
  rtRow.append(rtAct, rtAddBtn);
  rtForm.append(rtTitle, rtRow);

  rtForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    if (!rtTitle.value.trim()) return;
    rtAddBtn.disabled = true;
    const ok = await store.saveRoutine(
      { title: rtTitle.value.trim(), activity: rtAct.value },
      { onToast: showToast },
    );
    rtAddBtn.disabled = false;
    if (ok) {
      routineFormOpen = false;
      rtTitle.value = '';
    }
  });
  rtDet.appendChild(rtForm);
  rtCard.appendChild(rtDet);

  return { noticeCard, tdCard, rtCard };
}

function renderMoneyView() {
  const cur = state.displayCurrency;
  const fxRate = normalizeRate(state.fx?.cnyToJpy);
  const sum = computeMoneySummary(state.expenses, state.budgets, state.moneyMonthOffset, cur, fxRate);
  const accSum = computeAccountsSummary(state.accounts, state.expenses, cur, fxRate);
  const frag = document.createDocumentFragment();

  const notice = snapshotNotice(['expenses', 'budgets', 'accounts']);
  if (notice) {
    const wrap = el('section', 'card');
    wrap.appendChild(notice);
    frag.appendChild(wrap);
  }

  // === Card 1 (default): Quick Expense & Income Log + Top Currency Switch ===
  const logCard = el('section', 'card');
  const head = el('div', 'card-head');
  const logTitleBox = el('div');
  logTitleBox.append(
    el('h2', 'card-title', '随手记账'),
    el('p', 'card-sub', '本地秒记 · 记账即锁当日汇率'),
  );
  const topRight = el('div', 'money-top-right');
  const fxBtn = el('button', 'fx-pill', `1¥≈${fxRate}円 ↻`);
  fxBtn.type = 'button';
  fxBtn.title = '点击刷新实时汇率';
  fxBtn.addEventListener('click', () => store.refreshFxRate({ onToast: showToast }));

  const curSeg = el('div', 'seg-ctrl');
  for (const c of ['JPY', 'CNY']) {
    const b = el('button', `seg-btn${cur === c ? ' active' : ''}`, c === 'JPY' ? '日元' : '人民币');
    b.type = 'button';
    b.addEventListener('click', () => store.setDisplayCurrency(c));
    curSeg.appendChild(b);
  }
  topRight.append(fxBtn, curSeg);
  head.append(logTitleBox, topRight);
  logCard.appendChild(head);

  // Shorthand Input Form ([事件] [金额] [账户])
  const qForm = el('form', 'quick-form');
  qForm.autocomplete = 'off';
  const qRow = el('div', 'quick-row');
  const qInput = document.createElement('input');
  qInput.type = 'text';
  qInput.id = 'money-quick-input';
  qInput.className = 'field-input';
  qInput.placeholder = '速记：拉面 1000 日元现金、买水 15 微信、+收入 5000 中信';
  qInput.setAttribute('aria-label', '消费速记栏');
  qInput.enterKeyHint = 'send';
  qInput.value = moneyQuickDraft;
  const qBtn = el('button', 'btn primary', '记一笔');
  qBtn.type = 'submit';
  qRow.append(qInput, qBtn);

  const qPrev = el('p', 'parse-preview');
  const updateMoneyPreview = () => {
    const val = qInput.value.trim();
    if (!val) {
      qPrev.hidden = true;
      qPrev.textContent = '';
      return;
    }
    const parsed = parseExpenseQuickText(val, ymd(new Date()), cur, state.accounts);
    qPrev.hidden = false;
    qPrev.replaceChildren();
    if (parsed.ok) {
      const it = parsed.item;
      const other = it.currency === 'JPY' ? 'CNY' : 'JPY';
      const conv = convertCurrency(it.amount, it.currency, other, fxRate);
      const matchedAcc = it.accountId
        ? (state.accounts || []).find((a) => String(a.id || '') === String(it.accountId))
        : null;
      const accText = matchedAcc ? ` · ${matchedAcc.emoji || '💳'} ${matchedAcc.name}` : '';
      qPrev.appendChild(
        el(
          'span',
          'preview-ok',
          `${it.flow === 'in' ? '收入' : it.category} ${fmtAmtCode(it.amount, it.currency)} (≈ ${fmtAmtCode(conv, other)})${accText}${it.note ? ` · ${it.note}` : ''}`,
        ),
      );
    } else {
      qPrev.appendChild(el('span', 'preview-bad', parsed.error));
    }
  };
  qInput.addEventListener('focus', () => { moneyQuickFocused = true; });
  qInput.addEventListener('blur', () => { moneyQuickFocused = false; });
  qInput.addEventListener('input', () => {
    moneyQuickDraft = qInput.value;
    updateMoneyPreview();
  });
  qForm.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const parsed = parseExpenseQuickText(qInput.value, ymd(new Date()), cur, state.accounts);
    if (!parsed.ok) {
      updateMoneyPreview();
      showToast(parsed.error, 'bad');
      return;
    }
    qBtn.disabled = true;
    moneyQuickDraft = '';
    qInput.value = '';
    updateMoneyPreview();
    await store.saveExpense({ ...parsed.item, rateCnyToJpy: fxRate }, { onToast: showToast });
    qBtn.disabled = false;
  });
  qForm.append(qRow, qPrev);
  updateMoneyPreview();
  logCard.appendChild(qForm);

  // 6 Expense Categories + Income Quick Grid
  const catGrid = el('div', 'money-quick-grid mt-sm');
  for (const cat of EXPENSE_CATEGORIES) {
    const b = el('button', 'money-cat-btn');
    b.type = 'button';
    b.append(
      el('span', 'money-cat-emo', cat.emoji),
      el('span', 'money-cat-lbl', cat.sub || cat.label),
    );
    b.addEventListener('click', () => openExpenseSheet({ flow: 'out', category: cat.id, currency: cur }));
    catGrid.appendChild(b);
  }
  const inBtn = el('button', 'money-cat-btn inflow');
  inBtn.type = 'button';
  inBtn.append(el('span', 'money-cat-emo', '💰'), el('span', 'money-cat-lbl', '+ 流入'));
  inBtn.addEventListener('click', () => openExpenseSheet({ flow: 'in', category: '收入', currency: cur }));
  catGrid.appendChild(inBtn);
  logCard.appendChild(catGrid);

  // === Card 2 (default): Monthly Summary, Remaining-Income Bar & Category Budgets ===
  const bdgCard = el('section', 'card');
  const bdgHead = el('div', 'card-head');
  const mNav = el('div', 'cal-nav');
  mNav.style.marginBottom = '0';
  const prevM = el('button', 'cal-nav-btn', '‹');
  prevM.type = 'button';
  prevM.setAttribute('aria-label', '上个月');
  prevM.addEventListener('click', () => store.shiftMoneyMonth(-1));
  const lblM = el('button', `donut-nav-label${sum.info.offset < 0 ? ' is-past' : ''}`, sum.info.label);
  lblM.type = 'button';
  lblM.addEventListener('click', () => store.resetMoneyMonth());
  const nextM = el('button', 'cal-nav-btn', '›');
  nextM.type = 'button';
  nextM.disabled = sum.info.offset >= 0;
  nextM.setAttribute('aria-label', '下个月');
  nextM.addEventListener('click', () => store.shiftMoneyMonth(1));
  mNav.append(prevM, lblM, nextM);

  const setBdgBtn = el('button', 'btn sm', '+ 设预算');
  setBdgBtn.type = 'button';
  setBdgBtn.addEventListener('click', () => openBudgetSheet('total'));
  bdgHead.append(mNav, setBdgBtn);
  bdgCard.appendChild(bdgHead);

  // Remaining-income bar right above the out/in/net strip (max = monthIn; green if net >= 0, red if net < 0)
  const incomeBarWrap = el('div', 'money-income-bar-wrap');
  const incomeBarTop = el('div', 'income-bar-top');
  incomeBarTop.appendChild(el('span', 'income-bar-lbl', `${sum.info.label}收入余额`));
  const incomeTrack = el('div', 'prog-track income-track');
  const incomeFill = el('i', 'prog-fill');
  if (sum.monthIn > 0) {
    if (sum.monthNet >= 0) {
      const remPct = Math.max(0, Math.min(100, Math.round((sum.monthNet / sum.monthIn) * 100)));
      incomeBarTop.appendChild(
        el('span', 'income-bar-val ok', `余 ${fmtAmt(sum.monthNet, cur)} / ${fmtAmt(sum.monthIn, cur)} (${remPct}%)`),
      );
      incomeFill.style.width = `${remPct}%`;
      incomeFill.style.background = 'var(--ok)';
    } else {
      incomeBarTop.appendChild(
        el('span', 'income-bar-val bad', `超支 ${fmtAmt(Math.abs(sum.monthNet), cur)}（超出收入）`),
      );
      incomeFill.style.width = '100%';
      incomeFill.style.background = 'var(--bad)';
    }
  } else if (sum.monthOut > 0) {
    incomeBarTop.appendChild(
      el('span', 'income-bar-val bad', `超支 ${fmtAmt(sum.monthOut, cur)}（暂无收入）`),
    );
    incomeFill.style.width = '100%';
    incomeFill.style.background = 'var(--bad)';
  } else {
    incomeBarTop.appendChild(el('span', 'income-bar-val muted', '暂无收支'));
    incomeFill.style.width = '0%';
  }
  incomeTrack.appendChild(incomeFill);
  incomeBarWrap.append(incomeBarTop, incomeTrack);
  bdgCard.appendChild(incomeBarWrap);

  const strip = el('div', 'money-summary-strip');
  const statOut = el('div', 'money-stat-box');
  statOut.append(el('div', 'money-stat-lbl', `${sum.info.label}支出`), el('div', 'money-stat-val', fmtAmt(sum.monthOut, cur)));
  const statIn = el('div', 'money-stat-box');
  statIn.append(el('div', 'money-stat-lbl', `${sum.info.label}收入`), el('div', 'money-stat-val in', fmtAmt(sum.monthIn, cur)));
  const statBal = el('div', 'money-stat-box');
  const netSign = sum.monthNet > 0 ? '+' : sum.monthNet < 0 ? '-' : '';
  statBal.append(
    el('div', 'money-stat-lbl', `${sum.info.label}净额`),
    el('div', `money-stat-val${sum.monthNet > 0 ? ' in' : sum.monthNet < 0 ? ' bad' : ''}`, `${netSign}${fmtAmt(Math.abs(sum.monthNet), cur)}`),
  );
  strip.append(statOut, statIn, statBal);
  bdgCard.appendChild(strip);

  if (sum.totalBudget) {
    const tb = sum.totalBudget;
    const tbWrap = el('div', 'money-total-budget');
    const tbTop = el('div', 'money-budget-top');
    tbTop.append(
      el('strong', '', '本月总预算'),
      el('span', `budget-row-val${tb.over ? ' over' : ''}`, `${fmtAmt(tb.spent, cur)} / ${fmtAmt(tb.limit, cur)} · ${tb.over ? `超 ${fmtAmt(Math.abs(tb.remaining), cur)}` : `余 ${fmtAmt(tb.remaining, cur)}`}`),
    );
    const bar = el('div', 'prog-track');
    const fill = el('i', 'prog-fill');
    fill.style.width = `${Math.min(100, tb.pct)}%`;
    fill.style.background = tb.over ? 'var(--bad)' : tb.pct >= 85 ? 'var(--warn)' : 'var(--accent)';
    bar.appendChild(fill);
    tbWrap.append(tbTop, bar);
    tbWrap.addEventListener('click', () => openBudgetSheet('total'));
    bdgCard.appendChild(tbWrap);
  }

  const bdgList = el('div', 'money-budget-list');
  for (const cat of sum.categories) {
    const rowBtn = el('button', 'budget-row');
    rowBtn.type = 'button';
    const top = el('div', 'budget-row-top');
    top.appendChild(el('span', '', `${cat.emoji} ${cat.sub || cat.label}`));
    const rightTxt = cat.budgetLimit > 0
      ? `${fmtAmt(cat.spent, cur)} / ${fmtAmt(cat.budgetLimit, cur)} (${cat.budgetPct}%)`
      : `${fmtAmt(cat.spent, cur)} · 点此设预算`;
    top.appendChild(el('span', `budget-row-val${cat.over ? ' over' : ''}`, rightTxt));

    const bar = el('div', 'prog-track');
    const fill = el('i', 'prog-fill');
    const pct = cat.budgetLimit > 0 ? Math.min(100, cat.budgetPct) : Math.min(100, cat.sharePct);
    fill.style.width = `${pct}%`;
    fill.style.background = cat.over ? 'var(--bad)' : cat.color;
    bar.appendChild(fill);
    rowBtn.append(top, bar);
    rowBtn.addEventListener('click', () => openBudgetSheet(cat.id));
    bdgList.appendChild(rowBtn);
  }
  bdgCard.appendChild(bdgList);

  // === Card 3 (default): Monthly Spending Charts ===
  const chartCard = el('section', 'card');
  const chartHead = el('div', 'card-head');
  chartHead.append(
    el('h2', 'card-title', `${sum.info.label}消费统计`),
    el('span', 'card-sub', sum.spendDays ? `日均支出 ${fmtAmt(sum.avgDailyOut, cur)}（记账 ${sum.spendDays} 天）` : '还没有支出记录'),
  );
  chartCard.appendChild(chartHead);
  const chartsGrid = el('div', 'money-charts-grid');
  const donutBox = el('div', 'donut-stage');
  const dailyBox = el('div', 'chart-box');
  chartsGrid.append(donutBox, dailyBox);
  chartCard.appendChild(chartsGrid);

  // === Card 4 (default): Account Balances ===
  const accCard = el('section', 'card');
  const accHead = el('div', 'card-head');
  const accTitleBox = el('div');
  accTitleBox.append(
    el('h2', 'card-title', '账户余额'),
    el('p', 'card-sub', accSum.items.length ? `${accSum.items.length} 个账户 · 记账自动同步` : '添加微信、银行卡、PayPay 等余额'),
  );
  const addAccBtn = el('button', 'btn sm', '+ 账户');
  addAccBtn.type = 'button';
  addAccBtn.addEventListener('click', () => openAccountSheet(null));
  const accHeadRight = el('div', 'head-right-actions');
  if (accSum.items.length >= 2) {
    const xferBtn = el('button', 'btn sm', '⇄ 转换');
    xferBtn.type = 'button';
    xferBtn.setAttribute('aria-label', '余额转换：从一个账户转到另一个账户');
    xferBtn.addEventListener('click', () => openTransferSheet(null));
    accHeadRight.appendChild(xferBtn);
  }
  accHeadRight.appendChild(addAccBtn);
  accHead.append(accTitleBox, accHeadRight);
  accCard.appendChild(accHead);

  if (!accSum.items.length) {
    accCard.appendChild(el('p', 'empty-msg', '还没有设置账户余额，点右上角「+ 账户」添加。'));
  } else {
    const hero = el('div', 'acc-hero');
    hero.append(
      el('div', 'acc-total-val', fmtAmt(accSum.totalAccounts, cur)),
      el('div', 'acc-total-sub', `总余额 ≈ ${fmtAmtCode(accSum.totalAccountsOther, accSum.otherCur)}`),
    );
    accCard.appendChild(hero);

    if (accSum.hasPostCheckActivity) {
      const sign = accSum.netSinceCheck > 0 ? '+' : '-';
      accCard.appendChild(
        el(
          'div',
          'acc-est-pill',
          `未关联账户流水 ${sign}${fmtAmt(Math.abs(accSum.netSinceCheck), cur)} · 估算可用 ${fmtAmt(accSum.estimatedBalance, cur)}`,
        ),
      );
    }

    const accList = el('div', 'acc-list');
    for (const acc of accSum.items) {
      const row = el('button', 'acc-row');
      row.type = 'button';
      const left = el('div', 'acc-row-left');
      left.append(el('span', 'acc-row-emo', acc.emoji || '💳'));
      const info = el('div', 'acc-row-info');
      info.append(
        el('div', 'acc-row-name', acc.name),
        el('div', 'acc-row-time', acc.updatedAt ? `更新于 ${ago(acc.updatedAt)}` : '待校准'),
      );
      left.appendChild(info);

      const right = el('div', 'acc-row-right');
      right.append(
        el('div', 'acc-row-bal', fmtAmtCode(acc.balance, acc.currency)),
        el('div', 'acc-row-conv', acc.currency === cur ? `≈ ${fmtAmtCode(acc.otherValue, acc.otherCur)}` : `≈ ${fmtAmtCode(acc.displayValue, cur)}`),
      );
      row.append(left, right);
      row.addEventListener('click', () => openAccountSheet(acc));
      accList.appendChild(row);
    }
    accCard.appendChild(accList);
  }

  // === Card 5 (default): Ledger List ===
  const txCard = el('section', 'card');
  const txHead = el('div', 'card-head');
  txHead.append(el('h2', 'card-title', `${sum.info.label}流水 (${sum.monthEntries.length})`));
  const fSeg = el('div', 'seg-ctrl');
  for (const opt of [{ id: 'all', label: '全部' }, { id: 'out', label: '支出' }, { id: 'in', label: '收入' }]) {
    const b = el('button', `seg-btn${state.moneyFlowFilter === opt.id ? ' active' : ''}`, opt.label);
    b.type = 'button';
    b.addEventListener('click', () => store.setMoneyFlowFilter(opt.id));
    fSeg.appendChild(b);
  }
  txHead.appendChild(fSeg);
  txCard.appendChild(txHead);

  const visibleTx = state.moneyFlowFilter === 'all'
    ? sum.monthEntries
    : sum.monthEntries.filter((e) => e.flow === state.moneyFlowFilter);

  if (!visibleTx.length) {
    txCard.appendChild(el('p', 'empty-msg', `${sum.info.label}还没有流水，点上方分类或速记栏记一笔。`));
  } else {
    const scroller = el('div', 'tx-scroll');
    const ul = el('ul', 'tx-list');
    for (const tx of visibleTx) {
      const meta = moneyCategoryMeta(tx.category, tx.flow);
      const li = el('li', 'tx-row');
      const hit = el('button', 'tx-hit');
      hit.type = 'button';

      const ic = el('span', 'act-circle sm', meta.emoji);
      ic.style.setProperty('--act-c', meta.color);

      const matchedAcc = tx.accountId
        ? (state.accounts || []).find((a) => String(a.id || '') === String(tx.accountId))
        : null;
      const accBadge = matchedAcc
        ? `${matchedAcc.emoji || '💳'} ${matchedAcc.name}`
        : (tx.accountName || '');

      const info = el('div', 'tx-info');
      const metaLine = el('div', 'tx-meta');
      metaLine.append(document.createTextNode(`${md(tx.date)} · ${meta.label}`));
      if (accBadge) {
        metaLine.append(document.createTextNode(' · '), el('span', 'tx-acc-tag', accBadge));
      }
      metaLine.append(document.createTextNode(` · 汇率 ${tx.rateCnyToJpy}`));
      info.append(
        el('div', 'tx-title', tx.note || (tx.flow === 'in' ? '收入' : meta.label)),
        metaLine,
      );

      const amts = el('div', 'tx-amts');
      const sign = tx.flow === 'in' ? '+' : '-';
      amts.appendChild(el('div', `tx-amt-orig${tx.flow === 'in' ? ' in' : ''}`, `${sign}${fmtAmtCode(tx.amount, tx.currency)}`));
      const otherCur = tx.currency === 'JPY' ? 'CNY' : 'JPY';
      const convVal = entryAmountIn(tx, otherCur, fxRate);
      amts.appendChild(el('div', 'tx-amt-conv', `≈ ${fmtAmtCode(convVal, otherCur)}`));

      hit.append(ic, info, amts);
      hit.addEventListener('click', () => openExpenseSheet({ expense: tx }));

      const delBtn = el('button', 'del-btn compact', '×');
      delBtn.type = 'button';
      delBtn.setAttribute('aria-label', `删除 ${tx.note || meta.label}`);
      delBtn.addEventListener('click', () => {
        armDeleteButton(delBtn, () => store.removeExpense(tx, { onToast: showToast }));
      });
      li.append(hit, delBtn);
      ul.appendChild(li);
    }
    scroller.appendChild(ul);
    txCard.appendChild(scroller);
  }

  appendOrderedCards(frag, 'money', [
    { id: 'money_log', title: '随手记账', node: logCard },
    { id: 'money_summary', title: '本月收支 & 预算', node: bdgCard },
    { id: 'money_charts', title: '消费统计', node: chartCard },
    { id: 'money_accounts', title: '账户余额', node: accCard },
    { id: 'money_tx', title: '本月流水', node: txCard },
  ]);

  const selStart = moneyQuickFocused ? document.activeElement?.selectionStart : null;
  viewMoney.replaceChildren(frag);
  renderMoneyDonut(donutBox, {
    categories: sum.categories,
    monthOut: sum.monthOut,
    displayCurrency: cur,
    monthLabel: sum.info.label,
  });
  renderMoneyDailyBar(dailyBox, { dailySeries: sum.dailySeries, displayCurrency: cur });

  if (moneyQuickFocused) {
    const newInput = document.getElementById('money-quick-input');
    if (newInput) {
      newInput.focus();
      if (typeof selStart === 'number') newInput.setSelectionRange(selStart, selStart);
    }
  }
}

function renderChildSessions(parentSession, kidsMap, depth = 0) {
  const children = kidsMap.get(parentSession.id);
  if (!children || !children.length || depth > 3) return null;

  const details = document.createElement('details');
  details.className = 'sub-sessions';
  const activeKids = children.filter((k) => k.status === '进行中').length;
  const sum = document.createElement('summary');
  sum.textContent = `子会话 ${children.length} 个${activeKids ? ` · ${activeKids} 个进行中` : ''}`;
  details.appendChild(sum);

  const list = el('div', 'sub-list');
  for (const child of children) {
    list.appendChild(renderCompactSession(child, kidsMap, depth + 1));
  }
  details.appendChild(list);
  return details;
}

function renderCompactSession(s, kidsMap, depth = 0) {
  const dd = document.createElement('details');
  dd.className = 'mini-session';

  const sm = document.createElement('summary');
  const dot = el('span', 'agent-dot');
  dot.style.background = agentColor(s.agent);

  const title = el('span', 'mini-title', s.title || '(未命名会话)');
  const kids = kidsMap.get(s.id);
  const pill = el('span', s.status === '进行中' ? 'status-pill on' : 'status-pill', s.status || '空闲');

  sm.append(dot, title);
  if (kids && kids.length) sm.appendChild(el('span', 'mini-meta', `+${kids.length}`));
  sm.append(el('span', 'mini-meta', ago(s.lastActive)), pill);
  dd.appendChild(sm);

  const body = el('div', 'mini-body');
  const tot = Number(s.stepsTotal || 0);
  const dn = Number(s.stepsDone || 0);
  body.appendChild(el('p', 'mini-line', `${s.project || s.agent || 'Session'}${s.model ? ` · ${s.model}` : ''}${tot > 0 ? ` · 计划 ${dn}/${tot}` : ''}`));
  if (s.current) body.appendChild(el('p', 'mini-line accent', `▶ ${s.current}`));
  if (s.lastDone) body.appendChild(el('p', 'mini-line', `✓ 上一步：${s.lastDone}`));
  if (s.next) body.appendChild(el('p', 'mini-line muted', `接下来：${s.next}`));

  const subs = renderChildSessions(s, kidsMap, depth);
  if (subs) body.appendChild(subs);

  dd.appendChild(body);
  return dd;
}

function formatQuotaValue(q) {
  const pctNum = q.percentUsed !== null && q.percentUsed !== undefined && Number.isFinite(Number(q.percentUsed))
    ? Number(q.percentUsed)
    : (Number(q.used) > 0 && Number(q.limit) > 0 ? Math.round((Number(q.used) / Number(q.limit)) * 1000) / 10 : null);
  const unit = String(q.unit || 'percent');
  let valStr = '';
  if (unit === 'USD') {
    const uStr = q.used !== null && q.used !== undefined ? `$${Number(q.used).toFixed(2).replace(/\.00$/, '')}` : '';
    const lStr = q.limit !== null && q.limit !== undefined ? `$${Number(q.limit).toFixed(2).replace(/\.00$/, '')}` : '';
    valStr = uStr && lStr ? `${uStr} / ${lStr}` : (uStr || (pctNum !== null ? `${pctNum}%` : '—'));
    if (pctNum !== null && uStr && lStr) valStr += ` (${pctNum}%)`;
  } else if (unit !== 'percent' && q.used !== null && q.used !== undefined) {
    const unitLabel = unit === 'credits' ? 'credits' : unit;
    valStr = q.limit !== null && q.limit !== undefined ? `${q.used} / ${q.limit} ${unitLabel}` : `${q.used} ${unitLabel}`;
  } else if (pctNum !== null) {
    valStr = `${pctNum}%`;
  } else {
    valStr = '—';
  }
  return { valStr, pctNum };
}

function renderAgentsView() {
  const grouped = groupSessions(state.sessions);
  const usageSummary = computeUsageSummary(state.usage, new Date(), 14);
  const frag = document.createDocumentFragment();

  // === Card 1 (default): AI Quotas (Claude, Gemini / Antigravity, Anthropic API, Codex) ===
  const quotaCard = el('section', 'card');
  const quotas = Array.isArray(state.quotas) ? state.quotas : [];
  let latestQuotaIso = '';
  for (const q of quotas) {
    if (q.snapshotAt && (!latestQuotaIso || q.snapshotAt > latestQuotaIso)) latestQuotaIso = q.snapshotAt;
  }
  const quotaHead = el('div', 'card-head');
  const qHeadLeft = el('div');
  qHeadLeft.append(
    el('h2', 'card-title', 'AI 额度'),
    el('p', 'card-sub', latestQuotaIso ? `更新于 ${ago(latestQuotaIso)}` : 'Claude · Gemini · Anthropic'),
  );
  const addQBtn = el('button', 'btn sm', '+ 更新');
  addQBtn.type = 'button';
  addQBtn.addEventListener('click', () => openQuotaSheet(null));
  quotaHead.append(qHeadLeft, addQBtn);
  quotaCard.appendChild(quotaHead);

  if (!quotas.length) {
    quotaCard.appendChild(
      el('p', 'empty-msg', '暂无额度记录。可点下方快速录入，或由 Claude Duet / 本机脚本自动推送到 ai_quota。'),
    );
    const qRow = el('div', 'quota-quick-row');
    for (const preset of [
      { provider: 'Claude', label: '5 小时额度', text: '+ Claude 额度' },
      { provider: 'Gemini', label: 'Gemini Pro 额度', text: '+ Gemini 额度' },
      { provider: 'Anthropic', label: 'API 本月花费', text: '+ Anthropic 额度' },
    ]) {
      const b = el('button', 'btn sm', preset.text);
      b.type = 'button';
      b.addEventListener('click', () => openQuotaSheet(null, preset.provider, preset.label));
      qRow.appendChild(b);
    }
    quotaCard.appendChild(qRow);
  } else {
    const providerOrder = ['Claude', 'Gemini', 'Anthropic', 'Codex', 'DeepSeek'];
    const byProv = new Map();
    for (const q of quotas) {
      const prov = q.provider || '其他';
      if (!byProv.has(prov)) byProv.set(prov, []);
      byProv.get(prov).push(q);
    }
    const orderedProvs = [
      ...providerOrder.filter((p) => byProv.has(p)),
      ...[...byProv.keys()].filter((p) => !providerOrder.includes(p)),
    ];

    const groupsWrap = el('div', 'quota-groups');
    for (const prov of orderedProvs) {
      const grp = el('div', 'quota-group');
      const gHead = el('div', 'quota-group-head');
      const dot = el('span', 'agent-dot');
      dot.style.background = agentColor(prov);
      gHead.append(dot, el('span', '', prov));
      grp.appendChild(gHead);

      const list = el('div', 'quota-list');
      for (const q of byProv.get(prov)) {
        const { valStr, pctNum } = formatQuotaValue(q);
        const itemBtn = el('button', 'quota-item');
        itemBtn.type = 'button';

        const top = el('div', 'quota-top');
        top.append(
          el('span', 'quota-lbl', q.label),
          el('span', `quota-val${pctNum >= 85 ? ' bad' : pctNum >= 70 ? ' warn' : ''}`, valStr),
        );
        itemBtn.appendChild(top);

        if (pctNum !== null) {
          const track = el('div', 'prog-track');
          const fill = el('i', 'prog-fill');
          fill.style.width = `${Math.max(0, Math.min(100, pctNum))}%`;
          fill.style.background = pctNum >= 85 ? 'var(--bad)' : pctNum >= 70 ? 'var(--warn)' : agentColor(prov);
          track.appendChild(fill);
          itemBtn.appendChild(track);
        }

        const resetStr = until(q.resetsAt);
        const snapStr = q.snapshotAt ? ago(q.snapshotAt) : '';
        if (q.note || resetStr || snapStr) {
          const foot = el('div', 'quota-foot');
          foot.append(
            el('span', '', q.note || (snapStr ? `同步于 ${snapStr}` : '')),
            el('span', 'quota-reset', resetStr || (q.note && snapStr ? snapStr : '')),
          );
          itemBtn.appendChild(foot);
        }
        itemBtn.addEventListener('click', () => openQuotaSheet(q));
        list.appendChild(itemBtn);
      }
      grp.appendChild(list);
      groupsWrap.appendChild(grp);
    }
    quotaCard.appendChild(groupsWrap);
  }

  const sessCard = el('section', 'card');
  const sessHead = el('div', 'card-head');
  const headLeft = el('div');
  const snapLabel = grouped.snapshotAt
    ? `快照 ${new Date(grouped.snapshotAt).toLocaleString('zh-CN', { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hour12: false })}`
    : '暂无快照时间';
  headLeft.append(
    el('h2', 'card-title', 'AI 工作台'),
    el('p', 'card-sub', `${grouped.activeCount} 个进行中 · ${snapLabel}`),
  );
  const refreshBtn = el('button', 'btn sm', state.syncing ? '刷新中…' : '刷新');
  refreshBtn.type = 'button';
  refreshBtn.disabled = state.syncing;
  refreshBtn.addEventListener('click', () => store.refresh({ onToast: showToast }));
  sessHead.append(headLeft, refreshBtn);
  sessCard.appendChild(sessHead);

  if (!grouped.hot.length && !grouped.rest.length) {
    sessCard.appendChild(el('p', 'empty-msg', '最近没有 AI 会话快照。可在本机运行 backend/sync_to_hub.sh 同步 Claude 与 Antigravity 会话。'));
  } else {
    const hotList = el('div', 'agent-cards');
    for (const s of grouped.hot) {
      const card = el('article', 'agent-card');
      const isAct = grouped.isActive(s, 0);
      if (isAct) card.classList.add('is-active');

      const top = el('div', 'agent-top');
      const dot = el('span', 'agent-dot');
      dot.style.background = agentColor(s.agent);
      const who = el('span', 'agent-who', `${s.agent || 'AI'}${s.project ? ` · ${s.project}` : ''}`);
      const pill = el('span', `status-pill${isAct ? ' on' : ''}`, isAct ? '进行中' : (s.status || '空闲'));
      top.append(dot, who, pill);

      card.append(top, el('h3', 'agent-title', s.title || '(未命名会话)'));

      const tot = Number(s.stepsTotal || 0);
      const dn = Number(s.stepsDone || 0);
      if (tot > 0) {
        const prog = el('div', 'prog-track');
        const fill = el('i', 'prog-fill');
        fill.style.width = `${Math.min(100, Math.round((100 * dn) / tot))}%`;
        fill.style.background = agentColor(s.agent);
        prog.appendChild(fill);
        card.appendChild(prog);
      }

      if (s.current) card.appendChild(el('p', 'agent-step', `▶ ${s.current}`));
      if (s.lastDone) card.appendChild(el('p', 'agent-done', `✓ ${s.lastDone}`));
      if (s.next) card.appendChild(el('p', 'agent-next', `接下来：${s.next}`));

      const footText = [
        tot > 0 ? `计划 ${dn}/${tot}` : null,
        s.model || null,
        ago(s.lastActive) || null,
      ].filter(Boolean).join(' · ');
      card.appendChild(el('p', 'agent-foot', footText));

      const subs = renderChildSessions(s, grouped.kids, 0);
      if (subs) card.appendChild(subs);
      hotList.appendChild(card);
    }
    sessCard.appendChild(hotList);

    if (grouped.rest.length) {
      const restList = el('div', 'mini-list');
      const visibleCount = Math.min(state.restShownCount, grouped.rest.length);
      for (const s of grouped.rest.slice(0, visibleCount)) {
        restList.appendChild(renderCompactSession(s, grouped.kids, 0));
      }
      const canExpand = visibleCount < grouped.rest.length;
      const canCollapse = visibleCount > REST_SHOWN_DEFAULT;
      if (canExpand || canCollapse) {
        const foldRow = el('div', 'load-more-row');
        if (canExpand) {
          const moreBtn = el('button', 'load-more-btn', `显示更多（剩余 ${grouped.rest.length - visibleCount}）`);
          moreBtn.type = 'button';
          moreBtn.addEventListener('click', () => store.showMoreSessions());
          foldRow.appendChild(moreBtn);
        }
        if (canCollapse) {
          const lessBtn = el('button', 'load-more-btn', '收起');
          lessBtn.type = 'button';
          lessBtn.addEventListener('click', () => {
            // Keep the button row where the finger is, so folding a long list does not jump the page.
            const before = foldRow.getBoundingClientRect().top;
            store.collapseSessions();
            const row = viewAgents.querySelector('.load-more-row');
            if (row) appMain.scrollTop += row.getBoundingClientRect().top - before;
          });
          foldRow.appendChild(lessBtn);
        }
        restList.appendChild(foldRow);
      }
      sessCard.appendChild(restList);
    }
  }

  const usageCard = el('section', 'card');
  const usageHead = el('div', 'card-head');
  usageHead.append(
    el('h2', 'card-title', '14 天 Token 用量'),
    el('span', 'card-sub', `累计 ${fmtTokens(usageSummary.totals.input + usageSummary.totals.output)}`),
  );
  usageCard.appendChild(usageHead);

  const metrics = el('div', 'usage-metrics');
  const makeMetric = (label, val) => {
    const box = el('div', 'metric-pill');
    box.append(el('span', 'metric-label', label), el('b', 'metric-val', fmtTokens(val)));
    return box;
  };
  metrics.append(
    makeMetric('输入 Input', usageSummary.totals.input),
    makeMetric('输出 Output', usageSummary.totals.output),
    makeMetric('缓存读取 Cache', usageSummary.totals.cacheRead),
  );
  usageCard.appendChild(metrics);

  const legend = el('div', 'usage-legend');
  for (const { key, label } of USAGE_FAMILIES) {
    const f = usageSummary.families[key];
    if (f.input + f.output <= 0) continue;
    const mkPart = (part, name) => {
      const item = el('span', 'usage-leg-item');
      item.append(el('i', `usage-swatch ${key} ${part}`), document.createTextNode(`${name} ${fmtTokens(f[part])}`));
      return item;
    };
    legend.append(el('span', 'usage-leg-name', label), mkPart('input', '输入'), mkPart('output', '输出'));
  }
  if (legend.childElementCount) usageCard.appendChild(legend);

  const usageBox = el('div', 'chart-box mt-sm');
  usageCard.appendChild(usageBox);

  if (usageSummary.models.length) {
    const modelChips = el('div', 'model-chips');
    for (const m of usageSummary.models) {
      modelChips.appendChild(el('span', 'model-chip', `${m.model} · ${fmtTokens(m.input + m.output)}`));
    }
    usageCard.appendChild(modelChips);
  }

  appendOrderedCards(frag, 'agents', [
    { id: 'ag_quota', title: 'AI 额度', node: quotaCard },
    { id: 'ag_sessions', title: 'AI 工作台', node: sessCard },
    { id: 'ag_usage', title: '14 天 Token 用量', node: usageCard },
  ]);
  viewAgents.replaceChildren(frag);
  renderUsageChart(usageBox, usageSummary);
}

function formatDelta(deltaMin) {
  if (deltaMin === null || deltaMin === undefined) return '同比暂无';
  if (deltaMin === 0) return '与上期持平';
  const sign = deltaMin > 0 ? '+' : '-';
  return `${sign}${dur(Math.abs(deltaMin))}/天`;
}

function renderStatsView() {
  const analytics = computePeriodAnalytics(state.entries, state.statsRange);
  const trend = computeTimeTrend(state.entries, new Date(), 14, state.trendMode);
  const heatmap = computeActivityHeatmap(state.entries, state.heatmapActivity, new Date(), 30);

  const frag = document.createDocumentFragment();

  // Period Switcher Header Bar
  const rangeBar = el('div', 'range-bar');
  const ranges = [
    { id: 'this_week', label: '本周' },
    { id: 'last_week', label: '上周' },
    { id: 'last_30d', label: '最近 30 天' },
  ];
  for (const r of ranges) {
    const b = el('button', `range-pill${state.statsRange === r.id ? ' active' : ''}`, r.label);
    b.type = 'button';
    b.addEventListener('click', () => store.setStatsRange(r.id));
    rangeBar.appendChild(b);
  }
  frag.appendChild(rangeBar);

  // === Card 1: Category Breakdown + Insights ===
  const catCard = el('section', 'card');
  const catHead = el('div', 'card-head');
  catHead.append(
    el('h2', 'card-title', '分类结构与洞察'),
    el('span', 'card-sub', `${md(analytics.from)} – ${md(analytics.to)}`),
  );
  catCard.appendChild(catHead);

  const catBarBox = el('div', 'cat-bar-box');
  catCard.appendChild(catBarBox);
  renderCategoryBar(catBarBox, analytics.categories);

  const kpiGrid = el('div', 'insight-grid mt-md');
  const makeKpi = (label, val, sub, cls = '') => {
    const box = el('div', 'insight-card');
    box.append(
      el('span', 'insight-label', label),
      el('b', `insight-val ${cls}`.trim(), val),
      el('span', 'insight-sub', sub),
    );
    return box;
  };
  const ins = analytics.insights;
  kpiGrid.append(
    makeKpi('日均 Work', ins.avgWorkShort, formatDelta(ins.avgWorkDeltaMin), 'work'),
    makeKpi('日均 Sleep', ins.avgSleepShort, formatDelta(ins.avgSleepDeltaMin), 'life'),
    makeKpi('累计已记录', ins.totalShort, `日均 ${ins.avgTotalShort} · ${ins.activeDays} 天`),
  );
  catCard.appendChild(kpiGrid);

  // === Card 2: Activity Breakdown Ranking ===
  const rankCard = el('section', 'card');
  const rankHead = el('div', 'card-head');
  rankHead.append(
    el('h2', 'card-title', '活动用时排行'),
    el('span', 'card-sub', `${analytics.activities.length} 项活动`),
  );
  rankCard.appendChild(rankHead);

  const bdList = el('ul', 'breakdown-list');
  if (!analytics.activities.length) {
    bdList.appendChild(el('li', 'empty-msg', '该时间范围暂无记录。'));
  } else {
    for (const item of analytics.activities) {
      const li = el('li', 'bd-row');
      li.style.setProperty('--act-c', activityColor(item.activity));
      const ic = el('span', 'act-circle sm', activityEmoji(item.activity));
      const info = el('div', 'bd-info');
      const top = el('div', 'bd-top');
      const catMeta = getCategoryMeta(item.category);
      const nameWrap = el('span', 'bd-name');
      nameWrap.append(
        document.createTextNode(item.activity + ' '),
        el('span', 'cat-mini-badge', catMeta.label),
      );
      top.append(nameWrap, el('span', 'bd-val', `${item.short} · ${item.pctOfRecorded}%`));
      const bar = el('div', 'prog-track');
      const fill = el('i', 'prog-fill');
      fill.style.width = `${Math.min(100, item.pctOfRecorded)}%`;
      bar.appendChild(fill);
      info.append(top, bar);
      li.append(ic, info);
      bdList.appendChild(li);
    }
  }
  rankCard.appendChild(bdList);

  // === Card 3: 14-Day Trend (Category vs Activity toggle) ===
  const trendCard = el('section', 'card');
  const trendHead = el('div', 'card-head');
  trendHead.append(el('h2', 'card-title', '最近 14 天趋势'));
  const trendSeg = el('div', 'seg-ctrl');
  const bCat = el('button', `seg-btn${state.trendMode === 'category' ? ' active' : ''}`, '按分类');
  bCat.type = 'button';
  bCat.addEventListener('click', () => store.setTrendMode('category'));
  const bAct = el('button', `seg-btn${state.trendMode === 'activity' ? ' active' : ''}`, '按活动');
  bAct.type = 'button';
  bAct.addEventListener('click', () => store.setTrendMode('activity'));
  trendSeg.append(bCat, bAct);
  trendHead.appendChild(trendSeg);
  trendCard.appendChild(trendHead);

  const trendBox = el('div', 'chart-box');
  trendCard.appendChild(trendBox);

  // === Card 4: Single Activity 30-Day Heatmap ===
  const hmCard = el('section', 'card');
  const hmHead = el('div', 'card-head');
  hmHead.append(
    el('h2', 'card-title', '30 天打卡热力图'),
    el('span', 'card-sub', `活跃 ${heatmap.activeDays}/30 天 · ${heatmap.totalShort}`),
  );
  hmCard.appendChild(hmHead);

  const hmPicker = el('div', 'hm-picker');
  const pickerActs = getAllActivities();
  for (const act of pickerActs) {
    const active = act.name.toLowerCase() === state.heatmapActivity.toLowerCase();
    const chip = el('button', `hm-act-chip${active ? ' active' : ''}`, `${act.emoji} ${act.name}`);
    chip.type = 'button';
    chip.style.setProperty('--act-c', act.color);
    chip.addEventListener('click', () => store.setHeatmapActivity(act.name));
    hmPicker.appendChild(chip);
  }
  hmCard.appendChild(hmPicker);

  const hmBox = el('div', 'hm-box mt-sm');
  hmCard.appendChild(hmBox);

  appendOrderedCards(frag, 'stats', [
    { id: 'stats_cat', title: '分类结构与洞察', node: catCard },
    { id: 'stats_rank', title: '活动用时排行', node: rankCard },
    { id: 'stats_trend', title: '最近 14 天趋势', node: trendCard },
    { id: 'stats_heatmap', title: '30 天打卡热力图', node: hmCard },
  ]);

  viewStats.replaceChildren(frag);
  renderTimeTrend(trendBox, trend);
  renderHeatmap(hmBox, heatmap, activityColor(state.heatmapActivity));
}

function renderAll() {
  applyTheme();
  renderHeader();

  tabButtons.forEach((btn) => {
    const active = btn.dataset.tab === state.tab;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-selected', String(active));
  });

  const views = {
    log: [viewLog, renderLogView],
    schedule: [viewSchedule, renderScheduleView],
    agents: [viewAgents, renderAgentsView],
    money: [viewMoney, renderMoneyView],
    stats: [viewStats, renderStatsView],
  };
  for (const [key, [view]] of Object.entries(views)) view.hidden = state.tab !== key;

  const [activeView, renderActive] = views[state.tab] || views.log;
  try {
    renderActive();
  } catch (err) {
    // Show the error instead of leaving a blank page, so it can be reported.
    console.error(err);
    const card = el('section', 'card');
    card.append(
      el('div', 'notice bad', `这个页面渲染出错了：${err && err.message ? err.message : err}`),
      el('p', 'empty-msg', '可以截图发给 Claude 排查。'),
    );
    activeView.replaceChildren(card);
  }

  renderSheet();
  renderEditSheet();
  renderActivityModal();
}

// Settings Modal helpers
function showAppVersion() {
  if (!window.caches) return;
  caches
    .keys()
    .then((keys) => {
      const versions = keys
        .map((k) => /^wfh-pwa-v(\d+)$/.exec(k))
        .filter(Boolean)
        .map((m) => Number(m[1]));
      appVersionEl.textContent = versions.length ? `当前版本：v${Math.max(...versions)}` : '';
    })
    .catch(() => {});
}

function openSettings() {
  showAppVersion();
  cfgUrl.value = state.config.hubUrl;
  cfgToken.value = state.config.token;
  cfgTheme.value = state.theme;
  settingsStatus.hidden = true;
  settingsStatus.textContent = '';
  settingsBackdrop.hidden = false;
  settingsModal.hidden = false;
}

function closeSettings() {
  settingsBackdrop.hidden = true;
  settingsModal.hidden = true;
}

function setSettingsStatus(msg, tone) {
  settingsStatus.textContent = msg;
  settingsStatus.className = `test-status ${tone}`;
  settingsStatus.hidden = false;
}

// Navigation & Modal listeners
tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    store.setTab(btn.dataset.tab);
    appMain.scrollTo({ top: 0, behavior: 'instant' });
  });
});

btnLayout.addEventListener('click', () => {
  store.toggleLayoutEdit();
});

btnTheme.addEventListener('click', () => {
  const effective = resolveEffectiveTheme(state.theme);
  store.setTheme(effective === 'night' ? 'paper' : 'night');
});

btnRefresh.addEventListener('click', () => {
  store.refresh({ onToast: showToast });
});

btnSettings.addEventListener('click', openSettings);
demoBanner.addEventListener('click', openSettings);
settingsClose.addEventListener('click', closeSettings);
settingsBackdrop.addEventListener('click', closeSettings);

eventClose.addEventListener('click', closeEventSheet);
eventBackdrop.addEventListener('click', closeEventSheet);
eventEditBtn.addEventListener('click', () => {
  if (detailEvent) openEventForm({ ev: detailEvent });
});
eventDeleteBtn.addEventListener('click', () => {
  const ev = detailEvent;
  if (!ev) return;
  armDeleteButton(eventDeleteBtn, async () => {
    closeEventSheet();
    await store.removeCalendarEvent(ev.id, { onToast: showToast });
  });
});

evformClose.addEventListener('click', closeEventForm);
evformBackdrop.addEventListener('click', closeEventForm);
evformAllDay.addEventListener('change', syncEvformAllDay);
evformStart.addEventListener('change', () => {
  const s = clockToMinutes(evformStart.value);
  const e = clockToMinutes(evformEnd.value);
  if (s !== null && (e === null || e <= s)) evformEnd.value = minutesToClock(Math.min(s + 60, 1439));
});

evform.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const title = evformName.value.trim();
  if (!title) {
    showToast('请填写日程标题', 'bad');
    evformName.focus();
    return;
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(evformDate.value)) {
    showToast('请选择日期', 'bad');
    return;
  }
  const allDay = evformAllDay.checked;
  if (!allDay && (clockToMinutes(evformStart.value) === null || clockToMinutes(evformEnd.value) === null)) {
    showToast('请填写开始和结束时间', 'bad');
    return;
  }
  if (!allDay && evformStart.value === evformEnd.value) {
    showToast('结束时间要晚于开始时间', 'bad');
    return;
  }
  const input = {
    id: editingEventId,
    title,
    date: evformDate.value,
    allDay,
    startTime: evformStart.value,
    endTime: evformEnd.value,
    location: evformLocation.value,
    description: evformDesc.value,
  };
  evformSave.disabled = true;
  const ok = await store.saveCalendarEvent(input, { onToast: showToast });
  evformSave.disabled = false;
  if (ok) {
    closeEventForm();
    // Jump the calendar to the saved event's day if it is not on screen
    const shown = calendarDays(state.calView, state.calAnchor).map((d) => ymd(d));
    if (!shown.includes(input.date)) {
      calScrollTop = null;
      state.calAnchor = input.date;
      store.setCalView(state.calView);
    }
  }
});

sheetClose.addEventListener('click', () => store.closeSheet());
sheetBackdrop.addEventListener('click', () => store.closeSheet());

sheetCustomForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const act = state.activeSheetActivity;
  const mins = Math.round(Number(sheetCustomMin.value));
  const note = sheetNote.value.trim();
  const targetDate = sheetDate.value || state.selectedDate || ymd(new Date());
  const targetTime = sheetTime.value || hm(new Date().toISOString()) || '12:00';
  if (!act) return;
  if (!Number.isFinite(mins) || mins <= 0 || mins > 1440) {
    showToast('请输入 1–1440 之间的分钟数', 'bad');
    sheetCustomMin.focus();
    return;
  }
  store.closeSheet();
  const ok = await store.addTimeEntries(
    [{ date: targetDate, time: targetTime, activity: act, minutes: mins, note }],
    { onToast: showToast },
  );
  if (ok) {
    showToast(`已记录 ${act} +${mins}m`, 'ok');
  }
});

// Edit Entry Bottom Sheet listeners
editClose.addEventListener('click', () => store.closeEditEntry());
editBackdrop.addEventListener('click', () => store.closeEditEntry());

editEntryForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const entry = state.editingEntry;
  if (!entry) return;
  const mins = Math.round(Number(editMin.value));
  if (!Number.isFinite(mins) || mins <= 0 || mins > 1440) {
    showToast('请输入 1–1440 之间的分钟数', 'bad');
    return;
  }
  const values = {
    activity: editActivity.value,
    date: editDate.value,
    time: editTime.value,
    minutes: mins,
    note: editNote.value,
  };
  store.closeEditEntry();
  await store.updateTimeEntry(entry, values, { onToast: showToast });
});

editDeleteBtn.addEventListener('click', () => {
  const entry = state.editingEntry;
  if (!entry) return;
  armDeleteButton(editDeleteBtn, async () => {
    store.closeEditEntry();
    await store.removeTimeEntry(entry, { onToast: showToast });
  });
});

// Edit Goal Bottom Sheet listeners
goalSheetClose.addEventListener('click', closeGoalSheet);
goalBackdrop.addEventListener('click', closeGoalSheet);
goalEditMin.addEventListener('input', updateGoalMinHint);

goalEditForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  if (!editingGoal) return;
  const actNameVal = canonicalActivity(goalEditActivity.value);
  const mins = Math.round(Number(goalEditMin.value));
  if (!actNameVal || !Number.isFinite(mins) || mins <= 0 || mins > 10080) {
    showToast('请填写活动名称和 1–10080 之间的分钟数', 'bad');
    return;
  }
  goalEditSave.disabled = true;
  const ok = await store.saveGoal(
    {
      id: editingGoal.id,
      activity: actNameVal,
      period: goalEditPeriod.value,
      kind: goalEditKind.value,
      minutes: mins,
      since: goalEditSince.value || editingGoal.since || ymd(new Date()),
    },
    { onToast: showToast },
  );
  goalEditSave.disabled = false;
  if (ok) closeGoalSheet();
});

goalEditDelete.addEventListener('click', () => {
  const target = editingGoal;
  if (!target) return;
  armDeleteButton(goalEditDelete, async () => {
    const ok = await store.removeGoal(target, { onToast: showToast });
    if (ok) closeGoalSheet();
  });
});

document.addEventListener('keydown', (ev) => {
  if (ev.key !== 'Escape') return;
  if (!goalSheet.hidden) closeGoalSheet();
  if (!expenseSheet.hidden) closeExpenseSheet();
  if (!budgetSheet.hidden) closeBudgetSheet();
  if (!accountSheet.hidden) closeAccountSheet();
  if (!transferSheet.hidden) closeTransferSheet();
  if (!quotaSheet.hidden) closeQuotaSheet();
});

syncErrBanner.addEventListener('click', () => {
  store.refresh({ onToast: showToast });
});

// 余额转换 Sheet listeners
xferClose.addEventListener('click', closeTransferSheet);
transferBackdrop.addEventListener('click', closeTransferSheet);
xferFromAmt.addEventListener('input', syncTransferUI);
xferToAmt.addEventListener('input', () => {
  xferToTouched = true;
  syncTransferUI();
});
xferSwap.addEventListener('click', () => {
  [xferFromId, xferToId] = [xferToId, xferFromId];
  const crossTo = !xferToRow.hidden && readAmount(xferToAmt);
  if (crossTo) xferFromAmt.value = String(crossTo);
  xferToTouched = false;
  syncTransferUI();
});
xferForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const res = store.transferBalance(
    { fromId: xferFromId, toId: xferToId, fromAmount: readAmount(xferFromAmt), toAmount: readAmount(xferToAmt) },
    { onToast: showToast },
  );
  if (!res) {
    showToast('请选好两个不同的账户，并填上金额', 'bad');
    return;
  }
  closeTransferSheet();
  const amtText = res.fromCur === res.toCur
    ? fmtAmtCode(res.fromAmount, res.fromCur)
    : `${fmtAmtCode(res.fromAmount, res.fromCur)} → ${fmtAmtCode(res.toAmount, res.toCur)}`;
  showToast(`已转换：${res.from.name} → ${res.to.name} · ${amtText}`, 'ok', {
    label: '撤销',
    onClick: () => {
      const back = store.transferBalance(
        { fromId: res.toId, toId: res.fromId, fromAmount: res.toAmount, toAmount: res.fromAmount },
        { onToast: showToast },
      );
      if (back) showToast('已撤销这次转换', 'ok');
    },
  });
});

// Account Balance Sheet listeners
accSheetClose.addEventListener('click', closeAccountSheet);
accountBackdrop.addEventListener('click', closeAccountSheet);
accCurJpy.addEventListener('click', () => {
  accSheetCur = 'JPY';
  syncAccountSheetUI();
});
accCurCny.addEventListener('click', () => {
  accSheetCur = 'CNY';
  syncAccountSheetUI();
});
accBalance.addEventListener('input', syncAccountSheetUI);

const applyAccDelta = (sign) => {
  const delta = Number(accDeltaInput.value);
  if (!Number.isFinite(delta) || delta <= 0) {
    showToast('请先填写要加减的金额', 'bad');
    accDeltaInput.focus();
    return;
  }
  const curVal = Number(accBalance.value) || 0;
  const next = curVal + sign * delta;
  accBalance.value = String(accSheetCur === 'JPY' ? Math.round(next) : Math.round(next * 100) / 100);
  accDeltaInput.value = '';
  syncAccountSheetUI();
};
accDeltaSub.addEventListener('click', () => applyAccDelta(-1));
accDeltaAdd.addEventListener('click', () => applyAccDelta(1));

accountForm.addEventListener('submit', (ev) => {
  ev.preventDefault();
  const name = accName.value.trim();
  const bal = Number(accBalance.value);
  if (!name || !Number.isFinite(bal)) {
    showToast('请填写账户名称和有效余额', 'bad');
    return;
  }
  const ok = store.saveAccount(
    {
      id: editingAccount ? editingAccount.id : '',
      name,
      emoji: accEmoji.value.trim() || '💳',
      balance: bal,
      currency: accSheetCur,
    },
    { onToast: showToast },
  );
  if (ok) closeAccountSheet();
});

accDeleteBtn.addEventListener('click', () => {
  const target = editingAccount;
  if (!target) return;
  armDeleteButton(accDeleteBtn, () => {
    const ok = store.removeAccount(target, { onToast: showToast });
    if (ok) closeAccountSheet();
  });
});

// Expense Bottom Sheet listeners
expenseSheetClose.addEventListener('click', closeExpenseSheet);
expenseBackdrop.addEventListener('click', closeExpenseSheet);
expFlowOut.addEventListener('click', () => {
  expSheetFlow = 'out';
  if (expSheetCat === '收入') expSheetCat = '餐饮';
  syncExpenseSheetUI();
});
expFlowIn.addEventListener('click', () => {
  expSheetFlow = 'in';
  syncExpenseSheetUI();
});
expCurJpy.addEventListener('click', () => {
  expSheetCur = 'JPY';
  syncExpenseSheetUI();
});
expCurCny.addEventListener('click', () => {
  expSheetCur = 'CNY';
  syncExpenseSheetUI();
});
expAmount.addEventListener('input', syncExpenseSheetUI);

expenseForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const amt = Number(expAmount.value);
  if (!Number.isFinite(amt) || amt <= 0) {
    showToast('请输入大于 0 的金额', 'bad');
    expAmount.focus();
    return;
  }
  expSaveBtn.disabled = true;
  const selectedAcc = expSheetAccountId
    ? (state.accounts || []).find((a) => String(a.id || '') === String(expSheetAccountId))
    : null;
  const ok = await store.saveExpense(
    {
      id: editingExpense ? editingExpense.id : '',
      flow: expSheetFlow,
      amount: amt,
      currency: expSheetCur,
      category: expSheetFlow === 'in' ? '收入' : expSheetCat,
      date: expDate.value || ymd(new Date()),
      note: expNote.value.trim(),
      accountId: expSheetAccountId || '',
      accountName: selectedAcc ? selectedAcc.name : '',
      rateCnyToJpy: editingExpense ? editingExpense.rateCnyToJpy : state.fx?.cnyToJpy,
    },
    { onToast: showToast },
  );
  expSaveBtn.disabled = false;
  if (ok) closeExpenseSheet();
});

expDeleteBtn.addEventListener('click', () => {
  const target = editingExpense;
  if (!target) return;
  armDeleteButton(expDeleteBtn, async () => {
    const ok = await store.removeExpense(target, { onToast: showToast });
    if (ok) closeExpenseSheet();
  });
});

// Budget Bottom Sheet listeners
budgetSheetClose.addEventListener('click', closeBudgetSheet);
budgetBackdrop.addEventListener('click', closeBudgetSheet);
bdgCategory.addEventListener('change', () => {
  const existing = state.budgets.find((b) => String(b.category).toLowerCase() === bdgCategory.value.toLowerCase());
  if (existing) {
    bdgSheetCur = existing.currency === 'CNY' ? 'CNY' : 'JPY';
    bdgAmount.value = String(existing.amount);
  }
  syncBudgetSheetUI();
});
bdgCurJpy.addEventListener('click', () => {
  bdgSheetCur = 'JPY';
  syncBudgetSheetUI();
});
bdgCurCny.addEventListener('click', () => {
  bdgSheetCur = 'CNY';
  syncBudgetSheetUI();
});
bdgAmount.addEventListener('input', syncBudgetSheetUI);

budgetForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const amt = Number(bdgAmount.value);
  if (!Number.isFinite(amt) || amt <= 0) {
    showToast('请输入大于 0 的预算金额', 'bad');
    bdgAmount.focus();
    return;
  }
  bdgSaveBtn.disabled = true;
  const ok = await store.saveBudget(
    {
      id: editingBudgetRaw ? editingBudgetRaw.id : '',
      category: bdgCategory.value,
      amount: amt,
      currency: bdgSheetCur,
    },
    { onToast: showToast },
  );
  bdgSaveBtn.disabled = false;
  if (ok) closeBudgetSheet();
});

bdgDeleteBtn.addEventListener('click', () => {
  const target = editingBudgetRaw;
  if (!target) return;
  armDeleteButton(bdgDeleteBtn, async () => {
    const ok = await store.removeBudget(target, { onToast: showToast });
    if (ok) closeBudgetSheet();
  });
});

// AI Quota Sheet listeners
quotaSheetClose.addEventListener('click', closeQuotaSheet);
quotaBackdrop.addEventListener('click', closeQuotaSheet);
quotaForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const prov = String(quotaProvider.value || '').trim();
  const lbl = quotaLabel.value.trim();
  if (!prov || !lbl) {
    showToast('请填写平台与额度项目名称', 'bad');
    return;
  }
  const resetsRaw = quotaResets.value ? new Date(quotaResets.value).toISOString() : '';
  quotaSaveBtn.disabled = true;
  const ok = await store.saveQuota(
    {
      id: editingQuota ? editingQuota.id : '',
      provider: prov,
      unit: quotaUnit.value || 'percent',
      label: lbl,
      percentUsed: quotaPct.value === '' ? null : Number(quotaPct.value),
      used: quotaUsed.value === '' ? null : Number(quotaUsed.value),
      limit: quotaLimit.value === '' ? null : Number(quotaLimit.value),
      resetsAt: resetsRaw,
      note: quotaNote.value.trim(),
    },
    { onToast: showToast },
  );
  quotaSaveBtn.disabled = false;
  if (ok) closeQuotaSheet();
});
quotaDeleteBtn.addEventListener('click', () => {
  const target = editingQuota;
  if (!target) return;
  armDeleteButton(quotaDeleteBtn, async () => {
    const ok = await store.removeQuota(target, { onToast: showToast });
    if (ok) closeQuotaSheet();
  });
});

// Custom Activity Modal listeners
actModalClose.addEventListener('click', () => store.closeActivityModal());
actBackdrop.addEventListener('click', () => store.closeActivityModal());

actCategory.addEventListener('change', () => {
  actNewCatRow.hidden = actCategory.value !== '__new__';
  if (actCategory.value !== '__new__') {
    actColor.value = getCategoryMeta(actCategory.value).color;
  }
});

actForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const name = actName.value.trim();
  if (!name) {
    showToast('请填写活动名称', 'bad');
    return;
  }
  let category = actCategory.value;
  let categoryLabel = '';
  let categoryColor = '';
  if (category === '__new__') {
    const newName = actNewCatName.value.trim();
    if (!newName) {
      showToast('请填写新分类名称', 'bad');
      actNewCatName.focus();
      return;
    }
    category = newName.toLowerCase().replace(/\s+/g, '_');
    categoryLabel = newName;
    categoryColor = actNewCatColor.value || actColor.value;
  }

  const editingId = state.activityModal.editingId;
  actSaveBtn.disabled = true;
  const ok = await store.saveCustomActivity(
    {
      id: editingId || '',
      name,
      emoji: actEmoji.value.trim() || '✨',
      color: actColor.value || '#6fd6e8',
      category,
      categoryLabel,
      categoryColor,
      aliases: actAliases.value.trim(),
    },
    { onToast: showToast },
  );
  actSaveBtn.disabled = false;
  if (ok) store.closeActivityModal();
});

// Settings Modal listeners
cfgTheme.addEventListener('change', () => {
  store.setTheme(cfgTheme.value);
});

btnTestConn.addEventListener('click', async () => {
  const testCfg = { hubUrl: cfgUrl.value.trim(), token: cfgToken.value.trim() };
  if (!isConfigured(testCfg)) {
    setSettingsStatus('请先填写 Web App URL 和 HUB_TOKEN。', 'bad');
    return;
  }
  btnTestConn.disabled = true;
  setSettingsStatus('正在连接 Google Apps Script…', 'info');
  try {
    const res = await testConnection(testCfg);
    setSettingsStatus(
      `连接成功！${res.entriesCount} 条时间 · ${res.goalsCount} 个目标 · ${res.eventsCount} 个日程 · ${res.todosCount} 条待办 · ${res.sessionsCount} 个会话`,
      'ok',
    );
  } catch (err) {
    setSettingsStatus(`连接失败：${err.message}`, 'bad');
  } finally {
    btnTestConn.disabled = false;
  }
});

settingsForm.addEventListener('submit', async (ev) => {
  ev.preventDefault();
  const nextCfg = { hubUrl: cfgUrl.value.trim(), token: cfgToken.value.trim() };
  store.setTheme(cfgTheme.value);
  btnSaveConn.disabled = true;
  const ok = await store.applyConfig(nextCfg, { onToast: showToast });
  btnSaveConn.disabled = false;
  if (ok) {
    closeSettings();
    if (!isConfigured(nextCfg)) showToast('已切换到演示模式', 'ok');
  } else {
    setSettingsStatus(state.syncError || '保存并同步失败', 'bad');
  }
});

btnClearConn.addEventListener('click', () => {
  store.disconnectDemo();
  closeSettings();
  showToast('已断开连接，回到演示模式', 'ok');
});

btnResetDemo.addEventListener('click', () => {
  store.resetDemoData();
  closeSettings();
  showToast('演示数据已重置', 'ok');
});

btnImportJson.addEventListener('click', () => {
  importJsonFile.value = '';
  importJsonFile.click();
});

importJsonFile.addEventListener('change', async () => {
  const file = importJsonFile.files && importJsonFile.files[0];
  if (!file) return;
  btnImportJson.disabled = true;
  setSettingsStatus(`正在解析 ${file.name}…`, 'info');
  try {
    const text = await file.text();
    const { entries, goals } = parseClaudeExportJson(text);
    if (!entries.length && !goals.length) {
      throw new Error('文件中未找到可导入的时间记录或目标');
    }
    const res = await store.importClaudeEntries(entries, goals, { onToast: showToast });
    setSettingsStatus(
      `导入完成：新增 ${res.imported ?? entries.length} 条记录，跳过 ${res.skipped ?? 0} 条重复。`,
      'ok',
    );
  } catch (err) {
    setSettingsStatus(`导入失败：${err.message}`, 'bad');
  } finally {
    btnImportJson.disabled = false;
  }
});

// Pull-to-refresh on appMain
let ptrStartY = 0;
let ptrPulling = false;
let ptrDistance = 0;

// True when the touch starts inside an inner scroller (e.g. the calendar grid)
// that is not at its top, so dragging down there scrolls it instead of refreshing.
function insideScrolledChild(target) {
  for (let n = target; n && n !== appMain; n = n.parentElement) {
    if (n.scrollTop > 0) return true;
  }
  return false;
}

appMain.addEventListener('touchstart', (ev) => {
  if (appMain.scrollTop <= 0 && ev.touches.length === 1 && !state.syncing && !insideScrolledChild(ev.target)) {
    ptrStartY = ev.touches[0].clientY;
    ptrPulling = true;
    ptrDistance = 0;
  } else {
    ptrPulling = false;
  }
}, { passive: true });

appMain.addEventListener('touchmove', (ev) => {
  if (!ptrPulling) return;
  const dy = ev.touches[0].clientY - ptrStartY;
  if (dy > 8 && appMain.scrollTop <= 0) {
    ptrDistance = Math.min(92, (dy - 8) * 0.55);
    ptrIndicator.style.height = `${ptrDistance}px`;
    ptrIndicator.style.opacity = String(Math.min(1, ptrDistance / 48));
    ptrText.textContent = ptrDistance >= 54 ? '松开立即刷新' : '下拉刷新';
    ptrIndicator.classList.toggle('ready', ptrDistance >= 54);
  } else if (dy <= 0) {
    ptrDistance = 0;
    ptrIndicator.style.height = '0px';
    ptrIndicator.style.opacity = '0';
  }
}, { passive: true });

appMain.addEventListener('touchend', () => {
  if (!ptrPulling) return;
  ptrPulling = false;
  const triggered = ptrDistance >= 54;
  ptrDistance = 0;
  ptrIndicator.style.height = '0px';
  ptrIndicator.style.opacity = '0';
  ptrIndicator.classList.remove('ready');
  if (triggered) {
    store.refresh({ onToast: showToast });
  }
});

// Dynamic system theme & resize re-renders
if (window.matchMedia) {
  window.matchMedia('(prefers-color-scheme: light)').addEventListener('change', () => {
    if (!state.theme) applyTheme();
  });
}

let resizeTimer = 0;
window.addEventListener('resize', () => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => {
    if (state.tab === 'stats' || state.tab === 'agents' || state.tab === 'money') renderAll();
  }, 150);
});

if (
  'serviceWorker' in navigator &&
  (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')
) {
  // When a new service worker takes over (a new push was deployed), reload once so
  // the new code is used. Skip it on the very first install and while typing.
  const hadController = Boolean(navigator.serviceWorker.controller);
  let reloadingForUpdate = false;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (!hadController || reloadingForUpdate) return;
    const active = document.activeElement;
    if (active && /^(INPUT|TEXTAREA|SELECT)$/.test(active.tagName)) {
      showToast('新版本已就绪', 'ok', { label: '刷新', onClick: () => window.location.reload() });
      return;
    }
    reloadingForUpdate = true;
    window.location.reload();
  });

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('./sw.js')
      .then((reg) => {
        // Home-screen apps often resume from the background instead of relaunching,
        // so also check for a new version whenever the app comes back to the foreground.
        document.addEventListener('visibilitychange', () => {
          if (document.visibilityState === 'visible') reg.update().catch(() => {});
        });
      })
      .catch(() => {});
  });
}

store.subscribe(renderAll);
renderAll();
if (!state.isDemo) {
  store.refresh({ silent: true });
}
window.addEventListener('online', () => {
  if (!state.isDemo) {
    store.ensureFreshFx();
    store.flushSyncQueue();
  }
});
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible' && !state.isDemo) {
    store.ensureFreshFx();
    store.flushSyncQueue();
    const age = state.lastSyncedAt ? Date.now() - Date.parse(state.lastSyncedAt) : Infinity;
    if (!Number.isFinite(age) || age > 180000) {
      store.refresh({ silent: true });
    }
  }
});
if (typeof setInterval === 'function') {
  setInterval(() => {
    if (!state.isDemo && document.visibilityState === 'visible' && state.pendingSyncCount > 0) {
      store.flushSyncQueue();
    }
  }, 60000);
}
