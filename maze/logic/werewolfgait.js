// The werewolf-beefeater's skeleton and his run (docs/werewolf-run/design.md; the owner, 2026-11-29:
// "his running gait is very stiff. he needs joints; hips, knees, shoulders, elbows, andkles and
// wrists as well as a flexible spine to make teh run more realistic").
//
// Pure: numbers in, numbers out, no three.js, no allocation after the first call. The engine
// (roadcreature.js) builds a THREE.Skeleton from BONES and copies gaitAt's angles onto it every frame.
//
// The body frame is the sculpt's: unscaled (the rig scales it by SIZE), feet at y 0, front -Z, up +Y,
// his right +X. Every bone's rest rotation is identity, so a rest position is a point. Euler order
// 'YXZ' (three.js meaning: R = Ry * Rx * Rz) on every bone. On a bone that points down (every limb
// bone) x > 0 swings its lower end forward; on one that points up (pelvis, spine, neck, head) x < 0
// curls it forward.
//
// Re-proportioned to the owner's reference (docs/werewolf-run/design-v2.md: about 7.5 heads, long
// muscled legs, arms a little longer than a man's) and run as a two-legged predator sprint: the legs
// alternate half a cycle apart, the arms pump with the claws out (keyed), no forepaw touches down.
// (v1 was a half-bound.) Its phase is distance: p = frac(s / STRIDE), s the metres run. Every paw is driven by a
// target in the rig's frame: while planted it moves back exactly as fast as he moves forward (1 m of
// rig frame per SIZE metres run), so a planted paw is fixed to the ground and never skates, at any
// speed; in the air it arcs forward. The trunk is solved from the head backwards: the head joint
// follows its own small path, the spine and the hips hang behind it, so the head is the still point.

import { CUTAWAY } from './cutaway.js';

export const SIZE = 1.15; // a head taller than a man, were it to stand
export const RUN_LEAN = 0.12; // radians forward at the lope
export const STRIDE = CUTAWAY.run.stride; // metres a stride (the design's D4: 3.9)
const LB = STRIDE / SIZE; // a stride in body units

const f = (o) => { Object.values(o).forEach((v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) f(v); }); return Object.freeze(o); };
const clamp = (k, a = 0, b = 1) => Math.max(a, Math.min(b, k));
const smooth = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
const TAU = Math.PI * 2;

// ---- the skeleton (design section 1) -------------------------------------------------------------

const B = (name, parent, at) => ({ name, parent, at });
const LIST = [
  B('pelvis', null, [0, 1.46, 0.0]),
  B('spine1', 'pelvis', [0, 1.62, -0.04]),
  B('spine2', 'spine1', [0, 1.87, -0.15]),
  B('spine3', 'spine2', [0, 2.1, -0.32]),
  B('neck', 'spine3', [0, 2.25, -0.5]),
  B('head', 'neck', [0, 2.34, -0.62]),
  B('clavicleL', 'spine3', [-0.2, 2.16, -0.42]), B('clavicleR', 'spine3', [0.2, 2.16, -0.42]),
  B('upperarmL', 'clavicleL', [-0.48, 2.15, -0.44]), B('upperarmR', 'clavicleR', [0.48, 2.15, -0.44]),
  B('forearmL', 'upperarmL', [-0.53, 1.625, -0.41]), B('forearmR', 'upperarmR', [0.53, 1.625, -0.41]),
  B('pawL', 'forearmL', [-0.56, 1.16, -0.45]), B('pawR', 'forearmR', [0.56, 1.16, -0.45]),
  B('thighL', 'pelvis', [-0.2, 1.5, -0.02]), B('thighR', 'pelvis', [0.2, 1.5, -0.02]),
  B('shinL', 'thighL', [-0.21, 0.905, -0.09]), B('shinR', 'thighR', [0.21, 0.905, -0.09]),
  B('hockL', 'shinL', [-0.22, 0.41, -0.01]), B('hockR', 'shinR', [0.22, 0.41, -0.01]),
  B('hindpawL', 'hockL', [-0.225, 0.1, -0.05]), B('hindpawR', 'hockR', [0.225, 0.1, -0.05]),
];
/** The 22 bones: { name, parent (index, -1 for the pelvis), at: [x, y, z] (rest, body units) }, parents first. */
export const BONES = f(LIST.map((b) => ({ name: b.name, parent: b.parent ? LIST.findIndex((q) => q.name === b.parent) : -1, at: b.at.slice() })));
const N = BONES.length;
const I = Object.fromEntries(BONES.map((b, i) => [b.name, i]));

