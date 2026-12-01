// The road's pass-3 additions and the werewolf cutaway (issue #29; the owner, pass 3: "add one
// more boulder 1/2 the size of the large boulder ... a hybrid creature ... it could look like a
// werwolf-beefeater"; and 2026-11-18: "show the werewolf face, the same one as in the painting, in a
// zoomed-in cutaway, then have the entire scene of him running up the hill ... through the open
// castle doors and the one armour guard that fights the player closing the door after the werewolf
// goes in"). Drawn here, placed by the logic, writing nothing back:
//   - the second boulder (logic/road.js BOULDER_SMALL, boulderSmallAt): the large one's stone,
//     half its size, rolling the same way a beat behind it;
//   - the werewolf-beefeater (logic/cutaway.js cutawayAt): a werewolf in what is left of a Yeoman
//     Warder's Tudor state dress, hunched, too big, a weathered Tudor red with a dulled gold trim,
//     a soiled ruff, the flat bonnet with its ears through it, long furred arms ending in claws like
//     the painting's arm. Its head is made for the cutaway's close-up: the werewolf painting's face
//     (keepcast.js paintWerewolf) in the round: yellow almond eyes under a dark slash of brow, a
//     long muzzle with a black nose, the jaw open on a row of teeth with two long canines, tall
//     pointed ears up through the bonnet. Seen only while the cutaway plays (the old look-up
//     glimpse is retired: its body is this one);
//   - the rubble: the small rocks that come to rest where the boulder came down (the cutaway's
//     first beat, then lying there for good);
//   - the cutaway's run is on the castle's REAL front (the owner, 2026-11-18): its approach,
//     drawbridge, forecourt, door and two suits are castle.js's and keepcast.js's own, shown and
//     posed from the same cutawayAt; this file draws only the werewolf running there. (The staged
//     set the first build stood in for the gate is gone.)
//
// Cheap: no texture of its own, no shadow, nothing allocated a frame. While nothing plays: the
// second boulder (during its fall) and the rubble (one instanced mesh). While the cutaway plays:
// the creature: one skinned mesh (body and limbs on 22 bones, logic/werewolfgait.js) and the eyes on
// its head bone, two draw calls. Nothing here collides.
//
// The jointed run (the owner, 2026-11-29: "he needs joints; hips, knees, shoulders, elbows, andkles
// and wrists as well as a flexible spine"): the sculpted parts are weighted to the bones before they
// are merged, so the tunic bends with the back, the skirt rides the thighs, and each limb is one
// tube that folds at its elbow or knee, hock and wrist with no gap. The head's parts ride the head
// bone alone, so the face is today's to the vertex.
//
// roadview.js builds it into its group and calls update() once a frame:
//   const extra = createRoadCreature(group, { ground, bark }); // in createRoadView
//   extra.update(inRun ? sim : null, dt, time, outside);       // in its update()

import * as THREE from 'three';
import * as S from './sculpt.js';
import { boulderSmallAt, BOULDER_SMALL, BOULDER_THUD, BOULDER_DIR, boulderAt } from '../logic/road.js';
import { cutawayAt, backdropAt, backdropOffRoad, CUTAWAY } from '../logic/cutaway.js';
import { BONES, SIZE, STRIDE, gaitAt } from '../logic/werewolfgait.js'; // the skeleton and the run (docs/werewolf-run/design.md)
import { hillAt } from './roadview.js'; // read at call time only (roadview.js imports this file)

const STONE = 0x6a645b; // the large boulder's (roadview.js boulderGeometry)
const TUDOR = 0x7a2224; // the state dress's scarlet, gone dark and dull
const TRIM = 0x9c7a3c; // its gold lace, tarnished (keepcast.js GILT)
const FUR = 0x4f443a;
const FUR_DARK = 0x463b33;
const MUZZLE = 0x5b4d41; // the painting's muzzle, a shade over the head's fur
const RUFF = 0x9e937c; // once white
const BONNET = 0x463f4c; // the flat black velvet hat, weathered to a grey
const CLAW = 0x8a8070;
const EYE = 0xd9b23a; // the painting's yellow (paintWerewolf), unlit
const BROW = 0x1c1614; // the painting's dark slash over each eye
const PUPIL = 0x120a04; // the painting's iris
const NOSE = 0x241e1c;
const MOUTH = 0x140c0c; // the painting's open mouth
const TOOTH = 0xe6dfc6; // the painting's teeth

/** The dress's colours, for the werewolf painting (keepcast.js paintWerewolf): he wears the same uniform there. */
export const DRESS = Object.freeze({ TUDOR, TRIM, FUR, FUR_DARK, RUFF, BONNET, CLAW, MUZZLE });

/** The second boulder: the large one's icosahedron, noise and tint, at BOULDER_SMALL.r. 80 triangles. */
function smallBoulderGeometry() {
  const g = new THREE.IcosahedronGeometry(BOULDER_SMALL.r, 1);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const k = 0.82 + 0.3 * S.noise(p.getX(i) * 8, p.getY(i) * 8, p.getZ(i) * 8, 22);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  g.deleteAttribute('uv');
  return S.tint(g, STONE, 0.3, 5);
}

// design v2: the body grew around the head (about 7.5 heads stood straight); the head's parts, the ruff
// and the eyes are v1's, moved up rigidly by this much (body units)
const HEAD_UP = 0.78;

/**
 * The backdrop rock behind his head in the close-up (logic/cutaway.js CUTAWAY.backdrop): a closed,
 * low-poly outcrop of bedrock showing through the bank (the owner, 2026-11-30, after the ray drape
 * read as shards from above: "viewed from above the rock is missing some triangles"). Placed by the
 * settled close-up camera: its middle is where the line just above his face meets the hill, its
 * outline his head outline (`keep`, `scale` times larger) laid on the slope's plane there, clamped to
 * `half` metres across and along the slope, jagged, and pulled in off the road. Its face stands proud
 * of the earth in ledges (at most proud[1]); its rim meets the earth and its sides, back and base go
 * down `sink` into the bank. One watertight solid: every edge shared by two faces, wound outward.
 */
