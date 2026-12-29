import { HttpError, json, readJson, randomId } from "./http.js";
import { currentUser, requireUser, signup, login, logoutCookie, changePassword, signupNeedsCode } from "./auth.js";

const MAX_ENTRIES = 20000;
const MAX_PHOTOS = 400;
const MAX_PHOTO_BYTES = 1_500_000;
const IMAGE_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const FOOD_TYPES = ["fruit", "veg", "protein", "water", "slip"];
const WORKOUT_TYPES = ["strength", "cardio", "home", "stretch", "sport"];
const SLOT_TYPES = ["meal", "water", "workout", "rest", "work", "other"];
const VISION_TYPES = ["image", "goal", "words"];
const COLORS = ["lime", "fruit", "protein", "water", "move", "body", "slip"];
const VIEWS = ["front", "side", "back"];

export default {
  async fetch(request, env) {
    try {
      return await route(request, env);
    } catch (err) {
      if (err instanceof HttpError) return json({ error: err.message, ...err.data }, err.status);
      console.error(err);
      return json({ error: "Server error" }, 500);
    }
  },
};

async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method;
  let m;

  if (path === "/api/auth/config" && method === "GET") return json({ code: signupNeedsCode(env) });
  if (path === "/api/auth/signup" && method === "POST") {
    checkOrigin(request);
    return json({ ok: true }, 201, { "set-cookie": await signup(request, env, await readJson(request)) });
  }
  if (path === "/api/auth/login" && method === "POST") {
    checkOrigin(request);
    return json({ ok: true }, 200, { "set-cookie": await login(request, env, await readJson(request)) });
  }
  if (path === "/api/auth/logout" && method === "POST") return json({ ok: true }, 200, { "set-cookie": logoutCookie(request) });
  if (path === "/api/session" && method === "GET") return json({ authenticated: Boolean(await currentUser(request, env)) });

  if ((m = path.match(/^\/img\/([a-f0-9]+)$/)) && method === "GET") return servePhoto(request, env, m[1]);

  if (path.startsWith("/api/")) return userRoute(request, env, path, method);

  return env.ASSETS.fetch(request);
}

function checkOrigin(request) {
  const origin = request.headers.get("origin");
  if (origin && origin !== new URL(request.url).origin) throw new HttpError(403, "Cross-origin request rejected");
}

async function userRoute(request, env, path, method) {
  const user = await requireUser(request, env);
  let m;

  if (path === "/api/state" && method === "GET") return json(await loadState(env, user));
  if (path === "/api/settings" && method === "PUT") return json(await saveSettings(env, user, await readJson(request)));
  if (path === "/api/account" && method === "PUT") return json(await saveAccount(env, user, await readJson(request)));
  if (path === "/api/account/password" && method === "POST") {
    await changePassword(env, user.id, await readJson(request));
    return json({ ok: true });
  }
  if (path === "/api/entries" && method === "POST") return json(await createEntry(env, user, await readJson(request)), 201);
  if ((m = path.match(/^\/api\/entries\/([a-f0-9]+)$/))) {
    if (method === "PUT") return json(await updateEntry(env, user, m[1], await readJson(request)));
    if (method === "DELETE") return json(await deleteEntry(env, user, m[1]));
  }
  if (path === "/api/photos" && method === "POST") return json(await addPhoto(request, env, user), 201);

  throw new HttpError(404, "Not found");
}

const text = (v, max) => String(v ?? "").trim().slice(0, max);
const oneOf = (v, list, fallback) => (list.includes(v) ? v : fallback);
const clock = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v ?? "")) ? String(v) : "");
const dayOrBlank = (v) => (/^\d{4}-\d{2}-\d{2}$/.test(String(v ?? "")) ? String(v) : "");
const hexId = (v) => (/^[a-f0-9]{8,40}$/.test(String(v ?? "")) ? String(v) : "");

function number(v, min, max, fallback = null) {
  if (v === null || v === undefined || v === "") return fallback;
  const n = Number(v);
  if (!Number.isFinite(n) || n < min || n > max) throw new HttpError(400, "A number is out of range");
  return Math.round(n * 100) / 100;
}

function requireDay(v) {
  const day = dayOrBlank(v);
  if (!day) throw new HttpError(400, "A date is required");
  return day;
}

