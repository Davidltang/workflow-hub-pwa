import { canonicalActivity, getAllActivities, ymd } from './presets.js';

const CN_DIGITS = { '零': 0, '〇': 0, '一': 1, '二': 2, '两': 2, '三': 3, '四': 4, '五': 5, '六': 6, '七': 7, '八': 8, '九': 9 };
const EN_WORDS = 'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|fifteen|twenty|thirty|forty-five|forty|fifty|sixty|ninety';
const EN_VALUES = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8,
  nine: 9, ten: 10, eleven: 11, twelve: 12, fifteen: 15, twenty: 20,
  thirty: 30, 'forty-five': 45, forty: 40, fifty: 50, sixty: 60, ninety: 90,
};

const RE_DUR = /(\d+(?:\.\d+)?|[零〇一二两三四五六七八九十百]+)?\s*(个)?\s*(半)?\s*(个)?\s*(小时|钟头|hours?|hrs?|h|分钟|分|minutes?|mins?|m|刻钟|刻)(?![a-z])\s*(半)?/gi;
const SPLIT2 = /\s+and\s+|和|还有|然后|另外|以及/i;

function cnNum(s) {
  if (/^\d/.test(s)) return parseFloat(s);
  let t = 0;
  let c = 0;
  for (const ch of s) {
    if (ch in CN_DIGITS) {
      c = CN_DIGITS[ch];
    } else if (ch === '十') {
      t += (c || 1) * 10;
      c = 0;
    } else if (ch === '百') {
      t += (c || 1) * 100;
      c = 0;
    }
  }
  return t + c;
}

function normEn(s) {
  return s
    .replace(/\b(?:an?|one)\s+hour\s+and\s+a\s+half\b/gi, '90 min')
    .replace(new RegExp(`\\b(\\d+(?:\\.\\d+)?|${EN_WORDS})\\s+and\\s+a\\s+half\\s+hours?\\b`, 'gi'), (_, n) => {
      const val = EN_VALUES[n.toLowerCase()] || parseFloat(n);
      return `${val + 0.5} h`;
    })
    .replace(/\b(?:half\s+an?\s+hour|a\s+half\s+hour|half\s+hour)\b/gi, '30 min')
    .replace(/\b(?:a\s+)?quarter\s+(?:of\s+an?\s+)?hour\b/gi, '15 min')
    .replace(/\ban?\s+hour\b/gi, '1 hour')
    .replace(new RegExp(`\\b(${EN_WORDS})(?=\\s*(?:hours?|hrs?|minutes?|mins?)\\b)`, 'gi'), (n) => String(EN_VALUES[n.toLowerCase()]));
}

function takeDur(s) {
  let total = 0;
  let n = 0;
  const rest = s.replace(RE_DUR, (all, num, _g1, h1, _g2, unit, h2) => {
    if (!num && !h1) return all;
    let v = num ? cnNum(num) : 0;
    if (h1 || h2) v += 0.5;
    const u = unit.toLowerCase();
    total += /^(小时|钟头|h)/.test(u) ? v * 60 : /^刻/.test(u) ? v * 15 : v;
    n += 1;
    return ' ';
  });
  return { total: Math.round(total), n, rest };
}

function takeBareMinutes(s) {
  const trail = s.match(/^(.*?\S)\s*(\d+(?:\.\d+)?)\s*$/);
  if (trail) {
    return { total: Math.round(parseFloat(trail[2])), n: 1, rest: trail[1] };
  }
  const lead = s.match(/^\s*(\d+(?:\.\d+)?)\s+(\S.*)$/);
  if (lead) {
    return { total: Math.round(parseFloat(lead[1])), n: 1, rest: lead[2] };
  }
  return { total: 0, n: 0, rest: s };
}

function countDur(s) {
  let n = 0;
  s.replace(RE_DUR, (all, num, _g1, h1) => {
    if (num || h1) n += 1;
    return all;
  });
  return n;
}

function clean(s) {
  let a = s
    .replace(/^\s*(帮我)?(记录|记)(一下)?\s*[:：]?/, '')
    .replace(/前天|昨天|昨日|今天|今日|今晚|刚才|刚刚|大概|大约|左右|差不多|一共|总共|花了|用了|做了|上午|下午|晚上|早上|中午|day\s+before\s+yesterday|yesterday|today|tonight/gi, ' ')
    .replace(/了(?!解)/g, '')
    .replace(/^\s*我/, '')
    .replace(/[，,。.;；:：、!！?？"“”'‘’()（）…]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/([\u4e00-\u9fff])\s+(?=[\u4e00-\u9fff])/g, '$1');

  let prev;
  do {
    prev = a;
    a = a
      .replace(/^(?:i|spent|spend|did|do|doing|log|add|record|for|of|on|about|around|just|then|and)\s+/i, '')
      .replace(/\s+(?:for|of|on|about|around|just|then|and)$/i, '')
      .trim();
  } while (a !== prev);

  return a.slice(0, 40);
}

export function parseQuickText(text, baseYmd = ymd(new Date()), extraNames = []) {
  const known = getAllActivities().map((a) => a.name).concat(extraNames);
  const items = [];
  const bad = [];
  const pieces = [];

  normEn(String(text || ''))
    .split(/[，,；;。\n]+|\.\s+/)
    .forEach((raw) => {
      const p = raw.trim();
      if (!p) return;
      if (countDur(p) > 1 && SPLIT2.test(p)) {
        p.split(SPLIT2).forEach((q) => {
          if (q.trim()) pieces.push(q.trim());
        });
      } else {
        pieces.push(p);
      }
    });

  let carry = 0;
  for (const p of pieces) {
    const off = /前天|day\s+before\s+yesterday/i.test(p)
      ? -2
      : /昨天|昨日|yesterday/i.test(p)
        ? -1
        : /今天|今日|today/i.test(p)
          ? 0
          : null;
    if (off !== null) carry = off;

    const d = new Date(`${baseYmd}T00:00:00`);
    d.setDate(d.getDate() + carry);

    let t = takeDur(p);
    if (t.n === 0) {
      t = takeBareMinutes(p);
    }
    const act = clean(t.rest);
    if (!t.n || t.total <= 0 || t.total > 1440 || !act) {
      bad.push(p);
      continue;
    }
    items.push({
      date: ymd(d),
      activity: canonicalActivity(act, known),
      minutes: t.total,
    });
  }

  return { items, bad };
}
