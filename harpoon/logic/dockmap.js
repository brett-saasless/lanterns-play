// The dock's plan as data (docs/features/sea-1-dock/02-design.md, Data): zones, walls and props
// as boxes, floor heights (the quay, the pier, the stage under it, the gangway, the deck), water
// rects, landmarks, every thing E can act on, and each place's mood id. Metres; north is toward
// negative z, as the court and the castle. Positions only: every number that is balance lives in
// dockconfig.js. The pit-under-bridge trick the castle's keepmap.js uses for two floors sharing
// one footprint serves twice here: the stage under the pier (floor -2.4, the pier's planking the
// top), and the Pequod's deck over its own hull footprint (floor 0 at the waterline, the deck
// itself the top, reached by the gangway's ramp) - both resolved by the one shared levelAt
// (levels.js), so there is one answer to "which floor" (security A3, as the castle's).

import { levelAt, STEP_UP } from './levels.js';
import { aabb, footBox } from './solidkit.js'; // the one collision kit: the castle's own boxes, called the castle's way (minX, maxX, minZ, maxZ, maxY, kind, minY = 0)

export { STEP_UP };

const f = (o) => {
  Object.values(o).forEach((v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) f(v); });
  return Object.freeze(o);
};
const R = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
const inRect = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

/** The deck's height above the quay (the Pequod moored alongside the pier's east side). */
export const DECK_Y = 3.2;

// ---- zones (single floor, y 0) -------------------------------------------------------------

export const ZONES = f([
  { id: 'quay', rects: [R(-16, 16, -2, 18)] }, // the wharf and wharf street, merged (budget table)
  { id: 'tavern', rects: [R(-28, -16, -6, 8)] },
  { id: 'pier', rects: [R(-2, 2, -34, -2)] },
]);

/** The one door, between the quay and the tavern: no key - always open (unlike the castle's). */
export const TAVERN_DOOR = f({ rect: R(-16.5, -15.5, 0.5, 3.5), zones: ['quay', 'tavern'] });

/** The stage under the pier: floor -2.4, the pier's planking (0) the top, steps down on the west side. */
export const UNDER_PIER = f({
  id: 'underPier',
  rect: R(-3, 3, -34, -2),
  floor: -2.4,
  top: 0,
  stair: { rect: R(-2.6, -2, -19, -17), axis: 'x', head: -2, dir: -1, landing: 0, run: 0.12, rise: 0.4, treads: 6, top: 0, smooth: true },
  props: [aabb(-1.4, 0.4, -18.6, -17.4, 1.0, 'whaleboat')], // out of reach by hand (R6)
});

// ---- the Pequod (the ship round: the owner, 2026-11-29, "railings ... not a low wall", "there should not be a cut-out
// where the gangway attaches", "a fore deck and a poop deck", "the stern should be slightly narrower") -----------------
// She lies bow-north along the pier's east side, her stern (z 0) to the quay. Three walking levels on one plan: the
// main deck (DECK_Y), a poop over the stern (POOP_Y, a metre up, from z -7.6 aft) and a forecastle over the bow (FC_Y,
// 1.2 m up, from z -30 forward into the bow's taper). Each raised deck is climbed by one short ladder. The gangway is
// OUTSIDE her footprint: a plank lying in the gap between the pier's rail and her west side, from the quay's edge at
// the pier's root up and forward to a port in the west rail just forward of the poop. Her walkable outline is stepped
// boxes inside the drawn hull (pequod.js hullHalfBreadthAt): the stern narrows to 85 % of her beam, the bow tapers.

/** The poop deck's and the forecastle deck's heights. */
export const POOP_Y = DECK_Y + 1.0;
export const FC_Y = DECK_Y + 1.2;
/** Where the poop begins (its break, looking forward over the main deck) and where the forecastle begins. */
export const POOP_BREAK_Z = -7.6;
export const FC_BREAK_Z = -30;

/**
 * The gangway's ramp (the one way aboard): a plank in the gap between the pier and the ship's west side, its foot on
 * the quay's edge at the pier's root (z -2), climbing forward 6.6 m to a 1.4 m level head at the port (z -10 to -8.6).
 * Sixteen cleats; about 26 degrees (it was 28). `port` is the sill through the rail, level with the deck.
 */
