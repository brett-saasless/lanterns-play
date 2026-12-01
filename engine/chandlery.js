// The knot board round (the owner, 2026-11-30: "the knots are hard to find, th box where they are kept does not give any
// indication tehy are there and it is hard to see them. ther is no sign, clue or shopkeeper"). The ship chandler's
// frontage on the quay, drawn from engine/knotboard.js's data and the logic's places:
//   - the knot board on its stand's quay face: a dark-stained board in a rope frame, a pale header painted
//     "KNOTS FOR THE GREEN HAND", six turned pegs, and on each the knot the logic names for it (dockmap.js KNOT_PEGS),
//     in tarred hemp, its painted name under it (script.js DOCK_KNOT_NAMES). While the warden holds a knot
//     (sim.waves.proofs.knot) its peg stands empty; put back, it hangs there again;
//   - the hanging shop sign over his window on an iron bracket, "SHIP CHANDLER" with a painted fouled anchor;
//   - the chandler himself beside the board (dockmap.js CHANDLER, solid there through the kit), in the barkeep's way
//     (tavern.js's kit and head, dockart.js CHANDLER_IDLE's one clock): a faded blue shirt with the sleeves rolled, a
//     canvas bib apron, a dark peaked cloth cap, grey whiskers; he coils down a line onto his left forearm, looks up
//     the quay now and then, and looks at the warden when he comes within 4 m.
// Draws: the board, pegs, frame, spar, sign and bracket in one (vertex colour); the knots in one; the painted words
// (one canvas) in one; the chandler's body, head and coiling arm in three. Six in all. No light is made: every surface
// here carries a constant wash of its own colour (KNOT_BOARD.wash, under the 0.34 cap, no time term), since the
// chandler's lamp stands behind the board's plane. Reduced flash: nothing here flashes.

import * as THREE from 'three';
import { skin, merge, tint } from './sculpt.js';
import { sailorHead } from './tavern.js';
import { CHANDLER, KNOT_PEGS, KNOTS } from '../logic/dockmap.js';
import { DOCK_KNOT_NAMES } from '../logic/script.js';
import { KNOT_BOARD, CHANDLER_SIGN, CHANDLER_FASCIA, knotBoardPlan, knotToWorld } from './knotboard.js';
import { CHANDLER_IDLE, chandlerAt, headTurnStep, TAVERN, CHANDLER_LAMP } from './dockart.js';

const D2R = Math.PI / 180;
const count = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const washed = (mat, w, key, glow = null) => {
  mat.onBeforeCompile = (shader) => {
    // (F2a: "the lamp visibly lighting the board") with `glow`, the lamp's baked warm pool: a constant share of the
    // surface's own colour, warmed, falling off from the lantern's place over `glow.r` metres. No time term; wash + k
    // stays under the 0.34 cap.
    if (glow) {
      shader.vertexShader = shader.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vLampW;').replace('#include <project_vertex>', '#include <project_vertex>\n  vLampW = (modelMatrix * vec4(transformed, 1.0)).xyz;');
      const c = new THREE.Color(glow.hex); const v3 = (a) => `vec3(${a.map((n) => n.toFixed(4)).join(', ')})`;
      shader.fragmentShader = shader.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vLampW;').replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>
  { float lampF = clamp(1.0 - distance(vLampW, ${v3(glow.at)}) / ${glow.r.toFixed(3)}, 0.0, 1.0);
    totalEmissiveRadiance += diffuseColor.rgb * (${w.toFixed(2)} + ${glow.k.toFixed(3)} * lampF * lampF * ${v3([c.r, c.g, c.b])}); }`);
    } else shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${w.toFixed(2)};`);
  };
  mat.customProgramCacheKey = () => key;
  return mat;
};

// ---- rope -----------------------------------------------------------------------------------------------------------

/** A smooth run through `pts` (centripetal Catmull-Rom), resampled every `step` metres. */
function smooth(pts, step) {
  const V = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const curve = new THREE.CatmullRomCurve3(V, false, 'centripetal');
  const n = Math.max(4, Math.ceil(curve.getLength() / step));
  return curve.getSpacedPoints(n);
}

/**
 * A laid line along `pts`: a tube of `sides` round, its colour carrying the three strands' lay (a light and dark twist
 * round it, one turn in `lay` metres) and a dark tarred whipping over the last `whip` metres of each end. Indexed,
 * position + normal + colour, for sculpt.js merge.
 */
