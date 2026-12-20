// The last step of the ladder: what the front of a building usually looks like in a country, by what it is for and how high it is, when no model, photo or map says anything about it.
// Nothing here is a city and nothing here is true of one building: whatever comes from this table is marked as invented. Where a country is not in it, buildings are plain and modern, without ornament.
// old: do the streets of this region mostly have plastered or stone houses from before 1940, with bands and cornices?
const OLD = new Set(['england', 'render', 'central', 'french', 'south', 'nordic', 'brick', 'alpine']);
const WORK = /^(office|commercial|retail|bank|government|public|hotel|supermarket|civic|hospital|university|college|school)$/, MIXED = /^(shophouse|shopflats|workshop)$/;

// Answers { order, form }. form: 'bands' are rows of wide windows, 'holes' single windows
export function usualFront(look, use = '', floors = 1) {
  if (OLD.has(look) && floors <= 9 && !WORK.test(use) || OLD.has(look) && floors <= 7) return { order: 'plaster', form: 'holes' };
  return { order: 'modern', form: WORK.test(use) && floors > 2 ? 'bands' : 'holes' };
}
export const trades = use => MIXED.test(use || '');
