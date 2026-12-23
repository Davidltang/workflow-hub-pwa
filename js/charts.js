import { activityColor, activityEmoji, dur, fmtTokens, md, sdur } from './presets.js';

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

function niceMax(val) {
  if (val <= 0) return 1;
  const exp = Math.pow(10, Math.floor(Math.log10(val)));
  const f = val / exp;
  const nice = f <= 1 ? 1 : f <= 2 ? 2 : f <= 3 ? 3 : f <= 5 ? 5 : 10;
  return nice * exp;
}

function positionTip(tip, container, clientX, clientY, isTouch) {
  const rect = container.getBoundingClientRect();
  const relX = clientX - rect.left;
  const relY = clientY - rect.top;
  const maxW = Math.max(40, container.clientWidth - 200);
  tip.style.left = `${Math.max(4, Math.min(relX - 40, maxW))}px`;
  tip.style.top = `${Math.max(4, relY - (isTouch ? 74 : 42))}px`;
}

export function renderDonut(container, { title, span, items, total }) {
  container.replaceChildren();
  const P = span === 'day' ? 1440 : 10080;
  const slices = items.map((r) => ({
    v: r.minutes,
    color: activityColor(r.activity),
    emoji: activityEmoji(r.activity),
    tip: `${r.activity} · ${r.short} · ${r.pct}%`,
  }));

  if (total.unrec > 0) {
    slices.push({
      v: total.unrec,
      cls: 'ring-unrec',
      tip: `已过去但未记录 · ${total.unrecShort}`,
    });
  }
  if (total.left > 0) {
    slices.push({
      v: total.left,
      cls: 'ring-left',
      tip: `${title}还剩 ${sdur(total.left)}`,
    });
  }

  const fig = document.createElement('figure');
  fig.className = 'donut-fig';

  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  let hideTimer = 0;
  let swipeStartX = null;

  const svg = svgEl('svg', {
    class: 'donut-svg',
    viewBox: '-100 -100 200 200',
    role: 'img',
    'aria-label': `${title}${span === 'day' ? '24小时' : '168小时'}时间分配`,
  });
  fig.addEventListener('pointerdown', (ev) => {
    swipeStartX = ev.clientX;
  });
  fig.addEventListener('pointermove', (ev) => {
    if (swipeStartX !== null && Math.abs(ev.clientX - swipeStartX) > 10) {
      clearTimeout(hideTimer);
      tip.hidden = true;
    }
  });
  const resetSwipeStart = () => { swipeStartX = null; };
  fig.addEventListener('pointerup', resetSwipeStart);
  fig.addEventListener('pointercancel', resetSwipeStart);

  const totalSum = slices.reduce((s, d) => s + Math.max(0, d.v), 0) || P;
  const padAngle = slices.filter((s) => s.v > 0).length > 1 ? 0.018 : 0;
  let angle = -Math.PI / 2;

  for (const s of slices) {
    if (s.v <= 0) continue;
    const rawSweep = (s.v / totalSum) * Math.PI * 2;
    const start = angle + padAngle / 2;
    const end = angle + rawSweep - padAngle / 2;
    angle += rawSweep;
    if (end <= start) continue;

    const path = svgEl('path', {
      d: describeDonutArc(68, 95, start, end),
      class: s.cls ? `donut-slice ${s.cls}` : 'donut-slice',
    });
    if (!s.cls) path.style.fill = s.color;

    const showTip = (ev) => {
      clearTimeout(hideTimer);
      tip.textContent = s.tip;
      tip.hidden = false;
      positionTip(tip, fig, ev.clientX, ev.clientY, ev.pointerType !== 'mouse');
      if (ev.pointerType !== 'mouse') {
        hideTimer = setTimeout(() => { tip.hidden = true; }, 4000);
      }
    };
    path.addEventListener('pointerenter', showTip);
    path.addEventListener('pointerdown', showTip);
    path.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType === 'mouse') tip.hidden = true;
    });
    svg.appendChild(path);

    if (s.emoji && end - start > 0.30) {
      const midA = (start + end) / 2;
      const [ex, ey] = polarToCartesian(81.5, midA);
      const emo = svgEl('text', {
        class: 'donut-emo',
        x: ex.toFixed(1),
        y: ey.toFixed(1),
      });
      emo.textContent = s.emoji;
      svg.appendChild(emo);
    }
  }

  const labelTop = svgEl('text', { class: 'donut-sm', y: -25 });
  labelTop.textContent = `${title}已记录`;
  const labelBig = svgEl('text', { class: 'donut-big', y: 2 });
  labelBig.textContent = total.short;
  svg.append(labelTop, labelBig);

  if (total.unrec > 0) {
    const labelBot = svgEl('text', { class: 'donut-sm', y: 27 });
    labelBot.textContent = `未记录 ${total.unrecShort}`;
    svg.appendChild(labelBot);
  }

  svg.addEventListener('click', (ev) => {
    if (ev.target === svg) tip.hidden = true;
  });

  fig.append(svg, tip);
  container.appendChild(fig);
}

