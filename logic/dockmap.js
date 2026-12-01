// The dock's plan as data (docs/features/sea-1-dock/02-design.md, Data): zones, walls and props
// as boxes, floor heights (the quay, the pier, the stage under it, the gangway, the deck), water
// rects, landmarks, every thing E can act on, and each place's mood id. Metres; north is toward
// negative z, as the court and the castle. Positions only: every number that is balance lives in
// dockconfig.js. The pit-under-bridge trick the castle's keepmap.js uses for two floors sharing
// one footprint serves twice here: the landing under the pier (floor -2.4, the pier's planking the
// top), and the Pequod's deck over its own hull footprint (floor 0, the quay's level, solid and never
// reached; the deck itself the top, reached by the gangway's ramp) - both resolved by the one shared
// levelAt (levels.js), so there is one answer to "which floor" (security A3, as the castle's).
// The sea (the dock round; the owner, 2026-11-30: "the surface of the sea should be about 10 feet
// below the dock"): its surface lies at SEA_Y, 3.05 m under the quay's and the pier's walk. The
// landing under the pier (-2.4) therefore stands 0.65 m over the water, and the ship's deck
// (DECK_Y) 6.25 m over it. The plan itself has not moved: every wall, rail, edge and water rect is
// where it was, so the one way into the sea is still the pier's end at the contest mark (the dunk).

import { levelAt, stairHeight, STEP_UP } from './levels.js'; // (dock-swim: stairHeight, the ladders' own rise, as the yard's climb ladders)
import { aabb, footBox } from './solidkit.js';
import { leafAngle, leafRun } from './solidkit.js'; // the hinged-leaf maths, the castle's own (the dock round: the Spouter-Inn's door) // the one collision kit: the castle's own boxes, called the castle's way (minX, maxX, minZ, maxZ, maxY, kind, minY = 0)

export { STEP_UP };

