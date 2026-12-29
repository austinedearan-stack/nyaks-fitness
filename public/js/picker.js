import { state, addEntry, saveSettings, today, nowTime } from "./store.js";
import { catalog, inSeason } from "./foods.js";
import { $, $$, esc, ICON, segmented, toast, guard, trim, modal } from "./ui.js";

const TYPES = [
  { value: "fruit", label: "Fruit", tone: "fruit" },
  { value: "veg", label: "Veg", tone: "veg" },
  { value: "protein", label: "Protein", tone: "protein" },
  { value: "water", label: "Water", tone: "water" },
  { value: "slip", label: "Off plan", tone: "slip" },
];
const TAG = { fruit: "Fruit", veg: "Vegetable", protein: "Protein", slip: "Off plan" };

function chip(food, liked, month) {
  const meta = food.type === "protein" ? `${trim(food.protein)} g` : food.type === "fruit" && inSeason(food, month) ? "In season" : "";
  return `<button type="button" class="chip tone-${food.type}${liked ? " is-liked" : ""}" data-key="${esc(food.key)}">
    <b>${esc(food.name)}</b>${food.sw ? `<small>${esc(food.sw)}</small>` : ""}${meta ? `<i>${esc(meta)}</i>` : ""}
  </button>`;
}

function grouped(list, likes, month) {
  const groups = new Map();
  for (const food of list) {
    if (!groups.has(food.group)) groups.set(food.group, []);
    groups.get(food.group).push(food);
  }
  return [...groups.entries()].map(([name, foods]) =>
    `<p class="chip-group">${esc(name)}</p><div class="chips">${foods.map((f) => chip(f, likes.has(f.key), month)).join("")}</div>`
  ).join("");
}

