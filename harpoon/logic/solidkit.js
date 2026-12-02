// The one collision kit. Every level's solid boxes are made here: the castle, the Rose Court, the maze, the keep,
// the trail and the dock all call the same two functions the same way (the owner, 2026-11-29: "we should have one
// codebase for collisions", and "future collision logic in the sea level and any other should use the castle/dock
// logic"). A new level extends THIS file; it never defines its own `aabb` or `footBox`, and it never forks or wraps
// these with a second signature. tests/solidkit.test.js fails if any other file under game/logic/ defines either name
// (caveconfig.js's older `aabb`, which takes minY and maxY, is allow-listed there by name until the cave is next touched).
//
// Both functions came here verbatim from where the castle kept them: `aabb` from courtmap.js and `footBox` from
// solids.js. Those two files re-export them, so every import that named them keeps working.
// Pure data and geometry: no DOM, no randomness.

/** Axis-aligned box in the shape cfg.boxes uses everywhere. */
export function aabb(minX, maxX, minZ, maxZ, maxY, kind, minY = 0) {
  return {
    kind,
    x: (minX + maxX) / 2, z: (minZ + maxZ) / 2,
    w: maxX - minX, d: maxZ - minZ, h: maxY - minY,
    minX, maxX, minY, maxY, minZ, maxZ,
  };
}

/** The AABB of a w x d footprint centred at (x, z) and turned yaw (three.js rotation.y), as a box. */
export function footBox(x, z, foot, yaw = 0, kind = 'prop', extra = {}) {
  if (foot.r) return { ...aabb(x - foot.r, x + foot.r, z - foot.r, z + foot.r, foot.h, kind), ...extra };
  const c = Math.abs(Math.cos(yaw)); const s = Math.abs(Math.sin(yaw));
  const hx = (c * foot.w + s * foot.d) / 2; const hz = (s * foot.w + c * foot.d) / 2;
  const dz = foot.dz || 0;
  const cx = x + Math.sin(yaw) * dz; const cz = z + Math.cos(yaw) * dz;
  return { ...aabb(cx - hx, cx + hx, cz - hz, cz + hz, foot.h, kind), ...extra };
}

// ---- hinged door leaves (the dock round; the owner, 2026-11-30: the Spouter-Inn's door "should behave more like the
// castle doors"). The castle's leaf maths came here from doorleaves.js, unchanged in what it computes, so the castle's
// keep and the dock's inn stand their leaves in the collision through the same functions and the same `aabb`.
// Top view, metres. A leaf's own frame: u along the leaf from the hinge (0 to its length), v through its thickness.
// A pose is { hx, hz, mirror, rotY, angle }: the hinge's place, 1 or -1 (a leaf built along +u, or the same leaf
// mirrored), the turn the view gives the hinge (three.js rotation.y), and the angle off shut. doorleaves.js keeps the
// castle's numbers and its doors; dockmap.js keeps the inn's.

/** The eased swing: progress 0 (shut) to 1 (open) as the leaf's angle off shut, up to `open` radians (smoothstep). */
export function leafAngle(progress, open = Math.PI / 2) {
  const t = Math.max(0, Math.min(1, progress));
  return t * t * (3 - 2 * t) * open;
}

/** Progress after dt seconds toward goal (0 or 1): a full swing takes `opening` seconds one way and `closing` the other. */
export function swingStep(progress, goal, dt, opening, closing) {
  if (goal > progress) return Math.min(goal, progress + dt / opening);
  return Math.max(goal, progress - dt / closing);
}

/** A point of the leaf's own frame (u along, v through) at the pose, in the world's top view. A hinge turned by rotY maps (x, z) to (x cos + z sin, -x sin + z cos), as three.js does. */
export function leafPoint(pose, u, v) {
  const x = pose.mirror * u;
  const c = Math.cos(pose.rotY); const s = Math.sin(pose.rotY);
  return { x: pose.hx + x * c + v * s, z: pose.hz - x * s + v * c };
}

