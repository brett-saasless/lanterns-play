// sea-2 R13 (02-design.md, Components, wave 3), carved by sea-3 wave 3 (docs/features/sea-3-hifi-art/02-design.md, Components
// wave 3, "The ship and the tavern", "The gangway is a gangplank"; R10): the Pequod, drawn inside the colliders the logic
// already has (dockmap.js DECK, GANGWAY, dockEdges, dockProps). An old, dark Nantucket whaler of the 1850s: lapped strakes
// from the waterline to a whalebone rail, a fine bow tapering to a raked stem, a sheer, wales, channels with deadeyes, one mast with its top and
// the lookouts' masthead hoops, three yards with sewn sails, a caulked deck, the brick try-works with its two iron pots,
// the binnacle (brass over a panelled cabinet, the one cold light above water), the doubloon nailed to the mast. The
// gangway is cut OUT of the hull and deck and drawn on the logic's own stair (dockart.js rampHeightAt) as a gangplank, so
// the floor the warden walks is the floor he sees. Awe and foreboding: no polish, no bunting, one mast (the logic holds
// colliders for one).
// Motion, all from the sim's clocks: each sail falls 1.5 s (smooth), starting at 1.0, 2.5 and 4.0 s of the 9 s cast-off;
// the coin warms over the glass's 0.6 s hold; the low sun's extra strength rises over the same hold, only through
// sunGainAt (reduced flash caps it at half). Nothing else moves: no flap, no sway; the reef points and blocks are still.
// About 14 draws from the quay and 23 on deck (8 more in the sun's shadow pass).

import * as THREE from 'three';
import { DECK, DECK_Y, GANGWAY, PLACES, dockProps } from '../logic/dockmap.js';
import { SAILS, sailDrop, coinHoldK, sunGainAt, SUN_RISE, COIN_GLOW, rampHeightAt, ATMO, lodBand, shipSection } from './dockart.js';
import { TILE, mergeGeo, slab, strand, planking, chamfer, moulding, lapped } from './engraving.js';
import { sectionGeometry, lodFade, ownClone, createLod, paint, mergePainted, meanTone } from './distance.js';

const OIL_AMBER = 0xe8a040;
const ARC_WHITE = 0xcfe9ff;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

const X0 = DECK.rect.minX; const X1 = DECK.rect.maxX; const Z0 = DECK.rect.minZ; const Z1 = DECK.rect.maxZ; // 4, 14, -30, 0
const GX0 = GANGWAY.rect.minX; const GX1 = GANGWAY.rect.maxX; const GZ0 = GANGWAY.rect.minZ; const GZ1 = GANGWAY.rect.maxZ; // 4, 6, -6, 0
const HULL_OUT = 0.4; // the collider's own plating, outside the deck's rect (dockEdges)
const BULWARK = 1.05; // metres above the deck
const MAST = PLACES.mast;

/** A plain tiled box, marked as flat (dock.js's R25 read counts what is slab and what is cut). */
function box(kind, x0, x1, y0, y1, z0, z1) { const g = slab(kind, x0, x1, y0, y1, z0, z1); g.userData.flat = true; return g; }

// ---- sea-3 wave 2, on the owner's word (docs/features/sea-3-hifi-art/02-design.md, "The gangway is a gangplank") ------
// The way aboard is a gangplank a crew ran out that morning, not a stair in a housing: boards laid lengthwise on two
// chamfered stringers with real gaps between them, sixteen thin cleats nailed across for the feet (one at each of the
// logic's treads, nothing with a riser), turned stanchions with a tarred manrope swagged through them, two iron hooks
// over the deck's edge at the head, an iron-shod toe on the quay, lashings to ringbolts at the foot and a sling to the
// bulwark. No wall: air and water show under it from the quay and from the pier, and the ship's side stands behind.
// The logic is not touched: the walking surface is still drawn on rampHeightAt over GANGWAY's own strip (x 4 to 6,
// z -6 to 0), and every collider stays where it is (the west edge is the seaward manrope and the drop, the east the
// ship's side and the inboard manrope). It does not move.
const G_RISE = () => rampHeightAt(GZ0) - rampHeightAt(GZ1);
const G_ANG = () => Math.atan2(G_RISE(), GZ1 - GZ0); // about 28 degrees, the logic's own slope
const G_LEN = () => Math.hypot(GZ1 - GZ0, G_RISE());
const G_STRINGER = [GX0 + 0.3, GX1 - 0.3]; // the two stringers' centre lines
const G_POST_X = [GX0 + 0.07, GX1 - 0.07]; // the stanchions stand at the plank's two edges
/** Where the stanchions stand along the plank (world z): four a side on the desktop tier, three on the phone tier. */
export function gangwayPosts(phone) { return phone ? [-0.7, -3.0, -5.3] : [-0.6, -2.2, -3.8, -5.4]; }
const G_POST_H = 1.05;
/** Lays a flat piece (built with the plank's foot at the origin, running toward -z) onto the logic's slope. */
const onSlope = (g) => { g.rotateX(G_ANG()); g.translate(0, rampHeightAt(GZ1), GZ1); return g; };

/** The gangplank's boards: `planking` laid lengthwise up the slope, 60 mm thick, their gaps real holes (no backing plane). */
function gangBoards(phone) {
  const pk = planking({ x0: GX0 + 0.02, x1: GX1 - 0.02, z0: -G_LEN(), z1: 0, y: 0, board: 0.2, gap: phone ? 0.016 : 0.012, thick: 0.06, run: 'z', pairs: phone, seed: 17, backing: false, lengths: [3.0, 4.6] });
  return onSlope(pk.geo);
}
/** Stringers, cleats, stanchions, hooks and the toe: the gangplank's timber and iron. */
function gangTimber(phone) {
  const T = []; const L = G_LEN(); const cos = Math.cos(G_ANG());
  for (const x of G_STRINGER) T.push(onSlope(chamfer('timber', x - 0.05, x + 0.05, -0.28, -0.06, -L, -0.02, 0.014)));
  // cleats, not treads: 40 by 25 mm strips nailed across the boards, 0.15 m of bare board at each side
  for (let i = 0; i < GANGWAY.treads; i++) {
    const z = GZ1 - (i + 0.5) * ((GZ1 - GZ0) / GANGWAY.treads);
    T.push(onSlope(chamfer('timber', GX0 + 0.15, GX1 - 0.15, 0, 0.025, (z - GZ1) / cos - 0.02, (z - GZ1) / cos + 0.02, 0.006)));
  }
  // turned stanchions, stepped on the stringers' outer faces and standing plumb
  for (const x of G_POST_X) for (const z of gangwayPosts(phone)) {
    const y = rampHeightAt(z);
    const post = new THREE.LatheGeometry([[0.034, -0.3], [0.036, 0.0], [0.03, 0.08], [0.036, 0.16], [0.026, 0.5], [0.03, 0.9], [0.042, 0.94], [0.03, 0.99], [0.044, 1.03], [0.0, G_POST_H]].map(([r, h]) => new THREE.Vector2(r, h)), 8);
    const uv = post.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.3, uv.getY(k) * (1.35 / TILE.timber));
    post.translate(x, y, z); T.push(post);
  }
  // rigged, not built: two iron hooks over the deck's edge at the head, and an iron-shod toe lying 0.3 m onto the quay
  for (const x of G_STRINGER) { T.push(box('timber', x - 0.03, x + 0.03, DECK_Y - 0.004, DECK_Y + 0.014, GZ0 - 0.16, GZ0 + 0.04)); T.push(box('timber', x - 0.03, x + 0.03, DECK_Y - 0.14, DECK_Y + 0.014, GZ0 - 0.18, GZ0 - 0.16)); }
  T.push(box('timber', GX0 + 0.02, GX1 - 0.02, 0, 0.012, GZ1, GZ1 + 0.3));
  // the turned post that ends the west bulwark's rail cap, and the corner post of the stern deck's bulwark
  for (const x of [X0 - HULL_OUT / 2 + 0.02, GX1 + HULL_OUT / 2]) T.push(box('timber', x - 0.07, x + 0.07, DECK_Y, DECK_Y + BULWARK + 0.3, GZ0 - 0.07, GZ0 + 0.07));
  // what a ship has where the stair's wall was: a level bulwark along the stern deck's edge, on the collider's own line
  T.push(box('timber', GX1, GX1 + HULL_OUT, DECK_Y, DECK_Y + BULWARK, GZ0 + 0.07, GZ1 - 0.45));
  return T;
}
const ropeTop = (z) => rampHeightAt(z) + G_POST_H - 0.08;
/** One manrope's run down the side at `x`, as short straight pieces [a, b]: from the quay through each stanchion's head, sagging between posts, to the bulwark. */
function ropeRun(x, phone) {
  const zs = gangwayPosts(phone); const out = [];
  const pts = [[x, 0.03, GZ1 + 0.42], ...zs.map((z) => [x, ropeTop(z), z]), [x, DECK_Y + BULWARK * 0.72, GZ0 - 0.02]];
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k]; const b = pts[k + 1]; const span = Math.hypot(b[1] - a[1], b[2] - a[2]);
    const sag = k === 0 || k === pts.length - 2 ? 0.02 : Math.max(0.06, Math.min(0.09, span * 0.045)); // 60 to 90 mm between posts
    const N = 3;
    const at = (t) => [a[0], a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < N; i++) out.push([at(i / N), at((i + 1) / N)]);
  }
  return out;
}
// The owner's wave-2 call: the hand-lines must read at least 3 px wide at 667x320 from the quay. Each manrope is a dark
// tarred core (14 mm, 22 mm on the phone tier, as it was) with a lit edge lying on it: a pale, sun-bleached strand in
// the rail's whalebone draw. Seen from the side the two stack, so the line is as wide as both.
const ROPE_EDGE_R = (phone) => (phone ? 0.038 : 0.012);
const ROPE_EDGE_UP = (phone) => (phone ? 0.059 : 0.024);
/** The manrope's drawn width across its run, metres: the core's radius, the lit edge standing on it, and the edge's own radius. */
function ropeWidth(phone) { return (phone ? 0.022 : 0.014) * 1 + ROPE_EDGE_UP(phone) * Math.cos(G_ANG()) + ROPE_EDGE_R(phone); }
/** The lit edge of both manropes (bone). */
function gangRopeEdge(phone) {
  const B = []; const up = ROPE_EDGE_UP(phone);
  for (const x of G_POST_X) for (const [a, b] of ropeRun(x, phone)) B.push(strand('bone', [a[0], a[1] + up, a[2]], [b[0], b[1] + up, b[2]], ROPE_EDGE_R(phone), 4));
  return B;
}
/** The manropes (one a side, swagged through the stanchions), their turns at head and foot, the foot's lashings and the sling. */
function gangRope(phone) {
  const R = []; const r = phone ? 0.022 : 0.014; const zs = gangwayPosts(phone);
  const top = ropeTop;
  for (const x of G_POST_X) {
    for (const [a, b] of ropeRun(x, phone)) R.push(strand('tarredRope', a, b, r, phone ? 4 : 5));
    // made off with three turns at the head and the foot
    for (const z of [zs[0], zs[zs.length - 1]]) for (let i = 0; i < 3; i++) { const t = new THREE.TorusGeometry(0.034 + r, r * 0.8, 4, phone ? 6 : 8); t.rotateX(Math.PI / 2); t.translate(x, top(z) - 0.03 - i * r * 1.7, z); R.push(t); }
    // the foot's lashing, from the stringer to a ringbolt set flush in the quay
    const sx = x < (GX0 + GX1) / 2 ? G_STRINGER[0] : G_STRINGER[1];
    R.push(strand('tarredRope', [sx, rampHeightAt(-0.5) - 0.12, -0.5], [x + (x < 5 ? -0.25 : 0.25), 0.015, GZ1 + 0.55], r * 0.8, 4));
  }
  // one sling, from the seaward stringer at mid-span up to the bulwark's end post
  R.push(strand('tarredRope', [G_STRINGER[0] - 0.05, rampHeightAt(-3.2) - 0.1, -3.2], [X0 - HULL_OUT / 2 + 0.02, DECK_Y + BULWARK + 0.05, GZ0], r * 0.9, 4));
  return R;
}

