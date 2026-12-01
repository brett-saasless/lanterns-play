// The Spouter-Inn's wall clock as a pure plan (the tavern-sound round; the owner, 2026-11-30: "add the wall clock, turn
// down the ticking"). No three.js here: the shape (plain triangles and their colours), the pendulum's swing against the
// tick, and where the tick sits in the stereo field. engine/tavernclock.js draws it; engine/dockcues.js ticks it and
// writes `clockBeat` so the drawn pendulum swings with the tick the listener hears.
//
// What it is: a New England seconds-beat wall regulator of the 1840s and 50s (the Boston makers' hanging timepieces:
// Howard's, Willard's heirs'), hung on the south wall behind the bar's east end, beside the fiddler's corner, seen from the
// doorway past the jaw arch's east foot. A round dial in a turned rosewood bezel with a brass ring; a long glazed trunk whose whole purpose is
// the pendulum, so the brass bob is seen swinging over a dark back board; a short drop below it with a painted glass
// tablet (gilt border, green ground), and a turned finial at the top and the foot. A seconds pendulum: 0.994 m from its
// suspension behind the dial to the bob's centre, a 2.0 s period, one tick at each end of every swing (one a second,
// the bed's tick), swinging 3 degrees either side (the bob moves 5 cm each way, at most 0.16 m/s: slow and readable).

const f = Object.freeze;

export const CLOCK = f({
  // the south wall's inner face (tavern.js WZ1 7.6) less a hair, facing the room (-z); x -18.9 is behind the bar's east end,
  // where the line from the doorway passes clear of the jaw arch, the backbar and the lantern at (-18, 5) (at -20.6, behind
  // the bar's middle, the arch hid it from the door and the shelves hid its pendulum from the spike)
  x: -18.9, wallZ: 7.59,
  dialY: 2.56, bezelR: 0.2, dialR: 0.165, ringR: 0.18, headDepth: 0.09,
  trunkW: 0.32, trunkDepth: 0.085, glassTop: 2.36, glassBottom: 1.49, railH: 0.06,
  dropTop: 1.43, dropBottom: 1.27, dropW: 0.34, finialBottom: 1.17, crestTop: 2.9,
  pendulumLength: 0.994, // metres, suspension to the bob's centre: a seconds pendulum (T = 2 pi sqrt(L / g) = 2.0 s)
  period: 2.0, amplitudeDeg: 3, bobR: 0.065, bobDepth: 0.02, rodW: 0.011,
  time: f({ h: 8, m: 47 }), // the hands stand still: the room has no hour of its own
  segments: 12,
});

/** The pendulum's swing period from its length, T = 2 pi sqrt(L / g). */
export const pendulumPeriod = (L = CLOCK.pendulumLength) => 2 * Math.PI * Math.sqrt(L / 9.81);

/**
 * The pendulum's angle (radians, + swings toward +x) `s` seconds after tick number `n`. The ticks fall at the ends of
 * the swing: at s 0 it is at one end, at s = period/2 (the next tick) at the other, and it passes the middle between.
 */
export function pendulumAngle(s, n) {
  const half = CLOCK.period / 2;
  const k = Math.max(0, Math.min(1, (Number.isFinite(s) ? s : 0) / half));
  const side = (n | 0) % 2 === 0 ? 1 : -1;
  return side * (CLOCK.amplitudeDeg * Math.PI / 180) * Math.cos(Math.PI * k);
}

/** The swing as a function of one running clock `t` (seconds), ticks at whole half-periods: before the bed's tick exists. */
export function pendulumAt(t) {
  const half = CLOCK.period / 2; const n = Math.floor(t / half);
  return pendulumAngle(t - n * half, n);
}

/** Written by dockcues.js on each tick: the context time of the last tick and its count; read by tavernclock.js. */
export const clockBeat = { at: null, n: 0, now: null };

/**
 * Where the tick sits for a listener at { x, z, yaw } (yaw 0 faces -z, audio.js lean()'s convention): pan -1 (left)
 * to 1 (right), 0.7 at most, as a struck sound leans; and a gentle fall with distance, 1 within 1.5 m to 0.5 at 11.5 m
 * and beyond (the room is never so big the clock is lost).
 */
