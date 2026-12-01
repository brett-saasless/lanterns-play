// sea-3 fix-b (the owner's N3a, 2026-11-30: "a leather-bound log book instead of the crate look; the line visibly tied to it,
// with a sag that draws taut"): the ship's log and the whale line that hauls it, drawn for harpoonview.js createIron.
//
// The book: a folio log in brown calf, its boards a little proud of a cream page block (the pale fore edge and head read at
// a glance), a rounded spine in darker leather with four raised bands, a pale paper label on the front board, brass
// corners at the fore edge, and the line's end taken once round it and hitched on top (LOG_TIE, where the line leaves it).
// The tarred oilskin and the two marline bands it had (they read as a crate's straps) are gone. One geometry, vertex
// colours; its material keeps a constant wash of its own colour (no time term, as the figures' FIG_WASH), so it still
// reads as leather and paper in the landing's dark.
//
// The line: whale line, manila, about 24 mm through (a little stout, so it reads as rope and not a thread at 3 m): a run
// of thin open tubes between the points it is given, one instanced draw, the same wash. Unlit (no light), no texture.

import * as THREE from 'three';

export const LOG_BOOK = Object.freeze({ w: 0.22, h: 0.055, d: 0.3 }); // across the board (spine to fore edge), thick, along the spine
/** Where the line is hitched on the book, in the book's own frame (on top of its front board, at its middle). */
export const LOG_TIE = Object.freeze({ x: 0.01, y: LOG_BOOK.h / 2 + 0.018, z: 0 });
export const ROPE = Object.freeze({ r: 0.012, color: 0xc2ab7c, wash: 0.28 });

const CALF = 0x7a4826; const CALF_DARK = 0x4e2b15; const BAND = 0x33200f; const PAGES = 0xe4d8b2; const LABEL = 0xddd0a8; const BRASS = 0xb08a3c;

function painted(g, hex) {
  const n = g.attributes.position.count; const c = new THREE.Color(hex); const col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); if (g.attributes.uv) g.deleteAttribute('uv');
  return g;
}

/** The leather-bound log: one non-indexed geometry with position, normal and colour. */
export function logBookGeometry() {
  const B = LOG_BOOK; const parts = []; const t = 0.008; const o = 0.006; // a board's thickness; how far the boards stand proud of the pages
  const box = (w, h, d, x, y, z, hex) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); parts.push(painted(g, hex)); };
  box(B.w, t, B.d, 0, B.h / 2 - t / 2, 0, CALF); // the front board
  box(B.w, t, B.d, 0, -B.h / 2 + t / 2, 0, CALF); // the back board
  box(B.w - o - 0.01, B.h - 2 * t, B.d - 2 * o, o / 2 + 0.005, 0, 0, PAGES); // the page block: cream at the fore edge, head and tail
  { const sp = new THREE.CylinderGeometry(B.h / 2, B.h / 2, B.d, 8, 1, false, 0, Math.PI).toNonIndexed(); sp.rotateX(Math.PI / 2); sp.rotateZ(Math.PI); sp.translate(-B.w / 2, 0, 0); parts.push(painted(sp, CALF_DARK)); } // the rounded spine
  for (let i = 0; i < 4; i++) { const z = -B.d * 0.3 + (i * B.d * 0.6) / 3; box(0.012, B.h + 0.004, 0.012, -B.w / 2 - B.h / 2 + 0.004, 0, z, BAND); } // four raised bands across the spine
  box(B.w * 0.46, 0.002, B.d * 0.2, 0.02, B.h / 2 + 0.001, -B.d * 0.18, LABEL); // the paper label on the front board
  box(B.w * 0.36, 0.0025, 0.006, 0.02, B.h / 2 + 0.0015, -B.d * 0.18, BAND); // a ruled line across it, as a title would sit
  for (const z of [-1, 1]) { box(0.035, t + 0.003, 0.035, B.w / 2 - 0.016, B.h / 2 - t / 2, z * (B.d / 2 - 0.016), BRASS); box(0.035, t + 0.003, 0.035, B.w / 2 - 0.016, -B.h / 2 + t / 2, z * (B.d / 2 - 0.016), BRASS); } // brass corners at the fore edge
  box(B.w + 0.012, B.h + 0.012, 0.022, 0, 0, 0.04, ROPE.color); // the line's end, taken once round it
  box(0.04, 0.03, 0.04, LOG_TIE.x, LOG_TIE.y - 0.012, 0.04, ROPE.color); // and hitched on top
  const out = new THREE.BufferGeometry(); const pos = []; const nor = []; const col = [];
  for (const g of parts) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); g.dispose(); }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

/** A material that keeps `wash` of its own colour as a constant glow (no light; no time term). */
function washed(m, wash, key) {
  m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${wash.toFixed(2)};`); };
  m.customProgramCacheKey = () => key;
  return m;
}
/** The log's material: dull calf and paper (it was a wet, glossy oilskin), with its wash. */
export function logBookMaterial() { return washed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7, metalness: 0 }), 0.22, 'log-book-wash'); }

/**
 * The whale line: `max` points' worth of tube, one instanced draw. set(points, n) lays a tube between each pair of the
 * first n points ({ x, y, z }); the rest are hidden. `mesh.visible` is the caller's.
 */
export function createRope(max) {
  const geo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true); geo.translate(0, 0.5, 0);
  const mat = washed(new THREE.MeshStandardMaterial({ color: ROPE.color, roughness: 0.9, metalness: 0 }), ROPE.wash, 'whale-line-wash');
  const mesh = new THREE.InstancedMesh(geo, mat, Math.max(1, max - 1)); mesh.name = 'dock:line'; mesh.frustumCulled = false; mesh.visible = false;
  const up = new THREE.Vector3(0, 1, 0); const d = new THREE.Vector3(); const q = new THREE.Quaternion(); const m = new THREE.Matrix4(); const p = new THREE.Vector3(); const s = new THREE.Vector3();
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  function set(points, n) {
    for (let i = 0; i < max - 1; i++) {
      if (i + 1 >= n) { mesh.setMatrixAt(i, zero); continue; }
      const a = points[i]; const b = points[i + 1]; d.set(b.x - a.x, b.y - a.y, b.z - a.z); const L = d.length();
      if (L < 1e-5) { mesh.setMatrixAt(i, zero); continue; }
      q.setFromUnitVectors(up, d.multiplyScalar(1 / L)); p.set(a.x, a.y, a.z); s.set(ROPE.r, L * 1.02, ROPE.r);
      mesh.setMatrixAt(i, m.compose(p, q, s));
    }
    mesh.instanceMatrix.needsUpdate = true;
  }
  return { mesh, set };
}