// ---- sea-3 wave 3 (docs/features/sea-3-hifi-art/02-design.md, Components wave 3; "The ship and the tavern"; R10) ----
// The ship is drawn in two groups. Outboard and aloft: lofted strakes from the waterline to the rail (the fix round's
// curved hull: a fine entrance and raked stem forward of the logic's box, over water where nobody walks), the wales, the
// channels with their deadeyes and chainplates, bulwarks and the whalebone rail on the sheer, the mast with its top,
// bands and the two masthead hoops a whaler's lookouts stand in, yards, blocks, braces, the sewn sails, lanterns.
// On deck (`pequod:on-deck`): the caulked boards, the try-works, the binnacle, the doubloon, the fife rail and its bone
// belaying pins, the bulwark's inboard stanchions, the forecastle. Both are always drawn: wave 3 hid the second from the
// quay to fit the old cap, and the owner raised the quay's cap in the fix round so nothing pops in on the gangplank.

const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const flatOf = (list) => list.reduce((n, g) => n + (g.userData && g.userData.flat ? tris(g) : 0), 0);
const TOP = DECK_Y + BULWARK; // the rail's underside amidships
const HULL_Y0 = -0.6;
const WX = X0 - HULL_OUT; const EX = X1 + HULL_OUT; const BOW_Z = Z0 - HULL_OUT; // the logic's box: its outer faces
const MID_X = (WX + EX) / 2; const HALF = (EX - WX) / 2;
const flatSection = (y1) => [[0, HULL_Y0], [0, y1]];

// ---- sea-3 wave 3, the fix round (the owner's send-back: "the bow ... is too boxy and cubical ... the hull ... doesnt
// have the smooth curves a sailing ship usually has") --------------------------------------------------------------
// The logic's box (x 3.6 to 14.4, z -30.4 to 0) and its deck are not touched; only what is drawn changes. The hull is
// one fair surface, read from pure functions (no clock, no random number):
//   - plan: the rail stays on the box's sides, then sweeps in over an 11 m entrance forward of the box (over water) to
//     a stem 0.1 m either side of the centre line. Below the rail the entrance starts further aft (the bow flares), so
//     the waterline comes to a point too, and finer than the rail. The stem rakes forward 1.3 m from keel to head.
//   - section: in from the box at the waterline, round through the bilge, fullest at the wale, turning in to the rail
//     (tumblehome). At and above the deck it is on or just outside the box's side.
//   - sheer: rail and strakes rise from the mast toward both ends, 0.9 m at the stem and 0.32 m at the taffrail.
//   - stern: a square transom, raked and crowned, the east quarter rounded into it (the west one is the gangway's port).
// The strakes are lofted over that surface and shaded with its own normals, so the side lights as a curve.
export const HULL = Object.freeze({
  entrance: 11, stemRake: 1.3, stemHalf: 0.1, bowEnd: 0.85, flare: 12,
  sheerBow: 0.9, sheerStern: 0.32, quarter: 1.1, transomRake: 0.3, transomCrown: 0.15,
  // how far the side stands out from the box's side, at nine even heights from the keel line (-0.6 m) to the rail
  section: Object.freeze([-1.7, -0.55, -0.12, 0.08, 0.14, 0.13, 0.09, 0.04, 0]),
  strakes: Object.freeze({ desktop: 20, phone: 11 }),
  tris: Object.freeze({ desktop: 6400, phone: 2700 }), // the hull's own ceiling (strakes, wales, transom, stem): hullPlan() must stay under it
});
const STEM_Z = BOW_Z - HULL.entrance; // the stem head, forward of the box
/** The sheer: how far the rail stands above its height at the mast, at z (metres). */
export function sheerAt(z) {
  const m = MAST.z;
  if (z >= m) { const k = Math.min(1, (z - m) / (Z1 - m)); return HULL.sheerStern * k * k; }
  const k = Math.min(1, (m - z) / (m - STEM_Z)); return HULL.sheerBow * k * k;
}
const railY = (z) => TOP + sheerAt(z);
/** The forecastle deck's height at z: a metre above the main deck at its break, rising a little with the sheer. */
const fcY = (z) => DECK_Y + 1.0 + (sheerAt(z) - sheerAt(BOW_Z)) * 0.7;
/** The section's offset from the box's side at height fraction t (0 keel line, 1 rail): a smooth curve through HULL.section. */
function sectionOff(t) {
  const P = HULL.section; const n = P.length - 1; const f = Math.max(0, Math.min(1, t)) * n; const i = Math.min(n - 1, Math.floor(f)); const u = f - i;
  const p1 = P[i]; const p2 = P[i + 1]; const p0 = i > 0 ? P[i - 1] : 2 * p1 - p2; const p3 = i + 2 <= n ? P[i + 2] : 2 * p2 - p1;
  return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
}
const stemZAt = (t) => STEM_Z + HULL.stemRake * Math.pow(1 - t, 1.6); // the raked stem: where the hull ends at height fraction t
const entranceStartAt = (t) => BOW_Z + HULL.flare * Math.pow(1 - t, 1.2); // where the side starts to sweep in, at t
const T_XC = (GX1 + MID_X + HALF - HULL.quarter) / 2; const T_HS = (MID_X + HALF - HULL.quarter - GX1) / 2; // the transom's middle and half width at the rail
const transomZ = (x, t) => Z1 - HULL.transomRake * (1 - t) - HULL.transomCrown * ((x - T_XC) / T_HS) ** 2;
const transomEdgeZ = (t) => transomZ(MID_X + HALF + sectionOff(t) - HULL.quarter, t);
/** Half the hull's breadth at z, at height fraction t. */
function hullHalf(z, t) {
  const body = HALF + sectionOff(t);
  const zs = entranceStartAt(t); const ze = stemZAt(t);
  if (z <= ze) return HULL.stemHalf;
  if (z < zs) { const s = (zs - z) / (zs - ze); const a = 3 - HULL.bowEnd; return HULL.stemHalf + (body - HULL.stemHalf) * (1 - a * s * s + (a - 1) * s * s * s); }
  const zq = transomEdgeZ(t) - HULL.quarter;
  if (z > zq) { const d = Math.min(HULL.quarter, z - zq); return body - HULL.quarter + Math.sqrt(HULL.quarter * HULL.quarter - d * d); }
  return body;
}
/** Half the drawn hull's breadth (metres from the centre line) at z, at height y (the rail's own height by default). */
export function hullHalfBreadthAt(z, y = null) {
  const top = railY(z);
  return hullHalf(z, y == null ? 1 : clamp01((y - HULL_Y0) / (top - HULL_Y0)));
}
/** The hull's outer face at height y abreast z, on the west (-1) or east (1) side. */
const sideX = (side, y, z) => MID_X + side * hullHalfBreadthAt(z, y);
/** Where the hull's stations stand along a side, stern to stem: each gives its z at height fraction t. */
function sideStations(side, phone) {
  const out = []; const q = HULL.quarter;
  if (side > 0) { const nq = phone ? 3 : 5; for (let k = 0; k <= nq; k++) { const a = (Math.PI / 2) * (1 - k / nq); out.push((t) => transomEdgeZ(t) - q + q * Math.sin(a)); } }
  const body = phone ? [-10, -14, -18.5, -22.5, -26.5, BOW_Z] : [-9, -12, -15, -18, -20.5, -23, -25.5, -28, BOW_Z];
  for (const z of [...(side > 0 ? (phone ? [-4.5] : [-3.5, -6]) : [GZ0]), ...body]) out.push(() => z);
  const ne = phone ? 7 : 12; for (let k = 1; k <= ne; k++) out.push((t) => BOW_Z + (stemZAt(t) - BOW_Z) * (k / ne));
  return out;
}
/** The strakes' edges as height fractions, from just under the water (0.15 m down: the sea stands at -0.08 m) in even strakes to the rail. Nothing is drawn below that: nobody sees it (the fix round's trade). */
function strakeRows(n) { const t0 = (-0.15 - HULL_Y0) / (TOP - HULL_Y0); const r = []; for (let s = 0; s <= n; s++) r.push(t0 + (1 - t0) * (s / n)); return r; }
const TRANSOM_COLS = (phone) => (phone ? 3 : 5);
// The gangway's port is cut square out of the west quarter (the logic's own strip), but the corner where its face meets
// the transom is turned on a 0.6 m round, so no box corner stands at the stern from the quay.
const PORT_R = 0.6; const PORT_ARC = (phone) => (phone ? 2 : 3);
const PORT_END = Z1 - HULL.transomRake - HULL.transomCrown - PORT_R; // where the slot's flat face stops and the round begins
/** The transom's columns, west to east: each gives [x, z] at height fraction t (the port's round first, then the transom itself). */
function transomCols(phone) {
  const out = [() => [GX1, PORT_END]]; const na = PORT_ARC(phone); const nt = TRANSOM_COLS(phone);
  const zw = (t) => transomZ(GX1 + PORT_R, t);
  for (let k = 0; k < na; k++) { const a = (Math.PI / 2) * (k / na); out.push((t) => [GX1 + PORT_R * (1 - Math.cos(a)), zw(t) - PORT_R + PORT_R * Math.sin(a)]); }
  for (let k = 0; k <= nt; k++) out.push((t) => { const x = GX1 + PORT_R + (MID_X + HALF + sectionOff(t) - HULL.quarter - GX1 - PORT_R) * (k / nt); return [x, transomZ(x, t)]; });
  return out;
}
/** Where probe() reads the rail's half-breadth: the taffrail, the gangway's port, the mast, the box's forward end, then down the entrance to the stem. */
export const HULL_STATIONS = Object.freeze([Z1, GZ0, MAST.z, -24, BOW_Z, BOW_Z - 2.75, BOW_Z - 5.5, BOW_Z - 8.25, BOW_Z - 10, STEM_Z]);
/** The hull's count before it is built: stations, strakes and triangles (the pass checks the built hull against this). */
export function hullPlan(phone) {
  const n = HULL.strakes[phone ? 'phone' : 'desktop'];
  const west = sideStations(-1, phone).length - 1; const east = sideStations(1, phone).length - 1;
  const loft = (spans) => spans * (4 * n - 2);
  const wale = (west + east) * 6; const stem = 7 * 6 + 2; const port = n * 2;
  return { strakes: n, spansWest: west, spansEast: east, tris: loft(west) + loft(east) + loft(transomCols(phone).length - 1) + wale + stem + port };
}

/** Triangles gathered with their own normals (a fair surface keeps its shading across faces). */
function shell() {
  const pos = []; const nor = []; const uv = []; const idx = [];
  const v = (p, n, u = 0, w = 0) => { pos.push(p[0], p[1], p[2]); nor.push(n[0], n[1], n[2]); uv.push(u, w); return pos.length / 3 - 1; };
  const tri = (a, b, c) => { // wound to face the way a's normal points
    const ux = pos[b * 3] - pos[a * 3]; const uy = pos[b * 3 + 1] - pos[a * 3 + 1]; const uz = pos[b * 3 + 2] - pos[a * 3 + 2];
    const wx = pos[c * 3] - pos[a * 3]; const wy = pos[c * 3 + 1] - pos[a * 3 + 1]; const wz = pos[c * 3 + 2] - pos[a * 3 + 2];
    const d = (uy * wz - uz * wy) * nor[a * 3] + (uz * wx - ux * wz) * nor[a * 3 + 1] + (ux * wy - uy * wx) * nor[a * 3 + 2];
    if (d < 0) idx.push(a, c, b); else idx.push(a, b, c);
  };
  const S = {
    v, tri, quad(a, b, c, d) { tri(a, b, c); tri(a, c, d); },
    /** A band between two lines of points A and B, shaded by N (one normal, or one a station); uv runs along A. */
    ribbon(A, B, N, tile = 1) {
      let u = 0; let pa = -1; let pb = -1;
      for (let k = 0; k < A.length; k++) {
        if (k) u += Math.hypot(A[k][0] - A[k - 1][0], A[k][1] - A[k - 1][1], A[k][2] - A[k - 1][2]);
        const n = typeof N[0] === 'number' ? N : N[k];
        const a = v(A[k], n, u / tile, 0); const b = v(B[k], n, u / tile, Math.hypot(B[k][0] - A[k][0], B[k][1] - A[k][1], B[k][2] - A[k][2]) / tile);
        if (k) S.quad(pa, a, b, pb);
        pa = a; pb = b;
      }
    },
    geo() {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx); return g;
    },
  };
  return S;
}
const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const lift = (p, n, k) => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];

