# The rules a place has to obey

Made from `web/src/rules/index.js` by `node tools/rules-doc.mjs`. Do not edit by hand.

Data says what there is and roughly where it is. These rules say what it may look like. When two rules disagree, the one with the lower number wins. What was measured or mapped is moved or trimmed, never removed; what the app made up itself may be left out.

97 rules: 90 in force, 7 partly in force, 0 planned.

## Nothing is impossible (1)

- **Nothing passes through anything else** `no-clipping`, in force. Bays, balconies, porches, pipes and roofs of one house end where the next one starts. *Kept in:* scene/crossing.js, data/bays.js.
- **Nothing hangs in the air** `stands-on-something`, in force. Every part of a building stands on the ground or on the part below it. *Except:* Bridges, passages and parts that the map says start higher up. *Kept in:* data/sound.js.
- **Paving does not cave in** `ground-does-not-sink`, in force. Streets and pavements never sink into the ground or tip over. Where the land beside them really drops, there is a wall or stairs. *Except:* Stairs down to basements, underpasses and tunnel mouths. *Kept in:* data/grade.js.
- **One ground under everything** `one-ground`, in force. Streets, land and yards share one surface. Nothing pokes through paving, and there is no gap beside it. *Kept in:* data/oneGround.js, data/land.js.
- **The land before a house is level** `level-front-land`, in force. Between the pavement and the front walls the ground rises by about one centimetre in a metre and no more. A real difference stands behind an upright wall. *Except:* Land that lies more than a metre higher all along. *Kept in:* data/grade.js.
- **Courts are level** `level-courts`, in force. A court between buildings is one even surface with at most five percent of slope. Lumps in the scan there are cars, bins and planters. *Except:* Parts that lie half a metre higher or lower over more than 12 m² are terraces, each level for itself. *Kept in:* data/grade.js.
- **Ground does not bulge** `no-bulges`, in force. A height that only a satellite measured counts trees and roofs as ground. Where a country has real bare-ground heights, those are used. *Except:* Countries without free bare-ground heights. *Kept in:* pipeline/land.mjs.
- **Furniture stands free** `no-things-in-walls`, in force. Bicycle stands, benches, bins and lamps never stand in a wall, a car, a tree or the carriageway. *Kept in:* data/check.js.
- **Cars stand on roads** `cars-on-roads`, in force. A parked car stands at the kerb, not on it, and not in a house, a crossing or another car. *Kept in:* data/check.js.
- **Posts stand upright** `upright`, in force. Bollards, lamps and signs point up, also on a slope. *Kept in:* scene/streets.js.
- **Small dips are filled** `no-stray-dips`, in force. A hollow that is small or shallow, and is neither a yard nor part of a slope, is noise of the scan. It is filled level with the land around it. *Except:* Large deep hollows, and steps in sloping land. *Kept in:* data/yards.js.
- **Courts and pitches lie flush** `courts-flush`, in force. The land under a pitch is one plane, and everything inside a running track shares the plane of the track. The land around slopes to it, so no court has visible sides. *Except:* Where a street, a path or a house begins right beside it. *Kept in:* data/layout.js.
- **Masts and poles stand upright** `masts-upright`, in force. Lamps, floodlights and signs are turned about the vertical only, on a slope too. *Kept in:* scene/streetShapes.js.

## Streets and paths hold together (2)