const KINDS = {
  food: {
    dated: true,
    clean(d) {
      const type = oneOf(d.type, FOOD_TYPES, null);
      const name = text(d.name, 80);
      if (!type || !name) throw new HttpError(400, "Food needs a name and a type");
      return {
        type,
        name,
        key: text(d.key, 40),
        qty: number(d.qty, 0, 100, 1),
        unit: text(d.unit, 40),
        protein: number(d.protein, 0, 1000, 0),
        ml: number(d.ml, 0, 10000, 0),
        time: clock(d.time),
        note: text(d.note, 200),
      };
    },
  },
  weight: {
    dated: true,
    clean(d) {
      const kg = number(d.kg, 20, 400);
      if (kg === null) throw new HttpError(400, "Weight is required");
      return { kg };
    },
  },
  measure: {
    dated: true,
    clean(d) {
      const out = {};
      for (const key of ["waist", "chest", "hips", "arm", "thigh"]) {
        const value = number(d[key], 10, 300);
        if (value !== null) out[key] = value;
      }
      if (!Object.keys(out).length) throw new HttpError(400, "Enter at least one measurement");
      return out;
    },
  },
  workout: {
    dated: true,
    clean(d) {
      const title = text(d.title, 80);
      if (!title) throw new HttpError(400, "Workout needs a title");
      const exercises = (Array.isArray(d.exercises) ? d.exercises : []).slice(0, 40)
        .map((e) => ({ name: text(e?.name, 60), sets: number(e?.sets, 0, 50, 0), reps: number(e?.reps, 0, 500, 0), kg: number(e?.kg, 0, 1000, 0) }))
        .filter((e) => e.name);
      return { title, type: oneOf(d.type, WORKOUT_TYPES, "strength"), minutes: number(d.minutes, 0, 600, 0), exercises, note: text(d.note, 500) };
    },
  },
  photo: {
    dated: true,
    clean(d) {
      const photo = hexId(d.photo);
      if (!photo) throw new HttpError(400, "Photo is missing");
      return { photo, view: oneOf(d.view, VIEWS, "front"), note: text(d.note, 120) };
    },
  },
  vision: {
    dated: false,
    clean(d) {
      const type = oneOf(d.type, VISION_TYPES, null);
      if (!type) throw new HttpError(400, "Unknown card type");
      const out = {
        type,
        title: text(d.title, 120),
        text: text(d.text, 400),
        photo: hexId(d.photo),
        color: oneOf(d.color, COLORS, "lime"),
        by: dayOrBlank(d.by),
        done: Boolean(d.done),
        pos: number(d.pos, -1e9, 1e9, 0),
      };
      if (type === "image" && !out.photo) throw new HttpError(400, "Choose a picture");
      if (type !== "image" && !out.title) throw new HttpError(400, "Write something for the card");
      return out;
    },
  },
  slot: {
    dated: false,
    clean(d) {
      const title = text(d.title, 60);
      const start = clock(d.start);
      const dow = number(d.dow, 0, 6);
      if (!title || !start || dow === null) throw new HttpError(400, "A block needs a title, a day and a start time");
      return { title, dow: Math.round(dow), start, end: clock(d.end), type: oneOf(d.type, SLOT_TYPES, "other") };
    },
  },
};

function cleanSettings(input, previous) {
  const s = { ...previous };
  const has = (key) => Object.prototype.hasOwnProperty.call(input, key);
  const list = (v, max, len) => [...new Set((Array.isArray(v) ? v : []).map((x) => text(x, len)).filter(Boolean))].slice(0, max);
  if (has("onboarded")) s.onboarded = Boolean(input.onboarded);
  if (has("recs")) s.recs = Boolean(input.recs);
  if (has("weightStart")) s.weightStart = number(input.weightStart, 20, 400);
  if (has("weightGoal")) s.weightGoal = number(input.weightGoal, 20, 400);
  if (has("height")) s.height = number(input.height, 80, 250);
  if (has("waterGoal")) s.waterGoal = number(input.waterGoal, 500, 8000, 2500);
  if (has("proteinGoal")) s.proteinGoal = number(input.proteinGoal, 20, 400, 90);
  if (has("fruitGoal")) s.fruitGoal = number(input.fruitGoal, 1, 12, 4);
  if (has("usual")) s.usual = list(input.usual, 60, 40);
  if (has("usualOther")) s.usualOther = text(input.usualOther, 300);
  if (has("likes")) s.likes = list(input.likes, 80, 40);
  if (has("custom")) {
    s.custom = (Array.isArray(input.custom) ? input.custom : []).slice(0, 100)
      .map((c) => ({
        key: text(c?.key, 40),
        name: text(c?.name, 60),
        type: oneOf(c?.type, ["fruit", "veg", "protein"], null),
        unit: text(c?.unit, 40) || "1 serving",
        protein: number(c?.protein, 0, 200, 0),
      }))
      .filter((c) => c.key && c.name && c.type);
  }
  return s;
}

function parseSettings(user) {
  try {
    return JSON.parse(user.settings) || {};
  } catch {
    return {};
  }
}

function entryOut(row) {
  return { id: row.id, kind: row.kind, day: row.day, data: JSON.parse(row.data), created: row.created_at };
}

