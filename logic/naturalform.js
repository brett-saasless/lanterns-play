// Natural shapes for trees, bushes and clipped hedges (the owner, 2026-12-01: "The trees and bushes are still
// geometric shapes like cones and blocks and cubes ... let's give them more of a natural shape"). The forms as
// plain data, so they can be tested without three.js: where a crown's lobes sit and how big they are, how a trunk
// tapers, flares at the root and forks into limbs, and how a clipped hedge's block is rounded and its top bulged.
// engine/naturalkit.js turns them into geometry. Pure: no DOM, no three.js, no Math.random (every form comes from
// its seed, so the same seed always gives the same tree).
//
// A shared kit, not the maze's alone: every species is one metre tall (scaled per instance, as the maze's simple
// trees were), so any wood can stand them. The Bat's glade's oak, beech and elm crowns (the bat-pass2 branch)
// can adopt it by building each crown with naturalkit.js treeGeometry(SPECIES.oak | beech | elm, lod, seed) in
// place of its own lobes; elm is here for that.

import { makeRng } from './rng.js';

const f = (o) => {
  Object.values(o).forEach((v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) f(v); });
  return Object.freeze(o);
};

/** The three levels of detail: near (full), mid (simpler, still rounded), far (cheap). */
export const LODS = f(['near', 'mid', 'far']);
/** Icosphere subdivision of a crown's lobes per level (80 triangles a lobe near, 20 mid and far; tufts and the hidden core are 20). */
export const LOBE_DETAIL = f({ near: 1, mid: 0, far: 0 });
/** The same for a bush's lobes (there are many more bushes than trees in view). */
export const BUSH_DETAIL = f({ near: 1, mid: 0, far: 0 });

/**
 * The species of an English garden maze (oak, beech, holly, hawthorn) and elm (for the Bat's glade's crowns).
 * One metre tall. crown: the envelope's centre height and radii; fork: where the trunk divides; trunk: its radius
 * under the fork; flare: how much wider it is at the root; lobes, limbs, tufts: counts per level; lobeR: a lobe's
 * radius as a share of the crown's; shape: how the lobes are laid (dome, ovoid, cone, vase, irregular); speck: a
 * few leaf vertices painted another colour (holly's berries, hawthorn's May blossom: no triangles of their own).
 */
export const SPECIES = f({
  oak: {
    name: 'oak', bark: 0x6b5a47, leaf: 0x4f8c3f, fork: 0.3, trunk: 0.034, flare: 1.45, bend: 0.06,
    crown: { cy: 0.64, rx: 0.36, ry: 0.33 }, lobes: { near: 9, mid: 7, far: 4 }, limbs: { near: 4, mid: 2, far: 0 },
    tufts: { near: 6, mid: 0, far: 0 }, lobeR: 0.5, shape: 'dome', rough: 0.22, speck: null,
  },
  beech: {
    name: 'beech', bark: 0x8d897f, leaf: 0x5c9a47, fork: 0.38, trunk: 0.03, flare: 1.35, bend: 0.03,
    crown: { cy: 0.67, rx: 0.3, ry: 0.32 }, lobes: { near: 8, mid: 6, far: 4 }, limbs: { near: 4, mid: 2, far: 0 },
    tufts: { near: 6, mid: 0, far: 0 }, lobeR: 0.52, shape: 'ovoid', rough: 0.18, speck: null,
  },
  holly: {
    name: 'holly', bark: 0x77705f, leaf: 0x2f6a36, fork: 0.14, trunk: 0.028, flare: 1.25, bend: 0.03,
    crown: { cy: 0.55, rx: 0.27, ry: 0.44 }, lobes: { near: 9, mid: 7, far: 4 }, limbs: { near: 3, mid: 2, far: 0 },
    tufts: { near: 6, mid: 0, far: 0 }, lobeR: 0.5, shape: 'cone', rough: 0.2, speck: { hex: 0xb5232b, share: 0.03 },
  },
  hawthorn: {
    name: 'hawthorn', bark: 0x5d4c3c, leaf: 0x58833f, fork: 0.26, trunk: 0.036, flare: 1.4, bend: 0.12,
    crown: { cy: 0.63, rx: 0.32, ry: 0.32 }, lobes: { near: 8, mid: 6, far: 4 }, limbs: { near: 4, mid: 2, far: 0 },
    tufts: { near: 6, mid: 0, far: 0 }, lobeR: 0.5, shape: 'irregular', rough: 0.26, speck: { hex: 0xf2ecd8, share: 0.06 },
  },
  elm: {
    name: 'elm', bark: 0x5f5448, leaf: 0x4d7f3c, fork: 0.42, trunk: 0.03, flare: 1.4, bend: 0.04,
    crown: { cy: 0.72, rx: 0.32, ry: 0.27 }, lobes: { near: 9, mid: 7, far: 4 }, limbs: { near: 4, mid: 2, far: 0 },
    tufts: { near: 6, mid: 0, far: 0 }, lobeR: 0.48, shape: 'vase', rough: 0.2, speck: null,
  },
});