// joint limits, radians, on each bone's own Euler angles (an axis not listed is locked at 0)
const lim = (x, y = 0, z = 0) => ({ x, y: y ? [-y, y] : [0, 0], z: z ? [-z, z] : [0, 0] });
const PAIR = {
  clavicle: lim([0, 0], 0.3, 0.2), upperarm: lim([-1.3, 1.2], 0.3, 0.35), forearm: lim([0.1, 2.2]), paw: lim([-1.2, 1.2]),
  thigh: lim([-0.6, 1.2], 0.15, 0.2), shin: lim([-2.4, -0.1]), hock: lim([0.25, 2.55]), hindpaw: lim([-1.2, 1.2]),
};
/** { [bone]: { x: [min, max], y: [min, max], z: [min, max] } }: no knee or elbow ever bends backwards. */
export const LIMITS = f({
  pelvis: lim([-0.45, 0.25], 0.12, 0.08), spine1: lim([-0.3, 0.22], 0.08, 0.05), spine2: lim([-0.3, 0.18], 0.12, 0.05),
  spine3: lim([-0.22, 0.14], 0.14, 0.05), neck: lim([-0.3, 0.3], 0.35, 0.1), head: lim([-0.3, 0.4], 0.45, 0.1),
  ...Object.fromEntries(Object.entries(PAIR).flatMap(([k, v]) => [[k + 'L', v], [k + 'R', v]])),
});
const LIM = BONES.map((b) => LIMITS[b.name]);

/** The planted paws (the sprint is two-legged): the bone whose origin is planted, its window in phase. */
export const PAWS = f({
  hindL: { bone: 'hindpawL', window: [0.02, 0.22] }, hindR: { bone: 'hindpawR', window: [0.52, 0.72] },
});
const PAW_KEYS = ['hindL', 'hindR'];

// the hind paw targets (design v2 section 3): rig frame, body units; swing end slopes as shares of
// the planted ground speed (start, end): it trails on a moment, and strikes already moving back
const HIND = { x: 0.17, y: 0.1, zTd: -0.36, lift: 0.4, slope: [0.15, 0.3] };
// the toes in the air, relative to their planted value (k 0 lift-off to 1 touch-down)
const FLICK = { k: [0, 0.25, 0.55, 0.85, 1], hind: [0, -0.7, -0.2, 0.15, 0] };
// on a slope he runs this much lower per unit of slope (body units), so the trailing paw, now lower
// than the hips, still reaches the ground (the continuity run's uphill: 8 cm of reach kept to 18 %)
const SLOPE_SINK = 0.9;
// the stand on the bank (design v2 section 4): the trunk set upright to the hump, the neck and head
// thrust forward and low from it (the x sum stays +0.06, so the face's pitch is the close-up's)
const STAND = { pelvis: 0.24, spine1: -0.04, neck: -0.07, head: -0.07, paws: [[-0.22, 0.1, -0.18], [0.22, 0.1, -0.3]],
  upperarm: -0.08, roll: 0.1, forearm: 0.45, paw: -0.12 };

// ---- small matrix kit (column-major, as three.js Matrix4.elements) -------------------------------

