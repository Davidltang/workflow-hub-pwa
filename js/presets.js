export const DEFAULT_CATEGORIES = [
  { id: 'life', label: 'Life', zh: '生活', color: '#3B82F6' },
  { id: 'work', label: 'Work', zh: '工作', color: '#F59E0B' },
  { id: 'joy', label: 'Joy', zh: '娱乐', color: '#F43F5E' },
  { id: 'travel', label: 'Travel', zh: '出行', color: '#10B981' },
];

export const DEFAULT_PRESETS = [
  // Work (yellow / amber / orange gradient)
  { name: 'Research', emoji: '🪐', color: '#F59E0B', category: 'work', aliases: ['科研', '研究', '做研究', '做实验'] },
  { name: 'Study', emoji: '📖', color: '#EAB308', category: 'work', aliases: ['学习', '自习', '复习', '读书'] },
  { name: 'Learning', emoji: '🚀', color: '#FB923C', category: 'work', aliases: ['学新东西', '进修'] },
  { name: 'Chores', emoji: '🧹', color: '#D97706', category: 'work', aliases: ['家务', '做家务', '打扫', '收拾', '洗衣服'] },
  { name: 'Ceremony', emoji: '🏅', color: '#FACC15', category: 'work', aliases: ['仪式', '典礼'] },

  // Life (blue gradient)
  { name: 'Sleep', emoji: '💤', color: '#3B82F6', category: 'life', aliases: ['睡觉', '午睡', '睡眠', '补觉', '小睡', '睡'] },
  { name: 'Food', emoji: '🍣', color: '#38BDF8', category: 'life', aliases: ['吃饭', '吃东西', '早饭', '午饭', '晚饭', '早餐', '午餐', '晚餐', '吃早饭', '吃午饭', '吃晚饭', '吃'] },
  { name: 'Shower', emoji: '🛁', color: '#6366F1', category: 'life', aliases: ['洗澡', '沐浴', '冲凉'] },

  // Joy (red/pink gradient + purple DJing)
  { name: 'DJing', emoji: '💿', color: '#9C88E0', category: 'joy', aliases: ['打碟', '搓碟', 'dj'] },
  { name: 'Maimai', emoji: '🥁', color: '#F43F5E', category: 'joy', aliases: ['舞萌', '打舞萌'] },
  { name: 'Gaming', emoji: '🎮', color: '#EF4444', category: 'joy', aliases: ['游戏', '打游戏', '玩游戏'] },
  { name: 'Watching', emoji: '📺', color: '#EC4899', category: 'joy', aliases: ['看剧', '追剧', '看视频', '看电影', '看片', '看番'] },
  { name: 'Chatting', emoji: '💬', color: '#F472B6', category: 'joy', aliases: ['聊天', '闲聊', '唠嗑'] },
  { name: 'Dating', emoji: '💕', color: '#FB7185', category: 'joy', aliases: ['约会'] },
  { name: 'Scrolling', emoji: '📱', color: '#DC2626', category: 'joy', aliases: ['刷手机', '玩手机', '刷视频', '刷抖音', '刷小红书', '刷b站'] },

  // Travel (green gradient)
  { name: 'Travel', emoji: '✈️', color: '#10B981', category: 'travel', aliases: ['旅行', '旅游', '坐飞机', '飞机', '出差', '飞行'] },
  { name: 'Commute', emoji: '🚗', color: '#22C55E', category: 'travel', aliases: ['通勤', '路上', '在路上', '坐车', '开车', '坐地铁', '坐电车'] },
  { name: 'Walking', emoji: '🚶', color: '#84CC16', category: 'travel', aliases: ['散步', '走路', '步行'] },
];

export const EMOJI_CHOICES = [
  '✨', '🎨', '🎵', '🎹', '📷', '✍️', '💻', '🧠',
  '📚', '🔬', '🏃', '🏋️', '🧘', '☕', '🍵', '🍷',
  '✈️', '🚄', '🚲', '🏕️', '🎬', '🎧', '🎮', '🛠️',
  '🌱', '🧩', '🛍️', '🧹', '💤', '🍽️', '💬', '⭐',
];

export const COLOR_SWATCHES = [
  '#F59E0B', '#EAB308', '#FB923C', '#D97706',
  '#3B82F6', '#38BDF8', '#6366F1', '#06B6D4',
  '#F43F5E', '#EF4444', '#EC4899', '#9C88E0',
  '#10B981', '#22C55E', '#84CC16', '#A855F7',
];