/**
 * The rock's solid on the ground `hill` (hillAt; a test passes its own): { pos (unique vertices x y z),
 * index (triangles, wound outward), ring (each vertex's ring: 0 the top's middle, 1..n the face's
 * rings, n+1 the rim on the earth, n+2 the buried skirt, n+3 the base), rho (each vertex's fraction
 * of the outline), centre [x, y, z] }, or null if the line misses the hill. Pure but for `hill`.
 */
export function backdropRock(hill = hillAt) {
  const D = CUTAWAY.backdrop; const B = backdropAt();
  const cr = cutawayAt(5, { x: 0 }, {}).creature;
  const lift = hill(cr.x, cr.z) - cr.y; // the view stands him, and the close-up, on its hill (roadview.js sceneCamera)
  const cx = B.cx; const cy = B.cy + lift; const cz = B.cz;
  const rad = Math.PI / 180; const K = D.keep;
  const dir = (hDeg, vDeg, o) => { const th = Math.tan(hDeg * rad); const tv = Math.tan(vDeg * rad); for (let k = 0; k < 3; k++) o[k] = B.f[k] + th * B.r[k] + tv * B.u[k]; return o; };
  // its middle: where the line through the middle of his head outline first meets the hill
  const d = dir(0, K.cv, [0, 0, 0]); const dl = Math.hypot(d[0], d[1], d[2]); d[0] /= dl; d[1] /= dl; d[2] /= dl;
  const above = (t) => cy + d[1] * t - hill(cx + d[0] * t, cz + d[2] * t);
  let hit = -1;
  for (let t = B.start; t <= B.start + D.reach; t += 0.25) {
    if (above(t) > 0) continue;
    let a = t - 0.25; let b = t; for (let k = 0; k < 10; k++) { const m = (a + b) / 2; if (above(m) > 0) a = m; else b = m; }
    hit = b; break;
  }
  if (hit < 0) return null;
  const C = [cx + d[0] * hit, 0, cz + d[2] * hit]; C[1] = hill(C[0], C[2]);
  // the slope's plane there (its normal from the hill's gradient over a metre either way)
  const gx = (hill(C[0] + 1, C[2]) - hill(C[0] - 1, C[2])) / 2; const gz = (hill(C[0], C[2] + 1) - hill(C[0], C[2] - 1)) / 2;
  const nl = Math.hypot(gx, 1, gz); const n = [-gx / nl, 1 / nl, -gz / nl];
  // across the slope (level) and down it, in the plane
  let e1 = [-gz, 0, gx]; const l1 = Math.hypot(e1[0], e1[2]) || 1; e1 = l1 > 1e-6 ? [e1[0] / l1, 0, e1[2] / l1] : [1, 0, 0];
  const e2 = [n[1] * e1[2] - n[2] * e1[1], n[2] * e1[0] - n[0] * e1[2], n[0] * e1[1] - n[1] * e1[0]];
  // the outline: his head outline, `scale` times, laid on that plane; clamped to `half`; jagged; off the road
  const seg = D.seg; const out = []; const q = [0, 0, 0];
  for (let k = 0; k < seg; k++) {
    const th = (k / seg) * 2 * Math.PI;
    dir(K.rh * D.scale * Math.cos(th), K.cv + K.rv * D.scale * Math.sin(th), q);
    const t = (n[0] * (C[0] - cx) + n[1] * (C[1] - cy) + n[2] * (C[2] - cz)) / (n[0] * q[0] + n[1] * q[1] + n[2] * q[2]);
    let a = 0; let b = 0;
    if (t > 0) { const w = [cx + q[0] * t - C[0], cy + q[1] * t - C[1], cz + q[2] * t - C[2]]; a = w[0] * e1[0] + w[1] * e1[1] + w[2] * e1[2]; b = w[0] * e2[0] + w[1] * e2[1] + w[2] * e2[2]; }
    else { a = D.half[0] * Math.cos(th); b = D.half[1] * Math.sin(th); }
    const r = Math.hypot(a / D.half[0], b / D.half[1]); if (r > 1) { a /= r; b /= r; }
    const jag = 0.84 + 0.16 * Math.round((0.5 + 0.5 * S.noise(Math.cos(th) * 2.2, Math.sin(th) * 2.2, 0, 55)) * 4) / 4 + 0.05 * S.noise(k * 1.7, 0, 0, 57); // stepped
    a *= jag; b *= jag;
    let f = 1;
    const at = (ff) => [C[0] + (a * e1[0] + b * e2[0]) * ff, C[2] + (a * e1[2] + b * e2[2]) * ff];
    while (f > 0.2 && !backdropOffRoad(...at(f))) f -= 0.05;
    out.push([a * f, b * f]);
  }
  // the vertices: the top's middle, the face's rings, the rim on the earth, the buried skirt, the base
  const pos = []; const ring = []; const rho = [];
  const put = (x, y, z, rg, rr) => { pos.push(x, y, z); ring.push(rg); rho.push(rr); return ring.length - 1; };
  const R = D.rings; const nR = R.length;
  const ledge = (x, z, rr) => { // its height out of the earth: stepped ledges, lower toward the rim
    const l = Math.round((0.5 + 0.5 * S.noise(x * 0.45, 3, z * 0.45, 59)) * 3) / 3;
    const p = D.proud[0] + (D.proud[1] - D.proud[0]) * (0.6 * l + 0.4 * (0.5 + 0.5 * S.noise(x * 1.3, 1, z * 1.3, 61)));
    return p * (1 - 0.55 * rr * rr);
  };
  // the earth's highest point near (x, z): the face stands proud of any knoll beside it
  const top = (x, z) => Math.max(hill(x, z), hill(x + 0.35, z), hill(x - 0.35, z), hill(x, z + 0.35), hill(x, z - 0.35));
  const mid = put(C[0], Math.min(top(C[0], C[2]) + ledge(C[0], C[2], 0), C[1] + 0.6), C[2], 0, 0);
  const rings = [];
  for (let j = 0; j < nR + 3; j++) {
    const rr = j < nR ? R[j] : 1;
    const ids = [];
    for (let k = 0; k < seg; k++) {
      const [a, b] = out[k];
      const x = C[0] + (a * e1[0] + b * e2[0]) * rr; const z = C[2] + (a * e1[2] + b * e2[2]) * rr;
      let y;
      if (j < nR) y = Math.min(top(x, z) + ledge(x, z, rr), hill(x, z) + 0.6); // the face (never over 0.6 m proud)
      else if (j === nR) y = hill(x, z) - 0.06; // the rim, just into the earth
      else if (j === nR + 1) y = hill(x, z) - D.sink; // the sides, down into the bank
      else { const s = 0.55; y = hill(C[0] + (x - C[0]) * s, C[2] + (z - C[2]) * s) - D.sink - 0.25; } // the base, drawn in under it
      const xx = j === nR + 2 ? C[0] + (x - C[0]) * 0.55 : x; const zz = j === nR + 2 ? C[2] + (z - C[2]) * 0.55 : z;
      ids.push(put(xx, y, zz, j + 1, rr));
    }
    rings.push(ids);
  }
  const base = put(C[0], hill(C[0], C[2]) - D.sink - 0.35, C[2], nR + 4, 0);
  const index = [];
  for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg; index.push(mid, rings[0][k1], rings[0][k]); }
  for (let j = 0; j < rings.length - 1; j++) {
    const A = rings[j]; const Bq = rings[j + 1];
    for (let k = 0; k < seg; k++) {
      const k1 = (k + 1) % seg;
      // alternate the diagonal, so the facets do not all lean one way
      if ((k + j) % 2) { index.push(A[k], A[k1], Bq[k1], A[k], Bq[k1], Bq[k]); } else { index.push(A[k], A[k1], Bq[k], A[k1], Bq[k1], Bq[k]); }
    }
  }
  const last = rings[rings.length - 1];
  for (let k = 0; k < seg; k++) { const k1 = (k + 1) % seg; index.push(base, last[k], last[k1]); }
  // wound outward: the solid's signed volume is positive (flip every face if not)
  let vol = 0;
  for (let i = 0; i < index.length; i += 3) {
    const [a, b, c] = [index[i] * 3, index[i + 1] * 3, index[i + 2] * 3];
    vol += pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c]);
  }
  if (vol < 0) for (let i = 0; i < index.length; i += 3) { const t = index[i + 1]; index[i + 1] = index[i + 2]; index[i + 2] = t; }
  return { pos, index, ring, rho, centre: C, rings: nR };
}

