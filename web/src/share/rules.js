// What happens when a place is imported and others are there already. Only the facts of both are needed for that, so the import window can say it before anything is done.
import { between, frameOf, squareAround } from './frame.js';

export const MOST = 1500; // half width in metres up to which places have their streets in detail (see pipeline/details.mjs)
export const corners = f => [[-f.half, -f.half], [f.half, -f.half], [f.half, f.half], [-f.half, f.half]].map(p => f.geo(...p)), cornersOf = about => corners(frameOf(about));
// The facts the Sources panel needs about a place that is part of another one now
export const factsOf = a => Object.fromEntries(['id', 'name', 'where', 'made', 'kind', 'pipeline', 'imagery', 'heights', 'scans', 'model', 'averages', 'treeList', 'map', 'buildings', 'laser', 'lat', 'lon', 'half', 'from'].filter(k => a[k] !== undefined).map(k => [k, k === 'laser' && a.laser ? { sections: [], bare: a.laser.bare } : a[k]]));

export const rank = a => a.kind !== 'land' ? 3 : a.laser && !a.laser.bare ? 2.6 : a.model ? 2.4 : a.laser ? 2.2 : 1;
// The better one of two versions of the same ground: finer detail first, then the newer way of building, then the newer date
export function better(a, b) { const d = rank(a) - rank(b); if (Math.abs(d) >= .5) return d > 0 ? a : b; if ((a.pipeline || 1) !== (b.pipeline || 1)) return (a.pipeline || 1) > (b.pipeline || 1) ? a : b; return (b.made || '') > (a.made || '') ? b : a; }
const contains = (a, b, room = 1) => { const t = between(b, a); return Math.abs(t.tx) + b.half * t.s <= a.half + room && Math.abs(t.ty) + b.half * t.s <= a.half + room; };
// How much of the smaller one of two places lies in the other, 0 to 1
export const overlap = (A, B) => { const a = frameOf(A), t = between(frameOf(B), a), h = B.half * t.s, w = Math.min(a.half, t.tx + h) - Math.max(-a.half, t.tx - h), v = Math.min(a.half, t.ty + h) - Math.max(-a.half, t.ty - h); return w > 0 && v > 0 ? Math.min(1, w * v / Math.min(4 * a.half ** 2, 4 * h * h)) : 0; };
const mark = o => `${o.made} ${(+o.lat).toFixed(5)} ${(+o.lon).toFixed(5)}`, first = o => mark(o.from || o);
// Is b in a already? A cut part remembers the place it was cut from.
export function holds(a, b) { if (a.only || !contains(frameOf(a), frameOf(b), 3)) return false; const have = new Set([mark(a), first(a), ...(a.parts || []).flatMap(p => [mark(p), first(p)])]); return have.has(first(b)) && (b.parts || []).every(p => have.has(mark(p)) || have.has(first(p))); }

// choice: which one counts where both have something: 'best', 'new' or 'old'. Answers how: 'have' (nothing to do), 'patch' (new fills a part of the old one), 'replace' (the old one lies inside the new one), 'join' (both become one larger place) or 'apart' (both stay for themselves, why says the reason)
export function planMerge(a, b, choice = 'best') {
  const A = frameOf(a), B = frameOf(b); if (holds(a, b)) return { how: 'have' }; if (choice === 'apart') return { how: 'apart', why: 'asked' }; const on = b.only ? 'new' : choice === 'best' ? better(a, b) === b ? 'new' : 'old' : choice;
  if (contains(A, B)) return on === 'old' ? { how: 'have', finer: true } : a.half > MOST && b.half <= MOST && !b.only ? { how: 'apart', why: 'wide' } : { how: 'patch', on };
  if (b.only) return { how: 'apart', why: 'edge' }; if (contains(B, A) && on === 'new') return { how: 'replace', on, half: B.half }; const all = squareAround([...corners(A), ...corners(B)]); return all.half > MOST ? { how: 'apart', why: 'large' } : { how: 'join', on, half: all.half };
}
