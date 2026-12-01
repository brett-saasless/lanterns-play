// The yard and the dock in one frame (the dock back-view round; the owner, 2026-11-30 21:40 PST: "the back of the dock,
// directly across from the boat's stern, you should be able to look back into the yard for continuity").
//
// The two rooms are built in their own metres (the yard round its middle, the dock round the pier's root), and until now
// each painted the other by eye: yardvista.js placed the Pequod broadside off the breach, which put the breach itself out
// on the water west of the pier. This is the one rigid placement both views are drawn from:
//   - the yard lies south of the quay across a basin, its east wall (where the stack stood and the breach is blown) facing
//     north onto the water, so the yard's +x (out through the gap) is the dock's north (-z);
//   - the breach's middle stands due south of the Pequod's stern (her centre line, x 9), so the stern seen from the gap
//     and the gap seen from the stern lie on one line: bearing 0 one way, 180 the other;
//   - the basin is BASIN metres of open water between the quay's south edge (the logic's own edge box, z 18 to 18.4) and
//     the yard's quay edge (world.js: the yard's concrete ends 2.0 m past the gap's line, at x half + 2.6).
// Pure: no engine import, no DOM. yardvista.js (the harbour from the yard) and dockvista.js (the yard from the quay) read
// it, and tests/yardframe.test.js computes both bearings from it.

import { CONFIG } from './config.js';
import { DECK, SEA_Y, DECK_Y, PLACES } from './dockmap.js';
import { DOCK_CONFIG } from './dockconfig.js';

const f = Object.freeze;

/** The stack's middle in the yard's metres: the breach's middle on the wall's line (22.6). */
export const GAP_X = (() => { const s = CONFIG.boxes.find((b) => b.kind === 'stack'); return s ? s.x : CONFIG.arena.half + 0.6; })();
/** The yard's quay edge, yard x (world.js quayEdge: half + 2.6, the concrete's end; yardvista.js edge). */
export const YARD_EDGE_X = CONFIG.arena.half + 2.6;
/** The Pequod's stern on the dock: her taffrail's middle (dockmap.js DECK: x 4 to 14, the stern at z 0). */
export const STERN = f({ x: (DECK.rect.minX + DECK.rect.maxX) / 2, z: DECK.rect.maxZ });
/** The quay's south edge, dock z: the far face of the logic's own edge box (dockmap.js dockEdges, z 18 to 18.4). */
export const QUAY_SOUTH_Z = 18.4;
/** Open water between the quay's south face and the yard's quay edge, metres. */
export const BASIN = 8;

/**
 * The frame. `breach`: the gap's middle on the wall's line, in dock metres. `heading`: the angle (three.js rotation.y)
 * that turns the yard's axes onto the dock's: yard +x (out of the gap) is dock -z (north), yard +z (the yard's south) is
 * dock +x (east).
 */
export const YARD_FRAME = f({
  gapX: GAP_X,
  heading: Math.PI / 2,
  breach: f({ x: STERN.x, z: QUAY_SOUTH_Z + BASIN + (YARD_EDGE_X - GAP_X) }), // (9, 28.4)
  sea: SEA_Y,
});

const C = Math.cos(YARD_FRAME.heading); const S = Math.sin(YARD_FRAME.heading);
const tidy = (v) => (Math.abs(v) < 1e-12 ? 0 : v);

/** A yard point (x, z) in the dock's metres. */
export function yardToDock(x, z) {
  const u = x - GAP_X; const v = z;
  return { x: tidy(YARD_FRAME.breach.x + u * C + v * S), z: tidy(YARD_FRAME.breach.z - u * S + v * C) };
}

/** A dock point (x, z) in the yard's metres. */
export function dockToYard(x, z) {
  const a = x - YARD_FRAME.breach.x; const b = z - YARD_FRAME.breach.z;
  return { x: tidy(GAP_X + a * C - b * S), z: tidy(a * S + b * C) };
}

/** A heading (three.js rotation.y) in the yard turned into the dock's, and back. */
export const yawYardToDock = (yaw) => yaw + YARD_FRAME.heading;
export const yawDockToYard = (yaw) => yaw - YARD_FRAME.heading;

/** The pose that sets a whole dock-space group into the yard (yardvista.js: the far Pequod): its position and rotation.y. */
export function dockGroupInYard() {
  const o = dockToYard(0, 0);
  return f({ x: o.x, z: o.z, yaw: -YARD_FRAME.heading });
}

/** The pose that sets a whole yard-space group onto the dock (dockvista.js): its position and rotation.y. */
export function yardGroupOnDock() {
  const o = yardToDock(0, 0);
  return f({ x: o.x, z: o.z, yaw: YARD_FRAME.heading });
}

/** The dock's compass bearing (degrees, 0 north / -z, 90 east / +x) from a to b, both dock points. */
export function bearing(a, b) {
  const d = (Math.atan2(b.x - a.x, -(b.z - a.z)) * 180) / Math.PI;
  return (d + 360) % 360;
}

/** The two reads the round's test compares: the breach from the stern, and the stern from the breach, each in the dock's own compass. */
export function lineOfSight() {
  const gap = yardToDock(GAP_X, 0);
  const sternInYard = dockToYard(STERN.x, STERN.z);
  // from the yard: the stern's direction out of the gap, in the yard's own metres, turned into the dock's compass
  const outX = sternInYard.x - GAP_X; const outZ = sternInYard.z;
  const yardDir = { x: outX * C + outZ * S, z: -outX * S + outZ * C };
  return {
    gap, sternInYard,
    fromStern: bearing(STERN, gap),
    fromGap: bearing({ x: 0, z: 0 }, yardDir),
    offAxisInYard: (Math.atan2(outZ, outX) * 180) / Math.PI, // degrees off straight out of the gap (yard +x)
    distance: Math.hypot(gap.x - STERN.x, gap.z - STERN.z),
  };
}

/**
 * The harbour's two far marks as the dock draws them (dock.js landmark: from the main mast, at the coin's own bearings,
 * cfg.glass.marks): the lighthouse 90 m off and the meeting-house steeple 80 m off, in dock metres, with their heights.
 * The yard's view places its painted lighthouse at the same point, so she and it line up from both rooms.
 */
export const DOCK_MARKS = (() => {
  const m = DOCK_CONFIG.glass.marks; const at = (az, dist) => { const r = (az * Math.PI) / 180; return { x: PLACES.mast.x + dist * Math.sin(r), z: PLACES.mast.z - dist * Math.cos(r) }; };
  return f({ lighthouse: f({ ...at(m.tower.az, 90), top: DECK_Y + 17.6, head: DECK_Y + 16.95 }), steeple: f({ ...at(m.cock.az, 80), top: DECK_Y + 16.4 }) });
})();

/**
 * The town's far stores round the harbour, in dock metres ([x, z, w, d, h, ridge, rot]): a ragged line west behind the
 * Spouter-Inn and one across the water to the east, out past where the dock's own fog closes (it draws none of them). The
 * yard sees them over its north and south fences; nothing of them stands on the quay, the pier or the yard.
 */
export const TOWN = f([
  [-44, -14, 9, 14, 10, 3.5, 0.2], [-53, 2, 8, 12, 12, 3, 0.1], [-46, 17, 10, 14, 9, 4, -0.2], [-58, -28, 8, 12, 11, 3.2, 0.3],
  [44, -22, 9, 14, 11, 3.4, -0.3], [52, -6, 8, 12, 9, 3.6, -0.1], [47, 9, 10, 14, 12, 3, 0.2], [57, -34, 7, 10, 10, 3, 0.4],
].map(f));
