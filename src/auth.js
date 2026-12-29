import { HttpError } from "./http.js";

const COOKIE = "nyaks_session";
const SESSION_SECONDS = 60 * 60 * 24 * 30;
const MAX_ATTEMPTS = 8;
const WINDOW_SECONDS = 15 * 60;
const ITERATIONS = 100000;

const enc = new TextEncoder();

function b64url(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function fromB64url(str) {
  const s = atob(str.replace(/-/g, "+").replace(/_/g, "/"));
  return Uint8Array.from(s, (c) => c.charCodeAt(0));
}

async function hmac(secret, data) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC", key, enc.encode(data)));
}

function equalBytes(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256);
  return new Uint8Array(bits);
}

function secret(env) {
  if (!env.SESSION_SECRET) throw new HttpError(500, "SESSION_SECRET must be set");
  return env.SESSION_SECRET;
}

function readCookie(request, name) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const [k, ...v] = part.trim().split("=");
    if (k === name) return v.join("=");
  }
  return null;
}

function cookieAttrs(request) {
  const secure = new URL(request.url).protocol === "https:" ? "; Secure" : "";
  return `Path=/; HttpOnly; SameSite=Lax${secure}`;
}

async function sessionCookie(request, env, uid) {
  const now = Math.floor(Date.now() / 1000);
  const payload = b64url(enc.encode(JSON.stringify({ uid, exp: now + SESSION_SECONDS })));
  const sig = b64url(await hmac(secret(env), payload));
  return `${COOKIE}=${payload}.${sig}; Max-Age=${SESSION_SECONDS}; ${cookieAttrs(request)}`;
}

async function sessionUserId(request, env) {
  const token = readCookie(request, COOKIE);
  if (!token) return null;
  const [payload, sig] = token.split(".");
  if (!payload || !sig) return null;
  const expected = await hmac(secret(env), payload);
  try {
    if (!equalBytes(expected, fromB64url(sig))) return null;
    const data = JSON.parse(new TextDecoder().decode(fromB64url(payload)));
    if (typeof data.exp !== "number" || data.exp <= Math.floor(Date.now() / 1000)) return null;
    return Number.isInteger(data.uid) ? data.uid : null;
  } catch {
    return null;
  }
}

export async function currentUser(request, env) {
  const uid = await sessionUserId(request, env);
  if (!uid) return null;
  return env.DB.prepare("SELECT id, username, name, settings, created_at FROM users WHERE id = ?").bind(uid).first();
}

export async function requireUser(request, env) {
  const user = await currentUser(request, env);
  if (!user) throw new HttpError(401, "Not signed in");
  if (request.method !== "GET") {
    const origin = request.headers.get("origin");
    if (origin && origin !== new URL(request.url).origin) throw new HttpError(403, "Cross-origin request rejected");
  }
  return user;
}

async function throttle(request, env) {
  const ip = request.headers.get("cf-connecting-ip") || "local";
  const now = Math.floor(Date.now() / 1000);
  await env.DB.prepare("DELETE FROM login_attempts WHERE at < ?").bind(now - WINDOW_SECONDS).run();
  const { n } = await env.DB.prepare("SELECT COUNT(*) AS n FROM login_attempts WHERE ip = ?").bind(ip).first();
  if (n >= MAX_ATTEMPTS) throw new HttpError(429, "Too many attempts. Try again in 15 minutes.");
  return {
    fail: () => env.DB.prepare("INSERT INTO login_attempts (ip, at) VALUES (?, ?)").bind(ip, now).run(),
    clear: () => env.DB.prepare("DELETE FROM login_attempts WHERE ip = ?").bind(ip).run(),
  };
}

function cleanUsername(value) {
  const username = String(value ?? "").trim().toLowerCase();
  if (!/^[a-z0-9][a-z0-9._-]{2,23}$/.test(username)) {
    throw new HttpError(400, "Username needs 3 to 24 letters, numbers, dots or dashes");
  }
  return username;
}

function checkPassword(value) {
  const password = String(value ?? "");
  if (password.length < 8 || password.length > 200) throw new HttpError(400, "Password needs at least 8 characters");
  return password;
}

export function signupNeedsCode(env) {
  return Boolean(env.SIGNUP_CODE);
}

export async function signup(request, env, body) {
  const gate = await throttle(request, env);
  if (env.SIGNUP_CODE && String(body.code ?? "") !== env.SIGNUP_CODE) {
    await gate.fail();
    throw new HttpError(403, "Incorrect invite code");
  }
  const username = cleanUsername(body.username);
  const password = checkPassword(body.password);
  const name = String(body.name ?? "").trim().slice(0, 40) || username;
  const taken = await env.DB.prepare("SELECT id FROM users WHERE username = ?").bind(username).first();
  if (taken) throw new HttpError(409, "That username is taken");
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await hashPassword(password, salt);
  await gate.fail();
  const row = await env.DB.prepare("INSERT INTO users (username, name, pass_hash, pass_salt) VALUES (?, ?, ?, ?) RETURNING id")
    .bind(username, name, b64url(hash), b64url(salt)).first();
  return sessionCookie(request, env, row.id);
}

export async function login(request, env, body) {
  const gate = await throttle(request, env);
  const username = String(body.username ?? "").trim().toLowerCase();
  const password = String(body.password ?? "");
  const user = await env.DB.prepare("SELECT id, pass_hash, pass_salt FROM users WHERE username = ?").bind(username).first();
  const salt = user ? fromB64url(user.pass_salt) : new Uint8Array(16);
  const hash = await hashPassword(password, salt);
  if (!user || !equalBytes(hash, fromB64url(user.pass_hash))) {
    await gate.fail();
    throw new HttpError(401, "Incorrect username or password");
  }
  await gate.clear();
  return sessionCookie(request, env, user.id);
}

export async function changePassword(env, userId, body) {
  const user = await env.DB.prepare("SELECT pass_hash, pass_salt FROM users WHERE id = ?").bind(userId).first();
  const current = await hashPassword(String(body.current ?? ""), fromB64url(user.pass_salt));
  if (!equalBytes(current, fromB64url(user.pass_hash))) throw new HttpError(401, "Current password is incorrect");
  const next = checkPassword(body.next);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const hash = await hashPassword(next, salt);
  await env.DB.prepare("UPDATE users SET pass_hash = ?, pass_salt = ? WHERE id = ?").bind(b64url(hash), b64url(salt), userId).run();
}

export function logoutCookie(request) {
  return `${COOKIE}=; Max-Age=0; ${cookieAttrs(request)}`;
}
