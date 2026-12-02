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
  // sea-3 wave 2 (02-design.md, Figures on the sculpt kit; R24): the dock figures' one shared material. Vertex colour,
  // with the `canvas` kind's hatch inked in: the object-space position is carried as a varying (after <begin_vertex>,
  // through the instance matrix for the kit's instanced limbs) and diffuseColor is multiplied by a hatch term (after
  // <color_fragment>) sampled on the figure's dominant planes. The hatch fades out between 6 and 8 m of the eye
  // (CAST.faceHatchMaxDist), read in the shader from the fragment's own view distance, so four figures at four
  // distances share the one material. Made once, on first call; a failure returns a plain vertex-colour material.
  // The head's meshes take two plain sisters of it ('face' for skull and jaw, 'gloss' for the eyes): no hatch, since the
  // face is drawn by form and vertex colour alone, but the same constant wash. The wash (FIG_WASH of the surface's own
  // colour, a baked wash under the 0.34 cap, no time term) stands in for the sky fill the lamp pools gave up (R27), so
  // a figure still reads as cloth, skin and beard at 3 m rather than as a cut-out.
  const FIG_WASH = 0.22;
  const figMats = {};
  function figureMaterial(kind = 'body') {
    if (figMats[kind]) return figMats[kind];
    const body = kind === 'body';
    const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: kind === 'gloss' ? 0.24 : kind === 'face' ? 0.62 : 0.86, metalness: 0, side: body ? THREE.DoubleSide : THREE.FrontSide });
    figMats[kind] = m;
    try {
      const hatch = body && mats.canvas && mats.canvas.map ? mats.canvas.map : null;
      const uni = { uFigHatch: { value: hatch }, uFigScale: { value: 1 / 0.22 }, uFigWash: { value: FIG_WASH } };
      m.onBeforeCompile = (shader) => {
        Object.assign(shader.uniforms, uni);
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform float uFigWash;')
          .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * uFigWash;');
        if (!hatch) return;
        shader.vertexShader = shader.vertexShader
          .replace('#include <common>', '#include <common>\nvarying vec3 vFigPos;\nvarying vec3 vFigNor;')
          .replace('#include <begin_vertex>', '#include <begin_vertex>\n#ifdef USE_INSTANCING\n  vFigPos = (instanceMatrix * vec4(transformed, 1.0)).xyz; vFigNor = mat3(instanceMatrix) * objectNormal;\n#else\n  vFigPos = transformed; vFigNor = objectNormal;\n#endif');
        shader.fragmentShader = shader.fragmentShader
          .replace('#include <common>', '#include <common>\nuniform sampler2D uFigHatch;\nuniform float uFigScale;\nvarying vec3 vFigPos;\nvarying vec3 vFigNor;')
          .replace('#include <color_fragment>', `#include <color_fragment>
  {
    vec3 fw = abs(normalize(vFigNor)); fw = fw * fw * fw * fw; fw /= max(1e-4, fw.x + fw.y + fw.z);
    float fh = texture2D(uFigHatch, vFigPos.zy * uFigScale).g * fw.x + texture2D(uFigHatch, vFigPos.xz * uFigScale).g * fw.y + texture2D(uFigHatch, vFigPos.xy * uFigScale).g * fw.z;
    float fk = 1.0 - smoothstep(6.0, 8.0, length(vViewPosition));
    diffuseColor.rgb *= mix(1.0, 0.6 + 0.4 * clamp(fh / 0.78, 0.0, 1.0), fk);
  }`);
      };
      m.customProgramCacheKey = () => `dock-figure-${kind}-${hatch ? 'hatch' : 'plain'}`;
    } catch (err) {
      console.warn('the figures take no hatch, plain colour used:', err && err.message);
      m.onBeforeCompile = () => {};
    }
    return m;
  }
  return {
    mats, ms: now() - t0, figureMaterial,
    dispose() { for (const t of textures) t.dispose(); for (const m of Object.values(mats)) m.dispose(); for (const m of Object.values(figMats)) m.dispose(); },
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

// ---- sea-3 wave 1 (02-design.md, The geometry kit): depth under the line --------------------------------------
// Beside the maps, as stone.js pairs its ashlar with cut geometry: planking, setts, moulding, chamfer and lapped.
// Each returns one mergeable geometry (position, normal, uv at TILE scale) that mergeGeo joins into one draw. The
// engraved canvases are unchanged; the line now sits on a form. Seeded only (no clock, no built-in random).

/** A tiny seeded source for the kit's own jitter (mulberry32). */
function seeded(seed) {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}

/** Flat-shaded faces into one non-indexed geometry: tri(a, b, c, ua, ub, uc), quad(a, b, c, d, ua, ub, uc, ud) (counter-clockwise from outside). */
function faces() {
  const pos = []; const nor = []; const uv = [];
  const e1 = new THREE.Vector3(); const e2 = new THREE.Vector3();
  function tri(a, b, c, ua, ub, uc) {
    e1.set(b[0] - a[0], b[1] - a[1], b[2] - a[2]); e2.set(c[0] - a[0], c[1] - a[1], c[2] - a[2]);
    e1.cross(e2); const l = e1.length() || 1; e1.multiplyScalar(1 / l);
    for (const [p, u] of [[a, ua], [b, ub], [c, uc]]) { pos.push(p[0], p[1], p[2]); nor.push(e1.x, e1.y, e1.z); uv.push(u[0], u[1]); }
  }
  return {
    tri,
    quad(a, b, c, d, ua, ub, uc, ud) { tri(a, b, c, ua, ub, uc); tri(a, c, d, ua, uc, ud); },
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      return g;
    },
  };
}

