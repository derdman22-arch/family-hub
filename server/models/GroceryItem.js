const mongoose = require('mongoose');
const { GROUPS } = require('../lib/groceryGroups');

// An item on one of the family's grocery lists
const groceryItemSchema = new mongoose.Schema(
  {
    list:      { type: mongoose.Schema.Types.ObjectId, ref: 'GroceryList', default: null, index: true },
    text:      { type: String, required: true, trim: true, maxlength: 200 },
    checked:   { type: Boolean, default: false },
    addedBy:   String, // userId
    checkedAt: { type: Date, default: null },
    // Who checked it off (cleared when it's unchecked)
    checkedBy: {
      type: new mongoose.Schema({ userId: String, username: String }, { _id: false }),
      default: null,
    },
    // Store section (lib/groceryGroups). Items from before groups existed have
    // none; the API fills in a guess for those.
    group:     { type: String, enum: GROUPS, default: undefined },
    // "Clear" hides checked items from the current list but keeps them as
    // purchase history
    clearedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('GroceryItem', groceryItemSchema);