export function renderCategoryBar(container, categories) {
  container.replaceChildren();
  const total = categories.reduce((s, c) => s + c.minutes, 0);
  if (total <= 0) {
    const p = document.createElement('p');
    p.className = 'empty-msg';
    p.textContent = '该时间段暂无时间记录。';
    container.appendChild(p);
    return;
  }

  const track = document.createElement('div');
  track.className = 'cat-stack-bar';
  for (const c of categories) {
    if (c.minutes <= 0) continue;
    const seg = document.createElement('span');
    seg.className = 'cat-stack-seg';
    seg.style.width = `${Math.max(2, c.pct)}%`;
    seg.style.background = c.color;
    seg.title = `${c.label} ${c.short} (${c.pct}%)`;
    track.appendChild(seg);
  }

  const legend = document.createElement('div');
  legend.className = 'cat-legend';
  for (const c of categories) {
    const item = document.createElement('div');
    item.className = 'cat-leg-item';
    const dot = document.createElement('i');
    dot.style.background = c.color;
    const txt = document.createElement('span');
    txt.textContent = `${c.label} ${c.pct}%`;
    const sub = document.createElement('small');
    sub.textContent = c.short;
    item.append(dot, txt, sub);
    legend.appendChild(item);
  }

  container.append(track, legend);
}

export function renderTimeTrend(container, trend) {
  container.replaceChildren();
  if (!trend.hasData) {
    const p = document.createElement('p');
    p.className = 'empty-msg';
    p.textContent = '最近 14 天还没有记录。';
    container.appendChild(p);
    return;
  }

  const seriesColor = (key) => {
    if (key === '__other') return 'var(--muted)';
    if (trend.mode === 'category') return trend.colors.get(key) || 'var(--accent)';
    return activityColor(trend.names.get(key) || key);
  };

  // Compact color legend above bars
  const legend = document.createElement('div');
  legend.className = 'trend-legend';
  for (const k of trend.series) {
    const chip = document.createElement('span');
    chip.className = 'trend-leg-chip';
    const dot = document.createElement('i');
    dot.style.background = seriesColor(k);
    const lbl = document.createElement('span');
    lbl.textContent = k === '__other' ? '其他' : (trend.names.get(k) || k);
    chip.append(dot, lbl);
    legend.appendChild(chip);
  }

  const W = Math.max(300, container.clientWidth || 340);
  const H = 196;
  const m = { t: 10, r: 8, b: 24, l: 34 };
  const plotW = W - m.l - m.r;
  const plotH = H - m.t - m.b;
  const yMax = niceMax(trend.maxHours);

  const svg = svgEl('svg', {
    class: 'bar-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': '最近 14 天趋势',
  });

  const tip = document.createElement('div');
  tip.className = 'chart-tip wrap';
  tip.hidden = true;

  const ticks = 4;
  for (let i = 0; i <= ticks; i++) {
    const v = (yMax * i) / ticks;
    const y = m.t + plotH - (v / yMax) * plotH;
    svg.appendChild(svgEl('line', {
      class: 'grid-line',
      x1: m.l,
      x2: W - m.r,
      y1: y.toFixed(1),
      y2: y.toFixed(1),
    }));
    const lbl = svgEl('text', {
      class: 'axis-text y',
      x: m.l - 6,
      y: (y + 3).toFixed(1),
    });
    lbl.textContent = `${Number.isInteger(v) ? v : v.toFixed(1)}h`;
    svg.appendChild(lbl);
  }

  const n = trend.rows.length;
  const step = plotW / n;
  const barW = Math.max(6, Math.min(20, step * 0.64));

  trend.rows.forEach((row, idx) => {
    const cx = m.l + step * idx + step / 2;
    const bx = cx - barW / 2;
    let accH = 0;

    for (const key of trend.series) {
      const val = row[key] || 0;
      if (val <= 0) continue;
      const y0 = m.t + plotH - (accH / yMax) * plotH;
      accH += val;
      const y1 = m.t + plotH - (accH / yMax) * plotH;
      const bh = Math.max(1.5, y0 - y1);
      const rect = svgEl('rect', {
        x: bx.toFixed(1),
        y: y1.toFixed(1),
        width: barW.toFixed(1),
        height: bh.toFixed(1),
        rx: 2,
      });
      rect.style.fill = seriesColor(key);
      svg.appendChild(rect);
    }

    if ((n - 1 - idx) % 3 === 0) {
      const xt = svgEl('text', {
        class: 'axis-text x',
        x: cx.toFixed(1),
        y: H - 6,
      });
      xt.textContent = md(row.date);
      svg.appendChild(xt);
    }

    const hit = svgEl('rect', {
      class: 'hit-col',
      x: (m.l + step * idx).toFixed(1),
      y: m.t,
      width: step.toFixed(1),
      height: plotH,
    });
    const showTip = (ev) => {
      ev.stopPropagation();
      const parts = trend.series
        .filter((k) => row[k] > 0)
        .map((k) => `${k === '__other' ? '其他' : trend.names.get(k)} ${dur(row[k] * 60)}`);
      tip.textContent = `${md(row.date)}：${parts.length ? parts.join(' · ') : '没有记录'}`;
      tip.hidden = false;
      positionTip(tip, container, ev.clientX, ev.clientY, ev.pointerType !== 'mouse');
    };
    hit.addEventListener('pointerenter', showTip);
    hit.addEventListener('pointerdown', showTip);
    hit.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType === 'mouse') tip.hidden = true;
    });
    svg.appendChild(hit);
  });

  svg.addEventListener('click', (ev) => {
    if (!ev.target.classList.contains('hit-col')) tip.hidden = true;
  });

  container.append(legend, svg, tip);
}

