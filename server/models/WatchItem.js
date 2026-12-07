const mongoose = require('mongoose');

// A topic, artist or place the family wants the Daily Digest to watch for
// (collection `watchitems`). The morning digest agent reads the list, searches
// for each, and tags matching stories with the item's id.
const watchItemSchema = new mongoose.Schema(
  {
    text:      { type: String, required: true, trim: true, maxlength: 120 },
    createdBy: { userId: String, username: String },
    // Links already announced with a push alert, so a match alerts only once
    alertedUrls: { type: [String], default: [] },
    lastMatchAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('WatchItem', watchItemSchema);
