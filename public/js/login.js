const $ = (sel) => document.querySelector(sel);
const form = $("#auth");
const error = $("#error");
let mode = "login";

async function post(path, body) {
  const res = await fetch(path, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body), credentials: "same-origin" });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || "Something went wrong");
  return data;
}

function setMode(next) {
  mode = next;
  document.querySelectorAll("[data-mode]").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.mode === mode)));
  document.querySelectorAll("[data-only]").forEach((el) => {
    const on = el.dataset.only === mode && !(el.dataset.code && !needsCode);
    el.hidden = !on;
    el.querySelectorAll("input").forEach((i) => { i.disabled = !on; });
  });
  $("#submit").textContent = mode === "login" ? "Sign in" : "Create account";
  $("[name=password]").autocomplete = mode === "login" ? "current-password" : "new-password";
  error.hidden = true;
}

let needsCode = false;

document.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => setMode(b.dataset.mode)));

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  const body = Object.fromEntries(new FormData(form).entries());
  const btn = $("#submit");
  btn.disabled = true;
  try {
    await post(mode === "login" ? "/api/auth/login" : "/api/auth/signup", body);
    location.replace("/");
  } catch (err) {
    error.textContent = err.message;
    error.hidden = false;
    btn.disabled = false;
  }
});
$("#submit").disabled = false;

const session = await fetch("/api/session", { credentials: "same-origin" }).then((r) => r.json()).catch(() => ({}));
if (session.authenticated) location.replace("/");
needsCode = Boolean((await fetch("/api/auth/config").then((r) => r.json()).catch(() => ({}))).code);
setMode("login");