/** The bushes (the maze's wild shrubs): a mound of lobes about 2 m across and 1.7 m tall at unit scale (forest.js's wild bush). */
export const BUSHES = f({
  hawthorn: { name: 'hawthorn', leaf: 0x66755a, lobes: { near: 5, mid: 4, far: 2 }, tufts: { near: 6, mid: 0, far: 0 }, rough: 0.24, speck: { hex: 0xf2ecd8, share: 0.05 } },
  yew: { name: 'yew', leaf: 0x56684c, lobes: { near: 5, mid: 4, far: 2 }, tufts: { near: 6, mid: 0, far: 0 }, rough: 0.18, speck: null },
});

/**
 * The clipped hedge's block (box or yew): forest.js's 1.3 x 1.6 x 1.3 m block, its edges rounded, its top bulged
 * and a little uneven, a leafy breakup along its top edge. segs: grid cells along each face per level.
 */
export const HEDGE = f({
  w: 1.3, h: 1.6, d: 1.3, round: 0.32, roundSide: 0.12, bulge: 0.15, uneven: 0.07, breakup: 0.06, side: 0.035,
  segs: { near: [6, 6], mid: [3, 3], far: [2, 2] },
});

// ---- noise: value noise of position (the same everywhere for the same point: seams stay welded) -----------
const hash3 = (x, y, z, s) => {
  let h = Math.imul(x | 0, 0x27d4eb2d) ^ Math.imul(y | 0, 0x165667b1) ^ Math.imul(z | 0, 0x9e3779b1) ^ Math.imul(s | 0, 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 15), 0x2c1b3c6d);
  h = Math.imul(h ^ (h >>> 12), 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
const sm = (t) => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
/** Smooth value noise in [-1, 1]. */
export function noise3(x, y, z, seed = 0) {
  const xi = Math.floor(x); const yi = Math.floor(y); const zi = Math.floor(z);
  const fx = sm(x - xi); const fy = sm(y - yi); const fz = sm(z - zi);
  const h = (i, j, k) => hash3(xi + i, yi + j, zi + k, seed);
  const a = lerp(lerp(h(0, 0, 0), h(1, 0, 0), fx), lerp(h(0, 1, 0), h(1, 1, 0), fx), fy);
  const b = lerp(lerp(h(0, 0, 1), h(1, 0, 1), fx), lerp(h(0, 1, 1), h(1, 1, 1), fx), fy);
  return lerp(a, b, fz) * 2 - 1;
}

// ---- trees --------------------------------------------------------------------------------------------
/**
 * A crown's lobes for a species at a level: [{ x, y, z, r, core?, tuft? }] in the tree's metre. The lobes cluster
 * round the envelope (golden-angle spread, each jittered by the seed), with one at the top, a hidden core so no sky
 * shows through the middle (near and mid), and, near, small tufts on the silhouette for its breakup.
 */
export function crownLobes(sp, lod, seed) {
  const r = makeRng(seed);
  const { cy, rx, ry } = sp.crown;
  const n = sp.lobes[lod];
  const base = sp.lobeR * rx * (lod === 'far' ? 1.22 : lod === 'mid' ? 1.08 : 1);
  const out = [];
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n; // low to high
    const u = -0.6 + 1.25 * t + (r() - 0.5) * 0.18;
    const ang = i * 2.39996 + (r() - 0.5) * 0.9;
    let k = Math.sqrt(Math.max(0.05, 1 - u * u)) * (0.58 + 0.22 * r());
    let lr = base * (0.82 + 0.36 * r());
    if (sp.shape === 'cone') { k *= 1.05 - 0.55 * t; lr *= 1.12 - 0.5 * t; }
    else if (sp.shape === 'vase') { k *= 0.72 + 0.45 * t; }
    else if (sp.shape === 'irregular') { k *= 0.65 + 0.6 * r(); lr *= 0.85 + 0.3 * r(); }
    else if (sp.shape === 'dome') { k *= u < 0 ? 1.12 : 1; }
    const kk = Math.min(k * rx, Math.max(0, rx * 1.06 - lr * 0.85));
    out.push({ x: Math.cos(ang) * kk, y: cy + u * ry * 0.78, z: Math.sin(ang) * kk * (0.9 + 0.2 * r()), r: lr });
  }
  const top = base * (sp.shape === 'cone' ? 0.7 : 0.92);
  out.push({ x: (r() - 0.5) * 0.12 * rx, y: cy + ry - top, z: (r() - 0.5) * 0.12 * rx, r: top });
  if (lod !== 'far') out.push({ x: 0, y: cy - ry * 0.05, z: 0, r: rx * (sp.shape === 'cone' ? 0.5 : 0.6), core: true });
  for (let i = 0; i < (sp.tufts[lod] || 0); i++) {
    const ang = i * 2.39996 + 0.7 + (r() - 0.5) * 0.6;
    const u = -0.35 + 1.05 * r();
    let k = Math.sqrt(Math.max(0.05, 1 - u * u)) * 0.98;
    if (sp.shape === 'cone') k *= 1.0 - 0.5 * ((u + 0.35) / 1.05);
    out.push({ x: Math.cos(ang) * k * rx, y: cy + u * ry * 0.92, z: Math.sin(ang) * k * rx, r: base * (0.3 + 0.12 * r()), tuft: true });
  }
  return out;
}

