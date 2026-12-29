import { parseDay } from "./store.js";

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
export const app = { refresh: () => {}, nav: () => {}, animate: false };

const svg = (d, extra = "") => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" ${extra}>${d}</svg>`;

export const ICON = {
  today: svg('<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>'),
  food: svg('<path d="M12 7c-2-2.5-7-1.5-7 4 0 4.5 3 9 5.2 9 1 0 1.3-.5 1.8-.5s.8.5 1.8.5c2.2 0 5.2-4.5 5.2-9 0-5.5-5-6.5-7-4z"/><path d="M12 7c0-2 1-3.5 3-4"/>'),
  fitness: svg('<path d="M6.5 6.5v11M17.5 6.5v11M3 9v6M21 9v6M6.5 12h11"/>'),
  timetable: svg('<rect x="3" y="4.5" width="18" height="16" rx="2"/><path d="M3 9.5h18M8 2.5v4M16 2.5v4"/>'),
  vision: svg('<path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6-5.4-3-5.4 3 1.2-6L3.3 9.3l6.1-.7z"/>'),
  recs: svg('<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-3.5 10.9c.6.5 1 1.2 1 2.1h5c0-.9.4-1.6 1-2.1A6 6 0 0 0 12 3z"/>'),
  settings: svg('<path d="M4 6h10M18 6h2M4 12h3M11 12h9M4 18h12M20 18h0"/><circle cx="16" cy="6" r="2"/><circle cx="9" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>'),
  plus: svg('<path d="M12 5v14M5 12h14"/>'),
  minus: svg('<path d="M5 12h14"/>'),
  trash: svg('<path d="M4 7h16M9 7V4.5h6V7M6.5 7l.8 12.5h9.4L17.5 7M10 11v5M14 11v5"/>'),
  edit: svg('<path d="M4 20h4L19 9l-4-4L4 16zM13.5 6.5l4 4"/>'),
  check: svg('<path d="m5 12.5 4.5 4.5L19 7.5"/>'),
  x: svg('<path d="M6 6l12 12M18 6 6 18"/>'),
  left: svg('<path d="m15 6-6 6 6 6"/>'),
  right: svg('<path d="m9 6 6 6-6 6"/>'),
  drop: svg('<path d="M12 3c3.5 4.2 6 7.3 6 10.5a6 6 0 0 1-12 0C6 10.3 8.5 7.2 12 3z"/>'),
  flame: svg('<path d="M12 3c.5 3.5 5 5.5 5 10.5a5 5 0 0 1-10 0c0-2 1-3.5 2-4.5.3 1.5 1 2.3 2 2.5-.5-3 .2-6 1-8.5z"/>'),
  camera: svg('<path d="M4 8h3l1.5-2.5h7L17 8h3v11H4z"/><circle cx="12" cy="13.2" r="3.3"/>'),
  out: svg('<path d="M14 4h5v16h-5M10 8l-4 4 4 4M6 12h9"/>'),
  warn: svg('<path d="M12 4 2.8 19.5h18.4zM12 10v4.5M12 17.3v.2"/>'),
  swap: svg('<path d="M4 8h14l-3.5-3.5M20 16H6l3.5 3.5"/>'),
};

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
export const DOW = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
export const WEEK = [1, 2, 3, 4, 5, 6, 0];

export const longDate = (day) => {
  const d = parseDay(day);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
export const shortDate = (day) => {
  const d = parseDay(day);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)}`;
};
export const fullDate = (day) => `${shortDate(day)} ${parseDay(day).getFullYear()}`;
export const monthName = (date) => `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
export const litres = (ml) => `${(ml / 1000).toFixed(ml % 1000 === 0 ? 0 : ml % 100 === 0 ? 1 : 2)} L`;
export const trim = (n, digits = 1) => String(Number(Number(n).toFixed(digits)));
export const plural = (n, word) => `${trim(n)} ${word}${Number(n) === 1 ? "" : "s"}`;

export function toast(message, tone = "ok") {
  const layer = $("#layer");
  const el = document.createElement("div");
  el.className = `toast is-${tone}`;
  el.setAttribute("role", "status");
  el.innerHTML = `<span class="dot"></span><span></span>`;
  el.lastChild.textContent = message;
  layer.append(el);
  setTimeout(() => el.classList.add("out"), 2600);
  setTimeout(() => el.remove(), 3000);
}

