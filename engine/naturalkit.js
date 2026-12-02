// The natural shapes' geometry (logic/naturalform.js holds the forms as data): trees whose trunks taper, flare at
// the root and fork into limbs under a crown of clustered, noise-pushed lobes with tufts breaking its silhouette;
// bushes as lumpy mounds of overlapping lobes; and the clipped hedge's block rounded, its top bulged, uneven and
// leafy at the edge. Each is one metre tall (the hedge block 1.6 m, the bush 1.7 m), sat on y = 0, scaled per
// instance. No cone, box or plain cylinder: the trunks and limbs are tapered tubes on a bent spine, the lobes
// icospheres pushed by noise (soft normals, from the lobe and the crown's middle, so a crown shades as one mass).
//
// Every geometry carries position, normal, colour and aBark (1 on the wood, 0 on the leaves: the wood's wind,
// engine/mazewood.js hedgeMaterial, sways only the leaves), the wood's vertices first. Built once per kind, level
// and layout (seeded: the same seed gives the same geometry).
//
// Shared: anything that stands trees can use treeGeometry / bushGeometry / hedgeGeometry (see naturalform.js on
// how the Bat's glade's crowns can adopt it).

import * as THREE from 'three';
import { crownLobes, trunkRadius, trunkSpine, crownLimbs, bushLobes, lobeBump, hedgePoint, noise3, LOBE_DETAIL, BUSH_DETAIL, HEDGE } from '../logic/naturalform.js';

const DETAIL = {
  near: { sides: 8, rings: 5, limbSides: 5 },
  mid: { sides: 5, rings: 2, limbSides: 3 },
  far: { sides: 5, rings: 1, limbSides: 3 },
};

const col = (hex) => new THREE.Color(hex);
const clamp = (k, a = 0, b = 1) => Math.max(a, Math.min(b, k));

