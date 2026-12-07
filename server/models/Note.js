const mongoose = require('mongoose');

// A to-do. Kept as "Note" so the existing `notes` collection carries over.

const userRefSchema = {
  userId:   String,
  username: String,
};

const noteSchema = new mongoose.Schema(
  {
    id:          String,
    text:        { type: String, required: true, trim: true, maxlength: 500 },
    priority:    { type: String, enum: ['High', 'Medium', 'Low'], default: 'Medium' },
    dueDate:     { type: Date, default: null },
    // Whose list it's on: a user id, or UNASSIGNED for anyone. Older notes
    // don't have it (null) and belong to their creator.
    assignedTo:  { type: String, default: null },
    completedAt: { type: Date, default: null },
    completedBy: { type: userRefSchema, default: null },
    // { every: 2, unit: 'month' }: checking it off creates the next one
    repeat: {
      type: new mongoose.Schema({
        every: { type: Number, min: 1, max: 99 },
        unit:  { type: String, enum: ['day', 'week', 'month', 'year'] },
      }, { _id: false }),
      default: null,
    },
    // The copy created when this repeating to-do was checked off (removed if it's unchecked)
    nextId:      { type: String, default: null },
    createdBy:   { type: userRefSchema, required: true },
  },
  { timestamps: true }
);

// Query for a user's open to-dos, matching the "belongs to creator" fallback above
noteSchema.statics.openFor = function openFor(userId) {
  return {
    completedAt: null,
    $or: [{ assignedTo: userId }, { assignedTo: null, 'createdBy.userId': userId }],
  };
};

// Stored in assignedTo for to-dos on nobody's list (null already means "creator's")
noteSchema.statics.UNASSIGNED = 'unassigned';

module.exports = mongoose.model('Note', noteSchema);
