// Every character is solid (the owner, 2026-11-30: "all characters are solid and should follow collision rules"). The
// warden cannot walk through anyone on the yard, in the cave, in the Rose Court (the maze and the Rabbit's trail), on
// the walk from the gate, on the road or in the castle. The dock's own cast is the dock's (dock.js, dockmap.js): this
// file gives it nothing.
//
// Each standing character is one round body box made by the one collision kit (solidkit.js footBox, carrying
// `round: true` and its radius as keepmap.js pieceCollider does, so collide.js meets it as a circle and the warden
// slides round it), sized from the creature's own radius in its room's cfg (plus the gap separate() keeps, below), at its feet's height. The boxes are made
// fresh from where each one stands, every step, so a moving character's box follows it. They are put in front of the
// room's walls in the list the warden moves against (sim.js movePlayer, climb.js climbMove): the walls are met last,
// so a body never puts the warden into stone.
//
// These boxes are for the warden's feet only. They are never added to sim.boxes, so shots, bolts, stakes, pins,
// globs, garlic and the halberd see the characters exactly as before (hitscan.js meets creatures by their hit
// zones), and the movers' own collision (enemy.js blockersFor) is unchanged: each mover already keeps to the walls,
// and enemy.js separate keeps every one off the others and off the warden.
//
// Who has no box (see CAST_RULES below and the round's report):
//   - a flyer while it is off the ground: the Cheshire Bat (always: it drifts and swoops at a height), a Lurch in its
//     leap (e.state 'leap', or e.y above the ground);
//   - anyone hidden, dead or come apart: a slain creature leaves sim.enemies at once; the wife while she is in her
//     canvas, coming out of it, driven off or away (only when she stands free does she have a body); a suit come apart
//     (e.anchored) is its heap, whose pieces the warden shoves one by one (armourheap.js, as the owner approved it).
// Pure: no state is kept, no randomness.

import { footBox } from './solidkit.js';
import { SEPARATE_DY } from './climb.js';

/** Box kind of a character's body (never in sim.boxes; only the warden's move reads it). */
export const BODY_KIND = 'body';

/** Height of a body box when the creature's config gives none: the warden's own height, near enough. */
const BODY_H = 1.8;

/** Types that fly: never a ground body (the Rose Court's Cheshire Bat hangs and swoops in the air). */
export const FLYERS = Object.freeze(['bat']);

/** True when the wife stands free on the floor (sentries.js stepWife): out, in her tell or striking, or coming at him. */
function wifeStands(e) {
  return !e.hidden && (e.state === 'out' || e.state === 'tell' || e.state === 'strike' || e.state === 'return' || e.state === 'cool');
}

/** True when creature e has a body the warden meets now (castBoxes then keeps the ones near his own height). */
export function hasBody(e) {
  if (!e || e.dead || e.hidden || e.gone) return false;
  if (FLYERS.includes(e.type)) return false;
  if (e.anchored) return false; // a suit come apart: its heap's pieces are shoved one by one (armourheap.js)
  if (e.state === 'leap' || e.air) return false; // in the air: a Lurch's pounce, a yard creature dropping off a crate
  if (e.type === 'wife') return wifeStands(e);
  return true;
}

/**
 * The gap enemy.js separate() keeps between a creature it pushes and the warden (its `cfg.player.radius + 0.35`).
 * Such a creature's body stands that much wider, so the warden stops where separate() already holds it: he meets it
 * and cannot shove it along (separate would push it on each frame he leaned in). A figure separate() never pushes
 * (friendly, the phantom wife, a suit come apart) is its own radius. tests/solidcast.test.js reads enemy.js for it.
 */
export const SEPARATE_GAP = 0.35;

/** True for a creature enemy.js separate() pushes off the warden (and so keeps SEPARATE_GAP from him). */
const keptOff = (e) => !e.friendly && !e.phantom && !e.anchored;

/** One body box for creature e (radius from its room's cfg), at its feet: { kind: 'body', round, r, id, minY, maxY }. */
export function bodyBox(e, cfg) {
  const c = (cfg && cfg[e.type]) || {};
  const r = (c.radius || 0.4) + (keptOff(e) ? SEPARATE_GAP + 1e-3 : 0);
  const h = c.hitY ? Math.max(1, c.hitY * 1.6) : BODY_H;
  const y = Number.isFinite(e.y) ? e.y : 0;
  const box = footBox(e.x, e.z, { r, h }, 0, BODY_KIND, { round: true, r, id: e.id, enemy: e.type });
  box.minY = y;
  box.maxY = y + h;
  return box;
}

/**
 * The bodies the warden meets this step: every creature of the room with a body (hasBody) whose feet are within
 * reach of his own height (a creature on a crate top above him, or in the pit below, is not in his way; the yard's
 * rule for movers on different levels, climb.js SEPARATE_DY). The dock gets none (its own cast is dock.js's).
 */
export function castBoxes(sim, band = SEPARATE_DY) {
  const { cfg, player: pl } = sim;
  if (!cfg || cfg.encounter === 'dock') return [];
  const out = [];
  for (const e of sim.enemies) {
    if (!hasBody(e)) continue;
    const y = Number.isFinite(e.y) ? e.y : 0;
    if (Math.abs(y - pl.y) > band) continue;
    out.push(bodyBox(e, cfg));
  }
  return out;
}

/** The list the warden moves against: the bodies first, then the room's own boxes (met last, so stone wins). */
export function withCast(sim, boxes) {
  const cast = castBoxes(sim);
  return cast.length ? cast.concat(boxes) : boxes;
}