/**
 * Strakes lofted over a fair surface: point(i, t) is the surface at station i and height fraction t, `rows` the strakes'
 * edges. Each strake stands `lap` proud of the one below at its lower
 * edge with its edge face turned down, as engraving.js `lapped` cuts them, but every face is shaded with the surface's
 * own normal, so the hull's curve reads as a curve. ref(p) is a rough outward direction (it only picks the side).
 */
function strakeLoft(S, cols, rows, point, ref, lap = 0.045) {
  const n = rows.length - 1; const T = TILE.plank;
  const G = []; for (let i = 0; i < cols; i++) G.push(rows.map((t) => point(i, t)));
  const N = G.map((row, i) => row.map((p, j) => {
    const a = G[Math.min(cols - 1, i + 1)][j]; const b = G[Math.max(0, i - 1)][j]; const c = row[Math.min(n, j + 1)]; const d = row[Math.max(0, j - 1)];
    const ax = a[0] - b[0]; const ay = a[1] - b[1]; const az = a[2] - b[2]; const cx = c[0] - d[0]; const cy = c[1] - d[1]; const cz = c[2] - d[2];
    let m = [ay * cz - az * cy, az * cx - ax * cz, ax * cy - ay * cx]; const r = ref(p);
    if (Math.hypot(m[0], m[1], m[2]) < 1e-9) m = r;
    if (m[0] * r[0] + m[1] * r[1] + m[2] * r[2] < 0) m = [-m[0], -m[1], -m[2]];
    return unit(m[0], m[1], m[2]);
  }));
  const U = [0]; for (let i = 1; i < cols; i++) U.push(U[i - 1] + Math.hypot(G[i][n][0] - G[i - 1][n][0], G[i][n][1] - G[i - 1][n][1], G[i][n][2] - G[i - 1][n][2]));
  for (let s = 0; s < n; s++) {
    let pl = -1; let pu = -1; let pa = -1; let pb = -1;
    for (let i = 0; i < cols; i++) {
      const lo = lift(G[i][s], N[i][s], s ? lap : lap * 0.15); const hi = lift(G[i][s + 1], N[i][s + 1], lap * 0.15);
      const l = S.v(lo, N[i][s], U[i] / T, lo[1] / T); const u = S.v(hi, N[i][s + 1], U[i] / T, hi[1] / T);
      if (i) S.quad(pl, l, u, pu);
      pl = l; pu = u;
      if (!s) continue;
      const dn = unit(N[i][s][0] * 0.35, -1, N[i][s][2] * 0.35); // the strake's edge, turned down
      const a = S.v(lo, dn, U[i] / T, lo[1] / T); const b = S.v(lift(G[i][s], N[i][s], lap * 0.15), dn, U[i] / T, (lo[1] - lap) / T);
      if (i) S.quad(pa, a, b, pb);
      pa = a; pb = b;
    }
  }
}
/** A side's surface point at station functions `st`. */
const sidePoint = (side, st) => (i, t) => { const z = st[i](t); return [MID_X + side * hullHalf(z, t), HULL_Y0 + t * (railY(z) - HULL_Y0), z]; };
const sideRef = (side) => (p) => [side, 0, p[2] > -3 ? 0.6 : 0];
const WALE_T = [(1.72 - HULL_Y0) / (TOP - HULL_Y0), (1.94 - HULL_Y0) / (TOP - HULL_Y0)];
/** The plan's outward direction at each of a line of points (level; `side` picks which way is out). */
function planNormals(P, side) {
  return P.map((p, k) => { const a = P[Math.min(P.length - 1, k + 1)]; const b = P[Math.max(0, k - 1)]; let n = unit(a[2] - b[2], 0, -(a[0] - b[0])); if (n[0] * side + n[2] * (p[2] > -3 ? 0.6 : 0) < 0) n = [-n[0], 0, -n[2]]; return n; });
}

/** One flat run of lapped strakes from p to q ([x, z] each), its outward normal `o` [x, z] given (the gangway slot's face looks inward to the plank). */
function strakeFace(p, q, o, section, strakes, lap = 0.045) {
  const along = (o[1]) * (q[0] - p[0]) + (-o[0]) * (q[1] - p[1]); // the run must go the way (up x out) points
  const [a, b] = along >= 0 ? [p, q] : [q, p];
  return lapped({ profile: section, strakes, lap, run: [[a[0], 0, a[1]], [b[0], 0, b[1]]], out: [o[0], 0, o[1]], kind: 'plank' });
}

/**
 * The hull's lofted surface in `n` strakes: both sides, the transom, the wales (left out of the far version), the stem
 * and the return under the gangway's port. The near hull lofts the tier's own strakes; the far version (the atmosphere
 * round) lofts the same fair surface in a few broad ones, so its outline is the near hull's.
 */
function hullLoft(phone, n, wales = true, lap = 0.045) {
  const rows = strakeRows(n);
  const S = shell();
  for (const side of [-1, 1]) {
    const st = sideStations(side, phone); const P = sidePoint(side, st);
    if (side < 0) strakeLoft(S, st.length, rows, P, sideRef(side), lap);
    else { // the east side and the transom are one surface, round the quarter (the transom's last column is the side's first)
      const tc = transomCols(phone); const cols = [...tc, ...st.slice(1).map((f) => (t) => { const z = f(t); return [MID_X + hullHalf(z, t), z]; })];
      strakeLoft(S, cols.length, rows, (k, t) => { const [x, z] = cols[k](t); return [x, HULL_Y0 + t * (railY(z) - HULL_Y0), z]; }, (p) => (p[0] < GX1 + PORT_R ? [-0.8, 0, 1] : p[2] < -3 ? [1, 0, 0] : [0.3, 0, 1]), lap);
    }
    if (!wales) continue;
    // the wale: one heavier strake a side, standing proud at the turn of the hull and following its curve and its sheer
    const mid = st.map((_, i) => P(i, (WALE_T[0] + WALE_T[1]) / 2)); const Nw = planNormals(mid, side);
    const a = st.map((_, i) => P(i, WALE_T[0] - 0.012)); const b = st.map((_, i) => lift(P(i, WALE_T[0]), Nw[i], 0.11)); const c = st.map((_, i) => lift(P(i, WALE_T[1]), Nw[i], 0.11)); const d = st.map((_, i) => P(i, WALE_T[1] + 0.012));
    S.ribbon(a, b, Nw.map((q) => unit(q[0] * 0.5, -1, q[2] * 0.5)), TILE.plank); S.ribbon(b, c, Nw, TILE.plank); S.ribbon(c, d, Nw.map((q) => unit(q[0] * 0.5, 1, q[2] * 0.5)), TILE.plank);
  }
  // (the transom, square as a whaler's was but raked, its foot 0.3 m forward of its head, and crowned in plan, is lofted with the east side above)
  // the stem: a raked post from the keel line to its head above the rail
  const sy = (t) => HULL_Y0 + t * (railY(STEM_Z) - HULL_Y0); const SP = [];
  for (let k = 0; k <= 6; k++) SP.push([MID_X, sy(k / 6), stemZAt(k / 6)]);
  SP.push([MID_X, railY(STEM_Z) + 0.6, STEM_Z]);
  const at = (dx, dz) => SP.map((p) => [p[0] + dx, p[1], p[2] + dz]);
  S.ribbon(at(-0.12, -0.2), at(0.12, -0.2), [0, 0, -1], TILE.plank); S.ribbon(at(-0.12, 0.3), at(-0.12, -0.2), [-1, 0, 0], TILE.plank); S.ribbon(at(0.12, 0.3), at(0.12, -0.2), [1, 0, 0], TILE.plank);
  { const h = SP[SP.length - 1]; S.ribbon([[h[0] - 0.12, h[1], h[2] - 0.2], [h[0] - 0.12, h[1], h[2] + 0.3]], [[h[0] + 0.12, h[1], h[2] - 0.2], [h[0] + 0.12, h[1], h[2] + 0.3]], [0, 1, 0], TILE.plank); }
  // the return under the gangway's port at z -6: from the hull's own section across to the ship's side at x 6 (and, above the deck, the bulwark's end)
  const RA = []; const RB = [];
  for (let j = 0; j <= n; j++) { const t = rows[j]; const y = HULL_Y0 + t * (railY(GZ0) - HULL_Y0); RA.push([MID_X - hullHalf(GZ0, t), y, GZ0]); RB.push([y < DECK_Y ? GX1 : X0 + 0.05, y, GZ0]); }
  S.ribbon(RA, RB, [0, 0, 1], TILE.plank);
  return S.geo();
}

/** The hull: lofted strakes down both sides and across the transom, the wales, the stem, and the gangway's port cut out of the west quarter. */
function plankGeometry(phone) {
  const n = HULL.strakes[phone ? 'phone' : 'desktop'];
  const loft = hullLoft(phone, n);
  const list = [
    loft,
    gangBoards(phone), // sea-3: the gangplank's boards; no wall stands beside them, and the slot's west side is open air
    strakeFace([GX1, GZ0], [GX1, PORT_END], [-1, 0], flatSection(TOP), n, 0.03), // the face the gangway's slot leaves: the ship's side at x 6, as far as the round of the quarter
  ];
  list.hullTris = tris(loft);
  return list;
}

/** The deck's boards, laid fore and aft one by one with pitch between them (the dark under the gaps is the caulking), the gangway's strip left open. */
function deckBoards(phone) {
  const gap = phone ? 0.012 : 0.008; const o = { y: DECK_Y, board: 0.24, gap, thick: 0.04, run: 'z', pairs: phone, lengths: [5, 8.5] };
  const a = planking({ ...o, x0: X0 + 0.06, x1: X1 - 0.06, z0: Z0 + 0.06, z1: GZ0, seed: 31 });
  const b = planking({ ...o, x0: GX1 + HULL_OUT, x1: X1 - 0.06, z0: GZ0, z1: Z1 - 0.46, seed: 33 });
  // the pitch: one dark plane under the whole deck (it also closes the hull's top when the boards are not drawn)
  const pitch = [new THREE.PlaneGeometry(X1 - X0, GZ0 - Z0).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, DECK_Y - 0.03, (Z0 + GZ0) / 2), new THREE.PlaneGeometry(X1 - GX1, GZ1 - GZ0).rotateX(-Math.PI / 2).translate((GX1 + X1) / 2, DECK_Y - 0.03, (GZ0 + GZ1) / 2)];
  for (const g of [a.backing, b.backing]) if (g) g.dispose();
  return { boards: [a.geo, b.geo], pitch };
}

/** The forecastle's stations, from its break to the stem, and half its inner breadth (inside the low bulwark) at each. */
function bowStations(phone) { const ne = phone ? 7 : 12; const zs = [Z0 - 0.1]; for (let k = 1; k <= ne; k++) zs.push(BOW_Z + (STEM_Z - BOW_Z) * (k / ne)); return zs; }
const bowInnerHalf = (z) => Math.max(0.03, hullHalf(Math.min(z, BOW_Z), 1) - 0.2);
/** The forecastle deck: forward of the bulkhead the logic holds, following the bow's taper to the stem (nobody walks there). */
function forecastleDeck(phone) {
  const F = shell(); const zs = bowStations(phone);
  F.ribbon(zs.map((z) => [MID_X - bowInnerHalf(z), fcY(z), z]), zs.map((z) => [MID_X + bowInnerHalf(z), fcY(z), z]), [0, 1, 0], TILE.plank);
  return F.geo();
}

