// sea-2 R14, rebuilt in place by sea-3 wave 3 (docs/features/sea-3-hifi-art/02-design.md, "Sailors (tavern.js, wave 3)",
// "The ship and the tavern"; R11, R24): the Spouter-Inn's inside. A close brown room: a board wainscot laid board by
// board, low beams with their adze marks cut as chamfers, wall benches, a panelled bar with a moulded edge and its
// backbar, the whale-jaw arch behind the bar as a lofted, tapering pair with a socket end (bone), the central hearth
// on a kerbed brick plinth under an iron hood and flue, two hung lamps, the lay tickets (one atlas, one draw), and
// drifting smoke sheets.
// The four sailors are four different men in the same TWO instanced draws (bodies, heads), plus ONE static draw of what
// they hold: three draws for four men (R24). Each body is sculpt.js skin lofts with baked arms; each head is the kit's
// head() built once at natural size with no defects, its skull, jaw and features merged at rest (the kit's meshes'
// GEOMETRIES are then disposed; their materials are the kit's and are left alone: security A1 a). The four are told
// apart by build (broad, spare, stooped, young), headgear (knit cap, bare and balding, sou'wester pushed back,
// kerchief), beard, and what the hands do (a mug, a clay pipe, hands on the knees, a ditty bag).
// How four men share two draws: each instance carries an `iWho` attribute (0 to 3) naming its man, and the geometry
// holds man 0 as its base and men 1 to 3 as whole-shape targets; an instance shows only its own man (its weight for
// him is 1 and for every other 0, set once from iWho). Nothing is drawn twice, so four men cost four men's triangles.
// Motion: when the hush falls (sim.waves.hush reaches 0.5, which is the instant the warden is within 3 m of the bar's
// spike) each head starts turning to the warden after its own 0.10, 0.15, 0.20 or 0.25 s (all inside the 0.3 s limit),
// at no more than 120 degrees a second (dockart.js headTurnStep), and stays on him while he stays; when the murmur is
// half back (hush under 0.5, one second after he steps away) each head turns back to look at the hearth at the same
// rate. A head never turns more than 100 degrees from its body. Smoke sheets sway 1.5 m either side of home at 0.15,
// 0.20, 0.25 and 0.30 m/s at their fastest (two sheets on the phone tier). Nothing else moves: the sailors do not
// breathe (their geometry is baked, and four men holding still is the room's mood). Reduced flash: nothing here
// flashes. Draws: about 14 (desktop), 12 (phone).

import * as THREE from 'three';
import { skin, head, merge, tint, noise, materials } from './sculpt.js';
import { PLACES, LAY_SPOTS, ZONES } from '../logic/dockmap.js';
import { ticketPlan, TAVERN, BAR, headTurnStep } from './dockart.js';
import { TILE, mergeGeo, slab, strand, tilePlane, chamfer, planking, moulding } from './engraving.js';

const D2R = Math.PI / 180;
const LAMP = 0x14110f; const TAR = 0x3b2a1e; const PAPER = 0xd9cfb8; const BONE = 0xe6ddc6; const OIL_AMBER = 0xe8a040;
const PLATE_PAPER = 0xd9cfb8;

// the room, from dockmap.js (the walls' inner faces)
const TR = ZONES.find((z) => z.id === 'tavern').rects[0]; // x -28..-16, z -6..8
const WX0 = TR.minX; const WX1 = -16.4; const WZ0 = TR.minZ; const WZ1 = 7.6;
const CEIL = 3.2;
const HEARTH = { x: -24.2, z: -1 };

/** Frees what the tavern built for itself; the kit's shared materials and the engraving's are left alone (keepcast.js freeTree's shape; security A1 a). */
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