/** o = T(t) * Ry(y) * Rx(x) * Rz(z) */
function compose(o, oi, tx, ty, tz, x, y, z) {
  const a = Math.cos(x); const b = Math.sin(x); const c = Math.cos(y); const d = Math.sin(y); const e = Math.cos(z); const ff = Math.sin(z);
  const ce = c * e; const cf = c * ff; const de = d * e; const df = d * ff;
  o[oi] = ce + df * b; o[oi + 4] = de * b - cf; o[oi + 8] = a * d;
  o[oi + 1] = a * ff; o[oi + 5] = a * e; o[oi + 9] = -b;
  o[oi + 2] = cf * b - de; o[oi + 6] = df + ce * b; o[oi + 10] = a * c;
  o[oi + 3] = 0; o[oi + 7] = 0; o[oi + 11] = 0;
  o[oi + 12] = tx; o[oi + 13] = ty; o[oi + 14] = tz; o[oi + 15] = 1;
}
const _t = new Float64Array(16);
/** o[oi] = A[ai] * B[bi] (o may alias neither) */
function mul(o, oi, A, ai, Bm, bi) {
  for (let col = 0; col < 4; col++) {
    for (let row = 0; row < 4; row++) {
      _t[col * 4 + row] = A[ai + row] * Bm[bi + col * 4] + A[ai + 4 + row] * Bm[bi + col * 4 + 1] + A[ai + 8 + row] * Bm[bi + col * 4 + 2] + A[ai + 12 + row] * Bm[bi + col * 4 + 3];
    }
  }
  for (let k = 0; k < 16; k++) o[oi + k] = _t[k];
}
const _l = new Float64Array(16);
/** bone i's matrix in the rig frame from its parent's (already in M) and its own angles. */
function boneMatrix(M, i, rot, root) {
  const b = BONES[i];
  if (b.parent < 0) { compose(M, 0, root[0], root[1], root[2], rot[0], rot[1], rot[2]); return; }
  const p = BONES[b.parent];
  compose(_l, 0, b.at[0] - p.at[0], b.at[1] - p.at[1], b.at[2] - p.at[2], rot[i * 3], rot[i * 3 + 1], rot[i * 3 + 2]);
  mul(M, i * 16, M, b.parent * 16, _l, 0);
}
/** a point at bone i's rest offset from its parent, through the parent's matrix: into v[0..2] */
function jointOf(M, i, v) {
  const b = BONES[i]; const p = BONES[b.parent]; const m = b.parent * 16;
  const x = b.at[0] - p.at[0]; const y = b.at[1] - p.at[1]; const z = b.at[2] - p.at[2];
  v[0] = M[m] * x + M[m + 4] * y + M[m + 8] * z + M[m + 12];
  v[1] = M[m + 1] * x + M[m + 5] * y + M[m + 9] * z + M[m + 13];
  v[2] = M[m + 2] * x + M[m + 6] * y + M[m + 10] * z + M[m + 14];
  return v;
}
/** a rig-frame vector into the frame of the matrix at M[m] (its transpose: rotations only) */
function intoFrame(M, m, x, y, z, v) {
  v[0] = M[m] * x + M[m + 1] * y + M[m + 2] * z;
  v[1] = M[m + 4] * x + M[m + 5] * y + M[m + 6] * z;
  v[2] = M[m + 8] * x + M[m + 9] * y + M[m + 10] * z;
  return v;
}
/** fk(pose, out) -> Float64Array(22 * 16): each bone's matrix in the rig frame (body units, unscaled). */
export function fk(pose, out = new Float64Array(N * 16)) {
  for (let i = 0; i < N; i++) boneMatrix(out, i, pose.rot, pose.root);
  return out;
}

/** toWorld(px, py, pz, rig, out): a rig-frame point to the world, rig { x, y, z, heading }. */
export function toWorld(px, py, pz, rig, out = [0, 0, 0]) {
  const c = Math.cos(rig.heading); const s = Math.sin(rig.heading);
  out[0] = rig.x + (px * c + pz * s) * SIZE;
  out[1] = rig.y + py * SIZE;
  out[2] = rig.z + (-px * s + pz * c) * SIZE;
  return out;
}

// ---- the limb solves --------------------------------------------------------------------------------

/**
 * Aims a chain whose tip sits at `a` (its root bone's own frame, at rest rotation) at `b` (the same
 * frame's parent axes): the root's Euler x and z (y held 0, as 'YXZ' gives R = Rx * Rz) so that
 * Rx(x) Rz(z) a is along b. Into rot at bone i. Both vectors the same length.
 */
