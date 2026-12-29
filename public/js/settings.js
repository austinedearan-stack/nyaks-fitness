import { state, api, saveSettings, addEntry, latestWeight, proteinFor, today, goals } from "./store.js";
import { $, $$, esc, ICON, switchRow, trim, guard, app, reveal, formData, toast } from "./ui.js";
import { PROTEINS, FRUITS, VEGETABLES, OFF_PLAN } from "./foods.js";
import { empty } from "./parts.js";

function toggles(name, items, selected, tone) {
  return `<div class="chips" data-toggle="${name}">${items.map((f) =>
    `<button type="button" class="chip tone-${tone}" data-key="${esc(f.key)}" aria-pressed="${selected.has(f.key)}"><b>${esc(f.name)}</b>${f.sw ? `<small>${esc(f.sw)}</small>` : ""}</button>`).join("")}</div>`;
}

function usualGroups(selected) {
  const groups = [...new Set(OFF_PLAN.map((o) => o.group))];
  return `<div data-toggle="usual">${groups.map((g) =>
    `<p class="chip-group">${esc(g)}</p><div class="chips">${OFF_PLAN.filter((o) => o.group === g).map((f) =>
      `<button type="button" class="chip tone-slip" data-key="${esc(f.key)}" aria-pressed="${selected.has(f.key)}"><b>${esc(f.name)}</b></button>`).join("")}</div>`).join("")}</div>`;
}

const picked = (root, name) => $$(`[data-toggle=${name}] [aria-pressed=true]`, root).map((b) => b.dataset.key);

function bindToggles(root) {
  root.addEventListener("click", (e) => {
    const chip = e.target.closest("[data-toggle] .chip");
    if (chip) chip.setAttribute("aria-pressed", String(chip.getAttribute("aria-pressed") !== "true"));
  });
}

function foodProfile(s) {
  const likes = new Set(s.likes || []);
  return `
    <h3 class="form-title">What you usually eat</h3>
    ${usualGroups(new Set(s.usual || []))}
    <label class="field"><span>Anything else you eat often</span><input name="usualOther" maxlength="300" value="${esc(s.usualOther || "")}"></label>
    <h3 class="form-title">Protein you can get easily</h3>
    ${toggles("likes-protein", PROTEINS, likes, "protein")}
    <h3 class="form-title">Vegetables you like</h3>
    ${toggles("likes-veg", VEGETABLES, likes, "veg")}
    <h3 class="form-title">Fruit you like</h3>
    ${toggles("likes-fruit", FRUITS, likes, "fruit")}`;
}

function targetFields(s, kg) {
  const g = goals();
  return `<div class="form-row">
      <label class="field"><span>Water a day, litres</span><input type="number" name="water" min="0.5" max="8" step="0.1" inputmode="decimal" value="${trim((s.waterGoal || g.water) / 1000)}" required></label>
      <label class="field"><span>Protein a day, g</span><input type="number" name="protein" min="20" max="400" step="5" inputmode="numeric" value="${s.proteinGoal || proteinFor(kg)}" required></label>
      <label class="field"><span>Fruit servings a day</span><input type="number" name="fruit" min="1" max="12" step="1" inputmode="numeric" value="${s.fruitGoal || g.fruit}" required></label>
    </div>`;
}

