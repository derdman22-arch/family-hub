const mongoose = require('mongoose');

// One story in a day's digest (collection `digestitems`), posted by the
// scheduled digest agent. We keep the headline, a short summary and the link;
// the story itself stays on the source's site.
const CATEGORIES = ['government', 'food', 'fun', 'development', 'news'];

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
  },
  { timestamps: true }
);

digestItemSchema.index({ date: 1, url: 1 }, { unique: true });

module.exports = mongoose.model('DigestItem', digestItemSchema);
module.exports.CATEGORIES = CATEGORIES;
