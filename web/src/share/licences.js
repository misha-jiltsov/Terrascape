// What may be passed on. Places are made of open data only, but a file that goes to other people is checked all the same: only licences known to allow it get through.
import { sourcesOf } from '../data/credits.js';

const OPEN = /CC0|public domain|PDDL|CC BY(?:-SA)? ?\d?|ODbL|Open Government Licence|Licence Ouverte|Free to use|Free for any purpose|Data licence Germany|Public Data License|Gratis Hergebruik|Open data licence|\bMIT\b/i, SHUT = /\bNC\b|-NC|non.?commercial|\bND\b|-ND|no.?deriv|all rights reserved(?!.*Open Government)/i;
export const mayShare = licence => typeof licence === 'string' && OPEN.test(licence) && !SHUT.test(licence);
export const NOTICE = 'Made with Terrascape from open data. The map data is © OpenStreetMap contributors and Overture Maps Foundation, and this file, a database made from it, is available under the Open Database License (ODbL) 1.0: https://opendatacommons.org/licenses/odbl/1-0/. The other sources and their licences are listed with each piece. Keep these credits when you pass the file on.';

// files: the folder of a place, or only its facts and fronts. Answers { credits, files, left }: files without what may not be passed on, and a sentence for each thing left out
export function gate(files, { photos }) {
  const read = n => files.has(n) ? JSON.parse(new TextDecoder().decode(files.get(n))) : null, about = read('about.json'), left = [], out = new Map(files), all = [about, ...(about.parts || [])];
  for (const a of all) if (!['aerial', 'satellite'].includes(a.imagery) && !photos[a.imagery]) throw new Error(`The picture of ${a.name || 'this place'} comes from a source this version does not know, so it cannot say whether it may be passed on. Build the place again, then export it.`);
  const fronts = read('fronts.json'); let people = []; if (fronts) { const keep = Object.entries(fronts.fronts || {}).filter(([, f]) => (f.views || []).length && f.views.every(v => mayShare(v.licence))), n = Object.keys(fronts.fronts || {}).length - keep.length; if (n) { left.push(`${n} house fronts read from street photos, because the licence of the photos does not clearly allow it`); } if (keep.length) { out.set('fronts.json', new TextEncoder().encode(JSON.stringify({ ...fronts, fronts: Object.fromEntries(keep) }))); people = [...new Set(keep.flatMap(([, f]) => f.views.map(v => [v.author, v.source, v.licence].filter(Boolean).join(', '))))]; } else out.delete('fronts.json'); }
  const air = read('air-fronts.json'); if (air && !mayShare(air.licence)) { out.delete('air-fronts.json'); left.push('walls read from pictures taken from the air'); }
  const seen = new Set(), credits = all.flatMap(a => sourcesOf(a, { nhle: !!read('details.json')?.nhle })).filter(c => c[0] !== '3D engine' && !seen.has(c.slice(0, 4).join()) && seen.add(c.slice(0, 4).join())).flatMap(([what, who, url, licence, , makers]) => [[what, who, url, licence], ...(makers || []).map(([n, l, u]) => [what, n, u, l])]);
  const shut = credits.filter(c => !mayShare(c[3]) && c[3] !== 'no licence stated'); if (shut.length) throw new Error(`This place cannot be passed on: ${shut.map(c => `${c[0]} (${c[1]}): ${c[3]}`).join('; ')}`);
  if (people.length) credits.push(['Street photos', people.join('; '), '', fronts.licence || '']); return { credits, files: out, left };
}
