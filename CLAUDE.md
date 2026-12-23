# Personal Workflow Hub PWA — Claude Code Guide

Mobile-first Progressive Web App deployed on GitHub Pages: `https://davidltang.github.io/workflow-hub-pwa/`.
Zero-build architecture using native ES Modules, CSS custom properties, and pure inline SVG (no Node/npm/bundler required).

## Security & Collaboration Rules (Read First)

- **NEVER** commit secrets, `HUB_TOKEN`, `WORKFLOW_HUB_URL`, personal Google Sheet IDs, Outlook ICS URLs, or personal data exports (`claude_export.json`) to this public repository.
- `sync/` holds the desktop sync scripts and the Apps Script source (`sync/apps-script/Code.gs`), without secrets; read `sync/CLAUDE.md` before changing them. The real `hub.conf` and the `HUB_TOKEN` script property never enter the repository. `backend/` on the Mac is the old, git-ignored copy: do not edit it.
- User credentials (`WORKFLOW_HUB_URL` and `HUB_TOKEN`) live strictly in browser `localStorage` under `wfh_config_v1` (configured via the in-app Settings modal).
- If no URL/token is configured, the app runs in **Demo Mode** (`js/mock.js`, persisted in `localStorage` under `wfh_demo_state_v2`).
- **Syncing with Mac / Antigravity**: Always pull (`git pull`) before editing if working after another session, and commit + push cleanly to `main` after every completed change so both mobile/cloud Claude Code and desktop tools stay conflict-free.
- **Cloud sessions (Claude Code on the web / Claude iOS app)**: The user often sends requests from the phone while the Mac is asleep, and GitHub Pages deploys only from `main`. After every completed change, commit and publish straight to `main` with `git push origin HEAD:main`, even if the session started on its own branch; do not leave work only on a session branch or wait for a PR. If the push is rejected because `main` moved, run `git fetch origin main && git rebase origin/main` and push again. `backend/` and the user's global `~/.claude/CLAUDE.md` are not available in the cloud; frontend-only changes need neither.

## File Map

- `index.html`: App shell, iOS `apple-mobile-web-app-capable` tags, 5-Tab bottom bar (`记录`, `日程`, `工作台`, `记账`, `统计`), bottom sheets (`#duration-sheet`, `#edit-entry-sheet`, `#goal-sheet`, `#expense-sheet`, `#budget-sheet`, `#account-sheet`, `#transfer-sheet` (余额转换), `#event-sheet` detail with edit/delete, `#evform-sheet` new/edit calendar event), and modals (`#activity-modal`, `#settings-modal`).
- `styles.css`: Mobile-first styling with Starry Night (`#13152c`) and Warm Paper (`#f6f1e7`) themes, `env(safe-area-inset-*)` padding, horizontal swipe category rails, embedded scrollable recent entries, 0–24h time-grid calendar (`.cal-*`), and 30-day heatmap grid.
- `manifest.json` & `icons/`: Standalone PWA manifest and crisp PNG/SVG icons.
- `sw.js`: Network-first same-origin Service Worker (`CACHE_NAME = 'wfh-pwa-vN'`; read the current value from `sw.js`). **Bump `CACHE_NAME` whenever frontend files change** so iPhone home-screen PWAs pick up updates promptly.
- `js/presets.js`: 4 default categories (`Life` blue, `Work` yellow, `Joy` red + purple `DJing`, `Travel` green + ✈️ `Travel`), 18 preset activities with Chinese aliases, dynamic custom-activity registry, and local-timezone date helpers (`ymd`, `formatLocalIso`, `dur`, `sdur`, `ago`, `fmtTokens`).
- `js/parser.js`: Bilingual shorthand parser (`科研 90`, `睡觉 7h`, `DJ 45m`, `昨天 散步 30分钟`, `旅行 2h`).
- `js/mock.js`: 30-day realistic demo data generator anchored to today.
- `js/api.js`: `localStorage` config persistence, `fetchSnapshot`, `fetchCalendar` (`?action=calendar`), Apps Script `POST` wrappers (incl. `create_event` / `update_event` / `delete_event`), and `parseClaudeExportJson`.
- `js/stats.js`: Category-sorted `computeTimeSplit`, `computeTimeTotal`, `computeGoalProgress` (streaks), `computePeriodAnalytics` (`this_week` / `last_week` / `last_30d`), `computeTimeTrend` (`category` / `activity`), `computeActivityHeatmap` (30 days), `computeUsageSummary` (tokens split by `usageFamily`: Claude / Gemini = Antigravity / other), and `groupSessions`.
- `js/calendar.js`: Calendar event normalization (accepts ISO/UTC/offset/zone-less/Google-API `{dateTime,date}` shapes, converted to the phone's local time), 3-day/week day ranges, overlap layout, event → activity mapping (`eventActivity`: an `Activity: <name>` line in the description, else the earliest title keyword from `TITLE_KEYWORDS` or an activity name/alias, else gray `Other`; bars, chips and the legend use that activity's color), `activityLegend`, and the time-grid renderer `renderTimeGrid` (`onEventTap`, `onSlotTap` → new event at the tapped half hour).
- `js/money.js`: CNY ↔ JPY live & locked-FX accounting, 6 expense categories (`餐饮`, `交通`, `购物`, `娱乐`, `房租`, `其他`) + `收入`, shorthand parser `parseExpenseQuickText`, monthly budget/balance computation `computeMoneySummary` (`avgDailyOut` averages only over days with a logged expense), `computeAccountsSummary`, and SVG donut/daily bar charts.
- `js/charts.js`: Pure SVG renderers (`renderDonut`, `renderCategoryBar`, `renderTimeTrend`, `renderHeatmap`, `renderUsageChart`) with touch-friendly tooltips and `-webkit-user-select: none`.
- `js/state.js`: Local-first instant store backed by `localStorage` (`wfh_live_cache_v1`) and a persistent background sync queue (`wfh_sync_queue_v1`) with exponential retry, ID reconciliation, and FX reconciliation on queued expenses.
- `js/app.js`: View renderers (swipeable day/week donut date navigation and swipe/long-press goal editing in `记录`; `日程` = time-grid calendar + agenda list + Todo + daily Routine; `工作台`; `记账` = CNY/JPY quick log, budgets, balance & charts, and 余额转换 between two accounts (`store.transferBalance`: only the two balances change via two `upsert_account` syncs, no expense row, undo from the toast); `统计`), per-tab error boundary, modals, pull-to-refresh, theme switcher, and event wiring.

