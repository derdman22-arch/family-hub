const mongoose = require('mongoose');

// An item on one of the family's grocery lists
const groceryItemSchema = new mongoose.Schema(
  {
    list:      { type: mongoose.Schema.Types.ObjectId, ref: 'GroceryList', default: null, index: true },
    text:      { type: String, required: true, trim: true, maxlength: 200 },
    checked:   { type: Boolean, default: false },
    addedBy:   String, // userId
    checkedAt: { type: Date, default: null },
    // "Clear" hides checked items from the current list but keeps them as
    // purchase history
    clearedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

module.exports = mongoose.model('GroceryItem', groceryItemSchema);
