import { addDays, ymd } from './presets.js';

export const DEFAULT_FX_RATE = 24.14;

export const EXPENSE_CATEGORIES = [
  {
    id: '餐饮',
    label: '餐饮',
    emoji: '🍜',
    color: '#F59E0B',
    aliases: [
      '餐饮', '吃', '吃饭', '拉面', '咖啡', '奶茶', '超市', '便利店', '711', 'lawson', '全家',
      '早饭', '午饭', '晚饭', '早餐', '午餐', '晚餐', '夜宵', '外卖', '零食', '饮料',
      '松屋', '吉野家', '萨莉亚', '麦当劳', '汉堡', '寿司', '烤肉', '火锅', '甜品', '水果', '聚餐',
      'food', 'ramen', 'coffee', 'cafe', 'meal', 'lunch', 'dinner',
    ],
  },
  {
    id: '交通',
    label: '交通',
    emoji: '🚃',
    color: '#10B981',
    aliases: [
      '交通', '地铁', '电车', '打车', '出租车', '公交', '巴士', '新干线', '机票', '飞机', '高铁', '火车',
      'suica', 'pasmo', 'icoca', '西瓜卡', '交通卡', '车费', '加油', '停车', 'uber', 'taxi', 'train', 'transport',
    ],
  },
  {
    id: '购物',
    label: '购物',
    emoji: '🛍️',
    color: '#EC4899',
    aliases: [
      '购物', '买', '网购', '淘宝', '京东', '拼多多', '亚马逊', 'amazon', '优衣库', 'uniqlo', '衣服', '鞋',
      '日用品', '药妆', 'aeon', '永旺', '无印', 'muji', '宜家', '数码', '电子', '包包', '护肤', 'shopping',
    ],
  },
  {
    id: '娱乐',
    label: '娱乐',
    emoji: '🎮',
    color: '#8B5CF6',
    aliases: [
      '娱乐', '舞萌', 'maimai', '游戏', 'game', 'steam', 'switch', '电影', 'live', '演唱会', '演出',
      'dj', '唱片', '打碟', '唱歌', 'ktv', '桌游', '聚会', '约会', '会员', '订阅', 'netflix', 'spotify', '游玩', '门票', 'joy',
    ],
  },
  {
    id: '房租',
    label: '房租',
    sub: '房租·水电',
    emoji: '🏠',
    color: '#3B82F6',
    aliases: [
      '房租', '水电', '水电费', '水电煤', '电费', '水费', '燃气', '煤气', '网费', '宽带',
      '话费', '手机费', 'sim', '物业', '管理费', '房贷', '住宿', 'rent', 'utility', 'utilities', 'wifi',
    ],
  },
  {
    id: '其他',
    label: '其他',
    emoji: '📦',
    color: '#94A3B8',
    aliases: ['其他', '其它', '杂项', '医疗', '看病', '药', '医院', '书', '理发', '剪头发', '快递', '邮费', 'other'],
  },
];

export const INCOME_CATEGORY = {
  id: '收入',
  label: '收入',
  emoji: '💰',
  color: '#22C55E',
  aliases: ['收入', '流入', '工资', '奖学金', '生活费', '兼职', '报销', '转账', '期初', '初始', '余额', '红包', '退款', 'income', 'salary'],
};

export const ACCOUNT_EMOJI_CHOICES = ['💬', '🏦', '🅿️', '💴', '🚃', '💳', '👛', '🪙', '📱', '💼'];

export function moneyCategoryMeta(cat, flow = 'out') {
  if (flow === 'in') return INCOME_CATEGORY;
  const raw = String(cat || '').trim().toLowerCase();
  return EXPENSE_CATEGORIES.find((c) => c.id.toLowerCase() === raw) || EXPENSE_CATEGORIES[EXPENSE_CATEGORIES.length - 1];
}

export function normalizeRate(rate) {
  const n = Number(rate);
  return Number.isFinite(n) && n > 5 && n < 100 ? n : DEFAULT_FX_RATE;
}

