// The Spouter-Inn's fiddler (the tavern-fiddler round; the owner, 2026-11-30: "hwave an fiddler in the tavern playing somber
// sailing diddies quietly"). An old foremast hand of the 1840s, not a concert violinist: he sits on his own sea chest (a
// painted chest, narrower at the lid than the foot, with a rope becket at each end) in the room's south-east corner,
// in a short navy pea jacket with two rows of brass buttons over a checked shirt, a black silk neckerchief, wide white
// duck trousers and black shoes, a low-crowned tarred hat pushed back with its ribbon's two tails behind, grey side
// whiskers and a short clay pipe in his teeth. He holds the fiddle the old country way, low against his chest and not
// under his chin (no chin rest: none was fitted to a fiddle like his), its scroll down and away to his left, and his
// head is tilted to it with his eyes half shut. A pewter mug stands on the floor by his right boot.
//
// Motion (logic/fiddletunes.js FIDDLER_MOTION, all from the song time, nothing random): one bow stroke per note,
// changing direction at each note, the bow never faster than 0.3 m/s and no stroke longer than 0.5 m (Shenandoah's long
// notes are 0.5 m strokes over 1.4 to 2.8 s, 0.18 to 0.3 m/s); the bow's angle follows the string the note is on (the
// arm higher for the G string, lower for the E), turning at no more than 1.5 rad/s; his left-hand fingers go down for
// the note's fingering in 0.06 s; between tunes the bow lifts 3 cm off the strings (in 0.3 s) and drifts over the 7 s rest to where the next tune begins. His
// body sways 2 degrees either side over 5.4 s (2.3 deg/s at its fastest) about his seat. The song time is the live
// fiddle voice's (engine/fiddle.js fiddleClock), so the bow changes as the notes change; before the voice exists he
// keeps his own clock.
//
// Draws: 6 (the still chest and legs; the swaying body with his head, hat, left arm and the fiddle; his four fingers,
// one instanced draw; his right upper arm; his right forearm and hand; the bow), all in the tavern's sailors' material
// (one shader program). Triangles: about 5k on desktop, 2k on the phone. Every mesh is left out of the frame by its own
// bounds, and the whole is drawn only inside the inn (tavern.js's group).

import * as THREE from 'three';
import { skin, merge, tint } from './sculpt.js';
import { sailorHead } from './tavern.js';
import { TAVERN_FIDDLER } from '../logic/dockmap.js';
import { fiddleScore, bowPlan, fiddleAt, FIDDLER_MOTION } from '../logic/fiddletunes.js';
import { fiddleClock } from './fiddle.js';

const D2R = Math.PI / 180;
const HIP_Y = 0.52;
const V = Object.freeze({
  b: 0.98, lean: 0.06, neckY: 1.3,
  jacket: 0x27314c, jacket2: 0x1c2438, shirt: 0xc9c6b8, check: 0x5a6a8a, kerchief: 0x141418, trousers: 0xb9b19a, shoes: 0x1c1915,
  skin: 0xa8795a, hair: 0xbab3a5, brass: 0xb8923c, hat: 0x17181b, ribbon: 0x1d2540,
  chest: 0x3d5648, chest2: 0x2f453a, rope: 0xa8946a, pewter: 0x8d8f8c,
  varnish: 0x6a2c14, neckWood: 0x7a4a26, ebony: 0x141210, maple: 0xc9a66b, string: 0xb8ae94, rosin: 0xcbbf9e, stick: 0x3e2414, hair2: 0xe6dfc8,
});
/** The head handed to tavern.js sailorHead: grey whiskers, the clay pipe in his teeth, his eyes half shut over the tune; no headgear (his hat is his own, below). */
const HEAD = Object.freeze({
  headgear: 'none', beard: 'whiskers', holds: 'clay pipe', seed: 97, R: 0.118, neckY: V.neckY, skin: V.skin, hair: V.hair,
  face: { skull: { wide: 0.95, cheek: 0.06, chin: 0.065, tall: 1.1 }, brow: { thick: 0.04, tilt: 0.08 }, eyes: { open: 0.4 } },
});

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);
const zAt = (y) => -V.lean * Math.pow(Math.max(0, Math.min(1, (y - HIP_Y) / (V.neckY - HIP_Y))), 1.6);
const SH = V.neckY - 0.085; // shoulder height
const SHOULDER_R = v3(0.2 * V.b + 0.02, SH - 0.05, zAt(SH));
const SHOULDER_L = v3(-(0.2 * V.b + 0.02), SH - 0.05, zAt(SH));
const NECK = v3(0, V.neckY, zAt(V.neckY) - 0.01);
const UPPER = 0.29; const FORE = 0.27; // his arm: shoulder to elbow, elbow to the grip

