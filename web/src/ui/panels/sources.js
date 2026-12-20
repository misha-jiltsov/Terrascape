// Sources panel: where the data comes from, its licence and who must be credited.
import { h } from '../dom.js';
import { landSources, sourcesOf } from '../../data/credits.js';

const link = (text, href) => h('a', { href: href?.startsWith('https://') ? href : null, target: '_blank', rel: 'noopener' }, text);
export function createSourcesPanel({ place, satellite }) {
  const { fronts, about } = place, SOURCES = sourcesOf(about, { satellite, shown: place.shown, nhle: !!place.streets?.details?.nhle });
  const card = ([name, who, url, licence, text, makers]) => h('section', { class: 'source' }, h('h4', {}, name), h('p', {}, link(who, url)), h('p', { class: 'licence' }, licence), h('p', { class: 'soft' }, text), makers ? h('ul', { class: 'credits' }, makers.map(([n, l, u]) => h('li', {}, link(n, u), `, ${l}`))) : null);
  // a place that was put together from several keeps the facts of each
  const joined = (about.parts || []).filter(p => p.heights || p.scans).map(p => h('details', { class: 'byhand' }, h('summary', {}, `${p.name || 'Unnamed'}, built ${new Date(p.made).toLocaleDateString([], { dateStyle: 'medium' })}`), sourcesOf(p, { satellite }).filter(c => c[0] !== '3D engine').map(c => card(c))));
  return { title: 'Sources', element: h('div', { class: 'scroll' }, about.missing?.length ? [h('h3', {}, 'What is not known here'), h('ul', { class: 'missing' }, about.missing.map(t => h('li', {}, t)))] : null, h('h3', {}, 'Open data and tools'), SOURCES.map(card), joined.length ? [h('h3', {}, 'Imported parts'), h('p', { class: 'soft pad' }, 'These places were imported and are part of this one now. Their sources:'), joined] : null, place.ring ? [h('h3', {}, 'The land around'), landSources({ heights: place.ring.heights, imagery: place.ring.picture }, satellite).slice(0, 3).map(card)] : null, fronts.credits.length ? [h('h3', {}, 'Street photos'), h('p', { class: 'soft' }, `${Object.keys(fronts.fronts).length} house fronts were measured in these photos. Only the measurements are in the app, not the photos.`), h('ul', { class: 'credits' }, fronts.credits.map(c => h('li', {}, link(`${c.author}, ${c.year}`, c.page), h('small', {}, `${c.licence}, ${c.source}`))))] : null) };
}
