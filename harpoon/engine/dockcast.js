// sea-2 R8, rebuilt in place by sea-3 wave 2 (docs/features/sea-3-hifi-art/02-design.md, "Figures on the sculpt kit";
// R12, R24): Elijah, Ned Land, Captain Peleg and Queequeg on the sculpt.js kit. Each is at most seven draws: one skin
// (torso, hips and legs to the boot tops, with whatever he sits on), the kit's head (skull, jaw, features; natural
// size, fine, no defects), one instanced limbs draw (arms, mitten hands with a thumb, boots), one cloth (the coat's
// skirts, the one thing that sways), and one merge for what he holds. Heights are dockart.js CAST (Ned 1.88,
// Queequeg 1.85, Peleg 1.70 seated to 1.25, Elijah 1.68 stooped to 1.60). Who each man is, from the books: Elijah in
// a faded jacket and patched trowsers, a rag of black handkerchief at his neck, pocked, a long forefinger; Ned Land
// over six feet, the widest shoulders in the cast, a wool jersey, sea boots, bare forearms, a short beard, a knit cap;
// Captain Peleg brown and brawny in heavy pilot-cloth of the Quaker cut, bare-headed, on his stool by the sea chest;
// Queequeg upright in a tall beaver hat and a seaman's jacket, his marks of rank as dark curved bands on brow, cheek and
// chin (never a mask), the iron in his hand standing above his hat. Dignity, no caricature.
// They stay engraved through engraving.js figureMaterial() (the hatch fades out by 8 m); the head keeps the kit's
// shared materials untouched, and beyond CAST.faceHatchMaxDist (8 m) its features mesh is hidden: nothing to shimmer.
// Placed where the logic places them (dockmap.js PLACES; Queequeg from sim.waves.mate, 3.2 m/s and 2.2 m behind,
// both fixed by logic/mate.js: the engine only draws him there). Nobody blocks: no collider.
// Speeds and dwell: heads turn at most CAST.headTurnMax (120 deg/s), starting within 0.15 s, only within CAST.reach
// (7 m); Elijah's arm lifts over 0.5 s, holds while his line shows, lowers over 0.7 s; Peleg pushes the paper over
// 0.8 s; Ned winds up 0.4 s, throws with 0.25 s of arm, and nods once over 0.5 s on his line; Queequeg turns head
// first, then the harpoon arm over 0.6 s. New in sea-3: each breathes on a 4.0 s cycle (the kit's breathe at rate 0.25,
// amount 0.6: a chest swell under 4 percent, out of step by seed) and blinks; the skirts sway under 2 cm at the hem.
// Security A1 (a): dispose() frees the tree through freeTree(root, keep), the keepcast.js shape. The kit's shared
// materials are in the keep set and are never disposed, assigned to or cloned here.

import * as THREE from 'three';
import { skin, head, limbs, cloth, merge, tint, count, breathe, noise, materials } from './sculpt.js';
import { PLACES, POOP_Y } from '../logic/dockmap.js';
import { CAST, CAST_TIMING, BAR, dockTier, elijahArmStep, newNedArm, nedArmStep, nedArmAngle, nedThrowPose, headTurnStep } from './dockart.js';
import { ironGeometry } from './harpoonview.js';
import { barrelAt, nedFlightAt } from '../logic/contest.js'; // (contest-ned) Ned faces the round's cask on his turn
import { castWalker, walkLimbs } from './castrig.js'; // queequeg-walk: his jointed legs and his walk

const D2R = Math.PI / 180;
const LAMP = 0x14110f; const TAR = 0x3b2a1e; const BONE = 0xe6ddc6; const PAPER = 0xd9cfb8;
const SKIN = 0xb98a64; const SKIN_DARK = 0x8a5f3f; const SKIN_WORN = 0xa67a58;
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const smooth = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const wrap = (a) => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;

/** Frees what the cast built for itself; the kit's shared materials are left alone (keepcast.js freeTree's shape; security A1 a). */
function freeTree(root, keep) {
  root.traverse((m) => {
    if (!m.isMesh) return;
    if (m.geometry) m.geometry.dispose();
    if (m.isInstancedMesh) m.dispose();
    const mat = m.material;
    if (mat && !keep.has(mat)) mat.dispose();
  });
  if (root.parent) root.parent.remove(root);
}

/** A turned shape with a hand's unevenness: `pts` [radius, height] from the bottom up, tinted. */
function turned(pts, hex, seed, seg = 12, wob = 0.04) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y)), seg);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + wob * noise(p.getX(i) * 11, p.getY(i) * 11, p.getZ(i) * 11, seed); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); }
  g.computeVertexNormals();
  return tint(g, hex, 0.12, seed);
}
/** A plain chamfer-free box, tinted: straps, a hasp, a sheet of paper (things that are flat in life). */
function block(w, h, d, hex, [x, y, z], seed = 1, vary = 0.1) { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return tint(g, hex, vary, seed); }

// ---- who they are ---------------------------------------------------------------------------------------------------

/**
 * spec: h (metres to the crown of the bare head), build (1 = lean; shoulders and trunk scale with it), stoop (0..1),
 * seated, coat/trousers/skin/hair hex, collar hex (what shows at the neck), hat, beard, skirts { length, flare, tatter },
 * arm { rest: [rx, ry, rz], elbow, wrist, tip } the working arm as it sits at rest, in the shoulder's own space.
 */
