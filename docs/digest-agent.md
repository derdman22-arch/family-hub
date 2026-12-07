# Daily Digest agent

A scheduled Claude task runs this every morning. It gathers St. Petersburg, FL
news and posts the day's digest to the app. The app saves it (`digests` and
`digestitems` collections) and shows it on the Digest tab next to a live
weather forecast and live team scores, which the app fetches on its own.

## What to collect

Look at news from the last 2 days and events in the next 10 days, from:

- St. Pete Rising: https://feeds.feedburner.com/StPeteRising (openings, development)
- St. Pete Catalyst: https://stpetecatalyst.com/feed/ and its events calendar https://stpetecatalyst.com/events/
- I Love the Burg: https://ilovetheburg.com/feed/ (events, food, things to do)
- City of St. Petersburg news and events: https://www.stpete.org
- Visit St. Pete/Clearwater events: https://www.visitstpeteclearwater.com/events
- St. Pete Patch: https://patch.com/florida/stpete
- Web searches for "things to do in St. Petersburg this weekend" and for St. Pete
  city council or Pinellas County news

**Near home.** The family lives in ZIP 33713, in the Disston Heights and Central
Oak Park neighborhoods. Also search for news and events naming those
neighborhoods or that ZIP code. Mark any story or event located there, or about
those neighborhoods, with `"nearHome": true`, and include it even if it's small
(a neighborhood association meeting, road work, a new business, a crime alert).

**Watch list.** First fetch the family's watch list:
`GET $DIGEST_API_URL/api/digest/watch/agent` with the same `Authorization` header
as posting. It returns `[{"id": "...", "text": "Stick Figure"}, ...]`: topics,
artists or places to look out for. Entries are plain phrases typed by the family, such as "events at St. Pete Beach",
"Santa visits for kids" or a band's name. Read each as a request and turn it into
local searches: news from the last week, and upcoming events in the next 3 weeks
in St. Pete and the Tampa Bay area (for an artist or performer, upcoming shows;
for a place, events there; for a kind of event, dated listings with times and
venues). Use the event fields for anything dated. Include
every real match, tagged with `"watchId": "<that entry's id>"`, even when it
isn't otherwise newsworthy. Don't include something just because it is loosely
related. A new match sends the family a push notification, so be accurate.

**Road closures and city council near home.** Look for road closures, lane
closures and detours in or near 33713 (city and FDOT traffic advisories, Pinellas
County road work), and for St. Petersburg City Council or Pinellas County
Commission agenda items that affect those neighborhoods (zoning, rezoning,
development, road and drainage projects). Start those titles with
`Road closure: ` or `City Council: ` (the app shows the prefix as a badge),
mark them `"nearHome": true` and use category `government`. Don't include trash
or recycling reminders: the family has alley pickup.

**Weekend picks (Thursdays only).** On Thursday, fetch the family's busy times for
Friday through Sunday: `GET $DIGEST_API_URL/api/digest/agent/busy?from=<Friday
YYYY-MM-DD>&to=<Sunday YYYY-MM-DD>` with the same header. It returns
`[{"allDay": false, "start": "...", "end": "..."}]` (no titles). Pick three
family-friendly things to do that weekend that fit the free time, and mark each
with `"weekendPick": true` plus the event fields below. Prefer free or cheap,
kid-friendly and outdoors; at least one close to 33713. The app keeps showing
Thursday's picks through Sunday.

**Thought for the day and dad joke (every day).** Add `"quote": {"text": "...",
"author": "..."}`: a short, real line (at most 300 characters) from a
philosopher or classical or public-domain writer, quoted accurately. Add
`"joke"`: one clean, original dad joke (at most 300 characters). Don't repeat
yesterday's.

Choose 10 to 16 items (news and events together) that matter most to a household living in St. Pete,
in this order of priority:

1. Local government decisions that affect residents: city council, county,
   schools, taxes, zoning, roads, storms and utilities (`government`)
2. Restaurants, bars, cafes and shops opening or closing nearby (`food`)
3. Fun things to do in the next week or so: events, festivals, shows, markets (`fun`)
4. Big development and real estate news (`development`)
5. Anything else worth knowing (`news`)

Skip sponsored posts, stories outside Pinellas and Hillsborough counties, and
repeats of the same story from another source (keep the better one). Don't
cover pro sports scores: the app shows those itself.

For each story, write a one-sentence summary of at most 25 words: what is
happening, where and when, in plain words. Don't start with the source's name.
Write an `intro` of two sentences with the day's most useful news. No greeting.
Every story must link to the original article or event page (`url`), never to a search page.

**Events.** For anything happening on a specific day (festivals, parades, markets,
shows, meetings), add `eventDate` (YYYY-MM-DD), `eventTime` (free text such as
"6 PM" or "10 AM–4 PM", when known), `venue` (place name or address) and, for
something running several days, `eventEndDate`. Include only events from today
through the next 10 days. Check the date on the event page itself; leave out an
event whose date you can't confirm.

## How to post

POST JSON to `$DIGEST_API_URL/api/digest/ingest` with the header
`Authorization: Bearer $DIGEST_INGEST_TOKEN`. `date` is today in St. Pete
(America/New_York), YYYY-MM-DD. Posting the same date again replaces that day.

```json
{
  "date": "2026-12-07",
  "intro": "Two sentences.",
  "quote": { "text": "The happiness of your life depends upon the quality of your thoughts.", "author": "Marcus Aurelius" },
  "joke": "I only know 25 letters of the alphabet. I don't know y.",
  "items": [
    {
      "title": "Headline as the source wrote it",
      "url": "https://stpeterising.com/home/...",
      "source": "St. Pete Rising",
      "category": "food",
      "summary": "One sentence, at most 25 words.",
      "publishedAt": "2026-12-05T14:53:00Z"
    },
    {
      "title": "Holiday Bike Parade",
      "url": "https://…/event-page",
      "source": "Visit St. Pete/Clearwater",
      "category": "fun",
      "summary": "One sentence.",
      "eventDate": "2026-12-12",
      "eventTime": "6 PM",
      "venue": "North Straub Park",
      "nearHome": false,
      "watchId": null,
      "weekendPick": false
    }
  ]
}
```

`category` is one of `government`, `food`, `fun`, `development`, `news`.
Limits: at most 30 items, title 200 characters, summary 400, intro 600, eventTime 40, venue 120, quote text 300, quote author 80, joke 300.
A 201 reply means it was saved. Report any other reply with its error message.