/** The box round one piece of a leaf (u0 to u1 along it, v0 to v1 through it, y0 to y1 up) at the pose: made by `aabb`, carrying `extra` ({ kind, ... }) first, as the castle's leaf boxes always have. */
export function leafBox(pose, u0, u1, v0, v1, y0, y1, extra = { kind: 'leaf' }) {
  let minX = Infinity; let maxX = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const u of [u0, u1]) for (const v of [v0, v1]) {
    const p = leafPoint(pose, u, v);
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const { kind, ...box } = aabb(minX, maxX, minZ, maxZ, y1, extra.kind, y0);
  return { ...extra, ...box };
}

/**
 * A leaf `length` long and 2 x `halfT` thick at the pose, as a run of boxes along it: each stands at most `slack`
 * proud of the slanted leaf (one box when it lies along an axis). Pushed onto `out`.
 */
export function leafRun(pose, length, halfT, slack, y0, y1, extra, out = []) {
  const lean = Math.min(Math.abs(Math.cos(pose.angle)), Math.abs(Math.sin(pose.angle)));
  const n = Math.max(1, Math.ceil((length * lean) / slack));
  for (let k = 0; k < n; k++) out.push(leafBox(pose, (k * length) / n, ((k + 1) * length) / n, -halfT, halfT, y0, y1, extra));
  return out;
}

// ---- the swept segment (harpoon-collide; the owner, 2026-11-30: "the harpoon should be effected by collisions. if thrown at
// a wall it should stick to the wall until pulled pack"). A thrown iron goes 1 m a frame at 30 m/s and 1/30 s, more than a
// rail post or a door leaf is thick, so it is tested along its whole path a frame, from where it was to where it is, against
// the same boxes everything else in the kit makes. Boxes are read in world heights (minY to maxY).

/**
 * Where the segment from a to b first enters `box` (the slab test): { t, nx, ny, nz }, t from 0 (at a) to 1 (at b) and the
 * outward normal of the face it enters by; null when it misses, and null when it starts inside or on the box (nothing is
 * struck from within).
 */
export function segmentHitsBox(a, b, box) {
  if (box.frame) return segmentHitsTurned(a, b, box);
  let t0 = 0; let t1 = 1; let axis = null; let sign = 0;
  for (const k of ['x', 'y', 'z']) {
    const K = k.toUpperCase(); const lo = box[`min${K}`]; const hi = box[`max${K}`]; const d = b[k] - a[k];
    if (Math.abs(d) < 1e-12) { if (a[k] < lo || a[k] > hi) return null; continue; }
    let ta = (lo - a[k]) / d; let tb = (hi - a[k]) / d; let s = -1;
    if (ta > tb) { const q = ta; ta = tb; tb = q; s = 1; }
    if (ta > t0) { t0 = ta; axis = k; sign = s; }
    if (tb < t1) t1 = tb;
    if (t0 > t1) return null;
  }
  if (!axis) return null;
  return { t: t0, nx: axis === 'x' ? sign : 0, ny: axis === 'y' ? sign : 0, nz: axis === 'z' ? sign : 0 };
}

/** The first of `boxes` the segment a to b enters, or null: { t, box, at: { x, y, z }, normal: { x, y, z } }. */
export function firstBoxHit(a, b, boxes) {
  let best = null;
  for (const box of boxes) {
    const h = segmentHitsBox(a, b, box);
    if (!h || (best && h.t >= best.t)) continue;
    best = { t: h.t, box, normal: { x: h.nx, y: h.ny, z: h.nz } };
  }
  if (!best) return null;
  best.at = { x: a.x + (b.x - a.x) * best.t, y: a.y + (b.y - a.y) * best.t, z: a.z + (b.z - a.z) * best.t };
  return best;
}

// ---- turned boxes (nautilus-solid; the owner, 2026-12-01: "the nautilis is solid and has colissions. the harboon should clang
// off of it and not penetrate and stick into it"). Something that lies at any heading and pitches as it moves (the Nautilus,
// 22 m long, turned to the warden's look and rising bow first at 26 degrees) is a few boxes in its own frame, not a stair of
// world boxes: a box's struck face then has the hull's true normal, so an iron reflects off it the way it should. Each is
// still made by `aabb` (its world envelope: minX..maxZ, so anything that reads boxes sees where it is), and carries `frame`
// (its origin and its three unit axes in the world) and `local` (the box in that frame, also an `aabb`). segmentHitsBox
// reads it in its frame; turnedRun cuts the band of it a walker or a swimmer meets into world boxes, as leafRun does a leaf.

