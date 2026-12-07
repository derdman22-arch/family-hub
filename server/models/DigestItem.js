const mongoose = require('mongoose');

// One story in a day's digest (collection `digestitems`), posted by the
// scheduled digest agent. We keep the headline, a short summary and the link;
// the story itself stays on the source's site.
const CATEGORIES = ['government', 'food', 'fun', 'development', 'news', 'tech', 'reality'];

const digestItemSchema = new mongoose.Schema(
  {
    date:        { type: String, required: true },    // the digest's day, YYYY-MM-DD
    url:         { type: String, required: true },
    source:      { type: String, required: true },
    title:       { type: String, required: true },
    summary:     { type: String, default: '' },
    category:    { type: String, enum: CATEGORIES, default: 'news' },
    publishedAt: { type: Date, default: null },
    order:       { type: Number, default: 0 },        // the agent's ranking within the day
    // For events: the day(s) it happens (YYYY-MM-DD, St. Pete time), a free-text
    // time ("7 PM", "10 AM–4 PM") and where
    eventDate:    { type: String, default: null },
    eventEndDate: { type: String, default: null },
    eventTime:    { type: String, default: '' },
    venue:        { type: String, default: '' },
    // Near the family's home: their ZIP code or neighborhoods (see docs/digest-agent.md)
    nearHome:     { type: Boolean, default: false },
    // The watch-list entry this matches (a WatchItem id), if any
    watchId:      { type: String, default: null },
    // One of Thursday's three weekend ideas, picked to fit the family's free time
    weekendPick:  { type: Boolean, default: false },
  },
  { timestamps: true }
);

digestItemSchema.index({ date: 1, url: 1 }, { unique: true });

module.exports = mongoose.model('DigestItem', digestItemSchema);
module.exports.CATEGORIES = CATEGORIES;