function rope(pts, r, { sides = 6, step = 0.012, hex = KNOT_BOARD.hemp, lay = 0.05, whip = 0.016, seed = 1 } = {}) {
  const P = smooth(pts, step); const n = P.length;
  const base = new THREE.Color(hex); const tar = new THREE.Color(KNOT_BOARD.tar);
  const pos = new Float32Array(n * sides * 3); const nor = new Float32Array(n * sides * 3); const col = new Float32Array(n * sides * 3);
  const T = []; for (let i = 0; i < n; i++) T.push(P[Math.min(n - 1, i + 1)].clone().sub(P[Math.max(0, i - 1)]).normalize());
  let N = new THREE.Vector3(0, 0, 1); if (Math.abs(N.dot(T[0])) > 0.9) N.set(1, 0, 0);
  N.sub(T[0].clone().multiplyScalar(N.dot(T[0]))).normalize();
  let along = 0; const c = new THREE.Color();
  for (let i = 0; i < n; i++) {
    if (i > 0) { // parallel transport: no twist but the lay's
      along += P[i].distanceTo(P[i - 1]);
      N.sub(T[i].clone().multiplyScalar(N.dot(T[i]))).normalize();
    }
    const B = new THREE.Vector3().crossVectors(T[i], N).normalize();
    const total = 0; void total;
    for (let k = 0; k < sides; k++) {
      const a = (k / sides) * Math.PI * 2;
      const dx = N.x * Math.cos(a) + B.x * Math.sin(a); const dy = N.y * Math.cos(a) + B.y * Math.sin(a); const dz = N.z * Math.cos(a) + B.z * Math.sin(a);
      const o = (i * sides + k) * 3;
      pos[o] = P[i].x + dx * r; pos[o + 1] = P[i].y + dy * r; pos[o + 2] = P[i].z + dz * r;
      nor[o] = dx; nor[o + 1] = dy; nor[o + 2] = dz;
      const strand = 0.82 + 0.18 * Math.cos(3 * a + (along / lay) * Math.PI * 2 + seed);
      c.copy(base).multiplyScalar(strand);
      col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
    }
  }
  // the whippings at each end
  const len = along; let run = 0;
  for (let i = 0; i < n; i++) { if (i > 0) run += P[i].distanceTo(P[i - 1]); if (run < whip || len - run < whip) for (let k = 0; k < sides; k++) { const o = (i * sides + k) * 3; col[o] = tar.r; col[o + 1] = tar.g; col[o + 2] = tar.b; } }
  const idx = [];
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < sides; k++) {
    const a = i * sides + k; const b = i * sides + ((k + 1) % sides); const cc = a + sides; const d = b + sides;
    idx.push(a, cc, b, b, cc, d);
  }
  for (const end of [0, n - 1]) { for (let k = 1; k < sides - 1; k++) { const s = end * sides; if (end === 0) idx.push(s, s + k + 1, s + k); else idx.push(s, s + k, s + k + 1); } } // the cut ends, closed
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/** A box from its corners, tinted. */
const block = (x0, x1, y0, y1, z0, z1, hex, vary = 0.08, seed = 1) => tint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hex, vary, seed);
/** A turned shape along +x from x0 ([radius, length] profile points), tinted: a peg, a knob, a spar's end. */
function turnedX(prof, x0, y, z, hex, seg, seed) {
  const g = new THREE.LatheGeometry(prof.map(([r, l]) => new THREE.Vector2(Math.max(0.0005, r), l)), seg);
  g.rotateZ(-Math.PI / 2); g.translate(x0, y, z);
  return tint(g, hex, 0.06, seed);
}

// ---- the painted words (one canvas) ---------------------------------------------------------------------------------

const ATLAS = Object.freeze({ w: 1024, h: 640, header: [0, 0, 1024, 64], sign: [0, 72, 1024, 300], names: [0, 396, 1020, 90], fascia: [0, 512, 1024, 124] }); // (KB1a, KB2a: the sign's board larger, the names in a row of their own, with dark board round it so nothing pale bleeds in; F2a: 170 by 90 px a name, the larger quads' own shape, and the fascia over the shop doors, 1024 by 124, its board's own shape)

/** The painted fouled anchor, its ring's top at (ax, top), `k` times the hanging sign's own (whose shank runs 198 px). */
function anchor(g, ax, top, k) {
  g.save(); g.translate(ax, top); g.scale(k, k); g.lineCap = 'round';
  const bot = 198;
  g.lineWidth = 12; g.beginPath(); g.moveTo(0, 26); g.lineTo(0, bot); g.stroke(); // the shank
  g.beginPath(); g.moveTo(-46, 46); g.lineTo(46, 46); g.stroke(); // the stock
  g.lineWidth = 9; g.beginPath(); g.arc(0, 12, 14, 0, Math.PI * 2); g.stroke(); // the ring
  g.lineWidth = 12; g.beginPath(); g.arc(0, bot - 58, 58, Math.PI * 0.15, Math.PI * 0.85); g.stroke(); // the arms
  for (const s of [-1, 1]) { const tx = s * 58 * Math.cos(Math.PI * 0.15); const ty = bot - 58 + 58 * Math.sin(Math.PI * 0.15); g.beginPath(); g.moveTo(tx, ty); g.lineTo(tx + s * 16, ty - 26); g.lineTo(tx - s * 8, ty - 12); g.closePath(); g.fill(); } // the flukes
  g.lineWidth = 5; g.beginPath(); g.moveTo(14, 16); // the fouling line: from the ring, round the shank twice, off past the arm
  g.bezierCurveTo(60, 40, -60, 80, 4, 110); g.bezierCurveTo(60, 132, -50, 150, -30, bot - 40); g.bezierCurveTo(-20, bot - 20, 40, bot - 6, 70, bot - 30); g.stroke();
  g.restore();
}