function timberGeometry(phone) {
  const T = [];
  const top = DECK_Y + BULWARK;
  // bulwarks: their inboard faces stand on the collider's own lines and rise with the sheer (the strakes are their outboard faces, the rail their tops)
  const S = shell();
  for (const [x, zA, side] of [[X0 + 0.05, GZ0, -1], [X1 - 0.05, Z1 - 0.45, 1]]) {
    const zs = []; const nb = phone ? 5 : 9; for (let k = 0; k <= nb; k++) zs.push(zA + (Z0 + 0.05 - zA) * (k / nb));
    S.ribbon(zs.map((z) => [x, DECK_Y, z]), zs.map((z) => [x, railY(z), z]), [-side, 0, 0], TILE.timber);
  }
  T.push(S.geo());
  T.push(box('timber', GX1 + 0.03, X1 - 0.05, DECK_Y, railY(Z1 - 0.45), Z1 - 0.45, Z1 - 0.4)); // the stern's, under the taffrail
  // the break of the forecastle, on the line the logic holds across the box's forward end: a panelled bulkhead a metre
  // high with the forecastle deck running forward from its head (the deck's own furniture stands on it: buildPequod)
  T.push(box('timber', X0 + 0.05, X1 - 0.05, DECK_Y, fcY(BOW_Z), Z0 - 0.1, Z0 + 0.05));
  // the knightheads either side of the stem, and a cathead each side of the bow
  const zc = BOW_Z - 3.2;
  for (const side of [-1, 1]) {
    T.push((phone ? slab : chamfer)('timber', MID_X + side * 0.29 - 0.1, MID_X + side * 0.29 + 0.1, railY(STEM_Z) - 0.3, railY(STEM_Z) + 0.5, STEM_Z + 0.12, STEM_Z + 0.5, 0.02));
    const xi = MID_X + side * (hullHalfBreadthAt(zc) - 0.5); const xo = MID_X + side * (hullHalfBreadthAt(zc) + 0.95);
    T.push((phone ? slab : chamfer)('timber', Math.min(xi, xo), Math.max(xi, xo), railY(zc) + 0.14, railY(zc) + 0.36, zc - 0.11, zc + 0.11, 0.02));
  }
  // the gangplank's stringers, cleats, stanchions, hooks and toe, and the stern deck's level bulwark
  T.push(...gangTimber(phone));
  // the gangway head's lamp post, on its seat (x 6.2, z -5), now stepped on that bulwark
  T.push(chamfer('timber', 6.17, 6.23, top, DECK_Y + 1.2 - 0.2, -5.03, -4.97, 0.008));
  // the main mast, tapered, its step (the collider's mastBase) and partners, the doubling's cap
  const mast = new THREE.CylinderGeometry(0.18, 0.3, 12, phone ? 8 : 12);
  const muv = mast.attributes.uv; for (let i = 0; i < muv.count; i++) muv.setXY(i, muv.getX(i) * 1.5, muv.getY(i) * (12 / TILE.timber));
  mast.translate(MAST.x, DECK_Y + 6, MAST.z); T.push(mast);
  const mb = dockProps().find((p) => p.kind === 'mastBase');
  T.push(chamfer('timber', mb.minX, mb.maxX, DECK_Y, DECK_Y + mb.h, mb.minZ, mb.maxZ, 0.03));
  T.push(chamfer('timber', MAST.x - 0.4, MAST.x + 0.4, DECK_Y + mb.h, DECK_Y + mb.h + 0.12, MAST.z - 0.4, MAST.z + 0.4, 0.02));
  T.push(chamfer('timber', MAST.x - 0.24, MAST.x + 0.24, DECK_Y + 11.6, DECK_Y + 12.1, MAST.z - 0.24, MAST.z + 0.24, 0.03));
  // mast furniture: the top on its trestle-trees and cross-trees at the head of the lower mast, and the cross-trees the lookouts stand on
  const topY = DECK_Y + 6.35;
  const plat = new THREE.CylinderGeometry(0.8, 0.74, 0.07, phone ? 8 : 12); plat.scale(1, 1, 0.8); plat.translate(MAST.x, topY + 0.12, MAST.z + 0.08); T.push(plat);
  for (const s of [-1, 1]) T.push(chamfer('timber', MAST.x + s * 0.27 - 0.045, MAST.x + s * 0.27 + 0.045, topY - 0.08, topY + 0.08, MAST.z - 0.62, MAST.z + 0.72, 0.012));
  for (const dz of [-0.36, 0.44]) T.push(chamfer('timber', MAST.x - 0.78, MAST.x + 0.78, topY + 0.0, topY + 0.085, MAST.z + dz - 0.04, MAST.z + dz + 0.04, 0.012));
  for (const dz of [-0.2, 0.2]) T.push(chamfer('timber', MAST.x - 0.62, MAST.x + 0.62, DECK_Y + 11.12, DECK_Y + 11.2, MAST.z + dz - 0.035, MAST.z + dz + 0.035, 0.01));
  // three yards, each fuller at the slings
  for (const [y, len] of YARDS) {
    const yard = new THREE.LatheGeometry([[0.045, -len / 2], [0.085, -len * 0.3], [0.1, 0], [0.085, len * 0.3], [0.045, len / 2]].map(([r, h]) => new THREE.Vector2(r, h)), phone ? 6 : 8); yard.rotateZ(Math.PI / 2);
    const uv = yard.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * (len / TILE.timber));
    yard.translate(MAST.x, DECK_Y + y, MAST.z - 0.34); T.push(yard);
  }
  // the bowsprit: its heel in the bitts on the forecastle, bedded on the stem head between the knightheads, steeved about 14 degrees
  T.push(strand('timber', BOWSPRIT[0], BOWSPRIT[1], 0.15, 8));
  // lamp brackets: the mast's, and the bulwark's
  T.push(box('timber', MAST.x + 0.25, MAST.x + 0.55, DECK_Y + 3.35, DECK_Y + 3.4, MAST.z - 0.03, MAST.z + 0.03));
  T.push(box('timber', 13.42, 13.5, DECK_Y + 1.0, DECK_Y + 1.5, -27.04, -26.96));
  // the channels: a board outboard of the rail each side abreast the mast, where the shrouds come down to their deadeyes
  for (const side of [-1, 1]) { const x = sideX(side, top - 0.17, MAST.z) - side * 0.03; T.push(chamfer('timber', Math.min(x, x + side * (CHANNEL + 0.03)), Math.max(x, x + side * (CHANNEL + 0.03)), top - 0.2, top - 0.14, MAST.z - 2.25, MAST.z + 2.25, 0.012)); }
  // blocks: a shell at each yardarm and three at the masthead (fewer on the phone tier)
  for (const p of blockSeats(phone)) { const b = new THREE.SphereGeometry(0.075, phone ? 5 : 6, phone ? 3 : 4); b.scale(0.62, 1.25, 1); b.translate(p[0], p[1], p[2]); T.push(b); }
  return T;
}

// the yards: [height above the deck, length]; a sail hangs from each, and drops in order (SAILS.start)
const YARDS = Object.freeze([[5.4, 7.8], [8.4, 5.8], [10.9, 4.0]]);
const SAIL = Object.freeze([{ w: 7.4, h: 3.2 }, { w: 5.4, h: 2.6 }, { w: 3.6, h: 1.9 }]);
const CHANNEL = 0.36; // how far a channel stands out from the hull
const SHROUD_Z = [-1.8, -0.6, 0.6, 1.8];
const STEM_HEAD_Y = () => railY(STEM_Z) + 0.6;
// the bowsprit's heel and its outer end: it passes 0.15 m over the stem head
const BOWSPRIT = (() => { const z0 = BOW_Z - 6.1; const y0 = fcY(z0) + 0.3; const k = (STEM_HEAD_Y() + 0.15 - y0) / (z0 - STEM_Z); const z1 = STEM_Z - 6.1; return [[MID_X, y0, z0], [MID_X, y0 + k * (z0 - z1), z1]]; })();
/** Where a block hangs: under each yardarm, and at the masthead. */
function blockSeats(phone) {
  const out = [];
  for (const [y, len] of (phone ? YARDS.slice(0, 2) : YARDS)) for (const s of [-1, 1]) out.push([MAST.x + s * (len / 2 - 0.12), DECK_Y + y - 0.16, MAST.z - 0.34]);
  out.push([MAST.x, DECK_Y + 11.3, MAST.z - 0.3]);
  if (!phone) out.push([MAST.x - 0.2, DECK_Y + 7.0, MAST.z - 0.3], [MAST.x + 0.2, DECK_Y + 9.6, MAST.z - 0.3]);
  return out;
}

/** A four-paned lantern at [x, y, z]: iron base, corner bars, a cap and its ring; the glass inside is returned apart (it is lit). */
function lantern([x, y, z], phone) {
  const iron = []; const b3 = (x0, x1, y0, y1, z0, z1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; };
  iron.push(b3(x - 0.1, x + 0.1, y - 0.17, y - 0.14, z - 0.1, z + 0.1));
  for (const [dx, dz] of (phone ? [[-0.085, -0.085], [0.085, 0.085]] : [[-0.085, -0.085], [0.085, -0.085], [0.085, 0.085], [-0.085, 0.085]])) iron.push(b3(x + dx - 0.009, x + dx + 0.009, y - 0.14, y + 0.13, z + dz - 0.009, z + dz + 0.009));
  const cap = new THREE.ConeGeometry(0.15, 0.1, 4); cap.rotateY(Math.PI / 4); cap.translate(x, y + 0.18, z); iron.push(cap);
  return { iron, glass: b3(x - 0.075, x + 0.075, y - 0.13, y + 0.12, z - 0.075, z + 0.075) };
}
const SHIP_LAMPS = [[6.2, 4.4, -5], [MAST.x + 0.55, DECK_Y + 3.0, MAST.z], [13.45, DECK_Y + 1.5, -27]];

function boneGeometry(phone) {
  // sea-3: a moulded whalebone rail: each cap is chamfered and carries a bead along its outboard edge; the bow's follows the bow
  const top = TOP; const B = [];
  const cap = (x0, x1, z0, z1) => B.push(chamfer('bone', x0, x1, top, top + 0.1, z0, z1, 0.02));
  cap(GX1 - 0.04, GX1 + HULL_OUT + 0.04, GZ0 + 0.07, GZ1 - 0.45);
  // the rail follows the hull: along each side on the sheer, round the east quarter, across the taffrail, and in over the bow to the stem
  const S = shell(); const H = 0.14; const up = (P) => P.map((p) => [p[0], p[1] + H, p[2]]);
  const band = (O, I, side) => {
    const No = planNormals(O, side);
    S.ribbon(up(O), up(I), [0, 1, 0], TILE.bone); S.ribbon(O, up(O), No, TILE.bone); S.ribbon(I, up(I), No.map((q) => [-q[0], 0, -q[2]]), TILE.bone);
  };
  for (const side of [-1, 1]) {
    const O = []; const I = [];
    const put = (z, inBox) => {
      const hb = hullHalf(z, 1); const y = railY(z);
      O.push([MID_X + side * (hb + 0.03), y, z]);
      I.push(inBox ? [MID_X + side * (HALF - 0.49), y, Math.min(z, Z1 - 0.49)] : [MID_X + side * Math.max(0, hb - 0.3), y, z]);
    };
    for (const f of sideStations(side, phone)) { const z = f(1); put(z, z >= BOW_Z); if (z === BOW_Z) put(z, false); }
    band(O, I, side);
    if (side < 0) S.ribbon([O[0], I[0]], up([O[0], I[0]]), [0, 0, 1], TILE.bone); // its end at the gangway's port
  }
  { const tc = transomCols(phone); const na = PORT_ARC(phone); const O = []; const I = [];
    tc.forEach((f, k) => { const [x, z] = f(1); const a = Math.min(1, Math.max(0, (k - 1) / na)) * (Math.PI / 2); const round = k <= na; const y = railY(Math.max(z, Z1 - 0.3));
      O.push(round ? [x - 0.03 * Math.cos(a), y, z + 0.03 * Math.sin(a)] : [x, y, z + 0.03]);
      I.push([round ? GX1 + 0.44 : GX1 + 0.44 + (MID_X + HALF - 0.49 - GX1 - 0.44) * ((k - na - 1) / (tc.length - na - 2)), y, Z1 - 0.49]); });
    S.ribbon(up(O), up(I), [0, 1, 0], TILE.bone); S.ribbon(O, up(O), planNormals(O, -1).map((q, k) => (k <= na ? q : [0, 0, 1])), TILE.bone); S.ribbon(I.slice(na), up(I.slice(na)), [0, 0, -1], TILE.bone); }
  B.push(S.geo());
  B.push(...gangRopeEdge(phone)); // the manropes' lit edge (the owner's wave-2 call)
  // the transom: a whalebone band at the deck's line and a carved arch board under the rail, so the stern is not a blank wall from the quay
  const tLine = (y, in0, lift0) => { const t = (y - HULL_Y0) / (railY(Z1) - HULL_Y0); const xe = MID_X + HALF + sectionOff(t) - HULL.quarter; const P = []; for (let k = 0; k <= 4; k++) { const x = GX1 + in0 + (xe - in0 - GX1 - in0) * (k / 4); P.push([x, y, transomZ(x, t) + lift0]); } return P; };
  B.push(moulding(tLine(DECK_Y - 0.05, 0.3, 0.05), 'bead', { out: [0, 0, 1], kind: 'bone', scale: 1.5 }));
  B.push(moulding(tLine(railY(Z1) - 0.42, 0.6, 0.05), 'ogee', { out: [0, 0, 1], kind: 'bone', scale: 1.6 }));
  return B;
}

