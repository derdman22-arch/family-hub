// Store sections for grocery items. The order is roughly the walk through a
// store, and the list page shows groups in this order. Keep the keys in step
// with src/utils/groceryGroups.js.
const GROUPS = ['produce', 'bakery', 'meat', 'dairy', 'frozen', 'pantry', 'snacks', 'drinks', 'household', 'other'];

// Matched as whole words (plurals allowed). The longest match wins, so
// "peanut butter" is pantry, not dairy, and "ice cream" is frozen.
const KEYWORDS = [
  ['frozen', ['frozen', 'ice cream', 'popsicle', 'pizza rolls', 'waffles', 'tater tots', 'fries']],
  ['drinks', ['water', 'juice', 'soda', 'pop', 'coffee', 'tea', 'beer', 'wine', 'seltzer', 'orange juice', 'sparkling water', 'la croix', 'gatorade', 'lemonade', 'kombucha']],
  ['dairy', ['milk', 'cheese', 'yogurt', 'yoghurt', 'butter', 'cream', 'eggs', 'egg', 'sour cream', 'cottage', 'half and half', 'creamer']],
  ['meat', ['chicken', 'beef', 'steak', 'pork', 'bacon', 'sausage', 'ham', 'turkey', 'salmon', 'shrimp', 'fish', 'tuna steak', 'ground', 'hot dog', 'brats', 'deli', 'lunch meat']],
  ['produce', ['apple', 'banana', 'lettuce', 'spinach', 'tomato', 'onion', 'garlic', 'potato', 'carrot', 'celery', 'pepper', 'avocado', 'lemon', 'lime', 'orange', 'berry', 'berries', 'strawberries', 'blueberries', 'raspberries', 'grape', 'cucumber', 'broccoli', 'cilantro', 'parsley', 'mushroom', 'zucchini', 'corn', 'salad', 'fruit', 'kale', 'peach', 'pear', 'melon', 'herbs', 'ginger', 'jalapeno']],
  ['bakery', ['bread', 'bagel', 'bun', 'roll', 'tortilla', 'muffin', 'croissant', 'pita', 'english muffin', 'cake', 'donut']],
  ['household', ['paper towel', 'toilet paper', 'napkin', 'soap', 'detergent', 'dish', 'trash bag', 'foil', 'plastic wrap', 'ziploc', 'sponge', 'shampoo', 'conditioner', 'toothpaste', 'deodorant', 'tissues', 'kleenex', 'diapers', 'wipes', 'cleaner', 'bleach', 'batteries', 'light bulb', 'dog food', 'dog treats', 'cat food', 'litter']],
  ['snacks', ['chips', 'crackers', 'cookies', 'pretzels', 'popcorn', 'candy', 'chocolate', 'granola bar', 'tortilla chips', 'nuts', 'trail mix', 'goldfish', 'salsa']],
  ['pantry', ['rice', 'pasta', 'noodle', 'flour', 'sugar', 'oil', 'vinegar', 'sauce', 'cereal', 'oatmeal', 'oats', 'beans', 'soup', 'broth', 'peanut butter', 'jelly', 'jam', 'honey', 'syrup', 'spice', 'salt', 'ketchup', 'mustard', 'mayo', 'dressing', 'canned', 'can of', 'tuna', 'baking', 'seasoning']],
];

const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const MATCHERS = KEYWORDS.flatMap(([group, words]) =>
  words.map((w) => ({ group, length: w.length, re: new RegExp(`\\b${escape(w)}(s|es)?\\b`, 'i') }))
);

function guessGroup(text) {
  let best = null;
  for (const m of MATCHERS) {
    if ((!best || m.length > best.length) && m.re.test(text)) best = m;
  }
  return best ? best.group : 'other';
}

module.exports = { GROUPS, guessGroup };
