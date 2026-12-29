import { state, ofKind, goals, dayFood, foodByDay, streaks, today, latestWeight, weekStart } from "./store.js";
import { $, $$, esc, ICON, ring, longDate, litres, trim, plural, sparkline, guard, app, reveal } from "./ui.js";
import { logRow, bindLog, weekStrip, recCard, bindRecs, logWater, empty, slotNow, SLOT_TONE } from "./parts.js";
import { openPicker } from "./picker.js";
import { nowCards } from "./recs.js";

function status(d, st) {
  if (d.slips) return { tone: "slip", text: `${plural(d.slips, "slip")} today` };
  if (st.current) return { tone: "ok", text: `Clean streak ${plural(st.current, "day")}` };
  return { tone: "idle", text: "Nothing logged yet" };
}

function meter(tone, label, value, goal, shown, unit, buttons) {
  return `<article class="meter cfield tone-${tone}" data-rise>
    <div class="meter-ring">${ring(value, goal)}<span class="meter-pct num">${Math.round(Math.min(1, goal ? value / goal : 0) * 100)}%</span></div>
    <div class="meter-text"><span class="meter-label">${label}</span><b class="meter-value num">${shown}</b><span class="meter-goal">${unit}</span></div>
    <div class="meter-actions">${buttons}</div>
  </article>`;
}

function planList() {
  const dow = new Date().getDay();
  const { sorted, current, next } = slotNow(ofKind("slot").filter((s) => s.data.dow === dow));
  if (!sorted.length) return empty("No blocks for today", `<a class="btn btn-ghost btn-sm" href="#/timetable">Open timetable</a>`);
  return `<ol class="plan">${sorted.map((s) => `<li class="plan-row tone-${SLOT_TONE[s.data.type]}${s === current ? " is-now" : ""}${s === next && !current ? " is-next" : ""}">
    <span class="num">${esc(s.data.start)}</span><span class="swatch"></span><b>${esc(s.data.title)}</b>
    ${s === current ? `<em><span class="ping"></span>Now</em>` : s === next ? `<em>Next</em>` : ""}
  </li>`).join("")}</ol>`;
}

function bodyTile() {
  const { list, first, last } = latestWeight();
  const goal = state.settings.weightGoal;
  const start = state.settings.weightStart || first?.data.kg;
  const week = weekStart(today());
  const sessions = ofKind("workout").filter((w) => w.day >= week);
  const minutes = sessions.reduce((n, w) => n + (w.data.minutes || 0), 0);
  const change = last && start ? last.data.kg - start : null;
  return `<div class="tiles">
    <a class="tile tone-body" href="#/fitness/weight"><span class="tile-label">Weight</span>
      <b class="tile-value num">${last ? `${trim(last.data.kg)}<small>kg</small>` : "—"}</b>
      <span class="tile-note">${change === null ? "No weigh-in yet" : `${change > 0 ? "+" : ""}${trim(change)} kg since start`}${goal && last ? `, ${trim(Math.abs(last.data.kg - goal))} kg to goal` : ""}</span>
      ${sparkline(list.slice(-12).map((w) => w.data.kg), 96, 34)}
    </a>
    <a class="tile tone-move" href="#/fitness/workouts"><span class="tile-label">Workouts this week</span>
      <b class="tile-value num">${sessions.length}</b>
      <span class="tile-note">${minutes ? `${minutes} minutes` : "None logged this week"}</span>
    </a>
  </div>`;
}

export function render(root) {
  const day = today();
  const map = foodByDay();
  const d = dayFood(day, map);
  const g = goals();
  const st = streaks(map);
  const s = status(d, st);
  const recsOn = state.settings.recs !== false;
  const cards = recsOn ? nowCards().slice(0, 3) : [];

  root.innerHTML = `
    <header class="page-head" data-rise>
      <div><p class="eyebrow">${esc(longDate(day))}</p><h1>Today</h1></div>
      <div class="status-pill tone-${s.tone}"><span class="ping"></span>${esc(s.text)}<span class="sep">/</span>Best ${plural(st.best, "day")}</div>
    </header>
    <section class="meters">
      ${meter("fruit", "Fruit", d.fruit, g.fruit, trim(d.fruit), `of ${trim(g.fruit)} servings`, `<button class="btn btn-light" type="button" data-add="fruit">${ICON.plus}Fruit</button>`)}
      ${meter("protein", "Protein", d.protein, g.protein, `${trim(d.protein, 0)}<small>g</small>`, `of ${trim(g.protein)} g`, `<button class="btn btn-light" type="button" data-add="protein">${ICON.plus}Protein</button>`)}
      ${meter("water", "Water", d.water, g.water, litres(d.water).replace(" L", "<small>L</small>"), `of ${litres(g.water)}`, `<button class="btn btn-light" type="button" data-water="250">+250 ml</button><button class="btn btn-light" type="button" data-water="500">+500 ml</button>`)}
    </section>
    <div class="cols">
      <section class="panel" data-rise>
        <header class="panel-head"><h2>Eaten today</h2><div class="head-actions"><button class="btn btn-ghost btn-sm" type="button" data-add="veg">${ICON.plus}Vegetables</button><button class="btn btn-ghost btn-sm" type="button" data-add="slip">${ICON.warn}Log a slip</button></div></header>
        ${d.items.length ? `<ul class="log">${d.items.map(logRow).join("")}</ul>` : empty("Nothing logged yet", `<button class="btn btn-primary btn-sm" type="button" data-add="fruit">${ICON.plus}Add food</button>`)}
      </section>
      <section class="panel" data-rise>
        <header class="panel-head"><h2>Timetable</h2><a class="link" href="#/timetable">Edit</a></header>
        ${planList()}
      </section>
    </div>
    ${cards.length ? `<section class="block">
      <header class="block-head" data-rise><h2>Recommended now</h2><a class="link" href="#/recs">All recommendations</a></header>
      <div class="rec-grid">${cards.map(recCard).join("")}</div>
    </section>` : ""}
    <div class="cols">
      <section class="panel" data-rise>
        <header class="panel-head"><h2>Last 7 days</h2><a class="link" href="#/food">Food log</a></header>
        ${weekStrip(map)}
        <ul class="legend"><li class="is-clean"><i></i>Clean</li><li class="is-slip"><i></i>Slip</li><li class="is-none"><i></i>Not logged</li></ul>
      </section>
      <section data-rise>${bodyTile()}</section>
    </div>`;

  bindLog(root);
  bindRecs(root);
  $$("[data-add]", root).forEach((btn) => btn.addEventListener("click", () => openPicker(day, btn.dataset.add, app.refresh)));
  $$("[data-water]", root).forEach((btn) => btn.addEventListener("click", () => guard(async () => {
    await logWater(Number(btn.dataset.water));
    app.refresh();
  }, `${btn.dataset.water} ml of water added`)));
  reveal(root);
}