export function convertCurrency(amount, fromCur, toCur, rate = DEFAULT_FX_RATE) {
  const val = Number(amount) || 0;
  const from = String(fromCur || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
  const to = String(toCur || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
  if (from === to) return to === 'JPY' ? Math.round(val) : Math.round(val * 100) / 100;
  const r = normalizeRate(rate);
  if (from === 'CNY' && to === 'JPY') return Math.round(val * r);
  return Math.round((val / r) * 100) / 100;
}

// Always returns the historical locked-rate value stored on the entry.
export function entryAmountIn(entry, displayCur, fallbackRate = DEFAULT_FX_RATE) {
  if (!entry) return 0;
  const target = String(displayCur || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
  if (target === 'JPY') {
    const jpy = Number(entry.amountJpy);
    if (Number.isFinite(jpy) && jpy > 0) return Math.round(jpy);
    return convertCurrency(entry.amount, entry.currency, 'JPY', entry.rateCnyToJpy || fallbackRate);
  }
  const cny = Number(entry.amountCny);
  if (Number.isFinite(cny) && cny > 0) return Math.round(cny * 100) / 100;
  return convertCurrency(entry.amount, entry.currency, 'CNY', entry.rateCnyToJpy || fallbackRate);
}

const jpyFmt = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
const cnyFmt = new Intl.NumberFormat('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });

export function fmtAmtNum(val, currency = 'JPY') {
  const n = Number(val) || 0;
  return String(currency).toUpperCase() === 'CNY'
    ? cnyFmt.format(Math.round(n * 100) / 100)
    : jpyFmt.format(Math.round(n));
}

export function fmtAmt(val, currency = 'JPY') {
  const n = Number(val) || 0;
  const sign = n < 0 ? '-' : '';
  return `${sign}¥${fmtAmtNum(Math.abs(n), currency)}`;
}

export function fmtAmtCode(val, currency = 'JPY') {
  const cur = String(currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
  const n = Number(val) || 0;
  const sign = n < 0 ? '-' : '';
  return `${sign}${fmtAmtNum(Math.abs(n), cur)} ${cur}`;
}

const BUILTIN_ACCOUNT_ALIASES = [
  { key: '微信', aliases: ['微信', 'wechat', 'wx'] },
  { key: '中信银行卡', aliases: ['中信银行卡', '中信银行', '中信', 'citic'] },
  { key: 'paypay', aliases: ['paypay', 'pp'] },
  { key: '日元现金', aliases: ['日元现金', '现金', 'cash'] },
  { key: 'manaca card', aliases: ['manaca card', 'manaca', '交通卡'] },
];

function escapeRegExp(s) {
  return String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function accountAliases(acc) {
  if (!acc || !acc.name) return [];
  const rawName = String(acc.name).trim();
  const lowerName = rawName.toLowerCase();
  const set = new Set([rawName]);
  const noSpace = rawName.replace(/\s+/g, '');
  if (noSpace && noSpace !== rawName) set.add(noSpace);
  for (const row of BUILTIN_ACCOUNT_ALIASES) {
    if (lowerName === row.key || lowerName.includes(row.key)) {
      for (const a of row.aliases) set.add(a);
    }
  }
  return [...set].filter(Boolean);
}

export function matchAccountInText(text, accounts = []) {
  const src = String(text || '');
  const accList = Array.isArray(accounts) ? accounts : [];
  if (!src.trim() || !accList.length) {
    return { account: null, matchedText: '', rest: src };
  }

  const candidates = [];
  for (const acc of accList) {
    for (const alias of accountAliases(acc)) {
      candidates.push({ account: acc, alias });
    }
  }
  candidates.sort((a, b) => b.alias.length - a.alias.length);

  for (const cand of candidates) {
    const isAscii = /^[a-z0-9\s]+$/i.test(cand.alias);
    const escaped = escapeRegExp(cand.alias);
    const re = isAscii
      ? new RegExp(`(^|[^a-z0-9])(${escaped})(?=$|[^a-z0-9])`, 'i')
      : new RegExp(`(${escaped})`, 'i');
    const m = src.match(re);
    if (m) {
      const matchedText = isAscii ? m[2] : m[1];
      const idx = m.index + (isAscii ? m[1].length : 0);
      const rest = `${src.slice(0, idx)} ${src.slice(idx + matchedText.length)}`
        .replace(/\s+/g, ' ')
        .trim();
      return { account: cand.account, matchedText, rest };
    }
  }
  return { account: null, matchedText: '', rest: src };
}

export function parseExpenseQuickText(raw, defaultDate = ymd(new Date()), defaultCurrency = 'JPY', accounts = []) {
  const text0 = String(raw || '').trim();
  if (!text0) return { ok: false, error: '请输入金额和内容' };

  let rest = text0;
  let date = defaultDate;

  // Relative or explicit short date
  if (/昨天/.test(rest)) {
    date = ymd(addDays(new Date(), -1));
    rest = rest.replace(/昨天/g, ' ');
  } else if (/前天/.test(rest)) {
    date = ymd(addDays(new Date(), -2));
    rest = rest.replace(/前天/g, ' ');
  } else {
    const mdMatch = rest.match(/(?:^|\s)(\d{1,2})[\/\-](\d{1,2})(?=\s|$)/);
    if (mdMatch) {
      const m = Number(mdMatch[1]);
      const d = Number(mdMatch[2]);
      if (m >= 1 && m <= 12 && d >= 1 && d <= 31) {
        const y = new Date().getFullYear();
        date = `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
        rest = rest.replace(mdMatch[0], ' ');
      }
    }
  }

  let flow = /^\s*\+/.test(rest) ? 'in' : 'out';
  rest = rest.replace(/^\s*\+\s*/, '');

  // Match explicit account name / shorthand BEFORE currency keyword extraction
  // so e.g. "拉面 1000 日元现金" matches 日元现金 as the account.
  const accMatch = matchAccountInText(rest, accounts);
  const matchedAccount = accMatch.account;
  rest = accMatch.rest;

  const lower = rest.toLowerCase();
  if (flow !== 'in' && INCOME_CATEGORY.aliases.some((kw) => lower.includes(kw))) {
    flow = 'in';
  }

  const hasExplicitJpy = /(jpy|日元|日币|日圆|yen|円)/i.test(rest);
  const hasExplicitCny = /(cny|rmb|人民币|元|块)/i.test(rest);
  let currency = String(defaultCurrency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
  if (hasExplicitJpy) {
    currency = 'JPY';
  } else if (hasExplicitCny) {
    currency = 'CNY';
  } else if (matchedAccount && matchedAccount.currency) {
    currency = String(matchedAccount.currency).toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
  }

  // Extract amount (supports commas & optional decimal)
  const numMatch = rest.match(/(\d[\d,]*(?:\.\d{1,2})?)/);
  if (!numMatch) {
    return { ok: false, error: '未识别到金额，如「拉面 1000 日元现金」或「打车 35cny」' };
  }
  const rawAmt = Number(numMatch[1].replace(/,/g, ''));
  if (!Number.isFinite(rawAmt) || rawAmt <= 0) {
    return { ok: false, error: '金额必须大于 0' };
  }
  const amount = currency === 'JPY' ? Math.round(rawAmt) : Math.round(rawAmt * 100) / 100;

  // Remove the matched amount + currency suffix to build a clean note
  let notePart = rest
    .replace(numMatch[0], ' ')
    .replace(/(jpy|cny|rmb|日元|日币|日圆|人民币|yen|円|元|块)/gi, ' ')
    .replace(/[¥￥]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  let category = flow === 'in' ? '收入' : '其他';
  if (flow === 'out') {
    const searchLower = rest.toLowerCase();
    for (const cat of EXPENSE_CATEGORIES) {
      if (cat.id === '其他') continue;
      if (cat.aliases.some((alias) => searchLower.includes(alias.toLowerCase()))) {
        category = cat.id;
        break;
      }
    }
  }

  if (notePart === category) notePart = '';

  return {
    ok: true,
    item: {
      flow,
      amount,
      currency,
      category,
      note: notePart,
      date,
      accountId: matchedAccount ? String(matchedAccount.id || '') : '',
      accountName: matchedAccount ? String(matchedAccount.name || '') : '',
    },
  };
}

export function getMonthInfo(monthOffset = 0, now = new Date()) {
  const safeOff = Math.min(0, Math.trunc(Number(monthOffset) || 0));
  const d = new Date(now.getFullYear(), now.getMonth() + safeOff, 1);
  const year = d.getFullYear();
  const month = d.getMonth() + 1;
  const monthKey = `${year}-${String(month).padStart(2, '0')}`;
  const daysInMonth = new Date(year, month, 0).getDate();
  const elapsedDays = safeOff === 0 ? Math.max(1, now.getDate()) : daysInMonth;
  const label = safeOff === 0 ? '本月' : safeOff === -1 ? '上月' : `${year}年${month}月`;
  return { offset: safeOff, year, month, monthKey, daysInMonth, elapsedDays, label, isCurrent: safeOff === 0 };
}

export function computeMoneySummary(
  expenses,
  budgets,
  monthOffset = 0,
  displayCurrency = 'JPY',
  fxRate = DEFAULT_FX_RATE,
  now = new Date(),
) {
  const info = getMonthInfo(monthOffset, now);
  const list = Array.isArray(expenses) ? expenses : [];
  const rate = normalizeRate(fxRate);

  let monthOut = 0;
  let monthIn = 0;
  let totalIn = 0;
  let totalOut = 0;
  const catSpent = new Map();
  const dayOutMap = new Map();
  const dayInMap = new Map();
  const monthEntries = [];

  for (const e of list) {
    if (!e || !Number(e.amount)) continue;
    const val = entryAmountIn(e, displayCurrency, rate);
    const isIn = e.flow === 'in';
    if (isIn) totalIn += val;
    else totalOut += val;

    const dKey = String(e.date || '').slice(0, 10);
    if (dKey.slice(0, 7) !== info.monthKey) continue;
    monthEntries.push(e);

    if (isIn) {
      monthIn += val;
      dayInMap.set(dKey, (dayInMap.get(dKey) || 0) + val);
    } else {
      monthOut += val;
      const meta = moneyCategoryMeta(e.category, 'out');
      catSpent.set(meta.id, (catSpent.get(meta.id) || 0) + val);
      dayOutMap.set(dKey, (dayOutMap.get(dKey) || 0) + val);
    }
  }

  monthEntries.sort((a, b) => `${b.date}|${b.timestamp || ''}`.localeCompare(`${a.date}|${a.timestamp || ''}`));

  const roundCur = (v) => (displayCurrency === 'CNY' ? Math.round(v * 100) / 100 : Math.round(v));
  monthOut = roundCur(monthOut);
  monthIn = roundCur(monthIn);
  totalIn = roundCur(totalIn);
  totalOut = roundCur(totalOut);
  const monthNet = roundCur(monthIn - monthOut);
  // Days without any logged expense are unknown, not zero, so they do not dilute the average.
  const spendDays = dayOutMap.size;
  const avgDailyOut = spendDays ? roundCur(monthOut / spendDays) : 0;
  const totalBalance = roundCur(totalIn - totalOut);

  const budgetList = Array.isArray(budgets) ? budgets : [];
  const budgetByCat = new Map();
  let rawTotalBudget = null;
  for (const b of budgetList) {
    if (!b || !b.category || !(Number(b.amount) > 0)) continue;
    const key = String(b.category).trim().toLowerCase();
    if (key === 'total' || key === '总预算') {
      rawTotalBudget = b;
    } else {
      budgetByCat.set(String(b.category).trim(), b);
    }
  }

  const totalBudgetAmt = rawTotalBudget
    ? convertCurrency(rawTotalBudget.amount, rawTotalBudget.currency, displayCurrency, rate)
    : 0;
  const totalBudget = rawTotalBudget && totalBudgetAmt > 0
    ? {
        id: rawTotalBudget.id,
        raw: rawTotalBudget,
        limit: totalBudgetAmt,
        spent: monthOut,
        remaining: roundCur(totalBudgetAmt - monthOut),
        pct: Math.round((monthOut / totalBudgetAmt) * 100),
        over: monthOut > totalBudgetAmt,
      }
    : null;

  const categories = EXPENSE_CATEGORIES.map((c) => {
    const spent = roundCur(catSpent.get(c.id) || 0);
    const rawB = budgetByCat.get(c.id) || null;
    const limit = rawB ? convertCurrency(rawB.amount, rawB.currency, displayCurrency, rate) : 0;
    return {
      ...c,
      spent,
      sharePct: monthOut > 0 ? Math.round((spent / monthOut) * 1000) / 10 : 0,
      budgetRaw: rawB,
      budgetLimit: limit,
      budgetPct: limit > 0 ? Math.round((spent / limit) * 100) : 0,
      budgetRemaining: limit > 0 ? roundCur(limit - spent) : 0,
      over: limit > 0 && spent > limit,
    };
  });

  const dailySeries = [];
  for (let day = 1; day <= info.elapsedDays; day++) {
    const dStr = `${info.monthKey}-${String(day).padStart(2, '0')}`;
    dailySeries.push({
      date: dStr,
      day,
      out: roundCur(dayOutMap.get(dStr) || 0),
      in: roundCur(dayInMap.get(dStr) || 0),
    });
  }

  return {
    info,
    displayCurrency,
    rate,
    monthOut,
    monthIn,
    monthNet,
    spendDays,
    avgDailyOut,
    totalIn,
    totalOut,
    totalBalance,
    totalBudget,
    categories,
    dailySeries,
    monthEntries,
  };
}

export function computeAccountsSummary(accounts, expenses, displayCurrency = 'JPY', fxRate = DEFAULT_FX_RATE) {
  const cur = String(displayCurrency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
  const otherCur = cur === 'JPY' ? 'CNY' : 'JPY';
  const rate = normalizeRate(fxRate);
  const roundCur = (v, c) => (c === 'CNY' ? Math.round(v * 100) / 100 : Math.round(v));

  let totalAccounts = 0;
  let totalAccountsOther = 0;
  let latestUpdatedMs = 0;
  let latestUpdatedAt = '';

  const items = (Array.isArray(accounts) ? accounts : [])
    .filter((a) => a && a.name && Number.isFinite(Number(a.balance)))
    .map((a) => {
      const bal = Number(a.balance);
      const aCur = String(a.currency || 'JPY').toUpperCase() === 'CNY' ? 'CNY' : 'JPY';
      const displayValue = convertCurrency(bal, aCur, cur, rate);
      const otherValue = convertCurrency(bal, aCur, otherCur, rate);
      totalAccounts += displayValue;
      totalAccountsOther += otherValue;

      const ms = a.updatedAt ? Date.parse(a.updatedAt) : NaN;
      if (Number.isFinite(ms) && ms > latestUpdatedMs) {
        latestUpdatedMs = ms;
        latestUpdatedAt = String(a.updatedAt);
      }

      return {
        ...a,
        currency: aCur,
        displayValue,
        otherValue,
        otherCur,
      };
    });

  totalAccounts = roundCur(totalAccounts, cur);
  totalAccountsOther = roundCur(totalAccountsOther, otherCur);

  let netSinceCheck = 0;
  if (latestUpdatedMs > 0) {
    const latestDateYmd = latestUpdatedAt.slice(0, 10);
    for (const e of Array.isArray(expenses) ? expenses : []) {
      if (!e || !(Number(e.amount) > 0) || e.accountId) continue;
      const eMs = e.timestamp ? Date.parse(e.timestamp) : NaN;
      const isAfter = Number.isFinite(eMs)
        ? eMs > latestUpdatedMs
        : Boolean(e.date && latestDateYmd && e.date > latestDateYmd);
      if (!isAfter) continue;
      const val = entryAmountIn(e, cur, rate);
      netSinceCheck += e.flow === 'in' ? val : -val;
    }
  }
  netSinceCheck = roundCur(netSinceCheck, cur);
  const estimatedBalance = roundCur(totalAccounts + netSinceCheck, cur);

  return {
    items,
    totalAccounts,
    totalAccountsOther,
    otherCur,
    latestUpdatedAt,
    netSinceCheck,
    estimatedBalance,
    hasPostCheckActivity: netSinceCheck !== 0,
  };
}

// ---------- Pure SVG Money Charts ----------

const SVG_NS = 'http://www.w3.org/2000/svg';

function svgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== null && v !== undefined) el.setAttribute(k, String(v));
  }
  return el;
}

function polarToCartesian(r, angle) {
  return [r * Math.cos(angle), r * Math.sin(angle)];
}

function describeDonutArc(rInner, rOuter, startAngle, endAngle) {
  const sweep = endAngle - startAngle;
  if (sweep >= Math.PI * 1.999) {
    const mid = startAngle + Math.PI;
    return describeDonutArc(rInner, rOuter, startAngle, mid) + ' ' + describeDonutArc(rInner, rOuter, mid, endAngle);
  }
  const large = sweep > Math.PI ? 1 : 0;
  const [x0, y0] = polarToCartesian(rOuter, startAngle);
  const [x1, y1] = polarToCartesian(rOuter, endAngle);
  const [x2, y2] = polarToCartesian(rInner, endAngle);
  const [x3, y3] = polarToCartesian(rInner, startAngle);
  return [
    `M ${x0.toFixed(2)} ${y0.toFixed(2)}`,
    `A ${rOuter} ${rOuter} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`,
    `L ${x2.toFixed(2)} ${y2.toFixed(2)}`,
    `A ${rInner} ${rInner} 0 ${large} 0 ${x3.toFixed(2)} ${y3.toFixed(2)}`,
    'Z',
  ].join(' ');
}

function positionTip(tip, container, clientX, clientY, isTouch) {
  const rect = container.getBoundingClientRect();
  const relX = clientX - rect.left;
  const relY = clientY - rect.top;
  const maxW = Math.max(40, container.clientWidth - 190);
  tip.style.left = `${Math.max(4, Math.min(relX - 40, maxW))}px`;
  tip.style.top = `${Math.max(4, relY - (isTouch ? 68 : 38))}px`;
}

export function renderMoneyDonut(container, { categories, monthOut, displayCurrency, monthLabel }) {
  container.replaceChildren();
  const active = categories.filter((c) => c.spent > 0);

  const fig = document.createElement('figure');
  fig.className = 'donut-fig';
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  let hideTimer = 0;

  const svg = svgEl('svg', {
    class: 'donut-svg',
    viewBox: '-100 -100 200 200',
    role: 'img',
    'aria-label': `${monthLabel}消费分类占比`,
  });

  if (!active.length || monthOut <= 0) {
    svg.appendChild(svgEl('path', {
      d: describeDonutArc(66, 94, -Math.PI / 2, Math.PI * 1.5),
      class: 'donut-slice ring-left',
    }));
  } else {
    const padAngle = active.length > 1 ? 0.022 : 0;
    let angle = -Math.PI / 2;
    for (const c of active) {
      const rawSweep = (c.spent / monthOut) * Math.PI * 2;
      const start = angle + padAngle / 2;
      const end = angle + rawSweep - padAngle / 2;
      angle += rawSweep;
      if (end <= start) continue;

      const path = svgEl('path', {
        d: describeDonutArc(66, 94, start, end),
        class: 'donut-slice',
      });
      path.style.fill = c.color;
      const tipText = `${c.emoji} ${c.label} · ${fmtAmt(c.spent, displayCurrency)} · ${c.sharePct}%`;
      const showTip = (ev) => {
        clearTimeout(hideTimer);
        tip.textContent = tipText;
        tip.hidden = false;
        positionTip(tip, fig, ev.clientX, ev.clientY, ev.pointerType !== 'mouse');
        if (ev.pointerType !== 'mouse') {
          hideTimer = setTimeout(() => { tip.hidden = true; }, 3500);
        }
      };
      path.addEventListener('pointerenter', showTip);
      path.addEventListener('pointerdown', showTip);
      path.addEventListener('pointerleave', (ev) => {
        if (ev.pointerType === 'mouse') tip.hidden = true;
      });
      svg.appendChild(path);

      if (end - start > 0.34) {
        const [ex, ey] = polarToCartesian(80, (start + end) / 2);
        const emo = svgEl('text', { class: 'donut-emo', x: ex.toFixed(1), y: ey.toFixed(1) });
        emo.textContent = c.emoji;
        svg.appendChild(emo);
      }
    }
  }

  const labelTop = svgEl('text', { class: 'donut-sm', y: -22 });
  labelTop.textContent = `${monthLabel}支出`;
  const labelBig = svgEl('text', { class: 'donut-big money-donut-val', y: 4 });
  labelBig.textContent = fmtAmt(monthOut, displayCurrency);
  svg.append(labelTop, labelBig);

  svg.addEventListener('click', (ev) => {
    if (ev.target === svg) tip.hidden = true;
  });

  fig.append(svg, tip);
  container.appendChild(fig);
}

export function renderMoneyDailyBar(container, { dailySeries, displayCurrency }) {
  container.replaceChildren();
  const wrap = document.createElement('div');
  wrap.className = 'chart-wrap';
  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  let hideTimer = 0;

  const w = Math.max(240, Math.round(container.clientWidth || 300));
  const h = 112;
  const padL = 6;
  const padR = 6;
  const padT = 10;
  const padB = 20;
  const plotW = w - padL - padR;
  const plotH = h - padT - padB;
  const n = Math.max(1, dailySeries.length);
  const maxVal = Math.max(1, ...dailySeries.map((d) => d.out));
  const step = plotW / n;
  const barW = Math.max(3, Math.min(12, step * 0.68));

  const svg = svgEl('svg', {
    class: 'chart-svg',
    viewBox: `0 0 ${w} ${h}`,
    role: 'img',
    'aria-label': '每日支出柱状图',
  });

  svg.appendChild(svgEl('line', {
    class: 'chart-axis',
    x1: padL,
    y1: padT + plotH,
    x2: w - padR,
    y2: padT + plotH,
  }));

  dailySeries.forEach((d, idx) => {
    const cx = padL + idx * step + step / 2;
    const barH = d.out > 0 ? Math.max(3, (d.out / maxVal) * plotH) : 2;
    const rect = svgEl('rect', {
      class: d.out > 0 ? 'money-bar' : 'money-bar empty',
      x: (cx - barW / 2).toFixed(1),
      y: (padT + plotH - barH).toFixed(1),
      width: barW.toFixed(1),
      height: barH.toFixed(1),
      rx: 2,
    });
    const showTip = (ev) => {
      clearTimeout(hideTimer);
      tip.textContent = `${d.date.slice(5)} · 支出 ${fmtAmt(d.out, displayCurrency)}${d.in > 0 ? ` · 收入 ${fmtAmt(d.in, displayCurrency)}` : ''}`;
      tip.hidden = false;
      positionTip(tip, wrap, ev.clientX, ev.clientY, ev.pointerType !== 'mouse');
      if (ev.pointerType !== 'mouse') {
        hideTimer = setTimeout(() => { tip.hidden = true; }, 3500);
      }
    };
    rect.addEventListener('pointerenter', showTip);
    rect.addEventListener('pointerdown', showTip);
    rect.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType === 'mouse') tip.hidden = true;
    });
    svg.appendChild(rect);

    if (d.day === 1 || d.day % 5 === 0 || idx === n - 1) {
      const lbl = svgEl('text', { class: 'chart-xlabel', x: cx.toFixed(1), y: h - 5 });
      lbl.textContent = String(d.day);
      svg.appendChild(lbl);
    }
  });

  wrap.append(svg, tip);
  container.appendChild(wrap);
}