- **Streets go up and down smoothly** `smooth-height`, in force. A street follows one smooth line in height. It has no bump that somebody who walks there would not know. *Except:* Bridges, and speed humps that are on the map. *Kept in:* data/grade.js.
- **Streets run straight or in long bends** `straight-kerbs`, in force. Small kinks in a line on the map are drawing errors. They go, and real corners become clean arcs. *Except:* Corners where streets meet stay where they are. *Kept in:* rules/lines.js.
- **Roundabouts are round** `round-roundabouts`, in force. The ring of a roundabout is one circle with one kerb round its island. *Except:* Long or square islands that miss a circle by more than a fifth. *Kept in:* rules/lines.js.
- **Small roundabouts are painted** `mini-roundabouts`, in force. A mini roundabout is a white dome with arrows round it and a broken line at each way in. *Kept in:* data/streets.js.
- **Pavements do not stop** `pavement-goes-on`, in force. A street in a town has a pavement on both sides, as wide all along. When there is too little room the road gets narrower, not the pavement. *Except:* The map says there is none, and mews, shared streets and motorways. *Kept in:* data/streets.js.
- **Streets go round houses** `streets-round-houses`, in force. A measured house stays. The kerb draws in before it over a long stretch and never jumps. *Except:* Houses built over a street. *Kept in:* data/streets.js.
- **Two carriageways have a strip between them** `middle-island`, in force. Between two directions of one street lies an island with a kerb on both sides. *Except:* Where the two run together at a junction, and narrow bridges without room for a strip. *Kept in:* data/streets.js.
- **Crossing islands sit in the middle** `refuge-in-line`, in force. An island to wait on stands in the middle of the street and in line with the crossing. *Kept in:* data/streets.js.
- **One crossing at one spot** `one-crossing`, in force. Crossings that the map has twice are one. *Kept in:* data/streets.js.
- **Paths keep their width** `clean-paths`, partly in force. A path is one ribbon as wide all along, with clean ends and bends. *Kept in:* rules/lines.js.

## Plants and paving (3)

- **Bushes do not grow into the street** `hedges-off-streets`, in force. Hedges and bushes end at the back of the pavement. *Except:* Crowns of trees hang over. *Kept in:* rules/passes.js.
- **Trees grow out of earth** `tree-pits`, in force. A tree in paving stands in a square of earth with an edge round it. *Kept in:* rules/passes.js.
- **Real trees stay** `keep-measured-trees`, in force. A tree that was measured is moved a little when it is in the way, and never left out for a rule. *Except:* The middle of a sports court, and things that are no tree. *Kept in:* rules/trees.js, data/check.js.
- **No tree in the middle of a playground** `no-trees-in-play`, in force. Equipment is placed round the trees. *Kept in:* data/play.js.
- **No trees on paved squares without a reason** `no-stray-trees`, in force. Where a town has its trees on the map one by one, a tree that only the laser saw on a square, in a fountain or on a car park is a sunshade, a stall or a water jet. *Except:* Mapped trees and trees right beside one. *Kept in:* data/wholeRoofs.js.
- **Grass is even** `even-grass`, in force. A lawn has one colour with a light change over many metres, no blotches. *Kept in:* scene/land.js, scene/terrain.js.

## Ground and paving (4)