export function mountPicker(root, { day, type = "fruit", onAdded }) {
  const view = { type, query: "", food: null, qty: 1 };
  const month = new Date().getMonth() + 1;
  root.innerHTML = `
    <div class="picker">
      ${segmented("type", TYPES, view.type)}
      <label class="search"><span class="sr">Search food</span><input type="search" placeholder="Search food" autocomplete="off" enterkeyhint="search"></label>
      <div class="picker-list"></div>
      <div class="picker-add"></div>
    </div>`;
  const list = $(".picker-list", root);
  const add = $(".picker-add", root);
  const search = $("input[type=search]", root);

  const done = (message, tone) => {
    toast(message, tone);
    view.food = null;
    view.qty = 1;
    renderAdd();
    onAdded?.();
  };

  const log = (food, qty, time) => guard(async () => {
    await addEntry("food", day, {
      type: food.type, name: food.name, key: food.key || "", qty, unit: food.unit || "1 serving",
      protein: (food.protein || 0) * qty, time,
    });
    done(food.type === "slip" ? `Slip logged: ${food.name}` : `${food.name} added`, food.type === "slip" ? "bad" : "ok");
  });

  const logWater = (ml) => guard(async () => {
    await addEntry("food", day, { type: "water", name: "Water", key: "water", qty: 1, unit: `${ml} ml`, ml, time: day === today() ? nowTime() : "" });
    done(`${ml} ml of water added`);
  });

  function renderList() {
    const cat = catalog(state.settings);
    const likes = new Set(state.settings.likes || []);
    const q = view.query.toLowerCase();
    const sortLiked = (foods) => [...foods].sort((a, b) => Number(likes.has(b.key)) - Number(likes.has(a.key)) || Number(inSeason(b, month)) - Number(inSeason(a, month)));

    if (q) {
      const hits = cat.all.filter((f) => f.name.toLowerCase().includes(q) || (f.sw || "").toLowerCase().includes(q));
      const exact = hits.some((f) => f.name.toLowerCase() === q);
      list.innerHTML = `
        <div class="results">${hits.map((f) => `<button type="button" class="result tone-${f.type}" data-key="${esc(f.key)}">
          <span class="swatch"></span><b>${esc(f.name)}</b>${f.sw ? `<small>${esc(f.sw)}</small>` : ""}<em>${TAG[f.type]}</em>
        </button>`).join("")}</div>
        ${exact ? "" : `<div class="unknown">
          <button type="button" class="btn btn-danger btn-sm" data-free>Log "${esc(view.query)}" as off plan</button>
          <button type="button" class="btn btn-ghost btn-sm" data-custom>Save as my own food</button>
        </div>`}`;
      return;
    }
    if (view.type === "fruit") list.innerHTML = `<div class="chips">${sortLiked(cat.fruits).map((f) => chip(f, likes.has(f.key), month)).join("")}</div>`;
    if (view.type === "veg") list.innerHTML = `<div class="chips">${sortLiked(cat.vegs).map((f) => chip(f, likes.has(f.key), month)).join("")}</div>`;
    if (view.type === "protein") list.innerHTML = grouped(sortLiked(cat.proteins), likes, month);
    if (view.type === "water") {
      list.innerHTML = `<div class="water-row">
        ${[250, 500, 750, 1000].map((ml) => `<button type="button" class="glass" data-ml="${ml}">${ICON.drop}<b>${ml >= 1000 ? "1 L" : `${ml} ml`}</b></button>`).join("")}
      </div>
      <form class="inline-form" data-water><label class="field"><span>Other amount, ml</span><input type="number" name="ml" min="50" max="5000" step="50" inputmode="numeric" required></label><button class="btn btn-water">Add water</button></form>`;
    }
    if (view.type === "slip") {
      list.innerHTML = `${grouped(cat.off, likes, month)}
      <form class="inline-form" data-freeform><label class="field"><span>Something else</span><input type="text" name="name" maxlength="80" required></label><button class="btn btn-danger">Log slip</button></form>`;
    }
  }

  function renderAdd() {
    const food = view.food;
    if (!food) {
      add.innerHTML = "";
      return;
    }
    const total = food.type === "protein" ? `${trim(food.protein * view.qty)} g protein` : food.type === "slip" ? "Breaks the clean day" : food.sw || "";
    add.innerHTML = `<form class="adder tone-${food.type}">
      <div class="adder-name"><b>${esc(food.name)}</b><small>${esc(total)}</small></div>
      <div class="stepper"><button type="button" data-step="-0.5" aria-label="Less">${ICON.minus}</button><output>${trim(view.qty)}</output><button type="button" data-step="0.5" aria-label="More">${ICON.plus}</button></div>
      <span class="adder-unit">× ${esc(food.unit)}</span>
      <label class="field field-time"><span class="sr">Time</span><input type="time" name="time" value="${day === today() ? nowTime() : ""}"></label>
      <button class="btn ${food.type === "slip" ? "btn-danger" : "btn-primary"}">${food.type === "slip" ? "Log slip" : "Add"}</button>
    </form>`;
    add.scrollIntoView({ block: "nearest", behavior: "smooth" });
  }

  function customForm(name) {
    const m = modal({
      title: "My own food",
      body: `<form class="form">
        <label class="field"><span>Name</span><input name="name" value="${esc(name)}" maxlength="60" required></label>
        <label class="field"><span>Counts as</span><select name="type"><option value="protein">Protein</option><option value="fruit">Fruit</option><option value="veg">Vegetable</option></select></label>
        <label class="field"><span>One serving is</span><input name="unit" value="1 serving" maxlength="40" required></label>
        <label class="field"><span>Protein in one serving, g</span><input name="protein" type="number" min="0" max="200" step="0.5" value="10" inputmode="decimal"></label>
        <div class="form-actions"><button class="btn btn-primary">Save food</button></div>
      </form>`,
    });
    $("form", m.el).addEventListener("submit", (e) => {
      e.preventDefault();
      const f = new FormData(e.target);
      const type = f.get("type");
      const item = {
        key: `my-${Date.now().toString(36)}`, name: String(f.get("name")).trim(), type,
        unit: String(f.get("unit")).trim(), protein: type === "protein" ? Number(f.get("protein")) || 0 : 0,
      };
      guard(async () => {
        await saveSettings({ custom: [...(state.settings.custom || []), item] });
        m.close();
        view.query = "";
        search.value = "";
        view.type = type;
        setSeg();
        view.food = { ...item, sw: "" };
        renderList();
        renderAdd();
      }, "Saved to your foods");
    });
  }

  const setSeg = () => $$(".seg-btn", root).forEach((b) => b.setAttribute("aria-selected", String(b.dataset.value === view.type)));

  root.addEventListener("click", (e) => {
    const seg = e.target.closest(".seg-btn");
    if (seg) {
      view.type = seg.dataset.value;
      view.query = "";
      search.value = "";
      view.food = null;
      setSeg();
      renderList();
      renderAdd();
      return;
    }
    const pick = e.target.closest("[data-key]");
    if (pick) {
      view.food = catalog(state.settings).all.find((f) => f.key === pick.dataset.key);
      view.qty = 1;
      $$("[data-key]", root).forEach((b) => b.classList.toggle("is-on", b === pick));
      renderAdd();
      return;
    }
    const glass = e.target.closest("[data-ml]");
    if (glass) return void logWater(Number(glass.dataset.ml));
    const step = e.target.closest("[data-step]");
    if (step) {
      view.qty = Math.max(0.5, Math.min(20, view.qty + Number(step.dataset.step)));
      renderAdd();
      return;
    }
    if (e.target.closest("[data-free]")) {
      view.food = { key: "", name: view.query.trim(), type: "slip", unit: "1 serving", protein: 0 };
      renderAdd();
      return;
    }
    if (e.target.closest("[data-custom]")) customForm(view.query.trim());
  });

  root.addEventListener("submit", (e) => {
    e.preventDefault();
    const form = e.target;
    if (form.matches("[data-water]")) return void logWater(Number(new FormData(form).get("ml")));
    if (form.matches("[data-freeform]")) {
      const name = String(new FormData(form).get("name")).trim();
      if (name) log({ key: "", name, type: "slip", unit: "1 serving", protein: 0 }, 1, day === today() ? nowTime() : "");
      return;
    }
    if (form.matches(".adder") && view.food) log(view.food, view.qty, String(new FormData(form).get("time") || ""));
  });

  search.addEventListener("input", () => {
    view.query = search.value.trim();
    view.food = null;
    renderList();
    renderAdd();
  });

  renderList();
}

export function openPicker(day, type, onAdded) {
  const m = modal({ title: "Add to today", body: `<div data-picker></div>`, wide: true });
  mountPicker($("[data-picker]", m.el), { day, type, onAdded });
  return m;
}