const SPECS = {
  elijah: { // sea-3 wave 3 (the owner's wave-2 call): his faded jacket a shade darker (0x4a3c30 to 0x3f3329), so his outline clears 3 to 1 at 844x390 against the ship's dark side

    seed: 11, h: CAST.elijah.stoopH, build: 0.92, stoop: 0.85, coat: 0x3f3329, coat2: 0x241c16, trousers: 0x2a2018, patch: 0x5a4a3a, skin: SKIN_WORN, hair: 0x8a8070, collar: LAMP,
    hat: 'slouch', beard: 'ragged', pocked: true, skirts: { length: 0.5, flare: 0.5, tatter: 0.7 }, finger: true,
    face: { skull: { tall: 1.14, cheek: 0.03, socket: 0.075, temple: 0.06, chin: 0.05 }, brow: { tilt: 0.12 } },
    arm: { rest: [0, 0, 0.05], elbow: [0, -0.27, 0.01], wrist: [0, -0.52, -0.03], tip: [0, -0.61, -0.05] },
  },
  ned: {
    seed: 23, h: CAST.ned.h, build: 1.3, stoop: 0, coat: 0x3b2a1e, coat2: 0x2e2118, trousers: 0x2a2018, skin: SKIN, hair: LAMP, collar: 0x3b2a1e,
    hat: 'knit', beard: 'short', bareForearms: true, seaBoots: true, walk: true, skirts: { length: 0.16, flare: 0.08, tatter: 0 }, // (post-merge, item 7: walk, castrig.js's jointed legs: he walks aboard)
    face: { skull: { wide: 1.0, chin: 0.08, cheek: 0.06 } },
    arm: { rest: [-0.2, 0, 0], elbow: [0, -0.31, 0.02], wrist: [0, -0.56, -0.08], tip: [0, -0.64, -0.12] },
  },
  peleg: {
    seed: 37, h: CAST.peleg.h, seatedH: CAST.peleg.seatedH, build: 1.3, stoop: 0.2, seated: true, coat: 0x1e1c1b, coat2: 0x14110f, trousers: 0x1a1512, skin: 0xa8734c, hair: 0xcfc8b8, collar: PAPER,
    hat: 'none', beard: 'chin', wrinkles: true, skirts: { length: 0.36, flare: 0.3, tatter: 0 },
    face: { skull: { wide: 1.0, cheek: 0.07, chin: 0.07 } },
    arm: { rest: [0.4, 0, 0], elbow: [-0.05, -0.22, -0.12], wrist: [-0.2, -0.235, -0.3], tip: [-0.22, -0.24, -0.39] },
  },
  queequeg: {
    seed: 53, h: CAST.queequeg.h, build: 1.08, stoop: 0, walk: true, coat: 0x2a2f33, coat2: 0x1f2326, trousers: 0x3b2a1e, skin: SKIN_DARK, hair: LAMP, collar: 0x1f2326,
    hat: 'beaver', beard: 'none', marks: true, bareForearms: true, skirts: { length: 0.3, flare: 0.22, tatter: 0 },
    face: { skull: { wide: 0.98, cheek: 0.08, chin: 0.06, brow: 0.045 }, eyes: { open: 0.55 } },
    arm: { rest: [0, 0, 0.02], elbow: [-0.03, -0.28, 0.0], wrist: [0.0, -0.4, -0.2], tip: [0.01, -0.39, -0.29] },
  },
};

/** Queequeg's iron: 2.45 m from butt to point (the design's 2.2 m, tuned 11 percent so the head clears his hat by 4 px at 16 m on a 320 px screen). */
const QUEEQUEG_IRON_L = 2.45 / 1.14;
const NED_IRON_L = 1.5;

/** What sits on the skull, in the head group's space (origin at the neck; the head's middle is `c` up, its radius `R`). */
function headgear(spec, c, R, phone) {
  const out = []; const seg = phone ? 9 : 14;
  const up = (g, dy = 0, tiltZ = 0, tiltX = 0) => { if (tiltZ) g.rotateZ(tiltZ); if (tiltX) g.rotateX(tiltX); g.translate(0, c + dy, 0); return g; };
  if (spec.hat === 'slouch') { // a battered wide brim, tipped, the crown crushed
    out.push(up(turned([[R * 0.2, R * 1.75], [R * 0.82, R * 1.72], [R * 0.98, R * 1.3], [R * 1.06, R * 0.82], [R * 1.5, R * 0.74], [R * 2.3, R * 0.6], [R * 2.34, R * 0.57], [R * 1.4, R * 0.69], [R * 1.02, R * 0.72]], 0x1c1815, spec.seed, seg, 0.09), -R * 0.06, 0.11, -0.06));
  } else if (spec.hat === 'beaver') { // a tall beaver: the crown flares a little to its top, a narrow curled brim, a band
    out.push(up(turned([[R * 0.3, R * 2.42], [R * 1.12, R * 2.4], [R * 1.14, R * 2.3], [R * 1.02, R * 1.5], [R * 1.05, R * 0.86], [R * 1.5, R * 0.8], [R * 1.62, R * 0.9], [R * 1.66, R * 0.86], [R * 1.5, R * 0.74], [R * 1.02, R * 0.76]], 0x2a2018, spec.seed, seg, 0.03), -R * 0.08));
    out.push(up(turned([[R * 1.07, R * 0.88], [R * 1.08, R * 1.1], [R * 1.05, R * 1.12]], 0x0f0d0c, spec.seed + 1, seg, 0), -R * 0.08));
  } else if (spec.hat === 'knit') { // a knit cap pulled down, a rolled band
    out.push(up(turned([[R * 0.12, R * 1.24], [R * 0.6, R * 1.16], [R * 0.95, R * 0.86], [R * 1.07, R * 0.42], [R * 1.1, R * 0.2], [R * 1.13, R * 0.06], [R * 1.04, R * 0.02]], 0x1c1815, spec.seed, seg, 0.05), 0, 0, -0.1));
  }
  const jawY = c - R * 0.72;
  const tuft = (rx, ry, rz, x, y, z, hex, seed) => { const g = new THREE.SphereGeometry(1, phone ? 6 : 9, phone ? 5 : 7); g.scale(rx, ry, rz); const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = 1 + 0.16 * noise(p.getX(i) * 40, p.getY(i) * 40, p.getZ(i) * 40, seed); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); } g.computeVertexNormals(); g.translate(x, y, z); return tint(g, hex, 0.25, seed); };
  if (spec.beard === 'ragged') { // long, grey, uneven
    out.push(tuft(R * 0.62, R * 0.6, R * 0.42, 0, jawY - R * 0.18, -R * 0.52, spec.hair, 3));
    out.push(tuft(R * 0.4, R * 0.62, R * 0.3, R * 0.06, jawY - R * 0.72, -R * 0.5, spec.hair, 4));
    for (const s of [-1, 1]) out.push(tuft(R * 0.26, R * 0.5, R * 0.34, s * R * 0.72, jawY + R * 0.34, -R * 0.3, spec.hair, 5 + s));
  } else if (spec.beard === 'short') { // a short dark beard close to the jaw
    out.push(tuft(R * 0.66, R * 0.36, R * 0.44, 0, jawY - R * 0.02, -R * 0.5, spec.hair, 6));
    for (const s of [-1, 1]) out.push(tuft(R * 0.22, R * 0.46, R * 0.36, s * R * 0.74, jawY + R * 0.34, -R * 0.3, spec.hair, 7 + s));
  } else if (spec.beard === 'chin') { // the Quaker's beard: under the jaw from ear to ear, the lip and chin clean
    out.push(tuft(R * 0.7, R * 0.3, R * 0.46, 0, jawY - R * 0.2, -R * 0.36, spec.hair, 9));
    for (const s of [-1, 1]) out.push(tuft(R * 0.2, R * 0.52, R * 0.34, s * R * 0.8, jawY + R * 0.36, -R * 0.2, spec.hair, 10 + s));
  }
  return out;
}

