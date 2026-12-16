import { addDays, formatLocalIso, ymd } from './presets.js';

function isoAt(dayDate, hour, minute = 0) {
  const d = new Date(dayDate.getFullYear(), dayDate.getMonth(), dayDate.getDate(), hour, minute, 0);
  return formatLocalIso(d);
}

function isoOffsetMinutes(deltaMin) {
  return formatLocalIso(new Date(Date.now() + deltaMin * 60000));
}

export function createMockSnapshot(now = new Date()) {
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const d0 = today;
  const d1 = addDays(today, -1);
  const d2 = addDays(today, -2);
  const d3 = addDays(today, -3);
  const d4 = addDays(today, -4);
  const d5 = addDays(today, -5);
  const d6 = addDays(today, -6);

  const time_days = [
    // Today
    { date: ymd(d0), timestamp: isoAt(d0, 7, 30), activity: 'Sleep', minutes: 420, source: 'Demo', note: '' },
    { date: ymd(d0), timestamp: isoAt(d0, 8, 15), activity: 'Shower', minutes: 25, source: 'Demo', note: '' },
    { date: ymd(d0), timestamp: isoAt(d0, 8, 45), activity: 'Food', minutes: 30, source: 'Demo', note: '早餐' },
    { date: ymd(d0), timestamp: isoAt(d0, 9, 20), activity: 'Commute', minutes: 25, source: 'Demo', note: '' },
    { date: ymd(d0), timestamp: isoAt(d0, 11, 30), activity: 'Research', minutes: 120, source: 'Demo', note: 'Rn222 data check' },
    { date: ymd(d0), timestamp: isoAt(d0, 12, 30), activity: 'Scrolling', minutes: 20, source: 'Demo', note: '' },

    // Yesterday (-1d)
    { date: ymd(d1), timestamp: isoAt(d1, 8, 0), activity: 'Sleep', minutes: 480, source: 'Demo', note: '' },
    { date: ymd(d1), timestamp: isoAt(d1, 11, 0), activity: 'Research', minutes: 150, source: 'Demo', note: '' },
    { date: ymd(d1), timestamp: isoAt(d1, 13, 30), activity: 'Food', minutes: 45, source: 'Demo', note: '' },
    { date: ymd(d1), timestamp: isoAt(d1, 16, 0), activity: 'Study', minutes: 90, source: 'Demo', note: '' },
    { date: ymd(d1), timestamp: isoAt(d1, 18, 30), activity: 'Walking', minutes: 30, source: 'Demo', note: '' },
    { date: ymd(d1), timestamp: isoAt(d1, 21, 0), activity: 'DJing', minutes: 60, source: 'Demo', note: 'Set prep' },
    { date: ymd(d1), timestamp: isoAt(d1, 22, 30), activity: 'Scrolling', minutes: 45, source: 'Demo', note: '' },

    // -2d
    { date: ymd(d2), timestamp: isoAt(d2, 8, 0), activity: 'Sleep', minutes: 420, source: 'Demo', note: '' },
    { date: ymd(d2), timestamp: isoAt(d2, 12, 0), activity: 'Research', minutes: 180, source: 'Demo', note: '' },
    { date: ymd(d2), timestamp: isoAt(d2, 15, 0), activity: 'Maimai', minutes: 90, source: 'Demo', note: '' },
    { date: ymd(d2), timestamp: isoAt(d2, 18, 0), activity: 'Food', minutes: 60, source: 'Demo', note: '' },
    { date: ymd(d2), timestamp: isoAt(d2, 20, 30), activity: 'Gaming', minutes: 90, source: 'Demo', note: '' },
    { date: ymd(d2), timestamp: isoAt(d2, 22, 0), activity: 'Scrolling', minutes: 50, source: 'Demo', note: '' },

    // -3d
    { date: ymd(d3), timestamp: isoAt(d3, 7, 45), activity: 'Sleep', minutes: 450, source: 'Demo', note: '' },
    { date: ymd(d3), timestamp: isoAt(d3, 12, 30), activity: 'Research', minutes: 180, source: 'Demo', note: '' },
    { date: ymd(d3), timestamp: isoAt(d3, 15, 30), activity: 'Learning', minutes: 60, source: 'Demo', note: '' },
    { date: ymd(d3), timestamp: isoAt(d3, 19, 0), activity: 'Chatting', minutes: 60, source: 'Demo', note: '' },
    { date: ymd(d3), timestamp: isoAt(d3, 21, 0), activity: 'Watching', minutes: 60, source: 'Demo', note: '' },
    { date: ymd(d3), timestamp: isoAt(d3, 22, 30), activity: 'Scrolling', minutes: 45, source: 'Demo', note: '' },

    // -4d
    { date: ymd(d4), timestamp: isoAt(d4, 8, 10), activity: 'Sleep', minutes: 420, source: 'Demo', note: '' },
    { date: ymd(d4), timestamp: isoAt(d4, 13, 0), activity: 'Study', minutes: 120, source: 'Demo', note: '' },
    { date: ymd(d4), timestamp: isoAt(d4, 16, 0), activity: 'Research', minutes: 120, source: 'Demo', note: '' },
    { date: ymd(d4), timestamp: isoAt(d4, 20, 0), activity: 'DJing', minutes: 75, source: 'Demo', note: '' },
    { date: ymd(d4), timestamp: isoAt(d4, 22, 0), activity: 'Scrolling', minutes: 75, source: 'Demo', note: '' },

    // -5d
    { date: ymd(d5), timestamp: isoAt(d5, 8, 0), activity: 'Sleep', minutes: 450, source: 'Demo', note: '' },
    { date: ymd(d5), timestamp: isoAt(d5, 11, 30), activity: 'Research', minutes: 180, source: 'Demo', note: '' },
    { date: ymd(d5), timestamp: isoAt(d5, 14, 0), activity: 'Travel', minutes: 95, source: 'Demo', note: '新幹線' },
    { date: ymd(d5), timestamp: isoAt(d5, 17, 0), activity: 'Dating', minutes: 90, source: 'Demo', note: '' },
    { date: ymd(d5), timestamp: isoAt(d5, 22, 0), activity: 'Shower', minutes: 30, source: 'Demo', note: '' },

    // -6d
    { date: ymd(d6), timestamp: isoAt(d6, 8, 30), activity: 'Sleep', minutes: 420, source: 'Demo', note: '' },
    { date: ymd(d6), timestamp: isoAt(d6, 12, 0), activity: 'Research', minutes: 180, source: 'Demo', note: '' },
    { date: ymd(d6), timestamp: isoAt(d6, 15, 0), activity: 'Chores', minutes: 45, source: 'Demo', note: '' },
    { date: ymd(d6), timestamp: isoAt(d6, 19, 30), activity: 'Walking', minutes: 30, source: 'Demo', note: '' },
    { date: ymd(d6), timestamp: isoAt(d6, 21, 0), activity: 'Watching', minutes: 60, source: 'Demo', note: '' },
  ];

  // Fill days -7..-29 so 14-day trend, Last Week, 30-day analytics & heatmap render richly
  for (let offset = -7; offset >= -29; offset--) {
    const day = addDays(today, offset);
    const dStr = ymd(day);
    time_days.push(
      { date: dStr, timestamp: isoAt(day, 8, 0), activity: 'Sleep', minutes: offset % 3 === 0 ? 450 : 420, source: 'Demo', note: '' },
      { date: dStr, timestamp: isoAt(day, 11, 30), activity: 'Research', minutes: offset % 2 === 0 ? 180 : 120, source: 'Demo', note: '' },
      { date: dStr, timestamp: isoAt(day, 15, 0), activity: offset % 4 === 0 ? 'Study' : 'Food', minutes: offset % 4 === 0 ? 90 : 45, source: 'Demo', note: '' },
    );
    if (offset % 3 === 0) {
      time_days.push({ date: dStr, timestamp: isoAt(day, 20, 0), activity: 'DJing', minutes: 60, source: 'Demo', note: '' });
    }
    if (offset % 5 === 0) {
      time_days.push({ date: dStr, timestamp: isoAt(day, 18, 0), activity: 'Commute', minutes: 40, source: 'Demo', note: '' });
    }
  }

  const since7 = ymd(d6);
  const time_goals = [
    { id: 'demo_g1', activity: 'Research', period: 'day', kind: 'min', minutes: 180, since: since7 },
    { id: 'demo_g2', activity: 'Sleep', period: 'day', kind: 'min', minutes: 420, since: since7 },
    { id: 'demo_g3', activity: 'Scrolling', period: 'day', kind: 'max', minutes: 60, since: since7 },
    { id: 'demo_g4', activity: 'DJing', period: 'week', kind: 'min', minutes: 120, since: since7 },
  ];

  const calendar_events = [
    {
      id: 'ev_1',
      title: 'Lab Weekly Group Meeting',
      start: isoAt(d0, 15, 0),
      end: isoAt(d0, 16, 30),
      allDay: false,
      cal: 'Outlook',
      location: 'Science Bldg 402',
    },
    {
      id: 'ev_2',
      title: 'DJ Set 练歌 & 曲库整理',
      start: isoAt(d0, 20, 30),
      end: isoAt(d0, 21, 30),
      allDay: false,
      cal: 'Google',
      location: '',
    },
    {
      id: 'ev_3',
      title: '1-on-1 with Advisor',
      start: isoAt(addDays(d0, 1), 10, 30),
      end: isoAt(addDays(d0, 1), 11, 30),
      allDay: false,
      cal: 'Outlook',
      location: 'Zoom',
    },
    {
      id: 'ev_4',
      title: '超市采购 & 取快递',
      start: isoAt(addDays(d0, 1), 18, 0),
      end: isoAt(addDays(d0, 1), 19, 0),
      allDay: false,
      cal: 'Google',
      location: '',
    },
    {
      id: 'ev_5',
      title: 'Rn222 Calibration Run',
      start: ymd(addDays(d0, 2)),
      end: ymd(addDays(d0, 3)),
      allDay: true,
      cal: 'Outlook',
      location: 'Detector Hall',
    },
    {
      id: 'ev_6',
      title: 'Maimai 约局',
      start: isoAt(addDays(d0, 4), 19, 0),
      end: isoAt(addDays(d0, 4), 21, 0),
      allDay: false,
      cal: 'Google',
      location: 'Game Center',
    },
  ];

  const routines = [
    { id: 'rt_1', title: '早起喝温水 + 看今日日程', activity: 'Food', defaultMinutes: 15, lastDoneDate: ymd(d0) },
    { id: 'rt_2', title: '上午 90 分钟深度科研', activity: 'Research', defaultMinutes: 90, lastDoneDate: ymd(d0) },
    { id: 'rt_3', title: '备份实验数据 & 同步记录', activity: 'Chores', defaultMinutes: 15, lastDoneDate: ymd(d1) },
    { id: 'rt_4', title: '睡前 15 分钟复盘与明日安排', activity: 'Learning', defaultMinutes: 15, lastDoneDate: '' },
  ];

  const todos = [
    {
      id: 'td_1',
      title: '检查 Rn222 SR3 光谱拟合脚本',
      dueDate: ymd(d0),
      dueTime: '17:00',
      activity: 'Research',
      done: false,
      calendarEventId: 'demo_cal_1',
      createdAt: isoAt(d0, 9, 0),
    },
    {
      id: 'td_2',
      title: '把 Workflow-PWA 部署到 GitHub Pages',
      dueDate: ymd(d0),
      dueTime: '21:00',
      activity: 'Learning',
      done: false,
      calendarEventId: '',
      createdAt: isoAt(d0, 10, 30),
    },
    {
      id: 'td_3',
      title: '整理周末 DJ Set Transition 曲目',
      dueDate: ymd(addDays(d0, 2)),
      dueTime: '',
      activity: 'DJing',
      done: false,
      calendarEventId: '',
      createdAt: isoAt(d1, 18, 0),
    },
    {
      id: 'td_4',
      title: '买机票 & 规划下个月出行行程',
      dueDate: ymd(addDays(d0, 3)),
      dueTime: '14:00',
      activity: 'Travel',
      done: false,
      calendarEventId: 'demo_cal_2',
      createdAt: isoAt(d1, 20, 0),
    },
    {
      id: 'td_5',
      title: '回复学校邮件确认下周汇报时间',
      dueDate: ymd(d0),
      dueTime: '',
      activity: 'Chores',
      done: true,
      calendarEventId: '',
      createdAt: isoAt(d1, 9, 0),
    },
  ];

  const snapIso = isoOffsetMinutes(-2);
  const ai_sessions = [
    {
      id: 'fe5b1daa',
      title: 'Workflow-PWA 4-Tab 移动端重构与定制',
      project: 'Workflow-PWA',
      agent: 'Gemini',
      model: 'gemini-4-neon',
      status: '进行中',
      parent: '',
      lastActive: isoOffsetMinutes(-1),
      stepsDone: 3,
      stepsTotal: 5,
      current: '升级 4-Tab 界面、自定义活动与日历提醒联动',
      lastDone: '扩展 backend/Code.gs 与多源收集器',
      next: '完成本地逻辑测试与端口预览验证',
      snapshotAt: snapIso,
    },
    {
      id: '2e249181',
      title: '个人工作流看板同步流水线',
      project: 'Workflow',
      agent: 'Claude',
      model: 'claude-opus-5-5',
      status: '进行中',
      parent: '',
      lastActive: isoOffsetMinutes(-4),
      stepsDone: 3,
      stepsTotal: 4,
      current: 'Syncing Claude + Antigravity sessions',
      lastDone: 'Updated LaunchAgent script',
      next: 'Verify Google Sheet ai_sessions tab',
      snapshotAt: snapIso,
    },
    {
      id: '35a3f73b',
      title: '刷新看板（AI 工作台 / 额度 / token 用量）',
      project: '无文件夹',
      agent: 'Claude',
      model: 'claude-haiku-5-5',
      status: '进行中',
      parent: '2e249181',
      lastActive: isoOffsetMinutes(-6),
      stepsDone: 4,
      stepsTotal: 6,
      current: 'Run collect_agents.py for fresh snapshot',
      lastDone: 'Read current quota via get_usage',
      next: 'Upload snapshot',
      snapshotAt: snapIso,
    },
    {
      id: '5c86d239',
      title: 'Rn222 Analysis',
      project: '2026-12_rn222-sr3',
      agent: 'Claude',
      model: 'claude-opus-5-5',
      status: '已完成',
      parent: '',
      lastActive: isoOffsetMinutes(-115),
      stepsDone: 5,
      stepsTotal: 5,
      current: '',
      lastDone: 'Log in notes.md and report',
      next: '',
      snapshotAt: snapIso,
    },
    {
      id: '9c03b814',
      title: 'DJ Set BPM & Key 整理脚本',
      project: 'music-tools',
      agent: 'Codex',
      model: 'gpt-5-codex',
      status: '已完成',
      parent: '',
      lastActive: isoOffsetMinutes(-1400),
      stepsDone: 3,
      stepsTotal: 3,
      current: '',
      lastDone: 'Exported Rekordbox XML playlist',
      next: '',
      snapshotAt: snapIso,
    },
  ];

  const seedUsage = [
    { offset: -13, model: 'claude-opus-5-5', input: 46829, output: 8685, cacheRead: 1655147 },
    { offset: -11, model: 'claude-opus-5-5', input: 392559, output: 164829, cacheRead: 31772415 },
    { offset: -10, model: 'claude-opus-5-5', input: 1829075, output: 309186, cacheRead: 110513080 },
    { offset: -8, model: 'claude-haiku-5-5', input: 63738, output: 8476, cacheRead: 277881 },
    { offset: -8, model: 'claude-opus-5-5', input: 3559435, output: 481199, cacheRead: 142006566 },
    { offset: -7, model: 'claude-opus-5-5', input: 1737735, output: 299320, cacheRead: 63411234 },
    { offset: -6, model: 'claude-haiku-5-5', input: 315149, output: 32379, cacheRead: 5315236 },
    { offset: -6, model: 'claude-opus-5-5', input: 7087019, output: 2311374, cacheRead: 333587414 },
    { offset: -5, model: 'claude-haiku-5-5', input: 225392, output: 10988, cacheRead: 4439279 },
    { offset: -5, model: 'claude-opus-5-5', input: 3922953, output: 1028987, cacheRead: 170631209 },
    { offset: -4, model: 'claude-opus-5-5', input: 498172, output: 113894, cacheRead: 18671527 },
    { offset: -3, model: 'claude-haiku-5-5', input: 85972, output: 7652, cacheRead: 180063 },
    { offset: -3, model: 'claude-opus-5-5', input: 1044498, output: 240678, cacheRead: 38964917 },
    { offset: 0, model: 'claude-haiku-5-5', input: 159934, output: 888, cacheRead: 157291 },
    { offset: 0, model: 'gemini-4-neon', input: 420000, output: 68500, cacheRead: 1200000 },
  ];

  const ai_usage = seedUsage.map((u) => ({
    date: ymd(addDays(today, u.offset)),
    model: u.model,
    input: u.input,
    output: u.output,
    cacheRead: u.cacheRead,
  }));

  const fxRate = 24.14;
  const monthStart = new Date(today.getFullYear(), today.getMonth(), 1);
  const dInMonth = (dayNum) => ymd(new Date(today.getFullYear(), today.getMonth(), Math.min(dayNum, today.getDate())));
  const mkExp = (id, dayDate, hr, flow, amount, currency, category, note, accountId = '', accountName = '') => {
    const amountJpy = currency === 'JPY' ? Math.round(amount) : Math.round(amount * fxRate);
    const amountCny = currency === 'CNY' ? Math.round(amount * 100) / 100 : Math.round((amount / fxRate) * 100) / 100;
    return {
      id,
      date: ymd(dayDate),
      timestamp: isoAt(dayDate, hr, 15),
      flow,
      amount,
      currency,
      rateCnyToJpy: fxRate,
      amountJpy,
      amountCny,
      category,
      note,
      source: 'Demo',
      accountId,
      accountName,
    };
  };

  const expenses = [
    mkExp('demo_e1', monthStart, 9, 'in', 180000, 'JPY', '收入', '本月生活费 / 奖学金', 'acc_paypay', 'PayPay'),
    mkExp('demo_e2', monthStart, 10, 'out', 68000, 'JPY', '房租', '月租 + 水电网', 'acc_paypay', 'PayPay'),
    mkExp('demo_e3', d0, 12, 'out', 1150, 'JPY', '餐饮', '学校食堂拉面', 'acc_jpy_cash', '日元现金'),
    mkExp('demo_e4', d1, 19, 'out', 48, 'CNY', '购物', '淘宝日用品', 'acc_wechat', '微信'),
    mkExp('demo_e5', d2, 16, 'out', 900, 'JPY', '娱乐', 'Maimai 投币', 'acc_jpy_cash', '日元现金'),
    mkExp('demo_e6', d3, 9, 'out', 640, 'JPY', '交通', '电车通勤往返', 'acc_manaca', 'Manaca Card'),
    mkExp('demo_e7', d4, 15, 'out', 580, 'JPY', '餐饮', '冰美式 + 三明治', 'acc_paypay', 'PayPay'),
    mkExp('demo_e8', d5, 14, 'out', 120, 'CNY', '其他', '云盘订阅 / 杂项', 'acc_citic', '中信银行卡'),
  ];
  void dInMonth;

  const budgets = [
    { id: 'demo_b_tot', category: 'total', amount: 150000, currency: 'JPY' },
    { id: 'demo_b_food', category: '餐饮', amount: 40000, currency: 'JPY' },
    { id: 'demo_b_rent', category: '房租', amount: 72000, currency: 'JPY' },
    { id: 'demo_b_joy', category: '娱乐', amount: 15000, currency: 'JPY' },
  ];

  const accUpdated = isoAt(d0, 8, 30);
  const accounts = [
    { id: 'acc_wechat', name: '微信', emoji: '💬', balance: 773.47, currency: 'CNY', updatedAt: accUpdated },
    { id: 'acc_citic', name: '中信银行卡', emoji: '🏦', balance: 171.12, currency: 'CNY', updatedAt: accUpdated },
    { id: 'acc_paypay', name: 'PayPay', emoji: '🅿️', balance: 10396, currency: 'JPY', updatedAt: accUpdated },
    { id: 'acc_jpy_cash', name: '日元现金', emoji: '💴', balance: 16000, currency: 'JPY', updatedAt: accUpdated },
    { id: 'acc_manaca', name: 'Manaca Card', emoji: '🚃', balance: 9718, currency: 'JPY', updatedAt: accUpdated },
  ];

  const ai_quota = [
    {
      id: 'q_claude_5h',
      provider: 'Claude',
      label: '5 小时额度',
      percentUsed: 24,
      used: null,
      limit: null,
      unit: 'percent',
      resetsAt: isoOffsetMinutes(185),
      snapshotAt: snapIso,
      note: 'Claude Pro · 演示样例',
    },
    {
      id: 'q_claude_week',
      provider: 'Claude',
      label: '每周额度（全部模型）',
      percentUsed: 38,
      used: null,
      limit: null,
      unit: 'percent',
      resetsAt: isoOffsetMinutes(60 * 54),
      snapshotAt: snapIso,
      note: 'Claude Duet 每日同步',
    },
    {
      id: 'q_gemini_agy',
      provider: 'Gemini',
      label: 'Antigravity Pro 额度',
      percentUsed: 32,
      used: null,
      limit: null,
      unit: 'percent',
      resetsAt: isoOffsetMinutes(210),
      snapshotAt: snapIso,
      note: 'Gemini + AI Credits',
    },
    {
      id: 'q_anthropic_api',
      provider: 'Anthropic',
      label: 'API 本月花费',
      percentUsed: 28,
      used: 14.0,
      limit: 50.0,
      unit: 'USD',
      resetsAt: '',
      snapshotAt: snapIso,
      note: 'Console API',
    },
  ];

  return {
    ok: true,
    time_days,
    time_goals,
    time_activities: [],
    ai_sessions,
    ai_usage,
    ai_quota,
    calendar_events,
    routines,
    todos,
    expenses,
    budgets,
    accounts,
    fx: { cnyToJpy: fxRate, updatedAt: formatLocalIso(now), source: 'demo' },
    serverTime: formatLocalIso(now),
  };
}
