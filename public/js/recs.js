import { state, ofKind, goals, dayFood, foodByDay, today, addDays, daysBetween, parseDay, latestWeight } from "./store.js";
import { catalog, findFood, inSeason, MEALS, OFF_PLAN } from "./foods.js";
import { trim, plural } from "./ui.js";

const WAKE = 6.5;
const SLEEP = 21.5;

function liked(list) {
  const likes = new Set(state.settings.likes || []);
  const mine = list.filter((f) => likes.has(f.key));
  return mine.length ? mine : list;
}

function dayNumber(day) {
  const d = parseDay(day);
  return Math.floor((d - new Date(d.getFullYear(), 0, 0)) / 86400000);
}

function fruitPool(month) {
  const { fruits } = catalog(state.settings);
  const pool = liked(fruits);
  return [...pool].sort((a, b) => Number(inSeason(b, month)) - Number(inSeason(a, month)));
}

export function plate(day = today()) {
  const { proteins, vegs } = catalog(state.settings);
  const likes = new Set(state.settings.likes || []);
  const sides = vegs.some((v) => likes.has(v.key)) ? vegs.filter((v) => likes.has(v.key)) : vegs.slice(0, 6);
  const month = parseDay(day).getMonth() + 1;
  const fruits = fruitPool(month);
  const n = dayNumber(day);
  const meals = MEALS.map((meal, i) => {
    const options = liked(proteins.filter((p) => meal.proteins.includes(p.key)));
    const pool = options.length ? options : proteins.filter((p) => meal.proteins.includes(p.key));
    const protein = pool[(n + i) % pool.length];
    const fruit = fruits[(n + i * 2) % fruits.length];
    const veg = meal.veg ? sides[(n + i) % sides.length] : null;
    return { meal, protein, qty: protein.protein < 10 ? meal.qty : 1, fruit, veg };
  });
  const total = () => meals.reduce((n, p) => n + p.protein.protein * p.qty, 0);
  const mains = meals.filter((p) => p.meal.key === "supper" || p.meal.key === "lunch").reverse();
  for (let round = 0; round < 2; round++) {
    for (const p of mains) if (total() < goals().protein * 0.9 && p.qty < 2) p.qty += 0.5;
  }
  return meals;
}

export function swaps() {
  const usual = new Set(state.settings.usual || []);
  const counts = new Map();
  for (const e of ofKind("food")) {
    if (e.data.type === "slip" && e.data.key) counts.set(e.data.key, (counts.get(e.data.key) || 0) + 1);
  }
  const keys = new Set([...usual, ...counts.keys()]);
  return OFF_PLAN.filter((o) => keys.has(o.key))
    .map((o) => ({ from: o, count: counts.get(o.key) || 0, to: o.swap.map((k) => findFood(state.settings, k)).filter(Boolean) }))
    .sort((a, b) => b.count - a.count);
}

export function patterns() {
  const since = addDays(today(), -30);
  const slips = ofKind("food").filter((e) => e.data.type === "slip" && e.day >= since);
  if (slips.length < 3) return [];
  const out = [];
  const top = (map) => [...map.entries()].sort((a, b) => b[1] - a[1])[0];
  const bucket = (t) => {
    const h = Number((t || "12:00").slice(0, 2));
    return h < 11 ? "in the morning" : h < 15 ? "around lunch" : h < 18 ? "in the afternoon" : "in the evening";
  };
  const times = new Map();
  const days = new Map();
  const foods = new Map();
  const names = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];
  for (const s of slips) {
    times.set(bucket(s.data.time), (times.get(bucket(s.data.time)) || 0) + 1);
    const dn = names[parseDay(s.day).getDay()];
    days.set(dn, (days.get(dn) || 0) + 1);
    foods.set(s.data.name, (foods.get(s.data.name) || 0) + 1);
  }
  const [time, tn] = top(times);
  const [dayName, dn] = top(days);
  const [food, fn] = top(foods);
  out.push({ value: `${tn} of ${slips.length}`, label: `slips happen ${time}` });
  if (dn >= 2) out.push({ value: `${dn}`, label: `slips on ${dayName}` });
  out.push({ value: `${fn}×`, label: `${food}, your most common slip` });
  return out;
}

