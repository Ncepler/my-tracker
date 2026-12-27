// Original flat food drawings on a 48x48 grid. Claude picks one per meal; otherwise the name does.
const c = (x, y, r, f) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${f}"/>`;
const e = (x, y, rx, ry, f) => `<ellipse cx="${x}" cy="${y}" rx="${rx}" ry="${ry}" fill="${f}"/>`;
const r = (x, y, w, h, rad, f) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${rad}" fill="${f}"/>`;
const p = (d, f) => `<path d="${d}" fill="${f}"/>`;
const l = (d, s, w = 3) => `<path d="${d}" fill="none" stroke="${s}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const bowl = (f) => p('M6 25h36c0 10-8 16-18 16S6 35 6 25z', f);
const plate = e(24, 34, 20, 7, '#d9dde3') + e(24, 33, 14, 4.5, '#f4f5f7');
const cup = (f, liquid) => p('M13 12h22l-3 29H16z', f) + p('M14.5 18h19l-2 21H16.5z', liquid);
const mug = (f) => l('M34 24h3a5 5 0 0 1 0 10h-4', f) + r(11, 19, 24, 22, 6, f);

export const FOOD_ICONS = {
  pasta: bowl('#e4573d') + l('M11 24c3-9 8-9 10 0M17 24c2-12 10-12 11 0M26 24c2-9 8-9 11 0', '#f2c14e') + c(21, 18, 3.5, '#c0392b') + c(30, 20, 3, '#c0392b'),
  pizza: p('M5 13q19-9 38 0L24 43z', '#f2c14e') + l('M6 13q18-8 36 0', '#c98a3d', 6) + c(18, 19, 3.5, '#d64541') + c(30, 18, 3.5, '#d64541') + c(24, 30, 3.5, '#d64541'),
  burger: p('M8 21c0-18 32-18 32 0z', '#d9913f') + c(18, 13, 1.2, '#fbe7b5') + c(28, 12, 1.2, '#fbe7b5') + r(6, 22, 36, 5, 2.5, '#6cbf4b') + r(8, 26, 32, 6, 3, '#7a4a2b') + p('M10 26h28l-6 5-5-4z', '#f7c531') + r(8, 33, 32, 8, 4, '#d9913f'),
  sandwich: p('M6 34 24 10l18 24z', '#e9b872') + l('M8 36h32', '#6cbf4b', 4) + l('M9 39h30', '#d64541', 3) + l('M8 42h32', '#e9b872', 3),
  hotdog: r(6, 24, 36, 13, 6.5, '#e9b872') + r(4, 19, 40, 9, 4.5, '#c0533b') + l('M10 23l5-2 5 4 5-4 5 4 5-4 4 2', '#f7c531', 2),
  taco: p('M5 36a19 19 0 0 1 38 0z', '#f2c14e') + l('M9 27c3-6 7-2 9-7s7-1 9-4 6 1 8 5 4 2 4 6', '#6cbf4b', 4) + c(19, 22, 2.5, '#d64541') + c(30, 22, 2.5, '#d64541'),
  burrito: p('M10 15c0-10 28-10 28 0l-4 25c-2 5-18 5-20 0z', '#ecd3a3') + e(24, 14, 13, 5, '#7a4a2b') + c(19, 13, 2.5, '#6cbf4b') + c(28, 14, 2.5, '#d64541') + p('M12 29h24l-2 11c-2 5-18 5-20 0z', '#c9ced6'),
  fries: l('M17 26 14 8M23 26l-1-20M28 26l4-19M33 27l6-15M14 27 8 15', '#f7c531', 4) + p('M11 23c4 5 22 5 26 0l-4 20H15z', '#d64541'),
  salad: bowl('#8fb8d8') + c(15, 23, 7, '#6cbf4b') + c(25, 19, 8, '#4f9e3a') + c(34, 23, 7, '#6cbf4b') + c(21, 24, 3, '#d64541') + c(31, 18, 2.5, '#f08a24'),
  ricebowl: bowl('#3f6fb5') + p('M9 25c2-14 28-14 30 0z', '#f7f4ec') + c(19, 20, 1, '#cfc8b8') + c(28, 18, 1, '#cfc8b8') + l('M34 6 24 19M40 9 28 21', '#a8743f', 2.5),
  soup: bowl('#e07a3f') + e(24, 25, 17, 4, '#f2b441') + c(20, 25, 2, '#6cbf4b') + c(29, 24, 2, '#f08a24') + l('M18 17c-3-4 3-5 0-10M28 17c-3-4 3-5 0-10', '#b9bec6', 2.5),
  curry: plate + p('M8 32c2-12 14-12 17 0z', '#f7f4ec') + e(31, 30, 11, 6, '#d98a1f') + c(30, 29, 3, '#a85f14'),
  sushi: r(7, 20, 16, 20, 7, '#2e3b34') + e(15, 22, 8, 5, '#f7f4ec') + c(15, 22, 2.5, '#f0795a') + r(25, 24, 18, 14, 7, '#f7f4ec') + p('M24 27c3-9 17-9 20 0-6 3-14 3-20 0z', '#f0795a'),
  dumpling: plate + p('M6 33c1-18 21-18 22 0z', '#f0dcb4') + p('M22 34c1-16 19-16 20 0z', '#ecd3a3') + l('M13 21l2 3M18 20v3M30 24l2 3', '#c9a86a', 1.5),
  chicken: e(20, 21, 14, 13, '#c9772f') + e(17, 18, 6, 4, '#e09a4c') + l('M29 30l9 9', '#f4ead6', 6) + c(40, 37, 3.5, '#f4ead6') + c(36, 41, 3.5, '#f4ead6'),
  steak: plate + p('M8 25c2-13 29-16 33-4 2 9-9 15-20 13-9-1-14-4-13-9z', '#8f3f2f') + l('M16 20l8 10M24 17l8 10', '#5e261c', 2.5) + c(34, 22, 3, '#f0dcc8'),
  bacon: l('M7 17c8-7 12 7 20 0s10 1 14-2', '#b5432f', 8) + l('M7 17c8-7 12 7 20 0s10 1 14-2', '#f0c0a0', 2) + l('M7 33c8-7 12 7 20 0s10 1 14-2', '#b5432f', 8) + l('M7 33c8-7 12 7 20 0s10 1 14-2', '#f0c0a0', 2),
  fish: p('M6 25c8-15 24-15 30-3l8-8v22l-8-8c-6 12-22 12-30-3z', '#5aa0c8') + c(14, 22, 2.2, '#17303f') + l('M22 18c4 5 4 9 0 14', '#3c7ea6', 2),
  shrimp: l('M34 14C16 8 8 24 15 33s18 6 19-2', '#f0795a', 9) + l('M16 19l7 4M13 28l8-1M19 37l4-7', '#fbd0c2', 1.8) + c(33, 13, 1.6, '#17303f'),
  egg: p('M9 26c-4-10 8-19 17-15 12-1 17 9 13 17-2 12-18 14-24 7-4-1-6-5-6-9z', '#fbf8f0') + c(24, 25, 8, '#f7b731') + c(21, 22, 2.2, '#fde39a'),
  pancakes: e(24, 38, 17, 5, '#c98a3d') + e(24, 31, 17, 5, '#e0a95a') + e(24, 24, 17, 5, '#c98a3d') + e(24, 19, 16, 5, '#e9b872') + r(20, 14, 9, 6, 2, '#fbe27a') + l('M12 20v7M34 21v10', '#8a4a1e', 3),
  waffle: r(8, 8, 32, 32, 8, '#e0a95a') + l('M18 10v28M30 10v28M10 18h28M10 30h28', '#b97a2f', 3) + r(19, 19, 10, 10, 2, '#fbe27a'),
  toast: p('M9 18c-5-13 35-13 30 0v22H9z', '#c98a3d') + p('M13 19c-4-9 26-9 22 0v17H13z', '#f3d9a4') + r(19, 21, 11, 9, 2, '#fbe27a'),
  bread: r(6, 18, 36, 20, 10, '#d9913f') + l('M15 22l-4 8M25 21l-4 9M35 22l-4 8', '#f3d9a4', 3),
  bagel: `<circle cx="24" cy="24" r="13" fill="none" stroke="#d9913f" stroke-width="11"/>` + c(17, 17, 1.3, '#fbe7b5') + c(32, 19, 1.3, '#fbe7b5') + c(29, 34, 1.3, '#fbe7b5'),
  cereal: bowl('#e05b8a') + e(24, 25, 17, 4, '#f7f4ec') + c(17, 24, 3, '#e0a95a') + c(25, 26, 3, '#c98a3d') + c(32, 24, 3, '#e0a95a') + l('M34 22 41 8', '#b9bec6', 3),
  oats: bowl('#7c9a6b') + p('M9 25c3-9 27-9 30 0z', '#d9bd8c') + c(18, 21, 3, '#4b5fc0') + c(26, 19, 3, '#d64541') + c(31, 22, 2.5, '#4b5fc0'),
  yogurt: p('M12 17h24l-3 25H15z', '#f7f4ec') + r(10, 12, 28, 6, 3, '#8fb8d8') + c(24, 29, 6, '#e05b8a'),
  cheese: p('M6 30 40 14l2 8v18H6z', '#f7c531') + p('M6 30 40 14l2 8z', '#fbe27a') + c(16, 35, 2.8, '#e0a21f') + c(30, 31, 3.5, '#e0a21f'),
  apple: p('M24 15c-18-9-22 16-10 25 4 3 7 1 10 1s6 2 10-1c12-9 8-34-10-25z', '#d64541') + l('M24 15c0-5 2-8 5-9', '#7a4a2b') + e(32, 9, 5, 2.8, '#6cbf4b'),
  banana: p('M9 13c2 20 18 30 33 20-8 16-34 12-37-8-1-6 1-12 4-12z', '#f7d038') + l('M9 13l1-5', '#7a4a2b', 3.5),
  berries: c(16, 29, 9, '#4b5fc0') + c(31, 31, 10, '#d64541') + c(26, 17, 8, '#7a3f9d') + l('M29 22l3-7', '#6cbf4b'),
  orange: c(24, 26, 16, '#f08a24') + c(19, 20, 3, '#f8b266') + e(29, 10, 6, 3, '#6cbf4b'),
  watermelon: p('M4 17h40c0 15-9 24-20 24S4 32 4 17z', '#4f9e3a') + p('M8 17h32c0 12-7 20-16 20S8 29 8 17z', '#e4573d') + c(18, 23, 1.6, '#2b1c17') + c(28, 24, 1.6, '#2b1c17') + c(23, 30, 1.6, '#2b1c17'),
  grapes: c(17, 20, 6, '#7a3f9d') + c(29, 20, 6, '#8e4fb5') + c(23, 27, 6, '#7a3f9d') + c(34, 27, 5, '#7a3f9d') + c(19, 35, 6, '#8e4fb5') + c(29, 35, 5.5, '#7a3f9d') + l('M23 16l3-9', '#7a4a2b'),
  avocado: p('M24 5c-7 0-8 11-12 17-7 12 1 21 12 21s19-9 12-21C32 16 31 5 24 5z', '#4f7a2f') + p('M24 10c-4 0-6 9-9 14-5 9 1 15 9 15s14-6 9-15c-3-5-5-14-9-14z', '#d5e48a') + c(24, 29, 6, '#8a5a2b'),
  broccoli: r(20, 25, 9, 17, 4, '#a5cf6f') + c(15, 22, 9, '#3f8a3a') + c(25, 15, 10, '#4f9e3a') + c(34, 23, 9, '#3f8a3a'),
  carrot: p('M31 14c6 0 8 6 3 9L8 42c-2 1-4-1-3-3l18-23c2-3 5-2 8-2z', '#f08a24') + l('M32 15l8-9M33 17l11-4M30 14l2-10', '#4f9e3a'),
  corn: e(24, 22, 10, 17, '#f7d038') + l('M19 10v24M24 7v30M29 10v24M15 17h18M15 26h18', '#e0a21f', 1.5) + p('M24 43C10 38 9 25 13 19c2 12 8 16 11 24zM24 43c14-5 15-18 11-24-2 12-8 16-11 24z', '#6cbf4b'),
  potato: e(24, 26, 18, 13, '#c99a5b') + c(16, 22, 1.5, '#8a5a2b') + c(29, 30, 1.5, '#8a5a2b') + c(32, 21, 1.5, '#8a5a2b'),
  nuts: e(17, 27, 8, 12, '#b9793f') + e(32, 30, 8, 11, '#c98a4d') + e(27, 17, 7, 9, '#a8682f') + l('M17 19v15M32 23v14', '#8a5328', 1.2),
  peanutbutter: r(12, 14, 24, 28, 6, '#c98a3d') + r(11, 8, 26, 8, 3, '#d64541') + r(12, 23, 24, 11, 0, '#f4ead6') + e(24, 28.5, 6, 3, '#b9793f'),
  protein: p('M14 17h20v21a4 4 0 0 1-4 4H18a4 4 0 0 1-4-4z', '#dfe5ec') + p('M15.500 25h17v13a3 3 0 0 1-3 3h-11a3 3 0 0 1-3-3z', '#8a5a2b') + r(13, 10, 22, 8, 3, '#2f3b46') + r(27, 5, 6, 6, 2, '#2f3b46'),
  bar: r(5, 17, 38, 15, 4, '#8a5a2b') + p('M28 17h11a4 4 0 0 1 4 4v7a4 4 0 0 1-4 4H28l4-4-4-4 4-4z', '#3f6fb5') + c(12, 24, 2, '#c98a4d') + c(21, 26, 2, '#c98a4d'),
  milk: p('M14 16 19 8h11l5 8v26H14z', '#f7f4ec') + r(14, 24, 21, 10, 0, '#5aa0c8') + l('M19 8v8h16', '#cfd6de', 1.5),
  coffee: mug('#d9dde3') + e(23, 21, 10, 2.8, '#6b3f22') + l('M18 14c-3-4 3-4 0-9M28 14c-3-4 3-4 0-9', '#b9bec6', 2.5),
  tea: mug('#7c9a6b') + e(23, 21, 10, 2.8, '#c98a3d') + l('M19 21l-4 10', '#f4ead6', 1.5) + r(11, 30, 8, 8, 1.5, '#f4ead6'),
  soda: r(13, 9, 22, 33, 6, '#d64541') + r(15, 7, 18, 4, 2, '#b9bec6') + l('M15 27c6-6 12 6 18-2', '#f7f4ec', 4),
  juice: cup('#e8eef3', '#f59f1f') + l('M28 20 35 5', '#d64541') + c(14, 13, 6, '#f08a24'),
  smoothie: cup('#e8eef3', '#c94f8f') + p('M12 13c0-9 24-9 24 0z', '#e8eef3') + l('M24 13l5-9', '#4f9e3a'),
  water: cup('#e3edf6', '#6db7e8') + l('M19 24v10', '#d4ecfa'),
  beer: r(12, 14, 20, 28, 4, '#f2b441') + l('M32 20h5v14h-5', '#d9dde3', 4) + c(15, 14, 5, '#fbf8f0') + c(22, 12, 6, '#fbf8f0') + c(29, 14, 5, '#fbf8f0'),
  cookie: c(24, 24, 18, '#d9a05b') + c(17, 17, 3, '#6b3f22') + c(30, 20, 3, '#6b3f22') + c(20, 31, 3, '#6b3f22') + c(32, 32, 2.5, '#6b3f22'),
  donut: `<circle cx="24" cy="24" r="12.500" fill="none" stroke="#d9a05b" stroke-width="12"/><circle cx="24" cy="24" r="13" fill="none" stroke="#ef7fa8" stroke-width="8"/>` + l('M15 15l3 1M31 13l2 3M36 28l-3 1M17 35l2-3', '#fbf8f0', 2),
  cake: p('M8 22 40 16v24H8z', '#f4ead6') + l('M8 30h32', '#ef7fa8', 4) + p('M8 22 34 9l6 7z', '#ef7fa8') + c(29, 10, 3.5, '#d64541'),
  icecream: p('M14 23h20L24 44z', '#d9a05b') + c(24, 18, 11, '#ef7fa8') + c(24, 9, 7, '#f4ead6') + c(27, 4.500, 2.5, '#d64541'),
  chocolate: r(10, 7, 28, 34, 4, '#6b3f22') + l('M24 9v30M12 18h24M12 29h24', '#8f5a36', 2),
  candy: c(24, 24, 11, '#d64541') + p('M14 24 4 15v18zM34 24l10-9v18z', '#ef7fa8') + l('M19 17c8 2 12 7 11 14', '#f7f4ec'),
  popcorn: c(16, 18, 6, '#fbe7b5') + c(24, 14, 7, '#fbf1cf') + c(33, 18, 6, '#fbe7b5') + p('M11 21h26l-4 22H15z', '#f7f4ec') + l('M18 23l1.500 18M30 23l-1.500 18', '#d64541', 4),
  chips: p('M12 7h24l-2 5 4 27-3 3H13l-3-3 4-27z', '#3f6fb5') + e(24, 26, 9, 7, '#f7c531'),
  pretzel: l('M14 40c22-12 30-36 14-30-6 3-4 12-4 12s2-9-4-12C4 4 12 28 34 40', '#b9793f', 5.500),
  meal: plate + l('M10 6v10a3 3 0 0 0 6 0V6M13 6v22', '#8b929c', 2.5) + l('M36 28V6c-5 3-6 9-5 15h5', '#8b929c', 2.5),
};

// First match wins, so the specific words come before the general ones.
const WORDS = [
  ['peanutbutter', /peanut butter|almond butter|nutella/], ['protein', /protein (shake|powder)|whey/], ['bar', /(protein|granola|energy|cereal) bar/],
  ['icecream', /ice cream|gelato|frozen yogurt/], ['hotdog', /hot ?dog|sausage|brat/], ['burger', /burger/], ['pizza', /pizza/], ['burrito', /burrito|wrap|quesadilla/], ['taco', /taco|nacho/],
  ['fries', /fries|french fr|tater/], ['chips', /chips|crisps|doritos/], ['sushi', /sushi|sashimi|poke/], ['dumpling', /dumpling|gyoza|wonton|pierogi/],
  ['pasta', /pasta|spaghetti|noodle|macaroni|penne|lasagn|ramen|fettuc/], ['soup', /soup|broth|stew|chili\b/], ['curry', /curry|masala|tikka/],
  ['salad', /salad/], ['ricebowl', /rice|bowl|quinoa/], ['sandwich', /sandwich|sub\b|panini|blt/], ['pancakes', /pancake|crepe/], ['waffle', /waffle/],
  ['oats', /oat|porridge|granola|acai/], ['cereal', /cereal|cheerios|flakes/], ['toast', /toast/], ['bagel', /bagel/], ['pretzel', /pretzel/], ['popcorn', /popcorn/],
  ['donut', /donut|doughnut/], ['cookie', /cookie|biscuit|oreo/], ['cake', /cake|brownie|muffin|pie\b|pastry/], ['chocolate', /chocolate(?! milk)/], ['candy', /candy|gumm|sweets/],
  ['smoothie', /smoothie|milkshake|shake/], ['coffee', /coffee|latte|cappuccino|espresso|mocha/], ['tea', /\btea\b|matcha/], ['juice', /juice|lemonade/], ['soda', /soda|cola|coke|sprite|pepsi|gatorade|energy drink/], ['beer', /beer/], ['water', /\bwater\b(?!melon)/],
  ['chicken', /chicken|turkey|\bwings?\b|drumstick|nugget/], ['steak', /steak|beef|pork|lamb|meat|\bribs\b/], ['shrimp', /shrimp|prawn|lobster|crab/], ['fish', /fish|salmon|tuna|cod\b|tilapia/],
  ['yogurt', /yog(h)?urt|skyr|pudding/], ['egg', /\beggs?\b|omelet|frittata/], ['bacon', /bacon|\bham\b/], ['milk', /milk/], ['cheese', /cheese/],
  ['watermelon', /watermelon|melon/], ['banana', /banana/], ['apple', /apple/], ['berries', /berr|cherr/], ['orange', /orange|tangerine|clementine|peach|mango/], ['grapes', /grape/],
  ['avocado', /avocado|guac/], ['broccoli', /broccoli|vegetable|veggie|greens|spinach/], ['carrot', /carrot/], ['corn', /\bcorn/], ['potato', /potato/], ['nuts', /nut|almond|cashew|pistachio|trail mix/],
  ['bread', /bread|roll|bun|croissant|naan|pita|tortilla|cracker/],
];

export const FOOD_ICON_NAMES = Object.keys(FOOD_ICONS);
const HOT = new Set(['soup', 'coffee']);

const PROTEINS = new Set(['chicken', 'steak', 'shrimp', 'fish']);
const TOPPINGS = new Set(['cheese', 'milk', 'egg', 'bacon', 'meal']);
const match = (text) => WORDS.find(([, words]) => words.test(text))?.[0];

/** The picture for a meal: the main food, not what's on top of it. */
export function iconFor(meal) {
  const name = String(meal.name || '').toLowerCase();
  // "Chicken with Gruyère" is chicken: what comes before "with" is the dish.
  const fromName = match(name.split(/\bwith\b|\btopped\b|,|\+|&/)[0]) || match(name);
  if (FOOD_ICONS[meal.icon] && !(TOPPINGS.has(meal.icon) && PROTEINS.has(fromName))) return meal.icon;
  if (fromName) return fromName;
  for (const item of [...(meal.items || [])].sort((a, b) => b.grams - a.grams)) {
    const hit = match(String(item.name || '').toLowerCase());
    if (hit) return hit;
  }
  return 'meal';
}

export const iconSvg = (name) => `<svg viewBox="0 0 48 48" aria-hidden="true" class="food${HOT.has(name) ? ' hot' : ''}">${FOOD_ICONS[name] || FOOD_ICONS.meal}</svg>`;
