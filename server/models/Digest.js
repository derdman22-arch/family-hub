const mongoose = require('mongoose');

// One day's digest (collection `digests`), posted by the scheduled digest
// agent. Its stories are the DigestItems with the same date.
const digestSchema = new mongoose.Schema(
  {
    date:     { type: String, required: true, unique: true }, // YYYY-MM-DD, Eastern
    intro:    { type: String, default: '' },
    postedBy: { type: String, default: 'digest agent' },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Digest', digestSchema);