/** The rock's mesh: the solid on the real hill, painted, flat-faceted (each face its own corners). */
function backdropGeometry() {
  const D = CUTAWAY.backdrop;
  const rock = backdropRock(hillAt);
  const g = new THREE.BufferGeometry();
  if (!rock) { g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(0), 3)); return g; }
  const { pos, index, ring, rho, rings: nR } = rock;
  const P = new Float32Array(index.length * 3); const col = new Float32Array(index.length * 3);
  // the paint: a cool grey, mottled; dark crack seams (whole facets) in the face's outer ring and
  // across its middle, never in the band behind his head outline; earth-dark where it is buried
  const base = new THREE.Color(D.hex); const seam = new THREE.Color(D.seam); const c = new THREE.Color();
  const band = 1 / D.scale; // his head outline's place on the face (a fraction of the outline)
  for (let f = 0; f < index.length / 3; f++) {
    let fx = 0; let fz = 0; let fr = 0; let fring = 0;
    for (let q = 0; q < 3; q++) { const v = index[f * 3 + q]; fx += pos[v * 3] / 3; fz += pos[v * 3 + 2] / 3; fr += rho[v] / 3; fring = Math.max(fring, ring[v]); }
    const nearOutline = Math.abs(fr - band) < 0.18;
    const crack = fring <= nR + 1 && !nearOutline && Math.abs(S.noise(fx * 0.9, 7, fz * 0.9, 67)) < 0.16;
    for (let q = 0; q < 3; q++) {
      const v = index[f * 3 + q]; const o = (f * 3 + q) * 3;
      P[o] = pos[v * 3]; P[o + 1] = pos[v * 3 + 1]; P[o + 2] = pos[v * 3 + 2];
      c.copy(base).multiplyScalar(1 + 0.18 * S.noise(P[o] * 0.8, 0, P[o + 2] * 0.8, 63) + 0.08 * S.noise(P[o] * 2.6, 1, P[o + 2] * 2.6, 65)); // weathered: a quiet mottle, never a pale glint
      if (crack) c.lerp(seam, 0.8);
      if (fring > nR + 1) c.lerp(seam, 0.5); // under the earth
      col[o] = c.r; col[o + 1] = c.g; col[o + 2] = c.b;
    }
  }
  g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals(); // flat: every face its own three corners
  return g;
}

/** A cone pointing along -Y from the origin, `len` long: a claw, an ear, a bristle. */
const spike = (r, len, sides, hex, seed) => S.tint(new THREE.ConeGeometry(r, len, sides, 1).deleteAttribute('uv').rotateX(Math.PI).translate(0, -len / 2, 0), hex, 0.15, seed);

/**
 * The body, one draw call: the tunic over a hunched back (front -Z, as sculpt.js), its torn skirt,
 * the mane through the collar, the ruff, the wolf's head with its jaw a little open, ears up
 * through the flat bonnet, two small yellow eyes. Feet at y 0; shoulders about 1.45 m, the
 * bonnet's crown about 1.85.
 */
// ---- skinning ------------------------------------------------------------------------------------

const BI = Object.fromEntries(BONES.map((b, i) => [b.name, i]));
/** A part's weights: one bone for every vertex. */
const rigid = (g, bone) => { g.userData.skin = (i, out) => { out[0] = BI[bone]; out[1] = BI[bone]; out[2] = 1; out[3] = 0; }; return g; };
/**
 * A part weighted along a chain of joints (rest positions, body units): each vertex to the bone of
 * the segment it is nearest, blended linearly with the next or last bone inside `blend` of a joint
 * (0.5 / 0.5 at the joint). `chain`: bone names; segment k runs from chain[k]'s joint to chain[k+1]'s
 * (the last runs on past its joint). `param(p)` (optional) gives a vertex's distance along the
 * chain for vertex i instead (given the nearest-point distance as a function), and `param.joints` the joints' distances.
 */