/** `strand` with its two ends left open: a rope's end is made off on something, so nobody sees it, and it costs no triangles (the fix round's trade). */
function line(kind, a, b, r = 0.025, sides = 5) {
  const dir = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]); const len = dir.length();
  const g = new THREE.CylinderGeometry(r, r, len, sides, 1, true);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.3, uv.getY(i) * (len / TILE[kind]));
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  g.translate((a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2);
  return g;
}

function ropeGeometry(phone) {
  const R = [];
  const topY = DECK_Y + 11.4; const top = TOP;
  // shrouds: four a side from the masthead out over the rail to the channels, each set up with a pair of deadeyes and
  // a lanyard, an iron chainplate under the channel; ratlines across them
  for (const side of [-1, 1]) {
    const rx = sideX(side, top - 0.17, MAST.z) + side * (CHANNEL - 0.1); // re-seated on the curved side: the channel's outer edge
    const zs = SHROUD_Z.map((o) => MAST.z + o);
    const head = (i) => [MAST.x + side * 0.1, topY, MAST.z + (i - 1.5) * 0.08];
    const foot = (i) => [rx, top + 0.46, zs[i]];
    zs.forEach((z, i) => {
      R.push(line('tarredRope', head(i), foot(i), 0.022));
      for (const y of (phone ? [top + 0.02] : [top + 0.38, top - 0.04])) { const d = new THREE.CylinderGeometry(0.08, 0.08, 0.05, phone ? 6 : 8); d.rotateZ(Math.PI / 2); d.translate(rx, y, z); R.push(d); }
      if (!phone) for (const dz of [-0.03, 0.03]) R.push(line('tarredRope', [rx, top + 0.32, z + dz], [rx, top + 0.02, z + dz], 0.007, 3));
      else R.push(line('tarredRope', [rx, top + 0.46, z], [rx, top + 0.06, z], 0.016, 3));
      R.push(line('tarredRope', [rx, top - 0.2, z], [sideX(side, top - 1.05, z) + side * 0.05, top - 1.05, z], 0.014, 3)); // the chainplate, down to the hull's own face
    });
    if (!phone) {
      for (let k = 1; k <= 5; k++) {
        const f = k / 6.4; // up the shroud from the rail
        const at = (i) => { const a = foot(i); const b = head(i); return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
        R.push(line('tarredRope', at(0), at(3), 0.014, 4));
      }
      // braces: from each yardarm aft and down to the rail
      for (const [y, len] of YARDS) R.push(line('tarredRope', [MAST.x + side * (len / 2 - 0.12), DECK_Y + y - 0.2, MAST.z - 0.34], [side < 0 ? X0 + 0.1 : X1 - 0.1, railY(MAST.z + 5 + y * 0.35) + 0.14, MAST.z + 5 + y * 0.35], 0.012, 4));
    }
    // a footrope under each yard, and the lookout's hoop at the masthead on its stay
    for (const [y, len] of (phone ? [] : YARDS)) R.push(line('tarredRope', [MAST.x + side * 0.2, DECK_Y + y - 0.12, MAST.z - 0.3], [MAST.x + side * (len / 2 - 0.2), DECK_Y + y - 0.42, MAST.z - 0.3], 0.011, 4));
    const hoop = new THREE.TorusGeometry(0.27, 0.02, 3, phone ? 7 : 10); hoop.rotateX(Math.PI / 2); hoop.translate(MAST.x + side * 0.36, DECK_Y + 12.02, MAST.z); R.push(hoop);
    R.push(line('tarredRope', [MAST.x + side * 0.58, DECK_Y + 11.2, MAST.z], [MAST.x + side * 0.62, DECK_Y + 12.02, MAST.z], 0.016, 4));
  }
  // iron bands round the mast
  for (const y of (phone ? [3.0, 8.0] : [1.2, 3.0, 4.6, 8.0, 9.9])) { const r = 0.3 - 0.12 * (y / 12) + 0.012; const b = new THREE.CylinderGeometry(r, r, 0.08, phone ? 8 : 12, 1, true); b.translate(MAST.x, DECK_Y + y, MAST.z); R.push(b); }
  R.push(...gangRope(phone)); // sea-3: the gangplank's manropes, lashings and sling
  // stays fore and aft, and the bowsprit's own
  const bs = (f) => BOWSPRIT[0].map((v, i) => v + (BOWSPRIT[1][i] - v) * f); // a point along the bowsprit
  R.push(line('tarredRope', [MAST.x, topY, MAST.z], bs(0.97), 0.03)); // the jib stay, to the bowsprit's end
  R.push(line('tarredRope', [MAST.x, topY, MAST.z], [MID_X, STEM_HEAD_Y(), STEM_Z + 0.2], 0.03)); // the forestay, to the stem head
  R.push(line('tarredRope', [MAST.x, topY, MAST.z], [MAST.x, railY(Z1) + 0.14, Z1 - 0.4], 0.03));
  R.push(line('tarredRope', bs(0.86), [MID_X, 0.5, stemZAt((0.5 - HULL_Y0) / (railY(STEM_Z) - HULL_Y0)) - 0.2], 0.03, 4)); // the bobstay, bowsprit to the stem above the water
  // the best bower, catted on the west bow (the pier's side): shank, stock, crown and arms, hung from the cathead on its ring
  { const zc = BOW_Z - 3.2; const ax = MID_X - (hullHalfBreadthAt(zc) + 0.8); const ay = railY(zc) + 0.14; const sd = phone ? 4 : 6;
    R.push(line('tarredRope', [ax, ay, zc], [ax, ay - 0.3, zc], 0.02, 4));
    R.push(strand('tarredRope', [ax, ay - 0.3, zc], [ax, ay - 2.0, zc], 0.05, sd)); // the shank
    R.push(strand('tarredRope', [ax, ay - 0.42, zc - 0.75], [ax, ay - 0.42, zc + 0.75], 0.06, sd)); // the stock, athwart the arms
    for (const s of [-1, 1]) { R.push(strand('tarredRope', [ax, ay - 2.0, zc], [ax + s * 0.55, ay - 1.6, zc], 0.05, sd)); const fl = new THREE.ConeGeometry(0.13, 0.26, 4); fl.translate(ax + s * 0.6, ay - 1.52, zc); R.push(fl); } }
  // lifts: masthead to each yard's ends
  for (const [y, len] of YARDS) for (const s of [-1, 1]) R.push(line('tarredRope', [MAST.x, DECK_Y + Math.min(11.5, y + 1.5), MAST.z], [MAST.x + s * len / 2, DECK_Y + y, MAST.z - 0.34], 0.016, 4));
  // the lanterns' iron
  for (const at of SHIP_LAMPS) R.push(...lantern(at, phone).iron);
  return R;
}

/**
 * A sail in sewn cloths: on the desktop tier each cloth is 0.6 m wide and bellies a little between its seams, so every
 * seam is a real crease the light rakes; a reef band crosses it a third of the way down with a reef point on each
 * seam. On the phone tier the cloths are 1.2 m wide (the same triangle count as sea-2's plain sail) and carry no points.
 */
function sailGeometry(i, phone) {
  const { w, h } = SAIL[i];
  const cloths = Math.max(2, Math.round(w / (phone ? 1.2 : 0.6))); const rows = phone ? 4 : 5;
  const g = new THREE.PlaneGeometry(w, h, cloths * 2, rows);
  const p = g.attributes.position; const uv = g.attributes.uv;
  for (let k = 0; k < p.count; k++) {
    const u = p.getX(k) / w + 0.5; const v = 0.5 - p.getY(k) / h; // v 0 at the yard, 1 at the foot
    const col = Math.round(u * cloths * 2); const mid = col % 2 === 1; // odd columns are a cloth's middle, even ones its seams
    const belly = 0.32 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * (h / 3.2); // toward +z, the way she is going
    p.setZ(k, belly + (mid ? (phone ? 0.035 : 0.022) * Math.sin(Math.PI * Math.min(1, v + 0.08)) : 0));
    p.setY(k, p.getY(k) - h / 2); // top edge on the yard
    uv.setXY(k, uv.getX(k) * (w / TILE.canvas), uv.getY(k) * (h / TILE.canvas));
  }
  g.computeVertexNormals();
  if (phone) return g;
  const parts = [g];
  const bandY = -h * 0.32;
  const band = new THREE.PlaneGeometry(w * 0.98, 0.07, cloths, 1); // the reef band: a doubled strip standing a finger proud of the cloth
  const bp = band.attributes.position; const buv = band.attributes.uv;
  for (let k = 0; k < bp.count; k++) { const u = bp.getX(k) / w + 0.5; bp.setZ(k, 0.32 * Math.sin(Math.PI * u) * Math.sin(Math.PI * 0.39) * (h / 3.2) + 0.03); bp.setY(k, bp.getY(k) + bandY); buv.setXY(k, buv.getX(k) * (w / TILE.canvas), 0.5); }
  band.computeVertexNormals(); parts.push(band);
  for (let c = 1; c < cloths; c++) { // reef points: a short end of line hanging at each seam
    const x = -w / 2 + (c / cloths) * w; const z = 0.32 * Math.sin(Math.PI * (c / cloths)) * Math.sin(Math.PI * 0.39) * (h / 3.2) + 0.04;
    parts.push(strand('canvas', [x, bandY, z], [x + 0.015, bandY - 0.3, z + 0.01], 0.012, 3));
  }
  return mergeGeo(parts);
}

// ---- sea-3, the atmosphere round (sea3-atmosphere-design-note.md, item 5): the ship's far version -----------------
// What is left of a whaler in the fog: the hull's own fair form in a few broad strakes (the same loft, the same
// stations, so the outline is the near hull's to the centimetre), the pale rail on its sheer, the deck's dark, the
// mast with its top, the three yards with their sails furled, the bowsprit, the standing rigging as single lines, the
// gangplank with its hand-lines, and the try-works, binnacle, windlass and forecastle break as plain blocks. One draw,
// painted by vertex in each kit material's own mean tone. It takes the low sun and the lamps like the near ship but
// casts no shadow. The lit things (lamp glass, the try-works' fire, the binnacle's lamp and gauge) are never swapped:
// they stay the near ship's own meshes at every distance, so no light changes when a section swaps.
const FAR_STRAKES = (phone) => (phone ? 4 : 6);
/** The ship's three sections as boxes [x0, x1, y0, y1, z0, z1]: the eye's distance to each steps that section's fade. */
export const SHIP_SECTIONS = Object.freeze([
  Object.freeze([WX, EX, 0, 6, ATMO.lod.cuts[0], Z1 + HULL_OUT]),
  Object.freeze([WX, EX, 0, 6, ATMO.lod.cuts[1], ATMO.lod.cuts[0]]),
  Object.freeze([WX, EX, 0, 6, STEM_Z, ATMO.lod.cuts[1]]),
]);
function farShip(phone, tone) {
  const P = [];
  const put = (c, ...gs) => { for (const g of gs) { if (!g.attributes.normal) g.computeVertexNormals(); P.push(paint(g, c)); } };
  put(tone.plank, hullLoft(phone, FAR_STRAKES(phone), false, 0.06));
  // the rail: its outboard face and its top, on the sheer, both sides and across the taffrail
  { const R = shell(); const H = 0.14; const up = (Q) => Q.map((q) => [q[0], q[1] + H, q[2]]);
    for (const side of [-1, 1]) {
      const O = []; const I = [];
      for (const f of sideStations(side, phone)) { const z = f(1); const hb = hullHalf(z, 1); const y = railY(z); O.push([MID_X + side * (hb + 0.03), y, z]); I.push([MID_X + side * Math.max(0, hb - 0.3), y, z]); }
      R.ribbon(up(O), up(I), [0, 1, 0]); R.ribbon(O, up(O), planNormals(O, side));
    }
    const O = transomCols(phone).map((f) => { const [x, z] = f(1); return [x, railY(Math.max(z, Z1 - 0.3)), z + 0.03]; }); const I = O.map((q) => [q[0], q[1], q[2] - 0.3]);
    R.ribbon(up(O), up(I), [0, 1, 0]); R.ribbon(O, up(O), [0, 0, 1]);
    put(tone.bone, R.geo()); }
  // the deck's dark, the forecastle deck and its break
  put(tone.rope, new THREE.PlaneGeometry(X1 - X0, GZ0 - Z0).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, DECK_Y - 0.03, (Z0 + GZ0) / 2), new THREE.PlaneGeometry(X1 - GX1, GZ1 - GZ0).rotateX(-Math.PI / 2).translate((GX1 + X1) / 2, DECK_Y - 0.03, (GZ0 + GZ1) / 2));
  put(tone.plank, forecastleDeck(phone));
  const T = [];
  T.push(slab('timber', X0 + 0.05, X1 - 0.05, DECK_Y, fcY(BOW_Z), Z0 - 0.1, Z0 + 0.05));
  T.push(slab('timber', GX1, GX1 + HULL_OUT, DECK_Y, DECK_Y + BULWARK, GZ0 + 0.07, GZ1 - 0.45)); // the stern deck's level bulwark, where the plank lands
  // the mast, its top and cap, the three yards, the bowsprit
  const mast = new THREE.CylinderGeometry(0.18, 0.3, 12, phone ? 5 : 6); mast.translate(MAST.x, DECK_Y + 6, MAST.z); T.push(mast);
  T.push(slab('timber', MAST.x - 0.74, MAST.x + 0.74, DECK_Y + 6.43, DECK_Y + 6.5, MAST.z - 0.55, MAST.z + 0.7));
  T.push(slab('timber', MAST.x - 0.24, MAST.x + 0.24, DECK_Y + 11.6, DECK_Y + 12.1, MAST.z - 0.24, MAST.z + 0.24));
  for (const [y, len] of YARDS) T.push(strand('timber', [MAST.x - len / 2, DECK_Y + y, MAST.z - 0.34], [MAST.x + len / 2, DECK_Y + y, MAST.z - 0.34], 0.085, 4));
  T.push(strand('timber', BOWSPRIT[0], BOWSPRIT[1], 0.15, phone ? 4 : 5));
  const mb = dockProps().find((q) => q.kind === 'mastBase'); T.push(slab('timber', mb.minX, mb.maxX, DECK_Y, DECK_Y + mb.h, mb.minZ, mb.maxZ));
  // catheads, channels, the windlass, the binnacle's cabinet
  const zc = BOW_Z - 3.2;
  for (const side of [-1, 1]) {
    const xi = MID_X + side * (hullHalfBreadthAt(zc) - 0.5); const xo = MID_X + side * (hullHalfBreadthAt(zc) + 0.95);
    T.push(slab('timber', Math.min(xi, xo), Math.max(xi, xo), railY(zc) + 0.14, railY(zc) + 0.36, zc - 0.11, zc + 0.11));
    const x = sideX(side, TOP - 0.17, MAST.z) - side * 0.03; T.push(slab('timber', Math.min(x, x + side * (CHANNEL + 0.03)), Math.max(x, x + side * (CHANNEL + 0.03)), TOP - 0.2, TOP - 0.14, MAST.z - 2.25, MAST.z + 2.25));
  }
  const wz = BOW_Z - 2.0; T.push(slab('timber', MID_X - 1.5, MID_X + 1.5, fcY(wz) + 0.25, fcY(wz) + 0.75, wz - 0.25, wz + 0.25));
  const tb = dockProps().find((q) => q.kind === 'tiller'); T.push(slab('timber', tb.minX, tb.maxX, DECK_Y, DECK_Y + 0.78, tb.minZ, tb.maxZ));
  // the gangplank: its boards as one run on the logic's slope, its stanchions, the lamp post at its head
  for (const x of G_POST_X) for (const z of gangwayPosts(phone)) T.push(slab('timber', x - 0.035, x + 0.035, rampHeightAt(z) - 0.2, rampHeightAt(z) + G_POST_H, z - 0.035, z + 0.035));
  T.push(slab('timber', 6.17, 6.23, TOP, DECK_Y + 1.0, -5.03, -4.97));
  put(tone.timber, ...T);
  put(tone.plank, onSlope(slab('plank', GX0 + 0.02, GX1 - 0.02, -0.06, 0, -G_LEN(), 0)));
  put(tone.brass, slab('brass', tb.minX - 0.04, tb.maxX + 0.04, DECK_Y + 0.78, DECK_Y + tb.h, tb.minZ - 0.04, tb.maxZ + 0.04));
  // the try-works: the furnace as one block, its two flues
  const tw = dockProps().find((q) => q.kind === 'tryworks');
  put(tone.brick, slab('brick', tw.minX, tw.maxX, DECK_Y, DECK_Y + tw.h, tw.minZ, tw.maxZ));
  put(tone.iron, ...[tw.minX + 0.52, tw.maxX - 0.52].map((x) => slab('steelPlate', x - 0.12, x + 0.12, DECK_Y + tw.h, DECK_Y + tw.h + 1.1, tw.minZ + 0.08, tw.minZ + 0.32)));
  // the sails, furled on their yards
  put(tone.canvas, ...SAIL.map((q, i) => slab('canvas', MAST.x - q.w / 2, MAST.x + q.w / 2, DECK_Y + YARDS[i][0] - 0.06 - q.h * SAILS.furled, DECK_Y + YARDS[i][0] - 0.06, MAST.z - 0.44, MAST.z - 0.32)));
  // the standing rigging and the hand-lines, each one line
  const L = []; const topY = DECK_Y + 11.4; const r = phone ? 0.03 : 0.024;
  for (const side of [-1, 1]) {
    const rx = sideX(side, TOP - 0.17, MAST.z) + side * (CHANNEL - 0.1);
    for (const o of (phone ? [SHROUD_Z[0], SHROUD_Z[3]] : SHROUD_Z)) L.push(line('tarredRope', [MAST.x + side * 0.1, topY, MAST.z], [rx, TOP + 0.02, MAST.z + o], r, 3));
    for (const [y, len] of YARDS) L.push(line('tarredRope', [MAST.x, DECK_Y + Math.min(11.5, y + 1.5), MAST.z], [MAST.x + side * len / 2, DECK_Y + y, MAST.z - 0.34], r * 0.8, 3));
    if (!phone) for (const [y, len] of YARDS) L.push(line('tarredRope', [MAST.x + side * (len / 2 - 0.12), DECK_Y + y - 0.2, MAST.z - 0.34], [side < 0 ? X0 + 0.1 : X1 - 0.1, railY(MAST.z + 5 + y * 0.35) + 0.14, MAST.z + 5 + y * 0.35], r * 0.7, 3));
  }
  const bs = (f) => BOWSPRIT[0].map((v, i) => v + (BOWSPRIT[1][i] - v) * f);
  L.push(line('tarredRope', [MAST.x, topY, MAST.z], bs(0.97), r * 1.2, 3), line('tarredRope', [MAST.x, topY, MAST.z], [MID_X, STEM_HEAD_Y(), STEM_Z + 0.2], r * 1.2, 3), line('tarredRope', [MAST.x, topY, MAST.z], [MAST.x, railY(Z1) + 0.14, Z1 - 0.4], r * 1.2, 3));
  L.push(line('tarredRope', bs(0.86), [MID_X, 0.5, stemZAt((0.5 - HULL_Y0) / (railY(STEM_Z) - HULL_Y0)) - 0.2], r * 1.2, 3));
  for (const x of G_POST_X) { // the manropes, post to post (their sag is under a pixel from where this is drawn)
    const pts = [[x, 0.03, GZ1 + 0.42], ...gangwayPosts(phone).map((z) => [x, ropeTop(z), z]), [x, DECK_Y + BULWARK * 0.72, GZ0 - 0.02]];
    for (let k = 0; k + 1 < pts.length; k++) L.push(line('tarredRope', pts[k], pts[k + 1], phone ? 0.04 : 0.026, 3));
  }
  put(tone.rope, ...L);
  const geo = mergePainted(P);
  for (const g of P) g.dispose();
  return geo;
}