export function onboarding() {
  const layer = $("#layer");
  const wrap = document.createElement("div");
  wrap.className = "onboard";
  let step = 0;
  const steps = [
    { title: "Your body", body: () => `
        <div class="form-row">
          <label class="field"><span>Weight now, kg</span><input type="number" name="weightStart" min="20" max="400" step="0.1" inputmode="decimal"></label>
          <label class="field"><span>Goal weight, kg</span><input type="number" name="weightGoal" min="20" max="400" step="0.1" inputmode="decimal"></label>
          <label class="field"><span>Height, cm</span><input type="number" name="height" min="80" max="250" step="1" inputmode="numeric"></label>
        </div>` },
    { title: "What do you usually eat?", body: () => `${usualGroups(new Set())}
        <label class="field"><span>Anything else you eat often</span><input name="usualOther" maxlength="300"></label>` },
    { title: "What can you get easily?", body: () => `
        <h3 class="form-title">Protein</h3>${toggles("likes-protein", PROTEINS, new Set(), "protein")}
        <h3 class="form-title">Vegetables</h3>${toggles("likes-veg", VEGETABLES, new Set(), "veg")}
        <h3 class="form-title">Fruit</h3>${toggles("likes-fruit", FRUITS, new Set(), "fruit")}` },
    { title: "Daily targets", body: () => `${targetFields({}, Number($("[name=weightStart]", wrap)?.value) || null)}
        ${switchRow("ob-recs", "Recommendations", true, "Meal ideas, swaps and reminders")}` },
  ];
  wrap.innerHTML = `
    <form class="onboard-card" novalidate>
      <header><p class="eyebrow">Step <span data-n>1</span> of ${steps.length}</p><h2 data-title></h2><div class="onboard-bar"><i></i></div></header>
      ${steps.map((s, i) => `<section class="onboard-step" data-step="${i}" hidden>${i < 3 ? s.body() : ""}</section>`).join("")}
      <footer><button class="btn btn-ghost" type="button" data-back>Back</button><button class="btn btn-primary" type="submit" data-next>Next</button></footer>
    </form>`;
  const form = $("form", wrap);
  const show = () => {
    if (step === 3) $("[data-step='3']", wrap).innerHTML = steps[3].body();
    $$(".onboard-step", wrap).forEach((el, i) => { el.hidden = i !== step; });
    $("[data-n]", wrap).textContent = step + 1;
    $("[data-title]", wrap).textContent = steps[step].title;
    $(".onboard-bar i", wrap).style.width = `${((step + 1) / steps.length) * 100}%`;
    $("[data-back]", wrap).style.visibility = step ? "visible" : "hidden";
    $("[data-next]", wrap).textContent = step === steps.length - 1 ? "Start tracking" : "Next";
    $(".onboard-card", wrap).scrollTop = 0;
  };
  bindToggles(wrap);
  $("[data-back]", wrap).addEventListener("click", () => { step -= 1; show(); });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    if (step < steps.length - 1) {
      step += 1;
      show();
      return;
    }
    const f = formData(form);
    guard(async () => {
      await saveSettings({
        onboarded: true,
        recs: $("#ob-recs", wrap).checked,
        weightStart: f.weightStart || null, weightGoal: f.weightGoal || null, height: f.height || null,
        waterGoal: Math.round(Number(f.water) * 1000), proteinGoal: f.protein, fruitGoal: f.fruit,
        usual: picked(wrap, "usual"), usualOther: f.usualOther,
        likes: [...picked(wrap, "likes-protein"), ...picked(wrap, "likes-veg"), ...picked(wrap, "likes-fruit")],
      });
      if (f.weightStart && !latestWeight().last) await addEntry("weight", today(), { kg: f.weightStart });
      wrap.remove();
      document.body.classList.remove("locked");
      app.refresh();
    });
  });
  document.body.classList.add("locked");
  layer.append(wrap);
  show();
}

