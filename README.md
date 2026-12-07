# Family Hub

A home-screen web app (PWA) for our family's iPhones. It brings together the shared Google family calendar, a to-do list for each person, a shared grocery list, and a morning St. Pete Daily Digest. Adding or finishing a to-do sends a push notification to the other person.

## What's in the app

| Page | Path | What it does |
| --- | --- | --- |
| Home | `/` | Week at a glance from the family calendar, today's digest in brief, and to-dos that are due. The "Family Hub" logo always leads here. |
| Calendar | `/calendar` | The shared Google family calendar: month and week views (a per-day agenda on phones), add, edit and delete events. Multi-day and overnight events draw as bars across days. Event locations open in Google Maps or Apple Maps, and a pasted map link shows its place name. |
| To-dos | `/todos` | A list per person plus "Anyone", with priority and due date. Adding or completing one pushes a notification (with an app badge count) to the other person. |
| Grocery | `/grocery` | A shared list grouped by store section. New items are filed under the section the same item went in last time, else a keyword guess; tap the icon to move one. Shows who checked each item off. "Clear" starts a fresh list and keeps the old one as history. An automatic list built from that history is in the works. |
| Digest | `/digest` | The St. Pete Daily Digest: local news, government, openings, events and things near home, posted each morning by a scheduled Claude task. Also live weather (National Weather Service) and scores and schedules for the teams we follow (ESPN), a watch list, Thursday weekend picks, a daily quote and joke, and a "Run digest now" button. |
| Done together | `/overview` | To-do stats, linked from Home. |

Only family members whose Google email is already in the `users` collection can sign in.

## How it's built

- **Frontend:** React (Create React App) with Tailwind CSS and React Router, hosted on **Vercel**. A plain service worker (`public/sw.js`) handles push notifications and the app badge.
- **API:** Express + Mongoose in `server/`, hosted on **Render** (Starter instance, so it doesn't sleep). Vercel forwards `/api/*` to it (`vercel.json`).
- **Database:** **MongoDB Atlas**, `prod` database. Collections: `users`, `notes` (to-dos), `grocerylists`, `groceryitems`, `pushsubscriptions`, `digests`, `digestitems`, `watchitems`, `digestprefs`.
- **Sign-in:** Google OAuth (authorization-code flow with a full-page redirect), then a 60-day app JWT. The server keeps each person's Google refresh token, encrypted, to call Google Calendar for them.
- **Digest:** a scheduled Claude task (instructions in [`docs/digest-agent.md`](docs/digest-agent.md)) gathers the news each morning and posts it to `POST /api/digest/ingest` with a bearer token. The app itself makes no AI calls.

**Deploys:** merging to `main` deploys both sides. Vercel rebuilds the frontend and Render redeploys the API, usually a few minutes after Vercel.

## Running it locally

```bash
npm install && (cd server && npm install)
cp .env.example .env.local          # frontend
cp server/.env.example server/.env  # API; fill in the values
npm run dev                         # frontend on :3000 + API on :5000
```

Other scripts: `npm start` (frontend only), `npm run server` (API only), `npm run build`, `npm test -- --watchAll=false`.

## Configuration

Environment variable names only; values live in `.env.local`, `server/.env`, and the Vercel and Render dashboards, never in git. `server/.env.example` explains each one.

- **Frontend (Vercel):** `REACT_APP_GOOGLE_CLIENT_ID`
- **API (Render), required:** `MONGODB_URI`, `JWT_SECRET`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `TOKEN_ENCRYPTION_KEY`
- **API, other:** `GOOGLE_CALENDAR_ID`, `CLIENT_ORIGIN`, `PORT`
- **Push (optional):** `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT`
- **Digest (optional):** `DIGEST_INGEST_TOKEN` (turns on posting), `DIGEST_RUN_URL` and `DIGEST_RUN_TOKEN` (turn on "Run digest now")

## More docs

- [`CLAUDE.md`](CLAUDE.md): architecture and conventions, in detail
- [`DEPLOY.md`](DEPLOY.md): setting up Atlas, Render, Vercel and Google OAuth
- [`docs/digest-agent.md`](docs/digest-agent.md): what the morning digest task does
- [`PLAN.md`](PLAN.md): what's built and where it's going
- [`TODO.md`](TODO.md): the near-term list