function aim(rot, i, ax, ay, az, bx, by, bz) {
  // Rz first: bring a's x to b's x (Rx keeps x)
  const r = Math.hypot(ax, ay);
  const phi = Math.atan2(ay, ax);
  const k = clamp(bx / Math.max(1e-9, r), -1, 1);
  // two roots: acos(k) - phi and -acos(k) - phi; take the one nearer 0
  let z1 = Math.acos(k) - phi; let z2 = -Math.acos(k) - phi;
  z1 = Math.atan2(Math.sin(z1), Math.cos(z1)); z2 = Math.atan2(Math.sin(z2), Math.cos(z2));
  // inside the bone's roll limit, then the pitch for that roll: a swinging arm folded tight cannot
  // roll its splay away, so it points as near the target as its limit lets it (planted, it is exact)
  const zl = LIM[i].z;
  const z = clamp(Math.abs(z1) < Math.abs(z2) ? z1 : z2, zl[0], zl[1]);
  const cy = ax * Math.sin(z) + ay * Math.cos(z); const cz = az; // Rz(z) a, its y and z
  const x = Math.atan2(bz, by) - Math.atan2(cz, cy);
  rot[i * 3] = Math.atan2(Math.sin(x), Math.cos(x)); rot[i * 3 + 1] = 0; rot[i * 3 + 2] = z;
}

const _v = [0, 0, 0]; const _w = [0, 0, 0]; const _c = [0, 0, 0];
/** Rx(q) applied to (y, z): into _c[1], _c[2] */
const rx = (q, y, z) => { const c = Math.cos(q); const s = Math.sin(q); _c[1] = y * c - z * s; _c[2] = y * s + z * c; };

// the hind leg's pantograph: the paw joint in the thigh's frame for fold q (shin -q, hock q + 0.15)
function hindChain(side, q, out) {
  const t = BONES[I['thigh' + side]].at; const s = BONES[I['shin' + side]].at; const h = BONES[I['hock' + side]].at; const p = BONES[I['hindpaw' + side]].at;
  // the paw from the hock, through the hock's own fold, then the hock from the shin, through the shin's
  rx(q + 0.15, p[1] - h[1], p[2] - h[2]);
  let y = h[1] - s[1] + _c[1]; let z = h[2] - s[2] + _c[2];
  rx(-q, y, z);
  y = s[1] - t[1] + _c[1]; z = s[2] - t[2] + _c[2];
  out[0] = p[0] - t[0]; out[1] = y; out[2] = z;
  return out;
}
const reachHind = (side, q) => { hindChain(side, q, _w); return Math.hypot(_w[0], _w[1], _w[2]); };
const MAXR = { hind: reachHind('L', 0.1) };

/** bisection: the fold in [lo, hi] (reach falling with the fold) whose reach is d */
function fold(reach, side, lo, hi, d) {
  for (let n = 0; n < 30; n++) { const m = (lo + hi) / 2; if (reach(side, m) > d) lo = m; else hi = m; }
  return (lo + hi) / 2;
}

const _p = [0, 0, 0]; const _q = [0, 0, 0];
/** Solves leg `side` so its paw joint is at the rig-frame point (tx, ty, tz); returns the reach margin. */
function solveHind(M, rot, side, tx, ty, tz, flick) {
  const th = I['thigh' + side]; const sh = I['shin' + side]; const hk = I['hock' + side]; const pw = I['hindpaw' + side];
  jointOf(M, th, _p); // the hip
  intoFrame(M, 0, tx - _p[0], ty - _p[1], tz - _p[2], _q); // the pelvis's frame
  const d = Math.hypot(_q[0], _q[1], _q[2]);
  const margin = MAXR.hind - d;
  const dd = Math.min(d, MAXR.hind * 0.999);
  const q = fold(reachHind, side, 0.1, 2.4, dd);
  hindChain(side, q, _v);
  const k = dd / Math.max(1e-9, d);
  aim(rot, th, _v[0], _v[1], _v[2], _q[0] * k, _q[1] * k, _q[2] * k);
  rot[sh * 3] = -q; rot[hk * 3] = q + 0.15;
  // the paw: sole flat on the ground (world pitch 0) when planted, plus its flick in the air
  rot[pw * 3] = -(rot[0] + rot[th * 3] - q + q + 0.15) + flick;
  return margin;
}
/** piecewise smoothstep through FLICK's keys */
function flickAt(k, vals) {
  const K = FLICK.k;
  for (let i = 0; i < K.length - 1; i++) {
    if (k <= K[i + 1]) return vals[i] + (vals[i + 1] - vals[i]) * smooth((k - K[i]) / (K[i + 1] - K[i]));
  }
  return vals[vals.length - 1];
}
/** cubic Hermite from a to b over k 0..1, both end slopes m */
const hermite2 = (a, b, m0, m1, k) => { const k2 = k * k; const k3 = k2 * k; return (2 * k3 - 3 * k2 + 1) * a + (k3 - 2 * k2 + k) * m0 + (-2 * k3 + 3 * k2) * b + (k3 - k2) * m1; };