// ---- the fiddle's own frame: u along it (tail to scroll), v across (the E string's side), w out of its top -----------
const TAIL = v3(-0.11, 1.12, zAt(1.12) - 0.15); // the tail end, against his left breast
const FU = v3(-0.42, -0.2, -0.88).normalize();
const FV = (() => { const v0 = v3(-FU.z, 0, FU.x).normalize(); const w0 = new THREE.Vector3().crossVectors(v0, FU).normalize(); const r = 25 * D2R; return { v: v0.clone().multiplyScalar(Math.cos(r)).addScaledVector(w0, -Math.sin(r)), w: w0.clone().multiplyScalar(Math.cos(r)).addScaledVector(v0, Math.sin(r)) }; })();
const FRAME = new THREE.Matrix4().makeBasis(FU, FV.v, FV.w).setPosition(TAIL);
const at = (u, v, w) => TAIL.clone().addScaledVector(FU, u).addScaledVector(FV.v, v).addScaledVector(FV.w, w);
const CONTACT = { u: 0.125, w: 0.04 }; // where the hair meets the strings, between the bridge and the fingerboard's end
const STRING_V = [-0.011, -0.004, 0.004, 0.011]; // G, D, A, E across the top
const BOW_TILT = [0.42, 0.16, -0.12, -0.38]; // the bow's turn about the fiddle's length for each string (radians; the arm higher for G)
const FINGER_U = [0.455, 0.427, 0.4, 0.374]; // the first to the fourth finger's stop along the fingerboard

/** A box in a frame's own axes (x0..x1 along the first, and so on), tinted. */
function box(x0, x1, y0, y1, z0, z1, hex, vary = 0.06, seed = 1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  return tint(g, hex, vary, seed);
}
/** A turned shape (radius, height pairs, bottom up), tinted. */
function lathe(pts, seg, hex, vary = 0.05, seed = 1) {
  return tint(new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y)), seg), hex, vary, seed);
}

/** The fiddle in its own frame (u, v, w as x, y, z), then set against his chest. */
function fiddleGeo(phone) {
  const P = [[0, 0], [0.006, 0.045], [0.025, 0.08], [0.06, 0.1], [0.1, 0.103], [0.14, 0.092], [0.165, 0.07], [0.19, 0.057], [0.215, 0.065], [0.24, 0.078], [0.275, 0.084], [0.31, 0.078], [0.338, 0.058], [0.352, 0.03], [0.355, 0]];
  const sh = new THREE.Shape();
  sh.moveTo(0, 0);
  for (const [u, h] of P.slice(1)) sh.lineTo(u, h);
  for (const [u, h] of P.slice(1, -1).reverse()) sh.lineTo(u, -h);
  sh.lineTo(0, 0);
  const body = new THREE.ExtrudeGeometry(sh, { depth: 0.036, bevelEnabled: !phone, bevelThickness: 0.005, bevelSize: 0.004, bevelSegments: 1, curveSegments: 1 });
  body.deleteAttribute('uv'); body.translate(0, 0, -0.018);
  const parts = [tint(body, V.varnish, 0.12, 3)];
  parts.push(box(0.355, 0.487, -0.012, 0.012, -0.006, 0.022, V.neckWood, 0.06, 4)); // the neck
  parts.push(box(0.27, 0.53, -0.0135, 0.0135, 0.027, 0.035, V.ebony, 0.04, 5)); // the fingerboard
  parts.push(box(0.487, 0.55, -0.011, 0.011, -0.004, 0.02, V.neckWood, 0.06, 6)); // the pegbox
  { const s = new THREE.SphereGeometry(0.017, phone ? 5 : 8, phone ? 4 : 6); s.scale(1, 0.75, 1.1); s.translate(0.565, 0, 0.008); parts.push(tint(s, V.neckWood, 0.08, 7)); } // the scroll
  for (const u of [0.5, 0.532]) { const c = new THREE.CylinderGeometry(0.0035, 0.004, 0.05, 5); c.translate(u, 0, 0.012); parts.push(tint(c, V.ebony, 0.04, 8)); } // the pegs, across it
  parts.push(box(0.015, 0.075, -0.014, 0.014, 0.022, 0.029, V.ebony, 0.04, 9)); // the tailpiece
  parts.push(box(0.162, 0.167, -0.02, 0.02, 0.02, 0.043, V.maple, 0.04, 10)); // the bridge
  parts.push(box(0.03, 0.487, -0.008, 0.008, 0.0385, 0.0395, V.string, 0.02, 11)); // the four strings, as one pale run
  parts.push(box(0.11, 0.15, -0.03, 0.03, 0.0185, 0.0195, V.rosin, 0.05, 12)); // rosin dust on the top under the bow
  for (const s of [-1, 1]) parts.push(box(0.15, 0.205, s * 0.034 - 0.002, s * 0.034 + 0.002, 0.0185, 0.0195, 0x120a06, 0.02, 13)); // the f-holes, as two dark slots
  const g = merge(parts); for (const q of parts) q.dispose();
  g.applyMatrix4(FRAME);
  return g;
}