async function loadState(env, user) {
  const { results } = await env.DB.prepare(
    "SELECT id, kind, day, data, created_at FROM entries WHERE user_id = ? ORDER BY day, created_at, id"
  ).bind(user.id).all();
  return {
    user: { username: user.username, name: user.name, created: user.created_at },
    settings: parseSettings(user),
    entries: results.map(entryOut),
  };
}

async function saveSettings(env, user, body) {
  const settings = cleanSettings(body, parseSettings(user));
  await env.DB.prepare("UPDATE users SET settings = ? WHERE id = ?").bind(JSON.stringify(settings), user.id).run();
  return settings;
}

async function saveAccount(env, user, body) {
  const name = text(body.name, 40);
  if (!name) throw new HttpError(400, "Name is required");
  await env.DB.prepare("UPDATE users SET name = ? WHERE id = ?").bind(name, user.id).run();
  return { name };
}

async function ownsPhoto(env, user, id) {
  if (!id) return true;
  return Boolean(await env.DB.prepare("SELECT id FROM photos WHERE id = ? AND user_id = ?").bind(id, user.id).first());
}

async function createEntry(env, user, body) {
  const kind = KINDS[body.kind];
  if (!kind) throw new HttpError(400, "Unknown entry kind");
  const day = kind.dated ? requireDay(body.day) : "";
  const data = kind.clean(body.data || {});
  if (!(await ownsPhoto(env, user, data.photo))) throw new HttpError(400, "Photo not found");
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM entries WHERE user_id = ?").bind(user.id).first();
  if (n >= MAX_ENTRIES) throw new HttpError(400, "Entry limit reached");
  const id = randomId();
  const row = await env.DB.prepare(
    "INSERT INTO entries (id, user_id, kind, day, data) VALUES (?, ?, ?, ?, ?) RETURNING id, kind, day, data, created_at"
  ).bind(id, user.id, body.kind, day, JSON.stringify(data)).first();
  return entryOut(row);
}

async function findEntry(env, user, id) {
  const row = await env.DB.prepare("SELECT id, kind, day, data, created_at FROM entries WHERE id = ? AND user_id = ?").bind(id, user.id).first();
  if (!row) throw new HttpError(404, "Entry not found");
  return row;
}

async function updateEntry(env, user, id, body) {
  const row = await findEntry(env, user, id);
  const kind = KINDS[row.kind];
  const day = kind.dated ? requireDay(body.day ?? row.day) : "";
  const before = JSON.parse(row.data);
  const data = kind.clean(body.data || {});
  if (!(await ownsPhoto(env, user, data.photo))) throw new HttpError(400, "Photo not found");
  await env.DB.prepare("UPDATE entries SET day = ?, data = ?, updated_at = datetime('now') WHERE id = ?").bind(day, JSON.stringify(data), id).run();
  if (before.photo && before.photo !== data.photo) await dropPhoto(env, user, before.photo);
  return { id, kind: row.kind, day, data, created: row.created_at };
}

async function deleteEntry(env, user, id) {
  const row = await findEntry(env, user, id);
  await env.DB.prepare("DELETE FROM entries WHERE id = ?").bind(id).run();
  const data = JSON.parse(row.data);
  if (data.photo) await dropPhoto(env, user, data.photo);
  return { ok: true };
}

async function dropPhoto(env, user, id) {
  await env.DB.prepare("DELETE FROM photos WHERE id = ? AND user_id = ?").bind(id, user.id).run();
}

async function addPhoto(request, env, user) {
  const mime = (request.headers.get("content-type") || "").split(";")[0].trim();
  if (!IMAGE_TYPES.has(mime)) throw new HttpError(400, "Photos must be JPEG, PNG or WebP");
  const bytes = await request.arrayBuffer();
  if (!bytes.byteLength) throw new HttpError(400, "Empty photo");
  if (bytes.byteLength > MAX_PHOTO_BYTES) throw new HttpError(413, "Photo is too large");
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM photos WHERE user_id = ?").bind(user.id).first();
  if (n >= MAX_PHOTOS) throw new HttpError(400, "Photo limit reached");
  const id = randomId(12);
  await env.DB.prepare("INSERT INTO photos (id, user_id, mime, bytes) VALUES (?, ?, ?, ?)").bind(id, user.id, mime, bytes).run();
  return { id };
}

async function servePhoto(request, env, id) {
  const user = await currentUser(request, env);
  if (!user) throw new HttpError(401, "Not signed in");
  const row = await env.DB.prepare("SELECT mime, bytes FROM photos WHERE id = ? AND user_id = ?").bind(id, user.id).first();
  if (!row) throw new HttpError(404, "Photo not found");
  const body = row.bytes instanceof ArrayBuffer ? row.bytes : new Uint8Array(row.bytes);
  return new Response(body, {
    headers: { "content-type": row.mime, "cache-control": "private, max-age=31536000, immutable", "x-content-type-options": "nosniff" },
  });
}
