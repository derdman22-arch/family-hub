# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Commands

```bash
npm run dev        # frontend (http://localhost:3000) + API (http://localhost:5000) together
npm start          # frontend only — sign-in will fail without the API running
npm run server     # API only (node server/index.js)
npm run build      # production build
npm test -- --watchAll=false  # run tests once (CI mode)
```

Known issues: `package-lock.json` is out of sync, so `npm ci` fails; use `npm install --no-save` locally. `src/App.test.js` is the CRA boilerplate test and fails (Jest can't resolve `react-router-dom` v7).

## What it is

A home-screen web app (PWA) for two family members on iPhones: a Home page, the shared Google family calendar, a to-do list per person, a shared grocery list, and the St. Pete Daily Digest. Adding or completing a to-do sends a push notification to the other person.

Stack: React (CRA) on Vercel, Express on Render, MongoDB Atlas (`prod` database). Collections: `users`, `notes`, `grocerylists`, `groceryitems`, `pushsubscriptions`, `dailypushes`, `digests`, `digestitems`, `watchitems`, `digestprefs`. Merging to `main` deploys to production: Vercel rebuilds the frontend and Render auto-deploys the API a few minutes later, so a new API route can 404 briefly after the frontend ships.

## Environment Variables

Copy `.env.example` → `.env.local` (frontend) and `server/.env.example` → `server/.env` (API) before running locally. Both are gitignored. `server/.env.example` documents every server variable.

**Frontend** — only `REACT_APP_GOOGLE_CLIENT_ID` (ships in the public bundle; never put secrets in `REACT_APP_*`).

**Server** (`server/.env`, Render dashboard in production): `MONGODB_URI` (Atlas `prod` database, direct non-SRV format), `JWT_SECRET`, `GOOGLE_CLIENT_ID` (must equal the frontend's), `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY` (32 bytes base64; encrypts stored refresh tokens), `GOOGLE_CALENDAR_ID`, `VAPID_PUBLIC_KEY` / `VAPID_PRIVATE_KEY` / `VAPID_SUBJECT` (web push; optional — push is disabled without them), `CLIENT_ORIGIN` (comma-separated allowed origins), `PORT`, `DIGEST_INGEST_TOKEN` (optional; turns on digest posting), `DIGEST_RUN_URL` / `DIGEST_RUN_TOKEN` (optional; the digest task's API trigger, for "Run digest now"). The server refuses to start without the first five.

## Architecture

**Auth flow** — Google authorization-code flow with a full-page redirect (popups are unreliable in iOS home-screen apps). `authService.startGoogleSignIn` sends the browser to Google with a random `state` in `localStorage`; Google redirects to `/auth/callback`, which `App.js` handles before the router: it checks `state` and POSTs `{ code, redirect_uri }` to `/api/auth/google`. The server (`server/routes/auth.js`) only accepts redirect URIs of `CLIENT_ORIGIN` + `/auth/callback`, exchanges the code with the client secret, and looks the email up in the MongoDB `users` collection. There is no auto-create: **only emails already in that collection can sign in**. Google only returns a refresh token on the consent screen, so if the user has none stored the server replies `{ needsConsent: true }` and the frontend restarts with `prompt=consent`. The refresh token is stored AES-GCM-encrypted on the user (`googleRefreshToken`, `select: false`). The server returns a 60-day JWT; the frontend keeps `{ token, user }` in `localStorage` under `fh_session`. `requireAuth` verifies the JWT *and* re-checks the user still exists. Any 401 from the API (including `GOOGLE_REAUTH` when Google rejects the refresh token) clears the session and shows the sign-in screen with the reason. To add a family member, insert a `users` document with their lowercase Google email.

**Backend** (`server/`) — Express + Mongoose. Routes, all behind `requireAuth` except auth and health:
- `/api/auth` (rate-limited, keyed on the client IP Vercel forwards)
- `/api/calendar/events` — proxies Google Calendar (list/create/patch/delete) as the requesting user via `lib/google.js`, which refreshes and caches access tokens in memory. Multi-day all-day events and timed events that cross midnight are drawn as bars across days on the frontend (`CalendarPage.js`); locations link to plain Google/Apple Maps search URLs (no autocomplete), and a pasted Google/Apple Maps link is shown by its place name
- `/api/notes` — to-dos (model `Note`, collection `notes`). `assignedTo` is whose list it's on; older notes without it belong to their creator (`Note.openFor`). Completed to-dos older than 30 days aren't returned. A to-do can `repeat` (`{ every, unit }`, unit day/week/month/year, `lib/repeat.js`): checking it off creates the next copy, due on the first repeat after today, and links it in `nextId` so unchecking removes it. Creating or completing one calls `lib/push.notifyOthers`, which pushes to every other user's devices with their open-to-do count as the badge
- `/api/grocery` — shared grocery lists (`GroceryList`, `GroceryItem`). The newest list is the current one; "Clear" hides checked items (`clearedAt`) and older lists are kept as purchase history. Items record who checked them off (`checkedBy`) and a store section (`group`, keys in `lib/groceryGroups.js`, mirrored in `src/utils/groceryGroups.js`). New items reuse the section the same text was last filed under, else a keyword guess. Grocery changes don't send push. `GET /suggestions` returns "probably due" items from purchase history (`lib/grocerySuggest.js`: names normalized, 3+ trips, due at 85% of the median gap), shown on the Grocery page and as a chip on Home; skipping one stores a `GrocerySkip` for half its gap
- `/api/push` — VAPID public key, subscribe/unsubscribe (`PushSubscription`, one per device)
- `/api/users` — family members, for the per-person to-do tabs
- `/api/digest` — the St. Pete Daily Digest. A scheduled Claude task posts each morning's stories to `POST /api/digest/ingest`, authorized by the `DIGEST_INGEST_TOKEN` bearer token (not a user JWT); the day's digest goes in `digests` and its stories in `digestitems` (events carry `eventDate`/`eventTime`/`venue`; `nearHome` marks items near the family's neighborhood; `watchId` ties an item to a `watchitems` entry the family manages on the Digest page, the agent reads that list from `GET /api/digest/watch/agent` with the same token, and a new match sends one push alert; `weekendPick` items come on Thursdays from free calendar time, which the agent reads from `GET /api/digest/agent/busy` (busy slots only, no titles) and the page keeps showing for 3 days; the digest also carries a daily `quote` and `joke`), and reposting a date replaces it. The task's prompt holds only the API address and token; it reads its instructions from `server/digest-agent.md`, served at `GET /api/digest/agent/instructions` (same token), so edit that file and deploy to change what the next run does. Items have a `category`: the St. Pete ones, plus `tech` (All-In and other AI/tech shows) and `reality` (Bravo and reality TV), which get their own tabs on the Digest page (`/digest?tab=sports|tech|reality`; the Sports tab holds followed teams and expandable box scores from `GET /api/digest/sports/boxscore?league=&event=`, ESPN's game summary, cached 1 minute live and 6 hours final). Stories that share a link are all kept (later ones get a `#item-N` fragment); only exact repeats are skipped and listed in the reply. `lib/digest/watchdog.js` checks every 10 minutes and pushes one alert if today's digest hasn't arrived by 7:40 AM Eastern (`digestprefs.missedAlertFor` stops repeats; the 7:30 morning heads-up normally claims it first and carries the news). `POST /api/digest/run` ("Run digest now" on the page) starts the task on demand through its Claude Code API trigger, using `DIGEST_RUN_URL` and `DIGEST_RUN_TOKEN` (optional; the button is hidden without them), at most once per 20 minutes. `/api/digest/weather` (National Weather Service daily and hourly forecast, cached 30 minutes; the hourly part drives `WeatherHeadsUp` in `DigestParts.js`, which flags outdoor-looking calendar events with a 40%+ rain chance or storms, on Home and the Digest) and `/api/digest/sports` (ESPN team schedules for the teams the family follows, cached 15 minutes) are fetched live. Followed teams live in `digestprefs` (one document, key `family`, seeded with the Bucs, Lightning, Magic and Rays); the Digest page adds and removes them through `/api/digest/teams` and `/api/digest/teams/search`, which searches ESPN's team lists for the leagues in `lib/digest/sports.js` `LEAGUES`
- `/api/health`

`lib/morning.js` sends each family member with notifications on a 7:30 AM Eastern push with today's calendar events and their to-dos due or overdue (skipped on a clear day); `DailyPush` records each send so it goes out once.

**Frontend data layer** — `services/` are thin async functions over `services/api.js` (adds the JWT, handles 401s); `hooks/` wrap them in React state. `useLiveRefresh` reloads data when the app returns to the foreground or the service worker relays a push (`{ type: 'refresh' }`). To-do and grocery changes are applied optimistically and reloaded on failure.

**Quick add** — `components/QuickAdd.js`: a floating + button (not on To-dos or Grocery, which have their own add box) that adds a to-do, grocery items or an event (reusing `EventFormModal` from `CalendarPage.js`); it fires `fh:changed`, which `useLiveRefresh` also listens for.

**PWA / push** — `public/sw.js` is a plain service worker (no offline caching): shows notifications, sets the app badge from the push payload, and focuses the app on tap. `services/pushService.js` registers it, subscribes (permission must be requested directly from a tap on iOS), re-syncs the subscription on launch, and unsubscribes on sign-out. iOS only supports push for apps added to the Home Screen (16.4+); `NotificationsBanner` explains that in Safari.

**Routing** — `AppShell` in `App.js`: `/` Home (week at a glance, digest in brief, to-dos due; reuses `components/DigestParts.js`), `/calendar`, `/todos`, `/grocery`, `/digest`, `/overview` (to-do stats, linked from Home, not in the nav). The "Family Hub" logo links to `/`. Unknown paths redirect to `/`.

**Styling** — Tailwind CSS v3, dark theme (`bg-gray-950` base). No CSS modules; all styles are utility classes inline. Shared pieces live in `src/components/ui.js` (`PageHeader`, `Section`/`Panel`, `SectionLink`, `Button`, `inputClass`, `EmptyState`, `ErrorNote`, `SkeletonRows`, `CheckCircle`): use them so pages stay consistent. Tap targets are at least 44px (36px for small chips); small text on cards is `text-gray-400` or lighter for contrast. Tab-bar icons are SVGs in `components/layout/NavIcons.js`. `src/index.css` holds the Tailwind directives plus a few global rules.

**Mobile** — The `md` breakpoint (768px) is the phone/desktop switch. Below it, `NavBar` shows a fixed bottom tab bar and the Calendar week renders as a per-day agenda list (the week summary is desktop-only). `AppShell` pads the bottom of the page to clear the tab bar, and fixed-position elements use `env(safe-area-inset-bottom)` for the iPhone home bar. Inputs are forced to 16px on small screens to stop iOS Safari zooming on focus.

## Deployment

Frontend on Vercel, API on Render (Starter instance — it must not sleep), database on MongoDB Atlas. `vercel.json` rewrites `/api/*` to the Render service (the frontend calls relative `/api/...` URLs; the CRA `"proxy"` setting only exists in dev) and sets security headers. The Google OAuth client needs `<origin>/auth/callback` as an authorized redirect URI for each origin. See `DEPLOY.md` for the full guide.