/** The bow in its own frame: x from the frog (0) to the tip, y up from the hair to the stick. */
function bowGeo(phone) {
  const L = 0.73; const parts = [];
  const stick = new THREE.CylinderGeometry(0.003, 0.0045, L, phone ? 4 : 6); stick.rotateZ(-Math.PI / 2); stick.translate(L / 2, 0.015, 0); parts.push(tint(stick, V.stick, 0.06, 21));
  parts.push(box(0.02, L - 0.01, -0.0005, 0.0005, -0.004, 0.004, V.hair2, 0.03, 22)); // the hair
  parts.push(box(-0.035, 0.03, 0, 0.022, -0.006, 0.006, V.ebony, 0.04, 23)); // the frog
  parts.push(box(L - 0.012, L + 0.004, 0, 0.02, -0.003, 0.003, V.stick, 0.04, 24)); // the head at the tip
  const g = merge(parts); for (const q of parts) q.dispose();
  return g;
}

/** A sleeve-and-hand piece along +y from 0 to `len` (an upper arm, or a forearm ending in a hand). */
function armPiece(len, hand, phone) {
  const S = phone ? { sides: 6, det: 1, budget: 90 } : { sides: 10, det: 3, budget: 220 };
  const r = 0.062;
  const rings = hand
    ? [{ at: [0, 0, 0], r: r * 0.86, color: V.jacket }, { at: [0, len * 0.68, 0], r: r * 0.66, color: V.jacket }, { at: [0, len * 0.72, 0], r: 0.038, color: V.skin }, { at: [0, len * 0.86, 0], r: [0.044, 0.029], color: V.skin }, { at: [0, len, 0], r: [0.03, 0.02], color: V.skin }]
    : [{ at: [0, -0.01, 0], r, color: V.jacket }, { at: [0, len, 0], r: r * 0.86, color: V.jacket }];
  return skin(rings, { sides: S.sides, detail: S.det, budget: S.budget, seed: hand ? 31 : 32, noise: 0.05, color: V.jacket, mottle: 0.12, shade: 0.3 });
}

/** Two-bone reach: the elbow for a shoulder S, a hand H, the two lengths and a hint where the elbow goes. */
export function elbowFor(S, H, a, b, pole) {
  const d = new THREE.Vector3().subVectors(H, S); const D = Math.max(Math.abs(a - b) + 1e-3, Math.min(a + b - 1e-3, d.length()));
  const n = d.normalize(); const x = (a * a - b * b + D * D) / (2 * D); const h = Math.sqrt(Math.max(0, a * a - x * x));
  const m = pole.clone().addScaledVector(n, -pole.dot(n)).normalize();
  return S.clone().addScaledVector(n, x).addScaledVector(m, h);
}