/** The three lay tickets as one shared atlas and one hand-built mesh of three quads (sea-2 R3, moved here from dock.js). */
function buildTickets(group, spots) {
  const plans = spots.map((s) => ticketPlan(s.key));
  const AW = 480; const AH = 260;
  let map = null;
  try {
    const c = document.createElement('canvas');
    c.width = AW; c.height = AH;
    const g = c.getContext('2d');
    g.fillStyle = '#d9cfb8'; // plate paper
    g.fillRect(0, 0, AW, AH);
    plans.forEach((p) => {
      const { x: ox, y: oy } = p.cell;
      g.strokeStyle = '#14110f'; g.fillStyle = '#14110f'; g.textAlign = 'center';
      for (const b of p.border) { g.lineWidth = b.line; g.strokeRect(ox + b.x, oy + b.y, b.w, b.h); } // the ruled double border
      g.font = `bold ${p.numeralPx}px Georgia, serif`;
      g.fillText(p.lines[0], ox + 80, oy + p.numeralBaseY);
      g.font = `${Math.round(p.numeralPx * 0.6)}px Georgia, serif`;
      g.fillText(p.lines[1], ox + 80, oy + p.numeralBaseY + p.numeralPx * 0.75);
      g.beginPath(); // one wavy stroke of script: no text, the house rule
      p.script.forEach((pt, i) => { if (i === 0) g.moveTo(ox + pt.x, oy + pt.y); else g.lineTo(ox + pt.x, oy + pt.y); });
      g.lineWidth = 1.5; g.stroke();
      g.save(); g.globalCompositeOperation = 'destination-out'; // the punched hole
      g.beginPath(); g.arc(ox + p.hole.x, oy + p.hole.y, p.hole.r, 0, Math.PI * 2); g.fill();
      g.restore();
    });
    map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
  } catch (err) { console.warn('the tickets\' ink is not drawn:', err && err.message); }
  const pos = []; const uv = []; const idx = [];
  spots.forEach((spot, i) => {
    const p = plans[i];
    const hw = p.w / 2; const hh = p.h / 2;
    const a = (p.skewDeg * Math.PI) / 180;
    const ca = Math.cos(a); const sa = Math.sin(a);
    const base = i * 4;
    for (const [lx, ly, u, v] of [[-hw, -hh, 0, 0], [hw, -hh, 1, 0], [hw, hh, 1, 1], [-hw, hh, 0, 1]]) {
      pos.push(spot.x + lx * ca - ly * sa, 1.3 + lx * sa + ly * ca, spot.z - 0.03);
      uv.push((p.cell.x + u * p.cell.w) / AW, (p.cell.y + v * p.cell.h) / AH);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: map ? 0xffffff : PLATE_PAPER, map, roughness: 0.6, side: THREE.DoubleSide, alphaTest: 0.5 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'dock:tickets';
  group.add(mesh);
  return { mesh, dispose() { geo.dispose(); mat.dispose(); if (map) map.dispose(); } };
}

const cyl = (r0, r1, h, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);
const sph = (r) => new THREE.SphereGeometry(r, 10, 8);
const SAILOR_WASH = 0.22;
const WAINSCOT_TINT = 0xa88660; const WAINSCOT_LIFT = 0.3; // the wainscot's wash: an aged oak, a constant under the 0.34 cap

// ---- the room's cut pieces ----------------------------------------------------------------------------------------

/**
 * A board wainscot on one wall: boards stood on end from the floor to `h`, laid one by one with `planking` (so each
 * has its own chamfer and the dark shows between them), from (ax, az) along the wall for `len` metres. `n` [x, z] is
 * the wall's normal into the room. On the phone tier the boards are laid in pairs.
 */
function wallBoards(ax, az, len, n, h, phone, seed) {
  const pk = planking({ x0: 0, x1: h, z0: 0, z1: len, y: 0, board: 0.22, gap: phone ? 0.01 : 0.006, thick: 0.03, run: 'x', pairs: phone, seed, backing: false, lengths: [h + 1, h + 2] });
  const up = new THREE.Vector3(0, 1, 0); const out = new THREE.Vector3(n[0], 0, n[1]); const along = new THREE.Vector3().crossVectors(up, out);
  pk.geo.applyMatrix4(new THREE.Matrix4().makeBasis(up, out, along).setPosition(ax, 0, az));
  return pk.geo;
}

/** A round, tapering loft along `pts` ([x, y, z] each) with radius `rad[i]` at each, `sides` round; uv runs along it at the kind's tile. */
function tube(kind, pts, rad, sides = 8, deep = 1) {
  const pos = []; const nor = []; const uv = []; const idx = [];
  const P = pts.map((p) => new THREE.Vector3(p[0], p[1], p[2]));
  const a = new THREE.Vector3(0, 0, 1); const t = new THREE.Vector3(); const b = new THREE.Vector3(); const v = new THREE.Vector3();
  let len = 0;
  for (let i = 0; i < P.length; i++) {
    t.subVectors(P[Math.min(P.length - 1, i + 1)], P[Math.max(0, i - 1)]).normalize();
    b.crossVectors(t, a).normalize();
    if (i) len += P[i].distanceTo(P[i - 1]);
    for (let k = 0; k <= sides; k++) {
      const an = (k / sides) * Math.PI * 2; const c = Math.cos(an); const s = Math.sin(an);
      v.set(0, 0, 0).addScaledVector(b, c).addScaledVector(a, s * deep);
      pos.push(P[i].x + v.x * rad[i], P[i].y + v.y * rad[i], P[i].z + v.z * rad[i]);
      v.set(0, 0, 0).addScaledVector(b, c * deep).addScaledVector(a, s).normalize(); nor.push(v.x, v.y, v.z);
      uv.push((k / sides) * 0.6, len / (TILE[kind] || 1));
    }
  }
  const W = sides + 1;
  for (let i = 0; i + 1 < P.length; i++) for (let k = 0; k < sides; k++) { const p = i * W + k; idx.push(p, p + W, p + 1, p + 1, p + W, p + W + 1); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

// ---- the four sailors (R24) ---------------------------------------------------------------------------------------

/**
 * Who sits on each bench, in SEATS' order. `build` and `headgear` are pairwise different (R24: no two identical in
 * head or silhouette). b: breadth of shoulder and trunk; belly; lean: metres the shoulders come forward; neckY: the
 * neck joint's height seated; arm points are [elbow, wrist, fingertips] from the shoulder, for his right (+x) and left.
 */
// The wave-3 fix round (the owner: "change the clothing of people in the tavern to something other than brown ... a
// little more contrast"; "people should be sitting at tables"): each man's clothes are a muted, aged 1850s whaleman's
// colour that is not the room's brown (a navy pea jacket over red flannel; a faded blue shirt under a dark waistcoat;
// an oilskin-yellow frock; a canvas smock over blue dungaree), `sleeve` is his arm's colour where it differs from his
// trunk's, and his arms are posed so his hands rest on the table before him (TAVERN_FURNITURE).
const SAILORS = Object.freeze([
  { who: 0, build: 'broad', headgear: 'knit cap', beard: 'full', holds: 'mug', seed: 61, b: 1.24, belly: 1.12, lean: 0.03, neckY: 1.3, R: 0.124,
    coat: 0x3a4f74, coat2: 0x2a3a58, trousers: 0x3a3f48, boots: LAMP, collar: 0x9a4034, cap: 0x8a3a30, skin: 0xb98a64, hair: 0x1a1512,
    armR: [[0.05, -0.25, -0.08], [-0.02, -0.36, -0.31], [-0.03, -0.37, -0.41]], armL: [[-0.04, -0.26, -0.05], [-0.01, -0.36, -0.29], [0.0, -0.37, -0.39]],
    face: { skull: { wide: 1.02, chin: 0.08, cheek: 0.07 }, brow: { thick: 0.042 } } },
  { who: 1, build: 'spare', headgear: 'bare and balding', beard: 'whiskers', holds: 'clay pipe', seed: 67, b: 0.9, belly: 0.9, lean: 0.01, neckY: 1.33, R: 0.117,
    coat: 0x3d444d, coat2: 0x2c3138, sleeve: 0x8ea4b8, trousers: 0x5a5d60, boots: 0x2a2018, collar: 0xcfd3cf, skin: 0xb08a6a, hair: 0x9a9284,
    armR: [[0.03, -0.28, -0.04], [0.0, -0.41, -0.3], [-0.01, -0.43, -0.4]], armL: [[-0.03, -0.28, -0.04], [0.0, -0.41, -0.3], [0.01, -0.43, -0.4]],
    face: { skull: { tall: 1.16, wide: 0.9, cheek: 0.025, socket: 0.07, temple: 0.06, chin: 0.05 } } },
  { who: 2, build: 'stooped', headgear: "sou'wester pushed back", beard: 'chin', holds: 'forearms on the table', seed: 71, b: 1.04, belly: 1.04, lean: 0.17, neckY: 1.22, R: 0.12,
    coat: 0xa88e40, coat2: 0x846e30, trousers: 0x4a4f56, boots: LAMP, collar: 0x2a2e33, cap: 0x8c7630, skin: 0xa67a58, hair: 0x8a8070,
    armR: [[0.1, -0.22, -0.02], [-0.02, -0.265, -0.22], [-0.06, -0.27, -0.32]], armL: [[-0.1, -0.22, -0.02], [0.02, -0.265, -0.22], [0.06, -0.27, -0.32]],
    face: { skull: { wide: 0.98, cheek: 0.05, socket: 0.07, chin: 0.06 }, brow: { tilt: 0.1 } } },
  { who: 3, build: 'young', headgear: 'kerchief', beard: 'none', holds: 'ditty bag', seed: 79, b: 0.98, belly: 0.88, lean: 0.0, neckY: 1.32, R: 0.116,
    coat: 0xb5ae98, coat2: 0x979180, trousers: 0x3f546e, boots: 0x2a2018, collar: 0x8f9aa6, cap: 0x8a3b32, skin: 0xc09672, hair: 0x3b2a1e,
    armR: [[0.04, -0.26, -0.06], [-0.06, -0.34, -0.3], [-0.1, -0.335, -0.42]], armL: [[-0.04, -0.26, -0.06], [0.06, -0.34, -0.3], [0.1, -0.335, -0.42]],
    face: { skull: { wide: 0.96, cheek: 0.07, chin: 0.045, brow: 0.035 }, eyes: { open: 0.58 }, brow: { thick: 0.028 } } },
]);

/** A turned shape with a hand's unevenness, tinted (hats, mugs, a bag). `pts` are [radius, height] from the bottom up. */
function turned(pts, hex, seed, seg = 12, wob = 0.04) {
  const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(Math.max(0.0005, r), y)), seg);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + wob * noise(p.getX(i) * 11, p.getY(i) * 11, p.getZ(i) * 11, seed); p.setXYZ(i, p.getX(i) * k, p.getY(i), p.getZ(i) * k); }
  g.computeVertexNormals();
  return tint(g, hex, 0.12, seed);
}
/** A lump of hair or beard, tinted. */
function tuft(rx, ry, rz, x, y, z, hex, seed, phone) {
  const g = new THREE.SphereGeometry(1, phone ? 6 : 9, phone ? 5 : 7); g.scale(rx, ry, rz);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = 1 + 0.16 * noise(p.getX(i) * 40, p.getY(i) * 40, p.getZ(i) * 40, seed); p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k); }
  g.computeVertexNormals(); g.translate(x, y, z);
  return tint(g, hex, 0.25, seed);
}