## Path & Deployment Rules

- **All asset paths MUST remain relative (`./...`)** so the app works both at root (`/`) and under the GitHub Pages subpath (`/workflow-hub-pwa/`).
- Pushing to `main` automatically deploys to GitHub Pages (usually live within ~30 seconds).
- Use `font-size: 16px` on form inputs/selects so iOS Safari does not auto-zoom on focus.
- Keep UI copy in **Chinese**, while keeping preset activity names in **English** (`Research`, `Study`, `Sleep`, `DJing`, `Travel`, etc.) and iOS/Mac/GitHub/Google menu terms in English.

## Change Checklist (every change, Mac or cloud)

1. **Before editing**: `git fetch origin && git rebase origin/main`; both the Mac and cloud sessions push to `main`.
2. **New files**: reference any new JS or asset file with a relative `./` path **and** add it to the `ASSETS` list in `sw.js`, or the first offline launch will miss it.
3. **Theme colors**: the Warm Paper (light) variables are defined twice in `styles.css`, in the `@media (prefers-color-scheme: light)` block and in `:root[data-theme="paper"]`; change both together.
4. **Cache version**: bump `CACHE_NAME` in `sw.js` by +1 when any frontend file changes (HTML, CSS, JS, `manifest.json`, `icons/`). Docs-only changes (`CLAUDE.md`, `README.md`) do not need a bump.
5. **Syntax check**: if Node is available, syntax-check every changed JS file as an ES module before pushing. With zero build, a single syntax error blanks the whole app.
6. **Publish**: commit, then `git push origin HEAD:main` (see the Cloud sessions rule above).
7. **Backend changes**: edit `sync/apps-script/Code.gs`, push, then say clearly that it still has to be deployed: the live Web App only changes when someone updates the existing deployment on `script.google.com` (steps in `sync/CLAUDE.md`). Tell the user first if a change needs a new Sheet tab or column.
8. **Report back** after every push: what changed, the commit hash, the new `CACHE_NAME`, and a reminder to reopen the home-screen PWA after about 30 seconds.

## Live Backend API Contract (Google Apps Script, Version 7)

- **CORS rule**: All `POST` requests MUST use `Content-Type: text/plain;charset=utf-8` with a JSON-stringified body (never `application/json`, which triggers an unsupported `OPTIONS` preflight on Apps Script) and `redirect: 'follow'`.
- **GET `?action=snapshot&token=...&skipGoogleCal=1`**:
  - Returns `{ ok: true, time_days, time_goals, time_activities, ai_sessions, ai_usage, calendar_events, routines, todos, expenses, budgets, accounts, fx, serverTime }`.
- **GET `?action=fx_rate&token=...&force=1`**:
  - Returns `{ ok: true, fx: { cnyToJpy, updatedAt, source } }`.
- **POST actions** (all include `token` in JSON body):
  - `log_time`: `{ activity, minutes, date, timestamp, source, note }`
  - `update_time`: `{ origTimestamp, origActivity, origMinutes, activity, minutes, date, time, timestamp, note }`
  - `delete_time`: `{ timestamp, activity, minutes }`
  - `import_time_batch`: `{ entries: [{ date, timestamp, activity, minutes, source, note }] }` (deduplicated server-side)
  - `upsert_goal` / `delete_goal`
  - `upsert_activity` / `delete_activity`
  - `upsert_routine` / `toggle_routine` / `delete_routine`
  - `upsert_todo` (`addCalendarReminder: true` creates a Google Calendar event with popup reminders) / `toggle_todo` / `delete_todo`
  - `upsert_expense` / `delete_expense` / `upsert_budget` / `delete_budget` / `upsert_account` / `delete_account`
  - `sync_agents`: `{ machine, rows, usage, quota, snapshotAt }` replaces only the rows of that `machine`; other computers' rows stay. Snapshot `ai_sessions` / `ai_usage` items carry `machine`.
- **Google Calendar (`Calendar.gs`, a separate file in the Apps Script project, hooked by one line at the top of `doGet` / `doPost`; not in this repo)**:
  - GET `?action=calendar&token=...&from=YYYY-MM-DD&to=YYYY-MM-DD` → `{ ok, source: 'calendar_gs', calendar, timeZone, events: [{ id, title, start, end, allDay, cal: 'Google', location, description, recurring }] }`. Timed `start`/`end` are UTC ISO; all-day ones are `YYYY-MM-DD` with an exclusive end.
  - POST `create_event` / `update_event`: `{ id?, title, allDay, date, start, end, location, description }` → `{ ok, event }`. POST `delete_event`: `{ id }`. Recurring events are read-only.
  - If the response lacks `source: 'calendar_gs'`, the PWA treats Calendar.gs as not installed and falls back to the snapshot's `calendar_events` (adding events is disabled).

> Note: Changing frontend UI/JS/CSS only requires pushing to `main`. Only adding **new** backend actions or Sheet tabs requires updating `sync/apps-script/Code.gs` and deploying it on `script.google.com`.