/** The chest and his legs: they do not sway. Body space: facing -z, the chest's middle at the origin on the floor. */
function baseGeo(phone) {
  const parts = [];
  { const g = new THREE.BoxGeometry(0.9, 0.42, 0.48, 2, 1, 2); g.translate(0, 0.21, 0); const p = g.attributes.position; // the chest, narrower at the lid than at its foot
    for (let i = 0; i < p.count; i++) if (p.getY(i) > 0.3) { p.setX(i, p.getX(i) * 0.93); p.setZ(i, p.getZ(i) * 0.9); }
    g.computeVertexNormals(); parts.push(tint(g, V.chest, 0.1, 41)); }
  parts.push(box(-0.44, 0.44, 0.42, 0.46, -0.24, 0.24, V.chest2, 0.08, 42)); // the lid
  for (const s of [-1, 1]) { const t = new THREE.TorusGeometry(0.05, 0.009, 4, phone ? 6 : 9); t.rotateY(Math.PI / 2); t.translate(s * 0.445, 0.3, 0); parts.push(tint(t, V.rope, 0.12, 43 + s)); } // the rope beckets
  const S = phone ? { lb: 120, bb: 36, lsides: 6, det: 1 } : { lb: 300, bb: 100, lsides: 10, det: 3 };
  const hx = 0.094 * V.b;
  for (const sx of [-1, 1]) {
    const spread = sx > 0 ? 1.5 : 1.25; const fz = sx > 0 ? -0.5 : -0.44; // his right boot a little further out
    parts.push(skin([
      { at: [sx * hx, HIP_Y + 0.02, 0.05], r: [0.1 * V.b, 0.105 * V.b], color: V.trousers }, { at: [sx * hx * 1.15, HIP_Y + 0.03, -0.2], r: 0.09 * V.b },
      { at: [sx * hx * spread, HIP_Y + 0.01, -0.42], r: 0.078 * V.b }, { at: [sx * hx * spread, 0.3, fz], r: 0.072 * V.b }, { at: [sx * hx * spread, 0.12, fz], r: 0.07, color: V.trousers }, // wide duck trousers
      { at: [sx * hx * spread, 0.1, fz], r: 0.052, color: V.shoes }, { at: [sx * hx * spread, 0.05, fz], r: 0.05, color: V.shoes },
    ], { sides: S.lsides, detail: S.det, budget: S.lb, seed: 51 + sx, noise: 0.04, color: V.trousers, mottle: 0.12, shade: 0.3 }));
    parts.push(skin([
      { at: [sx * hx * spread, 0.06, fz + 0.06], r: [0.05, 0.05], color: V.shoes }, { at: [sx * hx * spread, 0.045, fz - 0.08], r: [0.046, 0.04] }, { at: [sx * hx * spread, 0.035, fz - 0.17], r: [0.04, 0.03] },
    ], { sides: S.lsides, detail: 1, budget: S.bb, seed: 54 + sx, noise: 0.03, color: V.shoes, mottle: 0.1, shade: 0.3 }));
  }
  { const m = lathe([[0, 0], [0.04, 0], [0.043, 0.01], [0.04, 0.1], [0.044, 0.112], [0.036, 0.112], [0.034, 0.02], [0, 0.02]], phone ? 7 : 10, V.pewter, 0.06, 45); m.translate(0.38, 0, -0.42); parts.push(m); } // his mug, on the floor by his right boot
  const g = merge(parts); for (const q of parts) q.dispose();
  return g;
}

