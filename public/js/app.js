import { load, state, foodByDay, streaks, dayFood, today } from "./store.js";
import { $, $$, esc, ICON, app, hideTip, toast } from "./ui.js";
import { render as todayView } from "./today.js";
import { render as foodView } from "./food.js";
import { render as fitnessView } from "./fitness.js";
import { render as timetableView } from "./timetable.js";
import { render as visionView } from "./vision.js";
import { render as recsView } from "./recsview.js";
import { render as settingsView, onboarding } from "./settings.js";

const ROUTES = [
  { name: "today", label: "Today", tone: "lime", view: todayView },
  { name: "food", label: "Food", tone: "fruit", view: foodView },
  { name: "fitness", label: "Fitness", tone: "move", view: fitnessView },
  { name: "timetable", label: "Timetable", tone: "water", view: timetableView },
  { name: "vision", label: "Vision board", short: "Vision", tone: "body", view: visionView },
  { name: "recs", label: "Recommendations", short: "Advice", tone: "protein", view: recsView },
  { name: "settings", label: "Settings", tone: "plain", view: settingsView },
];

const view = $("#view");

function parse() {
  const [, name, arg] = location.hash.split("/");
  return { route: ROUTES.find((r) => r.name === name) || ROUTES[0], arg };
}

function nav() {
  const { route } = parse();
  const map = foodByDay();
  const st = streaks(map);
  const slips = dayFood(today(), map).slips;
  const off = state.settings.recs === false;
  const link = (r, short) => `<a class="nav-link tone-${r.tone}" href="#/${r.name}" ${r === route ? 'aria-current="page"' : ""}>
    ${ICON[r.name]}<span>${esc(short ? r.short || r.label : r.label)}</span>${r.name === "recs" && off ? `<em>Off</em>` : ""}</a>`;
  $("#nav").innerHTML = ROUTES.map((r) => link(r, false)).join("");
  $("#tabbar").innerHTML = ROUTES.filter((r) => r.name !== "settings").map((r) => link(r, true)).join("");
  $("#who").innerHTML = `<div class="who"><span class="avatar">${esc(state.user.name.slice(0, 1).toUpperCase())}</span><span><b>${esc(state.user.name)}</b><small>@${esc(state.user.username)}</small></span></div>
    <div class="streak tone-${slips ? "slip" : "ok"}">${ICON.flame}<b class="num">${st.current}</b><span>day clean streak</span></div>`;
  $("#top-streak").innerHTML = `${ICON.flame}<b class="num">${st.current}</b>`;
  $("#top-streak").className = `top-streak tone-${slips ? "slip" : "ok"}`;
}

function show(animate) {
  const { route, arg } = parse();
  hideTip();
  app.animate = animate;
  view.className = `main view-${route.name}${animate ? " anim" : ""}`;
  nav();
  try {
    route.view(view, arg);
  } catch (err) {
    console.error(err);
    view.innerHTML = `<div class="empty"><p>This page could not be shown. Reload and try again.</p></div>`;
  }
  document.title = `${route.label} | Nyaks Fitness`;
  if (animate) window.scrollTo(0, 0);
}

app.refresh = () => show(false);
app.nav = nav;

window.addEventListener("hashchange", () => show(true));

try {
  await load();
  $("#shell").hidden = false;
  show(true);
  if (!state.settings.onboarded) onboarding();
} catch (err) {
  if (err.status !== 401) {
    $("#shell").hidden = false;
    toast("Could not load your data. Reload the page.", "bad");
  }
}