/** Paints what the kit's face plan has no word for onto the skull's own vertex colours (this figure's geometry, never a material). */
function markSkull(geo, spec, c, R) {
  if (!spec.marks && !spec.pocked && !spec.wrinkles) return;
  const p = geo.attributes.position; const col = geo.attributes.color;
  const ink = new THREE.Color(0x15161c); const t = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i) / R; const y = (p.getY(i) - c) / R; const z = p.getZ(i) / R;
    if (z > -0.3 || Math.hypot(x, y, z) > 1.12) continue; // the face only: never the hat, the hair or the back of the head
    let k = 0;
    if (spec.marks) { k = 0; // sea-3 wave 3 (the owner's wave-2 call): his marks are cut ink now (faceInk below), not painted vertices, so they read as tattoos and not as smudges
    } else if (spec.marksPainted) {
      const sq = (u, v) => ((Math.floor(u * 3.4 + 20) + Math.floor(v * 3.4 + 20)) % 2 === 0 ? 1 : 0);
      const ax = Math.abs(x);
      if (y > 0.36 && y < 0.62 && ax < 0.62) k = sq(x, y);
      else if (ax > 0.4 && ax < 0.86 && y > -0.42 && y < -0.04) k = sq(x, y);
      else if (ax < 0.24 && y < -0.66 && y > -0.95) k = sq(x + 0.15, y);
      k *= 0.72;
    } else if (spec.pocked) { k = noise(x * 13, y * 13, z * 13, 5) > 0.22 && y < 0.3 ? 0.3 : 0; ink.set(0x4a3020); }
    else if (spec.wrinkles) { const ax = Math.abs(x); k = ax > 0.3 && ax < 0.8 && y > -0.05 && y < 0.3 ? 0.22 * (0.5 + 0.5 * Math.sin((y + ax * 0.6) * 46)) : 0; ink.set(0x4a2c1a); }
    if (k > 0) { t.setRGB(col.getX(i), col.getY(i), col.getZ(i)).lerp(ink, k); col.setXYZ(i, t.r, t.g, t.b); }
  }
  col.needsUpdate = true;
}


