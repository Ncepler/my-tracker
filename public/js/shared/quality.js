// How good a source a food is: 0 (red) to 1 (green). Judged from what's in 100 g of it.
const JUNK = /fried|fries|chips|candy|soda|cola|donut|doughnut|cookie|cake|pastry|ice cream|frosting|syrup/i;
const WHOLE = /apple|banana|berr|orange|grape|melon|mango|peach|pear|fruit|broccoli|spinach|carrot|salad|vegetable|bean|lentil|oat/i;

export function quality(name, per100) {
  const kcal = Math.max(per100.kcal || 0, 1);
  const share = (grams, perGram) => ((grams || 0) * perGram) / kcal;
  const good = [], bad = [];
  let score = 0.55;
  if (share(per100.protein, 4) >= 0.2) { score += 0.25; good.push('high protein'); }
  if ((per100.fiber || 0) >= 3) { score += 0.15; good.push('fiber'); }
  if (WHOLE.test(name)) { score += 0.2; good.push('whole food'); }
  if (share(per100.sugar, 4) > 0.25 && per100.sugar >= 8 && !WHOLE.test(name)) { score -= 0.3; bad.push('sugary'); }
  if ((per100.sodium || 0) > 600) { score -= 0.15; bad.push('salty'); }
  if (share(per100.fat, 9) > 0.5 && share(per100.protein, 4) < 0.15) { score -= 0.15; bad.push('mostly fat'); }
  if (JUNK.test(name)) { score -= 0.25; bad.push('treat or fried'); }
  score = Math.max(0.05, Math.min(score, 0.95));
  const word = score >= 0.65 ? 'Good source' : score >= 0.4 ? 'Okay' : 'Not great';
  const why = (score >= 0.4 ? [...good, ...bad] : [...bad, ...good]).join(', ');
  return { score, word, why, color: `hsl(${Math.round(score * 130)} 62% 42%)` };
}
