const mongoose = require('mongoose');

// One shopping trip's list. The newest is the current list; older ones are
// kept as history of what was bought (createdAt from timestamps).
const groceryListSchema = new mongoose.Schema(
  {
    createdBy: {
      userId:   { type: String, required: true },
      username: String,
    },
  },
  { timestamps: true }
);

groceryListSchema.index({ createdAt: -1 });

module.exports = mongoose.model('GroceryList', groceryListSchema);