/** What sits on a sailor's skull, in the head's own space (origin at the neck; the head's middle is `c` up, its radius `R`). */
function sailorHeadgear(v, c, R, phone) {
  const out = []; const seg = phone ? 8 : 14;
  const up = (g, dy = 0, tiltX = 0) => { if (tiltX) g.rotateX(tiltX); g.translate(0, c + dy, 0); return g; };
  const jawY = c - R * 0.72;
  if (v.headgear === 'knit cap') { // pulled down to the brow, a rolled band
    out.push(up(turned([[R * 0.12, R * 1.26], [R * 0.6, R * 1.18], [R * 0.96, R * 0.88], [R * 1.08, R * 0.44], [R * 1.12, R * 0.2], [R * 1.15, R * 0.06], [R * 1.05, R * 0.02]], v.cap, v.seed, seg, 0.05), 0, -0.1));
  } else if (v.headgear === 'bare and balding') { // a bare crown, a grey fringe over the ears and round the back
    for (const s of [-1, 1]) out.push(tuft(R * 0.24, R * 0.36, R * 0.5, s * R * 0.84, c + R * 0.12, R * 0.18, v.hair, 3 + s, phone));
    out.push(tuft(R * 0.74, R * 0.4, R * 0.3, 0, c + R * 0.02, R * 0.78, v.hair, 5, phone));
  } else if (v.headgear === "sou'wester pushed back") { // an oilskin hat tipped to the back of the head: the long brim stands behind it
    out.push(up(turned([[R * 0.1, R * 1.3], [R * 0.7, R * 1.2], [R * 1.04, R * 0.82], [R * 1.1, R * 0.5], [R * 1.5, R * 0.4], [R * 2.05, R * 0.2], [R * 2.08, R * 0.16], [R * 1.4, R * 0.34], [R * 1.04, R * 0.42]], v.cap, v.seed, seg, 0.05), R * 0.04, 0.5));
    out.push(tuft(R * 0.6, R * 0.2, R * 0.26, 0, c + R * 0.72, -R * 0.62, v.hair, 7, phone)); // the grey hair the hat has left bare
  } else if (v.headgear === 'kerchief') { // a square of cloth bound close over the hair and knotted behind, two tails
    out.push(up(turned([[R * 0.1, R * 1.1], [R * 0.62, R * 1.0], [R * 0.98, R * 0.7], [R * 1.07, R * 0.34], [R * 1.05, R * 0.2]], v.cap, v.seed, seg, 0.03), R * 0.02, -0.12));
    out.push(tuft(R * 0.2, R * 0.16, R * 0.16, 0, c + R * 0.12, R * 1.08, v.cap, 9, phone));
    for (const s of [-1, 1]) out.push(tuft(R * 0.09, R * 0.3, R * 0.07, s * R * 0.14, c - R * 0.22, R * 1.1, v.cap, 10 + s, phone));
  }
  if (v.beard === 'full') { // dark, close and broad
    out.push(tuft(R * 0.7, R * 0.46, R * 0.46, 0, jawY - R * 0.06, -R * 0.48, v.hair, 13, phone));
    for (const s of [-1, 1]) out.push(tuft(R * 0.24, R * 0.5, R * 0.38, s * R * 0.76, jawY + R * 0.34, -R * 0.28, v.hair, 14 + s, phone));
  } else if (v.beard === 'whiskers') { // grey side whiskers, the chin shaved
    for (const s of [-1, 1]) out.push(tuft(R * 0.2, R * 0.46, R * 0.3, s * R * 0.8, jawY + R * 0.3, -R * 0.2, v.hair, 16 + s, phone));
  } else if (v.beard === 'chin') { // a grey fringe under the jaw from ear to ear
    out.push(tuft(R * 0.68, R * 0.3, R * 0.44, 0, jawY - R * 0.2, -R * 0.34, v.hair, 19, phone));
    for (const s of [-1, 1]) out.push(tuft(R * 0.2, R * 0.5, R * 0.34, s * R * 0.8, jawY + R * 0.34, -R * 0.2, v.hair, 20 + s, phone));
  }
  if (v.holds === 'clay pipe') { // the fix round: a short white clay clenched in his teeth, in the head's own space, so it turns with his head (it was in his hand and stayed there)
    const pipe = pipeAt(c, R);
    out.push(skin([{ at: pipe.bit, r: 0.0045, color: BONE }, { at: [(pipe.bit[0] + pipe.bowl[0]) / 2, (pipe.bit[1] + pipe.bowl[1]) / 2 - 0.006, (pipe.bit[2] + pipe.bowl[2]) / 2], r: 0.005 }, { at: pipe.bowl, r: 0.006 }], { sides: 5, detail: 1, budget: 40, seed: 5, noise: 0, color: BONE, mottle: 0.05 }));
    out.push(turned([[0.0, 0], [0.012, 0.002], [0.016, 0.02], [0.015, 0.04], [0.011, 0.04], [0.01, 0.012], [0.0, 0.01]], BONE, 6, phone ? 5 : 8, 0).translate(pipe.bowl[0], pipe.bowl[1] - 0.008, pipe.bowl[2] - 0.012));
  }
  return out;
}
/** The clay pipe in the head's own space (origin at the neck, facing -z): its bit at the mouth's corner, its bowl 12 cm before and below it. */
const pipeAt = (c, R) => { const bit = [0.012, c - 0.5 * R, -1.12 * R]; return { bit, bowl: [bit[0] + 0.02, bit[1] - 0.045, bit[2] - 0.115] }; };

/** Where a sailor's neck joint sits in his body's space: [x, y, z] (a stooped man's is lower and forward). */
const neckOf = (v) => [0, v.neckY, -v.lean - 0.01];