export const GANGWAY = f({
  rect: R(2.4, 3.6, -10, -2), axis: 'z', head: -10, dir: 1, landing: 1.4, run: 0.4125, rise: 0.2, treads: 16, top: DECK_Y, smooth: true,
  port: R(3.6, 4, -10, -8.6),
});

/** The two ladders: five rises each (four treads and the deck above), 0.25 m to a tread. */
export const POOP_LADDER = f({ rect: R(11, 12.2, -8.85, POOP_BREAK_Z), axis: 'z', head: POOP_BREAK_Z, dir: -1, landing: 0.25, run: 0.25, rise: 0.2, treads: 5, top: POOP_Y });
export const FC_LADDER = f({ rect: R(5.8, 7, FC_BREAK_Z, -28.75), axis: 'z', head: FC_BREAK_Z, dir: 1, landing: 0.25, run: 0.25, rise: 0.24, treads: 5, top: FC_Y });

/** The Pequod's main deck over her hull's footprint: floor 0 (the waterline, solid - nobody reaches it), top DECK_Y. */
export const DECK = f({
  id: 'deck',
  rect: R(4, 14, -30, 0),
  floor: 0,
  top: DECK_Y,
  solid: true,
});

/**
 * The ship's levels, in levelAt's order (the first rect that holds the point answers): the gangway's plank and its
 * port sill, the poop with its ladder, the forecastle with its ladder, then the main deck. Every one answers as zone
 * 'deck'. The raised decks' lower floor is the main deck (their ladders stand forward and aft of their breaks).
 */
export const SHIP_LEVELS = f([
  { id: 'deck', part: 'gangway', rect: GANGWAY.rect, floor: 0, top: DECK_Y, solid: true, stair: GANGWAY },
  { id: 'deck', part: 'port', rect: GANGWAY.port, floor: 0, top: DECK_Y, solid: true },
  { id: 'deck', part: 'poop', rect: R(4, 14, POOP_LADDER.rect.minZ, 0), floor: DECK_Y, top: POOP_Y, solid: true, stair: POOP_LADDER },
  { id: 'deck', part: 'forecastle', rect: R(4, 14, -36.2, FC_LADDER.rect.maxZ), floor: DECK_Y, top: FC_Y, solid: true, stair: FC_LADDER },
  DECK,
]);

/** The places with a floor other than the one everybody else walks: levelAt's entries, in order. */
export const LOWER = f([...SHIP_LEVELS, UNDER_PIER]);

/** The upper surface's solidity: the pier's planking (always, over the stage); the gangway's plank has none but its stair; a raised deck only behind its break. */
function upperSolid(L, x, z) {
  if (L.part === 'gangway') return false;
  if (L.part === 'poop') return z >= POOP_BREAK_Z;
  if (L.part === 'forecastle') return z <= FC_BREAK_Z;
  return true;
}

/**
 * Which floor the warden is on at (x, z) with feet at height y: { under, floor, zone }. under is
 * 'underPier' or 'deck' whenever the warden is inside that footprint below its top (the stage, or
 * the hull's waterline - never reached in play), else null (on the pier's planking, or the deck).
 * zone: the LOWER entry's id while under, else the ZONES id (or null in a wall). Both dockFloor
 * and dockBoxes (dock.js) read this (security A3): one answer, so no event can be missed.
 */
export function floorZoneAt(x, z, y = 0) {
  const r = levelAt(LOWER, x, z, y, STEP_UP, upperSolid);
  if (r) return { under: r.under, floor: r.floor, zone: r.under || r.entry.id };
  return { under: null, floor: 0, zone: zoneAt(x, z) };
}

/** The zone id at (x, z), or null in a wall (also true of a door's rect, which this does not search: see doorAt). */
export function zoneAt(x, z) {
  if (inRect(TAVERN_DOOR.rect, x, z)) return 'tavern';
  // the ship first: her stern lies over the quay's own rect (z -2 to 0), and the poop is walked now, so the taffrail must
  // answer 'deck', not 'quay' (no warden on the quay can stand inside these rects: the hull's boxes keep him out)
  for (const L of SHIP_LEVELS) if (inRect(L.rect, x, z)) return 'deck';
  for (const zn of ZONES) for (const r of zn.rects) if (inRect(r, x, z)) return zn.id;
  return null;
}

// ---- walls (the always-solid list; levels.js's stairs and `props` are added by dock.js) -------