function along(g, chain, blend, param) {
  const J = chain.map((n) => BONES[BI[n]].at);
  const cum = [0];
  for (let k = 1; k < J.length; k++) cum.push(cum[k - 1] + Math.hypot(J[k][0] - J[k - 1][0], J[k][1] - J[k - 1][1], J[k][2] - J[k - 1][2]));
  const pos = g.attributes.position;
  const at = (x, y, z) => { // nearest point on the polyline, as distance along it
    let best = Infinity; let d = 0;
    for (let k = 0; k < J.length - 1; k++) {
      const a = J[k]; const b = J[k + 1];
      const ux = b[0] - a[0]; const uy = b[1] - a[1]; const uz = b[2] - a[2];
      const L2 = ux * ux + uy * uy + uz * uz;
      let t = ((x - a[0]) * ux + (y - a[1]) * uy + (z - a[2]) * uz) / L2;
      t = k === J.length - 2 ? Math.max(0, t) : Math.min(1, Math.max(0, t));
      if (k === 0) t = Math.max(t, -1);
      const px = a[0] + ux * t - x; const py = a[1] + uy * t - y; const pz = a[2] + uz * t - z;
      const e = px * px + py * py + pz * pz;
      if (e < best) { best = e; d = cum[k] + t * Math.sqrt(L2); }
    }
    return d;
  };
  const marks = param && param.joints ? param.joints : cum;
  g.userData.skin = (i, out) => {
    const d = param ? param.at(i, () => at(pos.getX(i), pos.getY(i), pos.getZ(i))) : at(pos.getX(i), pos.getY(i), pos.getZ(i));
    let k = 0;
    while (k < marks.length - 1 && d >= marks[k + 1]) k++;
    k = Math.min(k, chain.length - 1);
    out[0] = BI[chain[k]]; out[1] = BI[chain[k]]; out[2] = 1; out[3] = 0;
    // inside `blend` of the joint above (k) or below (k + 1)
    if (k > 0 && d - marks[k] < blend) { out[1] = BI[chain[k - 1]]; out[2] = 0.5 + 0.5 * (d - marks[k]) / blend; out[3] = 1 - out[2]; }
    else if (k + 1 < chain.length && marks[k + 1] - d < blend) { out[1] = BI[chain[k + 1]]; out[2] = 0.5 + 0.5 * (marks[k + 1] - d) / blend; out[3] = 1 - out[2]; }
  };
  return g;
}
/** Merges weighted parts (S.merge keeps vertex order) and gives the result skinIndex / skinWeight. */
function mergeSkinned(parts) {
  const g = S.merge(parts);
  const n = g.attributes.position.count;
  const idx = new Uint16Array(n * 4); const wt = new Float32Array(n * 4);
  const o = [0, 0, 1, 0];
  let v = 0;
  for (const p of parts.filter(Boolean)) {
    const fn = p.userData.skin;
    if (!fn) throw new Error('roadcreature: a part with no weights');
    for (let i = 0; i < p.attributes.position.count; i++, v++) {
      fn(i, o);
      idx[v * 4] = o[0]; idx[v * 4 + 1] = o[1]; wt[v * 4] = o[2]; wt[v * 4 + 1] = o[3];
    }
  }
  g.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(idx, 4));
  g.setAttribute('skinWeight', new THREE.Float32BufferAttribute(wt, 4));
  return g;
}

function bodyGeometry() {
  const seed = 291;
  const parts = [];
  // the tunic: hips to the broad chest and shoulders (1.00 wide), the back rising to the hump, a
  // tarnished gold belt at the waist and what is left of the chest badge (design v2 section 2)
  parts.push(S.skin([
    { at: [0, 1.46, 0.0], r: [0.3, 0.26] }, { at: [0, 1.66, -0.05], r: [0.29, 0.26] },
    { at: [0, 1.9, -0.17], r: [0.4, 0.34] }, { at: [0, 2.12, -0.34], r: [0.5, 0.33] },
    { at: [0, 1.5 + HEAD_UP, -0.6], r: [0.16, 0.15], color: FUR }, // the collar: v1's ring, moved up with the head
  ], {
    seed, sides: 7, detail: 4, budget: 280, caps: ['flat', 'flat'], noise: 0.08, rough: 0.06, color: TUDOR, mottle: 0.14, shade: 0.12,
    colorAt(u, a, c) {
      const front = Math.cos(a) > 0.75; // the belly side
      if (u > 0.15 && u < 0.25) c.setHex(TRIM); // the belt, on the waist ring
      else if (front && u > 0.5 && u < 0.66) c.setHex(TRIM); // what is left of the badge
    },
  }));
  along(parts[0], ['pelvis', 'spine1', 'spine2', 'spine3', 'neck', 'head'], 0.08); // the tunic bends with the back
  // the skirt: cut short to mid-thigh (the owner: "powerful musscular legs can show below his
  // tunic"), open below, torn, its hem's gold lace; a doublet's short skirt over scarlet breeches
  {
    const H = 0.34;
    const g = new THREE.CylinderGeometry(0.31, 0.43, H, 10, 2, true).deleteAttribute('uv');
    const p = g.attributes.position;
    const col = new Float32Array(p.count * 3);
    const red = new THREE.Color(TUDOR); const gold = new THREE.Color(TRIM); const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const hem = p.getY(i) < -0.16;
      if (hem) { // tatters: ragged in length and in reach
        const n = S.noise(p.getX(i) * 6, 0, p.getZ(i) * 6, seed + 1);
        p.setY(i, p.getY(i) + 0.07 * n);
        p.setX(i, p.getX(i) * (1 + 0.12 * n));
      }
      c.copy(hem ? gold : red).multiplyScalar(1 + 0.12 * S.noise(p.getX(i) * 9, p.getY(i) * 9, p.getZ(i) * 9, seed + 2));
      col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // its weights, from its own height: the top row the pelvis's, below it more and more the thigh
    // on its side (half at the hem), the middle line the pelvis's
    const k = new Float32Array(p.count); const side = new Int8Array(p.count);
    for (let i = 0; i < p.count; i++) { k[i] = Math.min(1, Math.max(0, (H / 2 - p.getY(i)) / H)); side[i] = Math.abs(p.getX(i)) < 0.05 ? 0 : p.getX(i) < 0 ? -1 : 1; }
    g.userData.skin = (i, out) => {
      out[0] = BI.pelvis; out[1] = side[i] < 0 ? BI.thighL : side[i] > 0 ? BI.thighR : BI.pelvis;
      out[3] = side[i] ? 0.5 * k[i] : 0; out[2] = 1 - out[3];
    };
    parts.push(g.rotateX(-0.12).translate(0, 1.33, -0.02));
  }
  // the great back (the painting's): a furred hump across the shoulders, a ragged mane along it
  parts.push(rigid(S.tint(new THREE.IcosahedronGeometry(0.3, 0).deleteAttribute('uv').scale(1.45, 0.8, 1.15).translate(0, 2.28, -0.24), FUR, 0.2, seed + 3), 'spine3'));
  for (let i = 0; i < 3; i++) {
    parts.push(rigid(spike(0.06, 0.26, 3, FUR_DARK, seed + 4 + i).rotateX(Math.PI - 0.7).translate(0, 2.46 - i * 0.07, -0.36 + i * 0.14), 'spine3'));
  }
  // the ruff: a soiled, crushed ring round the neck
  {
    const g = new THREE.TorusGeometry(0.19, 0.07, 3, 8).deleteAttribute('uv');
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const k = 1 + 0.18 * S.noise(p.getX(i) * 14, p.getY(i) * 14, p.getZ(i) * 14, seed + 7);
      p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
    }
    parts.push(rigid(S.tint(g.rotateX(Math.PI / 2 - 0.6).translate(0, 1.5 + HEAD_UP, -0.57), RUFF, 0.2, seed + 7), 'neck'));
  }
  // the face: the head bone's alone and moved up rigidly, so it is today's to the vertex
  parts.push(...headParts(seed).map((g) => rigid(g.translate(0, HEAD_UP, 0), 'head')));
  for (const L of LIMBS) for (const sx of [-1, 1]) parts.push(...limbParts(L, sx));
  return mergeSkinned(parts);
}