export async function guard(fn, okMessage) {
  try {
    const result = await fn();
    if (okMessage) toast(okMessage);
    return result;
  } catch (err) {
    if (err.status !== 401) toast(err.message || "Something went wrong", "bad");
    return undefined;
  }
}

export function modal({ title, body, wide = false, tone = "" }) {
  const layer = $("#layer");
  const wrap = document.createElement("div");
  wrap.className = "modal-wrap";
  wrap.innerHTML = `
    <div class="modal${wide ? " is-wide" : ""}${tone ? ` tone-${tone}` : ""}" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <header class="modal-head"><h2>${esc(title)}</h2><button class="icon-btn" type="button" data-close aria-label="Close">${ICON.x}</button></header>
      <div class="modal-body">${body}</div>
    </div>`;
  const close = () => {
    wrap.remove();
    document.removeEventListener("keydown", onKey);
    if (!$(".modal-wrap")) document.body.classList.remove("locked");
  };
  const onKey = (e) => { if (e.key === "Escape") close(); };
  wrap.addEventListener("pointerdown", (e) => { if (e.target === wrap) close(); });
  $("[data-close]", wrap).addEventListener("click", close);
  document.addEventListener("keydown", onKey);
  document.body.classList.add("locked");
  layer.append(wrap);
  const first = $("input:not([type=hidden]), select, textarea", wrap);
  if (first && matchMedia("(hover: hover)").matches) first.focus();
  return { el: wrap, body: $(".modal-body", wrap), close };
}

export function confirmBox(title, action = "Delete") {
  return new Promise((resolve) => {
    const m = modal({ title, body: `<div class="form-actions"><button class="btn btn-ghost" type="button" data-no>Cancel</button><button class="btn btn-danger" type="button" data-yes>${esc(action)}</button></div>` });
    $("[data-no]", m.el).addEventListener("click", () => { m.close(); resolve(false); });
    $("[data-yes]", m.el).addEventListener("click", () => { m.close(); resolve(true); });
    $("[data-close]", m.el).addEventListener("click", () => resolve(false));
  });
}

export function formData(form) {
  const out = {};
  for (const [k, v] of new FormData(form).entries()) out[k] = typeof v === "string" ? v.trim() : v;
  return out;
}

export function ring(value, goal, { size = 108, stroke = 10 } = {}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const pct = goal > 0 ? Math.min(1, value / goal) : 0;
  return `<svg class="ring" viewBox="0 0 ${size} ${size}" width="${size}" height="${size}" aria-hidden="true">
    <circle class="ring-track" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none"/>
    <circle class="ring-fill" cx="${size / 2}" cy="${size / 2}" r="${r}" stroke-width="${stroke}" fill="none" stroke-linecap="round"
      stroke-dasharray="${c}" stroke-dashoffset="${c}" style="--to:${c * (1 - pct)};--from:${c}" transform="rotate(-90 ${size / 2} ${size / 2})"/>
  </svg>`;
}

export function segmented(name, options, value) {
  return `<div class="seg" role="tablist" data-seg="${esc(name)}">${options.map((o) =>
    `<button type="button" role="tab" class="seg-btn${o.tone ? ` tone-${o.tone}` : ""}" data-value="${esc(o.value)}" aria-selected="${o.value === value}">${esc(o.label)}</button>`
  ).join("")}</div>`;
}

export function switchRow(id, label, on, detail = "") {
  return `<label class="switch-row" for="${id}">
    <span class="switch-text"><b>${esc(label)}</b>${detail ? `<small>${esc(detail)}</small>` : ""}</span>
    <input class="switch" type="checkbox" role="switch" id="${id}" ${on ? "checked" : ""}>
  </label>`;
}

let tip;
function tooltip() {
  if (!tip) {
    tip = document.createElement("div");
    tip.className = "tip";
    tip.hidden = true;
    document.body.append(tip);
  }
  return tip;
}

function showTip(x, y, value, label) {
  const t = tooltip();
  t.replaceChildren();
  const b = document.createElement("b");
  b.textContent = value;
  const s = document.createElement("span");
  s.textContent = label;
  t.append(b, s);
  t.hidden = false;
  const w = t.offsetWidth;
  t.style.left = `${Math.max(8, Math.min(window.innerWidth - w - 8, x - w / 2))}px`;
  t.style.top = `${Math.max(8, y - t.offsetHeight - 14)}px`;
}

export const hideTip = () => { if (tip) tip.hidden = true; };