const T = 0.4; // wall thickness
const PLACES_BELL = { x: 9, z: -35.3 };
const PLACES_FORE = { x: 9, z: -26.3 }; const PLACES_MIZZEN = { x: 9, z: -6.3 };

/** Every wall round the plan's single-floor zones, the tavern's doorway left open, and the pier's rails. */
export function dockWalls() {
  return f([
    // the quay: north edge open onto the pier's mouth (x -2.4..2.4) and the gangway's foot beside it (x 2.4..3.6),
    // rails either side of them instead; the Pequod's hull stands where the rail's east run would be
    aabb(-16, -2.4, -2.4, -2, 1.1, 'rail'),
    aabb(14.4, 16, -2.4, -2, 1.1, 'rail'),
    // the tavern: four walls, the doorway cut out of the east one
    aabb(-28.4, -28, -6, 8, 3.2, 'wall'),
    aabb(-28, -16, 7.6, 8, 3.2, 'wall'),
    aabb(-28, -16, -6.4, -6, 3.2, 'wall'),
    aabb(-16.4, -16, -6, TAVERN_DOOR.rect.minZ, 3.2, 'wall'),
    aabb(-16.4, -16, TAVERN_DOOR.rect.maxZ, 8, 3.2, 'wall'),
    // the pier: rails down both long sides (the west one broken where the stair goes down under
    // the planking), and the end rail broken at the contest mark, open to the water (the dunk)
    aabb(-2.4, -2, -34, UNDER_PIER.stair.rect.minZ - STAIR_GAP, 1.1, 'rail'),
    aabb(-2.4, -2, UNDER_PIER.stair.rect.maxZ + STAIR_GAP, -2, 1.1, 'rail'),
    aabb(2, 2.4, -34, -2, 1.1, 'rail'),
    aabb(-2.4, -MARK_GAP, -34.4, -34, 1.1, 'rail'),
    aabb(MARK_GAP, 2.4, -34.4, -34, 1.1, 'rail'),
  ]);
}

/** Half the width of the opening in the pier's end rail at the contest mark (x 0), metres: wider than the warden. */
const MARK_GAP = 1;
// the west rail stops this far short of the stair's sides, so the warden (0.4 m radius) can get round the whaleboat's box to the stair head
const STAIR_GAP = 0.5;

/**
 * The plan's boundary, solid but never drawn (the engine reads dockWalls and dockProps only): the Pequod all round
 * (her sides below the deck and the open rail above it), re-cut for the ship round as stepped boxes just inside the
 * drawn hull - straight amidships, stepping in four times to the narrower stern and three times down the bow's
 * taper - with the gangway's port left open in the west side; the gangway's own two sides (the pier's rail is its
 * west one, the ship's side its east one) and its closed head; the two breaks with a gap at each ladder, and each
 * ladder's two stringers; then the quay's east and south edges and its west edge past the tavern, and the stage under
 * the pier. Nowhere else is walkable water: the one way into it is the pier's end at the contest mark.
 */