/** One sailor's seated body: faces -z, hips on a 0.46 m bench. Torso, legs, boots and both baked arms, lofted and merged. */
function sailorBody(v, phone) {
  const b = v.b; const hipY = 0.52; const [, ny, nz] = neckOf(v);
  const sh = ny - 0.085;
  const zAt = (y) => -v.lean * Math.pow(Math.max(0, Math.min(1, (y - hipY) / (ny - hipY))), 1.6);
  const span = sh - hipY;
  const S = phone ? { tb: 330, lb: 130, ab: 100, bb: 36, sides: 9, lsides: 6, det: 1 } : { tb: 800, lb: 300, ab: 240, bb: 100, sides: 14, lsides: 10, det: 3 };
  const parts = [];
  parts.push(skin([
    { at: [0, hipY - 0.09, 0.03], r: [0.17 * b, 0.15 * b], color: v.trousers },
    { at: [0, hipY + 0.02, 0.02], r: [0.176 * b, 0.142 * b], color: v.coat },
    { at: [0, hipY + span * 0.34, zAt(hipY + span * 0.34)], r: [0.166 * b * v.belly, 0.136 * b * v.belly] },
    { at: [0, hipY + span * 0.68, zAt(hipY + span * 0.68)], r: [0.198 * b, 0.14 * b] },
    { at: [0, sh - 0.03, zAt(sh)], r: [0.218 * b, 0.12 * b], color: v.coat },
    { at: [0, sh + 0.03, zAt(sh) * 1.02], r: [0.1 * b, 0.09 * b], color: v.coat },
    { at: [0, ny - 0.03, nz], r: [0.07, 0.07], color: v.collar },
    { at: [0, ny - 0.012, nz], r: [0.062, 0.064], color: v.collar },
    { at: [0, ny + 0.03, nz], r: [0.054, 0.058], color: v.skin },
  ], { sides: S.sides, detail: S.det, budget: S.tb, seed: v.seed, noise: 0.045, color: v.coat, color2: v.coat2, mottle: 0.14, shade: 0.34 }));
  const hx = 0.094 * b;
  for (const sx of [-1, 1]) {
    parts.push(skin([
      { at: [sx * hx, hipY + 0.02, 0.05], r: [0.095 * b, 0.1 * b], color: v.trousers }, { at: [sx * hx * 1.15, hipY + 0.03, -0.2], r: 0.085 * b },
      { at: [sx * hx * 1.3, hipY + 0.01, -0.42], r: 0.07 * b }, { at: [sx * hx * 1.3, 0.32, -0.5], r: 0.058 * b, color: v.trousers },
      { at: [sx * hx * 1.3, 0.27, -0.5], r: 0.062, color: v.boots }, { at: [sx * hx * 1.3, 0.08, -0.5], r: 0.05, color: v.boots },
    ], { sides: S.lsides, detail: S.det, budget: S.lb, seed: v.seed + 2 + sx, noise: 0.04, color: v.trousers, mottle: 0.14, shade: 0.3 }));
    parts.push(skin([
      { at: [sx * hx * 1.3, 0.075, -0.44], r: [0.052, 0.058], color: v.boots }, { at: [sx * hx * 1.3, 0.06, -0.58], r: [0.05, 0.05] }, { at: [sx * hx * 1.3, 0.045, -0.7], r: [0.044, 0.036] },
    ], { sides: S.lsides, detail: 1, budget: S.bb, seed: v.seed + 5 + sx, noise: 0.03, color: v.boots, mottle: 0.1, shade: 0.3 }));
    // the arm, baked: sleeve to the cuff, then the hand as a mitten that narrows to the fingertips
    const A = sx > 0 ? v.armR : v.armL;
    const s0 = [sx * (0.2 * b + 0.02), sh - 0.05, zAt(sh)];
    const at = (o) => [s0[0] + o[0], s0[1] + o[1], s0[2] + o[2]];
    const e = at(A[0]); const w = at(A[1]); const f = at(A[2]);
    const mid = (p, q, k) => [p[0] + (q[0] - p[0]) * k, p[1] + (q[1] - p[1]) * k, p[2] + (q[2] - p[2]) * k];
    const rA = 0.064 * Math.sqrt(b);
    parts.push(skin([
      { at: s0, r: rA, color: v.sleeve || v.coat }, { at: e, r: rA * 0.86 }, { at: mid(e, w, 0.86), r: rA * 0.66, color: v.sleeve || v.coat },
      { at: w, r: 0.04, color: v.skin }, { at: mid(w, f, 0.55), r: [0.044, 0.03], color: v.skin }, { at: f, r: [0.03, 0.02], color: v.skin },
    ], { sides: S.lsides, detail: S.det, budget: S.ab, seed: v.seed + 8 + sx, noise: 0.05, color: v.sleeve || v.coat, mottle: 0.14, shade: 0.3 }));
  }
  const g = merge(parts);
  for (const p of parts) p.dispose();
  return g;
}

/**
 * One sailor's head, built once with the kit's head() (natural size, fine, no defects) and merged at rest into one
 * geometry in the neck's own space. The kit's three meshes are then let go: their GEOMETRIES are disposed; their
 * materials are the kit's shared ones and are never disposed, assigned to or cloned here (security A1 a).
 */
function sailorHead(v, phone) {
  const R = v.R; const tall = (v.face.skull && v.face.skull.tall) || 1.1; const c = 0.8 * tall * R;
  const skinC = new THREE.Color(v.skin);
  const hd = head({
    size: R, seed: v.seed, fine: true, budget: phone ? 400 : 1500, cast: false, defects: [],
    face: {
      skin: v.skin, eye: 0x2e2218, hair: v.hair,
      skull: { wide: 0.94, tall, deep: 1.0, taper: 0.36, cheek: 0.05, brow: 0.05, chin: 0.06, noise: 0.022, muzzle: 0.03, socket: 0.055, temple: 0.035, ...(v.face.skull || {}) },
      eyes: { r: 0.105, lat: 0.1, lon: 0.36, open: 0.5, iris: 0.62, pupil: 0.3, ...(v.face.eyes || {}) },
      brow: { color: v.hair, thick: 0.036, tilt: 0, ...(v.face.brow || {}) },
      nose: { kind: 'long', lat: -0.1, size: 0.13, length: 0.36 },
      mouth: { lat: -0.5, width: 0.3, smile: 0.02, lip: skinC.clone().multiplyScalar(0.62).getHex(), rest: 0 },
      cheek: { rosy: 0 }, ears: { kind: 'round', size: 0.75 }, blink: { period: 4.4 },
    },
    extras: sailorHeadgear(v, c, R, phone),
  });
  hd.group.updateMatrixWorld(true);
  const parts = [];
  hd.group.traverse((m) => { if (m.isMesh && m.geometry) { const g = m.geometry.clone(); g.applyMatrix4(m.matrixWorld); parts.push(g); } });
  const g = merge(parts);
  for (const p of parts) p.dispose();
  hd.group.traverse((m) => { if (m.isMesh && m.geometry) m.geometry.dispose(); }); // geometries only: the materials are the kit's
  return g;
}

/** What a sailor holds or has on the table before him or beside him, in his body's space (static; merged into the one props draw). `tY` is the table top's height there. */
function sailorProps(v, phone, tY) {
  const seg = phone ? 7 : 12; const out = [];
  const b = v.b; const sh = v.neckY - 0.085; const s0 = [0.2 * b + 0.02, sh - 0.05, 0];
  const tipR = [s0[0] + v.armR[2][0], s0[1] + v.armR[2][1], s0[2] + v.armR[2][2] - v.lean];
  const mug = (x, z, k) => {
    out.push(turned([[0.0, 0], [0.04, 0], [0.043, 0.01], [0.04, 0.1], [0.044, 0.112], [0.036, 0.112], [0.034, 0.02], [0.0, 0.02]], PAPER, 3 + k, seg, 0.02).translate(x, tY, z));
    const h = new THREE.TorusGeometry(0.03, 0.007, 4, phone ? 5 : 8, Math.PI); h.rotateZ(-Math.PI / 2); h.translate(x + 0.045, tY + 0.06, z); out.push(tint(h, PAPER, 0.1, 4 + k));
  };
  if (v.holds === 'mug') mug(tipR[0] - 0.01, tipR[2] - 0.07, 0); // a pewter-pale mug standing on the table at his right hand
  else if (v.holds === 'clay pipe') { // (his pipe is in his teeth: sailorHeadgear) a mug between his hands, and his own sou'wester on the bench beside him
    mug(0.0, tipR[2] - 0.04, 1);
    out.push(turned([[0.0, 0.1], [0.07, 0.092], [0.105, 0.05], [0.11, 0.02], [0.2, 0.004], [0.205, 0.0], [0.1, 0.012], [0.0, 0.012]], 0x3a3324, 7, seg, 0.06).translate(0.52, 0.462, 0.02));
  } else if (v.holds === 'ditty bag') { // a canvas ditty bag stood on the table, its mouth drawn with a lanyard, a hand either side of it
    out.push(turned([[0.0, 0], [0.085, 0.01], [0.105, 0.07], [0.1, 0.15], [0.07, 0.2], [0.03, 0.215], [0.05, 0.24], [0.0, 0.235]], 0xb0a78f, 8, seg, 0.08).translate(0, tY, -0.46));
    const l = new THREE.TorusGeometry(0.034, 0.006, 4, phone ? 6 : 9); l.rotateX(Math.PI / 2); l.translate(0, tY + 0.215, -0.46); out.push(tint(l, TAR, 0.1, 9));
  }
  return out;
}

