// Where each part of the scene comes from. Every piece of geometry carries two of these numbers: one for its shape, one for its colour.
export const MEASURED = 0;  // read straight from the laser scan, the aerial photo, a street photo or the map
export const ESTIMATED = 1; // worked out from those, so roughly right
export const INVENTED = 2;  // made up by a rule, so it only looks plausible
export const PREDICTED = 3; // likely here, judging by what streets like this one usually have, but nobody saw it

export const COLOURS = ['#2b8cbe', '#f2c14e', '#d1495b', '#9b6fc7'];
const glsl = COLOURS.map(h => 'vec3(' + [1, 3, 5].map(i => (parseInt(h.slice(i, i + 2), 16) / 255) ** 2.2).map(v => v.toFixed(3)).join() + ')');
export const PROVENANCE_GLSL = `vec3 provenance(vec3 c,float p){vec3 k=p<.5?${glsl[0]}:p<1.5?${glsl[1]}:p<2.5?${glsl[2]}:${glsl[3]};return k*(.45+.9*dot(c,vec3(.33)));}`;

// The same for places made of world-wide data, without a laser scan
export const LAND_LEGEND = {
  shape: [
    ['Measured', 'Height of the land, water, the outlines of buildings, and buildings and roofs from an official 3D city model or roof model where one exists.'],
    ['Estimated', 'The ground under towns, the height and roof of buildings (the Properties panel says for each one how its height is known), the widths of roads.'],
    ['Invented', 'Every single tree, all windows, doors, chimneys, gutters, pipes and shutters, the rooms behind windows, the height of bridges.'],
  ],
  colour: [
    ['Measured', 'The land from far away: the picture from above. Walls and roofs where the map gives a colour or material.'],
    ['Estimated', 'Trees: tinted by the picture, in places where satellites saw forest.'],
    ['Invented', 'The land close up: grass, earth and rock drawn by kind of land cover. Water, and the bed and level of brooks that the map only has as a line. All other walls and roofs.'],
  ],
};

// The same data, but with the laser scan read in sections: places over 800 m wide
export const SCAN_LEGEND = {
  shape: [
    ['Measured', 'Height of the land (the bare ground of the laser scan), water, the outlines of buildings.'],
    ['Estimated', 'Walls and roofs (outline from the map, height and shape fitted to the scan), where each tree and car stands and how big it is, the widths of roads. Houses the scan does not have get a usual height.'],
    ['Invented', 'All windows, doors, chimneys, gutters, pipes and shutters, the rooms behind windows, the shape of every tree beyond its height and width, the height of bridges.'],
  ],
  colour: LAND_LEGEND.colour,
};

export const LEGEND = {
  shape: [
    ['Measured', 'Ground height, the outlines and heights of the downtown towers, and roofs from a roof model (3DBAG, swissBUILDINGS3D) where one exists and agrees with the laser.'],
    ['Estimated', 'House walls and roofs (outline from the map, height fitted to the scan), outlines cut where the laser sees a gap, chimneys, dormers and light wells the laser shows, skylights in the aerial photo, where each tree and car stands and how big it is, street widths, the distant city.'],
    ['Invented', 'Window and door positions (a few houses have their floors counted from a street photo), the style of a front with its bays, doors, steps, railings, balconies, pillars and ledges, the base and top of high buildings, trimmings, gutters and pipes, the rooms and curtains behind windows, dirt on walls, tree trunks, grass.'],
    ['Predicted', 'Street lamps, garden walls, railings and pavements that the map does not have but a street like this usually does. Goals, hoops and nets on mapped courts. How bright street lamps are and the colour of their light.'],
  ],
  colour: [
    ['Measured', 'Open ground, flat roofs and the distant ground, from the aerial photo. House walls where the map or a street photo gives the colour.'],
    ['Estimated', 'Trees, cars and pitched roofs: based on the photo, then adjusted.'],
    ['Invented', 'All other walls, windows, doors, trimmings, lawns, towers and the walls of the distant city.'],
    ['Predicted', 'Surfaces of streets and pavements where the map does not name the material.'],
  ],
};
export const DETAILS_NOW = 5; // the version of the street details (pipeline/details.mjs): a place with older ones asks for new ones in the background when it is opened
