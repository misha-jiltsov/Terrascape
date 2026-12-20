// How many fronts reading the street photos of a place would look at, for the app to say how long it takes before it starts. TERRASCAPE_PLACE: the place
import { allFronts } from './photo-pose.mjs';
console.log(JSON.stringify({ fronts: allFronts().length }));