// The limbs (design v2 section 2): one tube per limb along its own rest chain, right side (mirror x
// for the left), rings [x, y, z, r (or [side, front]), colour]. The legs: a heavily muscled thigh in
// the breeches, a knee, a calf, the lean shin, the hock's point, the long hind foot and the pad. The
// arms: the shoulder's mass in the torn sleeve, the elbow, the forearm, a broad palm and knuckles.
const LIMBS = [
  {
    chain: ['thigh', 'shin', 'hock', 'hindpaw'], end: 0.07, sides: 7, seed: 377,
    rings: [
      [0.2, 1.56, -0.01, 0.17, TUDOR], [0.2, 1.4, -0.03, [0.19, 0.23], TUDOR], [0.205, 1.2, -0.06, [0.17, 0.2], TUDOR],
      [0.21, 1.0, -0.085, [0.125, 0.135], TUDOR], [0.21, 0.955, -0.09, [0.12, 0.13], TRIM], // a tarnished gold garter
      [0.21, 0.905, -0.105, [0.11, 0.125], FUR], [0.212, 0.84, -0.085, 0.1, FUR], [0.215, 0.72, -0.04, [0.125, 0.155], FUR],
      [0.218, 0.53, -0.02, 0.08, FUR], [0.22, 0.41, -0.005, [0.075, 0.09], FUR], [0.223, 0.25, -0.03, 0.06, FUR],
      [0.225, 0.1, -0.05, 0.065, FUR_DARK], [0.225, 0.045, -0.17, [0.095, 0.045], FUR_DARK],
    ],
    // three claws from the pad's front edge, forward and 0.3 rad down
    claws: (sx) => [-1, 0, 1].map((i) => spike(0.02, 0.12, 3, CLAW, 380 + i).rotateX(Math.PI / 2 - 0.3).rotateY(i * 0.32).translate(sx * 0.225 + Math.sin(i * 0.32) * 0.05, 0.045, -0.215)),
  },
  {
    chain: ['upperarm', 'forearm', 'paw'], end: 1.1, sides: 6, seed: 391,
    rings: [
      [0.47, 2.2, -0.44, 0.14, TUDOR], [0.485, 2.1, -0.44, [0.17, 0.19], TUDOR], [0.505, 1.9, -0.425, [0.135, 0.155], TUDOR],
      [0.525, 1.69, -0.41, 0.105, TUDOR], [0.53, 1.625, -0.4, [0.09, 0.1], FUR], [0.54, 1.48, -0.42, [0.105, 0.12], FUR],
      [0.553, 1.27, -0.44, 0.075, FUR], [0.56, 1.16, -0.45, 0.065, FUR_DARK], [0.565, 1.06, -0.47, [0.095, 0.06], FUR_DARK],
      [0.568, 1.0, -0.5, [0.08, 0.045], FUR_DARK],
    ],
    // three long claws growing from the top of the knuckles, down and 0.6 rad forward (the page's)
    claws: (sx) => [-1, 0, 1].map((i) => spike(0.024, 0.18, 3, CLAW, 394 + i).rotateX(0.6).rotateY(i * 0.32).translate(sx * 0.568 + Math.sin(i * 0.32) * 0.05, 1.0, -0.5)),
  },
];
const LIMB_BLEND = 0.05; // either side of a limb joint, over which two bones share a vertex
/**
 * One limb (sx -1 the left, +1 the right) in its rest place, weighted along its own joints by the
 * nearest point; everything below `end` (the pad and claws, the palm and claws) is the last bone's.
 */
