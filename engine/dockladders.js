// dock-swim (the owner, 2026-11-30, about 21:15 PST: "if you fall in off the dock the user should end up in the water and have to
// swim to a laddr at the dock near where he fell in to climb out"): the dock's five ladders, drawn on the logic's own places
// (dockmap.js LADDERS), and the splash a fall in makes on the water.
//
// A ladder is a wharf's: two tarred timber stiles bolted to the face (on the quay's walers, on the landing's fascia), iron
// rungs every 0.3 m (the logic's own rung, the climb's step) worn bright, and a pair of whitewashed hand-irons over the edge to hold at
// the top. Below the tide line the timber is green with weed and wet-dark for a metre over it; the stiles' heads are
// whitewashed, as a wharf's ladder head is, so it is found from the quay and from the water in the fog. A pale wash lies
// round each stile at the waterline. All of it is one merged mesh on one material (vertex colours, no texture, no light):
// one draw, hidden while the warden is aboard, in the cabin or in the inn (the deck's view takes none of it).
// The splash: two rings of broken water running out from where he went in (sim.waves.swim.splash), spreading and fading
// over dock.js SWIM.splash seconds: one more draw, only while it plays.

import * as THREE from 'three';
import { LADDERS, SEA_Y } from '../logic/dockmap.js';
import { SWIM } from '../logic/dock.js';

/** The drawing's own numbers (metres): stile section, the stiles' spread, rung radius, hand-iron height and reach, the foot under the water, the bands. */
export const LADDER_ART = Object.freeze({
  stileOut: 0.08, stileWide: 0.07, spread: 0.44, rung: 0.017, rungSegs: 6, hand: { quay: 0.85, landing: 0.7, pierEnd: 0.7 }, handBack: 0.28,
  foot: SEA_Y - 0.55, weedTo: SEA_Y + 0.3, wetTo: SEA_Y + 1.0, whiteTop: 0.35, washR: 0.11,
});
// the rungs are worn bright where hands and boots go (pale iron), the hand-irons and the stiles' heads whitewashed: what the eye finds in the fog
const COL = Object.freeze({ timber: 0x5a4332, wet: 0x33271d, weed: 0x35562e, iron: 0x8a857c, ironWet: 0x6c6a63, white: 0xd6cfbd, wash: 0x7d8a83 });

/** Colours every vertex of g one colour. */
function paint(g, hex) {
  const p = g.attributes.position; const c = new Float32Array(p.count * 3); const k = new THREE.Color(hex);
  for (let i = 0; i < p.count; i++) { c[i * 3] = k.r; c[i * 3 + 1] = k.g; c[i * 3 + 2] = k.b; }
  g.setAttribute('color', new THREE.BufferAttribute(c, 3));
  return g;
}
const flat = (g) => (g.index ? g.toNonIndexed() : g);
/** The timber's colour at height y: whitewashed at the head (over whiteFrom), weed under the tide line, wet-dark a metre over it, else tarred timber. */
function timberAt(y, whiteFrom) {
  if (y >= whiteFrom) return COL.white;
  return y < LADDER_ART.weedTo ? COL.weed : y < LADDER_ART.wetTo ? COL.wet : COL.timber;
}

/** A box from (x0, y0, z0) to (x1, y1, z1), cut into bands at the tide line, the wet line and the whitewash, each its own colour. */
function bandedBox(x0, x1, y0, y1, z0, z1, whiteFrom) {
  const cuts = [y0, ...[LADDER_ART.weedTo, LADDER_ART.wetTo, whiteFrom].filter((y) => y > y0 + 1e-3 && y < y1 - 1e-3), y1].sort((a, b) => a - b);
  const out = [];
  for (let i = 0; i < cuts.length - 1; i++) {
    const g = new THREE.BoxGeometry(x1 - x0, cuts[i + 1] - cuts[i], z1 - z0).translate((x0 + x1) / 2, (cuts[i] + cuts[i + 1]) / 2, (z0 + z1) / 2);
    out.push(paint(flat(g), timberAt((cuts[i] + cuts[i + 1]) / 2, whiteFrom)));
  }
  return out;
}

