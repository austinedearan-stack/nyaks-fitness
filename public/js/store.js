export const state = { user: null, settings: {}, entries: [] };

export class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

export async function api(path, { method = "GET", body, raw, type } = {}) {
  const headers = {};
  if (body !== undefined) headers["content-type"] = "application/json";
  if (raw) headers["content-type"] = type;
  const res = await fetch(path, { method, headers, body: raw || (body !== undefined ? JSON.stringify(body) : undefined), credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && !path.startsWith("/api/auth") && !path.startsWith("/api/account")) {
    location.replace("/login");
    throw new ApiError(401, "Not signed in");
  }
  if (!res.ok) throw new ApiError(res.status, data.error || "Something went wrong");
  return data;
}

export async function load() {
  const data = await api("/api/state");
  state.user = data.user;
  state.settings = data.settings;
  state.entries = data.entries;
}

export const ofKind = (kind) => state.entries.filter((e) => e.kind === kind);

export async function addEntry(kind, day, data) {
  const entry = await api("/api/entries", { method: "POST", body: { kind, day, data } });
  state.entries.push(entry);
  return entry;
}

export async function updateEntry(id, day, data) {
  const entry = await api(`/api/entries/${id}`, { method: "PUT", body: { day, data } });
  const i = state.entries.findIndex((e) => e.id === id);
  if (i >= 0) state.entries[i] = entry;
  return entry;
}

export async function removeEntry(id) {
  await api(`/api/entries/${id}`, { method: "DELETE" });
  state.entries = state.entries.filter((e) => e.id !== id);
}

export async function saveSettings(patch) {
  state.settings = await api("/api/settings", { method: "PUT", body: patch });
  return state.settings;
}

export async function uploadPhoto(file, maxSide = 1280) {
  const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  const scale = Math.min(1, maxSide / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d").drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, "image/jpeg", 0.82));
  const { id } = await api("/api/photos", { method: "POST", raw: blob, type: "image/jpeg" });
  return id;
}

const pad = (n) => String(n).padStart(2, "0");
export const dayStr = (date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
export const today = () => dayStr(new Date());
export const parseDay = (day) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
};
export const addDays = (day, n) => {
  const date = parseDay(day);
  date.setDate(date.getDate() + n);
  return dayStr(date);
};
export const nowTime = () => {
  const d = new Date();
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
};
export const daysBetween = (a, b) => Math.round((parseDay(b) - parseDay(a)) / 86400000);

export function goals() {
  const s = state.settings;
  return { water: s.waterGoal || 2500, protein: s.proteinGoal || 90, fruit: s.fruitGoal || 4 };
}

export function proteinFor(kg) {
  return kg ? Math.round((kg * 1.4) / 5) * 5 : 90;
}

export function foodByDay() {
  const map = new Map();
  for (const e of state.entries) {
    if (e.kind !== "food") continue;
    if (!map.has(e.day)) map.set(e.day, { items: [], fruit: 0, veg: 0, protein: 0, water: 0, slips: 0 });
    const d = map.get(e.day);
    d.items.push(e);
    if (e.data.type === "fruit") d.fruit += e.data.qty;
    if (e.data.type === "veg") d.veg += e.data.qty;
    if (e.data.type === "protein") d.protein += e.data.protein;
    if (e.data.type === "water") d.water += e.data.ml;
    if (e.data.type === "slip") d.slips += 1;
  }
  return map;
}

export function dayFood(day, map = foodByDay()) {
  const d = map.get(day) || { items: [], fruit: 0, veg: 0, protein: 0, water: 0, slips: 0 };
  d.items.sort((a, b) => (a.data.time || "").localeCompare(b.data.time || "") || a.created.localeCompare(b.created));
  return d;
}

export function dayStatus(day, map = foodByDay()) {
  const d = map.get(day);
  if (!d || !d.items.length) return "none";
  return d.slips ? "slip" : "clean";
}

export function streaks(map = foodByDay()) {
  let current = 0;
  let cursor = today();
  if (dayStatus(cursor, map) === "none") cursor = addDays(cursor, -1);
  while (dayStatus(cursor, map) === "clean") {
    current += 1;
    cursor = addDays(cursor, -1);
  }
  let best = 0;
  let run = 0;
  let prev = null;
  for (const day of [...map.keys()].sort()) {
    const clean = dayStatus(day, map) === "clean";
    run = clean ? (prev && daysBetween(prev, day) === 1 ? run + 1 : 1) : 0;
    prev = clean ? day : null;
    best = Math.max(best, run);
  }
  return { current, best: Math.max(best, current) };
}

export function latestWeight() {
  const list = ofKind("weight").sort((a, b) => a.day.localeCompare(b.day) || a.created.localeCompare(b.created));
  return { list, first: list[0] || null, last: list[list.length - 1] || null };
}

export const weekStart = (day) => addDays(day, -((parseDay(day).getDay() + 6) % 7));