// ---- Queequeg's tattoos (sea-3 wave 3, the owner's wave-2 call; re-cut in the critic fix round, K12) --------------------
// Wave 3 cut Melville's "large blackish looking squares" as squares of ink, and at a few pixels each they read as a
// missing-texture chequer. The same ink, the same number of quads (so no triangle is added or lost), is now laid as
// curved and banded marks, a hair proud of the skin: on the face two arched bands across the brow, two curved bands
// down each cheek that follow the cheekbone to the jaw, and two short bands under the lip; eyes, nose and mouth are left
// clear (marks of rank, never a mask). Round each forearm: three unbroken bands. They are this figure's own geometry and
// vertex colour; no material is touched.
const INK = 0x101116;
/** A soup of ink quads (both windings, so either side shows) from corner lists [[p0, p1, p2, p3], ...] of Vector3. */
function inkQuads(quads) {
  const pos = []; const c = new THREE.Color(INK); const col = [];
  for (const [a, b, d, e] of quads) for (const t of [[a, b, d], [a, d, e], [a, d, b], [a, e, d]]) for (const v of t) { pos.push(v.x, v.y, v.z); col.push(c.r, c.g, c.b); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}
/** The face's marks, on the kit head's own surface (hd.at): each a curved band of short quads laid end to end along a line (48 quads, as the squares were). */
function faceInk(hd) {
  const Q = []; const W = 0.05; // half a band's width, radians: a band is about 1.2 cm across on a 0.12 m head
  // a band along lat = f(lon) (or lon = f(lat) when `up`), from a to b in n pieces
  const band = (f, a, b, n, up = false) => { for (let i = 0; i < n; i++) { const u0 = a + (b - a) * (i / n); const u1 = a + (b - a) * ((i + 1) / n); const v0 = f(u0); const v1 = f(u1);
    const P = up ? [[v0 - W, u0], [v0 + W, u0], [v1 + W, u1], [v1 - W, u1]] : [[u0, v0 - W], [u1, v1 - W], [u1, v1 + W], [u0, v0 + W]];
    Q.push(P.map(([lon, lat]) => hd.at(lon, lat, 0.014))); } };
  band((lon) => 0.66 - 0.5 * lon * lon, -0.62, 0.62, 8); // the brow: two arches, one inside the other
  band((lon) => 0.47 - 0.42 * lon * lon, -0.5, 0.5, 8);
  for (const s of [-1, 1]) { // each cheek: two curved bands from under the eye round the cheekbone to the jaw
    band((lat) => s * (0.6 + 0.42 * Math.sqrt(Math.max(0, 1 - ((lat + 0.36) / 0.36) ** 2))), -0.72, -0.02, 6, true);
    band((lat) => s * (0.6 + 0.18 * Math.sqrt(Math.max(0, 1 - ((lat + 0.36) / 0.3) ** 2))), -0.64, -0.1, 6, true);
  }
  band((lon) => -0.8 - 0.3 * lon * lon, -0.3, 0.3, 4); band((lon) => -0.93 - 0.2 * lon * lon, -0.22, 0.22, 4); // under the lip: two short bands
  return inkQuads(Q);
}
/** Three unbroken bands round a forearm from elbow `a` to wrist `b` (radius r0 to r1): six pieces a band (18 quads, as the chequers were). */
function armInk(a, b, r0, r1) {
  const Q = []; const ax = V().subVectors(b, a); const len = ax.length(); ax.normalize();
  const u = V().crossVectors(ax, Math.abs(ax.y) < 0.9 ? V(0, 1, 0) : V(1, 0, 0)).normalize(); const w = V().crossVectors(ax, u);
  const at = (t, ang) => { const r = (r0 + (r1 - r0) * t) * 1.07 + 0.0015; return V().copy(a).addScaledVector(ax, len * t).addScaledVector(u, Math.cos(ang) * r).addScaledVector(w, Math.sin(ang) * r); };
  const N = 6; const da = (Math.PI * 2) / N;
  for (let ring = 0; ring < 3; ring++) { const t0 = 0.22 + ring * 0.22; const t1 = t0 + (ring === 1 ? 0.09 : 0.055); // a broad band between two narrow ones
    for (let k = 0; k < N; k++) { const a0 = k * da; const a1 = a0 + da; Q.push([at(t0, a0), at(t0, a1), at(t1, a1), at(t1, a0)]); } }
  return inkQuads(Q);
}

/**
 * One figure, in its own space: feet on y 0, facing -z. Returns { root, inner, torso, hd, headPivot, arms, coat, prop,
 * armPivot, armPts, hangPts, eyeY }. `mat` is the figures' one shared material; `phone` picks the tier's budgets.
 */
function figure(name, spec, mat, phone, faceMat, glossMat) {
  const s = spec.h / 1.8; const b = spec.build;
  const R = 0.12 * Math.min(1.04, Math.max(0.96, s)); // the head's radius: natural, 0.115 to 0.125 m
  const tall = (spec.face.skull && spec.face.skull.tall) || 1.1;
  const top = spec.seated ? spec.seatedH : spec.h;
  const joint = top - R * (0.8 * tall + tall); // the neck joint: the kit's head sits 0.8 tall above it, and is one tall high above that
  const hipY = spec.seated ? 0.5 : 0.5 * spec.h;
  const sh = joint - 0.08 * s;
  const lean = spec.stoop;
  const zAt = (y) => -0.2 * lean * Math.pow(Math.max(0, (y - hipY) / (joint - hipY)), 1.5);
  const span = sh - hipY;

  // draw 1: torso, hips and legs to the boot tops, one geometry
  const tb = phone ? 300 : 820; const lb = phone ? 120 : 400;
  const torso = skin([
    { at: [0, hipY - 0.07, zAt(hipY)], r: [0.165 * b, 0.125 * b], color: spec.coat2 },
    { at: [0, hipY + 0.03, zAt(hipY)], r: [0.172 * b, 0.132 * b], color: spec.coat },
    { at: [0, hipY + span * 0.3, zAt(hipY + span * 0.3)], r: [0.158 * b, 0.124 * b] },
    { at: [0, hipY + span * 0.62, zAt(hipY + span * 0.62)], r: [0.196 * b, 0.14 * b] },
    { at: [0, sh - 0.04, zAt(sh)], r: [0.222 * b, 0.122 * b], color: spec.coat },
    { at: [0, sh + 0.02, zAt(sh)], r: [0.105 * b, 0.092 * b], color: spec.coat },
    { at: [0, joint - 0.03, zAt(joint)], r: [0.07, 0.07], color: spec.collar },
    { at: [0, joint - 0.012, zAt(joint)], r: [0.062, 0.064], color: spec.collar },
    { at: [0, joint + 0.03, zAt(joint)], r: [0.054, 0.058], color: spec.skin },
  ], { sides: phone ? 9 : 14, detail: phone ? 1 : 3, budget: tb, seed: spec.seed, noise: 0.045, color: spec.coat, color2: spec.coat2, mottle: 0.14, shade: 0.34 });
  const parts = [torso];
  const hx = 0.092 * b;
  const legCol = (u, a, colr) => { if (spec.patch && noise(u * 7, a * 1.3, 0.5, spec.seed) > 0.26) colr.set(spec.patch); };
  for (const sx of spec.walk ? [] : [-1, 1]) { // a walker's legs are limb segments (castrig.js), not lofted here
    const boot = spec.seaBoots ? LAMP : spec.trousers;
    const rings = spec.seated ? [
      { at: [sx * hx, hipY + 0.02, 0.04], r: [0.095 * b, 0.1 * b], color: spec.trousers }, { at: [sx * hx * 1.15, hipY + 0.03, -0.2], r: 0.085 * b },
      { at: [sx * hx * 1.3, hipY + 0.01, -0.42], r: 0.07 * b }, { at: [sx * hx * 1.3, 0.3, -0.5], r: 0.058 * b }, { at: [sx * hx * 1.3, 0.09, -0.5], r: 0.046 },
    ] : [
      { at: [sx * hx, hipY + 0.03, zAt(hipY)], r: [0.092 * b, 0.1 * b], color: spec.trousers }, { at: [sx * hx * 1.04, hipY * 0.56, -0.012], r: 0.066 * b, color: spec.trousers },
      { at: [sx * hx * 1.04, hipY * 0.5, -0.012], r: (spec.seaBoots ? 0.07 : 0.062) * b, color: boot }, { at: [sx * hx * 1.04, hipY * 0.3, 0.008], r: (spec.seaBoots ? 0.066 : 0.058) * b }, { at: [sx * hx * 1.04, 0.09, 0], r: spec.seaBoots ? 0.056 : 0.045 },
    ];
    parts.push(skin(rings, { sides: phone ? 6 : 10, detail: phone ? 1 : 3, budget: lb, seed: spec.seed + 2 + sx, noise: 0.04, color: spec.trousers, mottle: 0.14, shade: 0.3, colorAt: spec.patch ? legCol : null }));
  }
  if (spec.seated) { // seatProps: the stool under him and the sea chest at his working side (0.62 m to the lid, strapped with iron)
    parts.push(turned([[0.0, 0], [0.27, 0], [0.3, 0.2], [0.27, 0.42], [0.0, 0.42]], TAR, 4, phone ? 8 : 12, 0.02).translate(0, 0, 0.02)); // the stool: a short cask he sits on
    parts.push(block(0.65, 0.5, 0.7, TAR, [-0.55, 0.25, -0.2], 5), block(0.68, 0.12, 0.73, 0x33241a, [-0.55, 0.56, -0.2], 6)); // the sea chest and its lid
    for (const x of [-0.4, -0.7]) parts.push(block(0.05, 0.63, 0.74, LAMP, [x, 0.315, -0.2], 7, 0));
    parts.push(block(0.08, 0.1, 0.03, PAPER, [-0.55, 0.52, -0.57], 8));
  }
  let hangInk = null;
  if (spec.marks) { // his hanging forearm's marks ride in the torso's draw, merged last (castrig.js swings them with the arm)
    const shX0 = 0.2 * b + 0.022; const hg = V(shX0, sh - 0.055, zAt(sh));
    parts.push(hangInk = armInk(hg.clone().add(V(0.025, -0.29 * s, 0.012)), hg.clone().add(V(0.03, -0.55 * s, -0.03)), 0.05 * Math.sqrt(b), 0.05 * Math.sqrt(b) * 0.74));
  }
  const torsoMesh = new THREE.Mesh(merge(parts), mat);

  // draws 2 to 4: the kit's head, natural size, fine, no defects; hat, hair and beard merged into its skull
  const c = 0.8 * tall * R;
  const skinC = new THREE.Color(spec.skin);
  const hd = head({
    size: R, seed: spec.seed, fine: true, budget: phone ? 700 : 2400, cast: false, defects: [],
    face: {
      skin: spec.skin, eye: 0x2e2218, hair: spec.hair,
      skull: { wide: 0.94, tall, deep: 1.0, taper: 0.36, cheek: 0.05, brow: 0.05, chin: 0.06, noise: 0.022, muzzle: 0.03, socket: 0.055, temple: 0.035, ...(spec.face.skull || {}) },
      eyes: { r: 0.105, lat: 0.1, lon: 0.36, open: 0.5, iris: 0.62, pupil: 0.3, ...(spec.face.eyes || {}) },
      brow: { color: spec.hair === LAMP ? 0x1a1512 : spec.hair, thick: 0.036, tilt: 0, ...(spec.face.brow || {}) },
      nose: { kind: 'long', lat: -0.1, size: 0.13, length: 0.36 },
      mouth: { lat: -0.5, width: 0.3, smile: 0.02, lip: skinC.clone().multiplyScalar(0.62).getHex(), rest: 0 },
      cheek: { rosy: 0 }, ears: { kind: 'round', size: 0.75 }, blink: { period: 4.4 },
    },
    extras: headgear(spec, c, R, phone),
  });
  markSkull(hd.skull.geometry, spec, c, R);
  if (spec.marks) { const was = hd.skull.geometry; const ink = faceInk(hd); hd.skull.geometry = merge([was, ink]); was.dispose(); ink.dispose(); } // the skull mesh is this figure's own
  // The head's meshes are this figure's own: they are handed the cast's face and eye materials (set on the mesh; the
  // kit's shared materials are not touched, cloned or disposed). Without them the head keeps the kit's.
  if (faceMat) { hd.skull.material = faceMat; if (hd.jaw) hd.jaw.traverse((m) => { if (m.isMesh) m.material = faceMat; }); }
  if (glossMat) hd.features.material = glossMat;
  const headPivot = new THREE.Group(); headPivot.position.set(0, joint, zAt(joint)); headPivot.add(hd.group);

  // draw 5: arms, mitten hands with a thumb, boots (and Elijah's long forefinger), one instanced draw
  const arms = limbs(spec.walk ? walkLimbs(spec).count : 11, { seed: spec.seed, sides: phone ? 5 : 9, noise: 0.05, material: mat, cast: false, taper: 0.74 });
  const shX = 0.2 * b + 0.022;
  const hang = V(shX, sh - 0.055, zAt(sh)); const work = V(-shX, sh - 0.055, zAt(sh));
  const sleeve = spec.coat; const fore = spec.bareForearms ? spec.skin : spec.coat;
  const hangPts = [hang, hang.clone().add(V(0.025, -0.29 * s, 0.012)), hang.clone().add(V(0.03, -0.55 * s, -0.03)), hang.clone().add(V(0.03, -0.64 * s, -0.045))];
  if (spec.seated) { hangPts[1].set(shX + 0.03, sh - 0.27, -0.06); hangPts[2].set(shX - 0.02, hipY + 0.1, -0.27); hangPts[3].set(shX - 0.04, hipY + 0.1, -0.36); } // the left hand rests on his knee
  const rA = 0.062 * Math.sqrt(b); const rF = 0.05 * Math.sqrt(b);
  arms.place(0, hangPts[0], hangPts[1], rA); arms.tone(0, sleeve);
  arms.place(1, hangPts[1], hangPts[2], rF); arms.tone(1, fore);
  arms.place(2, hangPts[2], hangPts[3], 0.043); arms.tone(2, spec.skin);
  arms.place(3, hangPts[2].clone().add(V(-0.02, -0.02, -0.025)), hangPts[2].clone().add(V(-0.03, -0.065, -0.05)), 0.017); arms.tone(3, spec.skin);
  for (const [i, sx] of [[8, 1], [9, -1]]) {
    const fx = sx * hx * (spec.seated ? 1.3 : 1.04); const fz = spec.seated ? -0.5 : 0;
    arms.place(i, V(fx, 0.055, fz + 0.06), V(fx, 0.04, fz - 0.2), spec.seaBoots ? 0.066 : 0.058); arms.tone(i, LAMP);
  }
  for (const i of [4, 5, 6, 7]) arms.tone(i, i === 4 ? sleeve : i === 5 ? fore : spec.skin);
  if (!spec.finger) arms.hide(10); else arms.tone(10, spec.skin);
  // the working arm (drawn at -x): its points are kept in the shoulder's unrotated space and posed each frame
  const armPivot = new THREE.Group(); armPivot.position.copy(work); armPivot.rotation.set(spec.arm.rest[0], spec.arm.rest[1], spec.arm.rest[2]);
  const inv = new THREE.Quaternion().setFromEuler(armPivot.rotation).invert();
  const local = (p) => V(p[0], p[1] * s, p[2]).applyQuaternion(inv);
  const armPts = { elbow: local(spec.arm.elbow), wrist: local(spec.arm.wrist), tip: local(spec.arm.tip) };
  const thumb = V().subVectors(armPts.tip, armPts.wrist).multiplyScalar(0.55).add(armPts.wrist).add(V(0.035, 0.0, -0.02).applyQuaternion(inv));
  armPts.thumb = thumb;
  armPts.finger = V().subVectors(armPts.tip, armPts.wrist).normalize().multiplyScalar(0.105).add(armPts.tip);

  // draw 6: the coat's skirts, the one thing that sways
  const sk = spec.skirts;
  const coat = cloth({
    width: 0.9 * b, length: sk.length, curve: 5.5, radius: 0.158 * b, flare: sk.flare, cols: phone ? 10 : 16, rows: phone ? 4 : 8, budget: phone ? 80 : 256,
    color: spec.coat, trim: spec.coat2, trimWidth: 0.1, folds: 5, foldDepth: 0.014, tatter: sk.tatter, dirt: 0.25, stiff: spec.seated ? 0.6 : 0.35, seed: spec.seed, material: mat, cast: false,
  });
  coat.mesh.position.set(0, hipY + 0.05, zAt(hipY)); coat.mesh.rotation.y = Math.PI; coat.mesh.scale.set(1, 1, 0.78); // open at the front, as a coat hangs

  // draw 7: what he holds, authored where the working hand rests and carried by the arm's pivot (Elijah's stick stands in the other hand)
  const held = []; let propParent = armPivot;
  if (name === 'elijah') { // his stick, in the hand that hangs: it does not move
    propParent = null;
    held.push(skin([{ at: [hangPts[3].x + 0.01, 0, hangPts[3].z - 0.04], r: 0.013, color: TAR }, { at: [hangPts[3].x + 0.01, 0.6, hangPts[3].z - 0.035], r: 0.016 }, { at: [hangPts[3].x + 0.005, hangPts[2].y + 0.12, hangPts[3].z - 0.03], r: 0.019 }, { at: [hangPts[3].x - 0.02, hangPts[2].y + 0.2, hangPts[3].z - 0.06], r: 0.026 }],
      { sides: phone ? 5 : 7, detail: phone ? 1 : 3, budget: phone ? 60 : 200, seed: 9, noise: 0.12, color: TAR, mottle: 0.2 }));
  } else if (name === 'ned' || name === 'queequeg') {
    const L = name === 'ned' ? NED_IRON_L : QUEEQUEG_IRON_L;
    const iron = ironGeometry(L, name === 'ned' ? 0.017 : 0.02, phone);
    const g = merge([iron.pole, iron.steel]); iron.pole.dispose(); iron.steel.dispose();
    const grip = V(...spec.arm.tip); grip.y *= s;
    if (name === 'ned') { // carried level at the hip, the point forward
      g.translate(0, 0, -0.27);
      g.translate(grip.x + 0.005, grip.y - 0.012, grip.z + 0.03);
    } else { // stood on its butt beside him: the head stands above his hat against the fog
      g.rotateX(Math.PI / 2); // the point (-z) to +y
      const butt = -0.9 * L; // the butt's height in the iron's own frame, after the turn
      g.translate(grip.x - 0.012, -work.y - butt, grip.z - 0.005);
    }
    g.applyQuaternion(inv);
    held.push(g);
    if (spec.marks) held.push(armInk(armPts.elbow, armPts.wrist, rF, rF * 0.74)); // the working forearm's marks swing with it (the arm's pivot carries this draw)
  } else if (name === 'peleg') { // the paper, flat on the lid under his hand
    const g = block(0.22, 0.008, 0.3, PAPER, [spec.arm.tip[0] - 0.01, spec.arm.tip[1] * s - 0.04, spec.arm.tip[2] + 0.02], 3, 0.05);
    g.applyQuaternion(inv);
    held.push(g);
  }
  const prop = held.length ? new THREE.Mesh(merge(held), mat) : null;
  let gripLocal = null;
  if (prop && name === 'ned') { // post-merge (item 6): his iron turns about his grip, so its pitch is its own through the javelin throw (dockcast update)
    gripLocal = V(spec.arm.tip[0] + 0.005, spec.arm.tip[1] * s - 0.012, spec.arm.tip[2] + 0.03).applyQuaternion(inv);
    prop.geometry.translate(-gripLocal.x, -gripLocal.y, -gripLocal.z); prop.position.copy(gripLocal);
  }

  const root = new THREE.Group(); root.name = `cast:${name}`;
  const inner = new THREE.Group(); root.add(inner);
  inner.add(torsoMesh, headPivot, arms.mesh, coat.mesh, armPivot);
  if (prop) { (propParent || inner).add(prop); }
  // Culled like any other mesh (sea-2's figures were always drawn): each part gets a sphere that holds it through its
  // breath, sway and arm swing, so a figure behind the eye, or outside a closed room, costs nothing.
  const reachR = Math.max(top, spec.h) * 0.75 + 0.9;
  const ball = () => new THREE.Sphere(V(0, top * 0.5, 0), reachR);
  for (const m of [torsoMesh, coat.mesh, hd.skull, hd.jaw, hd.features]) if (m) { m.castShadow = false; m.frustumCulled = true; m.geometry.boundingSphere = new THREE.Sphere(V(0, 0, 0), reachR + top); }
  arms.mesh.castShadow = false; arms.mesh.frustumCulled = true; arms.mesh.boundingSphere = ball();
  if (prop) { prop.castShadow = false; prop.frustumCulled = true; prop.geometry.boundingSphere = new THREE.Sphere(V(0, 0, 0), 3.2); }
  return { root, inner, torsoMesh, hd, headPivot, arms, coat, prop, gripLocal, armPivot, armPts, work, eyeY: joint + c, R, rA, rF, hangPts, hangInkN: hangInk ? hangInk.attributes.position.count : 0 };
}

/**
 * (contest-ned) Ned turns from the warden to the sea for his turn - to face the round's cask through his turn, at 6 rad/s
 * (Queequeg's walking turn: about 0.43 s for the 148 degrees from where he stands), and back to the warden after it.
 * He has thrown his iron from its release until the warden's strike: his hand is empty while the warden throws.
 */
const NED_TURN_RATE = 6;
const _bq2 = new THREE.Quaternion();
/**
 * post-merge (item 6): the pitch Ned's iron leaves his hand at (its point along the flight, contest.nedFlightAt's first
 * velocity): the logic's own flight once it is set, and before that the same arc to where the round's cask will be.
 */
function nedReleasePitch(sim, turn) {
  if (!turn || !sim || !sim.cfg || !sim.cfg.contest) return 0;
  let f = turn.flight;
  if (!f) {
    const N = sim.cfg.contest.ned; const T = N.flight[turn.round] || N.flight[N.flight.length - 1];
    const to = barrelAt(turn.round, (sim.time || 0) + T, sim.cfg);
    f = { from: { x: PLACES.nedStand.x, y: N.handY, z: PLACES.nedStand.z }, to, T, g: N.gravity };
  }
  const v = nedFlightAt(f, 0);
  return Math.atan2(v.vy, Math.hypot(v.vx, v.vz));
}
function nedFaces(F, w, sim, dt) {
  const turn = w.nedTurn; let want = F.seat.yaw;
  if (turn && sim.cfg && sim.cfg.contest) {
    const b = barrelAt(turn.round, sim.time || 0, sim.cfg);
    want = Math.atan2(-(b.x - F.root.position.x), -(b.z - F.root.position.z)); // forward is -z at yaw 0
  }
  F.yaw += Math.max(-NED_TURN_RATE * dt, Math.min(NED_TURN_RATE * dt, wrap(want - F.yaw)));
  const out = (turn && (turn.phase === 'flight' || turn.phase === 'landed')) || w.contestPhase === 'nedThrown';
  if (F.f.prop) F.f.prop.visible = !out;
}

const _q = new THREE.Quaternion(); const _a = V(); const _b = V(); const _c = V(); const _d = V(); const _e = V();
/** Lays the working arm's four segments (and Elijah's forefinger) where the pivot's rotation puts them. */
const _bq = new THREE.Quaternion(); const _bx = V(1, 0, 0); const _bv = V();
function poseArm(F) {
  const f = F.f; _q.setFromEuler(f.armPivot.rotation);
  // post-merge (item 6): the elbow's bend (F.bend, about x): the forearm's points turn about the elbow before the pivot's turn
  const bend = F.bend || 0; if (bend) _bq.setFromAxisAngle(_bx, bend);
  const at = (p, out) => { out.copy(p); if (bend && p !== f.armPts.elbow) out.sub(f.armPts.elbow).applyQuaternion(_bq).add(f.armPts.elbow); return out.applyQuaternion(_q).add(f.work); };
  at(f.armPts.elbow, _a); at(f.armPts.wrist, _b); at(f.armPts.tip, _c);
  f.arms.place(4, f.work, _a, f.rA); f.arms.place(5, _a, _b, f.rF); f.arms.place(6, _b, _c, 0.043);
  f.arms.place(7, _d.copy(_b).lerp(_c, 0.2), at(f.armPts.thumb, _e), 0.017);
  if (F.spec.finger) f.arms.place(10, _c, at(f.armPts.finger, _e), 0.013);
  f.arms.commit();
}

/**
 * Builds the four under `parent`. The optional second argument is { tier, mats, figureMat }: dock.js hands in the tier
 * it holds and engraving.js's figureMaterial(); without them the figures take the desktop tier and a plain
 * vertex-colour material of their own. Returns { update, probe, setReducedFlash, group, dispose }.
 */
export function buildCast(parent, { tier = null, figureMat = null, faceMat = null, glossMat = null } = {}) {
  const T = tier || dockTier({ override: 'desktop' });
  const phone = T.name === 'phone';
  const ownMat = figureMat ? null : new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.86, metalness: 0, side: THREE.DoubleSide });
  const mat = figureMat || ownMat;
  // security A1 (a): everything the kit shares, and the engraving's figure material (engraving.js disposes its own), is kept
  const keep = new Set(Object.values(materials())); for (const m of [figureMat, faceMat, glossMat]) if (m) keep.add(m);
  const figs = {};
  const place = {
    elijah: { x: PLACES.gangwayFoot.x, z: PLACES.gangwayFoot.z, y: 0, yaw: Math.PI },
    ned: { x: PLACES.nedStand.x, z: PLACES.nedStand.z, y: 0, yaw: Math.PI - 0.35 }, // faces the warden, angled toward the mark
    peleg: { x: PLACES.pelegSeat.x, z: PLACES.pelegSeat.z, y: POOP_Y, yaw: Math.PI }, // sea-2 wave 3: one metre in from the logic's mark, on the deck proper
    queequeg: { x: PLACES.queequegWait.x, z: PLACES.queequegWait.z, y: 0, yaw: Math.PI },
  };
  let warned = false;
  for (const name of Object.keys(SPECS)) {
    const spec = SPECS[name];
    let f = null;
    // a figure whose sculpt build throws is absent (never the sea-2 primitive: two looks in one room is worse than an absence)
    try { f = figure(name, spec, mat, phone, faceMat, glossMat); } catch (err) { if (!warned) { warned = true; console.warn(`the dock's ${name} is not drawn:`, err && err.message); } continue; }
    const p = place[name];
    f.root.position.set(p.x, p.y, p.z); f.root.rotation.y = p.yaw;
    parent.add(f.root);
    const rig = spec.seated ? { head: f.hd, cloths: [f.coat], seed: spec.seed, rate: 0.25 } : spec.walk ? { chest: f.torsoMesh, head: f.hd, cloths: [f.coat], seed: spec.seed, rate: 0.25 } : { root: f.inner, chest: f.torsoMesh, head: f.hd, cloths: [f.coat], seed: spec.seed, rate: 0.25 };
    figs[name] = { name, spec, f, rig, root: f.root, headPivot: f.headPivot, armPivot: f.armPivot, headYaw: 0, attend: 0, armK: 0, arm: newNedArm(), nodT: -1, pushT: -1, hits: 0, round: -1, yaw: p.yaw, seat: p, dist: 99, headDeg: 0, n: count(f.root) };
    if (spec.walk) figs[name].walker = castWalker(figs[name], { x: p.x, z: p.z, heading: p.yaw });
    poseArm(figs[name]);
  }
  const reach = CAST.reach;
  const clock = { t: 0 };

  function update(sim, dt) {
    dt = Math.max(0, Math.min(0.1, dt || 0));
    const w = sim && sim.waves; const pl = sim && sim.player;
    if (!w || !pl) return;
    const line = w.line && w.line.left > 0 ? w.line : null;
    for (const [name, F] of Object.entries(figs)) {
      // where Queequeg is: the logic walks him (3.2 m/s, 2.2 m behind) and castrig.js's gait walks his legs there, on the
      // floor under him; standing, he turns his body on the spot to the warden or to what he looks toward. The others stand where PLACES puts them
      if (F.walker && name === 'queequeg') {
        const m = w.mate; const aboardNow = !!w.crew; const tgt = m && !aboardNow ? (F.dist <= reach ? pl : m.lookAt) : null;
        const face = aboardNow && w.crew.queequeg.state === 'station' ? w.crew.queequeg.station.yaw : tgt ? Math.atan2(-(tgt.x - F.root.position.x), -(tgt.z - F.root.position.z)) : null;
        F.walker.follow(m ? { x: m.x, z: m.z, speed: m.speed } : F.seat, dt, face);
      }
      if (name === 'ned') {
        // post-merge (item 7): aboard-bound and aboard, he walks the logic's way (waves.crew.ned) on his own legs and keeps his
        // station; ashore he stands at his post and turns for his throws (nedFaces), his feet stepping round under him
        if (w.crew) {
          const c = w.crew.ned; F.walker.follow({ x: c.x, z: c.z, speed: c.speed }, dt, c.state === 'station' ? c.station.yaw : null);
          if (F.f.prop) F.f.prop.visible = true; // his own iron, carried aboard
        } else {
          if (F.walker) F.walker.follow(F.seat, dt, null);
          nedFaces(F, w, sim, dt);
          if (F.walker) F.walker.walker.heading = F.yaw;
        }
      }
      F.root.rotation.y = F.yaw;
      const dx = pl.x - F.root.position.x; const dz = pl.z - F.root.position.z;
      F.dist = Math.hypot(dx, dz);
      // head: follow the warden within reach (not Ned: he watches the barrels), at most 120 deg/s, after a 0.15 s latency
      const wants = name !== 'ned' && F.dist <= reach;
      F.attend = wants ? Math.min(0.3, F.attend + dt) : 0;
      let target = 0;
      if (wants && F.attend >= 0.15) {
        target = Math.max(-75 * D2R, Math.min(75 * D2R, wrap(Math.atan2(-dx, -dz) - F.yaw))); // forward is -z at yaw 0
      } else if (name === 'queequeg' && w.mate && w.mate.lookAt && !F.moving) {
        target = Math.max(-75 * D2R, Math.min(75 * D2R, wrap(Math.atan2(-(w.mate.lookAt.x - F.root.position.x), -(w.mate.lookAt.z - F.root.position.z)) - F.yaw)));
      }
      F.headYaw = headTurnStep(F.headYaw, target, dt, CAST.headTurnMax);
      F.headPivot.rotation.y = F.headYaw;
      F.headDeg = F.headYaw / D2R;
      F.f.hd.features.visible = F.dist <= CAST.faceHatchMaxDist; // beyond 8 m the face is form and colour alone
      // arms
      const speaking = line && line.who === name;
      if (name === 'elijah') {
        F.armK = elijahArmStep(F.armK, speaking, dt); // up over 0.5 s, holds, down over 0.7 s
        F.armPivot.rotation.set(smooth(F.armK) * 1.45, 0.25 * smooth(F.armK), 0.05); // positive swings the hand forward: he points at the warden
      } else if (name === 'peleg') {
        if (speaking && line.key === 'peleg3' && F.pushT < 0) F.pushT = 0;
        const REST = 0.4; // the hand rests on the chest lid
        if (F.pushT >= 0) { F.pushT += dt; const k = F.pushT / CAST_TIMING.pelegPushS; F.armPivot.rotation.x = REST + Math.sin(Math.min(1, k) * Math.PI) * 0.9; if (F.pushT > 1.6) F.pushT = -1; } else F.armPivot.rotation.x = REST;
        F.headPivot.rotation.x = !speaking && F.pushT < 0 && F.dist < reach ? -0.18 : 0; // looks up as the warden comes within reach
      } else if (name === 'ned') {
        // (contest-ned) his arm follows the logic's turn (waves.nedTurn): the wind-up begins with its 'wind' step, the throw
        // with its 'throw' step (the iron leaves his hand 0.12 s into the 0.25 s sweep); it was read off the round number and
        // his recorded throws, which both arrived the moment a round opened, before he had moved
        const turn = w.nedTurn; const ph = turn ? `${turn.round}:${turn.phase}` : null;
        const ev = {};
        if (ph !== F.round) { F.round = ph; if (turn && turn.phase === 'wind') ev.roundStart = true; if (turn && turn.phase === 'throw') ev.thrown = true; }
        if (speaking && line.key === 'ned2' && F.nodT < 0) F.nodT = 0;
        nedArmStep(F.arm, dt, ev);
        if (globalThis.__smokeNedArm) Object.assign(F.arm, globalThis.__smokeNedArm); // (harness only: the smoke's javelin strip holds the arm at a pose)
        // post-merge (item 6, the owner: "an overhead throw like a javelin"): the whole pose, the iron's pitch at the release
        // the flight's own, the elbow, the arm across and out, and his weight back and stepping through
        const pose = nedThrowPose(F.arm, nedReleasePitch(sim, turn));
        F.armPivot.rotation.set(nedArmAngle(F.arm), pose.across, pose.abduct); F.bend = pose.bend; F.sway = pose.sway; F.f.inner.position.z = pose.sway; F.pose = pose; // (nedArmAngle is the pose's theta)
        if (F.f.prop && F.f.gripLocal) {
          const g = F.f.gripLocal; F.f.prop.position.copy(g);
          if (pose.bend) F.f.prop.position.sub(F.f.armPts.elbow).applyQuaternion(_bq.setFromAxisAngle(_bx, pose.bend)).add(F.f.armPts.elbow);
          _q.setFromEuler(F.armPivot.rotation).invert(); // the iron's own pitch in his frame, whatever the arm's: inverse(pivot) * pitch * rest
          F.f.prop.quaternion.copy(_q).multiply(_bq.setFromAxisAngle(_bx, pose.iron)).multiply(_bq2.setFromAxisAngle(_bx, F.spec.arm.rest[0]));
        }
        if (F.nodT >= 0) { F.nodT += dt; F.headPivot.rotation.x = Math.sin(Math.min(1, F.nodT / CAST_TIMING.nedNodS) * Math.PI) * 0.25; if (F.nodT > CAST_TIMING.nedNodS) F.nodT = -1; } else F.headPivot.rotation.x = 0;
      } else if (name === 'queequeg') {
        const looking = !F.moving && w.mate && w.mate.lookAt;
        F.armK = Math.max(0, Math.min(1, F.armK + ((looking && Math.abs(F.headYaw - target) < 0.05) ? dt / CAST_TIMING.queequegArmS : -dt / CAST_TIMING.queequegArmS))); // head first, then the arm over 0.6 s
        F.armPivot.rotation.set(-smooth(F.armK) * 0.35, 0, 0.02);
      }
      if (F.walker) F.walker.pose(clock.t, dt); else poseArm(F);
      // the kit's idle: a 4.0 s breath (rate 0.25) at amount 0.6, and the blink; it leaves the head's yaw to the turn above
      breathe(F.rig, clock.t, { amount: 0.6, sway: 0.5 });
    }
    clock.t += dt;
  }

  const probe = () => {
    const o = { figureFloor: phone ? BAR.figure.trisPhone : BAR.figure.trisDesktop };
    for (const [n, F] of Object.entries(figs)) {
      o[`${n}_x`] = F.root.position.x; o[`${n}_z`] = F.root.position.z; o[`${n}_y`] = F.root.position.y; o[`${n}_yaw`] = F.yaw;
      o[`${n}_eye`] = F.root.position.y + F.f.eyeY; o[`${n}_headDeg`] = F.headDeg; o[`${n}_arm`] = F.armPivot.rotation.x;
      o[`${n}_tris`] = F.n.triangles; o[`${n}_meshes`] = F.n.meshes; // sea-3 R24: sculpt.js count, against BAR.figure
      if (n === 'ned' && F.f.prop && F.f.gripLocal) { F.root.updateWorldMatrix(true, true); _a.setFromMatrixPosition(F.f.prop.matrixWorld); o.ned_handX = _a.x; o.ned_handY = _a.y; o.ned_handZ = _a.z; if (F.pose) { o.ned_theta = F.pose.theta; o.ned_iron = F.pose.iron; o.ned_sway = F.pose.sway; } } // post-merge (item 6): his grip, in the world
      if (F.walker) for (const [k, v] of Object.entries(F.walker.probe())) o[`${n}_walk_${k}`] = v; // queequeg-walk: his gait, for the harness
    }
    if (figs.queequeg) { // sea-3 R24: where his iron stands and how far its head clears his hat (the pass reads the far still there)
      const F = figs.queequeg; const tipL = F.spec.arm.tip;
      F.root.updateWorldMatrix(true, false); _a.set(F.f.work.x + tipL[0] - 0.012, 0, F.f.work.z + tipL[2] - 0.005); F.root.localToWorld(_a);
      o.queequeg_qIronX = _a.x; o.queequeg_qIronZ = _a.z; o.queequeg_qIronTop = F.root.position.y + 2.45; o.queequeg_qHatTop = F.root.position.y + F.f.eyeY + F.f.R * 2.34;
    }
    return o;
  };
  return {
    update, probe, setReducedFlash() { /* nothing flashes */ }, walkerOf: (n) => (figs[n] && figs[n].walker) || null, // queequeg-walk: the tests read his gait
    group: parent,
    dispose() { for (const F of Object.values(figs)) freeTree(F.root, keep); if (ownMat) ownMat.dispose(); },
  };
}
