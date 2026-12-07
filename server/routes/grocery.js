const express = require('express');
const GroceryItem = require('../models/GroceryItem');
const GroceryList = require('../models/GroceryList');
const User = require('../models/User');
const GrocerySkip = require('../models/GrocerySkip');
const requireAuth = require('../middleware/auth');
const { GROUPS, guessGroup } = require('../lib/groceryGroups');
const { normalize, suggest } = require('../lib/grocerySuggest');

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

// API shape for items: the checker's name added to checkedBy, and a guessed
// group for items saved before groups existed
async function forClient(items) {
  const ids = [...new Set(items.map((i) => i.checkedBy?.userId).filter(Boolean))];
  const users = ids.length ? await User.find({ _id: { $in: ids } }, 'name') : [];
  const nameOf = Object.fromEntries(users.map((u) => [u._id.toString(), u.name]));
  return items.map((i) => {
    const obj = typeof i.toObject === 'function' ? i.toObject() : i;
    if (!obj.group) obj.group = guessGroup(obj.text);
    if (obj.checkedBy) {
      obj.checkedBy = { ...obj.checkedBy, name: nameOf[obj.checkedBy.userId] || obj.checkedBy.username };
    }
    return obj;
  });
}

// A new item goes in the group it was last filed under (so a correction
// sticks), otherwise a keyword guess
async function groupFor(text) {
  const exact = new RegExp(`^${text.trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
  const previous = await GroceryItem.findOne({ text: exact, group: { $exists: true } }, 'group').sort({ updatedAt: -1 });
  return previous?.group || guessGroup(text);
}

// GET /api/grocery — items on the current list (cleared ones hidden)
router.get('/', async (req, res) => {
  try {
    const list = await currentList(req);
    res.json(await forClient(await GroceryItem.find({ list: list._id, clearedAt: null }).sort({ createdAt: 1 })));
  } catch {
    res.status(500).json({ error: 'Failed to fetch grocery list' });
  }
});

// GET /api/grocery/suggestions — items the family is probably due to buy,
// from how often each was checked off before. Leaves out anything already on
// the current list and anything someone skipped recently.
router.get('/suggestions', async (req, res) => {
  try {
    const list = await currentList(req);
    const [purchases, current, skips] = await Promise.all([
      GroceryItem.find({ checked: true, checkedAt: { $ne: null } }, 'text group checkedAt').lean(),
      GroceryItem.find({ list: list._id, clearedAt: null }, 'text checked checkedAt').lean(),
      GrocerySkip.find({ until: { $gt: new Date() } }).lean(),
    ]);
    // Unbought items on the list, and anything bought in the last day, count
    // as covered
    const recent = Date.now() - 24 * 60 * 60 * 1000;
    const onList = new Set(current
      .filter((i) => !i.checked || (i.checkedAt && i.checkedAt.getTime() > recent))
      .map((i) => normalize(i.text)));
    const skipped = Object.fromEntries(skips.map((s) => [s.key, s.until]));
    res.json(suggest(purchases, { onList, skipped }).map(({ score, ...s }) => ({
      ...s, group: s.group || guessGroup(s.text),
    })));
  } catch {
    res.status(500).json({ error: 'Failed to fetch suggestions' });
  }
});

// POST /api/grocery/suggestions/skip { key, everyDays } — hide a suggestion
// for half its usual gap (at least 3 days)
router.post('/suggestions/skip', async (req, res) => {
  const { key, everyDays } = req.body;
  if (typeof key !== 'string' || !key.trim()) return res.status(400).json({ error: 'key required' });
  const days = Math.max(3, Math.round((Number(everyDays) || 0) / 2));
  try {
    await GrocerySkip.findOneAndUpdate(
      { key: normalize(key) },
      { until: new Date(Date.now() + days * 24 * 60 * 60 * 1000), by: req.user.userId },
      { upsert: true }
    );
    res.status(204).end();
  } catch {
    res.status(500).json({ error: 'Failed to skip suggestion' });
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
    res.json(await forClient(await GroceryItem.find({ list: req.params.id }).sort({ createdAt: 1 })));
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
  const { text, group } = req.body;
  if (typeof text !== 'string' || !text.trim()) {
    return res.status(400).json({ error: 'text required' });
  }
  if (group !== undefined && !GROUPS.includes(group)) {
    return res.status(400).json({ error: 'unknown group' });
  }
  try {
    const list = await currentList(req);
    const item = await GroceryItem.create({
      list: list._id, text, addedBy: req.user.userId, group: group || await groupFor(text),
    });
    res.status(201).json((await forClient([item]))[0]);
  } catch {
    res.status(500).json({ error: 'Failed to add item' });
  }
});

router.patch('/:id', async (req, res) => {
  const { checked, text, group } = req.body;
  const patch = {};
  if (typeof checked === 'boolean') {
    patch.checked = checked;
    patch.checkedAt = checked ? new Date() : null;
    patch.checkedBy = checked ? { userId: req.user.userId, username: req.user.email } : null;
  }
  if (typeof text === 'string' && text.trim()) patch.text = text;
  if (group !== undefined) {
    if (!GROUPS.includes(group)) return res.status(400).json({ error: 'unknown group' });
    patch.group = group;
  }
  try {
    const item = await GroceryItem.findByIdAndUpdate(req.params.id, patch, { new: true });
    if (!item) return res.status(404).json({ error: 'Item not found' });
    res.json((await forClient([item]))[0]);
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