/** The trunk's radius at height share t (0 root, 1 the fork) and angle a: it tapers, and flares into root buttresses at its foot. */
export function trunkRadius(sp, t, a = 0, phase = 0) {
  const taper = sp.trunk * (1 - 0.36 * t);
  const foot = Math.max(0, 1 - t / 0.2);
  const flare = 1 + (sp.flare - 1) * foot * foot;
  const buttress = 1 + 0.2 * foot * foot * Math.cos(5 * a + phase);
  return taper * flare * buttress;
}

/** The trunk's spine: rings + 1 points from the root to the fork (far: to the crown's middle), bending a little. */
export function trunkSpine(sp, lod, seed, rings) {
  const r = makeRng(seed ^ 0x51ab);
  const top = lod === 'far' ? sp.crown.cy : sp.fork;
  const bx = (r() - 0.5) * sp.bend; const bz = (r() - 0.5) * sp.bend;
  const wx = (r() - 0.5) * sp.bend * 0.6; const wz = (r() - 0.5) * sp.bend * 0.6;
  const pts = [];
  for (let i = 0; i <= rings; i++) {
    const t = i / rings;
    pts.push({ x: bx * t * t + wx * Math.sin(t * Math.PI), y: top * t, z: bz * t * t + wz * Math.sin(t * Math.PI), t });
  }
  return { pts, phase: r() * 6.283 };
}

/**
 * The limbs (near and mid; far has none): from the fork up into the crown, each ending inside a lobe, so the
 * crown hangs on its wood; near, each limb forks once more into a second lobe. [{ a, b, r0, r1 }].
 */
export function crownLimbs(sp, lod, seed, lobes, fork) {
  const n = sp.limbs[lod];
  if (!n) return [];
  const r = makeRng(seed ^ 0x1b5);
  const main = lobes.filter((l) => !l.core && !l.tuft);
  const rTop = trunkRadius(sp, 1);
  const out = [];
  // the leader to the top lobe, then the limbs to lobes spread round the crown
  const order = [main[main.length - 1], ...main.slice(0, -1).sort((p, q) => Math.atan2(p.z, p.x) - Math.atan2(q.z, q.x))];
  const step = Math.max(1, Math.floor((order.length - 1) / Math.max(1, n - 1)));
  const picks = [order[0]];
  for (let i = 1; picks.length < n && i < order.length; i += step) picks.push(order[i]);
  picks.forEach((l, i) => {
    const a = [fork.x, fork.y - 0.02, fork.z];
    const b = [l.x * 0.82, l.y - l.r * 0.15, l.z * 0.82];
    const r0 = rTop * (i === 0 ? 0.8 : 0.66 - 0.06 * r());
    out.push({ a, b, r0, r1: r0 * 0.38 });
    if (lod === 'near' && i > 0) {
      const m = [a[0] + (b[0] - a[0]) * 0.55, a[1] + (b[1] - a[1]) * 0.55, a[2] + (b[2] - a[2]) * 0.55];
      const other = main[(main.indexOf(l) + 2 + Math.floor(r() * 2)) % main.length];
      out.push({ a: m, b: [other.x * 0.85, other.y - other.r * 0.1, other.z * 0.85], r0: r0 * 0.55, r1: r0 * 0.18 });
    }
  });
  return out;
}