export function tickPlace(at) {
  if (!at || !Number.isFinite(at.x) || !Number.isFinite(at.z)) return { pan: 0, gain: 1, d: 0 };
  const dx = CLOCK.x - at.x; const dz = CLOCK.wallZ - at.z; const d = Math.hypot(dx, dz);
  const yaw = Number.isFinite(at.yaw) ? at.yaw : 0;
  const side = d > 1e-6 ? (dx * Math.cos(yaw) - dz * Math.sin(yaw)) / d : 0;
  return { pan: Math.max(-1, Math.min(1, side)) * 0.7, gain: Math.max(0.5, 1 - 0.05 * Math.max(0, d - 1.5)), d };
}

// ---- the shape: plain triangles in world metres, each [x, y, z] x 3, with one colour a triangle ----------------

// (the critic's pass: the case, the back board, the bob, the gilt and the tablet lightened so the silhouette leaves the brick wall's tone)
const C = f({ rosewood: 0x5a301e, brass: 0xc9a24a, bob: 0xe0b84a, dial: 0xe8e0c8, ink: 0x14110f, back: 0x3a2616, gilt: 0xd0a848, tablet: 0x2f5a40, rod: 0x8a6a34 });
export const CLOCK_COLOURS = C;

function builder() {
  const tris = []; // { p: [[x,y,z],[x,y,z],[x,y,z]], c: hex }
  const tri = (a, b, c, col) => tris.push({ p: [a, b, c], c: col });
  const quad = (a, b, c, d, col) => { tri(a, b, c, col); tri(a, c, d, col); };
  return { tris, tri, quad };
}

/** A front-facing quad in the wall's plane at depth z (x0..x1, y0..y1). */
const face = (B, x0, x1, y0, y1, z, col) => B.quad([x0, y0, z], [x1, y0, z], [x1, y1, z], [x0, y1, z], col);

/** An n-gon fan in the wall's plane (n - 2 triangles), centre (cx, cy), radius r, at depth z. */
function disc(B, cx, cy, r, z, n, col, rot = 0) {
  const p = (i) => [cx + r * Math.cos(rot + (i / n) * Math.PI * 2), cy + r * Math.sin(rot + (i / n) * Math.PI * 2), z];
  for (let i = 1; i < n - 1; i++) B.tri(p(0), p(i), p(i + 1), col);
}
/** An n-gon ring between r0 and r1 at depth z (2n triangles). */
function ring(B, cx, cy, r0, r1, z, n, col) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2; const b = ((i + 1) / n) * Math.PI * 2;
    B.quad([cx + r0 * Math.cos(a), cy + r0 * Math.sin(a), z], [cx + r1 * Math.cos(a), cy + r1 * Math.sin(a), z], [cx + r1 * Math.cos(b), cy + r1 * Math.sin(b), z], [cx + r0 * Math.cos(b), cy + r0 * Math.sin(b), z], col);
  }
}
/** An n-gon prism's sides from depth z0 to z1 (2n triangles). */
function rim(B, cx, cy, r, z0, z1, n, col) {
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2; const b = ((i + 1) / n) * Math.PI * 2;
    B.quad([cx + r * Math.cos(a), cy + r * Math.sin(a), z0], [cx + r * Math.cos(b), cy + r * Math.sin(b), z0], [cx + r * Math.cos(b), cy + r * Math.sin(b), z1], [cx + r * Math.cos(a), cy + r * Math.sin(a), z1], col);
  }
}
/** A vertical n-sided cone or bicone about x = cx at depth zc: rings of [y, r]; each band is n quads, a point (r 0) n triangles. */
function turned(B, cx, zc, rings, n, col) {
  for (let k = 0; k < rings.length - 1; k++) {
    const [y0, r0] = rings[k]; const [y1, r1] = rings[k + 1];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2; const b = ((i + 1) / n) * Math.PI * 2;
      const P = (y, r, t) => [cx + r * Math.cos(t), y, zc + r * Math.sin(t)];
      if (r0 === 0) B.tri(P(y0, 0, a), P(y1, r1, b), P(y1, r1, a), col);
      else if (r1 === 0) B.tri(P(y0, r0, a), P(y0, r0, b), P(y1, 0, a), col);
      else B.quad(P(y0, r0, a), P(y0, r0, b), P(y1, r1, b), P(y1, r1, a), col);
    }
  }
}
/** A box's visible faces: the front, the two sides and (if `under`) the bottom; never the back on the wall, nor a top hidden under the head. */
function caseBox(B, x0, x1, y0, y1, zBack, zFront, col, under = true) {
  face(B, x0, x1, y0, y1, zFront, col);
  B.quad([x0, y0, zBack], [x0, y0, zFront], [x0, y1, zFront], [x0, y1, zBack], col);
  B.quad([x1, y0, zFront], [x1, y0, zBack], [x1, y1, zBack], [x1, y1, zFront], col);
  if (under) B.quad([x0, y0, zBack], [x1, y0, zBack], [x1, y0, zFront], [x0, y0, zFront], col);
}

