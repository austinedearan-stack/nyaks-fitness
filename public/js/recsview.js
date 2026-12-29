import { state, saveSettings, goals, today } from "./store.js";
import { $, $$, esc, ICON, switchRow, trim, guard, app, reveal } from "./ui.js";
import { recCard, bindRecs, empty } from "./parts.js";
import { nowCards, plate, swaps, patterns, seasonal } from "./recs.js";

function mealCard(p) {
  const grams = p.protein.protein * p.qty;
  const action = { foods: [{ key: p.protein.key, qty: p.qty }, ...(p.veg ? [{ key: p.veg.key, qty: 1 }] : []), { key: p.fruit.key, qty: 1 }], done: `${p.meal.name} logged` };
  return `<article class="meal" data-rise>
    <header><h3>${esc(p.meal.name)}</h3><time class="num">${esc(p.meal.time)}</time></header>
    <ul>
      <li class="tone-protein"><span class="swatch"></span><span><b>${esc(p.protein.name)}</b><small>${trim(p.qty)} × ${esc(p.protein.unit)}</small></span><em class="num">${trim(grams)} g</em></li>
      ${p.veg ? `<li class="tone-veg"><span class="swatch"></span><span><b>${esc(p.veg.name)}</b><small>${esc(p.veg.unit)}</small></span></li>` : ""}
      <li class="tone-fruit"><span class="swatch"></span><span><b>${esc(p.fruit.name)}</b><small>${esc(p.fruit.unit)}</small></span></li>
      <li class="tone-water"><span class="swatch"></span><span><b>Water</b><small>1 glass</small></span></li>
    </ul>
    <button type="button" class="btn btn-ghost btn-sm" data-rec='${esc(JSON.stringify(action))}'>${ICON.plus}Log this meal</button>
  </article>`;
}

export function render(root) {
  const on = state.settings.recs !== false;
  const head = `
    <header class="page-head" data-rise>
      <div><p class="eyebrow">Food and training</p><h1>Recommendations</h1></div>
      <div class="head-switch">${switchRow("recs-on", on ? "On" : "Off", on)}</div>
    </header>`;
  const bindSwitch = () => $("#recs-on", root).addEventListener("change", (e) => guard(async () => {
    await saveSettings({ recs: e.target.checked });
    app.refresh();
  }, e.target.checked ? "Recommendations on" : "Recommendations off"));

  if (!on) {
    root.innerHTML = `${head}<div data-rise>${empty("Recommendations are off")}</div>`;
    bindSwitch();
    reveal(root);
    return;
  }

  const meals = plate(today());
  const total = meals.reduce((n, p) => n + p.protein.protein * p.qty, 0);
  const swapList = swaps();
  const pat = patterns();
  const season = seasonal();
  const profiled = (state.settings.usual || []).length || (state.settings.likes || []).length;

  root.innerHTML = `${head}
    ${profiled ? "" : `<section class="panel banner" data-rise><p><b>Your food profile is empty.</b> Recommendations use every food in the list until you choose yours.</p><a class="btn btn-primary btn-sm" href="#/settings/food">Fill in food profile</a></section>`}
    <section class="block">
      <header class="block-head" data-rise><h2>Now</h2></header>
      <div class="rec-grid">${nowCards().map(recCard).join("")}</div>
    </section>
    <section class="block">
      <header class="block-head" data-rise><h2>Plate for today</h2><span class="count num">${trim(total)} g protein of ${trim(goals().protein)} g</span></header>
      <div class="meal-grid">${meals.map(mealCard).join("")}</div>
    </section>
    <div class="cols">
      <section class="panel" data-rise>
        <header class="panel-head"><h2>Swaps</h2><a class="link" href="#/settings/food">Edit usual foods</a></header>
        ${swapList.length ? `<ul class="swaps">${swapList.map((s) => `<li>
          <span class="swap-from"><b>${esc(s.from.name)}</b>${s.count ? `<small>logged ${s.count}×</small>` : ""}</span>
          <span class="swap-arrow">${ICON.right}</span>
          <span class="swap-to">${s.to.map((f) => `<i class="tone-${f.type}"><span class="swatch"></span>${esc(f.name)}</i>`).join("")}</span>
        </li>`).join("")}</ul>` : empty("No usual foods chosen yet")}
      </section>
      <div class="stack">
        <section class="panel" data-rise>
          <header class="panel-head"><h2>In season this month</h2></header>
          ${season.length ? `<div class="chips">${season.map((f) => `<span class="chip tone-fruit is-static"><b>${esc(f.name)}</b>${f.sw ? `<small>${esc(f.sw)}</small>` : ""}</span>`).join("")}</div>` : empty("Bananas, pawpaw and pineapple are sold all year")}
        </section>
        <section class="panel" data-rise>
          <header class="panel-head"><h2>Slip patterns</h2><span class="count">last 30 days</span></header>
          ${pat.length ? `<ul class="patterns">${pat.map((p) => `<li><b class="num">${esc(p.value)}</b><span>${esc(p.label)}</span></li>`).join("")}</ul>` : empty("Fewer than 3 slips in the last 30 days")}
        </section>
      </div>
    </div>`;
  bindSwitch();
  bindRecs(root);
  reveal(root);
}
