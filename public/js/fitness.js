import { state, ofKind, addEntry, updateEntry, removeEntry, uploadPhoto, today, addDays, latestWeight, weekStart } from "./store.js";
import { $, $$, esc, ICON, segmented, fullDate, shortDate, trim, plural, lineChart, barChart, guard, app, reveal, formData, confirmBox, modal } from "./ui.js";
import { empty } from "./parts.js";
import { EXERCISES } from "./foods.js";

const TABS = [
  { value: "weight", label: "Weight" },
  { value: "workouts", label: "Workouts" },
  { value: "measurements", label: "Measurements" },
  { value: "photos", label: "Photos" },
];
const WORKOUT_TYPES = { strength: "Strength", cardio: "Cardio", home: "Home", stretch: "Stretch", sport: "Sport" };
const PARTS = [["waist", "Waist"], ["chest", "Chest"], ["hips", "Hips"], ["arm", "Arm"], ["thigh", "Thigh"]];
const VIEWS = { front: "Front", side: "Side", back: "Back" };

let editing = null;
let compareView = "front";

const byDay = (list) => [...list].sort((a, b) => a.day.localeCompare(b.day) || a.created.localeCompare(b.created));
const signed = (n, digits = 1) => `${n > 0 ? "+" : ""}${trim(n, digits)}`;

function del(id, title) {
  return guard(async () => {
    if (!(await confirmBox(title))) return;
    await removeEntry(id);
    app.refresh();
  });
}

function weight(root) {
  const { list, first, last } = latestWeight();
  const goal = state.settings.weightGoal || null;
  const start = state.settings.weightStart || first?.data.kg || null;
  const change = last && start ? last.data.kg - start : null;
  const toGo = last && goal ? last.data.kg - goal : null;
  root.innerHTML = `
    <div class="cols cols-form">
      <section class="panel tone-body" data-rise>
        <header class="panel-head"><h2>Weigh-in</h2></header>
        <form class="form" id="weigh">
          <label class="field"><span>Date</span><input type="date" name="day" value="${today()}" max="${today()}" required></label>
          <label class="field"><span>Weight, kg</span><input type="number" name="kg" min="20" max="400" step="0.1" inputmode="decimal" value="${last ? trim(last.data.kg) : ""}" required></label>
          <div class="form-actions"><button class="btn btn-primary">Save weight</button></div>
        </form>
      </section>
      <section class="tiles tiles-4" data-rise>
        <div class="tile"><span class="tile-label">Start</span><b class="tile-value num">${start ? `${trim(start)}<small>kg</small>` : "—"}</b></div>
        <div class="tile tone-body"><span class="tile-label">Now</span><b class="tile-value num">${last ? `${trim(last.data.kg)}<small>kg</small>` : "—"}</b><span class="tile-note">${last ? esc(shortDate(last.day)) : ""}</span></div>
        <div class="tile"><span class="tile-label">Change</span><b class="tile-value num">${change === null ? "—" : `${signed(change)}<small>kg</small>`}</b></div>
        <div class="tile tone-lime"><span class="tile-label">Goal</span><b class="tile-value num">${goal ? `${trim(goal)}<small>kg</small>` : "—"}</b><span class="tile-note">${toGo === null ? `<a class="link" href="#/settings">Set a goal</a>` : Math.abs(toGo) < 0.05 ? "Reached" : `${trim(Math.abs(toGo))} kg to go`}</span></div>
      </section>
    </div>
    <section class="panel tone-body" data-rise><header class="panel-head"><h2>Weight over time</h2><span class="count">kg</span></header><div class="chart-box" id="chart-weight"></div></section>
    <section class="panel" data-rise>
      <header class="panel-head"><h2>Weigh-ins</h2><span class="count num">${list.length}</span></header>
      ${list.length ? `<table class="table"><thead><tr><th>Date</th><th class="r">Weight</th><th class="r">Change</th><th></th></tr></thead><tbody>
        ${[...list].reverse().map((w, i, arr) => {
          const prev = arr[i + 1];
          return `<tr><td>${esc(fullDate(w.day))}</td><td class="r num">${trim(w.data.kg)} kg</td><td class="r num">${prev ? signed(w.data.kg - prev.data.kg) : "—"}</td>
            <td class="r"><button class="icon-btn" type="button" data-del="${w.id}" aria-label="Delete weigh-in of ${esc(fullDate(w.day))}">${ICON.trash}</button></td></tr>`;
        }).join("")}</tbody></table>` : empty("No weigh-ins yet")}
    </section>`;
  lineChart($("#chart-weight", root), { points: list.map((w) => ({ x: w.day, y: w.data.kg })), goal, unit: "kg" });
  $("#weigh", root).addEventListener("submit", (e) => {
    e.preventDefault();
    const f = formData(e.target);
    guard(async () => {
      const same = list.find((w) => w.day === f.day);
      if (same) await updateEntry(same.id, f.day, { kg: f.kg });
      else await addEntry("weight", f.day, { kg: f.kg });
      app.refresh();
    }, "Weight saved");
  });
  $$("[data-del]", root).forEach((b) => b.addEventListener("click", () => del(b.dataset.del, "Delete this weigh-in?")));
}