export function dockEdges() {
  const U = FC_Y + 1.1; // the rail's height over the highest deck
  const P = GANGWAY.port;
  const side = (x0, x1, z0, z1) => [aabb(x0, x1, z0, z1, U, 'hull'), aabb(18 - x1, 18 - x0, z0, z1, U, 'hull')]; // a west box and its mirror about the centre line (x 9)
  return f([
    // the Pequod's west side, with the gangway's port (z -10 to -8.6) left open, and her east side
    aabb(3.6, 4, FC_BREAK_Z, P.minZ, U, 'hull'),
    aabb(3.6, 4, P.maxZ, POOP_BREAK_Z, U, 'hull'),
    aabb(14, 14.4, FC_BREAK_Z, POOP_BREAK_Z, U, 'hull'),
    // the stern: four steps in a side to the taffrail (she is 85 % of her beam there). West of the stern the boxes
    // keep the gangway's east side straight as far as the quay's edge (z -2), then follow the quarter.
    ...side(3.6, 4.2, POOP_BREAK_Z, -5.5),
    ...side(3.6, 4.6, -5.5, -3.2),
    ...side(3.6, 4.75, -3.2, -2),
    ...side(4.2, 4.75, -2, -1.2),
    ...side(4.3, 5, -1.2, 0),
    aabb(4.3, 13.7, -0.45, 0, U, 'hull'),
    // the bow: three steps in a side down the taper, and the end of the walk before the bowsprit's heel
    ...side(3.7, 4.3, -32.5, FC_BREAK_Z),
    ...side(3.7, 5.2, -34.5, -32.5),
    ...side(4.6, 6.4, -36.2, -34.5),
    aabb(6.4, 11.6, -36.6, -36.2, U, 'hull'),
    // the gangway: its closed head (its west side is the pier's own rail, its east the ship's side)
    aabb(GANGWAY.rect.minX, GANGWAY.rect.maxX, GANGWAY.head - 0.4, GANGWAY.head, U, 'hull'),
    // the poop's break and the forecastle's, each with a gap at its ladder; and each ladder's two stringers
    aabb(4, POOP_LADDER.rect.minX, POOP_BREAK_Z - 0.1, POOP_BREAK_Z + 0.1, U, 'break'),
    aabb(POOP_LADDER.rect.maxX, 14, POOP_BREAK_Z - 0.1, POOP_BREAK_Z + 0.1, U, 'break'),
    aabb(POOP_LADDER.rect.minX - 0.1, POOP_LADDER.rect.minX, POOP_LADDER.rect.minZ, POOP_BREAK_Z - 0.1, U, 'ladder'),
    aabb(POOP_LADDER.rect.maxX, POOP_LADDER.rect.maxX + 0.1, POOP_LADDER.rect.minZ, POOP_BREAK_Z - 0.1, U, 'ladder'),
    aabb(4, FC_LADDER.rect.minX, FC_BREAK_Z - 0.1, FC_BREAK_Z + 0.1, U, 'break'),
    aabb(FC_LADDER.rect.maxX, 14, FC_BREAK_Z - 0.1, FC_BREAK_Z + 0.1, U, 'break'),
    aabb(FC_LADDER.rect.minX - 0.1, FC_LADDER.rect.minX, FC_BREAK_Z + 0.1, FC_LADDER.rect.maxZ, U, 'ladder'),
    aabb(FC_LADDER.rect.maxX, FC_LADDER.rect.maxX + 0.1, FC_BREAK_Z + 0.1, FC_LADDER.rect.maxZ, U, 'ladder'),
    // the quay: east and south edges, and the west edge below the tavern's door wall
    aabb(16, 16.4, -2.4, 18.4, 1.1, 'edge'),
    aabb(-16.4, 16.4, 18, 18.4, 1.1, 'edge'),
    aabb(-16.4, -16, 8, 18.4, 1.1, 'edge'),
    // the stage under the pier: its sides and its end either side of the opening. The east side stops short of the
    // gangway's gap (the pier's own east rail, solid on every level, already holds the stage there).
    aabb(-3.4, -3, -34.4, -2, 1.1, 'edge'),
    aabb(3, 3.4, -34.4, GANGWAY.head - 0.4, 1.1, 'edge'),
    aabb(-3.4, -2.4, -34.4, -34, 1.1, 'edge'),
    aabb(2.4, 3.4, -34.4, -34, 1.1, 'edge'),
  ]);
}

/**
 * The Spouter-Inn's benches and the table before each: one table, read by dockProps() below (they are solid) and by
 * engine/tavern.js (where they are drawn), so the two cannot drift. A placement { id, kind, x, z, yaw } and a footprint
 * (TAVERN_FOOT, metres: w across, d deep, h tall) make a box through the kit's footBox, as the castle's tea-room chairs
 * do (solids.js). A bench stands where its man sits; his table is 0.65 m before him. All eight stand against the walls:
 * the lines from the door to the bar and to the hearth pass none of them within a metre (tests/solidkit.test.js).
 */
export const TAVERN_FOOT = f({ bench: { w: 2.0, d: 0.5, h: 0.46 }, table: { w: 1.6, d: 0.7, h: 0.75 } });
export const TAVERN_FURNITURE = f([
  { id: 'bench0', kind: 'bench', x: -26.0, z: -5.7, yaw: Math.PI },
  { id: 'table0', kind: 'table', x: -26.0, z: -5.05, yaw: Math.PI },
  { id: 'bench1', kind: 'bench', x: -22.6, z: -5.7, yaw: Math.PI },
  { id: 'table1', kind: 'table', x: -22.6, z: -5.05, yaw: Math.PI },
  { id: 'bench2', kind: 'bench', x: -27.7, z: 4.6, yaw: -Math.PI / 2 },
  { id: 'table2', kind: 'table', x: -27.05, z: 4.6, yaw: -Math.PI / 2 },
  { id: 'bench3', kind: 'bench', x: -24.0, z: 7.3, yaw: 0 },
  { id: 'table3', kind: 'table', x: -24.0, z: 6.65, yaw: 0 },
]);
/**
 * The Spouter-Inn's fireplace (the critic fix round; the owner's T1b, 2026-11-29: "move the tavern hearth against a
 * wall, with a chimney breast"): a brick chimney breast on the room's west wall, 2 m wide and 0.75 m out from it, floor
 * to ceiling, under the roof's ridge (z 0.8), in the clear stretch of wall between the two tables there. `rect` is the
 * breast itself: solid (dockProps below, through the kit), and what engine/tavern.js draws its fireplace to.
 */