const f = (o) => {
  Object.values(o).forEach((v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) f(v); });
  return Object.freeze(o);
};
const R = (minX, maxX, minZ, maxZ) => ({ minX, maxX, minZ, maxZ });
const inRect = (r, x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;

/** The deck's height above the quay (the Pequod moored alongside the pier's east side). */
export const DECK_Y = 3.2;

/** The sea's surface: 10 ft (3.05 m) below the quay's and the pier's walking level (y 0). The engine's water plane, the casks' float height (contest.js), a thrown iron's miss height (dock.js), the hull's waterline and every pile's foot read this one number. */
export const SEA_Y = -3.05;

// ---- zones (single floor, y 0) -------------------------------------------------------------

export const ZONES = f([
  { id: 'quay', rects: [R(-16, 16, -2, 18)] }, // the wharf and wharf street, merged (budget table)
  { id: 'tavern', rects: [R(-28, -16, -6, 8)] },
  { id: 'pier', rects: [R(-2, 2, -34, -2)] },
]);

/**
 * The one door, between the quay and the tavern: no key. The dock round (the owner, 2026-11-30: "it should behave more
 * like the castle doors, right now they don't look solid like a door should"): the opening is 2.4 m wide (it was 3.0)
 * and hung with a pair of 1.2 m leaves that open by themselves as the warden walks up and close behind (TAVERN_LEAF).
 */
export const TAVERN_DOOR = f({ rect: R(-16.5, -15.5, 0.8, 3.2), zones: ['quay', 'tavern'] });

/**
 * The Spouter-Inn's door leaves: a pair, hinged on the doorway's two jambs at the room's face of the wall, swinging
 * inward (into the room, -x) to stand square to the wall. The swing is the sim's (dock.js stepDoor: sim.waves.door),
 * the view draws from it, and the leaves are solid at every angle (tavernLeafBoxes, through the one kit).
 * open: square to the wall. opening / closing: seconds for a full swing, eased (the kit's leafAngle); closing is slower
 * than the castle's 0.8 s because these shut a metre from the eye. bounce / settle: the small rebound off the stop as
 * it closes: 0.02 rad, over 0.25 s. near: the leaves stand open while the warden or the mate is within this of the
 * doorway's middle (or within a leaf's sweep, `reach` past its free edge), and for `dwell` seconds after: they never
 * shut on anyone. seat, seam, board, strap, slack: as doorleaves.js LEAF. h: the leaf's height (the lintel is at 2.3).
 */
export const TAVERN_LEAF = f({
  open: Math.PI / 2, opening: 1.4, closing: 1.1, bounce: 0.02, settle: 0.25, near: 2.0, dwell: 1.5, reach: 0.6,
  seat: 0.04, seam: 0.003, board: 0.07, strap: 0.1, slack: 0.1, h: 2.2,
});

/** The leaves' fixed numbers: the hinge line hx (0.04 m in from the room's face of the wall), the two hinges' z, a leaf's length, the doorway's middle. */
export function tavernLeafFrame() {
  const r = TAVERN_DOOR.rect; const half = (r.maxZ - r.minZ) / 2;
  return { hx: -16.4 + TAVERN_LEAF.seat, z0: r.minZ, z1: r.maxZ, half, length: half - TAVERN_LEAF.seam, leafH: TAVERN_LEAF.h, mid: { x: -16.2, z: (r.minZ + r.maxZ) / 2 } };
}

/** The leaves' angle off shut (radians) for the sim's door state { p: 0 shut to 1 open, settle: seconds left of the rebound }: the eased swing, and the small bounce off the stop just after it shuts. */
export function tavernDoorAngle(door) {
  if (!door) return 0;
  const L = TAVERN_LEAF; const a = leafAngle(door.p || 0, L.open);
  return door.settle > 0 ? a + L.bounce * Math.sin(Math.PI * (1 - door.settle / L.settle)) : a;
}

/** The pose of leaf `side` (0 the north one, hinged at the doorway's north jamb; 1 the south) at `angle` off shut: the kit's pose (hinge, mirror, rotY for the view's hinge group, angle). Shut, a leaf lies along the wall (z); open, it stands into the room. */
export function tavernLeafPose(side, angle) {
  const F = tavernLeafFrame();
  return { hx: F.hx, hz: side === 0 ? F.z0 : F.z1, y: 0, mirror: side === 0 ? 1 : -1, rotY: -Math.PI / 2 + (side === 0 ? -1 : 1) * angle, angle };
}

/** Both leaves at `angle`, as collision boxes (dock.js dockBoxes): the kit's run of boxes along each leaf. */
export function tavernLeafBoxes(angle, out = []) {
  const F = tavernLeafFrame(); const L = TAVERN_LEAF;
  for (const side of [0, 1]) leafRun(tavernLeafPose(side, angle), F.length, L.strap / 2, L.slack, 0, L.h, { kind: 'leaf', id: 'tavern', side }, out);
  return out;
}

/** True while someone at (x, z) holds the door open: within `near` of the doorway's middle, or inside the room within a leaf's sweep and `reach` more. */
export function tavernDoorHolds(x, z) {
  const F = tavernLeafFrame(); const L = TAVERN_LEAF;
  if (Math.hypot(x - F.mid.x, z - F.mid.z) <= L.near) return true;
  if (x > F.hx + 0.5) return false;
  return Math.hypot(x - F.hx, z - F.z0) <= F.length + L.reach || Math.hypot(x - F.hx, z - F.z1) <= F.length + L.reach;
}

/** The landing under the pier: floor -2.4 (0.65 m over the sea, SEA_Y), the pier's planking (0) the top, steps down on the west side. From it the warden looks out between the piles over the water (where the Nautilus rises). */
export const UNDER_PIER = f({
  id: 'underPier',
  rect: R(-3, 3, -34, -2),
  floor: -2.4,
  top: 0,
  // (dock-swim: run 0.1, it was 0.12: the six rises now end at the rect's west side, where the warden's middle can reach (the
  // edge holds him 0.4 m in from x -3), so the foot meets the landing; and climb: walked at the ladders' pace, dock.js dockMove.
  // Before, the planks over it stood solid and its foot stood 0.4 m over the landing: it could be walked neither down nor up.)
  stair: { rect: R(-2.6, -2, -19, -17), axis: 'x', head: -2, dir: -1, landing: 0, run: 0.1, rise: 0.4, treads: 6, top: 0, smooth: true, climb: true },
  // The log's whaleboat (R6: out of reach by hand). The follow-up (DP4a iii): with the sea 3.05 m down the stage under the
  // pier is a planked landing, and the boat cannot lie on it: she is moored in the water along the landing's west edge
  // (LOG_BOAT below, drawn by engine/dock.js), where no warden can stand, so she needs no box. Her old box stood in the
  // middle of the pier's own planks overhead as well, with nothing drawn there: it is gone.
  props: [],
});

/**
 * The log's whaleboat (the follow-up, DP4a iii): moored fore and aft along the landing's west edge, by the foot of the
 * stair down from the pier, afloat on the sea (SEA_Y). `x`, `z` her middle; `len` and `beam` the ship's own boats'
 * (engine/pequod.js BOAT). Her inboard side lies 0.2 m off the landing's edge (x -3).
 */
export const LOG_BOAT = f({ x: -3.95, z: -18, len: 5.6, beam: 1.5 });

// ---- the Pequod (the ship round: the owner, 2026-11-29, "railings ... not a low wall", "there should not be a cut-out
// where the gangway attaches", "a fore deck and a poop deck", "the stern should be slightly narrower") -----------------
// She lies bow-north along the pier's east side, her stern (z 0) to the quay. Three walking levels on one plan: the
// main deck (DECK_Y), a poop over the stern (POOP_Y, 2.44 m up since the dock round, from z -7.6 aft, the captain's cabin
// under it) and a forecastle over the bow (FC_Y, 1.2 m up, from z -30 forward into the bow's taper). The poop is climbed by
// two companion stairs, the forecastle by one short ladder. The gangway is
// OUTSIDE her footprint: a plank lying in the gap between the pier's rail and her west side, from the quay's edge at
// the pier's root up and forward to a port in the west rail just forward of the poop. Her walkable outline is stepped
// boxes inside the drawn hull (pequod.js hullHalfBreadthAt): the stern narrows to 85 % of her beam, the bow tapers.

/**
 * The poop deck's and the forecastle deck's heights. The dock round (the owner, 2026-11-30: "raise the poop deck to a
 * height of 8 feet and have two stairs going up to it, one on each side, instead of ladders. put the captains cabin
 * beneath the deck"): the poop stands 8 ft (2.44 m) over the main deck; it stood 1.0 m.
 */
export const POOP_Y = DECK_Y + 2.44;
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

/**
 * The poop's two companion stairs (the dock round), port and starboard, against the breastwork and rising aft to the
 * poop: twelve rises of 0.203 m on a 0.26 m going, 38 degrees, 1.2 m wide, a 0.25 m level head. Smooth (the warden
 * climbs them as he does the gangplank). The port stair stands 1.4 m inboard of the rail, clear of the gangway's port.
 */
const POOP_STAIR = (x0, x1) => ({ rect: R(x0, x1, POOP_BREAK_Z - 0.25 - 12 * 0.26, POOP_BREAK_Z), axis: 'z', head: POOP_BREAK_Z, dir: -1, landing: 0.25, run: 0.26, rise: 2.44 / 12, treads: 12, top: POOP_Y, smooth: true });
export const POOP_STAIRS = f([POOP_STAIR(5.4, 6.6), POOP_STAIR(11.4, 12.6)]);

/**
 * The captain's cabin, under the poop (the dock round): the room's walkable rect inside its own panelling (the hull's
 * boxes stand outside it), its floor the main deck's level and its beams' underside. It is the lower floor of the
 * poop's own footprint (SHIP_LEVELS below, the pit-under-bridge trick once more), entered from the main deck through
 * CABIN_DOOR, a doorway 1.8 m wide and 2.0 m high in the poop's forward bulkhead, between the two stairs.
 */
export const CABIN = f({ rect: R(5.2, 12.8, POOP_BREAK_Z + 0.1, -0.7), floor: DECK_Y, ceil: POOP_Y - 0.24 });
export const CABIN_DOOR = f({ rect: R(8.1, 9.9, POOP_BREAK_Z - 0.1, POOP_BREAK_Z + 0.1), h: 2.0 });

/**
 * The cabin's double doors: a pair of glazed leaves hinged on the doorway's jambs at the main deck's face of the bulkhead,
 * swinging out onto the main deck between the two stairs (the mizzen mast's foot stands inside), on the inn door's own
 * motion (TAVERN_LEAF's times and bounce): they open as the warden walks up on the main deck's level, or comes to them
 * from inside, and close behind him. Solid at every angle, through the one kit.
 */
export const CABIN_LEAF = f({
  open: Math.PI / 2, opening: 1.4, closing: 1.1, bounce: 0.02, settle: 0.25, near: 1.9, dwell: 1.5, reach: 0.6,
  seat: 0.04, seam: 0.003, board: 0.05, strap: 0.07, slack: 0.1, h: CABIN_DOOR.h,
});
export function cabinLeafFrame() {
  const r = CABIN_DOOR.rect; const half = (r.maxX - r.minX) / 2;
  return { hz: POOP_BREAK_Z - CABIN_LEAF.seat, x0: r.minX, x1: r.maxX, half, length: half - CABIN_LEAF.seam, leafH: CABIN_LEAF.h, y: DECK_Y, mid: { x: (r.minX + r.maxX) / 2, z: POOP_BREAK_Z } };
}
/** The pose of cabin leaf `side` (0 the port one, hinged at the doorway's west jamb; 1 the starboard) at `angle` off shut: shut it lies along the bulkhead (x), open it stands forward over the main deck (-z). The castle's own north-swinging pose. */
export function cabinLeafPose(side, angle) {
  const F = cabinLeafFrame();
  return { hx: side === 0 ? F.x0 : F.x1, hz: F.hz, y: F.y, mirror: side === 0 ? 1 : -1, rotY: (side === 0 ? 1 : -1) * angle, angle };
}
export function cabinLeafBoxes(angle, out = []) {
  const F = cabinLeafFrame(); const L = CABIN_LEAF;
  for (const side of [0, 1]) leafRun(cabinLeafPose(side, angle), F.length, L.strap / 2, L.slack, F.y, F.y + L.h, { kind: 'leaf', id: 'cabin', side }, out);
  return out;
}
/** True while someone at (x, z) on the main deck's level holds the cabin's doors open: within `near` of the doorway's middle, or on the deck before them within a leaf's sweep and `reach` more. */
export function cabinDoorHolds(x, z) {
  const F = cabinLeafFrame(); const L = CABIN_LEAF;
  if (Math.hypot(x - F.mid.x, z - F.mid.z) <= L.near) return true;
  if (z > F.hz + 0.5) return false;
  return Math.hypot(x - F.x0, z - F.hz) <= F.length + L.reach || Math.hypot(x - F.x1, z - F.hz) <= F.length + L.reach;
}

/** The forecastle's ladder: five rises (four treads and the deck above), 0.25 m to a tread. */
export const FC_LADDER = f({ rect: R(5.8, 7, FC_BREAK_Z, -28.75), axis: 'z', head: FC_BREAK_Z, dir: 1, landing: 0.25, run: 0.25, rise: 0.24, treads: 5, top: FC_Y });

/** The Pequod's main deck over her hull's footprint: floor 0 (the quay's level inside her hull, solid - nobody reaches it; her waterline is SEA_Y, 3.05 m lower), top DECK_Y. */
export const DECK = f({
  id: 'deck',
  rect: R(4, 14, -30, 0),
  floor: 0,
  top: DECK_Y,
  solid: true,
});

/**
 * The ship's levels, in levelAt's order (the first rect that holds the point answers): the gangway's plank and its
 * port sill, the poop's two stairs, the poop (and the cabin under it), the forecastle with its ladder, then the main
 * deck. Every one answers as zone 'deck' but the cabin, which answers 'cabin' while the warden is under the poop. The
 * forecastle's lower floor is the main deck (its ladder stands aft of its break).
 */
export const SHIP_LEVELS = f([
  { id: 'deck', part: 'gangway', rect: GANGWAY.rect, floor: 0, top: DECK_Y, solid: true, stair: GANGWAY },
  { id: 'deck', part: 'port', rect: GANGWAY.port, floor: 0, top: DECK_Y, solid: true },
  // the dock round: each of the poop's two stairs is its own entry, forward of the break; the poop itself is NOT solid below its
  // deck, because the captain's cabin is its lower floor (id 'cabin' while the warden is under the poop; `over` names the zone on it)
  ...POOP_STAIRS.map((s) => ({ id: 'deck', part: 'poopStair', rect: s.rect, floor: DECK_Y, top: POOP_Y, solid: true, stair: s })),
  { id: 'cabin', over: 'deck', part: 'poop', rect: R(4, 14, POOP_BREAK_Z, 0), floor: DECK_Y, top: POOP_Y },
  { id: 'deck', part: 'forecastle', rect: R(4, 14, -36.2, FC_LADDER.rect.maxZ), floor: DECK_Y, top: FC_Y, solid: true, stair: FC_LADDER },
  DECK,
]);

/** The places with a floor other than the one everybody else walks: levelAt's entries, in order. */
export const LOWER = f([...SHIP_LEVELS, UNDER_PIER]);

/** The upper surface's solidity: the pier's planking (always, over the stage); the gangway's plank has none but its stair; a raised deck only behind its break. */
function upperSolid(L, x, z) {
  if (L.part === 'gangway' || L.part === 'poopStair') return false;
  if (L === UNDER_PIER && inRect(L.stair.rect, x, z)) return false; // (dock-swim) the stair's own opening through the planks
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
  if (r) return { under: r.under, floor: r.floor, zone: r.under || r.entry.over || r.entry.id };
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
const PLACES_FORE = { x: 9, z: -26.3 }; const PLACES_MIZZEN = { x: 9, z: -5.8 }; // the dock round: the mizzen stands half a metre further aft (it was -6.3), so its foot, which comes down through the captain's cabin, leaves a 1.4 m way inside the cabin's doors

/** Every wall round the plan's single-floor zones, the tavern's doorway left open, and the pier's rails. */
export function dockWalls() {
  return f([
    // the quay: north edge open onto the pier's mouth (x -2.4..2.4) and the gangway's foot beside it (x 2.4..3.6),
    // rails either side of them instead; the Pequod's hull stands where the rail's east run would be
    // (dock-swim: each run is broken for a ladder's head, dockmap.js LADDERS: the quay's west run at x -10 to -9, its east one at 14.7 to 15.7)
    ...gapped(-16, -2.4, -2.4, -2, 1.1, 'rail', 'x'),
    ...gapped(14.4, 16, -2.4, -2, 1.1, 'rail', 'x'),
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
    // The poop's break (the dock round). Two things stand on the one line, a deck apart: on the poop, the breastwork rail
    // across its forward edge, open at the two stair heads ('breastwork'); on the main deck, the cabin's forward bulkhead,
    // open at its doorway ('cabinWall'). The collision is flat, so dock.js dockBoxes stands only the set for the level
    // the warden is on (POOP_ONLY and the 'cabin...' kinds below), as the castle swaps its gallery's boxes by floor.
    aabb(4, POOP_STAIRS[0].rect.minX, POOP_BREAK_Z - 0.1, POOP_BREAK_Z + 0.1, U, 'breastwork'),
    aabb(POOP_STAIRS[0].rect.maxX, POOP_STAIRS[1].rect.minX, POOP_BREAK_Z - 0.1, POOP_BREAK_Z + 0.1, U, 'breastwork'),
    aabb(POOP_STAIRS[1].rect.maxX, 14, POOP_BREAK_Z - 0.1, POOP_BREAK_Z + 0.1, U, 'breastwork'),
    aabb(4, CABIN_DOOR.rect.minX, POOP_BREAK_Z - 0.1, POOP_BREAK_Z + 0.1, U, 'cabinWall'),
    aabb(CABIN_DOOR.rect.maxX, 14, POOP_BREAK_Z - 0.1, POOP_BREAK_Z + 0.1, U, 'cabinWall'),
    // each stair's two stringers (solid on both levels)
    ...POOP_STAIRS.flatMap((s) => [
      aabb(s.rect.minX - 0.1, s.rect.minX, s.rect.minZ, POOP_BREAK_Z - 0.1, U, 'ladder'),
      aabb(s.rect.maxX, s.rect.maxX + 0.1, s.rect.minZ, POOP_BREAK_Z - 0.1, U, 'ladder'),
    ]),
    // the cabin: its panelling down both sides and across the stern, and its furniture (cabinSolids)
    ...cabinSolids(),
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
    ...gapped(-3.4, -3, -34.4, -2, 1.1, 'edge', 'z'), // (dock-swim: broken at the landing's two side ladders, LADDERS)
    aabb(3, 3.4, -34.4, GANGWAY.head - 0.4, 1.1, 'edge'),
    aabb(-3.4, -2.4, -34.4, -34, 1.1, 'edge'),
    aabb(2.4, 3.4, -34.4, -34, 1.1, 'edge'),
  ]);
}

/** The kinds that are solid only on the poop (dock.js dockBoxes): its breastwork, and the binnacle's box by the tiller. Every kind beginning 'cabin' is solid only on the main deck's level. */
export const POOP_ONLY = f(['breastwork', 'tiller']);

/**
 * The cabin's furniture, as { id, kind, rect: [x0, x1, z0, z1], h } (metres over the cabin's floor): engine/cabin.js
 * draws each piece to its rectangle, and cabinSolids() makes each a box through the kit, so what is drawn is what stops
 * the warden. A box bed on the port side with a sea chest at its foot and a locker forward of it; the chart desk and its
 * chair to starboard, the globe on its stand at the desk's inboard end; the window seat across the stern under the
 * lights. The middle of the room is clear from the doors, round the mizzen mast's foot, to the desk and the windows.
 */
export const CABIN_FURNITURE = f([
  { id: 'bed', kind: 'cabinBed', rect: [5.2, 6.3, -5.3, -3.2], h: 1.0 },
  { id: 'chest', kind: 'cabinChest', rect: [5.3, 6.2, -2.9, -2.1], h: 0.5 },
  { id: 'locker', kind: 'cabinLocker', rect: [5.2, 5.85, -7.3, -6.5], h: 1.1 },
  { id: 'desk', kind: 'cabinDesk', rect: [10.4, 12.4, -3.7, -2.7], h: 0.78 },
  { id: 'chair', kind: 'cabinChair', rect: [11.1, 11.6, -4.4, -3.9], h: 0.9 },
  { id: 'globe', kind: 'cabinGlobe', rect: [9.55, 10.15, -2.5, -1.9], h: 1.15 },
  { id: 'seat', kind: 'cabinSeat', rect: [6.6, 11.4, -1.25, -0.7], h: 0.5 },
]);

/** The cabin's own solids: its side and stern panelling round CABIN.rect, and each piece of furniture. All kinds begin 'cabin': solid on the main deck's level only. */
export function cabinSolids() {
  const r = CABIN.rect; const top = POOP_Y; const y0 = DECK_Y;
  return [
    aabb(r.minX - 0.2, r.minX, r.minZ, r.maxZ + 0.2, top, 'cabinWall', y0),
    aabb(r.maxX, r.maxX + 0.2, r.minZ, r.maxZ + 0.2, top, 'cabinWall', y0),
    aabb(r.minX, r.maxX, r.maxZ, r.maxZ + 0.2, top, 'cabinWall', y0),
    ...CABIN_FURNITURE.map((p) => ({ ...aabb(p.rect[0], p.rect[1], p.rect[2], p.rect[3], y0 + p.h, p.kind, y0), id: p.id })),
  ];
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

/**
 * The Spouter-Inn's barkeep (the dock round; the owner, 2026-11-30: "the tavern needs a bartender"): where he stands,
 * behind the bar between its top and the backbar's shelves, 0.9 m west of the lay tickets' spike and 1.1 m behind it,
 * facing the room (yaw 0 is -z). `foot` is his footprint: solid (dockProps below, through the kit), so nobody walks
 * through him; engine/tavern.js draws him at the same place. He is not spoken to and E never acts on him.
 */
export const TAVERN_BARKEEP = f({ x: -20.9, z: 3.14, yaw: 0, foot: { r: 0.3, h: 1.8 } });

/**
 * The Spouter-Inn's fiddler (the tavern-fiddler round; the owner, 2026-11-30: "hwave an fiddler in the tavern playing somber
 * sailing diddies quietly"): an old foremast hand seated on his own sea chest in the room's south-east corner, under the
 * room's third lantern (dockart.js LAMP_HEADS' (-18, 5)), half turned to the room (yaw 0 faces -z). He is 5 m and more
 * off both walking lines (door to bar, door to hearth), clear of the door leaves' sweep (z 0.8 to 3.2) and of every
 * clipping. `foot` is the chest and his knees and boots before it, `dz` forward of his seat: solid through the kit's
 * footBox (dockProps below). engine/fiddler.js draws him here; game/logic/fiddletunes.js plays from here.
 */
export const TAVERN_FIDDLER = f({ x: -17.0, z: 7.0, yaw: 0.3, foot: { w: 0.95, d: 1.0, h: 1.4, dz: -0.22 } });

/**
 * The ship chandler (the knot board round; the owner, 2026-11-30: "ther is no sign, clue or shopkeeper"): he stands on the
 * quay beside his knot board, between it and his own shop door (the inn's east face at z 5.8), half turned from the quay
 * toward the board (yaw 0 faces -z; -PI/2 faces the quay, +x). `foot` is his footprint: solid (dockProps below, through
 * the kit). He keeps 0.8 m and more off the walking line from the spawn to the inn's door and off the line from the inn's
 * door to the shop window (tests/knotboard.test.js). dock.js offers him to E from the quay alone; engine/chandlery.js
 * draws him at the same place.
 */
export const CHANDLER = f({ x: -13.5, z: 5.75, yaw: -Math.PI / 2 + 0.45, foot: { r: 0.3, h: 1.8 } });

/**
 * The Spouter-Inn's bar (the follow-up, DP4a iv: it was drawn and could be walked through): its top's own footprint,
 * overhang and all - 3.2 m long, centred on the lay tickets' spike (x -20), from its front edge 0.25 m behind the spike
 * to its back edge at z 3.0 - and 1.05 m high, where engine/tavern.js draws it. Solid (dockProps below, through the
 * kit). The spike stands out over the front edge on its arm, so a warden stopped at the bar's front (his middle no
 * nearer than z 1.85) is 0.15 m from it and takes a ticket with E; the door-to-bar line (TAVERN_PATHS[0]) ends 0.65 m
 * short of the front; the barkeep stands behind it.
 */
export const TAVERN_BAR = f({ rect: R(-21.6, -18.4, 2.25, 3.0), h: 1.05 });

/** Props with their own boxes: the knot board, the chandler's window, the mast and its fittings, the try-works, the tiller; then the tavern's benches and tables; the forecastle's furniture and the masts' feet; the ship chandler; then the tavern's chimney breast, its bar, and last the barkeep. */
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
    // the knot board round: the ship chandler beside his board (CHANDLER), a man's footprint through the kit's footBox
    footBox(CHANDLER.x, CHANDLER.z, CHANDLER.foot, CHANDLER.yaw, 'chandler', { id: 'chandler' }),
    // the tavern-fiddler round: the fiddler on his sea chest (TAVERN_FIDDLER), placed before the hearth so the last three stay the hearth, the bar and the barkeep
    footBox(TAVERN_FIDDLER.x, TAVERN_FIDDLER.z, TAVERN_FIDDLER.foot, TAVERN_FIDDLER.yaw, 'fiddler', { id: 'fiddler' }),
    // the critic fix round: the tavern's chimney breast on the west wall (TAVERN_HEARTH), solid like the wall it stands on
    aabb(TAVERN_HEARTH.rect.minX, TAVERN_HEARTH.rect.maxX, TAVERN_HEARTH.rect.minZ, TAVERN_HEARTH.rect.maxZ, TAVERN_HEARTH.h, 'hearth'),
    // the follow-up (DP4a iv): the bar itself
    aabb(TAVERN_BAR.rect.minX, TAVERN_BAR.rect.maxX, TAVERN_BAR.rect.minZ, TAVERN_BAR.rect.maxZ, TAVERN_BAR.h, 'bar'),
    // the dock round: the barkeep behind the bar (TAVERN_BARKEEP), a man's footprint through the kit's footBox
    footBox(TAVERN_BARKEEP.x, TAVERN_BARKEEP.z, TAVERN_BARKEEP.foot, TAVERN_BARKEEP.yaw, 'barkeep', { id: 'barkeep' }),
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
  nedStand: { x: 1.4, z: -33 }, // where Ned Land stands, beside the mark (dockcast.js draws him here); what Speak is aimed at (the follow-up, DP4a ii)
  queequegWait: { x: 0, z: -30 },
  knotBoard: { x: -14, z: 4 },
  chandlerWindow: { x: -14, z: 8 },
  posterWall: { x: -15, z: 1 },
  tavernDoor: { x: -16.2, z: 2 },
  layTicketSpike: { x: -20, z: 2 },
  logBoat: { x: -3.95, z: -18 }, // the log's whaleboat's middle (LOG_BOAT): what a thrown iron is tested against, and what the mate looks at
  whaleboatSteps: { x: -2.3, z: -18 },
  burstSpot: { x: -7, z: -20 }, // P5: only the scare's starting value, before it is placed off the warden at arming time (dock.js stepScare)
});

/**
 * The four clippings, each a tag E reads (R7). The clippings round (the owner, 2026-11-30: "the newspaper clippings are not
 * visible"): each now stands where engine/clippings.js draws it, on a real surface (engine/clipplan.js CLIP_PLAN): the first
 * pasted on the inn's quay face between its door and the north window (the poster wall; it was 1.3 m inside the room, where
 * the open north leaf stands), the second tucked into a print's frame on the tavern's north wall (it was 1.4 m out in the
 * room), the third lying on the bar's top at its west end and the fourth tacked to the bar's front at its east end (both were on the floor).
 */
export const CLIPPINGS = f([
  { key: 'clipping1', x: -15.985, z: 0.36 },
  { key: 'clipping2', x: -23.86, z: -5.972 },
  { key: 'clipping3', x: -21.32, z: 2.68 },
  { key: 'clipping4', x: -18.75, z: 2.284 },
]);

/** The knot board's six pegs, named (the right one is the bowline), each on its own peg. */
// (fix round 2, F2a: "reef and granny side by side") the reef and the granny hang next to each other in the board's middle,
// so the one tell that parts them (where the ends lie) is read across one peg's width; the bowline keeps the left-hand peg.
export const KNOTS = f(['bowline', 'sheetbend', 'reef', 'granny', 'clove', 'figureeight']);

/** The pegs' spacing along the board (F2a: the knots drawn larger for phones want more room than the 0.3 m they had). */
export const KNOT_SPACING = 0.34;

/**
 * Each peg's place, left to right along the board as the warden sees it from the quay (PLACES.knotBoard). The knot board
 * round (the owner, 2026-11-30: "the knots are hard to find ... the box where they are kept does not give any indication
 * they are there"): the board hangs on the stand's quay face (+x, the stand's box ends at x -13.4) and faces the quay, so
 * its pegs run along z, KNOT_SPACING apart (0.34 m since fix round 2; 0.3 m before), and each knot hangs 0.1 m proud of the stand (x -13.3), where engine/chandlery.js
 * draws it. Left to right looking west is +z to -z. They ran along x at z 4 before, through the stand, and were never drawn.
 */
export const KNOT_PEGS = f(KNOTS.map((name, i) => ({
  name, x: PLACES.knotBoard.x + 0.7, z: PLACES.knotBoard.z + KNOT_SPACING * (KNOTS.length - 1) / 2 - i * KNOT_SPACING,
})));

/** The three lay tickets on the bar's spike (the 300th is right: Melville ch. 16). */
export const LAY_TICKETS = f(['lay90', 'lay300', 'lay777']);

/** Each ticket's place on the spike (PLACES.layTicketSpike). */
export const LAY_SPOTS = f(LAY_TICKETS.map((key, i) => ({
  key, x: PLACES.layTicketSpike.x + i * 0.25, z: PLACES.layTicketSpike.z,
})));

/** Water rects (R8, dunk): the pier's outer edge and the harbour past it, less the pier's own footprint. Plan only: the water's surface is SEA_Y, and a warden who steps off the pier's end is dunked at once (dock.js stepDunk), as he always was; there is no fall and no other harm. */
export const WATER = f([
  { minX: -40, maxX: 40, minZ: -60, maxZ: -34 }, // open harbour past the pier's end
  { minX: -2.4, maxX: 2.4, minZ: -34.4, maxZ: -33.6 }, // the sliver either side would be walked round; kept simple
]);

/** True when (x, z) is in a water rect with a 0.35 m stringer allowance at the quay/pier edges (the design's jumpable lip). */
export function inWater(x, z) {
  if (SHIP_LEVELS.some((L) => inRect(L.rect, x, z))) return false; // aboard the Pequod: her forecastle stands over the harbour past the pier's end, and nobody on it is in the water
  return WATER.some((r) => inRect(r, x, z));
}

// ---- the swim (dock-swim; the owner, 2026-11-30, about 21:15 PST: "if you fall in off the dock the user should end up in the
// water and have to swim to a laddr at the dock near where he fell in to climb out instead of respawining") ---------------
// Positions only; the swim's own numbers (its pace, the climb's pace, the bob) are dock.js SWIM. The plan's rails and edges
// stand where they stood, so the warden still goes into the water only off the pier's end at the contest mark (from its
// planking, or from the landing under it) - and now also down any ladder, by choice. In the water he swims; the sea's
// floor for him (dock.js dockFloor) holds his eye SWIM_EYE over the surface. Collision is flat (2-D boxes, the one kit), so
// what stops a swimmer is its own set, swapped in by tier as the poop's is (dock.js dockBoxes 'sea'): the hull and the inn's
// walls as they stand, and SEA_SOLIDS below (the quay's face, the landing on its piles, the shore, the log's boat).

/** The warden's eye over the sea's surface while he swims, metres. */
export const SWIM_EYE = 0.15;
/** His feet's level for that eye with the shipped eye height (dockconfig.js player.eyeHeight, 1.65): what the ladders' slopes are cut to. */
export const SWIM_FEET = SEA_Y + SWIM_EYE - 1.65;
/** The quay's seaward edge (z): north of it, outside every zone and the landing, is the sea. */
const SEA_EDGE_Z = -2;
/** The open harbour a swimmer is held inside (dock.js pushes him gently back past its edges, well inside the fog). */
export const SWIM_BOUND = f(R(-30, 30, -50, SEA_EDGE_Z));

/**
 * A ladder from the water to a walk. The climb is the yard's own (climb.js): the feet ride a smooth, steep `climb` stair of
 * levels.js as the warden moves in toward the face, at the climb's pace. Two of them, end to end: `stair`, the rungs,
 * nearly upright (his middle comes in 0.15 m while he rises all but the last STEP_OVER metres, his eye 0.3 to 0.45 m off
 * the rungs), then `over`, the step over the edge at 1:1 (the last STEP_OVER metres of rise as he comes in onto the
 * planks), so his eye comes over the edge before his middle crosses the face and nothing drawn is ever passed through.
 * `axis` is the axis the stairs run along (out from the face), `along` the other coordinate (its middle), `dir` the way
 * down and out to sea (-1: toward lower coordinates), `head` where the climb ends (his middle just onto the planks), `top`
 * the walk's floor, `rungs` the drawn rungs' plane, `foot` where the climb starts (CLIMB_OUT out from the head, where the
 * rungs' stair stands at the swimmer's feet). `rect`: 0.35 m farther out to sea than the foot and 0.45 m onto the planks
 * past the head; LADDER_HALF either side, which is also the half-width of the gap left in the rail or edge at its head.
 */
const RUNG = 0.3; const CLIMB_OUT = 0.65; const LADDER_HALF = 0.5; const STEP_OVER = 0.5;
function ladder(id, face, axis, along, head, dir, top, rungs) {
  const out = head + dir * (CLIMB_OUT + 0.35); const land = head - dir * 0.45;
  const a0 = Math.min(out, land); const a1 = Math.max(out, land);
  const rect = axis === 'z' ? R(along - LADDER_HALF, along + LADDER_HALF, a0, a1) : R(a0, a1, along - LADDER_HALF, along + LADDER_HALF);
  const k = (top - STEP_OVER - SWIM_FEET) / (CLIMB_OUT - STEP_OVER); // the rungs: metres risen for each metre his middle comes in
  const treads = Math.ceil((top - STEP_OVER - (SEA_Y - 1.5)) / RUNG); // down past the swimmer's feet: below them the sea's own floor holds him
  return {
    id, face, axis, along, head, dir, top, rungs, foot: head + dir * CLIMB_OUT, half: LADDER_HALF, slope: k, rect,
    over: { rect, axis, head, dir, landing: 0, run: RUNG, rise: RUNG, treads: STEP_OVER / RUNG, top, smooth: true, climb: true },
    stair: { rect, axis, head: head + dir * STEP_OVER, dir, landing: 0, run: RUNG / k, rise: RUNG, treads, top: top - STEP_OVER, smooth: true, climb: true },
  };
}
/**
 * The dock's five ladders (dock-swim). Two on the quay's seaward face (to the quay: one west of the pier, one in the
 * bay east of the ship's stern); two on the landing's open west side, which is the pier's west side at the water (to
 * the landing, whose stair goes on up to the pier); one at the pier's end, at the contest mark, to the landing's end
 * under it (where a warden stepping off the mark goes in). The pier's east side is the Pequod's berth: no water there.
 * Spaced so no point of water along any edge is more than 12 m of swimming from one (tests/dock-swim.test.js).
 */
export const LADDERS = f([
  ladder('quayWest', 'quay', 'z', -9.5, -2.15, -1, 0, -2.34),
  ladder('quayEast', 'quay', 'z', 15.2, -2.15, -1, 0, -2.34),
  ladder('landingSouth', 'landing', 'x', -8.75, -2.95, -1, UNDER_PIER.floor, -3.15), // (midway between two of the landing's piles, LANDING_PILES)
  ladder('landingNorth', 'landing', 'x', -26.25, -2.95, -1, UNDER_PIER.floor, -3.15),
  ladder('pierEnd', 'pierEnd', 'z', 0, -33.9, -1, UNDER_PIER.floor, -34.15),
]);

/** A box of the kit, broken at every ladder whose gap crosses it (LADDERS, `along` +- LADDER_HALF on the box's long axis `axis`). */
function gapped(minX, maxX, minZ, maxZ, h, kind, axis) {
  let runs = axis === 'x' ? [[minX, maxX]] : [[minZ, maxZ]];
  const lo = axis === 'x' ? minZ : minX; const hi = axis === 'x' ? maxZ : maxX;
  for (const L of LADDERS) {
    if (L.axis === axis) continue; // a ladder runs across the face it stands on
    const a = L.along - L.half; const b = L.along + L.half;
    const across = axis === 'x' ? [L.rect.minZ, L.rect.maxZ] : [L.rect.minX, L.rect.maxX];
    if (across[1] < lo || across[0] > hi) continue;
    runs = runs.flatMap(([u, v]) => (b <= u || a >= v ? [[u, v]] : [[u, a], [b, v]].filter(([p, q]) => q - p > 1e-9)));
  }
  return runs.map(([u, v]) => (axis === 'x' ? aabb(u, v, minZ, maxZ, h, kind) : aabb(minX, maxX, u, v, h, kind)));
}

/** The ladder whose stair holds (x, z) for feet at y, or null: only at or under its top (a warden on the pier's planks over the landing's ladder is not on it). */
export function ladderAt(x, z, y = 0) {
  for (const L of LADDERS) if (inRect(L.rect, x, z) && y <= L.top + STEP_UP) return L;
  return null;
}
/** Which of a ladder's two stairs is under (x, z): `over` within STEP_OVER of its head (and on the planks past it), else `stair` (the rungs). */
export function ladderStair(L, x, z) {
  const m = ((L.axis === 'x' ? x : z) - L.head) * L.dir; // metres out from the head toward the sea
  return m <= STEP_OVER ? L.over : L.stair;
}
/** The ladder's own height under (x, z): its stairs' (levels.js stairHeight), the top on the planks past its head. */
export function ladderHeight(L, x, z) {
  return stairHeight(ladderStair(L, x, z), x, z);
}
/** True when (x, z) is open sea: north of the quay's edge, on no zone, the landing or the ship (the plan's walls keep a walker off it but at the pier's end). */
export function seaAt(x, z) {
  return z < SEA_EDGE_Z && !zoneAt(x, z) && !inRect(UNDER_PIER.rect, x, z);
}
/** True when a warden at (x, z) with feet at y is in the water or below a ladder's head on its rungs: the swim's tier (dock.js). On a ladder, the ladder decides. */
export function wetAt(x, z, y = 0) {
  const L = ladderAt(x, z, y);
  if (L) return y < L.top - 0.25 && ladderHeight(L, x, z) < L.top - 1e-6;
  return seaAt(x, z);
}

/**
 * The landing's own tier (dock-swim; dock.js dockBoxes 'landing'). The collision is flat, so the pier's west rail, which
 * stands on the planks overhead, also held a warden on the landing under it 0.4 m inside the rail's line: the landing's
 * drawn west side (to x -3) and its ladders could not be reached. On the landing the west rail is not solid; the outer row
 * of the landing's piles is, where engine/dock.js stands them (every 2.5 m from z -32.5, 0.3 m in from each side, 0.21 m
 * round at the foot). The east rail stays (east of it is only a 0.6 m strip above the gangway's gap).
 */
export const LANDING_PILES = f(Array.from({ length: 13 }, (_, i) => UNDER_PIER.rect.minZ + 1.5 + 2.5 * i)
  .filter((z) => z < UNDER_PIER.stair.rect.minZ - 0.6 || z > UNDER_PIER.stair.rect.maxZ + 0.6) // (the one behind the stair's foot is the stair's own post: the stair holds the warden there)
  .map((z) => aabb(UNDER_PIER.rect.minX + 0.3 - 0.21, UNDER_PIER.rect.minX + 0.3 + 0.21, z - 0.21, z + 0.21, UNDER_PIER.top, 'pile', UNDER_PIER.floor)));
/** True for a box that is solid on the pier's planks but not on the landing under them: the pier's west rail. */
export function pierTopOnly(b) {
  return b.kind === 'rail' && b.minX >= -2.4 - 1e-9 && b.maxX <= -2 + 1e-9 && b.maxZ > -34 + 1e-9;
}

/**
 * What stops a swimmer, at the water's level (dock.js dockBoxes, tier 'sea', with the hull's and the inn's walls): the
 * quay's seaward face (its fender piles stand to z -2.45) west of the pier and in the bay east of the ship; the landing
 * on its piles, one block from the face to past its fascia (its beam's underside is 0.39 m over the water: no swimmer
 * goes under it), notched for its three ladders; the shore beyond the quay's ends and the inn's foundations; and the
 * log's whaleboat on her painters (she is not a ladder). Each a box of the one kit; each ladder's notch is its gap.
 */
export const SEA_SOLIDS = f([
  ...gapped(-16.4, -3.1, -2.45, SEA_EDGE_Z, 1.1, 'seaFace', 'x'),
  ...gapped(14.4, 16.4, -2.45, SEA_EDGE_Z, 1.1, 'seaFace', 'x'),
  aabb(-2.5, 3.4, -33.5, SEA_EDGE_Z, 1.1, 'seaLanding'), // the landing's core
  ...gapped(-3.1, -2.5, -33.5, SEA_EDGE_Z, 1.1, 'seaLanding', 'z'), // its west side, notched at its two side ladders
  ...gapped(-3.1, 3.4, -34.1, -33.5, 1.1, 'seaLanding', 'x'), // its end, notched at the pier's end ladder
  aabb(-60, -16.4, -6.4, 60, 1.1, 'seaShore'), // the inn's foundations and the shore west of it
  aabb(16, 60, -2.45, 60, 1.1, 'seaShore'), // the shore east of the quay
  aabb(LOG_BOAT.x - LOG_BOAT.beam / 2, LOG_BOAT.x + LOG_BOAT.beam / 2, LOG_BOAT.z - LOG_BOAT.len / 2, LOG_BOAT.z + LOG_BOAT.len / 2, 1.1, 'logBoat'),
]);

/**
 * Open water for the scare (the dock round's follow-up; the owner's call DP3a): where the creature may break the surface,
 * be seen, and be struck. SCARE_KEEP_OUT is everything that is not open sea, each with the creature's own room about it
 * (its half length turned 45 degrees and its beam, 2.5 m; its 1.2 m slide): the land south of the quay's edge, the inn,
 * the pier with its landing and the Pequod abreast of it, and her bow and head gear past the pier's end. SCARE_SEA is the
 * harbour the sea is drawn over.
 */
export const SCARE_KEEP_OUT = f([
  R(-60, 60, -4.5, 60), // the quay and the wharf street (their edge is z -2)
  R(-60, -13.5, -8.5, 60), // the inn (its north wall is z -6, its east x -16)
  R(-7.0, 17.2, -36.6, 1), // the pier and its landing (x -3 to 3) with the log's boat moored along it (to x -4.7), the gangplank's gap, the ship (to x 14.4)
  R(2.6, 15.4, -49.5, -36), // her bow, bowsprit and bobstay, past the pier's end
]);
export const SCARE_SEA = f(R(-38, 38, -58, -4.5));
/** True when (x, z) is open sea, clear of the quay, the inn, the pier, the landing and the hull. */
export function openWaterAt(x, z) {
  const S = SCARE_SEA; if (!(x >= S.minX && x <= S.maxX && z >= S.minZ && z <= S.maxZ)) return false;
  for (const r of SCARE_KEEP_OUT) if (x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ) return false;
  return true;
}
/**
 * "So it is seen": false when the Pequod's hull (SCARE_HULL, her plan from stern to stem) stands between a warden at
 * `from` and the water at (x, z). Aboard her he looks over her rail to either side, so nothing is hidden.
 */
export const SCARE_HULL = f(R(4, 14, -36.2, 0));
export function scareSeenFrom(from, x, z) {
  if (zoneAt(from.x, from.z) === 'deck') return true;
  const r = SCARE_HULL; let t0 = 0; let t1 = 1; const dx = x - from.x; const dz = z - from.z;
  for (const [p, d, lo, hi] of [[from.x, dx, r.minX, r.maxX], [from.z, dz, r.minZ, r.maxZ]]) {
    if (Math.abs(d) < 1e-12) { if (p <= lo || p >= hi) return true; continue; }
    const a = (lo - p) / d; const b = (hi - p) / d; t0 = Math.max(t0, Math.min(a, b)); t1 = Math.min(t1, Math.max(a, b));
    if (t0 >= t1) return true;
  }
  return false; // the line to it crosses her
}
/**
 * The open water nearest (x, z) that is at least `keep` metres from `from` (the warden) and not hidden from him by the
 * ship: (x, z) itself when it is open;
 * else the first open point on rings of 0.2 m about it, each ring searched from the bearing straight away from the
 * warden outward to either side. Pure and the same every time; `moved` is how far the point came.
 */
export function nearestOpenWater(x, z, from = null, keep = 0) {
  const ok = (px, pz) => openWaterAt(px, pz) && (!from || (Math.hypot(px - from.x, pz - from.z) >= keep && scareSeenFrom(from, px, pz)));
  if (ok(x, z)) return { x, z, moved: 0 };
  const base = from ? Math.atan2(x - from.x, z - from.z) : 0; const N = 48;
  for (let i = 1; i <= 600; i++) {
    const r = i * 0.2;
    for (let k = 0; k < N; k++) {
      const a = base + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * (2 * Math.PI / N);
      const px = x + Math.sin(a) * r; const pz = z + Math.cos(a) * r;
      if (ok(px, pz)) return { x: px, z: pz, moved: r };
    }
  }
  return { x: PLACES.burstSpot.x, z: PLACES.burstSpot.z, moved: Math.hypot(x - PLACES.burstSpot.x, z - PLACES.burstSpot.z) }; // (never reached: the harbour is 76 m wide)
}

/** Mood id by zone (R11; mood.json carries the records). */
export const MOOD_OF = f({ quay: 'dock', pier: 'dock', underPier: 'pier-scare', tavern: 'tavern', deck: 'pequod-deck', cabin: 'pequod-deck' }); // the cabin keeps the ship's mood (no new record)

/** The place banner's text by zone (UI direction, "places"). */
export const BANNER_OF = f({ quay: 'The Wharf', pier: 'The Wharf', tavern: 'The Spouter-Inn', underPier: 'Under the Pier', deck: 'The Pequod', cabin: "The Captain's Cabin" });
