// post-merge (the owner, 2026-11-30 about 23:35 PST): "ned and qeequeg shoudl ocom on board the ship when the user does - but
// never get off the ship - they will be part of the ongoing story", and "all characters are solid and should follow collision
// rules". Pure: where the dock's people stand as solids (castBoxes), how a walking one moves against the dock's solids
// (stepMover: the kit's moveCircle, never through a wall, a rail, a prop, another man or the warden), the way up the gangway
// (gangwayRoute), and the two deck stations Ned and Queequeg keep once aboard (CREW_STATIONS). Collision through
// logic/solidkit.js (footBox) and logic/collide.js (moveCircle, the warden's own slide) only.

import { footBox } from './solidkit.js';
import { moveCircle } from './collide.js';
import { PLACES, GANGWAY, DECK, DECK_Y, POOP_Y, zoneAt } from './dockmap.js';

/** A standing man's footprint (the chandler's, the barkeep's, the fiddler's: dockmap.js): 0.3 m about him, 1.8 m high. */
export const MAN_FOOT = Object.freeze({ r: 0.3, h: 1.8 });
/** How fast the crew walk aboard (m/s): a brisk walk, slower than Queequeg's 3.2 following pace, so the climb reads (about 15 s from the pier's end to the deck). */
export const CREW_SPEED = 2.2;
/** The collision radius a walking man keeps (the warden's own, cfg.player.radius 0.4, less a little so he fits the gangway's 1.2 m). */
export const MOVER_R = 0.32;
/** Seconds a walking man stands held short of a waypoint before he takes the next one instead. */
export const STUCK_S = 0.8;

/**
 * Their stations once aboard, on the main deck (DECK_Y), clear of every interaction by a metre and more past its reach
 * (tests/crew.test.js): Ned by the mainmast's port side, a little forward of the gangway's head, facing the mast; Queequeg
 * at the starboard bow rail, aft of the forecastle's break, facing out over the bow.
 */
export const CREW_STATIONS = Object.freeze({
  ned: Object.freeze({ x: 5.2, z: -17.5, yaw: Math.atan2(-(9 - 5.2), -(-15 + 17.5)) }),
  queequeg: Object.freeze({ x: 12.8, z: -27.0, yaw: 0 }),
});

/** The way up: the gangway's foot on the quay, its head, and the deck inside the port (GANGWAY's plank, x 2.4 to 3.6). */
export const GANGWAY_WAY = Object.freeze([
  Object.freeze({ x: 3.0, z: -1.6 }), Object.freeze({ x: 3.0, z: -9.3 }), Object.freeze({ x: 4.7, z: -9.3 }),
]);

/** True when (x, z, y) stands aboard: on the Pequod's plan (zoneAt 'deck') and at her deck's height or over it. */
export function aboard(x, z, y = DECK_Y) {
  return zoneAt(x, z) === 'deck' && y >= DECK_Y - 0.5;
}
/** True when (x, z) is on the gangway's plank. */
export function onGangway(x, z) {
  const r = GANGWAY.rect; return x >= r.minX - 0.1 && x <= r.maxX + 0.1 && z >= r.minZ - 0.2 && z <= r.maxZ + 0.2;
}

/** The waypoints from a man ashore (or on the gangway) to a station aboard: what is left of the gangway's way, then the station. */
export function gangwayRoute(from, station) {
  const out = [];
  if (!aboard(from.x, from.z)) {
    let k = 0;
    if (onGangway(from.x, from.z)) k = from.z < -9.0 ? 2 : 1; // already on the plank: on up
    else if (from.z < -2) out.push({ x: Math.min(1.0, Math.max(-1.5, from.x)), z: -1.6 }); // off the pier's end onto the quay first (its rail stands between the pier and the gangway), south of Elijah's spot
    for (; k < GANGWAY_WAY.length; k++) out.push({ ...GANGWAY_WAY[k] });
  }
  out.push({ x: station.x, z: station.z });
  return out;
}

