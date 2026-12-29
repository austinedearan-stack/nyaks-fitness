import { ofKind, addEntry, updateEntry, removeEntry, nowTime } from "./store.js";
import { $, $$, esc, ICON, modal, guard, app, reveal, formData, DOW, WEEK, confirmBox } from "./ui.js";
import { SLOT_LABEL, SLOT_TONE, empty } from "./parts.js";
import { STARTER_WEEK } from "./foods.js";

const FULL = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
let mobileDay = new Date().getDay();

function blockForm(slot, dow) {
  const d = slot?.data || { title: "", type: "meal", start: "07:00", end: "", dow };
  const m = modal({
    title: slot ? "Edit block" : "New block",
    body: `<form class="form">
      <label class="field"><span>Title</span><input name="title" maxlength="60" value="${esc(d.title)}" required></label>
      <div class="form-row">
        <label class="field"><span>Starts</span><input type="time" name="start" value="${esc(d.start)}" required></label>
        <label class="field"><span>Ends</span><input type="time" name="end" value="${esc(d.end)}"></label>
      </div>
      <fieldset class="field"><legend>Type</legend><div class="pick-row">${Object.entries(SLOT_LABEL).map(([k, v]) =>
        `<label class="pick tone-${SLOT_TONE[k]}"><input type="radio" name="type" value="${k}" ${d.type === k ? "checked" : ""}><span><i class="swatch"></i>${v}</span></label>`).join("")}</div></fieldset>
      <fieldset class="field"><legend>${slot ? "Day" : "Days"}</legend><div class="pick-row">${WEEK.map((n) =>
        `<label class="pick"><input type="${slot ? "radio" : "checkbox"}" name="dow" value="${n}" ${n === d.dow ? "checked" : ""}><span>${DOW[n]}</span></label>`).join("")}</div></fieldset>
      <div class="form-actions">
        ${slot ? `<button class="btn btn-danger" type="button" data-remove>Delete</button>` : ""}
        <button class="btn btn-primary">${slot ? "Save block" : "Add block"}</button>
      </div>
    </form>`,
  });
  const form = $("form", m.el);
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = formData(form);
    const days = new FormData(form).getAll("dow").map(Number);
    if (!days.length) return;
    guard(async () => {
      const data = { title: f.title, type: f.type, start: f.start, end: f.end };
      if (slot) await updateEntry(slot.id, "", { ...data, dow: days[0] });
      else for (const n of days) await addEntry("slot", "", { ...data, dow: n });
      m.close();
      app.refresh();
    }, slot ? "Block saved" : "Block added");
  });
  $("[data-remove]", m.el)?.addEventListener("click", () => guard(async () => {
    await removeEntry(slot.id);
    m.close();
    app.refresh();
  }, "Block deleted"));
}

export function render(root) {
  const slots = ofKind("slot");
  const todayDow = new Date().getDay();
  const now = nowTime();
  const column = (n) => {
    const list = slots.filter((s) => s.data.dow === n).sort((a, b) => a.data.start.localeCompare(b.data.start));
    return `<section class="tt-day${n === todayDow ? " is-today" : ""}${n === mobileDay ? " is-shown" : ""}" data-dow="${n}">
      <header><h2>${FULL[n]}</h2><button class="icon-btn" type="button" data-new="${n}" aria-label="Add block on ${FULL[n]}">${ICON.plus}</button></header>
      <div class="tt-list">${list.map((s) => {
        const live = n === todayDow && s.data.start <= now && s.data.end && now < s.data.end;
        return `<button type="button" class="tt-block tone-${SLOT_TONE[s.data.type]}${live ? " is-now" : ""}" data-slot="${s.id}">
          <span class="num">${esc(s.data.start)}${s.data.end ? `<small>${esc(s.data.end)}</small>` : ""}</span>
          <b>${esc(s.data.title)}</b><em>${SLOT_LABEL[s.data.type]}</em>
        </button>`;
      }).join("") || `<p class="tt-none">Free</p>`}</div>
    </section>`;
  };
  root.innerHTML = `
    <header class="page-head" data-rise>
      <div><p class="eyebrow">Weekly routine</p><h1>Timetable</h1></div>
      <div class="head-actions">
        ${slots.length ? `<button class="btn btn-ghost" type="button" data-clear>Clear week</button>` : ""}
        <button class="btn btn-primary" type="button" data-new="${mobileDay}">${ICON.plus}New block</button>
      </div>
    </header>
    <ul class="legend legend-types" data-rise>${Object.entries(SLOT_LABEL).map(([k, v]) => `<li class="tone-${SLOT_TONE[k]}"><i class="swatch"></i>${v}</li>`).join("")}</ul>
    ${slots.length ? "" : `<div data-rise>${empty("The week is empty", `<button class="btn btn-primary" type="button" data-starter>Start from a sample week</button>`)}</div>`}
    <div class="day-tabs" role="tablist">${WEEK.map((n) => `<button type="button" role="tab" data-day="${n}" aria-selected="${n === mobileDay}" class="${n === todayDow ? "is-today" : ""}">${DOW[n]}</button>`).join("")}</div>
    <div class="tt" data-rise>${WEEK.map(column).join("")}</div>`;

  $$("[data-new]", root).forEach((b) => b.addEventListener("click", () => blockForm(null, Number(b.dataset.new))));
  $$("[data-slot]", root).forEach((b) => b.addEventListener("click", () => blockForm(slots.find((s) => s.id === b.dataset.slot))));
  $$("[data-day]", root).forEach((b) => b.addEventListener("click", () => {
    mobileDay = Number(b.dataset.day);
    $$("[data-day]", root).forEach((x) => x.setAttribute("aria-selected", String(x === b)));
    $$(".tt-day", root).forEach((x) => x.classList.toggle("is-shown", Number(x.dataset.dow) === mobileDay));
    $(".head-actions [data-new]", root).dataset.new = mobileDay;
  }));
  $("[data-starter]", root)?.addEventListener("click", () => guard(async () => {
    for (const block of STARTER_WEEK) {
      for (const dow of block.days) await addEntry("slot", "", { title: block.title, type: block.type, start: block.start, end: block.end, dow });
    }
    app.refresh();
  }, "Sample week added"));
  $("[data-clear]", root)?.addEventListener("click", () => guard(async () => {
    if (!(await confirmBox("Delete every block in the week?", "Clear week"))) return;
    for (const s of slots) await removeEntry(s.id);
    app.refresh();
  }));
  reveal(root);
}