/**
 * Paw `key`'s target at phase p: into T [x, y, z, flick]; returns its fraction through the planted
 * window, or -1 in the air.
 */
const T = [0, 0, 0, 0];
function pawTarget(key, p) {
  const P = PAWS[key]; const [a, b] = P.window; const len = b - a;
  const G = HIND; const sx = key.endsWith('L') ? -1 : 1;
  const zLift = G.zTd + len * LB;
  T[0] = sx * G.x;
  const into = ((p - a) % 1 + 1) % 1;
  if (into < len) {
    const w = into / len;
    T[1] = G.y; T[2] = G.zTd + w * len * LB; T[3] = 0;
    return w;
  }
  const k = (into - len) / (1 - len);
  const g0 = LB * (1 - len);
  T[2] = hermite2(zLift, G.zTd, G.slope[0] * g0, G.slope[1] * g0, k);
  T[1] = G.y + G.lift * Math.sin(Math.PI * k ** 0.8) ** 2; // the peak a little past the middle, as the knee comes through
  T[3] = flickAt(k, FLICK.hind);
  return -1;
}

// ---- the pose ---------------------------------------------------------------------------------------

const _M = new Float64Array(N * 16);
const _h = [0, 0, 0];
const ZERO3 = new Float64Array(3);

/** Clamps every angle to its limits. */
function clampAll(rot) {
  for (let i = 0; i < N; i++) {
    const L = LIM[i];
    rot[i * 3] = clamp(rot[i * 3], L.x[0], L.x[1]);
    rot[i * 3 + 1] = clamp(rot[i * 3 + 1], L.y[0], L.y[1]);
    rot[i * 3 + 2] = clamp(rot[i * 3 + 2], L.z[0], L.z[1]);
  }
}

/** Poses the trunk (pelvis to head, the clavicles) with the head joint at (hx, hy, hz): sets root, fills _M for those bones. */
function placeTrunk(rot, root, hx, hy, hz) {
  for (let i = 0; i <= I.head; i++) boneMatrix(_M, i, rot, ZERO3);
  jointOf(_M, I.head, _h);
  root[0] = hx - _h[0] + BONES[0].at[0] * 0; root[1] = hy - _h[1]; root[2] = hz - _h[2];
  for (let i = 0; i <= I.head; i++) boneMatrix(_M, i, rot, root);
  boneMatrix(_M, I.clavicleL, rot, root); boneMatrix(_M, I.clavicleR, rot, root);
}

/**
 * gaitAt(c, out): the whole pose for c = { pose: 'stand' | 'run', s (metres run), breathe (s),
 * turn (0..1), dir (+1 | -1), slope (run only: the ground's rise per metre along his heading, 0 level) }. Into out (reused): { rot: Float64Array(66) (bone i's Euler x, y, z
 * at 3i), root: Float64Array(3) (the pelvis's position, rig frame), planted: { hindL, hindR, foreR,
 * foreL } (fraction through the planted window, or -1 in the air), margin (smallest reach margin of a
 * planted limb, body units) }.
 */
