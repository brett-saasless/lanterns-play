// The maze's natural shapes (logic/naturalform.js, engine/naturalkit.js, engine/mazenatural.js): which level of
// detail each tree, bush and hedge block is drawn at, and the seeds that make each one its own. Behind the maze
// wood's switch (window.__mazeWood: logic/mazewood.js), for every band. Pure: no DOM, no three.js, no Math.random.
//
// LOD (per tier): a piece is near (the full natural shape) within `near` metres of the eye, mid (simpler, still
// rounded) within `mid`, and far (the cheapest rounded form) beyond. Distance is along the ground, from the eye to
// the piece's centre less its own reach (a big tree turns near sooner). No popping: hysteresis, so a piece that has
// stepped in only steps back out `hyst` metres past the line it came in by (a walker crossing a line back and forth
// does not flicker the piece), and the lines fall behind the hedges' own height for most of the maze.

import { MAZE } from './courtmap.js';

const f = (o) => {
  Object.values(o).forEach((v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) f(v); });
  return Object.freeze(o);
};

/** The LOD lines per tier (metres): near, mid, and the hysteresis. */
export const MAZE_LOD = f({
  desktop: { near: 16, mid: 36, hyst: 3 },
  phone: { near: 11, mid: 26, hyst: 2.5 },
});

/** Each kind's lines as a share of the tier's: a bush is small (its detail tells only close to), and there are many. */
export const KIND_SCALE = f({ clip: 1, wild: 0.72, oak: 1, beech: 1, holly: 1, hawthorn: 1 });
/**
 * The view: a piece wholly outside the camera's view (its half-width plus VIEW_MARGIN radians round the view's
 * edge, and farther than VIEW_NEAR metres) is drawn at its far level (still casting its shadow into view). The
 * margin is far more than a frame's turn, and the view is checked again each time it turns VIEW_TURN radians.
 */
export const VIEW_MARGIN = 0.45;
export const VIEW_NEAR = 4;
export const VIEW_TURN = 0.08;
/** True when a piece at (dx, dz) from the eye, reaching r, may be seen by a camera facing (fx, fz) (unit) with half-width half (radians). */
export function inView(dx, dz, r, fx, fz, half) {
  const d = Math.hypot(dx, dz);
  if (d <= r + VIEW_NEAR) return true;
  const c = (dx * fx + dz * fz) / d;
  const a = Math.acos(Math.max(-1, Math.min(1, c)));
  return a <= half + VIEW_MARGIN + Math.asin(Math.min(1, r / d));
}

/** A level (0 near, 1 mid, 2 far) for distance d, given the level it had (-1: none yet). */
export function lodStep(prev, d, t) {
  const edges = [t.near, t.mid];
  if (!(prev >= 0 && prev <= 2)) return d <= edges[0] ? 0 : d <= edges[1] ? 1 : 2;
  let lv = prev;
  while (lv < 2 && d > edges[lv] + t.hyst) lv += 1; // out: only past the line plus the hysteresis
  while (lv > 0 && d <= edges[lv - 1]) lv -= 1; // in: at the line
  return lv;
}

/** A piece's seed from where it stands (centimetres, hashed): the same place, the same seed, on every load. */
export function seedAt(x, z, salt = 0) {
  let h = Math.imul(Math.round(x * 100) | 0, 0x9e3779b1) ^ Math.imul(Math.round(z * 100) | 0, 0x85ebca6b) ^ Math.imul(salt | 0, 0xc2b2ae35);
  h = Math.imul(h ^ (h >>> 16), 0x7feb352d);
  h = Math.imul(h ^ (h >>> 15), 0x846ca68b);
  return (h ^ (h >>> 16)) >>> 0;
}
/** Which of n lobe layouts a piece at (x, z) gets. */
export const variantAt = (x, z, n, salt = 0) => seedAt(x, z, salt) % n;
/** A piece's lean (radians about x and about z, each within +-max), from its seed. */
export function leanAt(x, z, max) {
  const s = seedAt(x, z, 77);
  return [((s & 0xffff) / 0xffff - 0.5) * 2 * max, (((s >>> 16) & 0xffff) / 0xffff - 0.5) * 2 * max];
}

/** How far each kind leans at most (radians): the trees a little, the bushes less, the clipped hedge not at all. */
export const LEAN = f({ tree: 0.07, bush: 0.05, clip: 0 });
/** How many lobe layouts each kind has near and mid (far has one). */
export const VARIANTS = 2;

/** The foreground (the brief: visible within about 20 m of the corridors): the maze's own rectangle and 20 m round it. */
export const FOREGROUND = 20;
export function foreground(x, z) {
  const x0 = MAZE.x0; const x1 = MAZE.x0 + MAZE.cols * MAZE.cell;
  const z1 = MAZE.z0; const z0 = MAZE.z0 - MAZE.rows * MAZE.cell;
  const dx = Math.max(x0 - x, 0, x - x1); const dz = Math.max(z0 - z, 0, z - z1);
  return Math.hypot(dx, dz) <= FOREGROUND;
}

/**
 * Which natural kind each of forest.js's lists becomes: the clipped block a rounded yew-and-box hedge block, the
 * wild bush a lumpy hawthorn or yew mound, the Victorian trees (a stem and a ball, a cone, two balls) oaks, hollies
 * and beeches (tall) or hawthorns (the walls' small trees, under TALL metres). The bare trees (hauntedTree: a
 * wandering trunk, forked limbs) already read as trees and are kept.
 */
export const TALL = 8.5;
export function kindOf(list, k, h) {
  if (list === 'clip') return 'clip';
  if (list === 'wild') return 'wild';
  if (list === 'vict') {
    if (k === 1) return 'holly';
    if (h < TALL) return 'hawthorn';
    return k === 0 ? 'oak' : 'beech';
  }
  return null;
}
export const KINDS = f(['clip', 'wild', 'oak', 'beech', 'holly', 'hawthorn']);
