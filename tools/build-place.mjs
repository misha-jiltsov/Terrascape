// Builds a place from the command line, with the same code the app uses.
// Run: node tools/build-place.mjs "Name" latitude longitude width-in-metres [folder] ["Region, Country"]      for example: node tools/build-place.mjs "Alamo Square" 37.7764 -122.4334 420
import fs from 'node:fs';
import { build } from '../pipeline/build.mjs';
import { regionOf, R, DEG } from '../pipeline/region.mjs';
import { scansAt } from '../pipeline/coverage.mjs';

const [name, lat, lon, width, folder = 'data/places', where = ''] = process.argv.slice(2); if (!(+width > 0)) { console.log('Usage: node tools/build-place.mjs "Name" latitude longitude width'); process.exit(1); }
const dy = width / 2 / R / DEG, dx = dy / Math.cos(lat * DEG), outline = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [+lon + a * dx, +lat + b * dy]), G = regionOf(outline), index = JSON.parse(fs.readFileSync('web/coverage/us-lidar.json')); let last = '';
const about = await build({ id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-'), name, where, outline, scans: scansAt(index, G, G.HALF), farScans: scansAt(index, G, 2500), points: 24 }, { cache: 'data/cache', places: folder, tell: m => { if (m.type === 'log') console.log('   ' + m.text); else if (m.type === 'step' && m.state === 'done') console.log(`${m.name}: ${(m.took / 1000).toFixed(1)} s ${m.note}`); } });
console.log(JSON.stringify(about.counts), 'peak memory', (about.measured.peak / 1e6).toFixed(0), 'MB, on disk', (about.measured.disk / 1e6).toFixed(1), 'MB');