export const QUICK_DURATIONS = [
  { minutes: 15, label: '15 分' },
  { minutes: 30, label: '30 分' },
  { minutes: 45, label: '45 分' },
  { minutes: 60, label: '1 小时' },
  { minutes: 90, label: '1.5 小时' },
  { minutes: 120, label: '2 小时' },
];

export const EXTENDED_DURATIONS = [
  { minutes: 180, label: '3 小时' },
  { minutes: 240, label: '4 小时' },
  { minutes: 360, label: '6 小时' },
  { minutes: 420, label: '7 小时' },
  { minutes: 480, label: '8 小时' },
];

export const AGENT_COLORS = {
  Claude: '#D97757',
  DeepSeek: '#4D6BFE',
  Gemini: '#8AB4F8',
  Codex: '#10A37F',
  Anthropic: '#C084FC',
};

const EXTRA_PALETTE = [
  '#4EA8DE', '#52B788', '#F4A261', '#E76F51',
  '#B5838D', '#90BE6D', '#43AA8B', '#F9C74F',
];

let mergedCategories = DEFAULT_CATEGORIES.slice();
let mergedActivities = DEFAULT_PRESETS.map((p) => ({ ...p, custom: false }));
let aliasMap = new Map();
let categoryOrderMap = new Map();

function rebuildRegistries(customList = []) {
  const catMap = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, { ...c }]));
  const actMap = new Map(DEFAULT_PRESETS.map((p) => [p.name.toLowerCase(), { ...p, custom: false }]));

  for (const raw of Array.isArray(customList) ? customList : []) {
    if (!raw || !raw.name) continue;
    const name = String(raw.name).trim();
    const catId = String(raw.category || 'work').trim().toLowerCase() || 'work';
    if (!catMap.has(catId)) {
      const label = String(raw.categoryLabel || catId.charAt(0).toUpperCase() + catId.slice(1)).trim();
      catMap.set(catId, {
        id: catId,
        label,
        zh: label,
        color: String(raw.categoryColor || raw.color || '#A855F7').trim(),
      });
    }
    const aliases = Array.isArray(raw.aliases)
      ? raw.aliases
      : String(raw.aliases || '')
          .split(/[\s,，]+/)
          .map((s) => s.trim())
          .filter(Boolean);

    actMap.set(name.toLowerCase(), {
      id: String(raw.id || ''),
      name,
      emoji: String(raw.emoji || '✨').trim(),
      color: String(raw.color || catMap.get(catId).color).trim(),
      category: catId,
      aliases,
      custom: true,
    });
  }

  mergedCategories = [...catMap.values()];
  categoryOrderMap = new Map(mergedCategories.map((c, idx) => [c.id, idx]));
  mergedActivities = [...actMap.values()];
  aliasMap = new Map();
  for (const act of mergedActivities) {
    aliasMap.set(act.name.toLowerCase(), act);
    for (const a of act.aliases || []) {
      aliasMap.set(String(a).toLowerCase(), act);
    }
  }
}

rebuildRegistries([]);

export function setCustomActivities(customList) {
  rebuildRegistries(customList);
}

export function getAllCategories() {
  return mergedCategories;
}

export function getAllActivities() {
  return mergedActivities;
}

export function getActivitiesByCategory() {
  return mergedCategories.map((cat) => ({
    ...cat,
    activities: mergedActivities.filter((a) => a.category === cat.id),
  }));
}

export function getCategoryMeta(catId) {
  const id = String(catId || '').toLowerCase();
  return mergedCategories.find((c) => c.id === id) || { id: 'other', label: 'Other', zh: '其他', color: '#94A3B8' };
}

export function categoryOrderIndex(catId) {
  const idx = categoryOrderMap.get(String(catId || '').toLowerCase());
  return idx === undefined ? 999 : idx;
}

export function getActivityMeta(name) {
  return aliasMap.get(String(name || '').trim().toLowerCase()) || null;
}

export function getPreset(name) {
  return getActivityMeta(name);
}

export function canonicalActivity(name, extraNames = []) {
  const raw = String(name || '').trim();
  if (!raw) return '';
  const meta = getActivityMeta(raw);
  if (meta) return meta.name;
  const hit = extraNames.find((x) => x.toLowerCase() === raw.toLowerCase());
  return hit || raw;
}

