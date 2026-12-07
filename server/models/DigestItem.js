const mongoose = require('mongoose');

// One local story collected for the Daily Digest (collection `digestitems`).
// Keyed on its link so the daily run never saves the same story twice. We keep
// only the headline, a short teaser and the link: the story itself stays on
// the source's site.
const digestItemSchema = new mongoose.Schema(
  {
    url:         { type: String, required: true, unique: true },
    source:      { type: String, required: true },
    title:       { type: String, required: true },
    teaser:      { type: String, default: '' },   // from the feed, trimmed
    summary:     { type: String, default: null }, // Claude's one-liner, when used
    category:    { type: String, enum: ['government', 'food', 'fun', 'development', 'news'], default: 'news' },
    imageUrl:    { type: String, default: null },
    publishedAt: { type: Date, required: true },
    // The digest (YYYY-MM-DD, Eastern) that featured it, if any
    featuredOn:  { type: String, default: null },
  },
  { timestamps: true }
);

digestItemSchema.index({ publishedAt: -1 });
digestItemSchema.index({ featuredOn: 1 });

module.exports = mongoose.model('DigestItem', digestItemSchema);
