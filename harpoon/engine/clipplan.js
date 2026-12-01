// The clippings round (the owner, 2026-11-30: "the newspaper clippings are not visible, the user shoudl have a visula clue
// there is something to read"). Pure data and pure maths, no three: where each of the four clippings (dockmap.js CLIPPINGS)
// is drawn and how it is mounted, the paper's own mesh (its unread and read shapes), and the unread cue's clock.
// engine/clippings.js draws from here; tests/clippings.test.js reads the same numbers.
//
// Each clipping is a sheet in its own frame: `c` its middle (world metres), `u` its right and `v` its up (unit vectors in the
// world, the paper's face looks along u x v), `w` by `h` its size. The mounts, 1850s waterfront:
//   clipping1  pasted on the Spouter-Inn's quay face between the door and the north window, among two older bills (the poster wall);
//   clipping2  tucked into the frame of a small ship print on the tavern's north wall, over the two tables there;
//   clipping3  lying on the bar's top at its west end, under the spike's lantern;
//   clipping4  tacked to the bar's panelled front at its east end, east of the lay tickets (the end nearest the door).
// Each has one corner lifted (its paste or tack failing). Read, it turns on its tack (or on the bar) and goes dimmer.

const X = [1, 0, 0]; const Y = [0, 1, 0]; const Z = [0, 0, 1];
const neg = (a) => a.map((q) => -q);
/** A direction in the north wall's plane (x, y), `deg` up from +x. */
const tilt = (deg) => { const r = (deg * Math.PI) / 180; return [Math.cos(r), Math.sin(r), 0]; };
/** A sheet lying face up, its head (v) toward the bar's back from the west (+x, turned `deg` toward +z) and its right (u) toward +z: u x v is +y. */
const flatU = (deg) => { const r = (deg * Math.PI) / 180; return [-Math.sin(r), 0, Math.cos(r)]; };
const flatV = (deg) => { const r = (deg * Math.PI) / 180; return [Math.cos(r), 0, Math.sin(r)]; };

/** The unread cue (the owner, 21:22: "there is no clue"; it was 4 m, now from where each is first seen: the quay before the inn, the tavern's doorway): within `near` metres (level distance) and not yet read, the paper's own wash rises and falls once every `period` seconds (a sine); it eases in and out over `ease` seconds. `wash` is the constant share every surface here carries; at the pulse's top the paper carries wash + amp (0.34, the house cap). Read, the paper's colour falls to `dim` of itself and it turns through `turnDeg` over `readEase` seconds. Under reduced flash the pulse holds at its middle (a steady lift, no motion). */
export const CUE = Object.freeze({ near: 12, period: 1.8, ease: 0.5, wash: 0.2, amp: 0.14, dim: 0.5, readEase: 0.6 });

/** The four clippings as drawn. `tile` is the newsprint tile in the atlas; `picture` a woodcut block on it (or null); `corner` the lifted corner ([+1 or -1 along u, +1 or -1 along v]); `lift` how far it stands off at its tip; `pivot` where it turns when read (in the sheet's u, v metres); `turnDeg` how far. */
export const CLIP_PLAN = Object.freeze([
  Object.freeze({ key: 'clipping1', zone: 'quay', mount: 'poster', c: Object.freeze([-15.985, 1.42, 0.36]), u: neg(Z), v: Y, w: 0.32, h: 0.46, tile: 0, picture: 'ship', corner: Object.freeze([1, -1]), lift: 0.035, pivot: Object.freeze([0, 0.2]), turnDeg: -11 }),
  Object.freeze({ key: 'clipping2', zone: 'tavern', mount: 'frame', c: Object.freeze([-23.86, 1.42, -5.972]), u: tilt(8), v: tilt(98), w: 0.3, h: 0.42, tile: 1, picture: null, corner: Object.freeze([1, 1]), lift: 0.03, pivot: Object.freeze([-0.11, 0.14]), turnDeg: 10 }),
  Object.freeze({ key: 'clipping3', zone: 'tavern', mount: 'bar', c: Object.freeze([-21.32, 1.112, 2.68]), u: flatU(15), v: flatV(15), w: 0.32, h: 0.44, tile: 2, picture: 'whale', corner: Object.freeze([1, 1]), lift: 0.03, pivot: Object.freeze([0, 0]), turnDeg: 28 }),
  Object.freeze({ key: 'clipping4', zone: 'tavern', mount: 'barFront', c: Object.freeze([-18.75, 0.76, 2.284]), u: neg(X), v: Y, w: 0.3, h: 0.4, tile: 3, picture: null, corner: Object.freeze([1, 1]), lift: 0.02, pivot: Object.freeze([0, 0.17]), turnDeg: 12 }),
]);

/** The two older bills on the poster wall (the inn's quay face, x -16), round clipping1: a sailing bill under the window and a narrow notice over the clipping. Each { c, w, h, tile } on the face (u -z, v up). */
export const BILLS = Object.freeze([
  Object.freeze({ c: Object.freeze([-15.992, 0.98, -0.3]), w: 0.44, h: 0.56, tile: 4 }),
  Object.freeze({ c: Object.freeze([-15.992, 2.0, 0.36]), w: 0.36, h: 0.46, tile: 5 }),
]);

/** The ship print on the tavern's north wall that clipping2 is tucked into: its frame's middle (on the wall, z -6), size and moulding width. */
export const PRINT = Object.freeze({ c: Object.freeze([-24.1, 1.5, -5.99]), w: 0.5, h: 0.4, rail: 0.03, depth: 0.022, tile: 6 });

