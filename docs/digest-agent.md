# Daily Digest agent

A scheduled Claude task runs this every morning. It gathers St. Petersburg, FL
news and posts the day's digest to the app. The app saves it (`digests` and
`digestitems` collections) and shows it on the Digest tab next to a live
weather forecast and live team scores, which the app fetches on its own.

## What to collect

Look at stories from the last 2 days, mainly from:

- St. Pete Rising: https://feeds.feedburner.com/StPeteRising (openings, development)
- St. Pete Catalyst: https://stpetecatalyst.com/feed/ (city government, business, culture)
- I Love the Burg: https://ilovetheburg.com/feed/ (events, food, things to do)
- City of St. Petersburg news, and any big Pinellas County news found with a web search

Choose 8 to 12 stories that matter most to a household living in St. Pete,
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
Every story must link to the original article (`url`), never to a search page.

## How to post

POST JSON to `$DIGEST_API_URL/api/digest/ingest` with the header
`Authorization: Bearer $DIGEST_INGEST_TOKEN`. `date` is today in St. Pete
(America/New_York), YYYY-MM-DD. Posting the same date again replaces that day.

```json
{
  "date": "2026-12-07",
  "intro": "Two sentences.",
  "items": [
    {
      "title": "Headline as the source wrote it",
      "url": "https://stpeterising.com/home/...",
      "source": "St. Pete Rising",
      "category": "food",
      "summary": "One sentence, at most 25 words.",
      "publishedAt": "2026-12-05T14:53:00Z"
    }
  ]
}
```

`category` is one of `government`, `food`, `fun`, `development`, `news`.
Limits: at most 30 items, title 200 characters, summary 400, intro 600.
A 201 reply means it was saved. Report any other reply with its error message.