function exerciseRow(e = {}) {
  return `<div class="ex-row">
    <label class="field"><span>Exercise</span><input name="ex-name" list="exercises" value="${esc(e.name || "")}" maxlength="60"></label>
    <label class="field"><span>Sets</span><input name="ex-sets" type="number" min="0" max="50" inputmode="numeric" value="${e.sets || ""}"></label>
    <label class="field"><span>Reps</span><input name="ex-reps" type="number" min="0" max="500" inputmode="numeric" value="${e.reps || ""}"></label>
    <label class="field"><span>Kg</span><input name="ex-kg" type="number" min="0" max="1000" step="0.5" inputmode="decimal" value="${e.kg || ""}"></label>
    <button class="icon-btn" type="button" data-ex-del aria-label="Remove exercise">${ICON.x}</button>
  </div>`;
}

function workouts(root) {
  const list = byDay(ofKind("workout"));
  const edit = editing ? list.find((w) => w.id === editing) : null;
  const week = weekStart(today());
  const weeks = Array.from({ length: 8 }, (_, i) => addDays(week, (i - 7) * 7));
  const thisWeek = list.filter((w) => w.day >= week);
  const d = edit?.data || { title: "", type: "strength", minutes: "", exercises: [{}], note: "" };
  root.innerHTML = `
    <div class="cols cols-form">
      <section class="panel tone-move" data-rise>
        <header class="panel-head"><h2>${edit ? "Edit workout" : "Log a workout"}</h2>${edit ? `<button class="btn btn-ghost btn-sm" type="button" data-cancel>Cancel</button>` : ""}</header>
        <form class="form" id="workout">
          <div class="form-row">
            <label class="field"><span>Date</span><input type="date" name="day" value="${edit?.day || today()}" max="${today()}" required></label>
            <label class="field"><span>Type</span><select name="type">${Object.entries(WORKOUT_TYPES).map(([k, v]) => `<option value="${k}" ${d.type === k ? "selected" : ""}>${v}</option>`).join("")}</select></label>
            <label class="field"><span>Minutes</span><input type="number" name="minutes" min="0" max="600" inputmode="numeric" value="${d.minutes || ""}"></label>
          </div>
          <label class="field"><span>Title</span><input name="title" maxlength="80" value="${esc(d.title)}" placeholder="Leg day" required></label>
          <div id="ex-list">${(d.exercises.length ? d.exercises : [{}]).map(exerciseRow).join("")}</div>
          <datalist id="exercises">${EXERCISES.map((x) => `<option value="${x}">`).join("")}</datalist>
          <button class="btn btn-ghost btn-sm" type="button" data-ex-add>${ICON.plus}Exercise</button>
          <label class="field"><span>Notes</span><textarea name="note" maxlength="500" rows="2">${esc(d.note)}</textarea></label>
          <div class="form-actions"><button class="btn btn-primary">${edit ? "Save changes" : "Save workout"}</button></div>
        </form>
      </section>
      <div class="stack">
        <section class="tiles" data-rise>
          <div class="tile tone-move"><span class="tile-label">This week</span><b class="tile-value num">${thisWeek.length}</b><span class="tile-note">${plural(thisWeek.reduce((n, w) => n + (w.data.minutes || 0), 0), "minute")}</span></div>
          <div class="tile"><span class="tile-label">All time</span><b class="tile-value num">${list.length}</b><span class="tile-note">workouts</span></div>
        </section>
        <section class="panel tone-move" data-rise><header class="panel-head"><h2>Workouts per week</h2><span class="count">last 8 weeks</span></header><div class="chart-box" id="chart-workouts"></div></section>
      </div>
    </div>
    <section class="block">
      <header class="block-head" data-rise><h2>History</h2><span class="count num">${list.length}</span></header>
      ${list.length ? `<div class="card-grid">${[...list].reverse().map((w) => `<article class="wcard" data-rise>
        <header><span class="tag tone-move">${WORKOUT_TYPES[w.data.type]}</span><time>${esc(fullDate(w.day))}</time></header>
        <h3>${esc(w.data.title)}</h3>
        ${w.data.minutes ? `<p class="wcard-min num">${w.data.minutes} min</p>` : ""}
        ${w.data.exercises.length ? `<ul class="ex-list">${w.data.exercises.map((x) => `<li><span>${esc(x.name)}</span><b class="num">${[x.sets && x.reps ? `${x.sets} × ${x.reps}` : x.reps ? `${x.reps} reps` : "", x.kg ? `${trim(x.kg)} kg` : ""].filter(Boolean).join(", ")}</b></li>`).join("")}</ul>` : ""}
        ${w.data.note ? `<p class="wcard-note">${esc(w.data.note)}</p>` : ""}
        <footer><button class="btn btn-ghost btn-sm" type="button" data-edit="${w.id}">${ICON.edit}Edit</button><button class="icon-btn" type="button" data-del="${w.id}" aria-label="Delete ${esc(w.data.title)}">${ICON.trash}</button></footer>
      </article>`).join("")}</div>` : empty("No workouts logged yet")}
    </section>`;

  barChart($("#chart-workouts", root), {
    items: weeks.map((ws) => ({ label: shortDate(ws), title: `Week of ${fullDate(ws)}`, value: list.filter((w) => w.day >= ws && w.day < addDays(ws, 7)).length })),
    unit: "workouts", format: (v) => trim(v, 0),
  });
  const form = $("#workout", root);
  form.addEventListener("click", (e) => {
    if (e.target.closest("[data-ex-add]")) $("#ex-list", form).insertAdjacentHTML("beforeend", exerciseRow());
    const rm = e.target.closest("[data-ex-del]");
    if (rm) rm.closest(".ex-row").remove();
  });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = formData(form);
    const exercises = $$(".ex-row", form).map((row) => ({
      name: $("[name=ex-name]", row).value.trim(), sets: $("[name=ex-sets]", row).value, reps: $("[name=ex-reps]", row).value, kg: $("[name=ex-kg]", row).value,
    })).filter((x) => x.name);
    const data = { title: f.title, type: f.type, minutes: f.minutes, exercises, note: f.note };
    guard(async () => {
      if (edit) await updateEntry(edit.id, f.day, data);
      else await addEntry("workout", f.day, data);
      editing = null;
      app.refresh();
    }, "Workout saved");
  });
  $("[data-cancel]", root)?.addEventListener("click", () => { editing = null; app.refresh(); });
  $$("[data-edit]", root).forEach((b) => b.addEventListener("click", () => {
    editing = b.dataset.edit;
    app.refresh();
    window.scrollTo({ top: 0, behavior: "smooth" });
  }));
  $$("[data-del]", root).forEach((b) => b.addEventListener("click", () => del(b.dataset.del, "Delete this workout?")));
}

