// sea-2 R7 (02-design.md, Components, wave 1): the dock's hatch textures. One canvas per material kind,
// cut from dockart.js's hatchPlan (the strokes are planned there, pure and seeded; this file only inks them),
// 512 px on the desktop tier and 256 on the phone tier. The one canvas is both the colour map and the bump
// map: an engraved line is dark and cut in. `water` takes no map (the one blank thing). One shared material
// per kind. A failed canvas falls back to that kind's flat colour only; the other kinds are untouched.

import * as THREE from 'three';
import { HATCH_KINDS, hatchPlan } from './dockart.js';

// ground and ink, from the palette (UI direction): lamp-black ink, tar brown, whalebone, plate paper, brass.
const STYLE = Object.freeze({
  timber: { ground: '#3b2a1e', ink: '#14110f' }, plank: { ground: '#5a4330', ink: '#14110f' },
  cobble: { ground: '#4a413a', ink: '#14110f' }, brick: { ground: '#5a3a2e', ink: '#14110f' },
  canvas: { ground: '#d9cfb8', ink: '#3b2a1e' }, tarredRope: { ground: '#2a2018', ink: '#14110f' },
  brass: { ground: '#b08a3c', ink: '#3b2a1e' }, bone: { ground: '#e6ddc6', ink: '#3b2a1e' },
  steelPlate: { ground: '#3a3f40', ink: '#14110f' }, newsprint: { ground: '#d9cfb8', ink: '#14110f' },
});

/** Metres of world one unit tile covers, per kind. A plank's width is 0.18 m, so the plank tile (four joints deep) is 0.36 by 0.72 m cut to 0.36. */
export const TILE = Object.freeze({
  timber: 0.9, plank: 0.36, cobble: 1.0, brick: 1.2, canvas: 0.6, tarredRope: 0.4, brass: 0.4, bone: 0.8, steelPlate: 1.0, newsprint: 0.3,
});

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

function inkCanvas(kind, size, seed) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  const st = STYLE[kind];
  g.fillStyle = st.ground;
  g.fillRect(0, 0, size, size);
  const plan = hatchPlan(kind, seed);
  g.strokeStyle = st.ink;
  g.lineCap = 'round';
  g.globalAlpha = 0.85;
  const k = size / 512; // line weights are written for a 512 map
  for (const s of [...plan.strokes, ...plan.cross]) {
    g.lineWidth = Math.max(1, s.w * 2.2 * k);
    g.beginPath();
    g.moveTo(s.x0 * size, s.y0 * size);
    g.lineTo(s.x1 * size, s.y1 * size);
    g.stroke();
    if (Math.abs(s.x1 - s.x0) + Math.abs(s.y1 - s.y0) < 0.004) { g.beginPath(); g.arc(s.x0 * size, s.y0 * size, g.lineWidth * 1.2, 0, Math.PI * 2); g.fill(); } // a rivet
  }
  return c;
}

export function createEngraving(tier) {
  const t0 = now();
  const size = tier && tier.mapSize ? tier.mapSize : 512;
  const mats = {};
  const textures = [];
  for (const [i, kind] of HATCH_KINDS.entries()) {
    if (kind === 'water') continue;
    const st = STYLE[kind];
    try {
      const tex = new THREE.CanvasTexture(inkCanvas(kind, size, 100 + i));
      tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.RepeatWrapping;
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      textures.push(tex);
      mats[kind] = new THREE.MeshStandardMaterial({ map: tex, bumpMap: tex, bumpScale: 1.2, roughness: kind === 'brass' || kind === 'steelPlate' ? 0.5 : 0.88, metalness: kind === 'brass' ? 0.55 : kind === 'steelPlate' ? 0.4 : 0 });
    } catch (err) {
      console.warn(`the ${kind} engraving is not cut, flat colour used:`, err && err.message);
      mats[kind] = new THREE.MeshStandardMaterial({ color: st.ground, roughness: 0.9 });
    }
  }
  return {
    mats, ms: now() - t0,
    dispose() { for (const t of textures) t.dispose(); for (const m of Object.values(mats)) m.dispose(); },
  };
}

/** Scales a plane's UVs so one tile covers `tile` metres. */
export function tilePlane(geo, w, h, tile) {
  const uv = geo.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (w / tile), uv.getY(i) * (h / tile));
  return geo;
}

/** Scales a box's UVs face by face (px, nx, py, ny, pz, nz), so the line weight is the same on every face. */
export function tileBox(geo, w, h, d, tile) {
  const uv = geo.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) {
    const i = f * 4 + v;
    uv.setXY(i, uv.getX(i) * (dims[f][0] / tile), uv.getY(i) * (dims[f][1] / tile));
  }
  return geo;
}

/** Joins geometries that carry position, normal and uv into one (sculpt.js merge drops uv). One draw for the lot. */
export function mergeGeo(list) {
  const pos = []; const nor = []; const uv = []; const idx = []; let base = 0;
  for (const g0 of list) {
    const g = g0; // indexed or not, both are read below
    const p = g.attributes.position; const n = g.attributes.normal; const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base); else for (let i = 0; i < p.count; i++) idx.push(base + i);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

/** A tiled box from its corners: x0..x1, y0..y1, z0..z1 (metres), one tile of `kind` per TILE[kind] metres on every face. */
export function slab(kind, x0, x1, y0, y1, z0, z1) {
  const w = x1 - x0; const h = y1 - y0; const d = z1 - z0;
  const g = tileBox(new THREE.BoxGeometry(w, h, d), w, h, d, TILE[kind]);
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return g;
}

/** A thin round line from a to b ([x, y, z] each), UVs run along its length at one tile of `kind` per TILE[kind] metres. */
export function strand(kind, a, b, r = 0.025, sides = 5) {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
  const len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, sides, 1, false);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.3, uv.getY(i) * (len / TILE[kind]));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}