/** A fresh walker aboard-bound from `at`: { x, z, yaw, route, speed, state: 'walk' | 'wait' | 'station' }. */
export function createCrewman(at, station, yaw = 0) {
  return { x: at.x, z: at.z, yaw, route: gangwayRoute(at, station), speed: 0, state: 'walk', station: { ...station } };
}

/**
 * One frame of a crewman on his way (or at his station): toward his next waypoint at CREW_SPEED, through moveCircle against
 * `boxes` (the dock's solids, the other people's footprints and the warden's), so he slides along what is in his way and
 * never passes through it. He waits, not walks, while the warden is on the gangway's plank and he is at or on it, so he never
 * crowds or traps him there. Returns the crewman.
 */
export function stepCrewman(c, player, boxes, dt, half = 60) {
  c.speed = 0;
  if (!c.route.length) { c.state = 'station'; turnToward(c, c.station.yaw, dt); return c; }
  const next = c.route[0];
  const wardenOnPlank = player && onGangway(player.x, player.z);
  const goingOnPlank = onGangway(next.x, next.z) || onGangway(c.x, c.z);
  if (wardenOnPlank && goingOnPlank) { c.state = 'wait'; return c; }
  c.state = 'walk';
  const dx = next.x - c.x; const dz = next.z - c.z; const d = Math.hypot(dx, dz);
  if (d < 0.15) { c.route.shift(); return c; }
  const step = Math.min(d, CREW_SPEED * dt);
  const x0 = c.x; const z0 = c.z;
  moveCircle(c, { x: (dx / d) * step, z: (dz / d) * step }, MOVER_R, boxes, half);
  const moved = Math.hypot(c.x - x0, c.z - z0);
  c.speed = dt > 0 ? moved / dt : 0;
  // held short of a waypoint by someone standing on it (the warden, most often): after STUCK_S he takes the next one, so he goes round, never through
  c.stuck = moved < step * 0.2 ? (c.stuck || 0) + dt : 0;
  if (c.stuck > STUCK_S && d < 1.5 && c.route.length > 1) { c.route.shift(); c.stuck = 0; }
  if (moved > 1e-4) c.yaw = Math.atan2(-(c.x - x0), -(c.z - z0));
  return c;
}

function turnToward(c, yaw, dt) {
  let off = yaw - c.yaw; off = Math.atan2(Math.sin(off), Math.cos(off));
  c.yaw += Math.max(-3 * dt, Math.min(3 * dt, off));
}

/**
 * The dock's people as solids, each a solidkit footBox of MAN_FOOT where he stands this step: Elijah at the gangway's foot,
 * Ned (at his stand, or where he walks once aboard-bound), Queequeg (where he waits, or the mate where he walks), Peleg on
 * the poop at his seat (his box stands on the poop's deck: minY POOP_Y, so only the poop's level meets it). The chandler,
 * the barkeep, the fiddler and the inn's furniture are cfg.boxes' own already (dockmap.js dockProps). `except` leaves one out
 * (a mover is not stopped by his own box).
 */
export function castBoxes(w, except = null) {
  const out = [];
  const man = (id, x, z, extra = {}) => { if (id !== except) out.push(footBox(x, z, MAN_FOOT, 0, 'person', { id, ...extra })); };
  man('elijah', PLACES.gangwayFoot.x, PLACES.gangwayFoot.z);
  const ned = w && w.crew && w.crew.ned; man('ned', ned ? ned.x : PLACES.nedStand.x, ned ? ned.z : PLACES.nedStand.z);
  const q = w && w.crew && w.crew.queequeg ? w.crew.queequeg : w && w.mate ? w.mate : PLACES.queequegWait; man('queequeg', q.x, q.z);
  const peleg = footBox(PLACES.pelegSeat.x, PLACES.pelegSeat.z, MAN_FOOT, 0, 'person', { id: 'peleg' });
  if (except !== 'peleg') out.push({ ...peleg, minY: POOP_Y, maxY: POOP_Y + MAN_FOOT.h, poopOnly: true });
  return out;
}

/** The warden as a box for a mover to keep off (his own radius about him). */
export function wardenBox(player, r = 0.4) {
  return footBox(player.x, player.z, { r, h: 1.8 }, 0, 'warden', { id: 'warden' });
}

export { DECK };
