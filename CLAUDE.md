# Nyaks Fitness

Personal diet and fitness tracker for a plan of fruit, vegetables, protein and water only. Anything else that gets eaten is logged as a slip. Foods and recommendations are Kenyan.

Live at https://nyaks-fitness.austinedearan.workers.dev. The local and live databases are separate. When a change adds a migration, run `npm run db:migrate:remote` before `npm run deploy`.

## Stack

- Cloudflare Worker (`src/`) with a D1 database, static files in `public/`.
- Plain JavaScript ES modules, plain CSS, no framework and no build step. Do not add one.
- Only dependency is `wrangler`.

## Commands

```
npm run dev                 local server at http://localhost:8790 (uses .dev.vars)
npm run db:migrate          apply migrations to the local database
npm run db:migrate:remote   apply migrations to the live database
npm run deploy              publish the Worker and public/
```

`.dev.vars` holds `SESSION_SECRET` and is not committed. The live site has its own `SESSION_SECRET`, set with `npx wrangler secret put`. `SIGNUP_CODE` is optional: when set, creating an account asks for it. It is not set on the live site, so anyone with the address can create an account.

The local database has a demo account with sample data, username `demo`. Its password is not kept in the repo. The live site has no demo account.

## Layout

| Path | What it is |
| --- | --- |
| `src/index.js` | All routes: sign-up and sign-in, state, settings, entries, photo upload and serving |
| `src/auth.js`, `src/http.js` | Accounts (PBKDF2 password hashes, signed session cookie, login throttle), helpers |
| `migrations/` | D1 schema. Add a new numbered file, never edit an applied one |
| `public/index.html` | App shell: sidebar, phone top bar and tab bar. Pages are hash routes (`#/today`, `#/food/2026-12-28`, `#/fitness/workouts`) |
| `public/login.html`, `public/js/login.js` | Sign in and create account |
| `public/js/app.js` | Router and navigation |
| `public/js/store.js` | API calls, loaded state, dates, targets, streaks |
| `public/js/ui.js` | Icons, modal, toast, rings, line and bar charts |
| `public/js/parts.js`, `public/js/picker.js` | Shared pieces: log rows, week strip, recommendation cards, the food picker |
| `public/js/foods.js` | Food catalogue, meal slots, sample timetable week, exercise names |
| `public/js/recs.js` | Recommendation logic |
| `public/js/today.js`, `food.js`, `fitness.js`, `timetable.js`, `vision.js`, `recsview.js`, `settings.js` | One script per page. `settings.js` also has the first-run questions |
| `public/css/app.css` | Base styles and all design tokens |
| `public/css/fx.css` | Glow, gradients and motion. Loaded after `app.css` |
| `scripts/phone-shots.mjs` | Screenshots for checking a change |

## Data

Everything a user logs is a row in `entries` with a `kind`, an optional `day` and a JSON `data` column. Each kind has a `clean()` function in `KINDS` in `src/index.js` that whitelists its fields; add new fields there.

| Kind | Holds |
| --- | --- |
| `food` | One thing eaten or drunk. `type` is `fruit`, `veg`, `protein`, `water` or `slip` |
| `weight`, `measure`, `workout` | Weigh-in, body measurements in cm, workout with exercises |
| `photo` | Progress photo (`front`, `side` or `back`) pointing at a row in `photos` |
| `vision` | Vision board card: `image`, `goal` or `words` |
| `slot` | One timetable block on one weekday |

Targets, the food profile, custom foods and the recommendations switch are in the `settings` JSON on the user row. Photos are stored in D1 (`photos` table), resized in the browser to 1280px JPEG before upload, and served only to their owner.

## Rules of the plan

- A day is clean when something is logged and none of it is a slip. The streak is the run of clean days up to today. An empty today does not break it; any earlier day with a slip or nothing logged does.
- Only water counts as a drink. Tea, coffee, soda and juice are slips.
- Vegetables are on the plan. They have no daily target, and lunch and supper in the plate for today get one each.
- Starches, snacks and other drinks are in the catalogue as off plan, with a swap for each.
- Protein per serving in `foods.js` is approximate. The default protein target is 1.4 g per kg of body weight.
- Fruit seasons: mango November to March, avocado February to October. Everything else is treated as available all year.

## Design

- Tokens are CSS variables at the top of `public/css/app.css`. Use the tokens, do not hard-code colours.
- Dark theme only. Fonts are Barlow and Barlow Condensed (Google Fonts).
- Colour coding: fruit orange, vegetables yellow, protein teal, water blue, slip red, workouts pink, body violet, lime for the brand and for clean days. A component takes its colour from a `tone-*` class, which sets `--c`.
- The fruit, vegetable, protein and water colours were checked together for colour-blind separation. Check any change to them the same way. Green was tried for vegetables and is too close to the protein teal and the lime.
- Glow is kept to the three meters on Today, the primary button and the sign-in headline. Nothing animates in a loop: no tickers, pulsing dots or moving lines. Motion is entrance and hover only.
- No centred layouts, no emojis, no text that explains how the site works.
- Respect `prefers-reduced-motion`; `fx.css` has a block for it. Hover effects are switched off for touch screens in its `@media (hover: none)` block.
- Breakpoints: 1180px, 900px, 640px. At 900px and below the sidebar is replaced by a top bar and a bottom tab bar, and modals become bottom sheets.

## Working rules

- Match the existing code style: no comments, small functions, template strings for markup, `esc()` on anything a user typed.
- In `ui.js`, `$()` returns one element and `$$()` returns a list. Use `$$()` before `.forEach`.
- Keep this file up to date in the same piece of work as any change. `README.md` stays plain: the name and one line on what it is, with no run or deploy steps. Those live here.
- Design for a 390px wide screen first. Anything tappable is at least 44px tall at 900px and below.
- Deploy only when asked. Commit only when asked, with no Claude attribution.

## Checking a visual change

Run `npm run dev`, then:

```
node scripts/phone-shots.mjs C:\path\out C:\path\spec.json
```

The spec is a JSON list of shots. Each has `name` and `url`, and can have `width` and `height` (default 390 by 844, use 1440 by 900 for desktop), `wait`, `full: false` and `steps` (`{"click": "<selector>"}`, `{"eval": "<js>"}` or `{"scroll": <y>}`). Sign in from the first shot with an `eval` step that posts to `/api/auth/login` and then sets `location.href`; later shots in the same run stay signed in. It writes a `report.json` listing elements wider than the screen and tap targets under 36px.