export function gaitAt(c, out = {}) {
  if (!out.rot) { out.rot = new Float64Array(N * 3); out.root = new Float64Array(3); out.planted = { hindL: -1, hindR: -1, foreR: -1, foreL: -1 }; out.margin = 0; }
  const rot = out.rot; rot.fill(0);
  const pl = out.planted;
  const r = (name, axis, v) => { rot[I[name] * 3 + axis] += v; };
  let margin = Infinity;
  if (c.pose === 'run') {
    const s = Math.max(0, c.s || 0);
    const p = ((s / STRIDE) % 1 + 1) % 1;
    const C = Math.cos(2 * TAU * (p - 0.4)); // the pump, twice a cycle: +1 most curled late in each flight
    const Y = Math.sin(TAU * p); // the twist, once a cycle
    const g = 1 - smooth(s / 2.9); // the gather out of the cut, worn off where the ease-in ends
    const slope = Number.isFinite(c.slope) ? c.slope : 0;
    r('pelvis', 0, -RUN_LEAN + 0.05 * C); r('spine1', 0, -0.1 - 0.06 * C - 0.08 * g); r('spine2', 0, -0.12 - 0.05 * C - 0.05 * g); r('spine3', 0, -0.1 - 0.04 * C);
    r('neck', 0, 0.2 + 0.06 * C); r('head', 0, 0.19 + 0.04 * C + 0.1 * g);
    r('pelvis', 1, 0.1 * Y); r('spine1', 1, -0.06 * Y); r('spine2', 1, -0.08 * Y); r('spine3', 1, -0.06 * Y); r('neck', 1, 0.06 * Y); r('head', 1, 0.04 * Y);
    r('pelvis', 2, 0.04 * Math.sin(TAU * (p - 0.1)));
    const cy = 0.15 * Math.cos(TAU * (p - 0.72)); // the shoulder girdle turns as one, with the arms
    r('clavicleR', 1, cy); r('clavicleL', 1, cy);
    // the arms pump, each opposite its own leg, the wrist cocked back through the whole cycle: claws out
    for (const side of ['L', 'R']) {
      const q = side === 'R' ? p : p + 0.5; const sx = side === 'L' ? -1 : 1;
      r('upperarm' + side, 0, 0.25 + 0.65 * Math.cos(TAU * (q - 0.72))); r('upperarm' + side, 2, 0.12 * sx);
      r('forearm' + side, 0, 0.95 + 0.3 * Math.cos(TAU * (q - 0.78)));
      r('paw' + side, 0, -0.35 - 0.25 * Math.cos(TAU * (q - 0.84)));
    }
    clampAll(rot);
    placeTrunk(rot, out.root, 0, 1.9 + 0.012 * Math.cos(2 * TAU * (p - 0.365)) - 0.1 * g - SLOPE_SINK * Math.abs(slope), -0.62); // on a slope he runs lower, so the trailing paw still reaches the ground
    pl.foreR = -1; pl.foreL = -1;
    for (const key of PAW_KEYS) {
      const w = pawTarget(key, p);
      pl[key] = w;
      T[1] += slope * -T[2]; // the ground under him a plane rising `slope` per metre ahead (front is -z): a planted paw stays put on it
      const m = solveHind(_M, rot, key.endsWith('L') ? 'L' : 'R', T[0], T[1], T[2], T[3]);
      if (w >= 0) margin = Math.min(margin, m);
    }
  } else {
    // standing on the bank: hunched, breathing, the head held where the close-up framed it
    const br = Math.sin((c.breathe || 0) * 2.3);
    const turn = clamp(c.turn || 0); const d = c.dir < 0 ? -1 : 1;
    r('pelvis', 0, STAND.pelvis); r('spine1', 0, STAND.spine1); r('neck', 0, STAND.neck); r('head', 0, STAND.head);
    r('spine3', 0, 0.01 * br); r('spine2', 0, 0.006 * br); r('neck', 0, -0.016 * br);
    r('clavicleL', 2, -0.05 * br); r('clavicleR', 2, 0.05 * br);
    r('head', 1, 0.35 * d * turn); r('neck', 1, 0.25 * d * turn); r('spine3', 1, 0.12 * d * turn); r('head', 0, -0.1 * turn);
    r('clavicleL', 2, -0.08 * turn); r('clavicleR', 2, 0.08 * turn);
    for (const side of ['L', 'R']) {
      const sx = side === 'L' ? -1 : 1;
      r('upperarm' + side, 0, STAND.upperarm + 0.02 * Math.sin((c.breathe || 0) * 2.3 - 0.5)); r('upperarm' + side, 2, STAND.roll * sx); // elbows out
      r('forearm' + side, 0, STAND.forearm); r('paw' + side, 0, STAND.paw);
    }
    clampAll(rot);
    const H = BONES[I.head].at;
    placeTrunk(rot, out.root, H[0], H[1], H[2]);
    STAND.paws.forEach((q, n) => {
      const side = n ? 'R' : 'L';
      margin = Math.min(margin, solveHind(_M, rot, side, q[0], q[1], q[2], 0));
    });
    pl.hindL = 0; pl.hindR = 0; pl.foreR = -1; pl.foreL = -1;
  }
  clampAll(rot);
  out.margin = margin === Infinity ? 0 : margin;
  return out;
}