/**
 * Extrudes a 2D section along a straight run. section: [[a, b], ...] in the run's cross axes (counter-clockwise seen
 * from the run's end); place(a, b, s) -> [x, y, z] maps a section point at distance s along the run. `closed` joins
 * the last point to the first; `caps` closes the two ends with a fan. uv: u along the run, v round the section, both
 * in metres over `tile`.
 */
function extrude(F, section, len, place, { closed = true, caps = true, tile = 1, u0 = 0, v0 = 0 } = {}) {
  const n = section.length; const edges = closed ? n : n - 1;
  let per = v0;
  for (let i = 0; i < edges; i++) {
    const p = section[i]; const q = section[(i + 1) % n];
    const seg = Math.hypot(q[0] - p[0], q[1] - p[1]);
    const va = per / tile; const vb = (per + seg) / tile; per += seg;
    F.quad(place(p[0], p[1], 0), place(q[0], q[1], 0), place(q[0], q[1], len), place(p[0], p[1], len), [u0, va], [u0, vb], [u0 + len / tile, vb], [u0 + len / tile, va]);
  }
  if (caps) {
    const c = section.reduce((m, p) => [m[0] + p[0] / n, m[1] + p[1] / n], [0, 0]);
    for (let i = 0; i < (closed ? n : n - 1); i++) {
      const p = section[i]; const q = section[(i + 1) % n];
      const uvOf = (x) => [x[0] / tile, x[1] / tile];
      F.tri(place(c[0], c[1], 0), place(q[0], q[1], 0), place(p[0], p[1], 0), uvOf(c), uvOf(q), uvOf(p));
      F.tri(place(c[0], c[1], len), place(p[0], p[1], len), place(q[0], q[1], len), uvOf(c), uvOf(p), uvOf(q));
    }
  }
}

/** The run of a box: its longest axis, and the two cross axes in counter-clockwise order. */
function runOf(x0, x1, y0, y1, z0, z1) {
  const w = x1 - x0; const h = y1 - y0; const d = z1 - z0;
  if (w >= h && w >= d) return { len: w, a: [y0, y1], b: [z0, z1], place: (a, b, s) => [x0 + s, a, b] };
  if (d >= h) return { len: d, a: [x0, x1], b: [y0, y1], place: (a, b, s) => [a, b, z0 + s] };
  return { len: h, a: [z0, z1], b: [x0, x1], place: (a, b, s) => [b, y0 + s, a] };
}

/** `slab` with its long edges cut back by `c` (12 mm by default), so a beam or a pile catches a lit edge and a dark one. */
export function chamfer(kind, x0, x1, y0, y1, z0, z1, c = 0.012) {
  const r = runOf(x0, x1, y0, y1, z0, z1);
  const [a0, a1] = r.a; const [b0, b1] = r.b;
  const k = Math.min(c, (a1 - a0) * 0.3, (b1 - b0) * 0.3);
  const sec = [[a0 + k, b0], [a1 - k, b0], [a1, b0 + k], [a1, b1 - k], [a1 - k, b1], [a0 + k, b1], [a0, b1 - k], [a0, b0 + k]];
  const F = faces();
  extrude(F, sec, r.len, r.place, { tile: TILE[kind] || 1 });
  return F.geo();
}