/** The swaying body: torso, buttons, neckerchief, his head and hat, his left arm to the fiddle's neck, and the fiddle. */
function upperGeo(phone) {
  const S = phone ? { tb: 330, sides: 9, det: 1, ab: 110, lsides: 6 } : { tb: 800, sides: 14, det: 3, ab: 260, lsides: 10 };
  const b = V.b; const span = SH - HIP_Y; const parts = [];
  parts.push(skin([
    { at: [0, HIP_Y - 0.09, 0.03], r: [0.17 * b, 0.15 * b], color: V.trousers },
    { at: [0, HIP_Y + 0.02, 0.02], r: [0.176 * b, 0.142 * b], color: V.jacket },
    { at: [0, HIP_Y + span * 0.34, zAt(HIP_Y + span * 0.34)], r: [0.16 * b, 0.132 * b] },
    { at: [0, HIP_Y + span * 0.68, zAt(HIP_Y + span * 0.68)], r: [0.192 * b, 0.138 * b] },
    { at: [0, SH - 0.03, zAt(SH)], r: [0.214 * b, 0.12 * b], color: V.jacket },
    { at: [0, SH + 0.03, zAt(SH) * 1.02], r: [0.1 * b, 0.09 * b], color: V.check },
    { at: [0, V.neckY - 0.035, NECK.z], r: [0.075, 0.075], color: V.kerchief }, // the black silk neckerchief, knotted loose
    { at: [0, V.neckY - 0.012, NECK.z], r: [0.064, 0.066], color: V.kerchief },
    { at: [0, V.neckY + 0.03, NECK.z], r: [0.054, 0.058], color: V.skin },
  ], { sides: S.sides, detail: S.det, budget: S.tb, seed: 61, noise: 0.045, color: V.jacket, color2: V.jacket2, mottle: 0.14, shade: 0.34 }));
  { const k = new THREE.SphereGeometry(0.03, phone ? 5 : 7, phone ? 4 : 5); k.scale(1.1, 0.8, 0.7); k.translate(0, V.neckY - 0.1, NECK.z - 0.075); parts.push(tint(k, V.kerchief, 0.05, 62)); // its knot, and the two ends hanging over his shirt
    for (const s of [-1, 1]) parts.push(box(s * 0.012 - 0.012, s * 0.012 + 0.012, V.neckY - 0.22, V.neckY - 0.1, NECK.z - 0.09, NECK.z - 0.08, V.kerchief, 0.04, 63)); }
  for (const s of [-1, 1]) for (const y of [0.84, 0.95, 1.06]) { // two rows of brass buttons down the pea jacket's front
    const z = zAt(y) - (y < 1 ? 0.134 : 0.142) * b; const bt = new THREE.SphereGeometry(0.011, phone ? 4 : 6, phone ? 3 : 4); bt.scale(1, 1, 0.5); bt.translate(s * 0.075, y, z); parts.push(tint(bt, V.brass, 0.1, 64));
  }
  // his head, tilted to the fiddle and bowed over it, with his own hat
  const head = sailorHead(HEAD, phone);
  const R = HEAD.R; const c = 0.8 * HEAD.face.skull.tall * R; const seg = phone ? 9 : 16;
  const hat = lathe([[1.0 * R, 0], [1.6 * R, 0.02 * R], [1.62 * R, 0.07 * R], [1.08 * R, 0.1 * R], [1.08 * R, 0.6 * R], [0.98 * R, 0.68 * R], [0.0, 0.7 * R]], seg, V.hat, 0.04, 71); // a low-crowned tarred hat
  const band = lathe([[1.1 * R, 0.1 * R], [1.11 * R, 0.3 * R]], seg, V.ribbon, 0.04, 72);
  const tails = [-1, 1].map((s) => { const t = box(-0.009, 0.009, -0.13, 0, -0.002, 0.002, V.ribbon, 0.04, 73 + s); t.rotateZ(s * 0.12); t.rotateX(-0.25); t.translate(s * 0.02, 0.2 * R, 1.08 * R); return t; }); // its ribbon's two tails, behind
  const hg = merge([hat, band, ...tails]); hat.dispose(); band.dispose(); for (const t of tails) t.dispose();
  hg.rotateX(0.28); hg.translate(0, c + 0.55 * R, 0.01); // pushed back on his head
  const hd = merge([head, hg]); head.dispose(); hg.dispose();
  const M = FIDDLER_MOTION;
  hd.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(-M.headPitchDeg * D2R, M.headYawDeg * D2R, M.headRollDeg * D2R, 'YXZ')).setPosition(NECK));
  parts.push(hd);
  // his left arm, still: the shoulder down under the fiddle to his hand round its neck at the first position
  const hand = at(0.46, 0.0, -0.012);
  const elbow = elbowFor(SHOULDER_L, hand, UPPER, FORE, v3(0.25, -1, -0.35));
  const wrist = hand.clone().addScaledVector(new THREE.Vector3().subVectors(hand, elbow).normalize(), -0.06);
  const tip = at(0.47, 0.03, 0.02);
  parts.push(skin([
    { at: SHOULDER_L.toArray(), r: 0.062, color: V.jacket }, { at: elbow.toArray(), r: 0.054 }, { at: wrist.clone().lerp(elbow, 0.1).toArray(), r: 0.042, color: V.jacket },
    { at: wrist.toArray(), r: 0.036, color: V.skin }, { at: hand.toArray(), r: [0.04, 0.03], color: V.skin }, { at: tip.toArray(), r: [0.026, 0.018], color: V.skin },
  ], { sides: S.lsides, detail: S.det, budget: S.ab, seed: 66, noise: 0.05, color: V.jacket, mottle: 0.12, shade: 0.3 }));
  parts.push(fiddleGeo(phone));
  const g = merge(parts); for (const q of parts) q.dispose();
  return g;
}

