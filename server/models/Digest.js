const mongoose = require('mongoose');

// One day's digest (collection `digests`), written by the daily run. The day's
// stories are the DigestItems whose featuredOn is this date.
const gameSchema = new mongoose.Schema(
  {
    team:     String, // "Buccaneers"
    league:   String, // "NFL"
    opponent: String,
    home:     Boolean,
    date:     Date,
    state:    String, // pre | in | post
    result:   String, // "W 24–17" once played
    broadcast: String,
    link:     String,
  },
  { _id: false }
);

const digestSchema = new mongoose.Schema(
  {
    date:        { type: String, required: true, unique: true }, // YYYY-MM-DD, Eastern
    intro:       { type: String, default: '' },
    writtenBy:   { type: String, default: 'rules' }, // a Claude model id, or "rules"
    recentGames: [gameSchema],
    upcomingGames: [gameSchema],
    sourceErrors: [String],
  },
  { timestamps: true }
);

module.exports = mongoose.model('Digest', digestSchema);