- **One spot, one surface** `one-surface`, partly in force. Asphalt, paving, earth and grass never lie on top of each other, and the line between them is clean. *Kept in:* stream/street.js, data/courts.js.
- **Paving runs one way** `one-direction`, in force. Slabs lie along the street or the path, in one direction. *Kept in:* stream/street.js.
- **No plain grey ground** `no-plain-grey`, partly in force. Land between houses is a garden, a yard, a car park or a lawn, and looks like one. *Except:* School yards, yards behind offices and shops, and very large empty land such as railway tracks stay paved. *Kept in:* data/cover.js, data/plots.js.
- **Courts in a dense town are paved** `courts-are-paved`, in force. Open land that buildings close in is a court with slabs or setts. A lawn there needs the map. *Except:* Mapped lawns, gardens and parks. *Kept in:* data/cover.js.
- **One pavement, one level** `one-pavement`, partly in force. A pavement falls a little to the kerb and to nothing else. *Kept in:* data/grade.js.
- **Lanes side by side lie at one height** `lanes-side-by-side`, in force. Two carriageways with one strip between them have the same height there, so the strip is level. *Except:* Differences of half a metre and more: those are ramps, and stand behind a wall. *Kept in:* data/grade.js.
- **Car parks have an edge** `car-park-kerbs`, in force. A kerb runs round a car park, and is open where a street, a path or a way in meets it. *Kept in:* stream/street.js.
- **Courts show their own sport** `courts-have-one-sport`, in force. The lines on a court follow the sport that the map names, and fill the court. *Kept in:* data/courts.js.
- **Stadiums have their track** `running-tracks`, in force. A running track has eight lanes round a field. *Except:* Where the map has no track, only a jumping pit beside a pitch hints at one; it is marked as predicted. *Kept in:* data/courts.js.
- **Ponds are filled** `ponds`, in force. Water on the map is drawn as water, with a bank. *Except:* Water that the map does not have. *Kept in:* data/layout.js.
- **Water ends at a wall or at a bank** `shore`, in force. Where people built up to the water a wall holds it, with a parapet at a deep drop. Elsewhere grass slopes into the water. *Kept in:* data/river.js, scene/riverside.js.
- **Behind a quay wall it is paved** `quays-are-paved`, in force. The first 5 m behind a wall that holds the water are paving. Green there in the picture from above is the crown of a tree. *Except:* Lawns and parks of the map. *Kept in:* data/cover.js.
- **A pitch has the colour of its surface** `pitch-colours`, in force. What the map says the surface is comes first, then the picture from above, then what is usual for the sport. Blue is for hockey only. A full-size field is never concrete or slabs: there it is artificial turf. *Except:* Colours that the map names, and fields mapped as asphalt. *Kept in:* data/layout.js.
- **There is ground inside a running track** `no-bare-infield`, in force. A track is a ring. Inside it lies grass, with the pitches of the map on it. Nothing is ever left out so that the sky shows through. *Kept in:* data/layout.js, data/land.js, scene/terrain.js.
- **No ground is one flat colour** `grain-everywhere`, in force. Tracks, courts, turf, sand and gravel have the grain of a photographed surface close by, and wear that shows from afar. *Kept in:* scene/streets.js.
- **Grass and paving have clean edges** `clean-edges`, in force. Surfaces are shapes with straight edges, turned to the houses beside them, and never rows of squares. Patches under 4 m² take what lies around them. *Kept in:* data/outlines.js.
- **A surface ends at the fence** `one-garden-one-surface`, in force. Land that fences, walls and houses close in has one surface of its own, and a patio is a rectangle at the back wall of its house. Neither goes on under a fence. *Except:* Parks and other land over 700 m² that no fence closes in. *Kept in:* data/outlines.js, data/layout.js.
- **Loading in pieces changes nothing** `whole-place-shapes`, in force. The shapes on the ground are worked out once for the whole place. The squares in which land is loaded only cut them, so no edge follows a square. *Kept in:* data/outlines.js, scene/land.js.

## Paint on the road (4)

- **Paint stays on the road** `paint-on-road`, in force. Lines are cut off at the kerb. Only roads and car parks have them. *Kept in:* rules/passes.js.
- **Roads have the usual lines** `roads-have-lines`, in force. A wide street has a line in its middle, and the line or sign that is usual in its country where it meets a greater one. *Except:* Small residential streets. *Kept in:* data/streets.js.
- **Signs are the ones of the country** `local-signs`, in force. A stop sign stands only where the map has one. *Kept in:* data/layout.js.

## Things beside the street (5)