/** The case (everything but the pendulum): { tris: [{ p, c }], count }. */
export function clockCasePlan() {
  const K = CLOCK; const B = builder(); const X = K.x; const Z = K.wallZ; const n = K.segments;
  const out = (d) => Z - d; // depth d off the wall, into the room
  // the head: a turned rosewood bezel, a brass ring, the ivory dial
  rim(B, X, K.dialY, K.bezelR, out(0), out(K.headDepth), n, C.rosewood);
  ring(B, X, K.dialY, K.ringR, K.bezelR, out(K.headDepth), n, C.rosewood);
  ring(B, X, K.dialY, K.dialR, K.ringR, out(K.headDepth + 0.001), n, C.brass);
  disc(B, X, K.dialY, K.dialR, out(K.headDepth + 0.001), n, C.dial);
  // twelve hour marks (the quarters bolder) and the two hands, at 8:47
  for (let i = 0; i < 12; i++) {
    const a = Math.PI / 2 - (i / 12) * Math.PI * 2; const w = i % 3 === 0 ? 0.011 : 0.006; const r0 = i % 3 === 0 ? 0.122 : 0.13; const r1 = 0.152;
    const ux = Math.cos(a); const uy = Math.sin(a); const vx = -uy * w; const vy = ux * w; const z = out(K.headDepth + 0.002);
    B.quad([X + ux * r0 - vx, K.dialY + uy * r0 - vy, z], [X + ux * r1 - vx, K.dialY + uy * r1 - vy, z], [X + ux * r1 + vx, K.dialY + uy * r1 + vy, z], [X + ux * r0 + vx, K.dialY + uy * r0 + vy, z], C.ink);
  }
  const hand = (frac, len, w) => { // a spade-less period hand: a long thin kite from a short tail through the arbor to its point
    const a = Math.PI / 2 - frac * Math.PI * 2; const ux = Math.cos(a); const uy = Math.sin(a); const z = out(K.headDepth + 0.004);
    B.quad([X - ux * 0.025, K.dialY - uy * 0.025, z], [X - uy * w, K.dialY + ux * w, z], [X + ux * len, K.dialY + uy * len, z], [X + uy * w, K.dialY - ux * w, z], C.ink);
  };
  hand((K.time.h % 12 + K.time.m / 60) / 12, 0.075, 0.014); // the hour hand short and broad, the minute hand long and fine (the critic's pass)
  hand(K.time.m / 60, 0.145, 0.008);
  face(B, X - 0.05, X + 0.05, K.dialY - 0.062, K.dialY - 0.05, out(K.headDepth + 0.002), C.ink); // the maker's name, painted in a band under the arbor (as a Boston maker signed his dial)
  face(B, X + 0.045, X + 0.06, K.dialY - 0.075, K.dialY - 0.06, out(K.headDepth + 0.003), C.ink); // the one winding square (a timepiece: it does not strike)
  // a turned crest finial above the head
  turned(B, X, out(K.headDepth / 2), [[K.dialY + K.bezelR - 0.01, 0.035], [K.dialY + K.bezelR + 0.05, 0.03], [K.crestTop, 0]], 6, C.rosewood);
  // the trunk: two stiles and two rails framing the glazed door, its sides, and the dark back board the bob swings over
  const hw = K.trunkW / 2; const fw = 0.025; const zf = out(K.trunkDepth);
  face(B, X - hw, X - hw + fw, K.glassBottom - K.railH, K.glassTop, zf, C.rosewood);
  face(B, X + hw - fw, X + hw, K.glassBottom - K.railH, K.glassTop, zf, C.rosewood);
  face(B, X - hw + fw, X + hw - fw, K.glassBottom - K.railH, K.glassBottom, zf, C.rosewood);
  face(B, X - hw + fw, X + hw - fw, K.glassTop - 0.03, K.glassTop, zf, C.rosewood);
  B.quad([X - hw, K.glassBottom - K.railH, Z], [X - hw, K.glassBottom - K.railH, zf], [X - hw, K.glassTop, zf], [X - hw, K.glassTop, Z], C.rosewood);
  B.quad([X + hw, K.glassBottom - K.railH, zf], [X + hw, K.glassBottom - K.railH, Z], [X + hw, K.glassTop, Z], [X + hw, K.glassTop, zf], C.rosewood);
  face(B, X - hw, X + hw, K.glassBottom - K.railH, K.glassTop, out(0.005), C.back);
  // the drop: a short box with its painted glass tablet (a gilt border round a green ground), and the foot's finial
  const dw = K.dropW / 2; const zd = out(K.trunkDepth + 0.006);
  caseBox(B, X - dw, X + dw, K.dropBottom, K.dropTop, Z, zd, C.rosewood);
  face(B, X - dw + 0.025, X + dw - 0.025, K.dropBottom + 0.022, K.dropTop - 0.022, out(K.trunkDepth + 0.007), C.gilt);
  face(B, X - dw + 0.04, X + dw - 0.04, K.dropBottom + 0.036, K.dropTop - 0.036, out(K.trunkDepth + 0.008), C.tablet);
  { const ym = (K.dropBottom + K.dropTop) / 2; const zt = out(K.trunkDepth + 0.009); // a gilt lozenge painted on the tablet's green ground
    B.quad([X, ym - 0.04, zt], [X + 0.07, ym, zt], [X, ym + 0.04, zt], [X - 0.07, ym, zt], C.gilt); }
  turned(B, X, out(K.trunkDepth / 2), [[K.dropBottom, 0.04], [K.finialBottom, 0]], 6, C.rosewood);
  return { tris: B.tris, count: B.tris.length };
}