/**
 * A box turned in the world: the local box x0..x1, y0..y1, z0..z1 in the frame at `o` with unit axes ex, ey, ez (each
 * { x, y, z }, at right angles). Its world envelope is made by `aabb`; `extra` ({ kind, ... }) rides on it.
 */
export function turnedBox(o, ex, ey, ez, x0, x1, y0, y1, z0, z1, extra = { kind: 'turned' }) {
  let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
  for (const x of [x0, x1]) for (const y of [y0, y1]) for (const z of [z0, z1]) {
    const p = turnedPoint(o, ex, ey, ez, x, y, z);
    minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
  }
  const { kind, ...env } = aabb(minX, maxX, minZ, maxZ, maxY, extra.kind, minY);
  return { ...extra, ...env, frame: { o: { ...o }, ex: { ...ex }, ey: { ...ey }, ez: { ...ez } }, local: aabb(x0, x1, z0, z1, y1, extra.kind, y0) };
}

/** The world point of (x, y, z) in the frame at o with axes ex, ey, ez. */
export function turnedPoint(o, ex, ey, ez, x, y, z) {
  return { x: o.x + ex.x * x + ey.x * y + ez.x * z, y: o.y + ex.y * x + ey.y * y + ez.y * z, z: o.z + ex.z * x + ey.z * y + ez.z * z };
}

/** segmentHitsBox for a turned box: the segment read in its frame, the slab test there, the face's normal turned back to the world. */
function segmentHitsTurned(a, b, box) {
  const { o, ex, ey, ez } = box.frame;
  const inFrame = (p) => { const dx = p.x - o.x; const dy = p.y - o.y; const dz = p.z - o.z; return { x: dx * ex.x + dy * ex.y + dz * ex.z, y: dx * ey.x + dy * ey.y + dz * ey.z, z: dx * ez.x + dy * ez.y + dz * ez.z }; };
  const h = segmentHitsBox(inFrame(a), inFrame(b), box.local);
  if (!h) return null;
  return { t: h.t, nx: ex.x * h.nx + ey.x * h.ny + ez.x * h.nz, ny: ex.y * h.nx + ey.y * h.ny + ez.y * h.nz, nz: ex.z * h.nx + ey.z * h.ny + ez.z * h.nz };
}

/**
 * The part of a turned box between world heights y0 and y1, as a run of world boxes (each `aabb`, kind `kind`): its length
 * (local x) cut every `step` metres or less, and each piece that reaches into the band stood as the world box round its
 * corners, y0 to y1. What a swimmer at the sea's surface meets of a hull that lies at a heading. Pushed onto `out`.
 */
export function turnedRun(box, y0, y1, step, kind, out = []) {
  const { o, ex, ey, ez } = box.frame; const L = box.local;
  const n = Math.max(1, Math.ceil((L.maxX - L.minX) / step));
  for (let i = 0; i < n; i++) {
    const xa = L.minX + ((L.maxX - L.minX) * i) / n; const xb = L.minX + ((L.maxX - L.minX) * (i + 1)) / n;
    let minX = Infinity; let maxX = -Infinity; let minY = Infinity; let maxY = -Infinity; let minZ = Infinity; let maxZ = -Infinity;
    for (const x of [xa, xb]) for (const y of [L.minY, L.maxY]) for (const z of [L.minZ, L.maxZ]) {
      const p = turnedPoint(o, ex, ey, ez, x, y, z);
      minX = Math.min(minX, p.x); maxX = Math.max(maxX, p.x); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); minZ = Math.min(minZ, p.z); maxZ = Math.max(maxZ, p.z);
    }
    if (maxY < y0 || minY > y1) continue;
    out.push(aabb(minX, maxX, minZ, maxZ, y1, kind, y0));
  }
  return out;
}