function limbParts(L, sx) {
  const side = sx < 0 ? 'L' : 'R';
  const chain = L.chain.map((n) => n + side);
  const tube = S.skin(L.rings.map(([x, y, z, r, color]) => ({ at: [sx * x, y, z], r, color })),
    { seed: L.seed + (sx < 0 ? 0 : 7), sides: L.sides, detail: 1, caps: ['flat', 'flat'], noise: 0.1, rough: 0.3, color: FUR, mottle: 0.15, shade: 0.12 });
  const pos = tube.attributes.position;
  along(tube, chain, LIMB_BLEND, { at: (i, near) => (pos.getY(i) < L.end ? 1e3 : near()) });
  return [tube, ...L.claws(sx).map((g) => rigid(g, chain[chain.length - 1]))];
}

// ---- the head, for the close-up -------------------------------------------------------------------

/**
 * The werewolf painting's face in the round (keepcast.js paintWerewolf), in the body's frame (front
 * -Z): the skull, the long muzzle a shade lighter, the black nose, the jaw open on its teeth (the
 * two long canines), the dark slashes of brow over the eyes (outer end high, inner end low, as
 * painted), pupils, the tall pointed ears splayed up and out through the bonnet, cheek tufts, the
 * askew Tudor bonnet. The eyes' yellow is separate (headEyes): unlit, so they read at dusk.
 */
function headParts(seed) {
  const parts = [];
  // the skull, then the muzzle running out from it, the nose at its tip
  parts.push(S.skin([
    { at: [0, 1.6, -0.62], r: [0.13, 0.14] }, { at: [0, 1.65, -0.74], r: [0.17, 0.165] }, { at: [0, 1.64, -0.85], r: [0.155, 0.14] },
    { at: [0, 1.59, -0.93], r: [0.105, 0.085], color: MUZZLE }, { at: [0, 1.565, -1.03], r: [0.08, 0.065], color: MUZZLE }, { at: [0, 1.55, -1.11], r: [0.06, 0.05], color: MUZZLE },
  ], { seed: seed + 8, sides: 12, detail: 2, budget: 260, caps: ['flat', 'round'], capLen: 0.4, noise: 0.05, rough: 0.12, color: FUR, mottle: 0.12, shade: 0.14 }));
  parts.push(S.tint(new THREE.SphereGeometry(0.026, 8, 6).deleteAttribute('uv').scale(1.3, 0.8, 1).translate(0, 1.572, -1.14), NOSE, 0.1, seed + 20));
  // the jaw, hanging open, the dark of the mouth between
  parts.push(S.skin([{ at: [0, 1.49, -0.84], r: [0.085, 0.045] }, { at: [0, 1.455, -0.98], r: [0.065, 0.032] }, { at: [0, 1.44, -1.07], r: [0.048, 0.024] }],
    { seed: seed + 9, sides: 8, detail: 1, caps: ['flat', 'round'], noise: 0.05, color: FUR_DARK, mottle: 0.1, shade: 0.1 }));
  parts.push(S.tint(new THREE.SphereGeometry(1, 10, 6).deleteAttribute('uv').scale(0.062, 0.032, 0.11).translate(0, 1.485, -0.98), MOUTH, 0.05, seed + 21));
  // the teeth: a row along the upper jaw's front, the second each side long; a few below
  for (let i = -3; i <= 3; i++) {
    const a = i * 0.34;
    const len = Math.abs(i) === 2 ? 0.052 : 0.024;
    parts.push(spike(0.008 + (Math.abs(i) === 2 ? 0.004 : 0), len, 4, TOOTH, seed + 30 + i).translate(Math.sin(a) * 0.052, 1.51, -1.085 + 0.06 * (1 - Math.cos(a))));
  }
  for (let i = -2; i <= 2; i++) {
    if (i === 0) continue;
    const a = i * 0.4;
    parts.push(spike(0.007, Math.abs(i) === 2 ? 0.034 : 0.018, 4, TOOTH, seed + 40 + i).rotateX(Math.PI).translate(Math.sin(a) * 0.04, 1.458, -1.05 + 0.05 * (1 - Math.cos(a))));
  }
  for (const sx of [-1, 1]) {
    // the brow: a dark slash, its outer end high and its inner end low, over each eye
    parts.push(S.tint(new THREE.SphereGeometry(1, 8, 4).deleteAttribute('uv').scale(0.05, 0.011, 0.03).rotateZ(sx * 0.5).translate(sx * 0.072, 1.692, -0.905), BROW, 0.05, seed + 50));
    // the pupil: a dark slit over the yellow
    parts.push(S.tint(new THREE.BoxGeometry(0.006, 0.022, 0.004).deleteAttribute('uv').translate(sx * 0.068, 1.657, -0.951), PUPIL, 0, 0));
    // the ears: tall, pointed, up and out through the bonnet, a little back; a paler hollow inside
    parts.push(spike(0.062, 0.36, 5, FUR_DARK, seed + 10 + sx).rotateX(Math.PI).rotateX(0.12).rotateZ(-sx * 0.3).translate(sx * 0.11, 1.74, -0.72));
    parts.push(spike(0.034, 0.25, 4, 0x6a5246, seed + 12 + sx).rotateX(Math.PI).rotateX(0.12).rotateZ(-sx * 0.3).translate(sx * 0.11, 1.75, -0.748));
    // ragged tufts of cheek fur, swept back
    for (let k = 0; k < 3; k++) {
      const d = new THREE.Vector3(sx * 0.6, -0.25 - 0.15 * k, 0.75).normalize();
      const g = spike(0.025, 0.12 - 0.02 * k, 3, FUR_DARK, seed + 60 + k + sx);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), d));
      parts.push(g.translate(sx * 0.13, 1.6 - 0.04 * k, -0.8 + 0.03 * k));
    }
  }
  // the Tudor bonnet: a flat crown on a broad brim, askew, the ears through it
  const askew = (g) => g.rotateX(0.12).rotateZ(0.1).translate(0.01, 1.79, -0.74);
  parts.push(askew(S.tint(new THREE.CylinderGeometry(0.17, 0.19, 0.08, 10).deleteAttribute('uv').translate(0, 0.05, 0), BONNET, 0.15, seed + 12)));
  parts.push(askew(S.tint(new THREE.CylinderGeometry(0.27, 0.27, 0.02, 12).deleteAttribute('uv'), BONNET, 0.15, seed + 13)));
  return parts;
}

