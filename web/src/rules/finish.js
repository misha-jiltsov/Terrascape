// The last look at a place, when everything stands where it will stand and before anything is drawn
import { treePits } from './passes.js';
import { LIKELY, PAVED } from '../data/cover.js';
// planted: the trees of a wide place. A worker plants them (stream/plant.js), so it is asked where they really stand; the trees of a laser place are known here
export function finishRules(place, planted) {
  if (!place.streets || place.check.pits) return; const { streets: st, houseAt } = place, trees = planted ? planted.spots.map(([x, y, h]) => ({ x, y, h })) : place.D.trees || [];
  place.check.pits = { ...treePits(trees, st, place.streetPlan.flats, place.ground, houseAt, place.mask?.at && ((x, y) => { const k = place.mask.at(x, y) & 127; return k === PAVED || k === LIKELY; })), moved: planted?.moved || 0, lost: planted?.lost || 0 };
}