/** A bush's lobes: a lumpy mound about 2 m across, 1.7 m tall, its lower lobes sunk into the ground. */
export function bushLobes(b, lod, seed) {
  const r = makeRng(seed);
  const n = b.lobes[lod];
  const out = [];
  const big = lod === 'far' ? 1.15 : 1;
  for (let i = 0; i < n; i++) {
    const ang = i * 2.39996 + (r() - 0.5) * 1.1;
    const k = 0.38 + 0.2 * r();
    const lr = (0.5 + 0.18 * r()) * big;
    out.push({ x: Math.cos(ang) * k, y: 0.42 + 0.28 * r(), z: Math.sin(ang) * k * (0.85 + 0.3 * r()), r: lr });
  }
  out.push({ x: (r() - 0.5) * 0.25, y: 0.98 + 0.12 * r(), z: (r() - 0.5) * 0.25, r: 0.52 * big });
  for (let i = 0; i < (b.tufts[lod] || 0); i++) {
    const ang = i * 2.39996 + 0.4 + (r() - 0.5) * 0.5;
    const y = 0.5 + 0.9 * r();
    const k = Math.sqrt(Math.max(0.04, 1 - ((y - 0.6) / 1.05) ** 2)) * 0.95;
    out.push({ x: Math.cos(ang) * k, y, z: Math.sin(ang) * k, r: 0.18 + 0.08 * r(), tuft: true });
  }
  return out;
}

/**
 * A lobe's surface pushed out and in by noise (point on the unit sphere dir, the lobe's radius, its icosphere
 * detail): the metres to add. A coarse lobe is pushed less (a few big facets pushed hard read as a crystal, not leaves).
 */
export const BUMP = f([0.45, 0.65, 1]);
export function lobeBump(dx, dy, dz, lr, rough, detail, seed) {
  const g = BUMP[Math.min(2, detail)];
  let k = g * rough * lr * noise3(dx * 2.2 + seed * 0.37, dy * 2.2, dz * 2.2, seed);
  if (detail >= 2) k += 0.07 * lr * noise3(dx * 6.5, dy * 6.5 + seed * 0.11, dz * 6.5, seed + 9);
  return k;
}

// ---- the clipped hedge ----------------------------------------------------------------------------------
/**
 * A point of the hedge's sharp block (x, z within half its width and depth, y from 0 to its height) and the face's
 * outward normal, moved onto the rounded, bulging block: [x, y, z, nx, ny, nz]. Its top edges are rounded (radius
 * HEDGE.round), its upright edges less (HEDGE.roundSide: the blocks stand in a row and join), its top bulges up to HEDGE.bulge in the middle and is a little uneven, and with near its top edge
 * is broken up by small leafy bumps.
 */
export function hedgePoint(x, y, z, near, seed = 0, H = HEDGE) {
  const hx = H.w / 2; const hz = H.d / 2; const rt = H.round; const rs = H.roundSide ?? H.round;
  const cy = H.h / 2;
  const ly = y - cy; const hy = H.h / 2;
  const qx = Math.max(-(hx - rs), Math.min(hx - rs, x));
  const qy = Math.max(-(hy - rt), Math.min(hy - rt, ly));
  const qz = Math.max(-(hz - rs), Math.min(hz - rs, z));
  // an ellipsoidal corner: rs across, rt up
  let ex = (x - qx) / rs; let ey = (ly - qy) / rt; let ez = (z - qz) / rs;
  const el = Math.hypot(ex, ey, ez) || 1;
  ex /= el; ey /= el; ez /= el;
  let px = qx + ex * rs; let py = qy + ey * rt + cy; let pz = qz + ez * rs;
  let nx = ex / rs; let ny = ey / rt; let nz = ez / rs;
  const l = Math.hypot(nx, ny, nz) || 1;
  nx /= l; ny /= l; nz /= l;
  // the bulging, uneven top
  const up = Math.max(0, ny);
  const dome = (1 - (px / hx) ** 2 * 0.85) * (1 - (pz / hz) ** 2 * 0.85);
  py += up * (H.bulge * dome + H.uneven * noise3(px * 2.4, 0, pz * 2.4, seed));
  // the sides swell a little at the middle, and the whole surface is leafy at the top edge (near)
  const side = 1 - Math.abs(ny);
  const swell = side * (0.03 * Math.sin(Math.PI * Math.min(1, Math.max(0, py / H.h))) + H.side * noise3(px * 3.1, py * 3.1, pz * 3.1, seed + 1));
  const edge = near ? H.breakup * Math.max(0, (py / H.h - 0.72) / 0.28) * noise3(px * 9, py * 9, pz * 9, seed + 3) : 0;
  const k = swell + edge;
  px += nx * k; py += ny * k; pz += nz * k;
  return [px, py, pz, nx, ny, nz];
}