/**
 * Lays boards one by one over x0..x1, z0..z1 with their tops at y: each a chamfered board `board` wide (two side by
 * side on the phone tier: `pairs`), its own seeded length (butt joints staggered), `gap` between boards, `thick`
 * deep, and a 2 to 4 mm lift at one end on a seeded few. `run` 'x' or 'z' is the boards' length direction.
 * Returns { geo, backing }: backing is the lamp-black plane 30 mm below the tops that the gaps show (null if
 * `backing: false`, the one place a gap is a real hole).
 */
export function planking({ x0, x1, z0, z1, y = 0, board = 0.18, gap = 0.006, thick = 0.05, run = 'x', pairs = false, seed = 1, backing = true, lengths = [2.4, 4.2] }) {
  const rng = seeded(seed);
  const F = faces();
  const bw = pairs ? board * 2 : board;
  const along = run === 'x' ? [x0, x1] : [z0, z1];
  const across = run === 'x' ? [z0, z1] : [x0, x1];
  const c = Math.min(0.008, bw * 0.08);
  const T = TILE.plank;
  for (let k = 0, a = across[0]; a + bw * 0.5 < across[1]; k++, a += bw + gap) {
    const aw = Math.min(bw, across[1] - a);
    let s = along[0] - rng() * (lengths[1] - lengths[0]);
    const uOff = (k * 0.5) % 1;
    while (s < along[1]) {
      const L = lengths[0] + rng() * (lengths[1] - lengths[0]);
      const s0 = Math.max(along[0], s); const s1 = Math.min(along[1], s + L);
      s += L + gap;
      if (s1 - s0 < 0.05) continue;
      const lift = rng() < 0.12 ? 0.002 + rng() * 0.002 : 0;
      const liftEnd = rng() < 0.5 ? 0 : 1;
      const len = s1 - s0;
      const sec0 = [[0, -thick], [aw, -thick], [aw, -c], [aw - c, 0], [c, 0], [0, -c]];
      const sec = run === 'x' ? sec0.reverse() : sec0; // outward faces either way (the cross axes swap with the run)
      const place = (u, v, t) => {
        const yy = y + v + lift * (liftEnd ? t / len : 1 - t / len);
        return run === 'x' ? [s0 + t, yy, a + u] : [a + u, yy, s0 + t];
      };
      const F2 = faces();
      extrude(F2, sec, len, place, { closed: false, caps: true, tile: T });
      // the grain runs along the board, kept between the map's painted butt joints (they are geometry now)
      const g = F2.geo(); const uv = g.attributes.uv; const p = g.attributes.position;
      for (let i = 0; i < uv.count; i++) {
        const t = (run === 'x' ? p.getX(i) : p.getZ(i)) - s0; const u = (run === 'x' ? p.getZ(i) : p.getX(i)) - a;
        uv.setXY(i, uOff + u / T, 0.135 + 0.23 * Math.max(0, Math.min(1, t / len)) + (k % 3));
      }
      appendGeo(F, g);
    }
  }
  const geo = F.geo();
  let back = null;
  if (backing) {
    back = new THREE.PlaneGeometry(x1 - x0, z1 - z0); back.rotateX(-Math.PI / 2); back.translate((x0 + x1) / 2, y - 0.03, (z0 + z1) / 2);
  }
  return { geo, backing: back };
}

/** Appends a non-indexed geometry's triangles to a face builder (keeps their normals and uv). */
function appendGeo(F, g) {
  const p = g.attributes.position; const u = g.attributes.uv;
  for (let i = 0; i < p.count; i += 3) {
    const v = (j) => [p.getX(i + j), p.getY(i + j), p.getZ(i + j)]; const t = (j) => [u.getX(i + j), u.getY(i + j)];
    F.tri(v(0), v(1), v(2), t(0), t(1), t(2));
  }
}