/** The two yellow eyes: almond shapes, the outer corner low as painted (an unlit material). */
const EYE_Y = 1.655 + HEAD_UP; // the eyes' line in the body's frame
function headEyes() {
  return S.merge([-1, 1].map((sx) => S.tint(new THREE.SphereGeometry(0.02, 10, 6).deleteAttribute('uv').scale(1.5, 0.7, 0.6).rotateZ(-sx * 0.3).translate(sx * 0.07, EYE_Y, -0.935), EYE, 0, 0)));
}

// ---- the rubble ---------------------------------------------------------------------------------

// The rocks that come to rest where the boulder came down: `along` the road from the bound
// (+ on ahead), `across` it (+ downhill), radius r, rolling in from `roll` metres off over `dur`
// seconds after `delay` (seconds into the film): most settle early, two pebbles roll in last, in
// the dust beat's final second (the art critic: fragments, not a handful of gravel).
const RUBBLE = Object.freeze([
  { along: -0.4, across: 0.3, r: 0.18, roll: [0.5, 0.7], delay: 0, dur: 1.6 }, { along: 0.6, across: -0.5, r: 0.13, roll: [0.6, -0.3], delay: 0, dur: 1.4 },
  { along: 1.3, across: 0.6, r: 0.26, roll: [0.4, 0.9], delay: 0, dur: 1.8 }, { along: 0.1, across: 1.2, r: 0.11, roll: [0.2, 0.8], delay: 0.2, dur: 1.5 },
  { along: -1.1, across: -0.2, r: 0.15, roll: [-0.3, 0.5], delay: 0, dur: 1.7 }, { along: 2.0, across: 0.1, r: 0.1, roll: [0.7, 0.2], delay: 0.3, dur: 1.4 },
  { along: 0.9, across: 1.6, r: 0.22, roll: [0.3, 0.6], delay: 0, dur: 1.9 }, { along: 2.6, across: -0.3, r: 0.32, roll: [0.4, 0.3], delay: 0, dur: 1.2 },
  { along: -0.2, across: -0.9, r: 0.28, roll: [0.2, -0.4], delay: 0, dur: 1.3 }, { along: 1.7, across: 1.1, r: 0.09, roll: [1.6, 1.4], delay: 1.5, dur: 1.0 },
  { along: 0.3, across: 0.7, r: 0.08, roll: [-1.4, 1.2], delay: 1.7, dur: 0.85 },
]);

/**
 * A material's warm lift and rim (the cutaway's light on its figures, the art critic: the face lit
 * against the dark): its own vertex colour times uLift added, and a
 * rim of uRim at its grazing edges. No light is added to the scene (no program for the rest
 * changes). Returns the two uniforms.
 */
function lifted(mat, key) {
  const u = { uLift: { value: new THREE.Color(0, 0, 0) }, uRim: { value: new THREE.Color(0, 0, 0) } };
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.uLift = u.uLift;
    sh.uniforms.uRim = u.uRim;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform vec3 uLift;\nuniform vec3 uRim;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  { float rimK = 1.0 - clamp(normal.z, 0.0, 1.0); totalEmissiveRadiance += vColor * uLift + uRim * rimK * rimK * rimK * rimK; }');
  };
  mat.customProgramCacheKey = () => key;
  return u;
}
const WARM_LIFT = new THREE.Color(1.0, 0.78, 0.55); // the low sun's warmth on the fur, a share added to it
const WARM_RIM = new THREE.Color(1.0, 0.55, 0.25); // the sunset at its edges

/**
 * Builds the second boulder, the rubble and the werewolf-beefeater into `group` (roadview.js's road
 * group). mats: roadview.js's { ground, bark } (the land's and the stones' materials, with their
 * evening lift). Returns { update(sim, dt, time, outside), meshes, rig }.
 */