function paintAtlas() {
  const c = document.createElement('canvas'); c.width = ATLAS.w; c.height = ATLAS.h;
  const g = c.getContext('2d'); g.clearRect(0, 0, c.width, c.height);
  // every word is painted on its own ground, so the quads are opaque (thin strokes kept by a cut-out were lost at a distance)
  { const [x, y, w, h] = ATLAS.header; g.fillStyle = `#${KNOT_BOARD.pale.toString(16).padStart(6, '0')}`; g.fillRect(x, y, w, h); }
  { const [, y, , h] = ATLAS.names; g.fillStyle = `#${KNOT_BOARD.stain.toString(16).padStart(6, '0')}`; g.fillRect(0, y - 20, ATLAS.w, h + 28); }
  { const [x, y, w, h] = ATLAS.fascia; g.fillStyle = `#${CHANDLER_FASCIA.board.toString(16).padStart(6, '0')}`; g.fillRect(x, y, w, h); }
  { const [x, y, w, h] = ATLAS.sign; g.fillStyle = `#${CHANDLER_SIGN.board.toString(16).padStart(6, '0')}`; g.fillRect(x, y, w, h); }
  const hex = (n) => `#${n.toString(16).padStart(6, '0')}`;
  const fit = (text, font, px, room) => { let s = px; g.font = font(s); while (g.measureText(text).width > room && s > 8) { s -= 1; g.font = font(s); } return s; };
  // the header: dark sign-writer's capitals on the pale board, spaced out
  { const [x, y, w, h] = ATLAS.header; g.fillStyle = hex(KNOT_BOARD.ink); g.textAlign = 'center'; g.textBaseline = 'middle';
    const t = KNOT_BOARD.title.split('').join(String.fromCharCode(8202)); fit(t, (s) => `bold ${s}px Georgia, 'Times New Roman', serif`, 46, w - 40); g.fillText(t, x + w / 2, y + h / 2 + 2); }
  // each knot's name: pale paint in a clerk's slanting hand, on the dark board
  // (KB2a: "make the names bigger"; close up "Bowline" was fainter and smaller than the rest) one size for all six, in
  // condensed sign-writer's letters (drawn 0.8 wide), a name of two words or more in two lines ("Figure of / eight"),
  // the largest size the longest line allows in its cell
  { const [x0, y, w, h] = ATLAS.names; const cw = w / 6; const SQ = 0.8; g.fillStyle = hex(KNOT_BOARD.pale); g.textAlign = 'center'; g.textBaseline = 'middle';
    const font = (s) => `italic bold ${s}px Georgia, 'Times New Roman', serif`;
    const lines = DOCK_KNOT_NAMES.map((name) => { const ws = name.split(' '); return ws.length < 2 ? [name] : [ws.slice(0, -1).join(' '), ws[ws.length - 1]]; });
    const px = Math.min(Math.floor(h / 2 / 0.98), ...lines.flat().map((t) => fit(t, font, 60, (cw - 18) / SQ))); g.font = font(px);
    lines.forEach((ls, i) => ls.forEach((t, j) => { g.save(); g.translate(x0 + cw * i + cw / 2, y + h / 2 + (j - (ls.length - 1) / 2) * px * 0.98 + 2); g.scale(SQ, 1); g.fillText(t, 0, 0); g.restore(); })); }
  // the sign: a fouled anchor, then the words, in dark paint on the pale board, a rule inside its edge
  { const [x, y, w, h] = ATLAS.sign; const ink = hex(CHANDLER_SIGN.ink); g.strokeStyle = ink; g.fillStyle = ink;
    g.lineWidth = 6; g.strokeRect(x + 10, y + 10, w - 20, h - 20); g.lineWidth = 2; g.strokeRect(x + 22, y + 22, w - 44, h - 44);
    anchor(g, x + 120, y + 50, 1);
    g.textAlign = 'center'; g.textBaseline = 'middle';
    // (KB1a: "make the sign bigger ... so it reads from where you arrive") the words in two lines, SHIP over CHANDLER, each as large as the board allows
    const room = w - 240 - 40; const rows = CHANDLER_SIGN.words.split(' '); const font = (s) => `bold ${s}px Georgia, 'Times New Roman', serif`;
    const px = Math.min(Math.floor((h - 70) / rows.length / 0.8), ...rows.map((r) => fit(r, font, 160, room))); g.font = font(px);
    rows.forEach((r, i) => g.fillText(r, x + 240 + room / 2, y + h / 2 + (i - (rows.length - 1) / 2) * px * 0.86 + 4)); }
  // (F2a) the fascia over the shop doors: SHIP CHANDLER in dark capitals as large as the band allows, a rule inside its
  // edge, a small fouled anchor at each end. The words are drawn 0.86 wide, a sign-writer's condensed letter, so they stand taller
  { const [x, y, w, h] = ATLAS.fascia; const ink = hex(CHANDLER_FASCIA.ink); g.strokeStyle = ink; g.fillStyle = ink;
    g.lineWidth = 5; g.strokeRect(x + 6, y + 6, w - 12, h - 12); g.lineWidth = 2; g.strokeRect(x + 14, y + 14, w - 28, h - 28);
    for (const ax of [x + 36, x + w - 36]) anchor(g, ax, y + 22, 0.4);
    const SQ = 0.86; const room = (w - 2 * 66) / SQ; const font = (s2) => `bold ${s2}px Georgia, 'Times New Roman', serif`;
    const px = Math.min(Math.floor((h - 34) / 0.72), fit(CHANDLER_FASCIA.words, font, 140, room)); g.font = font(px); g.textAlign = 'center'; g.textBaseline = 'middle';
    g.save(); g.translate(x + w / 2, y + h / 2 + 4); g.scale(SQ, 1); g.fillText(CHANDLER_FASCIA.words, 0, 0); g.restore(); }
  const map = new THREE.CanvasTexture(c); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 4;
  return map;
}