/** Distance from (x, z) to the segment a-b ([x, z] each). */
function segDist(x, z, a, b) {
  const dx = b[0] - a[0]; const dz = b[1] - a[1]; const l2 = dx * dx + dz * dz || 1;
  const t = Math.max(0, Math.min(1, ((x - a[0]) * dx + (z - a[1]) * dz) / l2));
  return Math.hypot(x - (a[0] + dx * t), z - (a[1] + dz * t));
}

/**
 * The cobble: a grid of domed setts over rect {minX, maxX, minZ, maxZ}, `size` [across x, along z] with a seeded 8
 * percent size variation and a recessed joint. A sett is cut only where `near(x, z)` says so (within the tier's band
 * of a walkable line); `verts` (3 or 5) is its grid a side. The dome's normals are the dome's own, so a 3 by 3 sett
 * still rakes the light. Each sett's uv takes one stone of the cobble map, so the hatch crosses the dome. Returns
 * one geometry (indexed), or null when nothing was near.
 */
export function setts({ rect, size = [0.11, 0.18], dome = 0.02, joint = 0.008, verts = 3, near = () => true, y = 0.003, seed = 7, backing = null }) {
  const rng = seeded(seed);
  const pos = []; const nor = []; const uv = []; const idx = [];
  const n = Math.max(2, verts | 0);
  for (let r = 0, z = rect.minZ; z < rect.maxZ - 0.02; r++) {
    const sz = size[1] * (0.92 + rng() * 0.16);
    const off = (r % 2) * size[0] * 0.5; // a running bond
    for (let x = rect.minX - off; x < rect.maxX - 0.02; ) {
      const sx = size[0] * (0.92 + rng() * 0.16);
      const ax = Math.max(rect.minX, x) + joint / 2; const bx = Math.min(rect.maxX, x + sx) - joint / 2;
      const az = z + joint / 2; const bz = Math.min(rect.maxZ, z + sz) - joint / 2;
      x += sx;
      if (bx - ax < 0.03 || bz - az < 0.03 || !near((ax + bx) / 2, (az + bz) / 2)) continue;
      const h = dome * (0.8 + rng() * 0.4);
      if (backing) backing.push([ax - joint / 2 - 0.002, bx + joint / 2 + 0.002, az - joint / 2 - 0.002, bz + joint / 2 + 0.002]);
      const cu = (Math.floor(rng() * 5) + 0.5) / 5; const cv = (Math.floor(rng() * 5) + 0.5) / 5;
      const base = pos.length / 3;
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
        const fu = i / (n - 1); const fv = j / (n - 1); const du = fu * 2 - 1; const dv = fv * 2 - 1;
        const k = Math.max(0, 1 - du * du) * Math.max(0, 1 - dv * dv); // the dome, 1 at the centre, 0 at the edge
        pos.push(ax + (bx - ax) * fu, y + h * k, az + (bz - az) * fv);
        // the dome's slope: d/du of h(1-u^2)(1-v^2) over the sett's half widths
        const gx = (-2 * du * (1 - dv * dv) * h) / ((bx - ax) / 2); const gz = (-2 * dv * (1 - du * du) * h) / ((bz - az) / 2);
        const l = Math.hypot(gx, 1, gz) || 1; nor.push(-gx / l, 1 / l, -gz / l);
        uv.push(cu + du * 0.1, cv + dv * 0.1);
      }
      for (let j = 0; j < n - 1; j++) for (let i = 0; i < n - 1; i++) {
        const a = base + j * n + i; const b = a + 1; const c = a + n; const d = c + 1;
        idx.push(a, c, b, b, c, d);
      }
    }
    z += sz;
  }
  if (!idx.length) return null;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** The lamp-black joint under a set of setts (the rectangles `setts` collected in its `backing` list), `y` metres up. */
