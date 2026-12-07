# Family Hub — Plan

A home-screen app that helps a busy family of two run the week: what's on the calendar, who's doing what, what we need from the store, and what's happening around St. Pete. The test for any feature: does it help a busy family?

This replaces the original plan (a Google Sheets–backed finance tracker first). The app went a different way: MongoDB instead of Sheets, and calendar, to-dos, grocery and the digest first.

## Built

**Foundation**
- PWA installed to the iPhone Home Screen; push notifications and the app badge (iOS 16.4+)
- Google sign-in (redirect flow) limited to emails in the `users` collection; 60-day sessions
- React on Vercel, Express on Render (auto-deploys from `main`), MongoDB Atlas

**Home** (`/`)
- Week at a glance from the family calendar, today's digest in brief, to-dos that are due
- Links to "Done together" to-do stats (`/overview`)

**Calendar** (`/calendar`)
- The shared Google family calendar, read and written as the signed-in person
- Month and week views; a per-day agenda on phones
- Multi-day and overnight events as bars across days
- Location links to Google Maps and Apple Maps; pasted map links show the place name

**To-dos** (`/todos`)
- A list per person plus "Anyone", with priority and due date
- Push to the other person when a to-do is added or completed; badge shows open to-dos
- Completed to-dos drop off after 30 days

**Grocery** (`/grocery`)
- One shared list, grouped by store section; sections remembered per item, else a keyword guess
- Shows who checked each item off
- "Clear" starts a new trip and keeps old lists as purchase history
- "Probably due" suggestions from purchase history (items bought on 3+ trips whose usual gap has about passed): tap to add, or skip for a few days. Home shows a chip when some are due

**St. Pete Daily Digest** (`/digest`)
- A scheduled Claude task runs each morning, gathers local news, government, openings, events and items near home, and posts them to the token-protected `POST /api/digest/ingest`. The app makes no AI calls itself. Instructions: `docs/digest-agent.md`
- "Near home" highlights for our neighborhood
- Watch list: plain phrases the family manages on the page; the task searches for them and a new match sends one push alert
- Thursday weekend picks fitted to free calendar time (the task sees busy slots only, no titles)
- Road closure and City Council badges, a daily quote and joke
- Live weather (National Weather Service) and scores and schedules for the teams we follow (ESPN); teams can be added from 10 leagues
- "Run digest now" starts the task on demand through its API trigger (`DIGEST_RUN_URL` / `DIGEST_RUN_TOKEN`), at most once per 20 minutes

## Next

- **Smarter grocery suggestions:** weight recent trips, "always buy" staples, learn from skips
- Grocery push notifications, if they turn out to be wanted

## Ideas, not scheduled

From the original plan, still open:
- Finances: budget, shared portfolio, upcoming expenses planner
- Family message board (post, reply, turn a message into a to-do)
- File uploads that read receipts, bills and recipes

Considered and parked:
- "What Dan's listening to" from Spotify (on hold; maybe overkill)
- Trash-day reminders (not needed; alley pickup)
