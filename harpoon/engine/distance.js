// sea-3, the atmosphere round (sea3-atmosphere-design-note.md, item 5: "Distance detail, hidden by the fog"). What the
// ship and the inn share to be cheap from far off and to drop out of the frame without a blink:
//   - sectionGeometry cuts a merged geometry along z into sections (the ship's aft, mid and fore), each a run of the
//     index with its own box, so one draw can leave out the sections that are behind the eye or off the screen;
//   - lodFade gives a material a dithered cross-fade (a 4 by 4 ordered dither on the screen): the near version's
//     fragments drop out as the far version's come in, each pixel drawn by exactly one of the two, so nothing pops;
//   - createLod steps the fades from the eye's distance (dockart.js lodBand, lodLatch, lodStep) and sets each
//     mesh's draw range from the frustum, with a box a section (a mast makes a sphere far too wide to cull by);
//   - fogNoiseOn makes a material's fog vary in space (dockart.js fogNoiseAt: two slow crossing waves; no texture and no
//     3D noise, so the phone tier pays two sines a pixel).
// Nothing here moves a collider, adds a light or reads a clock: every step takes its dt.

import * as THREE from 'three';
import { ATMO, lodLatch, lodStep, shipSection } from './dockart.js';

const tri = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;

/**
 * Re-orders `geo` in place into sections along z (dockart.js shipSection: 0 aft, 1 mid, 2 fore) by each triangle's
 * middle, gives every vertex its section in `aSec` (a vertex two sections share is doubled, so no triangle is half in
 * each), and returns the sections: [{ start, count, box }] (index range and local box; count 0 where a section is empty).
 */
export function sectionGeometry(geo, sectionOf = shipSection, offset = [0, 0, 0], scale = [1, 1, 1]) {
  const pos = geo.attributes.position;
  const idx = geo.index ? Array.from(geo.index.array) : Array.from({ length: pos.count }, (_, i) => i);
  const buckets = [[], [], []];
  for (let i = 0; i + 2 < idx.length; i += 3) {
    const z = ((pos.getZ(idx[i]) + pos.getZ(idx[i + 1]) + pos.getZ(idx[i + 2])) / 3) * scale[2] + offset[2];
    buckets[Math.max(0, Math.min(2, sectionOf(z)))].push(idx[i], idx[i + 1], idx[i + 2]);
  }
  const names = Object.keys(geo.attributes);
  const out = Object.fromEntries(names.map((n) => [n, []]));
  const sec = []; const index = []; const sections = [];
  let n = 0;
  buckets.forEach((b, s) => {
    const seen = new Map(); const start = index.length;
    const box = new THREE.Box3();
    for (const old of b) {
      let k = seen.get(old);
      if (k === undefined) {
        k = n++; seen.set(old, k); sec.push(s);
        for (const name of names) { const a = geo.attributes[name]; for (let c = 0; c < a.itemSize; c++) out[name].push(a.array[old * a.itemSize + c]); }
        box.expandByPoint(new THREE.Vector3(pos.getX(old), pos.getY(old), pos.getZ(old)));
      }
      index.push(k);
    }
    sections.push({ start, count: index.length - start, box });
  });
  for (const name of names) geo.setAttribute(name, new THREE.Float32BufferAttribute(out[name], geo.attributes[name].itemSize));
  geo.setAttribute('aSec', new THREE.Float32BufferAttribute(sec, 1));
  geo.setIndex(index);
  geo.boundingSphere = null; geo.boundingBox = null;
  return sections;
}

const BAYER = 'const float LOD_B[16] = float[16](0.0, 8.0, 2.0, 10.0, 12.0, 4.0, 14.0, 6.0, 3.0, 11.0, 1.0, 9.0, 15.0, 7.0, 13.0, 5.0);';
const keyOf = (mat) => { try { return typeof mat.customProgramCacheKey === 'function' ? String(mat.customProgramCacheKey()) : ''; } catch { return ''; } };

/**
 * The dithered cross-fade on `mat` (in place; the caller owns it: never one of the kit's shared materials). `fade` is
 * one shared uniform, { value: Vector3 } of the three sections' fades (0 the near version alone, 1 the far alone); a
 * geometry with no `aSec` reads the first. mode 'near' drops fragments as the fade rises, 'far' takes the same ones up.
 */