export function jointPlane(rects, y = 0.001) {
  const pos = []; const nor = []; const uv = []; const idx = [];
  for (const [x0, x1, z0, z1] of rects) {
    const b = pos.length / 3;
    pos.push(x0, y, z0, x1, y, z0, x0, y, z1, x1, y, z1); nor.push(0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0); uv.push(0, 0, 1, 0, 0, 1, 1, 1);
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** A `near` test for setts: within `band` metres of any of `lines` ([[x, z], [x, z]] segments). */
export function nearLines(lines, band) {
  return (x, z) => lines.some(([a, b]) => segDist(x, z, a, b) <= band);
}

/** The moulding profiles, [out, up] in metres from the wall face (a section seen end on). */
export const PROFILE = Object.freeze({
  bead: Object.freeze([[0, 0], [0.012, 0.004], [0.022, 0.016], [0.024, 0.03], [0.02, 0.044], [0.01, 0.054], [0, 0.058]]),
  ogee: Object.freeze([[0, 0], [0.03, 0], [0.034, 0.014], [0.028, 0.03], [0.016, 0.044], [0.012, 0.06], [0.02, 0.074], [0.022, 0.09], [0, 0.09]]),
  chamferStop: Object.freeze([[0, 0], [0.04, 0], [0.04, 0.03], [0.02, 0.05], [0, 0.05]]),
});

/**
 * Sweeps a profile along a polyline `points` ([x, y, z] each) lying on a wall whose outward normal is `out`
 * ([x, y, z], unit): door and window surrounds, a sign's frame, a rail cap. The profile's `up` axis is the side of
 * the path given by `side` ('left' or 'right' of the run, seen from outside). uv runs along its length.
 */
export function moulding(points, profile = 'bead', { out = [1, 0, 0], kind = 'timber', side = 'left', scale = 1 } = {}) {
  const prof = (PROFILE[profile] || PROFILE.bead).map(([o, u]) => [o * scale, u * scale]);
  const F = faces();
  const O = new THREE.Vector3(...out).normalize();
  let u0 = 0;
  for (let i = 0; i < points.length - 1; i++) {
    const A = new THREE.Vector3(...points[i]); const B = new THREE.Vector3(...points[i + 1]);
    const dir = B.clone().sub(A); const len = dir.length(); if (len < 1e-4) continue; dir.normalize();
    const up = new THREE.Vector3().crossVectors(O, dir).multiplyScalar(side === 'left' ? 1 : -1);
    const sec = side === 'left' ? prof.slice().reverse() : prof; // outward faces on either side
    const place = (o, u, s) => { const p = A.clone().addScaledVector(dir, s).addScaledVector(O, o).addScaledVector(up, u); return [p.x, p.y, p.z]; };
    extrude(F, sec.map(([o, u]) => [o, u]), len, place, { closed: true, caps: true, tile: TILE[kind] || 1, u0 });
    u0 += len / (TILE[kind] || 1);
  }
  return F.geo();
}

/**
 * Lofts overlapping strakes: `profile` is the section of the surface, [out, up] points from bottom to top, swept
 * straight along `run` ([x, y, z] start and end, the surface's outward normal `out`); it is cut into `strakes` bands,
 * each standing `lap` proud of the one above at its lower edge, its edge face turned down. The hull's planking
 * (wave 3) and the pattern nautilus.js follows for its plates (wave 2).
 */
export function lapped({ profile, strakes = 6, lap = 0.03, run = [[0, 0, 0], [1, 0, 0]], out = [0, 0, 1], kind = 'timber' }) {
  const F = faces();
  const A = new THREE.Vector3(...run[0]); const B = new THREE.Vector3(...run[1]);
  const dir = B.clone().sub(A); const len = dir.length(); dir.normalize();
  const O = new THREE.Vector3(...out).normalize(); const U = new THREE.Vector3().crossVectors(dir, O).normalize().multiplyScalar(-1);
  // arc-length samples of the profile
  const pts = profile.map(([o, u]) => [o, u]);
  const at = (f) => { const i = Math.min(pts.length - 2, Math.floor(f * (pts.length - 1))); const t = f * (pts.length - 1) - i; return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t]; };
  for (let s = 0; s < strakes; s++) {
    const f0 = s / strakes; const f1 = (s + 1) / strakes;
    const lo = at(f0); const hi = at(Math.min(1, f1 + 0.15 / strakes));
    const sec = [[lo[0], lo[1]], [lo[0] + lap, lo[1]], [hi[0] + lap * 0.15, hi[1]], [hi[0], hi[1]]].reverse();
    const place = (o, u, t) => { const p = A.clone().addScaledVector(dir, t).addScaledVector(O, o).addScaledVector(U, u); return [p.x, p.y, p.z]; };
    extrude(F, sec, len, place, { closed: true, caps: false, tile: TILE[kind] || 1 });
  }
  return F.geo();
}