/** A tapering tube along a spine (pts with radius per point and angle): indexed, smooth, closed at neither end. */
function tube(spine, radiusAt, sides, colour, seed) {
  const n = spine.length;
  const pos = []; const nor = []; const cl = []; const idx = [];
  const up = new THREE.Vector3(0, 1, 0); const d = new THREE.Vector3(); const a = new THREE.Vector3(); const b = new THREE.Vector3();
  for (let i = 0; i < n; i++) {
    const p = spine[i]; const q = spine[Math.min(n - 1, i + 1)]; const o = spine[Math.max(0, i - 1)];
    d.set(q.x - o.x, q.y - o.y, q.z - o.z).normalize();
    a.crossVectors(Math.abs(d.y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up, d).normalize();
    b.crossVectors(d, a).normalize();
    for (let s = 0; s < sides; s++) {
      const ang = (s / sides) * Math.PI * 2;
      const r = radiusAt(i, ang);
      const nx = a.x * Math.cos(ang) + b.x * Math.sin(ang); const ny = a.y * Math.cos(ang) + b.y * Math.sin(ang); const nz = a.z * Math.cos(ang) + b.z * Math.sin(ang);
      pos.push(p.x + nx * r, p.y + ny * r, p.z + nz * r);
      nor.push(nx, ny, nz);
      const k = 0.86 + 0.14 * noise3(p.x * 40, p.y * 40 + ang, p.z * 40, seed) - 0.1 * (1 - clamp(p.y / 0.12)); // darker at the foot
      cl.push(colour.r * k, colour.g * k, colour.b * k);
    }
  }
  for (let i = 0; i < n - 1; i++) {
    for (let s = 0; s < sides; s++) {
      const a0 = i * sides + s; const a1 = i * sides + ((s + 1) % sides);
      const b0 = a0 + sides; const b1 = a1 + sides;
      idx.push(a0, a1, b0, a1, b1, b0); // wound outward
    }
  }
  return { pos, nor, cl, idx };
}

/** One lobe: an icosphere of the level's detail, pushed by noise, its normal soft (the lobe's and the mass's own). */
function lobe(L, detail, centre, rough, seed, shade) {
  const g = new THREE.IcosahedronGeometry(1, detail);
  const p = g.attributes.position;
  const pos = []; const nor = []; const cl = [];
  for (let i = 0; i < p.count; i++) {
    const dx = p.getX(i); const dy = p.getY(i); const dz = p.getZ(i);
    const k = L.r + lobeBump(dx + L.x * 3, dy + L.y * 3, dz + L.z * 3, L.r, rough, detail, seed);
    const x = L.x + dx * k; const y = L.y + dy * k; const z = L.z + dz * k;
    pos.push(x, y, z);
    let mx = x - centre.x; let my = (y - centre.y) * 1.2; let mz = z - centre.z;
    const ml = Math.hypot(mx, my, mz) || 1; mx /= ml; my /= ml; mz /= ml;
    const nx = dx * 0.4 + mx * 0.6; const ny = dy * 0.4 + my * 0.6; const nz = dz * 0.4 + mz * 0.6;
    const nl = Math.hypot(nx, ny, nz) || 1;
    nor.push(nx / nl, ny / nl, nz / nl);
    cl.push(...shade(x, y, z, dx, dy, dz));
  }
  g.dispose();
  return { pos, nor, cl, idx: null };
}

/** Packs parts (the wood's first) into one geometry with aBark. */
function pack(wood, leaves) {
  const parts = [...wood, ...leaves];
  let nv = 0; for (const q of parts) nv += q.pos.length / 3;
  const pos = new Float32Array(nv * 3); const nor = new Float32Array(nv * 3); const cl = new Float32Array(nv * 3); const bark = new Float32Array(nv);
  const idx = [];
  let o = 0;
  parts.forEach((q, pi) => {
    const n = q.pos.length / 3;
    pos.set(q.pos, o * 3); nor.set(q.nor, o * 3); cl.set(q.cl, o * 3);
    if (pi < wood.length) bark.fill(1, o, o + n);
    if (q.idx) for (const i of q.idx) idx.push(o + i);
    else for (let i = 0; i < n; i++) idx.push(o + i);
    o += n;
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
  g.setAttribute('color', new THREE.BufferAttribute(cl, 3));
  g.setAttribute('aBark', new THREE.BufferAttribute(bark, 1));
  g.setIndex(nv > 65535 ? new THREE.BufferAttribute(new Uint32Array(idx), 1) : new THREE.BufferAttribute(new Uint16Array(idx), 1));
  g.computeBoundingSphere(); g.computeBoundingBox();
  g.userData.tris = idx.length / 3;
  g.userData.barkN = wood.reduce((s, q) => s + q.pos.length / 3, 0);
  return g;
}

/**
 * The leaves' colour: the green darker low in the mass and on its underside (a cheap self-shade, about the green's
 * own value on average), and near, a few vertices half-way to the speck's colour (holly's berries, hawthorn's May
 * blossom: a hint of colour in the leaf, not a blot).
 */
function leafShade(leaf, speck, lowY, highY, seed, near) {
  const c = col(leaf);
  const sc = speck && near ? col(speck.hex) : null;
  return (x, y, z, dx, dy) => {
    const h = clamp((y - lowY) / Math.max(0.01, highY - lowY));
    const k = Math.max(0.5, (0.8 + 0.36 * h) * (0.9 + 0.1 * dy) * (1 + 0.08 * noise3(x * 13, y * 13, z * 13, seed)));
    if (sc && dy > 0 && noise3(x * 37, y * 37, z * 37, seed + 5) > 1 - speck.share * 5) {
      return [(c.r * k + sc.r) / 2, (c.g * k + sc.g) / 2, (c.b * k + sc.b) / 2];
    }
    return [c.r * k, c.g * k, c.b * k];
  };
}

/**
 * A tree of species sp (naturalform.js SPECIES) at level lod ('near', 'mid', 'far'), lobe layout seed. opts.leaf,
 * opts.bark: hex overrides (the maze's own greens, greyed with depth). One metre tall, on y = 0.
 */
export function treeGeometry(sp, lod, seed, opts = {}) {
  const D = DETAIL[lod];
  const leaf = opts.leaf ?? sp.leaf; const barkHex = opts.bark ?? sp.bark;
  const lobes = crownLobes(sp, lod, seed);
  const { pts, phase } = trunkSpine(sp, lod, seed, D.rings);
  const fork = pts[pts.length - 1];
  const barkC = col(barkHex);
  const wood = [tube(pts, (i, a) => trunkRadius(sp, pts[i].t, a, phase) * (lod === 'far' && pts[i].t > 0.5 ? 0.8 : 1), D.sides, barkC, seed)];
  for (const l of crownLimbs(sp, lod, seed, lobes, fork)) {
    const sp2 = [0, 0.5, 1].map((t) => ({ x: l.a[0] + (l.b[0] - l.a[0]) * t, y: l.a[1] + (l.b[1] - l.a[1]) * t + (t === 0.5 ? 0.012 : 0), z: l.a[2] + (l.b[2] - l.a[2]) * t }));
    wood.push(tube(sp2, (i) => l.r0 + (l.r1 - l.r0) * (i / 2), D.limbSides, barkC, seed + 1));
  }
  const { cy, ry } = sp.crown;
  const centre = { x: 0, y: cy, z: 0 };
  const shade = leafShade(leaf, sp.speck, cy - ry, cy + ry, seed, lod === 'near');
  const leaves = lobes.map((L, i) => lobe(L, L.core || L.tuft ? 0 : LOBE_DETAIL[lod], centre, sp.rough, seed + i * 13, shade));
  return pack(wood, leaves);
}

/** A bush (naturalform.js BUSHES) at a level and layout: a mound of lobes, about 2 m across and 1.7 m tall. */
export function bushGeometry(b, lod, seed, opts = {}) {
  const lobes = bushLobes(b, lod, seed);
  const centre = { x: 0, y: 0.55, z: 0 };
  const shade = leafShade(opts.leaf ?? b.leaf, b.speck, 0, 1.55, seed, lod === 'near');
  const leaves = lobes.map((L, i) => lobe(L, L.tuft ? 0 : BUSH_DETAIL[lod], centre, b.rough, seed + i * 17, shade));
  return pack([], leaves);
}

/**
 * The clipped hedge's block at a level: five faces (no floor) as grids on the 1.3 x 1.6 x 1.3 m block, each point
 * moved onto the rounded, bulging block (naturalform.js hedgePoint), coloured a little lighter at the top.
 */
export function hedgeGeometry(lod, seed, opts = {}) {
  const [sh, sv] = HEDGE.segs[lod];
  const near = lod === 'near';
  const c = col(opts.leaf ?? 0x3d9444);
  const hx = HEDGE.w / 2; const hz = HEDGE.d / 2; const H = HEDGE.h;
  const faces = [
    // [origin, u axis, v axis, normal, nu, nv]
    [[-hx, 0, hz], [2 * hx, 0, 0], [0, H, 0], [0, 0, 1], sh, sv],
    [[hx, 0, -hz], [-2 * hx, 0, 0], [0, H, 0], [0, 0, -1], sh, sv],
    [[hx, 0, hz], [0, 0, -2 * hz], [0, H, 0], [1, 0, 0], sh, sv],
    [[-hx, 0, -hz], [0, 0, 2 * hz], [0, H, 0], [-1, 0, 0], sh, sv],
    [[-hx, H, hz], [2 * hx, 0, 0], [0, 0, -2 * hz], [0, 1, 0], sh, sh],
  ];
  const parts = faces.map(([o, u, v, , nu, nv]) => {
    const pos = []; const nor = []; const cl = []; const idx = [];
    for (let j = 0; j <= nv; j++) {
      for (let i = 0; i <= nu; i++) {
        const s = i / nu; const t = j / nv;
        const x = o[0] + u[0] * s + v[0] * t; const y = o[1] + u[1] * s + v[1] * t; const z = o[2] + u[2] * s + v[2] * t;
        const q = hedgePoint(x, y, z, near, seed);
        pos.push(q[0], q[1], q[2]); nor.push(q[3], q[4], q[5]);
        const k = (0.78 + 0.3 * clamp(q[1] / H)) * (1 + 0.07 * noise3(q[0] * 11, q[1] * 11, q[2] * 11, seed));
        cl.push(c.r * k, c.g * k, c.b * k);
      }
    }
    for (let j = 0; j < nv; j++) {
      for (let i = 0; i < nu; i++) {
        const a = j * (nu + 1) + i; const b = a + 1; const c2 = a + nu + 1; const d = c2 + 1;
        idx.push(a, b, c2, b, d, c2);
      }
    }
    return { pos, nor, cl, idx };
  });
  return pack([], parts);
}