- **Fences stay off the pavement** `fences-off-pavement`, in force. Fences and walls stop at the back of the pavement, and open where a street or path goes through. *Except:* Guard rails at the kerb. *Kept in:* rules/passes.js.
- **No wall in the middle of nowhere** `no-stray-walls`, in force. A fence or wall that the app made up stands on the edge of a garden and holds on to something at its ends. *Kept in:* data/boundaries.js.
- **A made-up fence needs a reason** `fences-need-a-reason`, in force. A fence that is not on the map stands only between two houses that share a garden line, and holds on to something at one end at least. *Except:* Fences on the map. *Kept in:* data/plots.js, data/boundaries.js.
- **Wall tops are level or stepped** `level-wall-tops`, in force. The top of a wall or fence never follows the bumps of the ground. On a slope it goes down in steps. *Kept in:* data/doors.js.
- **Fences and walls meet** `fences-join`, in force. Ends that nearly meet do meet, and a free end has a post. *Kept in:* data/boundaries.js.
- **One fence at one spot** `one-fence`, in force. Two fences right beside each other are one. *Kept in:* data/boundaries.js.
- **Gates fit their opening** `gates-fit`, in force. A gate is as wide as the gap and hangs between two posts. *Kept in:* data/boundaries.js.
- **Nothing stands across stairs** `no-fence-on-stairs`, in force. Fences and gates open where stairs or the way to a front door go through. *Kept in:* data/layout.js, rules/passes.js.
- **Fences have depth** `real-fences`, in force. Close by, railings have round bars, posts and rails. Far away a flat picture is enough. *Kept in:* scene/railings.js.
- **Playgrounds have equipment** `playground-things`, in force. Swings, slides and climbing frames on soft ground: those of the map first, then the usual ones. *Kept in:* data/play.js.
- **Things have their real size** `true-size`, in force. Boxes, bins and shelters are as large as real ones. *Kept in:* scene/streetShapes.js.
- **A garden wall matches its house** `wall-like-its-house`, in force. A wall that touches a stone house is stone. A wall that the map draws round a light well is the rim of that yard and is drawn once. *Except:* Walls whose material the map names. *Kept in:* data/layout.js.
- **An invented wall joins something** `walls-join-something`, in force. A wall that nobody mapped touches a house, a mapped wall or a yard with one end at least, or it is left out. *Except:* Long runs of more than 10 m. *Kept in:* data/layout.js.
- **A railing before a house is one straight line** `one-railing-line`, in force. However often the wall steps back, the railing runs straight on. Where the map has a wall or a fence there, none is added. *Kept in:* scene/facade.js, data/layout.js.
- **Lit pitches have floodlights** `floodlights`, in force. Where the map says a pitch is lit, and at large pitches of artificial turf, masts stand outside its corners. They are never in a house, a street or another pitch. *Kept in:* data/layout.js.
- **No monument grows through a roof** `monuments-outdoors`, in force. A monument that the map has more than a metre inside a building is a plaque or stands indoors, so it is not drawn. *Kept in:* data/layout.js.
- **Fences do not speckle** `calm-fences`, in force. Far away, where wires are finer than a pixel, a fence is an even see-through band with its posts and rails as thin lines. *Kept in:* scene/streets.js.

## Buildings (5)