/** Bone belaying pins stood in a rail: `at` is a list of [x, y, z] (the rail's top where each pin goes through). */
function pins(at, phone) {
  return at.map(([x, y, z]) => { const g = new THREE.LatheGeometry([[0.0, -0.16], [0.012, -0.15], [0.014, 0.0], [0.024, 0.02], [0.026, 0.08], [0.016, 0.1], [0.0, 0.105]].map(([r, h]) => new THREE.Vector2(r, h)), phone ? 4 : 6); g.translate(x, y, z); return g; });
}

/**
 * Builds the ship under `parent`. `mats` are engraving.js's shared materials; `sun` is dock.js's low sun (the one light
 * this file touches, and only through sunGainAt). Returns { group, update, probe, setReducedFlash, dispose }.
 */
export function buildPequod(parent, cfg, tier, { mats = {}, sun = null, compassFaceMat = null, gaugeFaceMat = null } = {}) {
  const phone = !!(tier && tier.name === 'phone');
  const flat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  // The atmosphere round: the ship swaps to its far version by section, so it draws with its own clones of the kit's
  // materials (the maps are shared; a clone is the ship's to patch and to free), each carrying the near side of the
  // dithered cross-fade (distance.js lodFade). The kit's own materials are never patched: the quay's timber is not the ship's.
  const lod = createLod(SHIP_SECTIONS);
  const shipMats = new Map();
  const M = (k, c) => { if (!shipMats.has(k)) shipMats.set(k, lodFade(mats[k] ? ownClone(mats[k]) : flat(c), lod.fade, 'near')); return shipMats.get(k); };
  const built = []; // every mesh the ship draws, for the sections and the far swap: [mesh, 'near' or 'always']
  const group = new THREE.Group(); group.name = 'dock:pequod';
  const onDeck = new THREE.Group(); onDeck.name = 'pequod:on-deck'; group.add(onDeck); // what lies on the deck: always drawn (the owner raised the quay's cap in the fix round, so nothing pops in on the gangplank)
  const own = []; let lowTris = 0; let deckTris = 0;
  const add = (geo, mat, { cast = false, recv = false, name = '', to = group, flatTris = 0, always = false } = {}) => {
    const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; m.name = name;
    m.userData.relief = true; m.userData.flatTris = flatTris; // dock.js's R25 read: what is cut, and how much of it is plain slab
    if (to !== group) m.userData.detail = true;
    to.add(m); own.push(geo); built.push([m, always ? 'always' : 'near']);
    if (to === group) lowTris += tris(geo); else deckTris += tris(geo);
    return m;
  };
  const merged = (list, mat, o) => add(mergeGeo(list), mat, { ...o, flatTris: flatOf(list) });
  const deck = deckBoards(phone);
  const hullList = plankGeometry(phone); const hullTris = hullList.hullTris;
  merged(hullList, M('plank', 0x5a4330), { recv: true, name: 'pequod:hull' });
  merged(timberGeometry(phone), M('timber', 0x3b2a1e), { cast: true, recv: true, name: 'pequod:timber' });
  merged(boneGeometry(phone), M('bone', 0xe6ddc6), { name: 'pequod:rail' });
  merged([...ropeGeometry(phone), ...deck.pitch], M('tarredRope', 0x2a2018), { name: 'pequod:rigging' });
  merged([...deck.boards, forecastleDeck(phone)], M('plank', 0x5a4330), { recv: true, name: 'pequod:deck', to: onDeck });

  // the three sails, furled on their yards until cast-off
  const sailMat = lodFade(mats.canvas ? mats.canvas.clone() : flat(0xd9cfb8), lod.fade, 'near'); sailMat.side = THREE.DoubleSide;
  const sails = SAIL.map((s, i) => {
    const m = add(sailGeometry(i, phone), sailMat, { cast: true, name: `pequod:sail${i}` });
    m.position.set(MAST.x, DECK_Y + YARDS[i][0] - 0.06, MAST.z - 0.34 - 0.04); m.scale.y = SAILS.furled;
    return m;
  });

  // the try-works: a squat brick furnace on the logic's own box, a corbelled top course, two iron try-pots sunk in its top,
  // an arched iron fire door under each on the after face, two sheet-iron flues forward (hidden while the glass is up)
  const tw = dockProps().find((p) => p.kind === 'tryworks');
  const tryworks = new THREE.Group(); tryworks.name = 'pequod:tryworks'; onDeck.add(tryworks);
  const brickMat = ownClone(M('brick', 0x5a3a2e)); // a clone of the ship's own brick: it carries the cross-fade too
  if (brickMat.map) { brickMat.emissiveMap = brickMat.map; }
  brickMat.emissive = new THREE.Color(OIL_AMBER); brickMat.emissiveIntensity = 0.5; // the flame's warmth in the brick; the map keeps the cut lines dark
  const twY = DECK_Y + tw.h; const potX = [tw.minX + 0.52, tw.maxX - 0.52]; const potZ = (tw.minZ + tw.maxZ) / 2 + 0.12;
  const twBrick = [
    box('brick', tw.minX, tw.maxX, DECK_Y + 0.08, twY - 0.1, tw.minZ, tw.maxZ),
    chamfer('brick', tw.minX - 0.03, tw.maxX + 0.03, DECK_Y, DECK_Y + 0.1, tw.minZ - 0.03, tw.maxZ + 0.03, 0.02), // the plinth course
    chamfer('brick', tw.minX - 0.04, tw.maxX + 0.04, twY - 0.12, twY, tw.minZ - 0.04, tw.maxZ + 0.04, 0.025), // the corbelled top course
  ];
  for (const x of potX) { // an arch of brick on edge round each fire door
    const nV = phone ? 3 : 5;
    for (let k = 0; k < nV; k++) { const a = Math.PI * ((k + 0.5) / nV); const v = box('brick', -0.05, 0.05, -0.045, 0.045, 0, 0.05); v.rotateZ(a - Math.PI / 2); v.translate(x + Math.cos(a) * 0.3, DECK_Y + 0.5 + Math.sin(a) * 0.3, tw.maxZ); twBrick.push(v); }
    for (const s of [-1, 1]) twBrick.push(box('brick', x + s * 0.3 - 0.05, x + s * 0.3 + 0.05, DECK_Y + 0.1, DECK_Y + 0.5, tw.maxZ, tw.maxZ + 0.05));
  }
  const twBody = new THREE.Mesh(mergeGeo(twBrick), brickMat); twBody.userData.flatTris = flatOf(twBrick);
  const twIron = [];
  for (const x of potX) {
    // a try-pot: the rim stands a hand above the brick, the bowl falls away inside it
    const pot = new THREE.LatheGeometry([[0.4, -0.02], [0.44, 0.06], [0.4, 0.075], [0.36, 0.02], [0.3, -0.16], [0.16, -0.3], [0.0, -0.34]].map(([r, h]) => new THREE.Vector2(r, h)), phone ? 9 : 14);
    pot.translate(x, twY, potZ); twIron.push(pot);
    const flue = new THREE.CylinderGeometry(0.11, 0.13, 1.0, phone ? 6 : 9); flue.translate(x, twY + 0.5, tw.minZ + 0.2); twIron.push(flue);
    const cowl = new THREE.ConeGeometry(0.2, 0.12, phone ? 6 : 9); cowl.translate(x, twY + 1.08, tw.minZ + 0.2); twIron.push(cowl);
    const door = box('steelPlate', x - 0.24, x + 0.24, DECK_Y + 0.12, DECK_Y + 0.5, tw.maxZ - 0.01, tw.maxZ + 0.02); twIron.push(door);
    const dTop = new THREE.CylinderGeometry(0.24, 0.24, 0.03, phone ? 6 : 10, 1, false, -Math.PI / 2, Math.PI); dTop.rotateX(-Math.PI / 2); dTop.translate(x, DECK_Y + 0.5, tw.maxZ + 0.005); twIron.push(dTop);
  }
  const twPots = new THREE.Mesh(mergeGeo(twIron), M('steelPlate', 0x3a3f40));
  const fireMat = new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.6, roughness: 0.5 });
  const fire = [box('timber', tw.x - 0.16, tw.x + 0.16, twY - 0.02, twY + 0.012, potZ - 0.5, potZ - 0.34)]; // the glow at the furnace's throat, between the pots (the deck's fire seat)
  for (const x of potX) { fire.push(box('timber', x - 0.17, x + 0.17, DECK_Y + 0.2, DECK_Y + 0.26, tw.maxZ + 0.02, tw.maxZ + 0.03)); fire.push(box('timber', x - 0.12, x + 0.12, DECK_Y + 0.34, DECK_Y + 0.38, tw.maxZ + 0.02, tw.maxZ + 0.03)); } // the draught slots in each door
  const twFire = new THREE.Mesh(mergeGeo(fire), fireMat);
  for (const m of [twBody, twPots, twFire]) { m.userData.relief = true; m.userData.detail = true; tryworks.add(m); own.push(m.geometry); deckTris += tris(m.geometry); built.push([m, m === twFire ? 'always' : 'near']); } // the fire is lit: it is never swapped

  // the deck's own timber: the binnacle's cabinet (the logic's 'tiller' box, panelled, a moulded top), the fife rail at the
  // mast's foot and a pin rail inside each bulwark abreast it, the waterways, the bulwark's inboard stanchions
  const tb = dockProps().find((p) => p.kind === 'tiller');
  const topY = DECK_Y + tb.h; const cabY = DECK_Y + 0.78;
  const DT = [
    chamfer('timber', tb.minX + 0.03, tb.maxX - 0.03, DECK_Y + 0.08, cabY - 0.02, tb.minZ + 0.03, tb.maxZ - 0.03, 0.01),
    chamfer('timber', tb.minX, tb.maxX, DECK_Y, DECK_Y + 0.09, tb.minZ, tb.maxZ, 0.02), chamfer('timber', tb.minX - 0.02, tb.maxX + 0.02, cabY - 0.05, cabY, tb.minZ - 0.02, tb.maxZ + 0.02, 0.015),
  ];
  for (const x of [tb.minX, tb.maxX - 0.07]) for (const z of [tb.minZ, tb.maxZ - 0.07]) DT.push(chamfer('timber', x, x + 0.07, DECK_Y + 0.09, cabY - 0.05, z, z + 0.07, 0.012)); // the corner posts: the panels sit back between them
  const mb = dockProps().find((p) => p.kind === 'mastBase'); const fifeY = DECK_Y + 0.95; const pinAt = [];
  for (const x of [mb.minX + 0.06, mb.maxX - 0.06]) for (const z of [mb.minZ + 0.06, mb.maxZ - 0.06]) DT.push(chamfer('timber', x - 0.045, x + 0.045, DECK_Y + mb.h, fifeY, z - 0.045, z + 0.045, 0.012));
  for (const z of [mb.minZ + 0.06, mb.maxZ - 0.06]) { DT.push(chamfer('timber', mb.minX, mb.maxX, fifeY, fifeY + 0.06, z - 0.07, z + 0.07, 0.012)); for (let i = 0; i < (phone ? 2 : 4); i++) pinAt.push([mb.minX + 0.2 + i * (phone ? 0.8 : 0.27), fifeY + 0.06, z]); }
  for (const x of [X0 + 0.16, X1 - 0.16]) { DT.push(chamfer('timber', x - 0.07, x + 0.07, DECK_Y + 0.78, DECK_Y + 0.84, MAST.z - 2.1, MAST.z + 2.1, 0.012)); for (let i = 0; i < (phone ? 3 : 6); i++) pinAt.push([x, DECK_Y + 0.84, MAST.z - 1.75 + i * (phone ? 1.75 : 0.7)]); }
  for (const x of [X0 + 0.05, X1 - 0.17]) DT.push(chamfer('timber', x, x + 0.12, DECK_Y, DECK_Y + 0.05, Z0 + 0.05, x < 9 ? GZ0 : Z1 - 0.45, 0.012)); // waterways
  const step = phone ? 4.6 : 2.3;
  for (let z = Z0 + 1.2; z < Z1 - 0.6; z += step) for (const x of [X0 + 0.05, X1 - 0.15]) { if (x < 9 && z > GZ0 - 0.3) continue; DT.push(phone ? box('timber', x, x + 0.1, DECK_Y, railY(z), z - 0.05, z + 0.05) : chamfer('timber', x, x + 0.1, DECK_Y, railY(z), z - 0.05, z + 0.05, 0.012)); }
  // the forecastle (the fix round): what the warden stops at forward is the break of a low forecastle, not a wall across
  // the ship. On the bulkhead: stiles and a coaming; on its head a pin rail on short stanchions with the ship's bell in
  // its belfry amidships; behind it, on the forecastle deck, the windlass between its bitts, the bowsprit's heel bitts,
  // and the low bulwark running in to the stem.
  const cut = (kind, x0, x1, y0, y1, z0, z1, c) => (phone ? slab(kind, x0, x1, y0, y1, z0, z1) : chamfer(kind, x0, x1, y0, y1, z0, z1, c)); // the phone tier's are plain
  const fy = fcY(BOW_Z); const nStile = phone ? 4 : 6;
  for (let i = 0; i < nStile; i++) { const x = X0 + 0.5 + (X1 - X0 - 1.0) * (i / (nStile - 1)); DT.push(cut('timber', x - 0.07, x + 0.07, DECK_Y, fy - 0.02, Z0 + 0.05, Z0 + 0.11, 0.015)); if (Math.abs(x - MID_X) > 0.6) DT.push(cut('timber', x - 0.04, x + 0.04, fy + 0.06, fy + 0.36, Z0 - 0.06, Z0 + 0.02, 0.01)); }
  DT.push(cut('timber', X0 + 0.05, X1 - 0.05, fy - 0.03, fy + 0.06, Z0 - 0.16, Z0 + 0.13, 0.02)); // the coaming along the break's head
  for (const s of [-1, 1]) { DT.push(cut('timber', MID_X + s * 0.7, MID_X + s * (X1 - MID_X - 0.3), fy + 0.36, fy + 0.42, Z0 - 0.09, Z0 + 0.05, 0.012)); }
  for (const s of [-1, 1]) DT.push(cut('timber', MID_X + s * 0.26 - 0.05, MID_X + s * 0.26 + 0.05, fy + 0.06, fy + 0.78, Z0 - 0.07, Z0 + 0.03, 0.012)); // the belfry
  DT.push(cut('timber', MID_X - 0.36, MID_X + 0.36, fy + 0.78, fy + 0.86, Z0 - 0.09, Z0 + 0.05, 0.02));
  const wz = BOW_Z - 2.0; const wy = fcY(wz);
  const barrel = new THREE.CylinderGeometry(0.27, 0.27, 3.0, phone ? 6 : 8); barrel.rotateZ(Math.PI / 2); { const uv = barrel.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 2, uv.getY(k) * (3.0 / TILE.timber)); } barrel.translate(MID_X, wy + 0.5, wz); DT.push(barrel);
  for (const s of [-1, 1]) DT.push(cut('timber', MID_X + s * 1.6 - 0.11, MID_X + s * 1.6 + 0.11, wy, wy + 0.95, wz - 0.11, wz + 0.11, 0.02)); // the windlass bitts
  DT.push(cut('timber', MID_X - 0.12, MID_X + 0.12, wy, wy + 1.1, wz - 0.5, wz - 0.26, 0.02)); // the pawl bitt
  for (const s of [-1, 1]) DT.push(cut('timber', MID_X + s * 0.3 - 0.09, MID_X + s * 0.3 + 0.09, fcY(BOWSPRIT[0][2]), BOWSPRIT[0][1] + 0.35, BOWSPRIT[0][2] - 0.1, BOWSPRIT[0][2] + 0.3, 0.02)); // the bowsprit's heel bitts
  { const S = shell(); const zs = bowStations(phone); const hi = bowInnerHalf;
    for (const s of [-1, 1]) S.ribbon(zs.map((z) => [MID_X + s * hi(z), fcY(z), z]), zs.map((z) => [MID_X + s * hi(z), railY(z), z]), [-s, 0, 0], TILE.timber); // the bow's low bulwark, inboard
    DT.push(S.geo()); }
  merged(DT, M('timber', 0x3b2a1e), { cast: true, recv: true, name: 'pequod:deck-timber', to: onDeck });
  merged(pins(pinAt, phone), M('bone', 0xe6ddc6), { name: 'pequod:pins', to: onDeck });

  // the binnacle's brass: a gimballed compass bowl under a half hood that opens aft to the helmsman, a lamp box beside it, the depth gauge's rim
  const seg = phone ? 8 : 14;
  const brass = [box('brass', tb.minX - 0.04, tb.maxX + 0.04, cabY, topY, tb.minZ - 0.04, tb.maxZ + 0.04)];
  const bowl = new THREE.LatheGeometry([[0.0, 0.0], [0.2, 0.0], [0.27, 0.03], [0.29, 0.07], [0.26, 0.075], [0.25, 0.045]].map(([r, h]) => new THREE.Vector2(r, h)), seg); bowl.translate(tb.x - 0.35, topY, tb.z); brass.push(bowl);
  for (const [r, flip] of [[0.31, false], [0.295, true]]) { // the hood, outside and in: a quarter sphere over the forward half of the bowl
    const h = new THREE.SphereGeometry(r, seg, phone ? 4 : 6, Math.PI, Math.PI, 0, Math.PI / 2);
    if (flip) { const ix = h.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } const nn = h.attributes.normal; for (let k = 0; k < nn.count; k++) nn.setXYZ(k, -nn.getX(k), -nn.getY(k), -nn.getZ(k)); }
    h.translate(tb.x - 0.35, topY + 0.04, tb.z); brass.push(h);
  }
  const lampBox = new THREE.CylinderGeometry(0.13, 0.16, 0.16, phone ? 6 : 8); lampBox.translate(tb.x + 0.45, topY + 0.08, tb.z); brass.push(lampBox);
  const lampCap = new THREE.ConeGeometry(0.15, 0.1, phone ? 6 : 8); lampCap.translate(tb.x + 0.45, topY + 0.41, tb.z); brass.push(lampCap);
  for (const a of [0.6, 2.2, 3.8, 5.4]) brass.push(strand('brass', [tb.x + 0.45 + Math.cos(a) * 0.11, topY + 0.16, tb.z + Math.sin(a) * 0.11], [tb.x + 0.45 + Math.cos(a) * 0.11, topY + 0.37, tb.z + Math.sin(a) * 0.11], 0.008, 3));
  const gRim = new THREE.TorusGeometry(0.125, 0.02, 4, seg); gRim.translate(tb.x, topY - 0.35, tb.maxZ + 0.05); brass.push(gRim);
  const bell = new THREE.LatheGeometry([[0.0, 0.3], [0.05, 0.29], [0.08, 0.2], [0.1, 0.08], [0.15, 0.0], [0.13, 0.0]].map(([r, h]) => new THREE.Vector2(r, h)), phone ? 6 : 10); bell.translate(MID_X, fcY(BOW_Z) + 0.46, Z0 - 0.02); brass.push(bell); // the ship's bell, in the belfry on the forecastle's break
  merged(brass, M('brass', 0xb08a3c), { cast: true, name: 'pequod:binnacle', to: onDeck });
  const face = new THREE.CylinderGeometry(0.24, 0.24, 0.02, phone ? 10 : 16); face.translate(tb.x - 0.35, topY + 0.05, tb.z);
  add(face, compassFaceMat || M('newsprint', 0xd9cfb8), { name: 'pequod:compass', to: onDeck, always: !!compassFaceMat });
  const arcMat = new THREE.MeshStandardMaterial({ color: ARC_WHITE, emissive: ARC_WHITE, emissiveIntensity: 1.3, roughness: 0.4 }); // steady: nothing writes this
  const lamp = new THREE.CylinderGeometry(0.085, 0.085, 0.19, phone ? 6 : 8); lamp.translate(tb.x + 0.45, topY + 0.265, tb.z);
  add(lamp, arcMat, { name: 'pequod:binnacle-lamp', to: onDeck, always: true });
  const gauge = new THREE.CylinderGeometry(0.11, 0.11, 0.02, phone ? 8 : 12); gauge.rotateX(Math.PI / 2); gauge.translate(tb.x, topY - 0.35, tb.maxZ + 0.05);
  add(gauge, gaugeFaceMat || arcMat, { name: 'pequod:depth-gauge', to: onDeck, always: true });

  // the amber lamp heads: at the gangway head, the mast, the bulwark (each is a pool seat in dock.js; they cost no light). The glass of each lantern; its iron is in the rigging's draw.
  add(mergeGeo(SHIP_LAMPS.map((at) => lantern(at, phone).glass)), new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.6, roughness: 0.4 }), { name: 'pequod:lamps', always: true });

  // the doubloon, nailed to the mast's face to the stern: a struck gold piece with a raised rim, a ring of device and a boss, the nail through its head; it warms over the glass's hold
  const coinMat = lodFade(mats.brass ? mats.brass.clone() : new THREE.MeshStandardMaterial({ color: 0xb08a3c, metalness: 0.6, roughness: 0.4 }), lod.fade, 'near');
  coinMat.emissive = new THREE.Color(OIL_AMBER); coinMat.emissiveIntensity = 0;
  const coinGeo = new THREE.LatheGeometry([[0.0, 0.0], [0.1, 0.0], [0.1, 0.026], [0.097, 0.034], [0.088, 0.034], [0.082, 0.024], [0.072, 0.024], [0.066, 0.032], [0.056, 0.032], [0.05, 0.026], [0.044, 0.026], [0.03, 0.036], [0.012, 0.03], [0.0, 0.03]].map(([r, h]) => new THREE.Vector2(r, h)), phone ? 12 : 22);
  const nail = new THREE.CylinderGeometry(0.011, 0.007, 0.03, 5); nail.translate(0, 0.045, -0.07);
  const coinAll = mergeGeo([coinGeo, nail]); coinAll.rotateX(Math.PI / 2); coinAll.translate(MAST.x, DECK_Y + 1.7, MAST.z + 0.265);
  add(coinAll, coinMat, { name: 'pequod:coin', to: onDeck });
  parent.add(group);

  // The atmosphere round. Every mesh is cut into the ship's aft, mid and fore sections (distance.js sectionGeometry), so a
  // draw leaves out what is behind the eye or off the screen by each section's own box, and the near ship gives way to
  // the far version a section at a time. The far version is one more draw, there only while a section is far or fading.
  const tone = { plank: meanTone(mats.plank, 0x3a2c20), timber: meanTone(mats.timber, 0x30241a), bone: meanTone(mats.bone, 0xb8b09c), rope: meanTone(mats.tarredRope, 0x1c1610), canvas: meanTone(mats.canvas, 0xa8a08c),
    brick: meanTone(mats.brick, 0x4a3026).lerp(new THREE.Color(OIL_AMBER), 0.18), iron: meanTone(mats.steelPlate, 0x2c3032), brass: meanTone(mats.brass, 0x8a6c30) };
  const farMat = lodFade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), lod.fade, 'far');
  const farGeo = farShip(phone, tone);
  const farMesh = new THREE.Mesh(farGeo, farMat); farMesh.name = 'pequod:far'; farMesh.castShadow = false; farMesh.receiveShadow = false;
  group.add(farMesh); own.push(farGeo);
  const farTris = tris(farGeo);
  group.updateWorldMatrix(true, true);
  for (const [m, kind] of built) {
    const full = m.scale.y; if (full !== 1) { m.scale.y = 1; m.updateWorldMatrix(false, false); } // a furled sail is boxed as it hangs
    const secs = sectionGeometry(m.geometry, shipSection, [m.position.x, m.position.y, m.position.z]);
    if (kind === 'always') lod.always(m, secs); else lod.near(m, secs);
    if (full !== 1) { m.scale.y = full; m.updateWorldMatrix(false, false); }
  }
  lod.far(farMesh, sectionGeometry(farGeo));
  let band = lodBand('ship', phone ? 'phone' : 'desktop');

  let reduced = false; let coinK = 0; let sunGain = 0;
  const drops = [0, 0, 0];
  function update(sim, dt = 0, view = null) {
    const w = sim && sim.waves;
    // the far swap and the frustum: from the eye this frame is drawn from, and the fog's own density (the band moves out as the fog thins)
    if (view && view.camera) { band = lodBand('ship', phone ? 'phone' : 'desktop', view.density); lod.update(view.camera, dt, band); }
    if (!w) return;
    // the sails: from the scene's own clock (a held or skipped scene shows the right drop for its t); after cast-off they hang; before, they are furled
    const sc = w.scene && w.scene.kind === 'castoff' ? w.scene : null;
    const t = sc ? sc.t : (w.stage >= 4 ? 1e9 : -1);
    for (let i = 0; i < sails.length; i++) {
      drops[i] = sailDrop(i, t);
      sails[i].scale.y = SAILS.furled + (1 - SAILS.furled) * drops[i];
    }
    // the coin and the low sun, over the glass's hold; the telescope hides the try-works as it always did
    const need = (sim.cfg && sim.cfg.glass && sim.cfg.glass.hold) || 0.6;
    coinK = coinHoldK(w.glass, need);
    sunGain = sunGainAt(coinK, reduced);
    coinMat.emissiveIntensity = COIN_GLOW * sunGainAt(coinK, false);
    if (sun) { sun.intensity = sun.intensity * (1 + SUN_RISE * sunGainAt(coinK, reduced)); }
    tryworks.visible = !(w.glass && w.glass.up);
  }
  const ropeSpan = gangwayPosts(phone);
  return {
    group, update,
    setReducedFlash(v) { reduced = !!v; },
    // sea-3: the gangplank's own count for the pass (16 cleats, the tier's stanchions a side, no wall)
    probe: () => ({ sail0: drops[0], sail1: drops[1], sail2: drops[2], coinK, sunGain, gangCleats: GANGWAY.treads, gangStanchions: gangwayPosts(phone).length, gangWalls: 0, gangSlope: G_ANG() * 180 / Math.PI,
      // the manropes' drawn width (the dark core and its lit edge), and where the lowest span between two posts hangs, for the pass's width read
      ropeWide: ropeWidth(phone), ropeX0: G_POST_X[0], ropeX1: G_POST_X[1], ropeZ: (ropeSpan[0] + ropeSpan[1]) / 2, ropeY: (ropeTop(ropeSpan[0]) + ropeTop(ropeSpan[1])) / 2 - 0.07 + ROPE_EDGE_UP(phone) / 2,
      shipLowTris: lowTris, shipDeckTris: deckTris, onDeck: onDeck.visible ? 1 : 0,
      // the atmosphere round: each section's fade (0 the near ship, 1 the far version), where the band starts and ends now, what the frustum left out, the far version's triangles beside the near ship's
      ...(() => { const q = lod.probe(); const t = lod.tris(); return { lodAft: q.fades[0], lodMid: q.fades[1], lodFore: q.fades[2], lodDistAft: q.dist[0], lodDistMid: q.dist[1], lodDistFore: q.dist[2], lodSwapStart: band[0], lodSwapEnd: band[1],
        shipCulled: q.culled, shipShadowHooks: q.shadowHooks, shipFarTris: farTris, shipNearDrawn: t.near + t.always, shipFarDrawn: t.far }; })(),
      // the fix round: the hull's form. The entrance's length, the sheer at stem and taffrail, half the breadth at the rail at ten stations from taffrail to stem
      // (hullHalfAt0 to 9 are the same numbers, flat, for dock.js's probe), and the built hull's triangles beside the plan's
      bowEntranceM: HULL.entrance, sheerBowM: sheerAt(STEM_Z), sheerSternM: sheerAt(Z1),
      hullHalfBreadthAt: HULL_STATIONS.map((z) => hullHalfBreadthAt(z)), ...Object.fromEntries(HULL_STATIONS.map((z, i) => [`hullHalfAt${i}`, hullHalfBreadthAt(z)])),
      hullWaterlineStemM: hullHalfBreadthAt(STEM_Z + HULL.stemRake * 0.8, 0), hullTris, hullPlanTris: hullPlan(phone).tris, hullCapTris: HULL.tris[phone ? 'phone' : 'desktop'] }),
    resetLod() { lod.reset(); },
    dispose() { for (const g of own) g.dispose(); sailMat.dispose(); coinMat.dispose(); arcMat.dispose(); fireMat.dispose(); brickMat.dispose(); farMat.dispose(); for (const m of shipMats.values()) m.dispose(); }, // shipMats are the ship's own clones, never the kit's
  };
}