export function render(root, arg) {
  const s = state.settings;
  const { last } = latestWeight();
  const custom = s.custom || [];
  root.innerHTML = `
    <header class="page-head" data-rise>
      <div><p class="eyebrow">@${esc(state.user.username)}</p><h1>Settings</h1></div>
      <button class="btn btn-ghost" type="button" data-out>${ICON.out}Sign out</button>
    </header>
    <div class="cols">
      <div class="stack">
        <section class="panel" data-rise>
          <header class="panel-head"><h2>Targets</h2></header>
          <form class="form" id="targets">
            ${targetFields(s, last?.data.kg)}
            <div class="form-row">
              <label class="field"><span>Start weight, kg</span><input type="number" name="weightStart" min="20" max="400" step="0.1" inputmode="decimal" value="${s.weightStart ?? ""}"></label>
              <label class="field"><span>Goal weight, kg</span><input type="number" name="weightGoal" min="20" max="400" step="0.1" inputmode="decimal" value="${s.weightGoal ?? ""}"></label>
              <label class="field"><span>Height, cm</span><input type="number" name="height" min="80" max="250" inputmode="numeric" value="${s.height ?? ""}"></label>
            </div>
            <div class="form-actions">${last ? `<button class="btn btn-ghost" type="button" data-suggest>Protein for ${trim(last.data.kg)} kg</button>` : ""}<button class="btn btn-primary">Save targets</button></div>
          </form>
        </section>
        <section class="panel" data-rise>
          <header class="panel-head"><h2>Recommendations</h2></header>
          ${switchRow("set-recs", "Show recommendations", s.recs !== false, "Meal ideas, swaps and reminders")}
        </section>
        <section class="panel" data-rise>
          <header class="panel-head"><h2>My foods</h2><span class="count num">${custom.length}</span></header>
          ${custom.length ? `<ul class="log">${custom.map((c) => `<li class="log-row tone-${c.type}"><span class="swatch"></span><span class="log-name"><b>${esc(c.name)}</b><small>${esc(c.unit)}</small></span><span class="log-meta num">${c.type === "protein" ? `${trim(c.protein)} g` : c.type === "veg" ? "Vegetable" : "Fruit"}</span><button class="icon-btn" type="button" data-custom-del="${esc(c.key)}" aria-label="Delete ${esc(c.name)}">${ICON.trash}</button></li>`).join("")}</ul>` : empty("Foods you add yourself appear here")}
        </section>
        <section class="panel" data-rise>
          <header class="panel-head"><h2>Account</h2></header>
          <form class="form" id="profile">
            <label class="field"><span>Name</span><input name="name" maxlength="40" value="${esc(state.user.name)}" required></label>
            <div class="form-actions"><button class="btn btn-secondary">Save name</button></div>
          </form>
          <form class="form" id="password">
            <div class="form-row">
              <label class="field"><span>Current password</span><input type="password" name="current" autocomplete="current-password" required></label>
              <label class="field"><span>New password</span><input type="password" name="next" autocomplete="new-password" minlength="8" required></label>
            </div>
            <div class="form-actions"><button class="btn btn-ghost" type="button" data-export>Download my data</button><button class="btn btn-secondary">Change password</button></div>
          </form>
        </section>
      </div>
      <section class="panel" data-rise id="food-profile">
        <header class="panel-head"><h2>Food profile</h2></header>
        <form class="form" id="profile-food">${foodProfile(s)}<div class="form-actions"><button class="btn btn-primary">Save food profile</button></div></form>
      </section>
    </div>`;

  bindToggles($("#profile-food", root));
  $("#targets", root).addEventListener("submit", (e) => {
    e.preventDefault();
    const f = formData(e.target);
    guard(() => saveSettings({
      waterGoal: Math.round(Number(f.water) * 1000), proteinGoal: f.protein, fruitGoal: f.fruit,
      weightStart: f.weightStart || null, weightGoal: f.weightGoal || null, height: f.height || null,
    }), "Targets saved");
  });
  $("[data-suggest]", root)?.addEventListener("click", () => { $("#targets [name=protein]", root).value = proteinFor(last.data.kg); });
  $("#set-recs", root).addEventListener("change", (e) => guard(async () => {
    await saveSettings({ recs: e.target.checked });
    app.nav();
  }, e.target.checked ? "Recommendations on" : "Recommendations off"));
  $("#profile-food", root).addEventListener("submit", (e) => {
    e.preventDefault();
    guard(() => saveSettings({
      usual: picked(root, "usual"), usualOther: formData(e.target).usualOther,
      likes: [...picked(root, "likes-protein"), ...picked(root, "likes-veg"), ...picked(root, "likes-fruit")],
    }), "Food profile saved");
  });
  $$("[data-custom-del]", root).forEach((b) => b.addEventListener("click", () => guard(async () => {
    await saveSettings({ custom: custom.filter((c) => c.key !== b.dataset.customDel) });
    app.refresh();
  }, "Food deleted")));
  $("#profile", root).addEventListener("submit", (e) => {
    e.preventDefault();
    guard(async () => {
      const { name } = await api("/api/account", { method: "PUT", body: formData(e.target) });
      state.user.name = name;
      app.nav();
    }, "Name saved");
  });
  $("#password", root).addEventListener("submit", (e) => {
    e.preventDefault();
    guard(async () => {
      await api("/api/account/password", { method: "POST", body: formData(e.target) });
      e.target.reset();
    }, "Password changed");
  });
  $("[data-export]", root).addEventListener("click", () => {
    const blob = new Blob([JSON.stringify({ exported: new Date().toISOString(), user: state.user, settings: state.settings, entries: state.entries }, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `nyaks-fitness-${today()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
    toast("Data downloaded");
  });
  $("[data-out]", root).addEventListener("click", () => guard(async () => {
    await api("/api/auth/logout", { method: "POST" });
    location.replace("/login");
  }));
  if (arg === "food") $("#food-profile", root).scrollIntoView({ block: "start" });
  reveal(root);
}