export const TAVERN_HEARTH = f({ rect: R(-28, -27.25, -0.2, 1.8), h: 3.2 });
/** The tavern's two walking lines that must stay clear (door to bar, door to hearth), as [[x, z], [x, z]]. */
export const TAVERN_PATHS = f([
  [[-16, 2], [-20, 1.6]], // the door to the bar's front, at the lay tickets' spike
  [[-16, 2], [-26.3, 0.8]], // the door to the hearth's kerb: the hearthstone's edge is at x -26.7, a warden's radius short of where the line ends
]);

/** Props with their own boxes: the knot board, the chandler's window, the mast and its fittings, the try-works, the tiller; then the tavern's benches and tables; the forecastle's furniture and the masts' feet; and last the tavern's chimney breast. */
export function dockProps() {
  return [
    aabb(-14.6, -13.4, 3.4, 4.6, 1.6, 'knotBoard'),
    aabb(-14.8, -13.2, 7.2, 8.8, 1.2, 'chandlerSill'), // P2: dock.js also stands a brass diving helmet on top of this box
    aabb(8.4, 9.6, -15.6, -14.4, 0.4, 'mastBase'),
    aabb(8, 10, -22.8, -21.2, 1.0, 'tryworks'),
    aabb(8.2, 9.8, -3.6, -2.4, 1.1, 'tiller'), // P3: dock.js also sets a compass into its top and a depth gauge on its forward face
    // art critique B4: off the throwing line (the mark is PLACES.contestMark, x 0), so the rack no
    // longer sits dead centre over where the barrels will be framed.
    aabb(-1.8, -0.6, -33.6, -32.4, 1.0, 'harpoonRack'),
    ...TAVERN_FURNITURE.map((p) => footBox(p.x, p.z, TAVERN_FOOT[p.kind], p.yaw, p.kind, { id: p.id })),
    // the forecastle's furniture (the ship round): the windlass between its bitts, and the ship's bell in its belfry
    aabb(7.3, 10.7, -32.75, -32.05, 1.0, 'windlass'),
    // the sails addendum: she is a three-masted bark now; the fore mast's and the mizzen's feet (the main mast's is 'mastBase' above)
    aabb(PLACES_FORE.x - 0.3, PLACES_FORE.x + 0.3, PLACES_FORE.z - 0.3, PLACES_FORE.z + 0.3, 0.4, 'foreMast'),
    aabb(PLACES_MIZZEN.x - 0.3, PLACES_MIZZEN.x + 0.3, PLACES_MIZZEN.z - 0.3, PLACES_MIZZEN.z + 0.3, 0.4, 'mizzenMast'),
    aabb(PLACES_BELL.x - 0.4, PLACES_BELL.x + 0.4, PLACES_BELL.z - 0.2, PLACES_BELL.z + 0.2, 1.6, 'bell'),
    // the critic fix round: the tavern's chimney breast on the west wall (TAVERN_HEARTH), solid like the wall it stands on
    aabb(TAVERN_HEARTH.rect.minX, TAVERN_HEARTH.rect.maxX, TAVERN_HEARTH.rect.minZ, TAVERN_HEARTH.rect.maxZ, TAVERN_HEARTH.h, 'hearth'),
  ];
}

// ---- named places (E acts on these; dock.js and the engine read them) -------------------------