/** The atlas: `cols` by `rows` tiles; tile i's rect in uv (u0, v0, u1, v1). Tile 7 is plain white (the frame and the tacks, coloured by their vertices). */
export const ATLAS = Object.freeze({ cols: 4, rows: 2 });
export function tileUV(i) { const cx = i % ATLAS.cols; const cy = Math.floor(i / ATLAS.cols); return [cx / ATLAS.cols, 1 - (cy + 1) / ATLAS.rows, (cx + 1) / ATLAS.cols, 1 - cy / ATLAS.rows]; }

const add = (a, b, k = 1) => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/** The sheet's normal: out of its face (u x v). */
export function faceOf(p) { return norm(cross(p.u, p.v)); }

/**
 * One sheet's mesh as plain arrays, `su` by `sv` cells: position (unread), readPos (read: turned about its pivot and its lift
 * eased back), normal, uv (into its tile), and the index. The lifted corner rises as the square of how far into the corner a
 * point is, so the sheet is flat where it is pasted and curls only at the corner. Read, the whole sheet turns `turnDeg` in its
 * own plane about the pivot and the corner lies half as high.
 */
export function sheetMesh(p, su = 6, sv = 8, tile = p.tile) {
  const n = faceOf(p); const [u0, v0, u1, v1] = tileUV(tile);
  const pos = []; const readPos = []; const nor = []; const uv = []; const idx = [];
  const tr = ((p.turnDeg || 0) * Math.PI) / 180; const cs = Math.cos(tr); const sn = Math.sin(tr); const pv = p.pivot || [0, 0];
  const corner = p.corner || [1, -1]; const lift = p.lift || 0;
  for (let j = 0; j <= sv; j++) {
    for (let i = 0; i <= su; i++) {
      const a = i / su; const b = j / sv; const lu = (a - 0.5) * p.w; const lv = (b - 0.5) * p.h;
      const ku = corner[0] > 0 ? a : 1 - a; const kv = corner[1] > 0 ? b : 1 - b; const k = Math.max(0, ku + kv - 1.25) / 0.75; // 0 outside the corner, 1 at its tip
      const off = 0.0015 + lift * k * k;
      pos.push(...add(add(add(p.c, p.u, lu), p.v, lv), n, off));
      const ru = pv[0] + (lu - pv[0]) * cs - (lv - pv[1]) * sn; const rv = pv[1] + (lu - pv[0]) * sn + (lv - pv[1]) * cs;
      readPos.push(...add(add(add(p.c, p.u, ru), p.v, rv), n, 0.0015 + lift * 0.5 * k * k));
      nor.push(...n);
      uv.push(u0 + (u1 - u0) * a, v0 + (v1 - v0) * b);
    }
  }
  for (let j = 0; j < sv; j++) for (let i = 0; i < su; i++) { const q = j * (su + 1) + i; idx.push(q, q + 1, q + su + 2, q, q + su + 2, q + su + 1); }
  return { pos, readPos, nor, uv, idx };
}

/** A sheet's drawn middle: the mean of its unread vertices (what the tests hold against the logic's point). */
export function drawnMiddle(p) {
  const { pos } = sheetMesh(p); let x = 0; let y = 0; let z = 0; const m = pos.length / 3;
  for (let i = 0; i < pos.length; i += 3) { x += pos[i]; y += pos[i + 1]; z += pos[i + 2]; }
  return [x / m, y / m, z / m];
}

/** The cue's state, one per run: each clipping's cue (0 to 1) and read (0 to 1), and the clock. */
export function createCues() { return { t: 0, cue: CLIP_PLAN.map(() => 0), read: CLIP_PLAN.map(() => 0), pulse: 0.5 }; }

/** Is clipping i's cue wanted now: not read, and the warden within CUE.near of it (level distance)? */
export function cueWanted(sim, i) {
  const p = CLIP_PLAN[i]; const pl = sim && sim.player; const w = sim && sim.waves;
  if (!pl || pl.dead || !w || !w.proofs) return false;
  if (w.proofs.clippings.includes(p.key)) return false;
  return Math.hypot(pl.x - p.c[0], pl.z - p.c[2]) <= CUE.near;
}

/** `v` moved toward `to` by at most `step`, never past it. */
const toward = (v, to, step) => (v < to ? Math.min(to, v + step) : Math.max(to, v - step));

/** Steps the cues by dt seconds: each eases toward wanted (in CUE.ease) and toward read (in CUE.readEase); the pulse is 0.5 + 0.5 sin(2 pi t / period), held at 0.5 under reduced flash. Returns the state. */
export function stepCues(s, sim, dt, reducedFlash = false) {
  dt = Math.max(0, Math.min(0.1, dt || 0)); s.t += dt;
  const read = (sim && sim.waves && sim.waves.proofs && sim.waves.proofs.clippings) || [];
  CLIP_PLAN.forEach((p, i) => {
    const want = cueWanted(sim, i) ? 1 : 0;
    s.cue[i] = toward(s.cue[i], want, dt / CUE.ease);
    if (read.includes(p.key)) s.cue[i] = Math.min(s.cue[i], 0); // read: off at once
    const r = read.includes(p.key) ? 1 : 0;
    s.read[i] = toward(s.read[i], r, dt / CUE.readEase);
  });
  s.pulse = reducedFlash ? 0.5 : 0.5 + 0.5 * Math.sin((2 * Math.PI * s.t) / CUE.period);
  return s;
}

/** The wash paper i carries now: the constant wash plus the cue's share of the pulse (never above wash + amp, 0.34). */
export function washOf(s, i) { return CUE.wash + CUE.amp * s.cue[i] * s.pulse; }