function measurements(root) {
  const list = byDay(ofKind("measure"));
  const first = list[0];
  const last = list[list.length - 1];
  const cell = (m, key) => {
    const v = m.data[key];
    if (v === undefined) return `<td class="r num">—</td>`;
    const base = list.find((x) => x.data[key] !== undefined);
    const diff = base && base !== m ? v - base.data[key] : null;
    return `<td class="r num">${trim(v)}${diff === null || Math.abs(diff) < 0.05 ? "" : `<small class="${diff < 0 ? "down" : "up"}">${signed(diff)}</small>`}</td>`;
  };
  root.innerHTML = `
    <div class="cols cols-form">
      <section class="panel tone-body" data-rise>
        <header class="panel-head"><h2>Measure</h2><span class="count">cm</span></header>
        <form class="form" id="measure">
          <label class="field"><span>Date</span><input type="date" name="day" value="${today()}" max="${today()}" required></label>
          <div class="form-row form-row-5">${PARTS.map(([k, label]) => `<label class="field"><span>${label}</span><input type="number" name="${k}" min="10" max="300" step="0.1" inputmode="decimal" placeholder="${last?.data[k] ? trim(last.data[k]) : ""}"></label>`).join("")}</div>
          <div class="form-actions"><button class="btn btn-primary">Save measurements</button></div>
        </form>
      </section>
      <section class="tiles tiles-5" data-rise>
        ${PARTS.map(([k, label]) => {
          const a = list.find((x) => x.data[k] !== undefined);
          const b = [...list].reverse().find((x) => x.data[k] !== undefined);
          const diff = a && b && a !== b ? b.data[k] - a.data[k] : null;
          return `<div class="tile"><span class="tile-label">${label}</span><b class="tile-value num">${b ? `${trim(b.data[k])}<small>cm</small>` : "—"}</b><span class="tile-note">${diff === null ? "" : `${signed(diff)} cm since ${esc(shortDate(a.day))}`}</span></div>`;
        }).join("")}
      </section>
    </div>
    <section class="panel" data-rise>
      <header class="panel-head"><h2>All measurements</h2><span class="count">${first ? `change since ${esc(shortDate(first.day))}` : ""}</span></header>
      ${list.length ? `<div class="table-scroll"><table class="table"><thead><tr><th>Date</th>${PARTS.map(([, label]) => `<th class="r">${label}</th>`).join("")}<th></th></tr></thead><tbody>
        ${[...list].reverse().map((m) => `<tr><td>${esc(fullDate(m.day))}</td>${PARTS.map(([k]) => cell(m, k)).join("")}
          <td class="r"><button class="icon-btn" type="button" data-del="${m.id}" aria-label="Delete measurements of ${esc(fullDate(m.day))}">${ICON.trash}</button></td></tr>`).join("")}
      </tbody></table></div>` : empty("No measurements yet")}
    </section>`;
  $("#measure", root).addEventListener("submit", (e) => {
    e.preventDefault();
    const { day, ...data } = formData(e.target);
    guard(async () => {
      await addEntry("measure", day, data);
      app.refresh();
    }, "Measurements saved");
  });
  $$("[data-del]", root).forEach((b) => b.addEventListener("click", () => del(b.dataset.del, "Delete these measurements?")));
}

