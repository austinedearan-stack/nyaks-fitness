import { goals, dayFood, foodByDay, dayStatus, streaks, today, addDays, parseDay, dayStr } from "./store.js";
import { $, $$, esc, ICON, longDate, shortDate, litres, trim, monthName, barChart, app, reveal, DOW, WEEK } from "./ui.js";
import { logRow, bindLog, empty } from "./parts.js";
import { mountPicker } from "./picker.js";

let calMonth = null;
let pickerType = "fruit";

const validDay = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(v || "") && v <= today() ? v : today());

function calendar(map, selected) {
  const first = new Date(calMonth.getFullYear(), calMonth.getMonth(), 1);
  const count = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 0).getDate();
  const lead = (first.getDay() + 6) % 7;
  const cells = Array.from({ length: lead }, () => `<span></span>`);
  for (let n = 1; n <= count; n++) {
    const day = dayStr(new Date(calMonth.getFullYear(), calMonth.getMonth(), n));
    const status = dayStatus(day, map);
    cells.push(day > today()
      ? `<span class="cal-day is-future">${n}</span>`
      : `<a class="cal-day is-${status}${day === selected ? " is-on" : ""}${day === today() ? " is-today" : ""}" href="#/food/${day}" aria-label="${shortDate(day)}, ${status === "none" ? "nothing logged" : status}">${n}</a>`);
  }
  const atNow = calMonth.getFullYear() === new Date().getFullYear() && calMonth.getMonth() === new Date().getMonth();
  return `<header class="panel-head"><h2>${esc(monthName(calMonth))}</h2>
      <div class="pager"><button class="icon-btn" type="button" data-cal="-1" aria-label="Previous month">${ICON.left}</button><button class="icon-btn" type="button" data-cal="1" aria-label="Next month" ${atNow ? "disabled" : ""}>${ICON.right}</button></div>
    </header>
    <div class="cal"><div class="cal-head">${WEEK.map((d) => `<span>${DOW[d]}</span>`).join("")}</div><div class="cal-grid">${cells.join("")}</div></div>
    <ul class="legend"><li class="is-clean"><i></i>Clean</li><li class="is-slip"><i></i>Slip</li><li class="is-none"><i></i>Not logged</li></ul>`;
}

function monthCounts(map) {
  const prefix = today().slice(0, 7);
  let clean = 0;
  let slip = 0;
  for (const day of map.keys()) {
    if (!day.startsWith(prefix)) continue;
    const status = dayStatus(day, map);
    if (status === "clean") clean += 1;
    if (status === "slip") slip += 1;
  }
  return { clean, slip };
}

export function render(root, arg) {
  const day = validDay(arg);
  const map = foodByDay();
  const d = dayFood(day, map);
  const g = goals();
  const st = streaks(map);
  const counts = monthCounts(map);
  const status = dayStatus(day, map);
  if (!calMonth || arg) calMonth = new Date(parseDay(day).getFullYear(), parseDay(day).getMonth(), 1);
  const last14 = Array.from({ length: 14 }, (_, i) => addDays(today(), i - 13));

  root.innerHTML = `
    <header class="page-head" data-rise>
      <div><p class="eyebrow">Fruit, vegetables, protein and water only</p><h1>Food</h1></div>
      <div class="day-nav">
        <button class="icon-btn" type="button" data-go="-1" aria-label="Previous day">${ICON.left}</button>
        <label class="date-pick"><span class="sr">Day</span><input type="date" value="${day}" max="${today()}"></label>
        <button class="icon-btn" type="button" data-go="1" aria-label="Next day" ${day === today() ? "disabled" : ""}>${ICON.right}</button>
      </div>
    </header>
    <div class="cols cols-main">
      <div class="stack">
        <section class="panel" data-rise>
          <header class="panel-head"><h2>${esc(day === today() ? "Today" : longDate(day))}</h2><span class="tag is-${status}">${status === "clean" ? "Clean" : status === "slip" ? "Slip" : "Not logged"}</span></header>
          <ul class="totals">
            <li class="tone-fruit"><span class="swatch"></span><b class="num">${trim(d.fruit)}</b> of ${trim(g.fruit)} fruit</li>
            <li class="tone-veg"><span class="swatch"></span><b class="num">${trim(d.veg)}</b> ${d.veg === 1 ? "serving" : "servings"} of vegetables</li>
            <li class="tone-protein"><span class="swatch"></span><b class="num">${trim(d.protein, 0)} g</b> of ${trim(g.protein)} g protein</li>
            <li class="tone-water"><span class="swatch"></span><b class="num">${litres(d.water)}</b> of ${litres(g.water)} water</li>
          </ul>
          <div data-picker></div>
        </section>
        <section class="panel" data-rise>
          <header class="panel-head"><h2>Logged</h2><span class="count num">${d.items.length}</span></header>
          ${d.items.length ? `<ul class="log">${d.items.map(logRow).join("")}</ul>` : empty("Nothing logged for this day")}
        </section>
      </div>
      <div class="stack">
        <section class="tiles tiles-4" data-rise>
          <div class="tile tone-lime"><span class="tile-label">Clean streak</span><b class="tile-value num">${st.current}</b><span class="tile-note">days</span></div>
          <div class="tile"><span class="tile-label">Best streak</span><b class="tile-value num">${st.best}</b><span class="tile-note">days</span></div>
          <div class="tile"><span class="tile-label">Clean this month</span><b class="tile-value num">${counts.clean}</b><span class="tile-note">days</span></div>
          <div class="tile tone-slip"><span class="tile-label">Slip days this month</span><b class="tile-value num">${counts.slip}</b><span class="tile-note">days</span></div>
        </section>
        <section class="panel" data-rise id="cal">${calendar(map, day)}</section>
        <section class="panel tone-protein" data-rise><header class="panel-head"><h2>Protein, last 14 days</h2><span class="count">grams</span></header><div class="chart-box" id="chart-protein"></div></section>
        <section class="panel tone-water" data-rise><header class="panel-head"><h2>Water, last 14 days</h2><span class="count">litres</span></header><div class="chart-box" id="chart-water"></div></section>
      </div>
    </div>`;

  mountPicker($("[data-picker]", root), { day, type: pickerType, onAdded: app.refresh });
  $("[data-picker]", root).addEventListener("click", (e) => {
    const seg = e.target.closest(".seg-btn");
    if (seg) pickerType = seg.dataset.value;
  });
  bindLog(root);
  $$("[data-go]", root).forEach((btn) => btn.addEventListener("click", () => { location.hash = `#/food/${addDays(day, Number(btn.dataset.go))}`; }));
  $(".date-pick input", root).addEventListener("change", (e) => { if (e.target.value) location.hash = `#/food/${validDay(e.target.value)}`; });
  const bindCal = () => $$("[data-cal]", root).forEach((btn) => btn.addEventListener("click", () => {
    calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + Number(btn.dataset.cal), 1);
    $("#cal", root).innerHTML = calendar(map, day);
    bindCal();
  }));
  bindCal();

  const label = (dd) => String(parseDay(dd).getDate());
  barChart($("#chart-protein", root), {
    items: last14.map((dd) => ({ label: label(dd), title: longDate(dd), value: Math.round(dayFood(dd, map).protein) })),
    target: g.protein, unit: "g",
  });
  barChart($("#chart-water", root), {
    items: last14.map((dd) => ({ label: label(dd), title: longDate(dd), value: dayFood(dd, map).water / 1000 })),
    target: g.water / 1000, unit: "L", format: (v) => trim(v, 2),
  });
  reveal(root);
}