export function activityCategory(name) {
  const meta = getActivityMeta(name);
  return meta ? meta.category : 'work';
}

export function activityColor(name) {
  const meta = getActivityMeta(name);
  if (meta) return meta.color;
  const s = String(name || '').toLowerCase();
  let h = 0;
  for (let i = 0; i < s.length; i++) {
    h = (h * 31 + s.charCodeAt(i)) >>> 0;
  }
  return EXTRA_PALETTE[h % EXTRA_PALETTE.length];
}

export function activityEmoji(name) {
  const meta = getActivityMeta(name);
  if (meta) return meta.emoji;
  const chars = [...String(name || '').trim()];
  return chars[0] ? chars[0].toUpperCase() : '•';
}

export function ymd(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function addDays(date, n) {
  const d = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  d.setDate(d.getDate() + n);
  return d;
}

export function formatLocalIso(date = new Date()) {
  const d = date instanceof Date ? date : new Date(date);
  const pad = (n) => String(n).padStart(2, '0');
  const off = -d.getTimezoneOffset();
  const sign = off >= 0 ? '+' : '-';
  const abs = Math.abs(off);
  const oh = pad(Math.floor(abs / 60));
  const om = pad(abs % 60);
  return `${ymd(d)}T${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}${sign}${oh}:${om}`;
}

export function combineDateAndTimeIso(dateStr, timeStr) {
  const dPart = /^\d{4}-\d{2}-\d{2}$/.test(String(dateStr || '')) ? dateStr : ymd(new Date());
  const tPart = /^\d{2}:\d{2}$/.test(String(timeStr || '')) ? timeStr : hm(formatLocalIso(new Date())) || '12:00';
  const dt = new Date(`${dPart}T${tPart}:00`);
  if (Number.isNaN(dt.getTime())) return formatLocalIso(new Date());
  return formatLocalIso(dt);
}

export function md(ymdStr) {
  const s = String(ymdStr || '');
  if (s.length < 10) return s;
  return `${Number(s.slice(5, 7))}/${Number(s.slice(8, 10))}`;
}

export function hm(isoStr) {
  if (!isoStr) return '';
  const d = new Date(isoStr);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function weekdayShort(date) {
  const names = ['日', '一', '二', '三', '四', '五', '六'];
  return `周${names[date.getDay()]}`;
}

export function dur(minutes) {
  const m = Math.round(Number(minutes) || 0);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h > 0) return r > 0 ? `${h}小时${r}分` : `${h}小时`;
  return `${r}分钟`;
}

export function sdur(minutes) {
  const m = Number(minutes) || 0;
  if (m < 60) return `${Math.round(m)}分钟`;
  return `${Math.round(m / 6) / 10}小时`;
}

export function ago(isoStr) {
  if (!isoStr) return '';
  const m = Math.round((Date.now() - new Date(isoStr).getTime()) / 60000);
  if (!Number.isFinite(m)) return '';
  if (m < 1) return '刚刚';
  if (m < 60) return `${m} 分钟前`;
  if (m < 1440) return `${Math.round(m / 60)} 小时前`;
  return `${Math.round(m / 1440)} 天前`;
}

export function until(isoStr) {
  if (!isoStr) return '';
  const diffMin = Math.round((new Date(isoStr).getTime() - Date.now()) / 60000);
  if (!Number.isFinite(diffMin)) return '';
  if (diffMin <= 0) return '已重置';
  if (diffMin < 60) return `${diffMin}分钟后重置`;
  if (diffMin < 1440) {
    const h = Math.floor(diffMin / 60);
    const m = diffMin % 60;
    return m > 0 ? `${h}小时${m}分后重置` : `${h}小时后重置`;
  }
  const d = Math.floor(diffMin / 1440);
  return `${d}天后重置`;
}

export function fmtTokens(n) {
  const v = Number(n) || 0;
  if (v >= 1e9) return `${(v / 1e9).toFixed(2).replace(/\.00$/, '')}B`;
  if (v >= 1e6) return `${(v / 1e6).toFixed(1).replace(/\.0$/, '')}M`;
  if (v >= 1e3) return `${(v / 1e3).toFixed(1).replace(/\.0$/, '')}K`;
  return String(Math.round(v));
}

export function agentColor(agent) {
  return AGENT_COLORS[agent] || 'var(--muted)';
}
