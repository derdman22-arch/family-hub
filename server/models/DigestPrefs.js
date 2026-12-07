const mongoose = require('mongoose');

// Family-wide Digest settings (collection `digestprefs`, a single document
// with key "family"). Holds the teams the Digest follows; created with the
// four Tampa Bay teams the first time it's read.
const teamSchema = new mongoose.Schema(
  {
    league:    { type: String, required: true }, // key in lib/digest/sports.js LEAGUES
    espnId:    { type: String, required: true },
    abbr:      String,
    name:      String, // "New England Patriots"
    shortName: String, // "Patriots"
    logo:      String,
  },
  { _id: false }
);

const digestPrefsSchema = new mongoose.Schema(
  {
    key:   { type: String, required: true, unique: true },
    teams: { type: [teamSchema], default: [] },
    // Last date (YYYY-MM-DD) we alerted that the morning digest hadn't arrived
    missedAlertFor: { type: String, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('DigestPrefs', digestPrefsSchema);