export function seasonal() {
  const month = new Date().getMonth() + 1;
  return catalog(state.settings).fruits.filter((f) => inSeason(f, month));
}

export function nowCards() {
  const day = today();
  const map = foodByDay();
  const d = dayFood(day, map);
  const g = goals();
  const month = new Date().getMonth() + 1;
  const cards = [];
  const hour = new Date().getHours() + new Date().getMinutes() / 60;
  const { proteins } = catalog(state.settings);

  for (const slip of d.items.filter((e) => e.data.type === "slip").slice(-1)) {
    const item = OFF_PLAN.find((o) => o.key === slip.data.key);
    const to = item ? item.swap.map((k) => findFood(state.settings, k)).filter(Boolean) : [];
    cards.push({
      tone: "slip", title: `Slip logged: ${slip.data.name}`,
      text: to.length ? `Next time, ${to.map((f) => f.name.toLowerCase()).join(" and ")}.` : "The rest of the day can still be fruit, vegetables, protein and water.",
      actions: [],
    });
  }

  const proteinLeft = Math.max(0, g.protein - d.protein);
  if (proteinLeft >= 5) {
    const picks = [...liked(proteins)].sort((a, b) => Math.abs(a.protein - proteinLeft / 2) - Math.abs(b.protein - proteinLeft / 2)).slice(0, 2);
    cards.push({
      tone: "protein", title: `${trim(proteinLeft, 0)} g of protein to go`,
      text: picks.map((p) => `${p.name} (${p.unit}) gives ${trim(p.protein)} g.`).join(" "),
      actions: picks.map((p) => ({ label: `Log ${p.name.toLowerCase()}`, food: p.key, qty: 1 })),
    });
  }

  const expected = Math.round((g.water * Math.max(0, Math.min(1, (hour - WAKE) / (SLEEP - WAKE)))) / 50) * 50;
  if (d.water < g.water && expected - d.water >= 250) {
    cards.push({
      tone: "water", title: `Water is ${expected - d.water} ml behind`,
      text: `${d.water} ml so far. ${expected} ml is the pace for this time of day.`,
      actions: [{ label: "Log 500 ml", water: 500 }],
    });
  } else if (d.water < g.water) {
    cards.push({ tone: "water", title: `${g.water - d.water} ml of water to go`, text: "On pace for today.", actions: [{ label: "Log 250 ml", water: 250 }] });
  }

  const fruitLeft = Math.max(0, g.fruit - d.fruit);
  if (fruitLeft > 0) {
    const pool = fruitPool(month).slice(0, 2);
    const season = pool.filter((f) => inSeason(f, month)).map((f) => f.name);
    cards.push({
      tone: "fruit", title: `${plural(fruitLeft, "fruit serving")} to go`,
      text: season.length ? `${season.join(" and ")} ${season.length > 1 ? "are" : "is"} in season.` : `${pool.map((f) => f.name).join(" or ")}.`,
      actions: pool.map((f) => ({ label: `Log ${f.name.toLowerCase()}`, food: f.key, qty: 1 })),
    });
  }

  const workouts = ofKind("workout").map((w) => w.day).sort();
  const lastWorkout = workouts[workouts.length - 1];
  const gap = lastWorkout ? daysBetween(lastWorkout, day) : null;
  if (gap === null || gap >= 3) {
    cards.push({
      tone: "move", title: gap === null ? "No workout logged yet" : `Last workout was ${gap} days ago`,
      text: "Twenty minutes at home counts.", actions: [{ label: "Log a workout", href: "#/fitness/workouts" }],
    });
  }

  const { last } = latestWeight();
  if (!last || daysBetween(last.day, day) >= 7) {
    cards.push({
      tone: "body", title: last ? `Last weigh-in was ${daysBetween(last.day, day)} days ago` : "No weigh-in yet",
      text: "Same scale, same time of day.", actions: [{ label: "Log weight", href: "#/fitness/weight" }],
    });
  }

  if (!cards.length) cards.push({ tone: "lime", title: "Every target met today", text: "Fruit, protein and water are all done.", actions: [] });
  return cards;
}