export function renderHeatmap(container, heatmap, accentColor) {
  container.replaceChildren();
  container.style.setProperty('--hm-c', accentColor || 'var(--accent)');

  const wrap = document.createElement('div');
  wrap.className = 'hm-wrap';

  const dayLabels = document.createElement('div');
  dayLabels.className = 'hm-weekdays';
  for (const label of ['一', '', '三', '', '五', '', '日']) {
    const span = document.createElement('span');
    span.textContent = label;
    dayLabels.appendChild(span);
  }

  const grid = document.createElement('div');
  grid.className = 'hm-grid';

  const tip = document.createElement('div');
  tip.className = 'chart-tip';
  tip.hidden = true;
  let hideTimer = 0;

  // Pad leading empty days before first cell's weekday so rows align Mon..Sun
  const leading = heatmap.cells.length ? heatmap.cells[0].weekday : 0;
  for (let i = 0; i < leading; i++) {
    const blank = document.createElement('span');
    blank.className = 'hm-cell empty';
    grid.appendChild(blank);
  }

  for (const cell of heatmap.cells) {
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = `hm-cell lvl-${cell.level}`;
    btn.setAttribute('aria-label', `${md(cell.date)} ${cell.minutes ? dur(cell.minutes) : '无记录'}`);
    const showCellTip = (ev) => {
      clearTimeout(hideTimer);
      tip.textContent = `${md(cell.date)} · ${cell.minutes ? dur(cell.minutes) : '无记录'}`;
      tip.hidden = false;
      positionTip(tip, container, ev.clientX, ev.clientY, ev.pointerType !== 'mouse');
      if (ev.pointerType !== 'mouse') {
        hideTimer = setTimeout(() => { tip.hidden = true; }, 3200);
      }
    };
    btn.addEventListener('pointerenter', showCellTip);
    btn.addEventListener('pointerdown', showCellTip);
    btn.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType === 'mouse') tip.hidden = true;
    });
    grid.appendChild(btn);
  }

  wrap.append(dayLabels, grid);
  container.append(wrap, tip);
}

export const USAGE_FAMILIES = [
  { key: 'claude', label: 'Claude' },
  { key: 'gemini', label: 'Antigravity' },
  { key: 'other', label: '其他' },
];

