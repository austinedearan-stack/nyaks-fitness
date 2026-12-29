import { ofKind, addEntry, updateEntry, removeEntry, uploadPhoto, today, daysBetween } from "./store.js";
import { $, $$, esc, ICON, modal, guard, app, reveal, formData, fullDate, plural } from "./ui.js";
import { empty } from "./parts.js";

const COLORS = ["lime", "fruit", "protein", "water", "move", "body", "slip"];
const TITLES = { image: "Picture", goal: "Goal", words: "Words" };

const sorted = () => ofKind("vision").sort((a, b) => a.data.pos - b.data.pos || a.created.localeCompare(b.created));

function swatches(value) {
  return `<fieldset class="field"><legend>Colour</legend><div class="pick-row">${COLORS.map((c) =>
    `<label class="pick pick-color tone-${c}"><input type="radio" name="color" value="${c}" ${c === value ? "checked" : ""}><span><i class="swatch"></i><span class="sr">${c}</span></span></label>`).join("")}</div></fieldset>`;
}

function cardForm(type, card) {
  const d = card?.data || { type, title: "", text: "", photo: "", color: COLORS[sorted().length % COLORS.length], by: "", done: false, pos: 0 };
  const fields = {
    image: `<label class="file"><input type="file" name="file" accept="image/*" ${card ? "" : "required"}><span>${ICON.camera}<b>${card ? "Replace picture" : "Choose picture"}</b><small data-file-name>JPEG or PNG</small></span></label>
      <label class="field"><span>Caption</span><input name="title" maxlength="120" value="${esc(d.title)}"></label>`,
    goal: `<label class="field"><span>Goal</span><input name="title" maxlength="120" value="${esc(d.title)}" placeholder="72 kg" required></label>
      <label class="field"><span>Why it matters</span><textarea name="text" maxlength="400" rows="3">${esc(d.text)}</textarea></label>
      <label class="field"><span>Target date</span><input type="date" name="by" value="${esc(d.by)}"></label>`,
    words: `<label class="field"><span>Words</span><textarea name="title" maxlength="120" rows="3" required>${esc(d.title)}</textarea></label>
      <label class="field"><span>From</span><input name="text" maxlength="400" value="${esc(d.text)}"></label>`,
  };
  const m = modal({
    title: card ? `Edit ${TITLES[d.type].toLowerCase()}` : `New ${TITLES[type].toLowerCase()}`,
    body: `<form class="form">${fields[d.type]}${swatches(d.color)}
      ${card ? `<div class="form-row"><button class="btn btn-secondary" type="button" data-shift="-1">${ICON.left}Move earlier</button><button class="btn btn-secondary" type="button" data-shift="1">Move later${ICON.right}</button></div>` : ""}
      <div class="form-actions">${card ? `<button class="btn btn-danger" type="button" data-remove>Delete</button>` : ""}<button class="btn btn-primary">${card ? "Save card" : "Add to board"}</button></div>
    </form>`,
  });
  const form = $("form", m.el);
  $("[name=file]", form)?.addEventListener("change", (e) => { $("[data-file-name]", form).textContent = e.target.files[0]?.name || "JPEG or PNG"; });
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = formData(form);
    const btn = $(".btn-primary", form);
    btn.disabled = true;
    guard(async () => {
      const file = new FormData(form).get("file");
      const photo = file && file.size ? await uploadPhoto(file, 1400) : d.photo;
      const list = sorted();
      const data = { type: d.type, title: f.title || "", text: f.text || "", by: f.by || "", color: f.color || d.color, photo, done: d.done, pos: card ? d.pos : (list.length ? list[list.length - 1].data.pos + 1 : 0) };
      if (card) await updateEntry(card.id, "", data);
      else await addEntry("vision", "", data);
      m.close();
      app.refresh();
    }, card ? "Card saved" : "Added to the board").finally(() => { btn.disabled = false; });
  });
  $("[data-remove]", m.el)?.addEventListener("click", () => guard(async () => {
    await removeEntry(card.id);
    m.close();
    app.refresh();
  }, "Card deleted"));
  $$("[data-shift]", m.el).forEach((b) => b.addEventListener("click", () => guard(async () => {
    await shift(card.id, Number(b.dataset.shift));
    app.refresh();
  })));
}

async function shift(id, by) {
  const ids = sorted().map((c) => c.id);
  const i = ids.indexOf(id);
  const j = i + by;
  if (j < 0 || j >= ids.length) return;
  [ids[i], ids[j]] = [ids[j], ids[i]];
  await reorder(ids);
}