export const PLACES = f({
  spawn: { x: 0, z: 16, yaw: 0 },
  gangwayFoot: { x: 1.4, z: -0.8 }, // Elijah: on the quay at the pier's root, two paces from the plank's foot (x 3, z -2), the pier and the fog behind him (under the stern he stood against her dark transom and was lost)
  sternLantern: { x: 5, z: 1 }, // the quay's lantern post under the stern, where the gangway's foot was: the light stays where it stood
  gangwayHead: { x: 6, z: -5 }, // Peleg's wigwam (the mark the rules have always used; since the ship round it is on the poop, and the gangway's own head is GANGWAY's port)
  pelegSeat: { x: 7, z: -5 }, // where Captain Peleg is drawn and so what the rules protect and speak to: one metre in from that mark (sea-2 fix P3). On the poop: he is spoken to from the main deck by the port, or from beside him
  gangwayLamp: { x: 4.3, z: -10.4 }, // the lamp post inside the rail just forward of the gangway's port
  bell: { x: PLACES_BELL.x, z: PLACES_BELL.z }, // the ship's bell, at the forward end of the forecastle's walk
  mast: { x: 9, z: -15 }, // the main mast
  foreMast: { x: PLACES_FORE.x, z: PLACES_FORE.z }, // on the main deck, abaft the forecastle's break
  mizzenMast: { x: PLACES_MIZZEN.x, z: PLACES_MIZZEN.z }, // on the poop, abaft its break
  tryworks: { x: 9, z: -22 },
  tiller: { x: 9, z: -3 }, // on the poop
  contestMark: { x: 0, z: -33 },
  queequegWait: { x: 0, z: -30 },
  knotBoard: { x: -14, z: 4 },
  chandlerWindow: { x: -14, z: 8 },
  posterWall: { x: -15, z: 1 },
  tavernDoor: { x: -16.2, z: 2 },
  layTicketSpike: { x: -20, z: 2 },
  logBoat: { x: -0.5, z: -18 },
  whaleboatSteps: { x: -2.3, z: -18 },
  burstSpot: { x: 0.5, z: -20 }, // P5: only the scare's starting value, before it is placed off the warden at arming time (dock.js stepScare)
});

/** The four clippings, each a tag E reads (R7). */
export const CLIPPINGS = f([
  { key: 'clipping1', x: -17.3, z: 1 },
  { key: 'clipping2', x: -24, z: -4.6 },
  { key: 'clipping3', x: -22, z: 2 },
  { key: 'clipping4', x: -20.4, z: 1.5 },
]);

/** The knot board's six pegs, named (the right one is the bowline), each on its own peg. */
export const KNOTS = f(['bowline', 'reef', 'sheetbend', 'clove', 'figureeight', 'granny']);

/** Each peg's place, left to right along the board (PLACES.knotBoard). */
export const KNOT_PEGS = f(KNOTS.map((name, i) => ({
  name, x: PLACES.knotBoard.x - 0.75 + i * 0.3, z: PLACES.knotBoard.z,
})));

/** The three lay tickets on the bar's spike (the 300th is right: Melville ch. 16). */
export const LAY_TICKETS = f(['lay90', 'lay300', 'lay777']);

/** Each ticket's place on the spike (PLACES.layTicketSpike). */
export const LAY_SPOTS = f(LAY_TICKETS.map((key, i) => ({
  key, x: PLACES.layTicketSpike.x + i * 0.25, z: PLACES.layTicketSpike.z,
})));

/** Water rects (R8, dunk): the pier's outer edge and the harbour past it, less the pier's own footprint. */
export const WATER = f([
  { minX: -40, maxX: 40, minZ: -60, maxZ: -34 }, // open harbour past the pier's end
  { minX: -2.4, maxX: 2.4, minZ: -34.4, maxZ: -33.6 }, // the sliver either side would be walked round; kept simple
]);

/** True when (x, z) is in a water rect with a 0.35 m stringer allowance at the quay/pier edges (the design's jumpable lip). */
export function inWater(x, z) {
  if (SHIP_LEVELS.some((L) => inRect(L.rect, x, z))) return false; // aboard the Pequod: her forecastle stands over the harbour past the pier's end, and nobody on it is in the water
  return WATER.some((r) => inRect(r, x, z));
}

/** Mood id by zone (R11; mood.json carries the records). */
export const MOOD_OF = f({ quay: 'dock', pier: 'dock', underPier: 'pier-scare', tavern: 'tavern', deck: 'pequod-deck' });

/** The place banner's text by zone (UI direction, "places"). */
export const BANNER_OF = f({ quay: 'The Wharf', pier: 'The Wharf', tavern: 'The Spouter-Inn', underPier: 'Under the Pier', deck: 'The Pequod' });