- **One row, one roof** `same-row-same-roof`, in force. Houses of one terrace have the same pitch, ridge and roof colour. *Except:* Where the laser or a photo clearly shows another roof. *Kept in:* data/oneRoof.js, data/level.js.
- **Flat roofs of a row are level** `level-roofs`, in force. Small differences in height between joined houses are noise. *Kept in:* data/level.js.
- **Walls between roofs only where roofs differ** `roof-dividers`, in force. No wall sticks out of a roof that goes on in the next house. *Except:* Outlines from the official roof model that cross each other. *Kept in:* data/oneRoof.js, scene/roofTop.js.
- **Things on roofs mean something** `roof-plant`, in force. Boxes on a flat roof stand in order and only where the laser shows them. *Kept in:* scene/roofTop.js.
- **Brick ends at a line** `clean-brick`, in force. One kind of brick does not fade into another. *Kept in:* scene/facade.js.
- **Doors end under their frame** `door-tops`, in force. The window over a door fits its frame. *Kept in:* scene/facade.js.
- **Doors are never below the pavement** `entrances-level`, in force. A door lies level with the pavement or some steps above it, and a path leads to it. *Except:* Basement doors at the foot of their own stairs. *Kept in:* data/forecourt.js.
- **Every door has its path** `door-has-path`, in force. A straight path at least a metre wide leads square to each front door, with the gate in line with it. Without 1.2 m of room there is no gate. *Kept in:* data/doors.js, data/plots.js.
- **One building, one roof** `one-roof`, partly in force. Pieces that the laser cut out of one roof are joined again: a few large even faces along the lines of the building. Small faces that each lean their own way are laid level. *Except:* Churches, steep mansards, and parts that the map describes. *Kept in:* data/wholeRoofs.js.
- **No doors or windows in low walls on a roof** `no-doors-on-roofs`, in force. A wall that stands on a neighbouring roof has no door, and windows only where 2.7 m of it can be seen. *Kept in:* scene/facade.js.
- **No building as thin as paper** `no-thin-slabs`, in force. A strip about two metres wide between houses is left over between two outlines. It is no higher than what it leans on and has no windows. *Except:* Strips with a name or a shop, and ones that stand free. *Kept in:* data/wholeRoofs.js.
- **A spire stands under its top** `towers-seated`, in force. A tower stands where the laser has its highest point. *Except:* Towers of the map that the laser does not show. *Kept in:* data/wholeRoofs.js.
- **Roofs are calm** `no-grainy-roofs`, in force. Single slates and stones fade out before they get smaller than a dot of the screen, and gravel is soft from close by as well. *Kept in:* scene/buildings.js.
- **A way through a building is open** `passages`, in force. Where a street or path goes through a building the ground floor is open there, round above in an old front and flat in a new one, and the floors above go on. A roof is never cut along such a way, and a way along the wall between two buildings opens both. *Except:* Lines that only cut a corner, and ways that end inside. *Kept in:* data/passages.js, scene/passage.js.
- **An arch keeps clear of corners** `arch-clear-of-corners`, in force. The opening of a passage stands at least 40 cm from the end of its wall, follows the ground on each side, and what stood in it moves beside it. *Kept in:* data/passages.js, scene/facade.js.
- **Sunken yards are straight and level** `level-decks`, partly in force. A yard below the street is one to three rectangles along the house, with one level floor, upright walls and a railing on the open sides. *Except:* Hollows that the land slopes into. *Kept in:* data/yards.js.
- **A roof steps where the building steps** `roofs-cut-at-steps`, in force. A large roof with several heights is cut in straight lines along the walls, one level for each part. Scraps of one roof become one outline first, and no two faces cross. *Except:* Churches, towers, models of a survey, and roofs that the cut would fit worse. *Kept in:* data/stepRoofs.js.
- **A parapet stands at a real drop** `parapet-at-drops`, in force. A parapet runs where the roof beside lies at least a metre lower. Between parts of one roof there is none. *Kept in:* scene/roofTop.js.
- **A mansard is one even inset** `even-mansard`, in force. The steep side of a mansard has one height and one depth along the street and the back. End walls and walls to a neighbour stand upright to the top. Its slopes meet in straight hips, the flat top begins where they end, and dormers stand on the slope. *Except:* Walls that the laser shows upright to the top, and corner houses, which slope on both streets. *Kept in:* data/mansards.js.
- **A free end wall has windows** `open-end-walls`, in force. A wall with nothing in front of it is an outside wall and has windows on the same floors as the front. So is a wall that rises a storey over a lower part of its own building. *Except:* Walls over the lower roof of another owner, which people build blind. *Kept in:* data/flanks.js.
- **Columns need a reason** `grand-fronts`, in force. Tall columns and a portico stand only on public buildings, on buildings of the two highest listed grades, and where photos show columns. They are marked as invented. *Kept in:* scene/design.js.
- **Chimney pots belong to homes** `pots-on-hearths`, in force. Pots stand on chimneys of pitched roofs, mansards and older homes. A box on an office roof is a flue. *Kept in:* scene/plainHouses.js.
- **Low boxes on a terrace are rooflights** `terrace-rooflights`, in force. On a low flat roof that people look down on, low boxes are drawn as flat rooflights and not as fans. *Kept in:* data/wholeRoofs.js.
- **Houses stay on their own land** `on-own-land`, in force. Porches, bays and steps are only as deep as the land before the house. *Kept in:* data/forecourt.js, data/bays.js.
- **Shops look like shops** `shops-shown`, in force. A shop on the map gets a shop window and its name on the house it is in. *Kept in:* data/shops.js.
- **Homes have gardens** `gardens`, in force. Houses have a front and a back garden with fences between neighbours; blocks of flats share theirs. *Except:* Shops, offices and houses right at the pavement. *Kept in:* data/plots.js.
- **Neighbours differ a little** `not-all-the-same`, partly in force. Equal houses have their own doors, curtains, plants and bins. *Kept in:* scene/usual.js, scene/facade.js.
- **An open roof has no walls** `roof-on-posts`, in force. A petrol station, carport or shelter is a roof on posts. *Kept in:* data/uses.js, scene/canopies.js.
- **Schools look like schools** `schools`, in force. A school has large windows, no balconies, and a playground with a fence. *Kept in:* scene/design.js, data/school.js.
- **Churches look like churches** `churches`, in force. A church has a nave with a steep roof, lower aisles when it is wide, and the tower and spire that the laser or the map shows. A spire runs to its point in one line. *Except:* A roof that was measured stays, flat ones too. No tower is made up where nothing hints at one. Towers in wide places need the place to be built again. *Kept in:* data/churches.js, scene/church.js, pipeline/towers.mjs.