function photos(root) {
  const list = byDay(ofKind("photo"));
  const ofView = list.filter((p) => p.data.view === compareView);
  const a = ofView[0];
  const b = ofView[ofView.length - 1];
  const frame = (p, label) => `<figure class="compare-frame"><img src="/img/${p.data.photo}" alt="${VIEWS[p.data.view]} view, ${esc(fullDate(p.day))}" loading="lazy"><figcaption><b>${label}</b>${esc(fullDate(p.day))}</figcaption></figure>`;
  root.innerHTML = `
    <div class="cols cols-form">
      <section class="panel tone-body" data-rise>
        <header class="panel-head"><h2>Add a photo</h2></header>
        <form class="form" id="photo">
          <div class="form-row">
            <label class="field"><span>Date</span><input type="date" name="day" value="${today()}" max="${today()}" required></label>
            <label class="field"><span>View</span><select name="view">${Object.entries(VIEWS).map(([k, v]) => `<option value="${k}">${v}</option>`).join("")}</select></label>
          </div>
          <label class="file"><input type="file" name="file" accept="image/*" required><span>${ICON.camera}<b>Choose photo</b><small data-file-name>JPEG or PNG</small></span></label>
          <div class="form-actions"><button class="btn btn-primary">Save photo</button></div>
        </form>
      </section>
      <section class="panel" data-rise>
        <header class="panel-head"><h2>First and latest</h2>${segmented("view", Object.entries(VIEWS).map(([value, label]) => ({ value, label })), compareView)}</header>
        ${a && b && a !== b ? `<div class="compare">${frame(a, "First")}${frame(b, "Latest")}</div>` : a ? `<div class="compare">${frame(a, "First")}</div>` : empty(`No ${VIEWS[compareView].toLowerCase()} photos yet`)}
      </section>
    </div>
    <section class="block">
      <header class="block-head" data-rise><h2>All photos</h2><span class="count num">${list.length}</span></header>
      ${list.length ? `<div class="photo-grid">${[...list].reverse().map((p) => `<figure class="photo" data-rise>
        <button type="button" class="photo-open" data-open="${p.data.photo}" aria-label="Open photo of ${esc(fullDate(p.day))}"><img src="/img/${p.data.photo}" alt="${VIEWS[p.data.view]} view, ${esc(fullDate(p.day))}" loading="lazy"></button>
        <figcaption><span><b>${esc(fullDate(p.day))}</b>${VIEWS[p.data.view]}</span><button class="icon-btn" type="button" data-del="${p.id}" aria-label="Delete photo of ${esc(fullDate(p.day))}">${ICON.trash}</button></figcaption>
      </figure>`).join("")}</div>` : empty("No progress photos yet")}
    </section>`;
  const form = $("#photo", root);
  $("[name=file]", form).addEventListener("change", (e) => { $("[data-file-name]", form).textContent = e.target.files[0]?.name || "JPEG or PNG"; });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = new FormData(form);
    const btn = $("button.btn-primary", form);
    btn.disabled = true;
    btn.textContent = "Saving";
    guard(async () => {
      const photo = await uploadPhoto(f.get("file"));
      await addEntry("photo", f.get("day"), { photo, view: f.get("view") });
      app.refresh();
    }, "Photo saved").finally(() => { btn.disabled = false; btn.textContent = "Save photo"; });
  });
  $$("[data-seg=view] .seg-btn", root).forEach((b) => b.addEventListener("click", () => { compareView = b.dataset.value; app.refresh(); }));
  $$("[data-open]", root).forEach((b) => b.addEventListener("click", () => modal({ title: "Photo", wide: true, body: `<img class="photo-full" src="/img/${b.dataset.open}" alt="">` })));
  $$("[data-del]", root).forEach((b) => b.addEventListener("click", () => del(b.dataset.del, "Delete this photo?")));
}

export function render(root, arg) {
  const tab = TABS.some((t) => t.value === arg) ? arg : "weight";
  root.innerHTML = `
    <header class="page-head" data-rise>
      <div><p class="eyebrow">Body and training</p><h1>Fitness</h1></div>
      ${segmented("tab", TABS, tab)}
    </header>
    <div class="stack" id="tab"></div>`;
  $$("[data-seg=tab] .seg-btn", root).forEach((b) => b.addEventListener("click", () => { editing = null; location.hash = `#/fitness/${b.dataset.value}`; }));
  ({ weight, workouts, measurements, photos })[tab]($("#tab", root));
  reveal(root);
}