/** The pendulum about its suspension (0, 0, 0): the rod down to the brass bob. Drawn at (CLOCK.x, dialY, wallZ - 0.045). */
export function clockPendulumPlan() {
  const K = CLOCK; const B = builder(); const L = K.pendulumLength; const w = K.rodW / 2;
  // the rod: a thin flat strip with its two edges (the back is never seen)
  face(B, -w, w, -L + K.bobR * 0.5, 0, -0.004, C.rod);
  B.quad([-w, -L, 0], [-w, -L, -0.004], [-w, 0, -0.004], [-w, 0, 0], C.rod);
  B.quad([w, -L, -0.004], [w, -L, 0], [w, 0, 0], [w, 0, -0.004], C.rod);
  // the bob: a lenticular brass disc, an octagon prism
  rim(B, 0, -L, K.bobR, K.bobDepth / 2, -K.bobDepth / 2, 8, C.bob);
  disc(B, 0, -L, K.bobR, -K.bobDepth / 2, 8, C.bob, Math.PI / 8);
  disc(B, 0, -L, K.bobR, K.bobDepth / 2, 8, C.bob, Math.PI / 8);
  return { tris: B.tris, count: B.tris.length, pivot: [K.x, K.dialY, K.wallZ - 0.045] };
}

/** The clock's whole triangle count (the same on every tier: it is already a few hundred). */
export const clockTriangles = () => clockCasePlan().count + clockPendulumPlan().count;