/** A round bar from a to b (iron), coloured wet or dry by its middle's height. */
function bar(a, b, r, segs, colour) {
  const d = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = d.length();
  const g = new THREE.CylinderGeometry(r, r, len, segs, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return paint(flat(g), colour);
}

/**
 * One ladder's parts in its own frame: u along the face (across the ladder), v out from the face to sea, y up; placed by
 * `at(u, y, v)` into the world. The face is the stiles' back (the quay's walers, the landing's fascia).
 */
function ladderParts(L) {
  const A = LADDER_ART; const parts = [];
  const vRung = 0.05; // the rungs' plane, out from the face: the logic's L.rungs
  const face = L.rungs - L.dir * vRung; // (out to sea is +dir along the axis)
  const at = (u, y, v) => (L.axis === 'z' ? [L.along + u, y, face + L.dir * v] : [face + L.dir * v, y, L.along + u]);
  const box = (u0, u1, y0, y1, v0, v1, whiteFrom) => {
    const p0 = at(u0, y0, v0); const p1 = at(u1, y1, v1);
    return bandedBox(Math.min(p0[0], p1[0]), Math.max(p0[0], p1[0]), y0, y1, Math.min(p0[2], p1[2]), Math.max(p0[2], p1[2]), whiteFrom);
  };
  const top = L.top; const whiteFrom = top - A.whiteTop;
  const half = A.spread / 2; const w = A.stileWide / 2;
  for (const s of [-1, 1]) parts.push(...box(s * half - w, s * half + w, A.foot, top + 0.02, 0, A.stileOut, whiteFrom)); // the stiles
  for (let y = top - 0.3; y > A.foot + 0.05; y -= 0.3) { // the iron rungs, the logic's own 0.3 m step, the lowest under the water
    const col = y < LADDER_ART.weedTo ? COL.weed : y < LADDER_ART.wetTo ? COL.ironWet : COL.iron;
    parts.push(bar(at(-half, y, vRung), at(half, y, vRung), A.rung, A.rungSegs, col));
  }
  // the hand-irons: from each stile's head up, over, and back down into the planks behind the edge
  const hh = A.hand[L.face] || 0.7; const back = A.handBack;
  for (const s of [-1, 1]) {
    const u = s * (half - 0.02);
    parts.push(bar(at(u, top, vRung), at(u, top + hh, vRung), 0.02, 5, COL.white));
    parts.push(bar(at(u, top + hh, vRung), at(u, top + hh, -back), 0.02, 5, COL.white));
    parts.push(bar(at(u, top + hh, -back), at(u, top, -back), 0.02, 5, COL.white));
  }
  // the wash round each stile's foot at the waterline: a pale ring, flat on the water
  for (const s of [-1, 1]) {
    const c = at(s * half, SEA_Y + 0.012, A.stileOut / 2);
    parts.push(paint(flat(new THREE.RingGeometry(0.05, A.washR, 8, 1).rotateX(-Math.PI / 2).translate(c[0], c[1], c[2])), COL.wash));
  }
  return parts;
}

/** Merges non-indexed geometries with position, normal and colour (no uv). */
function mergeColoured(list) {
  let n = 0; for (const g of list) n += g.attributes.position.count;
  const pos = new Float32Array(n * 3); const nor = new Float32Array(n * 3); const col = new Float32Array(n * 3); let o = 0;
  for (const g of list) {
    pos.set(g.attributes.position.array, o * 3); nor.set(g.attributes.normal.array, o * 3); col.set(g.attributes.color.array, o * 3);
    o += g.attributes.position.count; g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.BufferAttribute(col, 3));
  out.computeBoundingSphere();
  return out;
}

/** The zones from which the ladders are not drawn: aboard, in the cabin, in the inn. */
export const LADDERS_HIDDEN_IN = Object.freeze(['deck', 'cabin', 'tavern']);

/** Builds the ladders and the splash into `group`. Returns { update(sim, zone), probe(), dispose() }. */
export function buildLadders(group) {
  const geo = mergeColoured(LADDERS.flatMap(ladderParts));
  // wet tarred timber and iron: fairly smooth, so the lamps' own light lies on the rungs (no light of its own)
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.3 });
  const mesh = new THREE.Mesh(geo, mat); mesh.name = 'dock:ladders'; mesh.castShadow = false; mesh.receiveShadow = true;
  group.add(mesh);
  const tris = geo.attributes.position.count / 3;

  // the splash: two rings of broken water running out from where he went in (he sees it from inside: no crown of spray to stand
  // round the eye), one mesh, one draw, only while it plays
  const ring = new THREE.RingGeometry(0.7, 0.78, 32, 1).rotateX(-Math.PI / 2);
  const outer = new THREE.RingGeometry(1.15, 1.2, 32, 1).rotateX(-Math.PI / 2);
  const sgeo = new THREE.BufferGeometry();
  { const a = ring.toNonIndexed(); const b = outer.toNonIndexed(); const n = a.attributes.position.count + b.attributes.position.count;
    const pos = new Float32Array(n * 3); pos.set(a.attributes.position.array, 0); pos.set(b.attributes.position.array, a.attributes.position.count * 3);
    sgeo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); a.dispose(); b.dispose(); ring.dispose(); outer.dispose(); }
  sgeo.computeBoundingSphere();
  const smat = new THREE.MeshBasicMaterial({ color: 0xd9cfb8, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const splash = new THREE.Mesh(sgeo, smat); splash.name = 'dock:splash'; splash.visible = false; splash.renderOrder = 2;
  group.add(splash);
  let shown = 0;

  function update(sim, zone) {
    mesh.visible = !LADDERS_HIDDEN_IN.includes(zone);
    const s = sim && sim.waves && sim.waves.swim && sim.waves.swim.splash;
    if (!s) { splash.visible = false; return; }
    const k = Math.min(1, s.t / SWIM.splash);
    splash.visible = true; shown = k;
    splash.position.set(s.x, SEA_Y + 0.01, s.z);
    const spread = 1 + 2.6 * Math.sqrt(k); splash.scale.set(spread, 1, spread); // the rings run out and fade
    smat.opacity = 0.45 * (1 - k) * (1 - k);
  }
  return {
    update,
    probe: () => ({ ladders: LADDERS.length, ladderTris: tris, ladderDraws: 1, ladderShown: mesh.visible ? 1 : 0, splashShown: splash.visible ? 1 : 0, splashK: shown }),
    dispose() { geo.dispose(); mat.dispose(); sgeo.dispose(); smat.dispose(); },
  };
}