function niceTicks(min, max, count = 4) {
  if (min === max) { min -= 1; max += 1; }
  const raw = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(raw));
  const step = [1, 2, 2.5, 5, 10].map((m) => m * mag).find((s) => s >= raw) || raw;
  const lo = Math.floor(min / step) * step;
  const hi = Math.ceil(max / step) * step;
  const ticks = [];
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toFixed(6)));
  return { lo, hi, ticks };
}

export function lineChart(el, { points, goal = null, goalLabel = "Goal", unit = "", height = 240 }) {
  if (!el) return;
  if (points.length < 2) {
    el.innerHTML = `<p class="chart-empty">${points.length ? "One entry so far" : "No entries yet"}</p>`;
    return;
  }
  const width = Math.max(300, el.clientWidth || 600);
  const pad = { l: 40, r: 58, t: 16, b: 26 };
  const ys = points.map((p) => p.y).concat(goal === null ? [] : [goal]);
  const { lo, hi, ticks } = niceTicks(Math.min(...ys), Math.max(...ys));
  const t0 = parseDay(points[0].x).getTime();
  const t1 = parseDay(points[points.length - 1].x).getTime();
  const px = (day) => pad.l + ((parseDay(day).getTime() - t0) / Math.max(1, t1 - t0)) * (width - pad.l - pad.r);
  const py = (v) => pad.t + (1 - (v - lo) / (hi - lo)) * (height - pad.t - pad.b);
  const path = points.map((p, i) => `${i ? "L" : "M"}${px(p.x).toFixed(1)} ${py(p.y).toFixed(1)}`).join(" ");
  const last = points[points.length - 1];
  const area = `${path} L${px(last.x).toFixed(1)} ${height - pad.b} L${pad.l} ${height - pad.b} Z`;
  el.innerHTML = `<svg class="chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Line chart, ${points.length} entries, latest ${esc(trim(last.y))} ${esc(unit)}">
    ${ticks.map((t) => `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${py(t)}" y2="${py(t)}"/><text class="tick" x="${pad.l - 8}" y="${py(t) + 4}" text-anchor="end">${trim(t)}</text>`).join("")}
    <text class="tick" x="${pad.l}" y="${height - 6}">${esc(shortDate(points[0].x))}</text>
    <text class="tick" x="${width - pad.r}" y="${height - 6}" text-anchor="end">${esc(shortDate(last.x))}</text>
    <path class="area" d="${area}"/>
    ${goal === null ? "" : `<line class="ref" x1="${pad.l}" x2="${width - pad.r}" y1="${py(goal)}" y2="${py(goal)}"/><text class="ref-label" x="${width - pad.r + 6}" y="${py(goal) + 4}">${esc(goalLabel)} ${trim(goal)}</text>`}
    <path class="line" d="${path}"/>
    <line class="cross" y1="${pad.t}" y2="${height - pad.b}" hidden/>
    <circle class="marker" cx="${px(last.x)}" cy="${py(last.y)}" r="5"/>
    <circle class="marker hover" r="5" hidden/>
    ${goal !== null && Math.abs(py(goal) - py(last.y)) < 14 ? "" : `<text class="end-label" x="${width - pad.r + 8}" y="${py(last.y) + 4}">${trim(last.y)}</text>`}
    <rect class="hit" x="${pad.l}" y="${pad.t}" width="${width - pad.l - pad.r}" height="${height - pad.t - pad.b}" fill="transparent"/>
  </svg>`;
  const svgEl = $("svg", el);
  const cross = $(".cross", el);
  const dot = $(".marker.hover", el);
  const move = (e) => {
    const box = svgEl.getBoundingClientRect();
    const x = ((e.clientX - box.left) / box.width) * width;
    const p = points.reduce((best, q) => (Math.abs(px(q.x) - x) < Math.abs(px(best.x) - x) ? q : best), points[0]);
    cross.setAttribute("x1", px(p.x));
    cross.setAttribute("x2", px(p.x));
    dot.setAttribute("cx", px(p.x));
    dot.setAttribute("cy", py(p.y));
    cross.removeAttribute("hidden");
    dot.removeAttribute("hidden");
    showTip(box.left + (px(p.x) / width) * box.width, box.top + (py(p.y) / height) * box.height, `${trim(p.y)} ${unit}`, fullDate(p.x));
  };
  const leave = () => {
    cross.setAttribute("hidden", "");
    dot.setAttribute("hidden", "");
    hideTip();
  };
  $(".hit", el).addEventListener("pointermove", move);
  $(".hit", el).addEventListener("pointerdown", move);
  $(".hit", el).addEventListener("pointerleave", leave);
}

export function barChart(el, { items, target = null, targetLabel = "Goal", unit = "", height = 190, format = trim }) {
  if (!el) return;
  const width = Math.max(280, el.clientWidth || 500);
  const pad = { l: 40, r: target === null ? 12 : 64, t: 14, b: 26 };
  const max = Math.max(1, ...items.map((i) => i.value), target || 0);
  const { hi, ticks } = niceTicks(0, max, 3);
  const band = (width - pad.l - pad.r) / items.length;
  const bw = Math.max(4, Math.min(24, band - 4));
  const py = (v) => pad.t + (1 - v / hi) * (height - pad.t - pad.b);
  const base = height - pad.b;
  const bar = (item, i) => {
    const x = pad.l + band * i + (band - bw) / 2;
    const y = py(item.value);
    const h = base - y;
    const r = Math.min(4, h);
    const shape = h <= 0 ? "" : `<path class="bar${item.flag ? " is-flag" : ""}" d="M${x} ${base} V${y + r} Q${x} ${y} ${x + r} ${y} H${x + bw - r} Q${x + bw} ${y} ${x + bw} ${y + r} V${base} Z"/>`;
    return `<g class="bar-group" tabindex="0" data-i="${i}">${shape}<rect class="hit" x="${pad.l + band * i}" y="${pad.t}" width="${band}" height="${base - pad.t}" fill="transparent"/></g>`;
  };
  const every = Math.ceil(items.length / 7);
  el.innerHTML = `<svg class="chart" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" role="img" aria-label="Bar chart, ${items.length} bars">
    ${ticks.map((t) => `<line class="grid" x1="${pad.l}" x2="${width - pad.r}" y1="${py(t)}" y2="${py(t)}"/><text class="tick" x="${pad.l - 8}" y="${py(t) + 4}" text-anchor="end">${format(t)}</text>`).join("")}
    ${items.map(bar).join("")}
    ${items.map((item, i) => (i % every === 0 || i === items.length - 1) && !(i !== items.length - 1 && items.length - 1 - i < every) ? `<text class="tick" x="${pad.l + band * i + band / 2}" y="${height - 6}" text-anchor="middle">${esc(item.label)}</text>` : "").join("")}
    ${target === null ? "" : `<line class="ref" x1="${pad.l}" x2="${width - pad.r}" y1="${py(target)}" y2="${py(target)}"/><text class="ref-label" x="${width - pad.r + 6}" y="${py(target) + 4}">${esc(targetLabel)} ${format(target)}</text>`}
  </svg>`;
  const svgEl = $("svg", el);
  $$(".bar-group", el).forEach((g) => {
    const item = items[Number(g.dataset.i)];
    const show = () => {
      const box = svgEl.getBoundingClientRect();
      const i = Number(g.dataset.i);
      showTip(box.left + ((pad.l + band * i + band / 2) / width) * box.width, box.top + (py(item.value) / height) * box.height, `${format(item.value)} ${unit}`, item.title || item.label);
    };
    g.addEventListener("pointerenter", show);
    g.addEventListener("pointerdown", show);
    g.addEventListener("focus", show);
    g.addEventListener("pointerleave", hideTip);
    g.addEventListener("blur", hideTip);
  });
}

export function sparkline(values, width = 160, height = 44) {
  if (values.length < 2) return "";
  const min = Math.min(...values);
  const max = Math.max(...values);
  const x = (i) => 5 + (i / (values.length - 1)) * (width - 10);
  const y = (v) => 5 + (1 - (v - min) / Math.max(0.001, max - min)) * (height - 10);
  const d = values.map((v, i) => `${i ? "L" : "M"}${x(i).toFixed(1)} ${y(v).toFixed(1)}`).join(" ");
  return `<svg class="spark" viewBox="0 0 ${width} ${height}" width="${width}" height="${height}" aria-hidden="true"><path d="${d}"/><circle cx="${x(values.length - 1)}" cy="${y(values[values.length - 1])}" r="4"/></svg>`;
}

export function reveal(root) {
  if (!app.animate) return;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  $$("[data-rise]", root).forEach((el, i) => {
    el.style.setProperty("--d", `${Math.min(i, 8) * 55}ms`);
    el.classList.add("rise");
  });
}
