const mongoose = require('mongoose');

// A grocery suggestion someone skipped, hidden for the family until `until`.
// key is the normalized item name (lib/grocerySuggest.normalize).
const grocerySkipSchema = new mongoose.Schema(
  {
    key:   { type: String, required: true, unique: true },
    until: { type: Date, required: true },
    by:    String, // userId
  },
  { timestamps: true }
);

module.exports = mongoose.model('GrocerySkip', grocerySkipSchema);
