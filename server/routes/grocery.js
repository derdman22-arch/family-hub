const express = require('express');
const GroceryItem = require('../models/GroceryItem');
const GroceryList = require('../models/GroceryList');
const User = require('../models/User');
const requireAuth = require('../middleware/auth');

const router = express.Router();

router.use(requireAuth);

// The newest list is the current one. The first time this runs (before lists
// existed) it creates one and moves the existing items onto it.
async function currentList(req) {
  const latest = await GroceryList.findOne().sort({ createdAt: -1 });
  if (latest) return latest;
  const list = await GroceryList.create({ createdBy: { userId: req.user.userId, username: req.user.email } });
  await GroceryItem.updateMany({ list: null }, { list: list._id });
  return list;
}

// GET /api/grocery — items on the current list (cleared ones hidden)
router.get('/', async (req, res) => {
  try {
    const list = await currentList(req);
    res.json(await GroceryItem.find({ list: list._id, clearedAt: null }).sort({ createdAt: 1 }));
  } catch {
    res.status(500).json({ error: 'Failed to fetch grocery list' });
  }
});

// GET /api/grocery/lists — every list, newest (current) first, with who
// started it and item counts
router.get('/lists', async (req, res) => {
  try {
    await currentList(req);
    const [lists, counts] = await Promise.all([
      GroceryList.find().sort({ createdAt: -1 }).lean(),
      GroceryItem.aggregate([
        { $group: { _id: '$list', items: { $sum: 1 }, bought: { $sum: { $cond: ['$checked', 1, 0] } } } },
      ]),
    ]);
    const countOf = Object.fromEntries(counts.map((c) => [String(c._id), c]));
    const users = await User.find({ _id: { $in: [...new Set(lists.map((l) => l.createdBy.userId))] } }, 'name');
    const nameOf = Object.fromEntries(users.map((u) => [u._id.toString(), u.name]));
    res.json(lists.map((l, i) => ({
      _id: l._id,
      createdAt: l.createdAt,
      createdBy: { userId: l.createdBy.userId, name: nameOf[l.createdBy.userId] || l.createdBy.username },
      current: i === 0,
      items: countOf[String(l._id)]?.items || 0,
      bought: countOf[String(l._id)]?.bought || 0,
    })));
  } catch {
    res.status(500).json({ error: 'Failed to fetch lists' });
  }
});

// GET /api/grocery/lists/:id/items — everything that was on a list
router.get('/lists/:id/items', async (req, res) => {
  try {
    res.json(await GroceryItem.find({ list: req.params.id }).sort({ createdAt: 1 }));
  } catch {
    res.status(500).json({ error: 'Failed to fetch list items' });
  }
});

// POST /api/grocery/lists — start a new current list. Anything not bought
// yet moves over to it; the old list keeps what was bought.
router.post('/lists', async (req, res) => {
  try {
    const previous = await currentList(req);
    const list = await GroceryList.create({ createdBy: { userId: req.user.userId, username: req.user.email } });
    await GroceryItem.updateMany({ list: previous._id, checked: false }, { list: list._id });
    res.status(201).json(list);
  } catch {
    res.status(500).json({ error: 'Failed to start a new list' });
  }
});

router.post('/', async (req, res) => {
  const { text } = req.body;
  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'text required' });
  }
  try {
    const list = await currentList(req);
    res.status(201).json(await GroceryItem.create({ list: list._id, text, addedBy: req.user.userId }));
  } catch {
    res.status(500).json({ error: 'Failed to add item' });
  }
});

router.patch('/:id', async (req, res) => {
  const { checked, text } = req.body;
  const patch = {};
  if (typeof checked === 'boolean') {
    patch.checked = checked;
    patch.checkedAt = checked ? new Date() : null;
  }
  if (typeof text === 'string' && text.trim()) patch.text = text;
  try {
    const item = await GroceryItem.findByIdAndUpdate(req.params.id, patch, { new: true });
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.json(item);
  } catch {
    res.status(500).json({ error: 'Failed to update item' });
  }
});

// DELETE /api/grocery/checked — hides checked items from the current list.
// They stay in the database as purchase history.
router.delete('/checked', async (req, res) => {
  try {
    const list = await currentList(req);
    await GroceryItem.updateMany({ list: list._id, checked: true, clearedAt: null }, { clearedAt: new Date() });
    res.status(204).end();
  } catch {
    res.status(500).json({ error: 'Failed to clear items' });
  }
});

// Deleting one item (a mistake, a duplicate) removes it for good
router.delete('/:id', async (req, res) => {
  try {
    const item = await GroceryItem.findByIdAndDelete(req.params.id);
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.status(204).end();
  } catch {
    res.status(500).json({ error: 'Failed to delete item' });
  }
});

module.exports = router;