export function createRoadCreature(group, mats = {}) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const quiet = (m) => { m.castShadow = false; m.receiveShadow = false; return m; };

  // the backdrop rock up the bank (the close-up's contrast): one closed solid, one draw, the stones' own material
  const backdrop = quiet(new THREE.Mesh(backdropGeometry(), mats.bark || mat));
  backdrop.name = 'road:backdrop';
  backdrop.visible = false;
  group.add(backdrop);

  const stone = quiet(new THREE.Mesh(smallBoulderGeometry(), mat));
  stone.name = 'road:boulder2';
  stone.visible = false;
  group.add(stone);

  // the rubble where the boulder came down
  const rubble = quiet(new THREE.InstancedMesh(S.tint(new THREE.DodecahedronGeometry(1, 0).deleteAttribute('uv'), 0x655f57, 0.3, 9), mats.bark || mat, RUBBLE.length));
  rubble.name = 'road:rubble';
  rubble.visible = false;
  rubble.frustumCulled = false;
  group.add(rubble);

  // the werewolf-beefeater
  const furMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0, side: THREE.DoubleSide });
  const furLight = lifted(furMat, 'road-werewolf-skinned-lift'); // its own program key: the skinned program differs
  const rig = new THREE.Group();
  rig.name = 'road:werewolf';
  rig.visible = false;
  rig.rotation.order = 'YXZ'; // its heading only: the lean, the bob and the back are in the bones
  rig.scale.setScalar(SIZE);
  // body and limbs: one skinned mesh on the 22 bones (one draw call; there were two)
  const body = quiet(new THREE.SkinnedMesh(bodyGeometry(), furMat));
  body.name = 'road:werewolf-body';
  body.frustumCulled = false; // its bounds do not follow the bones; the rig is small and brief
  const bones = BONES.map((b) => { const o = new THREE.Bone(); o.name = 'werewolf:' + b.name; o.rotation.order = 'YXZ'; return o; });
  BONES.forEach((b, i) => {
    const p = b.parent >= 0 ? BONES[b.parent].at : [0, 0, 0];
    bones[i].position.set(b.at[0] - p[0], b.at[1] - p[1], b.at[2] - p[2]);
    (b.parent >= 0 ? bones[b.parent] : body).add(bones[i]);
  });
  // the eyes: unlit and out of the tone mapping, so they glow faintly in the dusk (the critic); on
  // the head bone, offset back to the body frame so the blink is exactly today's
  const eyes = quiet(new THREE.Mesh(headEyes(), new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false })));
  const HEAD = BONES.find((b) => b.name === 'head').at;
  const head = bones[BONES.findIndex((b) => b.name === 'head')];
  head.add(eyes);
  eyes.position.set(-HEAD[0], -HEAD[1], -HEAD[2]);
  rig.add(body);
  rig.updateMatrixWorld(true);
  body.bind(new THREE.Skeleton(bones), body.matrixWorld);
  group.add(rig);
  const pose = {}; // gaitAt's output, reused every frame
  const gait = { pose: 'stand', s: 0, breathe: 0, turn: 0, dir: BOULDER_DIR };

  const _b = {};
  const _l = {};
  const cut = {}; // cutawayAt's output, reused every frame
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();

  /** The rubble `T` seconds into the film (Infinity: at rest), about where the boulder bounded at crossX. */
  function placeRubble(crossX, T) {
    const L = boulderAt(BOULDER_THUD, crossX, _l);
    for (let i = 0; i < RUBBLE.length; i++) {
      const R = RUBBLE[i];
      const k = Math.min(1, Math.max(0, (T - R.delay) / R.dur));
      const e = k * (2 - k); // eased in: quick, then coming to rest
      const x = L.x + BOULDER_DIR * (R.along + R.roll[0] * (1 - e));
      const z = L.z + R.across + R.roll[1] * (1 - e);
      const hop = 0.25 * Math.abs(Math.sin(k * 9 + i)) * (1 - k) * (1 - k);
      const spin = (1 - e) * 6 + i;
      _m.compose(_p.set(x, hillAt(x, z) + R.r * 0.55 + hop, z), _q.setFromEuler(_e.set(spin, i * 1.3, spin * 0.5)), _s.set(R.r, R.r * 0.7, R.r));
      rubble.setMatrixAt(i, _m);
    }
    rubble.instanceMatrix.needsUpdate = true;
  }

  let rubbleK = -2; let rubbleX = null; // where the rubble was last placed
  /** Once a frame. sim: the castle run (null when none plays); outside: the outside is on screen. */
  function update(sim, dt, time, outside) {
    const road = sim && sim.waves ? sim.waves.road : null;
    const sc = sim && sim.waves && sim.waves.scene && sim.waves.scene.kind === 'cutaway' ? sim.waves.scene : null;

    // ---- the second boulder: with the large one, a beat behind it ----
    backdrop.visible = !!outside; // part of the bank, there for good
    const b = road && road.boulder;
    stone.visible = !!b && b.state === 'falling' && !!outside;
    if (stone.visible) {
      boulderSmallAt(b.t, b.x, _b);
      stone.position.set(_b.x, _b.y, _b.z);
      stone.rotation.set(_b.spin, _b.spin * 0.3, 0);
    }

    // ---- the cutaway ----
    if (sc) cutawayAt(sc.t, sc, cut);
    // the rubble: settling in the dust beat, then lying where it came to rest for good
    const landed = !!road && !!b && b.x != null && road.cutaway && road.cutaway.state !== 'ready' && road.cutaway.state !== 'due';
    rubble.visible = landed && !!outside;
    if (rubble.visible) {
      const k = sc && cut.rubbleT < 4 ? cut.rubbleT : Infinity;
      if (k !== rubbleK || b.x !== rubbleX) { placeRubble(b.x, k); rubbleK = k; rubbleX = b.x; } // at rest: placed once
    }

    rig.visible = !!sc && !!outside && cut.creature.where !== 'gone';
    // the warm light on the creature: none on the road beat, full on the close-up, some on the run
    furLight.uLift.value.copy(WARM_LIFT).multiplyScalar(0.05 * (sc ? cut.light : 0));
    furLight.uRim.value.copy(WARM_RIM).multiplyScalar(0.06 * (sc ? cut.light : 0));
    if (!rig.visible) return;
    const cr = cut.creature;
    if (cr.where === 'bank') {
      // standing on the bank where the boulder let go, hunched, breathing, looking down at the road;
      // the breath is in the back and the shoulders now (the bones), the head held still to be read
      rig.position.set(cr.x, hillAt(cr.x, cr.z), cr.z);
      // a slow blink: the lids close over the yellow (the eyes squash about their own line)
      const open = 1 - 0.92 * cr.blink;
      eyes.scale.y = open;
      eyes.position.y = -HEAD[1] + EYE_Y * (1 - open);
    } else if (cr.where === 'away') {
      // the away shot: off the bank and up the switchback. cr.y is the road's own height (pure
      // logic, a true plane on leg 3), never the hill's: the drawn road sits 0.04 m under it
      rig.position.set(cr.x, cr.y - 0.04, cr.z);
      eyes.scale.y = 1; eyes.position.y = -HEAD[1];
    } else {
      // the lope over the drawbridge and the forecourt: its lean, bob and back are the gait's
      rig.position.set(cr.x, cr.y, cr.z);
      eyes.scale.y = 1; eyes.position.y = -HEAD[1];
    }
    rig.rotation.set(0, cr.heading, 0);
    gait.pose = cr.pose === 'run' ? 'run' : 'stand';
    gait.s = (cr.stride * STRIDE) / (2 * Math.PI); // the phase is distance: metres run
    gait.breathe = cr.breathe; gait.turn = cr.turn || 0; gait.dir = cr.dir || BOULDER_DIR;
    gait.slope = cr.slope || 0; // the ground's rise along his heading (the away shot's road; 0 elsewhere)
    gaitAt(gait, pose);
    const R = pose.rot;
    for (let i = 0; i < bones.length; i++) bones[i].rotation.set(R[i * 3], R[i * 3 + 1], R[i * 3 + 2], 'YXZ');
    bones[0].position.set(pose.root[0], pose.root[1], pose.root[2]);
  }

  return { update, meshes: [stone, body, eyes, rubble, backdrop], rig, bones };
}