export function lodFade(mat, fade, mode = 'near') {
  const prev = mat.onBeforeCompile; const base = keyOf(mat);
  const cut = mode === 'far' ? 'lt >= vLodFade' : 'lt < vLodFade';
  mat.onBeforeCompile = (sh, r) => {
    if (typeof prev === 'function') prev.call(mat, sh, r);
    sh.uniforms.uLodFade = fade;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nattribute float aSec;\nuniform vec3 uLodFade;\nvarying float vLodFade;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLodFade = aSec < 0.5 ? uLodFade.x : (aSec < 1.5 ? uLodFade.y : uLodFade.z);');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\nvarying float vLodFade;\n${BAYER}`)
      .replace('#include <clipping_planes_fragment>', `#include <clipping_planes_fragment>\n  { ivec2 lp = ivec2(mod(gl_FragCoord.xy, 4.0)); float lt = (LOD_B[lp.y * 4 + lp.x] + 0.5) / 16.0; if (${cut}) discard; }`);
  };
  mat.customProgramCacheKey = () => `${base}|lod-${mode}`;
  return mat;
}

/** A clone of a kit material for one owner's own use (the map is shared; the clone is the owner's to patch and to free). */
export function ownClone(mat) {
  const c = mat.clone();
  if (mat.onBeforeCompile && mat.onBeforeCompile !== c.onBeforeCompile && Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile')) { c.onBeforeCompile = mat.onBeforeCompile; const k = keyOf(mat); c.customProgramCacheKey = () => k; }
  return c;
}

/** The fog's own time and strength, shared by every material fogNoiseOn patches: one clock for the whole dock. */
export const FOG_NOISE = { uAtmoT: { value: 0 }, uAtmoAmp: { value: 0 } };

/**
 * The fog on `mat` varies in space: its density at a fragment is the scene's times dockart.js fogNoiseAt at that
 * fragment's place on the ground. The world place is carried as a varying from the view position (through the
 * instance matrix, where there is one). A material with fog off, or one that is not three's own, is left alone.
 */
export function fogNoiseOn(mat) {
  if (!mat || mat.fog === false || mat.isShaderMaterial || mat.userData.fogNoise || !(mat.isMeshStandardMaterial || mat.isMeshBasicMaterial || mat.isMeshLambertMaterial || mat.isMeshPhongMaterial || mat.isPointsMaterial)) return mat;
  mat.userData.fogNoise = true;
  const prev = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null; const base = keyOf(mat);
  const [a, b] = ATMO.fogNoise.waves; const L = ATMO.fogNoise.lane; const f = (v) => v.toFixed(4);
  mat.onBeforeCompile = (sh, r) => {
    if (typeof prev === 'function') prev.call(mat, sh, r);
    sh.uniforms.uAtmoT = FOG_NOISE.uAtmoT; sh.uniforms.uAtmoAmp = FOG_NOISE.uAtmoAmp;
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAtmoXZ;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\n  vAtmoXZ = (mvPosition.xyz * mat3(viewMatrix) + cameraPosition).xz;');
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nvarying vec2 vAtmoXZ;\nuniform float uAtmoT;\nuniform float uAtmoAmp;')
      .replace('#include <fog_fragment>', `#ifdef USE_FOG
  #ifdef FOG_EXP2
    float atmoLane = 1.0 - (1.0 - smoothstep(${f(L.half)}, ${f(L.half + L.soft)}, abs(vAtmoXZ.x - ${f(L.x)}))) * smoothstep(${f(-L.z0)}, ${f(-L.z1)}, -vAtmoXZ.y);
    float atmoD = fogDensity * (1.0 + uAtmoAmp * atmoLane * smoothstep(${f(ATMO.fogNoise.near)}, ${f(ATMO.fogNoise.far)}, vFogDepth) * sin(${f(a.kx)} * vAtmoXZ.x + ${f(a.kz)} * vAtmoXZ.y + ${f(a.w)} * uAtmoT) * sin(${f(b.kx)} * vAtmoXZ.x + ${f(b.kz)} * vAtmoXZ.y - ${f(b.w)} * uAtmoT));
    float fogFactor = 1.0 - exp(-atmoD * atmoD * vFogDepth * vFogDepth);
  #else
    float fogFactor = smoothstep(fogNear, fogFar, vFogDepth);
  #endif
  gl_FragColor.rgb = mix(gl_FragColor.rgb, fogColor, fogFactor);
#endif`);
  };
  mat.customProgramCacheKey = () => `${base}|atmo-fog`;
  mat.needsUpdate = true;
  return mat;
}

/** Every material under `root` takes the varying fog (see fogNoiseOn). Returns how many were patched. */
export function fogNoiseUnder(root) {
  let n = 0;
  root.traverse((o) => {
    const m = o.material; if (!m) return;
    for (const one of Array.isArray(m) ? m : [m]) { if (one && one.userData && !one.userData.fogNoise) { fogNoiseOn(one); if (one.userData.fogNoise) n++; } }
  });
  return n;
}


/** The distance from a point to a box [x0, x1, y0, y1, z0, z1], metres (0 inside it). */
export function boxDistance(p, b) {
  const dx = Math.max(b[0] - p.x, 0, p.x - b[1]); const dy = Math.max(b[2] - p.y, 0, p.y - b[3]); const dz = Math.max(b[4] - p.z, 0, p.z - b[5]);
  return Math.hypot(dx, dy, dz);
}

/**
 * One object's near and far versions. `boxes` are the object's sections as [x0, x1, y0, y1, z0, z1] (one for the inn,
 * three for the ship): the eye's distance to each steps that section's fade. near(mesh) and far(mesh) register a mesh
 * (its geometry already through sectionGeometry, or whole: then it is section 0); always(mesh) registers one that is
 * never swapped (a lit thing: its light must stay constant) but is still left out of the frame by its own sphere.
 * update(camera, dt, band, shift) steps the fades and sets every mesh's draw range: the unbroken run of its sections that are
 * wanted (near: not wholly faded out; far: faded in at all) and inside the frustum. A mesh that casts a shadow keeps
 * its whole range in the shadow pass (onBeforeShadow), so a part behind the eye still throws its shadow forward.
 */
export function createLod(boxes) {
  const fade = { value: new THREE.Vector3(0, 0, 0) };
  const _frustum = new THREE.Frustum(); const _pv = new THREE.Matrix4(); const _box = new THREE.Box3(); const _v = new THREE.Vector3(); // made here, not at load: node's tests import this file with a stand-in for three
  const k = boxes.map(() => 0); const far = boxes.map(() => false); const dist = boxes.map(() => 0);
  const recs = []; let culled = 0; let shadowHooks = 0; let first = true;
  function reg(mesh, kind, sections) {
    mesh.updateWorldMatrix(true, false);
    const secs = (sections || [{ start: 0, count: tri(mesh.geometry) * 3, box: null }]).map((s) => {
      let box = s.box;
      if (!box) { mesh.geometry.computeBoundingBox(); box = mesh.geometry.boundingBox; }
      return { start: s.start, count: s.count, box: s.count ? box.clone().applyMatrix4(mesh.matrixWorld) : null };
    });
    const rec = { mesh, kind, secs, start: 0, count: Infinity, full: tri(mesh.geometry) * 3 };
    mesh.frustumCulled = true; mesh.userData.lod = true;
    if (mesh.castShadow) {
      mesh.onBeforeShadow = () => { shadowHooks++; mesh.geometry.setDrawRange(0, Infinity); };
      mesh.onBeforeRender = () => { mesh.geometry.setDrawRange(rec.start, rec.count); };
    }
    recs.push(rec);
    return mesh;
  }
  function update(camera, dt, band, shift = null) {
    camera.updateMatrixWorld();
    _frustum.setFromProjectionMatrix(_pv.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    _v.setFromMatrixPosition(camera.matrixWorld);
    if (shift) _v.sub(shift); // the object has slid (the harbour at cast-off): measure from where the eye stands beside it
    boxes.forEach((b, i) => {
      dist[i] = boxDistance(_v, b);
      far[i] = first ? dist[i] > (band[0] + band[1]) / 2 : lodLatch(far[i], dist[i], band); // the band is a latch: a fade once begun runs to its end
      k[i] = first ? (far[i] ? 1 : 0) : lodStep(k[i], far[i] ? 1 : 0, dt); // the first frame of a visit starts where it should be: nothing is on screen to pop
    });
    first = false;
    fade.value.set(k[0], k[boxes.length > 1 ? 1 : 0], k[boxes.length > 2 ? 2 : 0]);
    culled = 0;
    for (const rec of recs) {
      let a = -1; let z = -1;
      rec.secs.forEach((s, i) => {
        if (!s.count) return;
        const f = k[Math.min(i, k.length - 1)];
        const wanted = rec.kind === 'near' ? f < 1 : rec.kind === 'far' ? f > 0 : true;
        if (!wanted) return;
        _box.copy(s.box); if (shift) _box.translate(shift);
        if (!_frustum.intersectsBox(_box)) { culled++; return; }
        if (a < 0) a = i; z = i;
      });
      if (a < 0) {
        rec.start = 0; rec.count = 0;
        if (rec.mesh.castShadow && rec.kind !== 'far') rec.mesh.visible = true; else rec.mesh.visible = false; // a shadow caster stays in the shadow pass
      } else {
        rec.mesh.visible = true;
        rec.start = rec.secs[a].start; rec.count = rec.secs[z].start + rec.secs[z].count - rec.start;
      }
      rec.mesh.geometry.setDrawRange(rec.start, rec.count);
    }
  }
  return {
    fade, near: (m, s) => reg(m, 'near', s), far: (m, s) => reg(m, 'far', s), always: (m, s) => reg(m, 'always', s), update,
    reset() { first = true; },
    probe: () => ({ fades: k.slice(), dist: dist.slice(), culled, shadowHooks, meshes: recs.length }),
    /** The triangles the registered meshes would draw this frame, by kind (the pass reads the far share from it). */
    tris: () => { const out = { near: 0, far: 0, always: 0 }; for (const r of recs) if (r.mesh.visible) out[r.kind] += Math.min(r.count, r.full) / 3; return out; },
    full: () => { const out = { near: 0, far: 0, always: 0 }; for (const r of recs) out[r.kind] += r.full / 3; return out; },
  };
}

/** A geometry painted one colour (a `color` attribute), for the far versions' single vertex-coloured draw. */
export function paint(geo, color) {
  const n = geo.attributes.position.count; const c = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { c[i * 3] = color.r; c[i * 3 + 1] = color.g; c[i * 3 + 2] = color.b; }
  geo.setAttribute('color', new THREE.Float32BufferAttribute(c, 3));
  return geo;
}

/** Joins painted geometries (position, normal, color) into one indexed geometry. */
export function mergePainted(list) {
  const pos = []; const nor = []; const col = []; const idx = []; let base = 0;
  for (const g of list) {
    const p = g.attributes.position; const n = g.attributes.normal; const c = g.attributes.color;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n ? n.getX(i) : 0, n ? n.getY(i) : 1, n ? n.getZ(i) : 0); col.push(c ? c.getX(i) : 0.5, c ? c.getY(i) : 0.5, c ? c.getZ(i) : 0.5); }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base); else for (let i = 0; i < p.count; i++) idx.push(base + i);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  out.setIndex(idx);
  return out;
}

/**
 * The tone a kit material reads as from far off: its map's mean colour times its own colour, so a far version painted
 * with it sits in the fog as the near one does. Falls back to `fallback` (a hex) where there is no canvas to read.
 */
export function meanTone(mat, fallback = 0x808080) {
  const out = new THREE.Color(fallback);
  try {
    const img = mat && mat.map && mat.map.image;
    if (!img || typeof document === 'undefined') return mat && mat.color && !mat.map ? out.copy(mat.color) : out;
    const c = document.createElement('canvas'); c.width = 8; c.height = 8;
    const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, 8, 8);
    const d = g.getImageData(0, 0, 8, 8).data; let r = 0; let gg = 0; let b = 0;
    for (let i = 0; i < d.length; i += 4) { r += d[i]; gg += d[i + 1]; b += d[i + 2]; }
    const n = d.length / 4;
    out.setRGB(r / n / 255, gg / n / 255, b / n / 255, THREE.SRGBColorSpace);
    if (mat.color) out.multiply(mat.color);
  } catch { /* the fallback stands */ }
  return out;
}

export { ATMO };
