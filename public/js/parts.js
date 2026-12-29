import { state, addEntry, removeEntry, today, nowTime, addDays, dayStatus, parseDay } from "./store.js";
import { findFood } from "./foods.js";
import { $, $$, esc, ICON, trim, guard, app, DOW, toast } from "./ui.js";

export function logRow(e) {
  const d = e.data;
  const meta = d.type === "protein" ? `${trim(d.protein)} g` : d.type === "water" ? `${d.ml} ml` : d.type === "slip" ? "Off plan" : "";
  const detail = d.type === "water" ? "" : `${trim(d.qty)} × ${d.unit}`;
  return `<li class="log-row tone-${d.type}">
    <span class="log-time num">${esc(d.time || "")}</span>
    <span class="swatch"></span>
    <span class="log-name"><b>${esc(d.name)}</b>${detail ? `<small>${esc(detail)}</small>` : ""}</span>
    <span class="log-meta num">${d.type === "slip" ? ICON.warn : ""}${esc(meta)}</span>
    <button class="icon-btn" type="button" data-del="${e.id}" aria-label="Remove ${esc(d.name)}">${ICON.trash}</button>
  </li>`;
}

export function bindLog(root) {
  $$("[data-del]", root).forEach((btn) => btn.addEventListener("click", () => guard(async () => {
    await removeEntry(btn.dataset.del);
    app.refresh();
  }, "Removed")));
}

export function weekStrip(map, end = today(), count = 7) {
  const days = Array.from({ length: count }, (_, i) => addDays(end, i - count + 1));
  return `<ol class="week-strip">${days.map((day) => {
    const status = dayStatus(day, map);
    const d = parseDay(day);
    return `<li><a class="day-dot is-${status}${day === today() ? " is-today" : ""}" href="#/food/${day}" aria-label="${DOW[d.getDay()]} ${d.getDate()}, ${status === "none" ? "nothing logged" : status}">
      <small>${DOW[d.getDay()]}</small><b>${d.getDate()}</b><i></i>
    </a></li>`;
  }).join("")}</ol>`;
}

export function recCard(card, i = 0) {
  const actions = card.actions.map((a) => a.href
    ? `<a class="btn btn-light btn-sm" href="${esc(a.href)}">${esc(a.label)}</a>`
    : `<button type="button" class="btn btn-light btn-sm" data-rec='${esc(JSON.stringify(a))}'>${esc(a.label)}</button>`).join("");
  return `<article class="rec cfield tone-${card.tone}" data-rise style="--i:${i}">
    <h3>${esc(card.title)}</h3><p>${esc(card.text)}</p>${actions ? `<div class="rec-actions">${actions}</div>` : ""}
  </article>`;
}

export async function logFood(key, qty = 1, day = today()) {
  const food = findFood(state.settings, key);
  if (!food) return;
  await addEntry("food", day, {
    type: food.type, name: food.name, key: food.key, qty, unit: food.unit,
    protein: (food.protein || 0) * qty, time: day === today() ? nowTime() : "",
  });
}

export async function logWater(ml, day = today()) {
  await addEntry("food", day, { type: "water", name: "Water", key: "water", qty: 1, unit: `${ml} ml`, ml, time: day === today() ? nowTime() : "" });
}

export function bindRecs(root) {
  $$("[data-rec]", root).forEach((btn) => btn.addEventListener("click", () => guard(async () => {
    const a = JSON.parse(btn.dataset.rec);
    if (a.water) await logWater(a.water);
    if (a.food) await logFood(a.food, a.qty || 1);
    for (const item of a.foods || []) await logFood(item.key, item.qty || 1);
    toast(a.done || "Logged");
    app.refresh();
  })));
}

export const empty = (text, action = "") => `<div class="empty"><p>${esc(text)}</p>${action}</div>`;

export function slotNow(slots) {
  const now = nowTime();
  const sorted = [...slots].sort((a, b) => a.data.start.localeCompare(b.data.start));
  const current = sorted.filter((s) => s.data.start <= now && (s.data.end ? now < s.data.end : false)).pop();
  const next = sorted.find((s) => s.data.start > now);
  return { sorted, current, next };
}

export const SLOT_LABEL = { meal: "Meal", water: "Water", workout: "Workout", rest: "Rest", work: "Work", other: "Other" };
export const SLOT_TONE = { meal: "fruit", water: "water", workout: "move", rest: "body", work: "protein", other: "lime" };
