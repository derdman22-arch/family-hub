// Store sections, in the order the list shows them. Keys match
// server/lib/groceryGroups.js, which guesses a section for each new item.
export const GROCERY_GROUPS = [
  { key: 'produce', label: 'Produce', icon: '🥦' },
  { key: 'bakery', label: 'Bakery', icon: '🍞' },
  { key: 'meat', label: 'Meat & seafood', icon: '🥩' },
  { key: 'dairy', label: 'Dairy & eggs', icon: '🥛' },
  { key: 'frozen', label: 'Frozen', icon: '🧊' },
  { key: 'pantry', label: 'Pantry', icon: '🥫' },
  { key: 'snacks', label: 'Snacks', icon: '🍿' },
  { key: 'drinks', label: 'Drinks', icon: '🧃' },
  { key: 'household', label: 'Household', icon: '🧻' },
  { key: 'other', label: 'Other', icon: '🛒' },
];

// [{ group, items }] in store order, skipping empty groups
export function byGroup(items) {
  const known = new Set(GROCERY_GROUPS.map((g) => g.key));
  return GROCERY_GROUPS
    .map((group) => ({
      group,
      items: items.filter((i) => (known.has(i.group) ? i.group : 'other') === group.key),
    }))
    .filter((g) => g.items.length > 0);
}