export function renderUsageChart(container, summary) {
  container.replaceChildren();
  if (!summary.hasData) {
    const p = document.createElement('p');
    p.className = 'empty-msg';
    p.textContent = '最近 14 天没有 token 用量数据。';
    container.appendChild(p);
    return;
  }

  const W = Math.max(300, container.clientWidth || 340);
  const H = 168;
  const m = { t: 10, r: 8, b: 24, l: 42 };
  const plotW = W - m.l - m.r;
  const plotH = H - m.t - m.b;
  const yMax = niceMax(summary.maxTokens);

  const svg = svgEl('svg', {
    class: 'bar-svg',
    viewBox: `0 0 ${W} ${H}`,
    role: 'img',
    'aria-label': '最近 14 天 token 用量',
  });

  const tip = document.createElement('div');
  tip.className = 'chart-tip wrap';
  tip.hidden = true;

  const ticks = 3;
  for (let i = 0; i <= ticks; i++) {
    const v = (yMax * i) / ticks;
    const y = m.t + plotH - (v / yMax) * plotH;
    svg.appendChild(svgEl('line', {
      class: 'grid-line',
      x1: m.l,
      x2: W - m.r,
      y1: y.toFixed(1),
      y2: y.toFixed(1),
    }));
    const lbl = svgEl('text', {
      class: 'axis-text y',
      x: m.l - 6,
      y: (y + 3).toFixed(1),
    });
    lbl.textContent = v === 0 ? '0' : fmtTokens(v);
    svg.appendChild(lbl);
  }

  const n = summary.rows.length;
  const step = plotW / n;
  const barW = Math.max(6, Math.min(20, step * 0.64));

  summary.rows.forEach((row, idx) => {
    const cx = m.l + step * idx + step / 2;
    const bx = cx - barW / 2;
    const tot = row.input + row.output;
    if (tot > 0) {
      let base = 0;
      for (const { key } of USAGE_FAMILIES) {
        for (const part of ['input', 'output']) {
          const val = row.families[key][part];
          if (!(val > 0)) continue;
          const yBottom = m.t + plotH - (base / yMax) * plotH;
          const full = (val / yMax) * plotH;
          // The gap between segments comes out of the segment, so the stack keeps its true height.
          const h = Math.max(1, full > 3 ? full - 1.5 : full);
          svg.appendChild(svgEl('rect', {
            x: bx.toFixed(1),
            y: (yBottom - h).toFixed(1),
            width: barW.toFixed(1),
            height: h.toFixed(1),
            rx: Math.min(2, h / 2).toFixed(1),
            class: `usage-bar ${key} ${part}`,
          }));
          base += val;
        }
      }
    }

    if ((n - 1 - idx) % 3 === 0) {
      const xt = svgEl('text', {
        class: 'axis-text x',
        x: cx.toFixed(1),
        y: H - 6,
      });
      xt.textContent = md(row.date);
      svg.appendChild(xt);
    }

    const hit = svgEl('rect', {
      class: 'hit-col',
      x: (m.l + step * idx).toFixed(1),
      y: m.t,
      width: step.toFixed(1),
      height: plotH,
    });
    const showTip = (ev) => {
      ev.stopPropagation();
      const lines = [`${md(row.date)}${tot > 0 ? '' : ' · 无用量'}`];
      for (const { key, label } of USAGE_FAMILIES) {
        const f = row.families[key];
        if (f.input + f.output > 0) lines.push(`${label} 入 ${fmtTokens(f.input)} · 出 ${fmtTokens(f.output)}`);
      }
      if (row.cacheRead > 0) lines.push(`缓存读取 ${fmtTokens(row.cacheRead)}`);
      tip.replaceChildren(...lines.map((text) => {
        const div = document.createElement('div');
        div.textContent = text;
        return div;
      }));
      tip.hidden = false;
      positionTip(tip, container, ev.clientX, ev.clientY, ev.pointerType !== 'mouse');
    };
    hit.addEventListener('pointerenter', showTip);
    hit.addEventListener('pointerdown', showTip);
    hit.addEventListener('pointerleave', (ev) => {
      if (ev.pointerType === 'mouse') tip.hidden = true;
    });
    svg.appendChild(hit);
  });

  svg.addEventListener('click', (ev) => {
    if (!ev.target.classList.contains('hit-col')) tip.hidden = true;
  });

  container.append(svg, tip);
}
