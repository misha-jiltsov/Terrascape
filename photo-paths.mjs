// Which place the street photo steps work on. Without a setting: Alamo Square, the place that comes with the app.
// With TERRASCAPE_PLACE=<folder of a place made in the app from a laser scan>: that place.
import fs from 'node:fs';
import path from 'node:path';
const own = process.env.TERRASCAPE_PLACE, about = own ? JSON.parse(fs.readFileSync(path.join(own, 'about.json'), 'utf8')) : null;
if (about?.kind === 'land') throw new Error('Street photos can only be matched in places made from a laser scan.');
export const WEB = own ? path.resolve(own) + '/' : 'web/';            // place.json, ground.bin and so on; facades.json goes here too
export const WORK = process.env.TERRASCAPE_WORK ? path.resolve(process.env.TERRASCAPE_WORK) + '/' : own ? `data/places/${about.id}/` : 'data/';       // photos and everything in between
export const SEA = own ? about.sea : 33.84;
export const meta = () => own ? { LAT: about.lat, LON: about.lon, HALF: about.half, k: Math.cos(about.lat * Math.PI / 180) } : JSON.parse(fs.readFileSync('data/meta.json', 'utf8'));
fs.mkdirSync(WORK + 'photos', { recursive: true });