/** A geometry as a plain run of triangles (three vertices each), so four different shapes can share one vertex count. */
function soup(g) {
  const idx = g.index ? g.index.array : null; const n = idx ? idx.length : g.attributes.position.count;
  const out = { n, position: new Float32Array(n * 3), normal: new Float32Array(n * 3), color: new Float32Array(n * 3) };
  for (const k of ['position', 'normal', 'color']) {
    const a = g.attributes[k].array;
    for (let i = 0; i < n; i++) { const s = (idx ? idx[i] : i) * 3; out[k][i * 3] = a[s]; out[k][i * 3 + 1] = a[s + 1]; out[k][i * 3 + 2] = a[s + 2]; }
  }
  return out;
}

/**
 * Four different shapes in one geometry: the first is the base, the other three ride as whole-shape targets (position,
 * normal and colour, not offsets). Shorter shapes are padded with empty triangles so all four have one vertex count.
 * Returns { geo, tris } with each man's own triangle count.
 */
function fourInOne(list) {
  const S = list.map(soup);
  const n = Math.max(...S.map((s) => s.n));
  const pad = (a) => { const o = new Float32Array(n * 3); o.set(a); return o; };
  const geo = new THREE.BufferGeometry();
  const targets = { position: [], normal: [], color: [] };
  for (const k of ['position', 'normal', 'color']) {
    geo.setAttribute(k, new THREE.BufferAttribute(pad(S[0][k]), 3));
    for (const s of S.slice(1)) targets[k].push(new THREE.BufferAttribute(pad(s[k]), 3));
  }
  geo.morphAttributes = targets; geo.morphTargetsRelative = false;
  return { geo, tris: S.map((s) => s.n / 3) };
}

// the four seats: where the sailor sits, which way the body faces (yaw: forward is -z at 0), his size (c, sea-2's tint, is no longer read: each man has his own colours)
const SEATS = Object.freeze([
  { x: -26.0, z: -5.7, yaw: Math.PI, s: 1.0, c: 0.85, bench: [-27.0, -25.0, -5.95, -5.45] },
  { x: -22.6, z: -5.7, yaw: Math.PI, s: 1.04, c: 1.0, bench: [-23.6, -21.6, -5.95, -5.45] },
  { x: -27.7, z: 4.6, yaw: -Math.PI / 2, s: 0.97, c: 0.78, bench: [-27.95, -27.45, 3.6, 5.6] },
  { x: -24.0, z: 7.3, yaw: 0, s: 1.0, c: 0.92, bench: [-25.0, -23.0, 7.05, 7.55] },
]);
// The benches and the table before each (the fix round): { id, kind, x, z, yaw } with a footprint each, in the shape
// the castle's tea room keeps its chairs in (logic/solids.js: a placement and a footprint make a box). A bench stands
// where its man sits; his table is 0.65 m before him. They are drawn from this table and carry NO collider yet: making
// them solid means adding them to logic/dockmap.js dockProps(), which this round was not permitted to touch.
export const TAVERN_FOOT = Object.freeze({ bench: Object.freeze({ w: 2.0, d: 0.5, h: 0.46 }), table: Object.freeze({ w: 1.6, d: 0.7, h: 0.75 }) });
const TABLE_OFF = 0.65;
export const TAVERN_FURNITURE = Object.freeze(SEATS.flatMap((s, i) => [
  Object.freeze({ id: `bench${i}`, kind: 'bench', x: s.x, z: s.z, yaw: s.yaw }),
  Object.freeze({ id: `table${i}`, kind: 'table', x: Math.round((s.x - Math.sin(s.yaw) * TABLE_OFF) * 1000) / 1000, z: Math.round((s.z - Math.cos(s.yaw) * TABLE_OFF) * 1000) / 1000, yaw: s.yaw }),
]));
/** A piece of furniture's rectangle on the floor: [x0, x1, z0, z1] (its footprint turned by its yaw, as solids.js footBox turns one). */
export function furnitureRect(p) {
  const f = TAVERN_FOOT[p.kind]; const c = Math.abs(Math.cos(p.yaw)); const s = Math.abs(Math.sin(p.yaw));
  const hx = (c * f.w + s * f.d) / 2; const hz = (s * f.w + c * f.d) / 2; const r = (v) => Math.round(v * 1000) / 1000;
  return [r(p.x - hx), r(p.x + hx), r(p.z - hz), r(p.z + hz)];
}
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const wrap = (a) => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const clampDeg = (a) => Math.max(-TAVERN.clampDeg * D2R, Math.min(TAVERN.clampDeg * D2R, a));

function smokeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = 64 + Math.sin(i * 12.9898) * 48; const y = 64 + Math.cos(i * 78.233) * 48; const r = 18 + ((i * 37) % 22);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildTavern(parent, cfg, tier, { mats = {} } = {}) {
  const phone = !!(tier && tier.name === 'phone');
  const flat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  const M = (k, c) => mats[k] || flat(c);
  const group = new THREE.Group(); group.name = 'dock:tavern';
  // security A1 (a): everything the kit shares, and every material handed in (the engraving's, which dock.js owns), is kept
  const keep = new Set(Object.values(materials())); for (const m of Object.values(mats)) if (m) keep.add(m);
  const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; group.add(m); return m; }; // the atmosphere round: left out of the frame by its geometry's own sphere (nothing here moves)
  const S = PLACES.layTicketSpike;

  // plank: the ceiling, the board wainscot on every wall (the door left open), the bar's top and its panelled front
  const ceil = tilePlane(new THREE.PlaneGeometry(TR.maxX - TR.minX, TR.maxZ - TR.minZ), TR.maxX - TR.minX, TR.maxZ - TR.minZ, TILE.plank).rotateX(Math.PI / 2).translate((TR.minX + TR.maxX) / 2, CEIL, (TR.minZ + TR.maxZ) / 2);
  const WH = 1.0; // the wainscot's height
  add(mergeGeo([ceil, chamfer('plank', S.x - 1.6, S.x + 1.6, 1.05, 1.1, S.z + 0.25, S.z + 1.0, 0.01)]), M('plank', 0x5a4330), 'tavern:plank'); // the ceiling, and the bar's top with its overhang
  // the wainscot (and the bar's panelled front, and the tables' scrubbed tops): its own draw, on a lifted copy of the
  // plank material, so the boards read apart from the brick above them (the fix round; wave 3's were too dark to tell).
  // The lift is a constant wash of the board's own map (no time term), under the 0.34 cap the casts' washes keep.
  const wain = [
    wallBoards(WX0, WZ0, WX1 - WX0, [0, 1], WH, phone, 21), // north wall
    wallBoards(WX1, WZ1, WX1 - WX0, [0, -1], WH, phone, 22), // south wall
    wallBoards(WX0, WZ1, WZ1 - WZ0, [1, 0], WH, phone, 23), // west wall
    wallBoards(WX1, WZ0, 0.5 - WZ0, [-1, 0], WH, phone, 24), wallBoards(WX1, 3.5, WZ1 - 3.5, [-1, 0], WH, phone, 25), // the east wall, either side of the door
    wallBoards(S.x + 1.5, S.z + 0.3, 3.0, [0, -1], 1.03, phone, 26), // the bar's front, panelled
  ];
  const tables = TAVERN_FURNITURE.filter((p) => p.kind === 'table').map(furnitureRect); const TY = TAVERN_FOOT.table.h;
  for (const [x0, x1, z0, z1] of tables) wain.push(chamfer('plank', x0, x1, TY - 0.06, TY, z0, z1, 0.012)); // a heavy scrubbed top
  const wainMat = mats.plank ? mats.plank.clone() : flat(0x8a6c4a);
  if (mats.plank) { wainMat.emissive = new THREE.Color(WAINSCOT_TINT); wainMat.emissiveIntensity = WAINSCOT_LIFT; if (wainMat.map) wainMat.emissiveMap = wainMat.map; }
  add(mergeGeo(wain), wainMat, 'tavern:wainscot');

  // timber: low beams with their adze marks cut as chamfers, the wainscot's cap rail, benches, the bar's body and its moulded edge, the ticket arm, the backbar shelves, logs
  const T = [];
  for (let x = -27; x <= -17; x += 2) T.push(chamfer('timber', x - 0.12, x + 0.12, CEIL - 0.22, CEIL, WZ0, WZ1, 0.03)); // cross beams
  for (const z of [-1, 4.5]) T.push(chamfer('timber', WX0, WX1, CEIL - 0.3, CEIL - 0.2, z - 0.15, z + 0.15, 0.03)); // summer beams
  const cap = (pts, out) => T.push(moulding(pts, 'bead', { out, kind: 'timber', scale: 1.3 }));
  cap([[WX0, WH, WZ0 + 0.03], [WX1, WH, WZ0 + 0.03]], [0, 0, 1]); cap([[WX1, WH, WZ1 - 0.03], [WX0, WH, WZ1 - 0.03]], [0, 0, -1]); cap([[WX0 + 0.03, WH, WZ1], [WX0 + 0.03, WH, WZ0]], [1, 0, 0]);
  cap([[WX1 - 0.03, WH, WZ0], [WX1 - 0.03, WH, 0.5]], [-1, 0, 0]); cap([[WX1 - 0.03, WH, 3.5], [WX1 - 0.03, WH, WZ1]], [-1, 0, 0]);
  for (const s of SEATS) { // a bench: a thick seat board on two end boards and a front apron
    const [x0, x1, z0, z1] = s.bench; const alongX = x1 - x0 > z1 - z0;
    T.push(chamfer('timber', x0, x1, 0.4, 0.46, z0, z1, 0.012));
    if (alongX) { for (const x of [x0 + 0.08, x1 - 0.14]) T.push(slab('timber', x, x + 0.06, 0, 0.4, z0 + 0.03, z1 - 0.03)); T.push(slab('timber', x0 + 0.1, x1 - 0.1, 0.28, 0.4, (z0 + z1) / 2 - 0.02, (z0 + z1) / 2 + 0.02)); }
    else { for (const z of [z0 + 0.08, z1 - 0.14]) T.push(slab('timber', x0 + 0.03, x1 - 0.03, 0, 0.4, z, z + 0.06)); T.push(slab('timber', (x0 + x1) / 2 - 0.02, (x0 + x1) / 2 + 0.02, 0.28, 0.4, z0 + 0.1, z1 - 0.1)); }
  }
  for (const [x0, x1, z0, z1] of tables) { // a plank-top tavern table on two trestles: an end board and its foot at each end, a stretcher low between them
    const alongX = x1 - x0 > z1 - z0;
    for (const e of [0.2, -0.26]) {
      if (alongX) { const x = e > 0 ? x0 + e : x1 + e; T.push(slab('timber', x, x + 0.06, 0.06, TY - 0.06, z0 + 0.1, z1 - 0.1)); T.push(slab('timber', x - 0.03, x + 0.09, 0, 0.07, z0 + 0.03, z1 - 0.03)); }
      else { const z = e > 0 ? z0 + e : z1 + e; T.push(slab('timber', x0 + 0.1, x1 - 0.1, 0.06, TY - 0.06, z, z + 0.06)); T.push(slab('timber', x0 + 0.03, x1 - 0.03, 0, 0.07, z - 0.03, z + 0.09)); }
    }
    if (alongX) T.push(slab('timber', x0 + 0.2, x1 - 0.2, 0.26, 0.34, (z0 + z1) / 2 - 0.025, (z0 + z1) / 2 + 0.025)); else T.push(slab('timber', (x0 + x1) / 2 - 0.025, (x0 + x1) / 2 + 0.025, 0.26, 0.34, z0 + 0.2, z1 - 0.2));
  }
  T.push(slab('timber', S.x - 1.5, S.x + 1.5, 0, 1.05, S.z + 0.33, S.z + 0.9)); // the bar's body, where it always stood (its panelled front is z 2.3)
  T.push(moulding([[S.x + 1.6, 0.99, S.z + 0.25], [S.x - 1.6, 0.99, S.z + 0.25]], 'ogee', { out: [0, 0, -1], kind: 'timber', scale: 0.7 })); // the moulded edge under the bar's top
  T.push(chamfer('timber', S.x - 1.52, S.x + 1.52, 0, 0.1, S.z + 0.27, S.z + 0.33, 0.01)); // its skirting
  T.push(slab('timber', S.x - 0.04, S.x + 0.04, 1.18, 1.22, S.z, S.z + 0.3)); // the arm that carries the spike out over the bar's edge
  for (const [y, hw] of [[1.5, 1.4], [2.05, 1.1]]) T.push(chamfer('timber', S.x - hw, S.x + hw, y, y + 0.04, S.z + 1.3, S.z + 1.6, 0.008)); // the backbar shelves, the upper one narrower where the jaws lean in
  for (const dz of [-0.2, 0.15]) { const l = cyl(0.09, 0.09, 0.9, 8); l.rotateZ(Math.PI / 2); l.rotateY(dz * 2); l.translate(HEARTH.x, 0.56, HEARTH.z + dz); T.push(l); } // logs
  add(mergeGeo(T), M('timber', TAR), 'tavern:timber');

  // bone: the jaw arch behind the bar (two lofted, tapering jawbones, each with its socket end on the floor), the spike, mugs and bottles, the foot rail
  const B = [];
  const AZ = S.z + 1.45; const AX = 1.7; const AH = 2.95; const N = phone ? 7 : 12;
  for (const side of [-1, 1]) {
    const pts = []; const rad = [];
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      pts.push([S.x + side * AX * (1 - Math.pow(u, 1.7)), AH * (1 - Math.pow(1 - u, 2)), AZ]);
      rad.push(0.125 - 0.075 * u + 0.05 * Math.exp(-u * 14)); // thick at the hinge, tapering to the tip
    }
    B.push(tube('bone', pts, rad, phone ? 6 : 9, 0.72));
    const knob = new THREE.SphereGeometry(0.19, phone ? 6 : 9, phone ? 4 : 6); knob.scale(1, 0.62, 0.8); knob.translate(S.x + side * AX, 0.1, AZ); B.push(knob); // the socket end
  }
  B.push(strand('bone', [S.x - AX, 1.2, AZ], [S.x + AX, 1.2, AZ], 0.04, 6)); // a cross rib: the shelves hang from it
  B.push(strand('bone', [S.x, 1.22, S.z], [S.x, 1.5, S.z], 0.02, 6)); // the spike's point
  B.push(strand('bone', [S.x - 1.45, 0.18, S.z + 0.22], [S.x + 1.45, 0.18, S.z + 0.22], 0.03, 6)); // the foot rail
  for (let i = 0; i < 4; i++) { const m = cyl(0.045, 0.04, 0.11, 8); m.translate(S.x - 1.1 + i * 0.6 + ((i * 7) % 3) * 0.05, 1.155, S.z + 0.5 + (i % 2) * 0.1); B.push(m); }
  for (let i = 0; i < 9; i++) { // bottles: a body, a shoulder and a neck
    const y = i < 5 ? 1.54 : 2.09;
    const b = phone ? cyl(0.04, 0.05, 0.22, 6) : new THREE.LatheGeometry([[0.0, 0], [0.046, 0], [0.05, 0.02], [0.048, 0.13], [0.02, 0.17], [0.018, 0.22], [0.024, 0.225], [0.0, 0.225]].map(([r, h]) => new THREE.Vector2(r, h)), 8);
    b.translate(S.x - 1.0 + (i % 5) * 0.5, y + (phone ? 0.11 : 0), S.z + 1.45); B.push(b);
  }
  // on the tables: an empty mug pushed to the far end of two, and a tallow candle stub on a saucer on two (its flame is in the flames' draw)
  const candleAt = [];
  tables.forEach(([x0, x1, z0, z1], i) => {
    const alongX = x1 - x0 > z1 - z0; const at = (k, j) => (alongX ? [x0 + (x1 - x0) * k, (z0 + z1) / 2 + j] : [(x0 + x1) / 2 + j, z0 + (z1 - z0) * k]);
    if (i % 2 === 0) { const [x, z] = at(0.14, 0.12); const m = cyl(0.045, 0.04, 0.11, 8); m.translate(x, TY + 0.055, z); B.push(m); }
    if (i === 1 || i === 2) { const [x, z] = at(0.84, -0.1); const sc = cyl(0.06, 0.045, 0.012, 8); sc.translate(x, TY + 0.006, z); B.push(sc); const c = cyl(0.016, 0.02, 0.07, 6); c.translate(x, TY + 0.047, z); B.push(c); candleAt.push([x, TY + 0.105, z]); }
  });
  add(mergeGeo(B), M('bone', 0xe6ddc6), 'tavern:bone');

  // the hearth: a brick plinth with a chamfered kerb course, a lit fire, an iron hood and flue
  const HX = HEARTH.x; const HZ = HEARTH.z;
  const brick = [slab('brick', HX - 0.74, HX + 0.74, 0, 0.36, HZ - 0.74, HZ + 0.74)];
  for (const [x0, x1, z0, z1] of [[-0.8, 0.8, -0.8, -0.62], [-0.8, 0.8, 0.62, 0.8], [-0.8, -0.62, -0.62, 0.62], [0.62, 0.8, -0.62, 0.62]]) brick.push(chamfer('brick', HX + x0, HX + x1, 0.3, 0.45, HZ + z0, HZ + z1, 0.02));
  brick.push(slab('brick', HX - 0.62, HX + 0.62, 0.36, 0.41, HZ - 0.62, HZ + 0.62)); // the fire bed
  add(mergeGeo(brick), M('brick', 0x5a3a2e), 'tavern:hearth');
  const hood = new THREE.ConeGeometry(1.0, 0.7, 4); hood.rotateY(Math.PI / 4); hood.translate(HX, 2.3, HZ);
  const flue = cyl(0.17, 0.17, 0.55, 10); flue.translate(HX, 2.92, HZ);
  const steel = [hood, flue, slab('steelPlate', HX - 0.73, HX + 0.73, 1.93, 1.98, HZ - 0.73, HZ + 0.73)]; // the hood's rolled rim
  for (const [dx, dz] of [[-0.3, -0.22], [0.3, -0.22], [-0.3, 0.22], [0.3, 0.22]]) steel.push(slab('steelPlate', HX + dx - 0.015, HX + dx + 0.015, 0.41, 0.62, HZ + dz - 0.015, HZ + dz + 0.015)); // the firedogs
  const lampAt = [[S.x, 2.0, S.z], [-18, 2.0, 5]];
  for (const [x, y, z] of lampAt) { // a hung lamp: chain, a shade, the font under the flame and its bail
    steel.push(strand('steelPlate', [x, CEIL, z], [x, y + 0.2, z], 0.012, 4));
    const shade = new THREE.ConeGeometry(0.22, 0.14, phone ? 8 : 12, 1, true); shade.translate(x, y + 0.14, z); steel.push(shade);
    const font = cyl(0.06, 0.035, 0.07, 8); font.translate(x, y - 0.13, z); steel.push(font);
    for (const s of [-1, 1]) steel.push(strand('steelPlate', [x + s * 0.06, y - 0.1, z], [x + s * 0.03, y + 0.2, z], 0.005, 3));
  }
  add(mergeGeo(steel), M('steelPlate', 0x3a3f40), 'tavern:iron');
  const flameMat = new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.6, roughness: 0.5 });
  const flame = [slab('timber', HX - 0.4, HX + 0.4, 0.45, 0.62, HZ - 0.4, HZ + 0.4)];
  for (const [x, y, z] of lampAt) { const g = sph(0.1); g.scale(0.8, 1.15, 0.8); g.translate(x, y, z); flame.push(g); } // the glass chimney, lit
  for (const [x, y, z] of candleAt) { const g = sph(0.016); g.scale(0.8, 1.7, 0.8); g.translate(x, y, z); flame.push(g); } // the candle stubs' flames (no light is added: the pool is the design's)
  add(mergeGeo(flame), flameMat, 'tavern:flames');

  const tickets = buildTickets(group, LAY_SPOTS);

  // the four sailors: two instanced draws (bodies, heads), four different men, and one static draw of what they hold
  const body = fourInOne(SAILORS.map((v) => sailorBody(v, phone)));
  const heads4 = fourInOne(SAILORS.map((v) => sailorHead(v, phone)));
  const bodyGeo = body.geo; const headGeo = heads4.geo;
  const who = new Float32Array(SEATS.map((_, i) => SAILORS[i].who)); // which man each instance is
  bodyGeo.setAttribute('iWho', new THREE.InstancedBufferAttribute(who, 1));
  headGeo.setAttribute('iWho', new THREE.InstancedBufferAttribute(who, 1));
  const sMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0, side: THREE.DoubleSide });
  // a constant wash of each surface's own colour (0.22, under the 0.34 cap, no time term), as the dock cast carries: the room is lit from one side and a man in its shade must still read as cloth and skin
  sMat.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * ${SAILOR_WASH.toFixed(2)};`); };
  sMat.customProgramCacheKey = () => 'tavern-sailors';
  const bodies = new THREE.InstancedMesh(bodyGeo, sMat, SEATS.length); bodies.name = 'tavern:sailors';
  const heads = new THREE.InstancedMesh(headGeo, sMat, SEATS.length); heads.name = 'tavern:heads';
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const up = new THREE.Vector3(0, 1, 0); const v3 = new THREE.Vector3();
  const st = SEATS.map((s, i) => {
    const rest = clampDeg(wrap(yawTo(HEARTH.x - s.x, HEARTH.z - s.z) - s.yaw)); // each looks at the fire until the hush
    return { ...s, rest, head: rest, attend: 0, neck: neckOf(SAILORS[i]) };
  });
  const propGeo = []; const propTris = [];
  st.forEach((s, i) => {
    q.setFromAxisAngle(up, s.yaw); m4.compose(v3.set(s.x, 0, s.z), q, new THREE.Vector3(s.s, s.s, s.s)); bodies.setMatrixAt(i, m4);
    // each instance shows its own man and no other: weight 1 for him, 0 for the rest, from iWho
    const only = { morphTargetInfluences: [1, 2, 3].map((k) => (who[i] === k ? 1 : 0)) };
    bodies.setMorphAt(i, only); heads.setMorphAt(i, only);
    let n = 0;
    for (const g of sailorProps(SAILORS[i], phone, TAVERN_FOOT.table.h / s.s)) { g.applyMatrix4(m4); propGeo.push(g); n += (g.index ? g.index.count : g.attributes.position.count) / 3; }
    propTris.push(n);
  });
  const placeHead = (i) => {
    const s = st[i];
    q.setFromAxisAngle(up, s.yaw);
    v3.set(s.neck[0], s.neck[1], s.neck[2]).multiplyScalar(s.s).applyQuaternion(q); // the neck joint, where his body puts it
    const at = new THREE.Vector3(s.x + v3.x, v3.y, s.z + v3.z);
    q.setFromAxisAngle(up, s.yaw + s.head);
    m4.compose(at, q, v3.set(s.s, s.s, s.s));
    heads.setMatrixAt(i, m4);
  };
  st.forEach((_, i) => placeHead(i));
  // the atmosphere round: the four men are left out of the frame by one sphere that holds every seat, standing height and the furthest a head can turn (the instances' own matrices move, so the sphere is given, not measured)
  const menSphere = (() => { const c = new THREE.Vector3(); for (const s of SEATS) { c.x += s.x / SEATS.length; c.z += s.z / SEATS.length; } c.y = 1.0; let r = 0; for (const s of SEATS) r = Math.max(r, Math.hypot(s.x - c.x, s.z - c.z)); return new THREE.Sphere(c, r + 2.2); })();
  for (const m of [bodies, heads]) { m.frustumCulled = true; m.boundingSphere = menSphere; m.castShadow = false; m.instanceMatrix.needsUpdate = true; if (m.morphTexture) m.morphTexture.needsUpdate = true; group.add(m); }
  const props = propGeo.length ? add(merge(propGeo), sMat, 'tavern:sailor-props') : null;
  for (const g of propGeo) g.dispose();
  const sailorTris = SAILORS.map((_, i) => Math.round(body.tris[i] + heads4.tris[i] + propTris[i]));

  // smoke sheets, near the ceiling
  let smokeTex = null;
  try { smokeTex = smokeTexture(); } catch (err) { console.warn('the tavern\'s smoke is not drawn:', err && err.message); }
  const nSheets = smokeTex ? (phone ? 2 : 4) : 0;
  const sheets = [];
  const smokeMat = new THREE.MeshBasicMaterial({ map: smokeTex, color: 0x6a5a48, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < nSheets; i++) {
    const g = new THREE.PlaneGeometry(9, 7.5); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, smokeMat); m.renderOrder = 2; // left out of the frame by its own sphere, which rides the sheet as it sways
    const home = { x: (TR.minX + TR.maxX) / 2 + (i - 1.5) * 0.8, z: (TR.minZ + TR.maxZ) / 2 + (i % 2 ? 1.2 : -1.2) };
    m.position.set(home.x, 2.45 + i * 0.22, home.z);
    group.add(m);
    sheets.push({ m, home, speed: TAVERN.smokeSpeed[i], ph: i * 1.7 });
  }
  parent.add(group);

  let clock = 0; let hushed = 0; let maxRate = 0; let turning = 0; let wasWant = false; // maxRate: the fastest any head turned since the hush last began, deg/s
  function update(sim, dt) {
    const w = sim && sim.waves; const pl = sim && sim.player;
    dt = Math.max(0, Math.min(0.1, dt || 0));
    if (!w) return;
    clock += dt;
    for (const sh of sheets) sh.m.position.x = sh.home.x + TAVERN.smokeSwing * Math.sin((clock * sh.speed) / TAVERN.smokeSwing + sh.ph); // peak speed is exactly sh.speed
    const want = typeof w.hush === 'number' && w.hush >= TAVERN.hushOn && !!pl;
    hushed = want ? 1 : 0;
    if (want !== wasWant) { wasWant = want; maxRate = 0; }
    let moved = false; turning = 0;
    st.forEach((s, i) => {
      s.attend = want ? s.attend + dt : 0;
      let target = s.rest;
      if (want && s.attend >= TAVERN.latency[i]) target = clampDeg(wrap(yawTo(pl.x - s.x, pl.z - s.z) - s.yaw));
      const next = headTurnStep(s.head, target, dt, TAVERN.turnMax);
      if (next !== s.head) {
        if (dt > 0) maxRate = Math.max(maxRate, Math.abs(next - s.head) / D2R / dt);
        s.head = next; moved = true; turning++; placeHead(i);
      }
    });
    if (moved) heads.instanceMatrix.needsUpdate = true;
  }
  return {
    group, update,
    setReducedFlash() { /* nothing here flashes */ },
    // sea-3 R24: each man's own triangles (his body, his head and what he holds) against the tier's floor, and the three draws the four share
    probe: () => ({ hushed, turning, maxRate, head0: st[0].head / D2R, head1: st[1].head / D2R, head2: st[2].head / D2R, head3: st[3].head / D2R, smokeX: sheets.length ? sheets[0].m.position.x : 0,
      sailor0Tris: sailorTris[0], sailor1Tris: sailorTris[1], sailor2Tris: sailorTris[2], sailor3Tris: sailorTris[3], sailorDraws: 2 + (props ? 1 : 0), sailorFloor: phone ? BAR.figure.trisPhone : BAR.figure.trisDesktop,
      // the fix round: the pipe is part of sailor 1's head (the heads' draw), so its yaw off his body is his head's; the tables and benches drawn, and how many of them are solid (none: see TAVERN_FURNITURE)
      pipeYaw1: st[1].head / D2R, pipeInHeads: 1, tavernTables: tables.length, tavernBenches: SEATS.length, tavernSolids: 0, wainscotLift: WAINSCOT_LIFT }),
    dispose() { tickets.dispose(); if (smokeTex) smokeTex.dispose(); freeTree(group, keep); },
  };
}
