const mongoose = require('mongoose');

// One row per daily notification sent (e.g. the morning heads-up), so a
// restart or a second check the same morning can't send it twice.
const dailyPushSchema = new mongoose.Schema({
  kind:   { type: String, required: true },
  date:   { type: String, required: true }, // YYYY-MM-DD, Eastern
  userId: { type: String, required: true },
}, { timestamps: true });

dailyPushSchema.index({ kind: 1, date: 1, userId: 1 }, { unique: true });

module.exports = mongoose.model('DailyPush', dailyPushSchema);