/** A quad facing +x at x, its middle at (y, z), w along z and h tall, its texture the atlas rectangle `rect` (u runs toward -z: the warden on the quay looks west, so -z is his right). */
function quadX(x, y, z, w, h, rect) {
  const [rx, ry, rw, rh] = rect; const U0 = rx / ATLAS.w; const U1 = (rx + rw) / ATLAS.w; const V1 = 1 - ry / ATLAS.h; const V0 = 1 - (ry + rh) / ATLAS.h;
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute([x, y - h / 2, z + w / 2, x, y - h / 2, z - w / 2, x, y + h / 2, z - w / 2, x, y + h / 2, z + w / 2], 3));
  g.setAttribute('normal', new THREE.Float32BufferAttribute([1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0], 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([U0, V0, U1, V0, U1, V1, U0, V1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  return g;
}

// ---- the chandler -------------------------------------------------------------------------------------------------

/** The ship chandler: spare and grey, a faded blue shirt with the sleeves rolled to the elbow, a canvas bib apron to the shin, dark trousers and boots, a dark flat cloth cap, grey side whiskers. */
const CHANDLER_FIG = Object.freeze({
  headgear: 'flat cap', beard: 'whiskers', holds: 'coil', seed: 97, R: 0.118, neckY: 1.52,
  shirt: 0x6e8299, roll: 0xaebccb, apron: 0xbfae88, apron2: 0xa8976f, strap: 0x8a7a58, neckcloth: 0x2e3238, trousers: 0x34363a, boots: 0x1c1712, skin: 0xb68866, hair: 0xa29a8c, cap: 0x2c2a2a, cap2: 0x1f1d1d, coil: KNOT_BOARD.hemp,
  face: { skull: { wide: 0.95, cheek: 0.05, chin: 0.065, tall: 1.12, socket: 0.065, temple: 0.05 }, brow: { thick: 0.034, tilt: 0.06 }, eyes: { open: 0.5 } },
});
const CH_SH = [0.205, 1.4, -0.01]; // his right shoulder in his own space (he faces -z); the left is its mirror

/** One arm from the shoulder at the origin: the shirt sleeve rolled to the elbow, a bare forearm forward, the hand at his waist before him. `sx` 1 is his right. */
function chandlerArm(sx, phone) {
  const v = CHANDLER_FIG; const S = phone ? { ab: 110, sides: 6, det: 1 } : { ab: 260, sides: 10, det: 3 };
  const e = [sx * 0.035, -0.26, -0.03]; const w = [-sx * 0.04, -0.33, -0.26]; const f = [-sx * 0.07, -0.34, -0.35];
  const mid = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
  const g = skin([
    // (KB4a: "make the rolled sleeves show") the sleeve to the elbow, then the roll: a fat cuff of the shirt turned inside out, paler than the sleeve, before the bare forearm
    { at: [0, 0, 0], r: 0.06, color: v.shirt }, { at: mid([0, 0, 0], e, 0.86), r: 0.054, color: v.shirt }, { at: e, r: 0.071, color: v.roll }, { at: mid(e, w, 0.13), r: 0.071, color: v.roll },
    { at: mid(e, w, 0.2), r: 0.042, color: v.skin }, { at: w, r: 0.034, color: v.skin }, { at: mid(w, f, 0.55), r: [0.042, 0.027], color: v.skin }, { at: f, r: [0.028, 0.02], color: v.skin },
  ], { sides: S.sides, detail: S.det, budget: S.ab, seed: v.seed + 8 + sx, noise: 0.05, color: v.shirt, mottle: 0.1, shade: 0.3 });
  return { g, hand: f };
}

/**
 * A coil of line: `turns` rings of hemp hanging over his forearm, its top at the origin. (F2a: "the coil reading as rope";
 * hung in the y-z plane it was edge-on to anyone before him and read as a plank) the rings are turned COIL_TURN_DEG toward
 * his front, fanned a little apart as hanks hang, each a laid line (rope(): the strands' twist in its colour), and the
 * line's end hangs from the coil's foot with its dark whipping.
 */
const COIL_TURN_DEG = 50;
function coilOf(turns, phone) {
  const out = []; const turn = COIL_TURN_DEG * D2R; const n = phone ? 16 : 26;
  const phi = Math.PI / 2 + turn; const face = (p) => [p[0] * Math.cos(phi) + p[2] * Math.sin(phi), p[1], -p[0] * Math.sin(phi) + p[2] * Math.cos(phi)]; // about y: the ring's normal from his side (x) toward his front (-z)
  for (let i = 0; i < turns; i++) {
    const R0 = 0.13 - i * 0.008; const pts = [];
    // a ring in its own x-y plane (normal z, toward his front once turned), hung from its top, each ring a little lower and swung a little out
    for (let k = 0; k <= n; k++) { const a = Math.PI / 2 + (k / n) * Math.PI * 2 + i * 0.4; pts.push([R0 * Math.cos(a), -R0 + R0 * Math.sin(a) - i * 0.006, 0.018 * (i - (turns - 1) / 2)]); }
    out.push(rope(pts.map(face), 0.018, { sides: phone ? 5 : 6, step: phone ? 0.05 : 0.03, hex: i % 2 ? KNOT_BOARD.hemp2 : KNOT_BOARD.hemp, lay: 0.07, whip: 0, seed: 30 + i }));
  }
  // the line's end, out of the coil's foot and hanging, its whipping dark
  out.push(rope([[0.03, -0.25, 0.02], [0.05, -0.31, 0.03], [0.055, -0.38, 0.035], [0.05, -0.45, 0.03]].map(face), 0.018, { sides: phone ? 5 : 6, step: 0.04, hex: KNOT_BOARD.hemp, lay: 0.07, whip: 0.03, seed: 40 }));
  return out;
}

/** His standing body, facing -z, feet at the origin: trunk, bib apron and its strap, legs, boots, his left arm with the coil over its forearm. His right arm is its own piece (it coils). */
function chandlerBody(phone) {
  const v = CHANDLER_FIG; const S = phone ? { tb: 330, lb: 110, bb: 36, sides: 9, lsides: 6, det: 1 } : { tb: 800, lb: 280, bb: 100, sides: 14, lsides: 10, det: 3 };
  const parts = [];
  parts.push(skin([
    { at: [0, 0.9, 0], r: [0.16, 0.12], color: v.trousers }, { at: [0, 1.0, 0], r: [0.165, 0.125], color: v.shirt },
    { at: [0, 1.15, -0.008], r: [0.17, 0.13] }, { at: [0, 1.3, -0.006], r: [0.185, 0.128] }, { at: [0, 1.41, -0.008], r: [0.2, 0.112], color: v.shirt },
    { at: [0, 1.47, -0.01], r: [0.095, 0.085], color: v.shirt }, { at: [0, 1.5, -0.012], r: [0.066, 0.066], color: v.neckcloth },
    { at: [0, 1.52, -0.012], r: [0.058, 0.06], color: v.neckcloth }, { at: [0, 1.555, -0.012], r: [0.052, 0.055], color: v.skin },
  ], { sides: S.sides, detail: S.det, budget: S.tb, seed: v.seed, noise: 0.04, color: v.shirt, mottle: 0.12, shade: 0.34 }));
  parts.push(skin([ // the apron's skirt: tied at the waist, to the shin
    { at: [0, 1.06, -0.006], r: [0.172, 0.134], color: v.apron }, { at: [0, 1.0, -0.008], r: [0.18, 0.142] }, { at: [0, 0.72, -0.01], r: [0.19, 0.14] }, { at: [0, 0.4, -0.012], r: [0.198, 0.136], color: v.apron2 },
  ], { sides: S.sides, detail: 1, budget: phone ? 120 : 300, seed: v.seed + 1, noise: 0.03, color: v.apron, mottle: 0.12, shade: 0.3 }));
  // the bib: a panel of the same canvas on his chest, its strap round his neck, and the tie at his waist
  parts.push(block(-0.13, 0.13, 1.06, 1.36, -0.142, -0.128, v.apron, 0.1, v.seed + 2));
  for (const s of [-1, 1]) parts.push(block(s * 0.11 - 0.012, s * 0.11 + 0.012, 1.34, 1.49, -0.13 + 0.03 * (1 - s) * 0, -0.1, v.strap, 0.08, v.seed + 3));
  for (const sx of [-1, 1]) {
    parts.push(skin([
      { at: [sx * 0.085, 0.92, 0], r: 0.085, color: v.trousers }, { at: [sx * 0.09, 0.5, 0], r: 0.066 }, { at: [sx * 0.09, 0.3, 0], r: 0.054, color: v.trousers },
      { at: [sx * 0.09, 0.26, 0], r: 0.058, color: v.boots }, { at: [sx * 0.09, 0.06, 0], r: 0.048, color: v.boots },
    ], { sides: S.lsides, detail: 1, budget: S.lb, seed: v.seed + 4 + sx, noise: 0.03, color: v.trousers, mottle: 0.12, shade: 0.3 }));
    parts.push(skin([
      { at: [sx * 0.09, 0.06, 0.04], r: [0.05, 0.054], color: v.boots }, { at: [sx * 0.09, 0.05, -0.1], r: [0.048, 0.044] }, { at: [sx * 0.09, 0.04, -0.2], r: [0.042, 0.032] },
    ], { sides: S.lsides, detail: 1, budget: S.bb, seed: v.seed + 6 + sx, noise: 0.03, color: v.boots, mottle: 0.1, shade: 0.3 }));
  }
  const left = chandlerArm(-1, phone); left.g.translate(-CH_SH[0], CH_SH[1], CH_SH[2]); parts.push(left.g);
  // the coil over his left forearm, before his left hip
  const hand = [-CH_SH[0] + left.hand[0], CH_SH[1] + left.hand[1], CH_SH[2] + left.hand[2]];
  for (const c of coilOf(phone ? 3 : 4, phone)) { c.translate(hand[0] + 0.02, hand[1] + 0.03, hand[2] + 0.1); parts.push(c); }
  const g = merge(parts); for (const q of parts) q.dispose();
  return { g, coilAt: [hand[0] + 0.02, hand[1] - 0.09, hand[2] + 0.1] };
}

// ---- the build ----------------------------------------------------------------------------------------------------

/** (F2a) Where the lamp's baked pool is centred: the point on the board's face nearest the lantern (dockart.js CHANDLER_LAMP), a little under its foot. */
function lampPoolAt() {
  const B = KNOT_BOARD;
  return [B.faceX, Math.min(B.y1, CHANDLER_LAMP.y - 0.35), Math.max(B.z0, Math.min(B.z1, CHANDLER_LAMP.z))];
}

/**
 * Builds the chandlery into `parent` (the dock's group, so the harbour's own node takes it with the quay at cast-off).
 * Returns { group, update(sim, dt), probe(), setReducedFlash(), dispose() }.
 */
export function buildChandlery(parent, tier) {
  const phone = !!tier && tier.name === 'phone';
  const group = new THREE.Group(); group.name = 'dock:chandlery';
  const B = KNOT_BOARD; const SG = CHANDLER_SIGN; const plan = knotBoardPlan();
  const glow = { ...B.glow, at: lampPoolAt() };
  const frameMat = washed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 }), B.wash, 'chandlery-wood', glow);
  const ropeMat = washed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0 }), B.wash, 'chandlery-rope', glow);
  const figMat = washed(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide }), 0.22, 'chandlery-figure');
  const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.castShadow = false; group.add(m); return m; };
  const seg = phone ? 8 : 12; const sides = phone ? 5 : 7; const step = phone ? 0.016 : 0.009;

  // the board, its header, its rope frame, the pegs and the clove's spar; the sign's board and its iron
  const wood = [];
  wood.push(block(B.faceX - B.thick, B.faceX, B.y0, B.y1, B.z0, B.z1, B.stain, 0.1, 3));
  wood.push(block(B.faceX, B.faceX + B.header.proud, B.header.y0, B.header.y1, B.z0 + B.header.inset, B.z1 - B.header.inset, B.pale, 0.06, 4));
  for (const [y0, y1] of [[B.header.y0 - 0.008, B.header.y0], [B.header.y1, B.header.y1 + 0.008]]) wood.push(block(B.faceX, B.faceX + B.header.proud + 0.002, y0, y1, B.z0 + B.header.inset - 0.008, B.z1 - B.header.inset + 0.008, B.ink, 0.04, 5)); // a dark rule over and under it
  { const i = B.border.inset; const x = B.faceX + B.border.r; const y0 = B.y0 + i; const y1 = B.y1 - i; const z0 = B.z0 + i; const z1 = B.z1 - i; const k = 0.03;
    const loop = [[x, y1, z1 - k], [x, y1, z0 + k], [x, y1 - k * 0.3, z0 + k * 0.3], [x, y1 - k, z0], [x, y0 + k, z0], [x, y0 + k * 0.3, z0 + k * 0.3], [x, y0, z0 + k], [x, y0, z1 - k], [x, y0 + k * 0.3, z1 - k * 0.3], [x, y0 + k, z1], [x, y1 - k, z1], [x, y1 - k * 0.3, z1 - k * 0.3], [x, y1, z1 - k - 0.012]];
    wood.push(rope(loop, B.border.r, { sides, step: step * 1.5, hex: B.hemp, seed: 2 })); }
  for (const k of plan.knots) {
    if (k.pegDrawn) wood.push(turnedX([[B.pegR * 1.5, 0], [B.pegR * 1.5, 0.008], [B.pegR, 0.014], [B.pegR, B.pegOut - 0.016], [B.knobR, B.pegOut - 0.008], [B.knobR * 0.9, B.pegOut], [0.0005, B.pegOut + 0.002]], B.faceX, B.pegY, k.peg.z, 0x6a4a2c, seg, 10 + k.index));
    if (k.spar) { const S = k.spar; // (F2a) the clove hitch's spar, its hanger: a stout turned bar across the board, a block at each end
      wood.push(tint(new THREE.CylinderGeometry(S.r, S.r, S.half * 2, seg).rotateX(Math.PI / 2).translate(S.x, S.y, S.z), 0x3e2a1a, 0.06, 20)); // dark, so the pale hemp turns read against it
      for (const s of [-1, 1]) wood.push(block(B.faceX, S.x + 0.006, S.y - 0.028, S.y + 0.028, S.z + s * S.half - 0.016, S.z + s * S.half + 0.016, 0x4a3420, 0.06, 21 + s)); }
  }
  // the sign: its board, its iron bar along the wall, two arms and their braces, two eyes it hangs by
  const sx = SG.wallX + SG.out; const IR = SG.iron;
  wood.push(block(sx - SG.thick / 2, sx + SG.thick / 2, SG.y0, SG.y1, SG.z0, SG.z1, SG.board, 0.06, 30));
  wood.push(block(sx + SG.thick / 2, sx + SG.thick / 2 + 0.004, SG.y0 - 0.006, SG.y1 + 0.006, SG.z0 - 0.006, SG.z0 + 0.012, SG.ink, 0.04, 31)); // its dark edge moulding, front
  wood.push(block(sx + SG.thick / 2, sx + SG.thick / 2 + 0.004, SG.y0 - 0.006, SG.y1 + 0.006, SG.z1 - 0.012, SG.z1 + 0.006, SG.ink, 0.04, 32));
  wood.push(tint(new THREE.CylinderGeometry(0.011, 0.011, SG.z1 - SG.z0 + 0.12, 6).rotateX(Math.PI / 2).translate(sx, SG.barY, (SG.z0 + SG.z1) / 2), IR, 0.05, 33)); // the bar
  for (const z of SG.arms) {
    wood.push(block(SG.wallX, sx + 0.012, SG.barY - 0.011, SG.barY + 0.011, z - 0.009, z + 0.009, IR, 0.05, 34)); // the arm out from the wall
    const brace = new THREE.CylinderGeometry(0.008, 0.008, Math.hypot(SG.out, 0.26), 5); brace.rotateZ(Math.atan2(SG.out, 0.26)); brace.translate(SG.wallX + SG.out / 2, SG.barY - 0.13, z); wood.push(tint(brace, IR, 0.05, 35)); // its brace up from the wall below
    wood.push(block(SG.wallX, SG.wallX + 0.012, SG.barY - 0.3, SG.barY + 0.04, z - 0.03, z + 0.03, IR, 0.05, 36)); // the wall plate
  }
  for (const z of SG.eyes) { const t = new THREE.TorusGeometry(0.03, 0.006, 4, 8); t.rotateY(Math.PI / 2); t.translate(sx, SG.barY - 0.06, z); wood.push(tint(t, IR, 0.05, 37)); wood.push(block(sx - 0.005, sx + 0.005, SG.y1, SG.barY - 0.09, z - 0.005, z + 0.005, IR, 0.05, 38)); }
  // (F2a) the fascia over the shop doors: its board, a dark moulding along its top and foot
  const FA = CHANDLER_FASCIA; const fx = FA.wallX + FA.out + FA.thick;
  wood.push(block(FA.wallX + FA.out, fx, FA.y0, FA.y1, FA.z0, FA.z1, FA.board, 0.05, 40));
  for (const [y0, y1] of [[FA.y0 - 0.025, FA.y0 + 0.005], [FA.y1 - 0.005, FA.y1 + 0.025]]) wood.push(block(FA.wallX + FA.out, fx + 0.012, y0, y1, FA.z0 - 0.02, FA.z1 + 0.02, 0x2a2018, 0.05, 41));
  const woodGeo = merge(wood); for (const g of wood) g.dispose();
  const boardMesh = add(woodGeo, frameMat, 'dock:chandlery-board');

  // the six knots, one draw; each knot's triangles are a run of the index, so a taken knot's run is moved past the draw's end
  const knotGeos = []; const runs = []; let at = 0;
  for (const k of plan.knots) {
    const lines = k.lines.map((l, j) => rope(l.pts, l.r, { sides, step, hex: B.tones[l.tone] ?? B.hemp, seed: k.index * 3 + j }));
    const g = merge(lines); for (const q of lines) q.dispose();
    runs.push({ start: at, count: g.index.count }); at += g.index.count; knotGeos.push(g);
  }
  const knotsGeo = merge(knotGeos);
  const drawn = plan.knots.map((k, i) => { // each knot's drawn middle, from its own vertices (what the probe holds against its peg)
    const g = knotGeos[i]; const p = g.attributes.position; let x = 0; let y = 0; let z = 0; for (let j = 0; j < p.count; j++) { x += p.getX(j); y += p.getY(j); z += p.getZ(j); }
    return { x: x / p.count, y: y / p.count, z: z / p.count };
  });
  for (const g of knotGeos) g.dispose();
  const fullIndex = knotsGeo.index.array.slice();
  const knotsMesh = add(knotsGeo, ropeMat, 'dock:chandlery-knots');
  let taken = null;
  const showTaken = (name) => {
    const i = KNOTS.indexOf(name); const arr = knotsGeo.index.array;
    if (i < 0) { arr.set(fullIndex); knotsGeo.setDrawRange(0, fullIndex.length); }
    else { const r = runs[i]; let o = 0; for (let j = 0; j < runs.length; j++) if (j !== i) { arr.set(fullIndex.subarray(runs[j].start, runs[j].start + runs[j].count), o); o += runs[j].count; } arr.set(fullIndex.subarray(r.start, r.start + r.count), o); knotsGeo.setDrawRange(0, fullIndex.length - r.count); }
    knotsGeo.index.needsUpdate = true; taken = i < 0 ? null : name;
  };

  // the painted words: the header, each knot's name, the sign's anchor and words (one canvas, one draw)
  let wordsMesh = null; let map = null;
  try {
    map = paintAtlas();
    const words = [quadX(B.faceX + B.header.proud + 0.002, (B.header.y0 + B.header.y1) / 2, (B.z0 + B.z1) / 2, B.z1 - B.z0 - 2 * B.header.inset - 0.04, B.header.y1 - B.header.y0, ATLAS.header)];
    const [nx, ny, nw, nh] = ATLAS.names; const cw = nw / 6;
    for (const k of plan.knots) words.push(quadX(k.nameAt.x, k.nameAt.y, k.nameAt.z, B.names.w, B.names.h, [nx + cw * k.index, ny, cw, nh]));
    words.push(quadX(sx + SG.thick / 2 + 0.002, (SG.y0 + SG.y1) / 2, (SG.z0 + SG.z1) / 2, SG.z1 - SG.z0, SG.y1 - SG.y0, ATLAS.sign));
    words.push(quadX(fx + 0.002, (FA.y0 + FA.y1) / 2, (FA.z0 + FA.z1) / 2, FA.z1 - FA.z0, FA.y1 - FA.y0, ATLAS.fascia)); // (F2a) the fascia's words
    const wg = merge(words.map((q) => { const n = q.attributes.position.count; const c = new Float32Array(n * 3).fill(1); q.setAttribute('color', new THREE.BufferAttribute(c, 3)); return q; }));
    // (sculpt.js merge carries position, normal and colour; the words want their uv too)
    { let o = 0; const uv = new Float32Array(wg.attributes.position.count * 2); for (const q of words) { uv.set(q.attributes.uv.array, o); o += q.attributes.uv.array.length; } wg.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); }
    for (const q of words) q.dispose();
    const wMat = washed(new THREE.MeshStandardMaterial({ map, roughness: 0.7, metalness: 0 }), B.wash, 'chandlery-words', glow);
    wordsMesh = add(wg, wMat, 'dock:chandlery-words');
  } catch (err) { console.warn('the chandlery\'s painted words are not drawn:', err && err.message); }

  // the chandler: his still body, his head, his coiling right arm
  const C = CHANDLER; const I = CHANDLER_IDLE;
  const body = chandlerBody(phone); const headGeo = sailorHead({ ...CHANDLER_FIG }, phone); const arm = chandlerArm(1, phone);
  const figTris = count(body.g) + count(headGeo) + count(arm.g);
  const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), C.yaw);
  const bodyMesh = add(body.g, figMat, 'dock:chandler'); bodyMesh.position.set(C.x, 0, C.z); bodyMesh.quaternion.copy(q);
  const headMesh = add(headGeo, figMat, 'dock:chandler-head'); headMesh.rotation.order = 'YXZ';
  const armMesh = add(arm.g, figMat, 'dock:chandler-arm'); armMesh.rotation.order = 'YXZ';
  { const c = Math.cos(C.yaw); const s = Math.sin(C.yaw); const toW = (o) => [C.x + o[0] * c + o[2] * s, o[1], C.z - o[0] * s + o[2] * c];
    headMesh.position.set(...toW([0, CHANDLER_FIG.neckY, -0.012])); armMesh.position.set(...toW(CH_SH)); }
  const TILT = I.tiltDeg * D2R;
  const spawnYaw = Math.atan2(-(0 - C.x), -(16 - C.z)) - C.yaw; // up the quay toward the spawn, off his body's own facing
  const man = { head: 0, tilt: -TILT, work: 1, attend: 0, sweep: 0, lift: 0, maxRate: 0, handSpeed: 0, glancing: 0, looking: 0 };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a)); const clampDeg = (a) => Math.max(-TAVERN.clampDeg * D2R, Math.min(TAVERN.clampDeg * D2R, a));
  const pose = () => { headMesh.rotation.set(man.tilt, C.yaw + man.head, 0); armMesh.rotation.set(man.lift * 0.5, C.yaw + man.sweep, 0); };
  pose();
  parent.add(group);

  let clock = 0;
  function update(sim, dt) {
    dt = Math.max(0, Math.min(0.1, dt || 0)); clock += dt;
    const w = sim && sim.waves; const pl = sim && sim.player;
    const held = w && w.proofs ? w.proofs.knot : null;
    if ((held || null) !== taken) showTaken(held);
    const k = chandlerAt(clock);
    const near = !!pl && !pl.dead && Math.hypot(pl.x - C.x, pl.z - C.z) <= I.near;
    man.attend = near ? man.attend + dt : 0;
    const attending = near && man.attend >= I.latency;
    man.work = Math.max(0, Math.min(1, man.work + (attending ? -1 : 1) * (dt / I.ease)));
    // the hand carries the line out from the coil and back: a loop `reach` m about its rest, swung through his shoulder
    const sweep = (I.reach / I.armLen) * k.coil * man.work * k.swing; const lift = (I.reach / I.armLen) * k.coil * man.work * k.lift;
    if (dt > 0) man.handSpeed = Math.max(man.handSpeed, Math.hypot(sweep - man.sweep, (lift - man.lift) * 0.5) * I.armLen / dt);
    man.sweep = sweep; man.lift = lift;
    man.looking = attending || k.glance ? 1 : 0; man.glancing = k.glance && !attending ? 1 : 0;
    const yawT = attending ? clampDeg(wrap(Math.atan2(-(pl.x - C.x), -(pl.z - C.z)) - C.yaw)) : k.glance ? clampDeg(wrap(spawnYaw)) : 0;
    const yawN = headTurnStep(man.head, yawT, dt, TAVERN.turnMax); const tiltN = headTurnStep(man.tilt, man.looking ? 0 : -TILT, dt, TAVERN.turnMax);
    if (dt > 0) man.maxRate = Math.max(man.maxRate, Math.abs(yawN - man.head) / D2R / dt, Math.abs(tiltN - man.tilt) / D2R / dt);
    man.head = yawN; man.tilt = tiltN;
    pose();
  }
  const tris = (m) => (m ? count(m.geometry) : 0);
  return {
    group, update,
    setReducedFlash() { /* nothing here flashes */ },
    probe: () => {
      const out = { chandleryDraws: 3 + (wordsMesh ? 1 : 0) + 2, boardTris: tris(boardMesh), knotTris: tris(knotsMesh), knotsDrawnTris: knotsGeo.drawRange.count === Infinity ? tris(knotsMesh) : knotsGeo.drawRange.count / 3, wordsTris: tris(wordsMesh), wordsDrawn: wordsMesh ? 1 : 0,
        chandlerTris: figTris, chandlerX: C.x, chandlerZ: C.z, chandlerHead: man.head / D2R, chandlerTilt: man.tilt / D2R, chandlerMaxRate: man.maxRate, chandlerHandSpeed: man.handSpeed, chandlerWork: man.work, chandlerGlancing: man.glancing, chandlerLooking: man.looking,
        knotTaken: taken ? KNOTS.indexOf(taken) : -1, signX: sx, signY0: SG.y0, signZ0: SG.z0, signZ1: SG.z1, fasciaX: fx, fasciaY0: FA.y0, fasciaY1: FA.y1, fasciaZ0: FA.z0, fasciaZ1: FA.z1 };
      drawn.forEach((d, i) => { out[`knotOff${i}`] = Math.hypot(d.x - KNOT_PEGS[i].x, d.z - KNOT_PEGS[i].z); out[`knotY${i}`] = d.y; });
      return out;
    },
    dispose() {
      for (const m of [boardMesh, knotsMesh, wordsMesh, bodyMesh, headMesh, armMesh]) if (m) { m.geometry.dispose(); }
      for (const m of [frameMat, ropeMat, figMat]) m.dispose(); if (wordsMesh) wordsMesh.material.dispose(); if (map) map.dispose();
      if (group.parent) group.parent.remove(group);
    },
  };
}

export { knotToWorld };
