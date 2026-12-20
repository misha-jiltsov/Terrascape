// The sources of coverage. To add one: write a module like its neighbours, make its file in web/coverage (see tools/fetch-coverage.mjs), and list it here.
// Nothing else has to change: the globe, the rules, the legend and the panels only use what is below.
//   id, name, short   what people see; short is the note beside the name
//   color             [red, green, blue] on the globe
//   file              the index in web/coverage, loaded the first time it is needed
//   gives(facts)      what a footprint with these facts contributes to the tier: { scan, photo, heights, picture }, see rules.js
//   squares           true when the footprints are whole grid squares that also contain sea
//   describe(facts)   { title, lines } for the panel "Data here"
//   licence, access, credit, page, note
import usLidar from './us-lidar.js';
import usAerial from './us-aerial.js';
import { france, netherlands, switzerland, nrw, flanders, england } from './europe.js';
import { copernicus, sentinel, terrain } from './world.js';

export const PROVIDERS = [usLidar, france, netherlands, switzerland, nrw, flanders, england, usAerial, copernicus, sentinel, terrain];
export const byId = Object.fromEntries(PROVIDERS.map(p => [p.id, p]));