/**
 * Builds the fiddler into `parent` (the tavern's group) at dockmap.js TAVERN_FIDDLER, in `mat` (the sailors' material).
 * Returns { update(dt), probe(), dispose() }.
 */
export function buildFiddler(parent, phone, mat) {
  const F = TAVERN_FIDDLER; const M = FIDDLER_MOTION;
  const root = new THREE.Group(); root.name = 'tavern:fiddler'; root.position.set(F.x, 0, F.z); root.rotation.y = F.yaw;
  const geos = [];
  const mesh = (geo, name, to) => { geos.push(geo); const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = false; to.add(m); return m; };
  mesh(baseGeo(phone), 'tavern:fiddler-chest', root);
  const swayPivot = new THREE.Group(); swayPivot.position.set(0, HIP_Y, 0); root.add(swayPivot);
  const body = new THREE.Group(); body.position.set(0, -HIP_Y, 0); swayPivot.add(body); // body space under the pivot
  mesh(upperGeo(phone), 'tavern:fiddler-body', body);
  const armU = mesh(armPiece(UPPER, false, phone), 'tavern:fiddler-arm', body);
  const armF = mesh(armPiece(FORE + 0.03, true, phone), 'tavern:fiddler-forearm', body);
  const bow = mesh(bowGeo(phone), 'tavern:fiddler-bow', body); bow.matrixAutoUpdate = false;
  // the four fingers of his left hand, one instanced draw
  const fg = new THREE.SphereGeometry(1, phone ? 4 : 6, phone ? 3 : 4); fg.scale(0.0085, 0.017, 0.0085); tint(fg, V.skin, 0.06, 81); geos.push(fg);
  const fingers = new THREE.InstancedMesh(fg, mat, 4); fingers.name = 'tavern:fiddler-fingers'; fingers.castShadow = false; body.add(fingers);
  fingers.boundingSphere = new THREE.Sphere(at(0.41, 0, 0.04), 0.12); fingers.frustumCulled = true;
  parent.add(root);

  const score = fiddleScore(); const plan = bowPlan(score);
  const lift = [0, 0, 0, 0]; // each finger: 0 down on the string, 1 up
  let own = 0; let tilt = BOW_TILT[1]; let off = 0; let lastBow = null; let lastSway = 0; let lastT = null;
  const probe = { bowSpeedMax: 0, swayRateMax: 0, bow: 0, string: 1, fingers: 0, playing: 0, songT: 0, sway: 0 };
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const Y = v3(0, 1, 0); const ONE = v3(1, 1, 1);
  const fdir = new THREE.Vector3(); const up = new THREE.Vector3(); const side = new THREE.Vector3();

  function place(songT, dt) {
    const st = fiddleAt(songT, score, plan);
    // the bow's angle follows the string, at no more than 1.5 rad/s; between tunes it lifts off the strings
    const want = BOW_TILT[st.string]; const maxD = 1.5 * dt; tilt += Math.max(-maxD, Math.min(maxD, want - tilt));
    off += Math.max(-dt / 0.3, Math.min(dt / 0.3, (st.playing ? 0 : 1) - off));
    fdir.copy(FV.v).multiplyScalar(Math.cos(tilt)).addScaledVector(FV.w, Math.sin(tilt)); // contact toward the frog
    up.copy(FV.w).multiplyScalar(Math.cos(tilt)).addScaledVector(FV.v, -Math.sin(tilt)); // from the hair up to the stick
    const xAxis = fdir.clone().negate(); side.crossVectors(xAxis, up);
    const contact = at(CONTACT.u, STRING_V[st.string] * 0.5, CONTACT.w).addScaledVector(up, 0.03 * off);
    const frog = contact.clone().addScaledVector(fdir, st.bow);
    m4.makeBasis(xAxis, up, side).setPosition(frog); bow.matrix.copy(m4); bow.matrixWorldNeedsUpdate = true;
    // his right arm reaches the frog: the grip just over the stick at the frog
    const grip = frog.clone().addScaledVector(up, 0.03).addScaledVector(xAxis, 0.01);
    const elbow = elbowFor(SHOULDER_R, grip, UPPER, FORE, v3(1, -0.7, 0.6));
    q.setFromUnitVectors(Y, new THREE.Vector3().subVectors(elbow, SHOULDER_R).normalize()); armU.position.copy(SHOULDER_R); armU.quaternion.copy(q);
    q.setFromUnitVectors(Y, new THREE.Vector3().subVectors(grip, elbow).normalize()); armF.position.copy(elbow); armF.quaternion.copy(q);
    armF.scale.set(1, elbow.distanceTo(grip) / FORE, 1);
    // the left hand's fingers, stopping the note's string
    for (let i = 0; i < 4; i++) {
      const goal = st.playing && i < st.fingers ? 0 : 1; const step = dt / M.fingerTime;
      lift[i] = goal > lift[i] ? Math.min(goal, lift[i] + step) : Math.max(goal, lift[i] - step);
      const p = at(FINGER_U[i], STRING_V[st.string] + 0.006, 0.05 + 0.022 * lift[i]);
      m4.compose(p, q.setFromUnitVectors(Y, FV.w), ONE); fingers.setMatrixAt(i, m4);
    }
    fingers.instanceMatrix.needsUpdate = true;
    // his sway, about his seat
    const sway = M.swayDeg * D2R * Math.sin((2 * Math.PI * songT) / M.swayPeriod);
    swayPivot.rotation.z = sway;
    if (dt > 0 && lastT != null && songT > lastT && songT - lastT < 0.2) {
      if (lastBow != null) probe.bowSpeedMax = Math.max(probe.bowSpeedMax, Math.abs(st.bow - lastBow) / (songT - lastT));
      probe.swayRateMax = Math.max(probe.swayRateMax, Math.abs(sway - lastSway) / D2R / (songT - lastT));
    }
    lastBow = st.bow; lastSway = sway; lastT = songT;
    Object.assign(probe, { bow: st.bow, string: st.string, fingers: st.fingers, playing: st.playing ? 1 : 0, songT, sway: sway / D2R });
  }
  place(0, 0);
  const tris = geos.reduce((n, g) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0) + 3 * ((fg.index ? fg.index.count : fg.attributes.position.count) / 3);

  return {
    root,
    update(dt) {
      dt = Math.max(0, Math.min(0.1, dt || 0)); own += dt;
      const t = fiddleClock.t != null ? fiddleClock.t : own; // the voice's song time when it plays, else his own clock
      place(t, dt);
    },
    probe: () => ({ fiddlerX: F.x, fiddlerZ: F.z, fiddlerDraws: 6, fiddlerTris: Math.round(tris), fiddlerBow: probe.bow, fiddlerString: probe.string, fiddlerFingers: probe.fingers,
      fiddlerPlaying: probe.playing, fiddlerSongT: probe.songT, fiddlerSway: probe.sway, fiddlerBowSpeedMax: probe.bowSpeedMax, fiddlerSwayRateMax: probe.swayRateMax }),
    dispose() { for (const g of geos) g.dispose(); fingers.dispose(); if (root.parent) root.parent.remove(root); },
  };
}