function cardHtml(c, i) {
  const d = c.data;
  const tools = `<div class="vcard-tools">
    <button class="icon-btn" type="button" data-move="-1" data-id="${c.id}" aria-label="Move earlier">${ICON.left}</button>
    <button class="icon-btn" type="button" data-move="1" data-id="${c.id}" aria-label="Move later">${ICON.right}</button>
    <button class="icon-btn" type="button" data-edit="${c.id}" aria-label="Edit card">${ICON.edit}</button>
  </div>`;
  const tilt = ["-1.2deg", "0.8deg", "-0.5deg", "1.4deg", "0deg"][i % 5];
  if (d.type === "image") {
    return `<article class="vcard vcard-image tone-${d.color}" draggable="true" data-card="${c.id}" data-rise style="--tilt:${tilt}">
      <img src="/img/${d.photo}" alt="${esc(d.title || "Vision board picture")}" loading="lazy" draggable="false">
      ${d.title ? `<p class="vcard-caption">${esc(d.title)}</p>` : ""}${tools}
    </article>`;
  }
  if (d.type === "goal") {
    const left = d.by ? daysBetween(today(), d.by) : null;
    const when = d.done ? "Done" : left === null ? "" : left < 0 ? `${plural(-left, "day")} past ${fullDate(d.by)}` : left === 0 ? "Due today" : `${plural(left, "day")} left`;
    return `<article class="vcard vcard-goal cfield tone-${d.color}${d.done ? " is-done" : ""}" draggable="true" data-card="${c.id}" data-rise style="--tilt:${tilt}">
      <p class="vcard-kicker">Goal${d.by ? `, by ${esc(fullDate(d.by))}` : ""}</p>
      <h3>${esc(d.title)}</h3>
      ${d.text ? `<p class="vcard-text">${esc(d.text)}</p>` : ""}
      <div class="vcard-foot"><button type="button" class="check${d.done ? " is-on" : ""}" data-done="${c.id}" aria-pressed="${d.done}">${ICON.check}<span>${d.done ? "Done" : "Mark done"}</span></button>${when && !d.done ? `<span class="vcard-when num">${esc(when)}</span>` : ""}</div>
      ${tools}
    </article>`;
  }
  return `<article class="vcard vcard-words tone-${d.color}" draggable="true" data-card="${c.id}" data-rise style="--tilt:${tilt}">
    <blockquote>${esc(d.title)}</blockquote>${d.text ? `<p class="vcard-from">${esc(d.text)}</p>` : ""}${tools}
  </article>`;
}

async function reorder(ids) {
  const list = sorted();
  for (let i = 0; i < ids.length; i++) {
    const card = list.find((c) => c.id === ids[i]);
    if (card && card.data.pos !== i) await updateEntry(card.id, "", { ...card.data, pos: i });
  }
}

export function render(root) {
  const list = sorted();
  const goals = list.filter((c) => c.data.type === "goal");
  root.innerHTML = `
    <header class="page-head" data-rise>
      <div><p class="eyebrow">${goals.length ? `${goals.filter((g) => g.data.done).length} of ${plural(goals.length, "goal")} done` : "What all this is for"}</p><h1>Vision board</h1></div>
      <div class="head-actions">
        <button class="btn btn-primary" type="button" data-new="image">${ICON.camera}Picture</button>
        <button class="btn btn-secondary" type="button" data-new="goal">${ICON.plus}Goal</button>
        <button class="btn btn-secondary" type="button" data-new="words">${ICON.plus}Words</button>
      </div>
    </header>
    ${list.length ? `<div class="board">${list.map(cardHtml).join("")}</div>` : `<div data-rise>${empty("The board is empty")}</div>`}`;

  $$("[data-new]", root).forEach((b) => b.addEventListener("click", () => cardForm(b.dataset.new)));
  $$("[data-edit]", root).forEach((b) => b.addEventListener("click", () => cardForm(null, list.find((c) => c.id === b.dataset.edit))));
  $$("[data-done]", root).forEach((b) => b.addEventListener("click", () => guard(async () => {
    const card = list.find((c) => c.id === b.dataset.done);
    await updateEntry(card.id, "", { ...card.data, done: !card.data.done });
    app.refresh();
  })));
  $$("[data-move]", root).forEach((b) => b.addEventListener("click", () => guard(async () => {
    await shift(b.dataset.id, Number(b.dataset.move));
    app.refresh();
  })));

  let dragged = null;
  $$("[data-card]", root).forEach((el) => {
    el.addEventListener("dragstart", (e) => {
      dragged = el.dataset.card;
      el.classList.add("is-dragging");
      e.dataTransfer.effectAllowed = "move";
    });
    el.addEventListener("dragend", () => {
      el.classList.remove("is-dragging");
      $$(".is-over", root).forEach((x) => x.classList.remove("is-over"));
    });
    el.addEventListener("dragover", (e) => {
      if (!dragged || dragged === el.dataset.card) return;
      e.preventDefault();
      el.classList.add("is-over");
    });
    el.addEventListener("dragleave", () => el.classList.remove("is-over"));
    el.addEventListener("drop", (e) => {
      e.preventDefault();
      if (!dragged || dragged === el.dataset.card) return;
      const ids = list.map((c) => c.id).filter((id) => id !== dragged);
      ids.splice(ids.indexOf(el.dataset.card), 0, dragged);
      guard(async () => {
        await reorder(ids);
        app.refresh();
      });
    });
  });
  reveal(root);
}
