// sea-2 R13 (02-design.md, Components, wave 3), carved by sea-3 wave 3 (docs/features/sea-3-hifi-art/02-design.md, Components
// wave 3, "The ship and the tavern", "The gangway is a gangplank"; R10): the Pequod, drawn inside the colliders the logic
// already has (dockmap.js DECK, GANGWAY, dockEdges, dockProps). An old, dark Nantucket whaler of the 1850s: lapped strakes
// from the waterline to a whalebone rail, a fine bow tapering to a raked stem, a sheer, wales, channels with deadeyes, one mast with its top and
// the lookouts' masthead hoops, three yards with sewn sails, a caulked deck, the brick try-works with its two iron pots,
// the binnacle (brass over a panelled cabinet, the one cold light above water), the doubloon nailed to the mast. The
// gangway lies along her west side, outside the hull (the ship round), drawn on the logic's own stair (dockart.js
// rampHeightAt) as a gangplank, so the floor the warden walks is the floor he sees. Open rails, a raised forecastle and poop
// climbed by short ladders, and a stern at 85 % of her beam (the ship round). Awe and foreboding: no polish, no bunting, one mast (the logic holds
// colliders for one).
// Motion, all from the sim's clocks: each sail falls 1.5 s (smooth), starting at 1.0, 2.5 and 4.0 s of the 9 s cast-off;
// the coin warms over the glass's 0.6 s hold; the low sun's extra strength rises over the same hold, only through
// sunGainAt (reduced flash caps it at half). Nothing else moves: no flap, no sway; the reef points and blocks are still.
// About 14 draws from the quay and 23 on deck (8 more in the sun's shadow pass).

import * as THREE from 'three';
import { DECK, DECK_Y, POOP_Y, FC_Y, POOP_BREAK_Z, FC_BREAK_Z, GANGWAY, POOP_STAIRS, CABIN_DOOR, FC_LADDER, PLACES, dockProps, SEA_Y } from '../logic/dockmap.js';
import { SAILS, SAIL_DRY, sailDrop, coinHoldK, sunGainAt, SUN_RISE, COIN_GLOW, rampHeightAt, ATMO, lodBand, shipSection } from './dockart.js';
import { TILE, mergeGeo, slab, strand, planking, chamfer, moulding } from './engraving.js';
import { sectionGeometry, lodFade, ownClone, createLod, paint, mergePainted, meanTone } from './distance.js';

const OIL_AMBER = 0xe8a040;
const ARC_WHITE = 0xcfe9ff;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

const X0 = DECK.rect.minX; const X1 = DECK.rect.maxX; const Z0 = DECK.rect.minZ; const Z1 = DECK.rect.maxZ; // 4, 14, -30, 0
// The ship round: the gangplank lies OUTSIDE the hull, in the gap between the pier's rail and her west side. The drawn
// plank is 0.9 m wide (it was 2 m) inside the logic's 1.2 m strip, clear of the pier's rail and of the wale.
const GX0 = GANGWAY.rect.minX + 0.1; const GX1 = GANGWAY.rect.maxX - 0.2; // the plank's two edges: 2.5 and 3.4
const GZ1 = GANGWAY.rect.maxZ; const GZ0 = GANGWAY.head + GANGWAY.landing; const GH = GANGWAY.head; // its foot on the quay's edge (-2), the top of its slope (-8.6), the far end of its level head (-10)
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
// The walking surface is drawn on rampHeightAt over GANGWAY's own strip (the ship round: x 2.4 to 3.6, from the quay's
// edge at z -2 up to a level head at z -8.6 to -10, where a port in the west rail lets onto the deck). The pier's rail
// is the collider on its west side and the ship's side on its east. It does not move.
const G_RISE = () => rampHeightAt(GZ0) - rampHeightAt(GZ1);
const G_ANG = () => Math.atan2(G_RISE(), GZ1 - GZ0); // about 26 degrees, the logic's own slope
const G_LEN = () => Math.hypot(GZ1 - GZ0, G_RISE());
const G_STRINGER = [GX0 + 0.3, GX1 - 0.3]; // the two stringers' centre lines
const G_POST_X = [GX0 + 0.07, GX1 - 0.07]; // the stanchions stand at the plank's two edges
/** Where the stanchions stand along the plank (world z): four a side on the desktop tier, three on the phone tier. */
export function gangwayPosts(phone) { return phone ? [-2.8, -5.5, -8.2] : [-2.7, -4.6, -6.5, -8.4]; }
const G_POST_H = 1.05;
/** Lays a flat piece (built with the plank's foot at the origin, running toward -z) onto the logic's slope. */
const onSlope = (g) => { g.rotateX(G_ANG()); g.translate(0, rampHeightAt(GZ1), GZ1); return g; };

/** The gangplank's boards: `planking` laid lengthwise up the slope, 60 mm thick, their gaps real holes (no backing plane); and the level head's boards, athwart, from the plank through the port to the deck's edge. */
function gangBoards(phone) {
  const pk = planking({ x0: GX0 + 0.02, x1: GX1 - 0.02, z0: -G_LEN(), z1: 0, y: 0, board: 0.2, gap: phone ? 0.016 : 0.012, thick: 0.06, run: 'z', pairs: phone, seed: 17, backing: false, lengths: [3.0, 4.6] });
  const head = planking({ x0: GX0 + 0.02, x1: X0 + 0.08, z0: GH + 0.04, z1: GZ0, y: DECK_Y - 0.06, board: 0.2, gap: phone ? 0.016 : 0.012, thick: 0.06, run: 'x', pairs: phone, seed: 19, backing: false, lengths: [1.6, 1.6] });
  return mergeGeo([onSlope(pk.geo), head.geo]);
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
  // rigged, not built: the level head rides on two bearers hooked over the ship's side at the port, an iron-shod toe lies 0.3 m onto the quay
  for (const z of [GH + 0.2, GZ0 - 0.2]) T.push(chamfer('timber', GX0 + 0.05, X0 - HULL_OUT + 0.1, DECK_Y - 0.2, DECK_Y - 0.06, z - 0.05, z + 0.05, 0.012));
  T.push(box('timber', GX0 + 0.02, GX1 - 0.02, 0, 0.012, GZ1, GZ1 + 0.3));
  // the head's own stanchions: two on its seaward edge and one at its far inboard corner, for the hand-line round it
  for (const [x, z] of HEAD_POSTS) T.push(box('timber', x - 0.03, x + 0.03, DECK_Y - 0.06, DECK_Y + G_POST_H, z - 0.03, z + 0.03));
  return T;
}
const HEAD_POSTS = [[GX0 + 0.07, GZ0 - 0.05], [GX0 + 0.07, GH + 0.08], [GX1 + 0.1, GH + 0.08]];
const ropeTop = (z) => rampHeightAt(z) + G_POST_H - 0.08;
/** A manrope's points: from the quay through each stanchion's head to the level head; the seaward one goes on round the head to the port's forward stanchion. */
const ropePts = (x, phone) => { const top = DECK_Y + G_POST_H - 0.08; const pts = [[x, 0.03, GZ1 + 0.42], ...gangwayPosts(phone).map((z) => [x, ropeTop(z), z])]; if (x < (GX0 + GX1) / 2) pts.push(...HEAD_POSTS.map(([hx, hz]) => [hx, top, hz]), [X0 - 0.1, top, GH + 0.08]); else pts.push([x, top, GZ0 - 0.02], [X0 - 0.1, top, GZ0 + 0.02]); return pts; };
/** One manrope's run down the side at `x`, as short straight pieces [a, b]: from the quay through each stanchion's head, sagging between posts, to the bulwark. */
function ropeRun(x, phone) {
  const zs = gangwayPosts(phone); const out = [];
  const pts = ropePts(x, phone);
  for (let k = 0; k + 1 < pts.length; k++) {
    const a = pts[k]; const b = pts[k + 1]; const span = Math.hypot(b[1] - a[1], b[2] - a[2]);
    const sag = k === 0 || k === pts.length - 2 ? 0.03 : Math.max(ROPE_SAG[0], Math.min(ROPE_SAG[1], span * 0.055)); // 80 to 120 mm between posts: a rope hangs, a pipe does not
    const N = k === 0 || k === pts.length - 2 ? 2 : 4;
    const at = (t) => [a[0], a[1] + (b[1] - a[1]) * t - sag * 4 * t * (1 - t), a[2] + (b[2] - a[2]) * t];
    for (let i = 0; i < N; i++) out.push([at(i / N), at((i + 1) / N)]);
  }
  return out;
}
// The critic fix round (K2; the owner's standing gangway brief, "rope or simple stanchion hand-lines"): the hand-lines were
// a dark core under a pale, thick lit edge (wave 2's 3 px call), and from the quay the two read as rigid pipe rails and
// the plank as a stair. Each is now one thin, dark, tarred rope and nothing else: 30 mm across (40 mm on the phone tier,
// so it does not break up into dots), four-sided, hanging in a catenary of 80 to 120 mm between the stanchions in four
// pieces a span. The pale edge is gone from the rail's draw.
// The follow-up (the owner: "slightly thicker and paler ... so they read at 667x320 (about 2.5-3 px) while still sagging like rope"):
// 44 mm across on desktop and 66 mm on the phone tier (2.6 px from the quay at 667x320), and no longer tar black: a tarred-hemp
// brown, paler along its top where the light and the hands have worn it and dark underneath (ROPE_TONES, by vertex: the rope is its
// own small draw, `pequod:manropes`, and still one four-sided line with nothing lying on it).
const ROPE_R = (phone) => (phone ? 0.033 : 0.022);
export const ROPE_TONES = Object.freeze({ top: 0xa8926c, side: 0x6b5238, under: 0x3a2c1e });
const ROPE_SAG = Object.freeze([0.08, 0.12]);
/** How far the lowest span between two posts hangs at its middle, metres. */
const ROPE_SAG_AT = (phone) => { const zs = gangwayPosts(phone); const span = Math.hypot(zs[1] - zs[0], rampHeightAt(zs[1]) - rampHeightAt(zs[0])); return Math.max(ROPE_SAG[0], Math.min(ROPE_SAG[1], span * 0.055)); };
/** The manrope's drawn width across its run, metres: the one tarred rope. */
function ropeWidth(phone) { return 2 * ROPE_R(phone); }
/** The manropes (one a side, swagged through the stanchions), their turns at head and foot, the foot's lashings and the sling. */
function gangRope(phone) {
  const R = []; const r = ROPE_R(phone); const zs = gangwayPosts(phone);
  const top = ropeTop;
  for (const x of G_POST_X) {
    // (the two ropes themselves are manropeGeometry's, in their own painted draw)
    // made off with three turns at the head and the foot
    for (const z of [zs[0], zs[zs.length - 1]]) for (let i = 0; i < 3; i++) { const t = new THREE.TorusGeometry(0.034 + r, r * 0.8, 4, phone ? 6 : 8); t.rotateX(Math.PI / 2); t.translate(x, top(z) - 0.03 - i * r * 1.7, z); R.push(t); }
    // the foot's lashing, from the stringer to a ringbolt set flush in the quay
    const sx = x < (GX0 + GX1) / 2 ? G_STRINGER[0] : G_STRINGER[1];
    R.push(strand('tarredRope', [sx, rampHeightAt(GZ1 - 0.5) - 0.12, GZ1 - 0.5], [x + (x < (GX0 + GX1) / 2 ? -0.15 : 0.25), 0.015, GZ1 + 0.55], r * 0.8, 4));
  }
  // one sling, from the inboard stringer at mid-span up to the ship's side: the plank rests against her
  R.push(strand('tarredRope', [G_STRINGER[1] + 0.05, rampHeightAt(-5.6) - 0.1, -5.6], [MID_X - hullHalfBreadthAt(-6.6) + 0.02, plankY(-6.6) - 0.05, -6.6], r * 0.9, 4));
  return R;
}

// ---- sea-3 wave 3 (docs/features/sea-3-hifi-art/02-design.md, Components wave 3; "The ship and the tavern"; R10) ----
// The ship is drawn in two groups. Outboard and aloft: lofted strakes from the waterline to the rail (the fix round's
// curved hull: a fine entrance and raked stem forward of the logic's box, over water where nobody walks), the wales, the
// channels with their deadeyes and chainplates, the open whalebone rail on turned stanchions (the ship round), the mast with its top,
// bands and the two masthead hoops a whaler's lookouts stand in, yards, blocks, braces, the sewn sails, lanterns.
// On deck (`pequod:on-deck`): the caulked boards, the try-works, the binnacle, the doubloon, the fife rail and its bone
// belaying pins, the two breaks and ladders, the forecastle's windlass and bell. Both are always drawn: wave 3 hid the second from the
// quay to fit the old cap, and the owner raised the quay's cap in the fix round so nothing pops in on the gangplank.

const tris = (g) => (g.index ? g.index.count : g.attributes.position.count) / 3;
const flatOf = (list) => list.reduce((n, g) => n + (g.userData && g.userData.flat ? tris(g) : 0), 0);
const WATERWAY = 0.15; // the covering board at the deck's edge stands this far above the deck: the hull's planking stops there
const TOP = DECK_Y + WATERWAY; // the planking's top amidships (the ship round: above it is an open rail, not a bulwark)
const RAIL_H = 0.9; // the rail's cap above the covering board
// The dock round (the owner, 2026-11-30: the sea lies 10 ft below the dock; "keep the ship's deck" where it is and
// "extend her hull down"): her keel line goes down with the water, 0.52 m under the surface as it was (it was -0.6
// under a sea at -0.08), so she shows 6.25 m of side from the water to the deck where she showed 3.3. Above HULL_KNEE
// her form is the one she had, metre for metre (hullT below); under it the same turn of the bilge is drawn out over
// the new depth, so the side falls nearly plumb from the wale and tucks in 0.75 m by the waterline.
const OLD_Y0 = -0.6; const HULL_KNEE = 0.88;
const HULL_Y0 = SEA_Y - 0.52;
const WX = X0 - HULL_OUT; const EX = X1 + HULL_OUT; const BOW_Z = Z0 - HULL_OUT; // the logic's box: its outer faces
const MID_X = (WX + EX) / 2; const HALF = (EX - WX) / 2;
const flatSection = (y1) => [[0, HULL_Y0], [0, y1]];

// ---- sea-3 wave 3, the fix round (the owner's send-back: "the bow ... is too boxy and cubical ... the hull ... doesnt
// have the smooth curves a sailing ship usually has"), and the ship round ("railings ... not a low wall", "there should
// not be a cut-out where the gangway attaches", "a fore deck and a poop deck", "the stern should be slightly narrower
// than the center width") -------------------------------------------------------------------------------------------
// The hull is one fair surface, read from pure functions (no clock, no random number):
//   - plan: full beam amidships; aft of the poop's break (z -7.6) both sides ease in to 85 % of the beam at the stern, and both quarters
//     are rounded into the transom (no port is cut out of her: the gangway lies outside). Forward, the side sweeps in
//     over an 11 m entrance to a stem 0.1 m either side of the centre line; below the top the entrance starts further
//     aft (the bow flares). The stem rakes forward 1.3 m from keel to head.
//   - section: in from the box at the waterline, round through the bilge, fullest at the wale, turning in above it.
//   - sheer: the planking's top rises from the mast toward both ends, 0.9 m at the stem and 0.32 m at the taffrail.
//   - profile: the planking stops at the covering board, 0.15 m above the deck. Over the stern (aft of z -7.6) the
//     topsides rise a metre to the poop, over the bow (forward of z -30) 1.2 m to the forecastle. Above that is rail.
//   - stern: a square transom, raked and crowned, a round quarter each side.
// The strakes are lofted over that surface and shaded with its own normals, so the side lights as a curve.
export const HULL = Object.freeze({
  entrance: 11, stemRake: 1.3, stemHalf: 0.1, bowEnd: 0.85, flare: 12,
  sheerBow: 0.9, sheerStern: 0.32, quarter: 1.1, transomRake: 0.3, transomCrown: 0.15,
  sternFrom: POOP_BREAK_Z, sternFull: -1.6, sternBeam: 0.85, // the sides ease in from the poop's break (z -7.6) to 85 % of the beam, reached at z -1.6 (before the quarters turn)
  railIn: 0.36, // the rail's centre line stands this far inside the hull's outer face (the covering board lies between)
  // how far the side stands out from the box's side, at nine even heights from the keel line (-0.6 m) to the covering board
  section: Object.freeze([-1.7, -0.76, -0.26, -0.03, 0.095, 0.14, 0.131, 0.102, 0.064]),
  strakes: Object.freeze({ desktop: 20, phone: 11 }),
  topStrakes: Object.freeze({ desktop: 2, phone: 2 }), // the raised topsides' own strakes, over the poop and the forecastle
  tris: Object.freeze({ desktop: 6400, phone: 2700 }), // the hull's own ceiling (strakes, wales, topsides, stem): hullPlan() must stay under it
});
const STEM_Z = BOW_Z - HULL.entrance; // the stem head, forward of the box
const STERN_IN = HALF * (1 - HULL.sternBeam);
/** How far each side has come in from the full beam at z (0 forward of the poop's break, 0.81 m at the stern). */
function sternIn(z) { if (z <= HULL.sternFrom) return 0; const s = Math.min(1, (z - HULL.sternFrom) / (HULL.sternFull - HULL.sternFrom)); return STERN_IN * s * s * (3 - 2 * s); }
/** The sheer: how far the planking's top stands above its height at the mast, at z (metres). */
export function sheerAt(z) {
  const m = MAST.z;
  if (z >= m) { const k = Math.min(1, (z - m) / (Z1 - m)); return HULL.sheerStern * k * k; }
  const k = Math.min(1, (m - z) / (m - STEM_Z)); return HULL.sheerBow * k * k;
}
/** The top of the hull's planking (the covering board) abreast the main deck's level, on the sheer: the loft's own top at every z. */
const plankY = (z) => TOP + sheerAt(z);
const railY = plankY;
/** The raised topsides' tops: a covering board's height above the poop, and above the forecastle, each rising on with the sheer. */
const poopTop = (z) => POOP_Y + WATERWAY + sheerAt(z) - sheerAt(POOP_BREAK_Z);
const fcTop = (z) => FC_Y + WATERWAY + sheerAt(z) - sheerAt(FC_BREAK_Z);
/** The top of the ship's side at z: the main deck's covering board, or the raised topside over the poop or the forecastle. */
export function topsideAt(z) { return z >= POOP_BREAK_Z ? poopTop(z) : z <= FC_BREAK_Z ? fcTop(z) : plankY(z); }
/** The rail's cap (its underside) at z. */
const capY = (z) => topsideAt(z) + RAIL_H;
/** The forecastle deck's height (level: the logic's FC_Y). */
const fcY = () => FC_Y;
/** The section's offset from the box's side at height fraction t (0 keel line, 1 covering board): a smooth curve through HULL.section. */
/**
 * A height fraction of the deep hull (0 the new keel line, 1 the covering board) as the fraction the form's own curves
 * were drawn to (0 the old keel line, 0.6 m under the quay's level). Above HULL_KNEE the two are the same height, so her
 * topsides, wale, sheer, stem and stern are unchanged; below it the old bilge (keel line to the knee) is spread over the
 * new depth, on a square root so most of the turn stays low, near the water.
 */
function hullT(t) {
  const y = HULL_Y0 + Math.max(0, Math.min(1, t)) * (TOP - HULL_Y0);
  if (y >= HULL_KNEE) return (y - OLD_Y0) / (TOP - OLD_Y0);
  return ((HULL_KNEE - OLD_Y0) / (TOP - OLD_Y0)) * Math.sqrt(Math.max(0, (y - HULL_Y0) / (HULL_KNEE - HULL_Y0)));
}
function sectionOff(t0) {
  const t = hullT(t0);
  const P = HULL.section; const n = P.length - 1; const f = Math.max(0, Math.min(1, t)) * n; const i = Math.min(n - 1, Math.floor(f)); const u = f - i;
  const p1 = P[i]; const p2 = P[i + 1]; const p0 = i > 0 ? P[i - 1] : 2 * p1 - p2; const p3 = i + 2 <= n ? P[i + 2] : 2 * p2 - p1;
  return 0.5 * (2 * p1 + (p2 - p0) * u + (2 * p0 - 5 * p1 + 4 * p2 - p3) * u * u + (3 * p1 - p0 - 3 * p2 + p3) * u * u * u);
}
const stemZAt = (t) => STEM_Z + HULL.stemRake * Math.pow(1 - Math.min(1, hullT(t)), 1.6); // the raked stem: where the hull ends at height fraction t
const entranceStartAt = (t) => BOW_Z + HULL.flare * Math.pow(1 - hullT(t), 1.2); // where the side starts to sweep in, at t
const sternBody = (t) => HALF + sectionOff(t) - STERN_IN; // half the stern's breadth at t, before the quarters turn
const T_HS = HALF - STERN_IN - HULL.quarter; // half the transom's width at the covering board
const transomZ = (x, t) => Z1 - HULL.transomRake * (1 - Math.min(1, hullT(t))) - HULL.transomCrown * Math.min(1.1, ((x - MID_X) / T_HS) ** 2);
const transomEdgeZ = (t) => transomZ(MID_X + sternBody(t) - HULL.quarter, t);
/** Half the hull's breadth at z, at height fraction t. */
function hullHalf(z, t) {
  const body = HALF + sectionOff(t) - sternIn(z);
  const zs = entranceStartAt(t); const ze = stemZAt(t);
  if (z <= ze) return HULL.stemHalf;
  if (z < zs) { const s = (zs - z) / (zs - ze); const a = 3 - HULL.bowEnd; return HULL.stemHalf + (body - HULL.stemHalf) * (1 - a * s * s + (a - 1) * s * s * s); }
  const zq = transomEdgeZ(t) - HULL.quarter;
  if (z > zq) { const d = Math.min(HULL.quarter, z - zq); return body - HULL.quarter + Math.sqrt(HULL.quarter * HULL.quarter - d * d); }
  return body;
}
/** Half the drawn hull's breadth (metres from the centre line) at z, at height y (the covering board's own height, and everything above it, by default). */
export function hullHalfBreadthAt(z, y = null) {
  const top = railY(z);
  return hullHalf(z, y == null ? 1 : clamp01((y - HULL_Y0) / (top - HULL_Y0)));
}
/** Half the breadth the rail's centre line stands at, abreast z: what the warden's walk must stay inside (tests/shipround.test.js). */
export function railHalfAt(z) { return hullHalfBreadthAt(z) - HULL.railIn; }
/** The hull's outer face at height y abreast z, on the west (-1) or east (1) side. */
const sideX = (side, y, z) => MID_X + side * hullHalfBreadthAt(z, y);
/** Where the hull's stations stand along a side, stern to stem: each gives its z at height fraction t. Both sides are the same (she is symmetrical now). */
function sideStations(phone) {
  const out = []; const q = HULL.quarter;
  const nq = phone ? 3 : 5; for (let k = 0; k <= nq; k++) { const a = (Math.PI / 2) * (1 - k / nq); out.push((t) => transomEdgeZ(t) - q + q * Math.sin(a)); }
  const body = phone ? [-2.8, -5.2, POOP_BREAK_Z, GZ0, GH, -14, -18.5, -22.5, -26.5, FC_BREAK_Z, BOW_Z] : [-2.4, -3.8, -5.2, -6.4, POOP_BREAK_Z, GZ0, GH, -12, -15, -18, -20.5, -23, -25.5, -28, FC_BREAK_Z, BOW_Z];
  for (const z of body) out.push(() => z);
  const ne = phone ? 7 : 11; for (let k = 1; k <= ne; k++) out.push((t) => BOW_Z + (stemZAt(t) - BOW_Z) * (k / ne));
  return out;
}
/** The strakes' edges as height fractions, from just under the water (0.07 m under the sea's surface, SEA_Y) in even strakes to the covering board. Nothing is drawn below that: nobody sees it (the fix round's trade). The dock round: the same count of strakes covers the deeper side, so each is broader; the plank map tiles by height, so the planks drawn on them are the width they were. */
function strakeRows(n) { const t0 = (SEA_Y - 0.07 - HULL_Y0) / (TOP - HULL_Y0); const r = []; for (let s = 0; s <= n; s++) r.push(t0 + (1 - t0) * (s / n)); return r; }
const TRANSOM_COLS = (phone) => (phone ? 3 : 5);
/**
 * The hull's columns round her whole outline, as one unbroken run: from the stem down the west side, round the west
 * quarter, across the transom, round the east quarter and up the east side to the stem. Each gives [x, z] at height
 * fraction t. One surface, so there is no seam and no cut-out anywhere in it.
 */
function hullCols(phone) {
  const st = sideStations(phone); const nt = TRANSOM_COLS(phone);
  const west = st.slice().reverse().map((f) => (t) => { const z = f(t); return [MID_X - hullHalf(z, t), z]; });
  const tr = []; for (let k = 1; k < nt; k++) tr.push((t) => { const e = sternBody(t) - HULL.quarter; const x = MID_X - e + 2 * e * (k / nt); return [x, transomZ(x, t)]; });
  const east = st.map((f) => (t) => { const z = f(t); return [MID_X + hullHalf(z, t), z]; });
  return [...west, ...tr, ...east];
}
/** The outline at the covering board, as [x, z] points in hullCols' order, and which of them stand under the poop's and the forecastle's raised topsides. */
function outline(phone) {
  const P = hullCols(phone).map((f) => f(1)); const n = P.length; const side = sideStations(phone).length;
  const iw = P.findIndex((p) => p[1] >= POOP_BREAK_Z - 1e-9); let ie = n - 1; while (P[ie][1] < POOP_BREAK_Z - 1e-9) ie--; // the poop's run, west break to east break
  let fw = 0; while (P[fw + 1][1] <= FC_BREAK_Z + 1e-9) fw++; let fe = n - 1; while (P[fe - 1][1] <= FC_BREAK_Z + 1e-9) fe--; // the forecastle's two runs: 0..fw and fe..n-1
  return { P, n, side, poop: [iw, ie], fcWest: [0, fw], fcEast: [fe, n - 1] };
}
/** Where probe() reads the half-breadth: the taffrail, the poop's break, the mast, the forecastle's break, the box's forward end, then down the entrance to the stem. */
export const HULL_STATIONS = Object.freeze([Z1, POOP_BREAK_Z, MAST.z, -24, BOW_Z, BOW_Z - 2.75, BOW_Z - 5.5, BOW_Z - 8.25, BOW_Z - 10, STEM_Z]);
/** The hull's count before it is built: stations, strakes and triangles (the pass checks the built hull against this). */
export function hullPlan(phone) {
  const n = HULL.strakes[phone ? 'phone' : 'desktop']; const m = HULL.topStrakes[phone ? 'phone' : 'desktop'];
  const o = outline(phone); const side = o.side - 1;
  const loft = (spans, k) => spans * (4 * k - 2);
  const wale = 2 * side * 6; const stem = 7 * 6 + 2;
  const top = loft(o.poop[1] - o.poop[0], m) + loft(o.fcWest[1] - o.fcWest[0], m) + loft(o.fcEast[1] - o.fcEast[0], m);
  return { strakes: n, topStrakes: m, spansWest: side, spansEast: side, spans: o.n - 1, tris: loft(o.n - 1, n) + top + wale + stem };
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
const PLANK_RUN = 20; // K10: how far the plank map is drawn out along a strake (a butt every 1.8 m, and one in five of them left out: planks of 1.8 and 3.6 m)
const unit = (x, y, z) => { const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
const lift = (p, n, k) => [p[0] + n[0] * k, p[1] + n[1] * k, p[2] + n[2] * k];

/** A loft's surface points G[i][j] (station i, row j) and their outward normals N[i][j]: what strakeLoft lays its strakes on (and breakEnds reads, so a break's closing face meets the very skin drawn). */
function loftGrid(cols, rows, point, ref) {
  const n = rows.length - 1;
  const G = []; for (let i = 0; i < cols; i++) G.push(rows.map((t) => point(i, t)));
  const N = G.map((row, i) => row.map((p, j) => {
    const a = G[Math.min(cols - 1, i + 1)][j]; const b = G[Math.max(0, i - 1)][j]; const c = row[Math.min(n, j + 1)]; const d = row[Math.max(0, j - 1)];
    const ax = a[0] - b[0]; const ay = a[1] - b[1]; const az = a[2] - b[2]; const cx = c[0] - d[0]; const cy = c[1] - d[1]; const cz = c[2] - d[2];
    let m = [ay * cz - az * cy, az * cx - ax * cz, ax * cy - ay * cx]; const r = ref(p);
    if (Math.hypot(m[0], m[1], m[2]) < 1e-9) m = r;
    if (m[0] * r[0] + m[1] * r[1] + m[2] * r[2] < 0) m = [-m[0], -m[1], -m[2]];
    return unit(m[0], m[1], m[2]);
  }));
  return { G, N };
}
/** Where strakeLoft puts strake s's lower edge (lo) and upper edge (hi) at station i: lifted off the surface along its normal, the lower edge the lap proud (all but the first strake). */
const skinLo = (G, N, i, s, lap) => lift(G[i][s], N[i][s], s ? lap : lap * 0.15);
const skinHi = (G, N, i, s, lap) => lift(G[i][s + 1], N[i][s + 1], lap * 0.15);

/**
 * Strakes lofted over a fair surface: point(i, t) is the surface at station i and height fraction t, `rows` the strakes'
 * edges. Each strake stands `lap` proud of the one below at its lower
 * edge with its edge face turned down, as engraving.js `lapped` cuts them, but every face is shaded with the surface's
 * own normal, so the hull's curve reads as a curve. ref(p) is a rough outward direction (it only picks the side).
 */
function strakeLoft(S, cols, rows, point, ref, lap = 0.045) {
  const n = rows.length - 1; const T = TILE.plank;
  // K10 (the critic fix round): the plank map's grain runs up its tile and its butt joints cross it. Laid with the tile's
  // width along the strake, every stroke of grain stood upright and every butt lay level: graph paper. The map is turned
  // (its grain along the strake, its width up the side) and drawn out PLANK_RUN times along the strake, so a butt comes
  // every PLANK_RUN * T / 4 metres; and each strake starts at its own place along the map, so the butts are staggered.
  const along = (i, s) => U[i] / (T * PLANK_RUN) + ((s * 0.381966) % 1);
  const { G, N } = loftGrid(cols, rows, point, ref);
  const U = [0]; for (let i = 1; i < cols; i++) U.push(U[i - 1] + Math.hypot(G[i][n][0] - G[i - 1][n][0], G[i][n][1] - G[i - 1][n][1], G[i][n][2] - G[i - 1][n][2]));
  for (let s = 0; s < n; s++) {
    let pl = -1; let pu = -1; let pa = -1; let pb = -1;
    for (let i = 0; i < cols; i++) {
      const lo = skinLo(G, N, i, s, lap); const hi = skinHi(G, N, i, s, lap);
      const l = S.v(lo, N[i][s], lo[1] / T, along(i, s)); const u = S.v(hi, N[i][s + 1], hi[1] / T, along(i, s));
      if (i) S.quad(pl, l, u, pu);
      pl = l; pu = u;
      if (!s) continue;
      const dn = unit(N[i][s][0] * 0.35, -1, N[i][s][2] * 0.35); // the strake's edge, turned down
      const a = S.v(lo, dn, lo[1] / T, along(i, s)); const b = S.v(lift(G[i][s], N[i][s], lap * 0.15), dn, (lo[1] - lap) / T, along(i, s));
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

/** The hull's rough outward direction at p (it only picks the side; the transom faces aft). */
const hullRef = (p) => { const dx = p[0] - MID_X; if (p[2] > -1.0 && Math.abs(dx) < T_HS) return [0, 0, 1]; return [dx < 0 ? -1 : 1, 0, p[2] > -3 ? 0.6 : 0]; };
/** The main loft's surface point at column k, height fraction t. */
const mainPoint = (cols) => (k, t) => { const [x, z] = cols[k](t); return [x, HULL_Y0 + t * (railY(z) - HULL_Y0), z]; };
/** A raised topside's surface point: outline point a + k carried up from the covering board's line (u 0) to `hi` (u 1). */
const raisePoint = (o, a, hi) => (k, u) => { const [x, z] = o.P[a + k]; const zz = Math.min(z, Z1); return [x, plankY(zz) + u * (hi(zz) - plankY(zz)), z]; };
const upRows = (m) => { const up = []; for (let j = 0; j <= m; j++) up.push(j / m); return up; };

/**
 * The hull's lofted surface in `n` strakes: one run round her whole outline, the raised topsides over the poop and the
 * forecastle in `m` more, the wales (left out of the far version) and the stem. The near hull lofts the tier's own
 * strakes; the far version (the atmosphere round) lofts the same fair surface in a few broad ones, so its outline -
 * the narrower stern, the raised poop and forecastle - is the near hull's.
 */
function hullLoft(phone, n, wales = true, lap = 0.045, m = HULL.topStrakes[phone ? 'phone' : 'desktop']) {
  const rows = strakeRows(n);
  const S = shell();
  const cols = hullCols(phone); const o = outline(phone);
  strakeLoft(S, cols.length, rows, mainPoint(cols), hullRef, lap);
  // the raised topsides: the same outline carried up from the covering board's line to the poop's, and to the forecastle's
  const up = upRows(m);
  const raise = ([a, b], hi) => strakeLoft(S, b - a + 1, up, raisePoint(o, a, hi), hullRef, lap);
  raise(o.poop, poopTop); raise(o.fcWest, fcTop); raise(o.fcEast, fcTop);
  if (wales) {
    // the wale: one heavier strake a side, standing proud at the turn of the hull and following its curve and its sheer
    const st = sideStations(phone);
    for (const side of [-1, 1]) {
      const P = sidePoint(side, st);
      const mid = st.map((_, i) => P(i, (WALE_T[0] + WALE_T[1]) / 2)); const Nw = planNormals(mid, side);
      const a = st.map((_, i) => P(i, WALE_T[0] - 0.012)); const b = st.map((_, i) => lift(P(i, WALE_T[0]), Nw[i], 0.11)); const c = st.map((_, i) => lift(P(i, WALE_T[1]), Nw[i], 0.11)); const d = st.map((_, i) => P(i, WALE_T[1] + 0.012));
      S.ribbon(a, b, Nw.map((q) => unit(q[0] * 0.5, -1, q[2] * 0.5)), TILE.plank); S.ribbon(b, c, Nw, TILE.plank); S.ribbon(c, d, Nw.map((q) => unit(q[0] * 0.5, 1, q[2] * 0.5)), TILE.plank);
    }
  }
  // the stem: a raked post from the keel line to its head above the forecastle's topside
  const sy = (t) => HULL_Y0 + t * (railY(STEM_Z) - HULL_Y0); const SP = [];
  for (let k = 0; k <= 6; k++) SP.push([MID_X, sy(k / 6), stemZAt(k / 6)]);
  SP.push([MID_X, STEM_HEAD_Y(), STEM_Z]);
  const at = (dx, dz) => SP.map((p) => [p[0] + dx, p[1], p[2] + dz]);
  S.ribbon(at(-0.12, -0.2), at(0.12, -0.2), [0, 0, -1], TILE.plank); S.ribbon(at(-0.12, 0.3), at(-0.12, -0.2), [-1, 0, 0], TILE.plank); S.ribbon(at(0.12, 0.3), at(0.12, -0.2), [1, 0, 0], TILE.plank);
  { const h = SP[SP.length - 1]; S.ribbon([[h[0] - 0.12, h[1], h[2] - 0.2], [h[0] - 0.12, h[1], h[2] + 0.3]], [[h[0] + 0.12, h[1], h[2] - 0.2], [h[0] + 0.12, h[1], h[2] + 0.3]], [0, 1, 0], TILE.plank); }
  return S.geo();
}

/** The hull (lofted strakes round her whole outline, the raised topsides, the wales, the stem) and the gangplank's boards. Nothing is cut out of her. */
function plankGeometry(phone) {
  const n = HULL.strakes[phone ? 'phone' : 'desktop'];
  const loft = hullLoft(phone, n);
  const list = [
    loft,
    gangBoards(phone), // sea-3: the gangplank's boards, lying outside the hull along her west side; air and water under them
  ];
  list.hullTris = tris(loft);
  return list;
}

/** The main deck's boards, laid fore and aft one by one with pitch between them (the dark under the gaps is the caulking), from the forecastle's break to the poop's. */
function deckBoards(phone) {
  const gap = phone ? 0.012 : 0.008; const o = { y: DECK_Y, board: 0.24, gap, thick: 0.04, run: 'z', pairs: phone, lengths: [5, 8.5] };
  const a = planking({ ...o, x0: X0 + 0.06, x1: X1 - 0.06, z0: FC_BREAK_Z + 0.05, z1: POOP_BREAK_Z - 0.05, seed: 31 });
  // the pitch: one dark plane under the main deck (it also closes the hull's top when the boards are not drawn)
  const pitch = [new THREE.PlaneGeometry(X1 - X0 + 0.6, POOP_BREAK_Z - FC_BREAK_Z).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, DECK_Y - 0.03, (FC_BREAK_Z + POOP_BREAK_Z) / 2)];
  if (a.backing) a.backing.dispose();
  return { boards: [a.geo], pitch };
}

/** A raised deck as one planked surface between the rails, following the hull's plan: `zs` are its stations. */
function raisedDeck(zs, y) {
  const F = shell(); const half = (z) => Math.max(0.03, railHalfAt(z) - 0.08);
  F.ribbon(zs.map((z) => [MID_X - half(z), y, z]), zs.map((z) => [MID_X + half(z), y, z]), [0, 1, 0], TILE.plank);
  return F.geo();
}
/** The forecastle deck, from its break to the stem (the warden walks it as far as the bell), and the poop deck, from its break to the taffrail. */
function forecastleDeck(phone) { const ne = phone ? 7 : 11; const zs = [FC_BREAK_Z, BOW_Z]; for (let k = 1; k <= ne; k++) zs.push(BOW_Z + (STEM_Z - BOW_Z) * (k / ne)); return raisedDeck(zs, FC_Y); }
function poopDeck(phone) { return raisedDeck(phone ? [POOP_BREAK_Z, -5, -2.5, -1.3, -0.8, -0.5, -0.32] : [POOP_BREAK_Z, -6.3, -5, -3.8, -2.5, -1.6, -1.2, -0.9, -0.65, -0.45, -0.32], POOP_Y); }

// ---- the ship round: open rails ---------------------------------------------------------------------------------------
// "The ship should have railings along the side of the ship not a low wall." Above the covering board there is no
// bulwark: a whalebone cap rail 0.9 m up on turned stanchions about every 1.2 m, a timber mid rail, and the covering
// board itself (the waterway plank) at the deck's edge. The sea shows through. Each run follows the hull's own plan,
// 0.36 m inside its outer face; the port in the west rail is a gap between two stouter stanchions.
const RAIL_STEP = 1.2;
/** The rail's runs: each { pts: [[x, z]...] (its centre line), deck (the deck it stands on), base(z) (the covering board's top) }. */
function railRuns(phone) {
  const o = outline(phone); const P = o.P;
  const N = planNormals(P.map((p) => [p[0], 0, p[1]]), 0).map((q, k) => { const dx = P[k][0] - MID_X; const stern = P[k][1] > -1.0 && Math.abs(dx) < T_HS; const want = stern ? [0, 1] : [dx < 0 ? -1 : 1, 0]; return q[0] * want[0] + q[2] * want[1] < 0 ? [-q[0], -q[2]] : [q[0], q[2]]; });
  const inn = P.map((p, k) => [p[0] - N[k][0] * HULL.railIn, p[1] - N[k][1] * HULL.railIn]);
  const run = (a, b, deck, base, far = false) => ({ pts: inn.slice(a, b + 1), out: P.slice(a, b + 1), deck, base, far });
  const iz = (z, from, dir) => { let k = from; while (Math.abs(P[k][1] - z) > 1e-6) k += dir; return k; };
  const [pw, pe] = o.poop; const [, fw] = o.fcWest; const [fe] = o.fcEast;
  const runs = [
    run(Math.min(fw, 3), fw, FC_Y, fcTop), // the forecastle's west rail, from the knightheads aft to the break
    run(fw, iz(GH, fw, 1), DECK_Y, plankY), // the main deck's west rail, forward of the port
    run(iz(GZ0, fw, 1), pw, DECK_Y, plankY), // ...and the short piece between the port and the poop
    run(pw, pe, POOP_Y, poopTop), // round the poop: west side, quarter, taffrail, quarter, east side
    run(pe, fe, DECK_Y, plankY), // the main deck's east rail
    run(fe, Math.max(fe, o.n - 4), FC_Y, fcTop), // the forecastle's east rail
  ];
  // the two breastworks: across the poop's break and the forecastle's, each with a gap at its ladder
  // (the dock round: the poop's has two gaps, one at the head of each companion stair)
  const across = (z, y, gaps) => { const h = railHalfAt(z); const mk = (x0, x1) => ({ pts: [[x0, z], [x1, z]], out: null, deck: y, base: () => y + 0.04, straight: true });
    const out = []; let x = MID_X - h; for (const g of gaps) { out.push(mk(x, g.rect.minX)); x = g.rect.maxX; } out.push(mk(x, MID_X + h)); return out; };
  runs.push(...across(POOP_BREAK_Z, POOP_Y, POOP_STAIRS), ...across(FC_BREAK_Z, FC_Y, [FC_LADDER]));
  return runs;
}
/** A rail run's outward plan normal at each of its points (a straight run across a break faces aft). */
function runNormals(r) {
  if (r.straight) return r.pts.map(() => [0, 0, 1]);
  return planNormals(r.pts.map((p) => [p[0], 0, p[1]]), 0).map((q, k) => { const o = r.out[k]; return (o[0] - r.pts[k][0]) * q[0] + (o[1] - r.pts[k][1]) * q[2] < 0 ? [-q[0], 0, -q[2]] : q; });
}
/** The covering board's inboard edge, as railGeometry lays it: 0.14 m inside the rail's centre line. */
const COVER_IN = 0.14;
/** A turned rail stanchion, `h` tall, standing at the origin (open at both ends: the covering board and the cap close them). */
function stanchion(h, phone, stout = 1) {
  if (phone) return new THREE.CylinderGeometry(0.028 * stout, 0.045 * stout, h, 4, 1, true).translate(0, h / 2, 0);
  const g = new THREE.LatheGeometry([[0.05, 0], [0.05, 0.1], [0.03, 0.2], [0.044, h * 0.55], [0.034, h]].map(([r, y]) => new THREE.Vector2(r * stout, y)), 4); // four-square in section, turned in profile: 32 triangles
  const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 0.3, uv.getY(k) * (h / TILE.timber));
  return g;
}
/**
 * The open rail: { bone: [cap], timber: [stanchions, mid rail, covering board] }. `far` builds the far version's: the cap
 * and the covering board as they are, a plain stanchion at every place (every other one on the phone tier), no mid rail.
 */
function railGeometry(phone, far = false) {
  const B = shell(); const W = shell(); const posts = []; let count = 0;
  for (const r of railRuns(phone)) {
    const N = runNormals(r);
    const base = r.pts.map((p) => r.base(Math.min(p[1], Z1))); const cap = base.map((b) => b + (r.straight ? RAIL_H - 0.04 : RAIL_H));
    const line = (off, ys) => r.pts.map((p, k) => [p[0] + N[k][0] * off, ys[k], p[1] + N[k][2] * off]);
    const add = (ys, d) => ys.map((y) => y + d);
    // the cap: a whalebone rail 0.16 m wide and 0.07 m deep
    B.ribbon(line(0.08, add(cap, 0.07)), line(-0.08, add(cap, 0.07)), [0, 1, 0], TILE.bone); B.ribbon(line(0.08, cap), line(0.08, add(cap, 0.07)), N, TILE.bone); B.ribbon(line(-0.08, cap), line(-0.08, add(cap, 0.07)), N.map((q) => [-q[0], 0, -q[2]]), TILE.bone);
    if (!far) B.ribbon(line(0.08, cap), line(-0.08, cap), [0, -1, 0], TILE.bone);
    // the mid rail: a flat timber batten half way up
    if (!far) { const mid = base.map((b, k) => (b + cap[k]) / 2); W.ribbon(line(0.025, mid), line(0.025, add(mid, 0.07)), N, TILE.timber); W.ribbon(line(-0.025, mid), line(-0.025, add(mid, 0.07)), N.map((q) => [-q[0], 0, -q[2]]), TILE.timber); }
    // the covering board: from the hull's outer face in to 0.14 m inside the rail, and its inboard face down to the deck
    if (!r.straight) { const outer = r.out.map((p, k) => [p[0], base[k], p[1]]); W.ribbon(outer, line(-COVER_IN, base), [0, 1, 0], TILE.timber); W.ribbon(line(-COVER_IN, base), line(-COVER_IN, base.map(() => r.deck)), N.map((q) => [-q[0], 0, -q[2]]), TILE.timber); }
    // stanchions: one at each end, and one about every 1.2 m between (every other one in the far version)
    let len = 0; const cum = [0]; for (let k = 1; k < r.pts.length; k++) { len += Math.hypot(r.pts[k][0] - r.pts[k - 1][0], r.pts[k][1] - r.pts[k - 1][1]); cum.push(len); }
    const n = Math.max(1, Math.round(len / (far && phone ? RAIL_STEP * 2 : RAIL_STEP)));
    for (let i = 0; i <= n; i++) {
      const s = (len * i) / n; let k = 1; while (k < cum.length - 1 && cum[k] < s) k++;
      const f = cum[k] > cum[k - 1] ? (s - cum[k - 1]) / (cum[k] - cum[k - 1]) : 0; const mix = (a, b) => a + (b - a) * f;
      const x = mix(r.pts[k - 1][0], r.pts[k][0]); const z = mix(r.pts[k - 1][1], r.pts[k][1]); const y0 = mix(base[k - 1], base[k]); const h = mix(cap[k - 1], cap[k]) - y0;
      posts.push(stanchion(h, phone || far).translate(x, y0, z)); count++;
    }
  }
  // the port's two stanchions: stouter, and a hand higher than the rail (the gap between them is the way aboard)
  for (const z of [GH, GZ0]) { const x = MID_X - railHalfAt(z); posts.push(stanchion(RAIL_H + 0.22, phone || far, 1.6).translate(x, plankY(z), z)); count++; }
  return { bone: B.geo(), timber: [W.geo(), ...posts], stanchions: count };
}
/** A ladder as timber: two stringers from the lower deck to the upper, and a tread at each of the logic's four steps between. */
function ladderGeometry(lad, phone) {
  const T = []; const r = lad.rect; const top = lad.top; const foot = top - lad.treads * lad.rise; const dir = lad.dir;
  const zFoot = lad.head + dir * (lad.landing + (lad.treads - 1) * lad.run); // where the lowest tread's nose meets the lower deck
  for (const x of [r.minX + 0.04, r.maxX - 0.04]) T.push(strand('timber', [x, foot, zFoot], [x, top, lad.head], 0.045, 4));
  for (let j = 1; j < lad.treads; j++) { const y = top - j * lad.rise; const z0 = lad.head + dir * (j - 1) * lad.run; const z1 = lad.head + dir * j * lad.run; T.push(slab('timber', r.minX + 0.04, r.maxX - 0.04, y - 0.04, y, Math.min(z0, z1) + 0.02, Math.max(z0, z1) - 0.02)); }
  return T;
}
/**
 * A companion stair as timber (the dock round; the owner, 2026-11-30: "two stairs going up to it, one on each side, instead
 * of ladders"): the logic's own stair (dockmap.js POOP_STAIRS: twelve rises on a 0.26 m going, 38 degrees, smooth), drawn
 * as a proper ship's stair - two deep stringers, eleven treads with open risers and a landing board at its head, and a
 * hand-rail down each side on newel posts. Each tread's top is the height the warden's feet are at as he crosses its middle.
 * Each tread is a top, a nosing and an underside (no back or ends: six triangles, where a box is twelve): the deck's view, which
 * holds both stairs, has no triangles to spare. Two newels a side.
 */
export const STAIR_RAIL = 0.92;
const LEAN_TREADS = true;
function stairGeometry(st, phone) {
  const T = []; const r = st.rect; const top = st.top; const dir = st.dir; const foot = top - st.treads * st.rise;
  const zHead = st.head + dir * st.landing; const zFoot = st.head + dir * (st.landing + st.treads * st.run);
  const zAt = (m) => st.head + dir * m; const x0 = r.minX + 0.05; const x1 = r.maxX - 0.05;
  for (const x of [r.minX + 0.03, r.maxX - 0.03]) {
    T.push(strand('timber', [x, foot + 0.02, zFoot], [x, top - 0.06, zHead], 0.085, 4)); // the stringer
    T.push(strand('timber', [x, foot + STAIR_RAIL, zFoot], [x, top + STAIR_RAIL, zHead], 0.034, 4)); // the hand-rail, on the pitch (it meets the breastwork's own rail at the head)
    const posts = [[foot, zFoot], [top, zHead]]; // a newel at its foot and at its head
    for (const [y, z] of posts) T.push(strand('timber', [x, y, z], [x, y + STAIR_RAIL + 0.03, z], 0.042, 4));
  }
  const quad = (a, b, c, d) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([...a, ...b, ...c, ...d], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, (x1 - x0) / TILE.timber, 0, (x1 - x0) / TILE.timber, 0.3, 0, 0.3], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); g.computeVertexNormals(); return g; };
  for (let j = 1; j < st.treads; j++) { // open risers: nothing stands between one tread and the next
    const y = top - j * st.rise; const za = zAt(st.landing + (j - 0.55) * st.run); const zb = zAt(st.landing + (j + 0.55) * st.run);
    if (LEAN_TREADS) T.push(quad([x0, y, zb], [x1, y, zb], [x1, y, za], [x0, y, za]), quad([x0, y - 0.06, zb], [x1, y - 0.06, zb], [x1, y, zb], [x0, y, zb]), quad([x0, y - 0.06, za], [x1, y - 0.06, za], [x1, y - 0.06, zb], [x0, y - 0.06, zb])); // its top, its nosing and its underside (seen from the deck below, a stair shows the undersides of its treads)
    else T.push(slab('timber', x0, x1, y - 0.045, y, Math.min(za, zb), Math.max(za, zb)));
  }
  T.push(slab('timber', x0, x1, top - 0.045, top, Math.min(st.head, zAt(st.landing + 0.45 * st.run)), Math.max(st.head, zAt(st.landing + 0.45 * st.run)))); // the landing board at its head
  return T;
}
/** A stair's tread heights, top tread first (probe and tests). */
export function stairTreads(st) { const out = []; for (let j = 1; j < st.treads; j++) out.push(st.top - j * st.rise); return out; }
/** The stair's pitch, degrees. */
export function stairPitch(st) { return Math.atan2(st.rise, st.run) * 180 / Math.PI; }
/** The ladders' tread heights above their lower deck, top tread first (probe and tests). */
export function ladderTreads(lad) { const out = []; for (let j = 1; j < lad.treads; j++) out.push(lad.top - j * lad.rise); return out; }

// ---- the deck seams (the owner, 2026-11-30: "fix the seams between the main deck and the poop deck and forecastle. you can
// see thru the seam") -------------------------------------------------------------------------------------------------
// Each break's bulkhead stopped 30 mm short of the hull's plan (and 50 mm short of the lapped skin at the deck's level), and
// above it the raised deck's covering board ended open at the break. The hull's planking is one-sided, drawn to be seen from
// outboard, so through that slot and that open end the eye passed into the space between the cabin (or the forecastle) and
// the side and out through the planking's unlit back: fog and water in a bright line down each corner of both breaks. Each
// corner is closed now by one flat end face in the bulkhead's own plane, from the bulkhead's edge out to the lapped skin as
// it is drawn (strake by strake, on the loft's own points and normals), and above the raised deck from the covering board's
// inboard edge out to the skin, up to the covering board's top: the end of the topside's planking, in the bulkhead's timber.
// The box faces it buries (each bulkhead's outboard ends, its head under the coaming and the covering board, the forecastle
// bulkhead's forward face into the closed space) are left out of the boxes, so the closing costs close to nothing.
/** Which faces of a BoxGeometry (px nx py ny pz nz, three's own group order) are left out. */
const BOX_FACES = ['px', 'nx', 'py', 'ny', 'pz', 'nz'];
function openBox(g, drop) {
  const idx = g.index.array; const keep = [];
  for (const gr of g.groups) if (!drop.includes(BOX_FACES[gr.materialIndex])) for (let k = gr.start; k < gr.start + gr.count; k++) keep.push(idx[k]);
  g.setIndex(keep); g.clearGroups(); return g;
}
/** The bulkheads' buried faces: the forecastle's (one box) and the poop's (its port piece, its starboard piece, the lintel over the doorway). */
export const BREAK_DROPS = Object.freeze({ fc: Object.freeze(['px', 'nx', 'py', 'nz']), poopPort: Object.freeze(['nx', 'py']), poopStbd: Object.freeze(['px', 'py']), lintel: Object.freeze(['py']) });
/** How far a bulkhead stands in from the hull's plan at each side (its own edge). */
const BULKHEAD_IN = 0.03;
/**
 * The four closing faces, as data: for each break ('poop', 'fc') and side (-1 west, 1 east), z (the bulkhead's face toward
 * the main deck), facing (-1 forward, 1 aft), and two ribbons as [outer, inner] point pairs from the bottom up: `low`, from
 * the main deck to the raised deck's level, between the lapped skin and the bulkhead's edge; `high`, from there to the
 * covering board's top, between the skin and the covering board's inboard edge. `skin` is the skin's own points at that
 * station (main loft and raised topside), `bulkheadX` and `coverX` the two inboard edges, `top` the covering board's top.
 */
export function breakEnds(phone) {
  const n = HULL.strakes[phone ? 'phone' : 'desktop']; const m = HULL.topStrakes[phone ? 'phone' : 'desktop']; const lap = 0.045;
  const cols = hullCols(phone); const o = outline(phone);
  const main = loftGrid(cols.length, strakeRows(n), mainPoint(cols), hullRef);
  const runs = railRuns(phone).filter((r) => !r.straight);
  const out = [];
  for (const [kind, z, deckY, hi] of [['poop', POOP_BREAK_Z, POOP_Y, poopTop], ['fc', FC_BREAK_Z, FC_Y, fcTop]]) {
    for (const side of [-1, 1]) {
      const at = (P) => Math.abs(P[1] - z) < 1e-9 && (P[0] - MID_X) * side > 0;
      const im = cols.findIndex((f) => at(f(1)));
      // the raised topside's own loft and its column at the break
      const [a, b] = kind === 'poop' ? o.poop : side < 0 ? o.fcWest : o.fcEast;
      const raise = loftGrid(b - a + 1, upRows(m), raisePoint(o, a, hi), hullRef);
      const ir = o.P.slice(a, b + 1).findIndex(at);
      // the skin from the main deck's covering board up: the main loft's top edge, then each raised strake's lower and upper
      // edge (a point within a millimetre of the last is the same point). Below the covering board nothing need close: the
      // main deck's covering board covers its own end there, and nothing reaches it from outboard.
      const skin = [];
      const put = (p) => { const q = skin[skin.length - 1]; if (!q || Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-3) skin.push([p[0], p[1]]); };
      put(skinHi(main.G, main.N, im, n - 1, lap));
      for (let s = 0; s < m; s++) { put(skinLo(raise.G, raise.N, ir, s, lap)); put(skinHi(raise.G, raise.N, ir, s, lap)); }
      // the covering board's inboard edge at the break, as railGeometry lays it (the raised deck's run, its end at the break)
      const run = runs.find((r) => r.deck === deckY && r.out.some(at));
      const k = run.out.findIndex(at); const N = runNormals(run)[k];
      const coverX = run.pts[k][0] - N[0] * COVER_IN; const top = run.base(Math.min(z, Z1));
      const bulkheadX = MID_X + side * (hullHalfBreadthAt(z) - BULKHEAD_IN);
      // the skin at the raised deck's level, and the two ribbons
      const xAt = (y) => { for (let j = 1; j < skin.length; j++) if (skin[j][1] >= y) { const p = skin[j - 1]; const q = skin[j]; return q[1] === p[1] ? q[0] : p[0] + (q[0] - p[0]) * (y - p[1]) / (q[1] - p[1]); } return skin[skin.length - 1][0]; };
      const low = [...skin.filter((p) => p[1] < deckY - 1e-3), [xAt(deckY), deckY]].map(([x, y]) => [[x, y], [bulkheadX, y]]);
      const high = [[xAt(deckY), deckY], ...skin.filter((p) => p[1] > deckY + 1e-3 && p[1] < top - 1e-3), [skin[skin.length - 1][0], top]].map(([x, y]) => [[x, y], [coverX, y]]);
      out.push({ kind, side, z, facing: kind === 'poop' ? -1 : 1, deckY, top, bulkheadX, coverX, skin, low, high });
    }
  }
  return out;
}
/** The closing faces' triangles on a tier: two a quad of each ribbon. */
export function breakEndTris(phone) { return breakEnds(phone).reduce((t, e) => t + 2 * (e.low.length - 1) + 2 * (e.high.length - 1), 0); }
/** The triangles the bulkheads no longer carry (two a face left out). */
export const BREAK_DROPPED = 2 * Object.values(BREAK_DROPS).reduce((t, d) => t + d.length, 0);
/** The closing faces as timber: two ribbons a corner, in the bulkhead's plane, facing the main deck. */
function breakEndGeometry(phone) {
  const S = shell();
  for (const e of breakEnds(phone)) for (const rib of [e.low, e.high]) S.ribbon(rib.map(([p]) => [p[0], p[1], e.z]), rib.map(([, q]) => [q[0], q[1], e.z]), [0, 0, e.facing], TILE.timber);
  return S.geo();
}

function timberGeometry(phone) {
  const T = [];
  // the two breaks (the ship round): a panelled bulkhead across the ship under each raised deck's forward or after edge,
  // from the main deck up to that deck, as wide as the hull is there
  // (the dock round: the poop's is the captain's cabin's forward bulkhead now, 2.44 m high, with the doorway for its double doors
  // left open in the middle of it (dockmap.js CABIN_DOOR); cabin.js hangs the doors and builds the room behind)
  // (the deck seams: each corner closed by its end face, breakEndGeometry, and the faces that buries left out of the boxes, BREAK_DROPS)
  const B = BREAK_DROPS;
  { const z = FC_BREAK_Z; const h = hullHalfBreadthAt(z) - BULKHEAD_IN; T.push(openBox(box('timber', MID_X - h, MID_X + h, DECK_Y, FC_Y, z - 0.1, z), B.fc)); }
  { const z = POOP_BREAK_Z; const h = hullHalfBreadthAt(z) - BULKHEAD_IN; const D = CABIN_DOOR.rect;
    T.push(openBox(box('timber', MID_X - h, D.minX, DECK_Y, POOP_Y, z, z + 0.1), B.poopPort), openBox(box('timber', D.maxX, MID_X + h, DECK_Y, POOP_Y, z, z + 0.1), B.poopStbd), openBox(box('timber', D.minX, D.maxX, DECK_Y + CABIN_DOOR.h, POOP_Y, z, z + 0.1), B.lintel)); }
  T.push(breakEndGeometry(phone));
  // the poop's two companion stairs and the forecastle's ladder, and the open rail's stanchions, mid rail and covering board
  for (const st of POOP_STAIRS) T.push(...stairGeometry(st, phone));
  T.push(...ladderGeometry(FC_LADDER, phone));
  T.push(...railGeometry(phone).timber);
  // the sails addendum: the fore mast and the mizzen, their tops, the fore yards, the spanker's gaff and boom
  T.push(...barkSpars(phone));
  // the knightheads either side of the stem, and a cathead each side of the bow
  const zc = BOW_Z - 3.2;
  for (const side of [-1, 1]) {
    T.push((phone ? slab : chamfer)('timber', MID_X + side * 0.29 - 0.1, MID_X + side * 0.29 + 0.1, fcTop(STEM_Z) - 0.3, fcTop(STEM_Z) + 0.4, STEM_Z + 0.12, STEM_Z + 0.5, 0.02));
    const xi = MID_X + side * (hullHalfBreadthAt(zc) - 0.5); const xo = MID_X + side * (hullHalfBreadthAt(zc) + 0.95);
    T.push((phone ? slab : chamfer)('timber', Math.min(xi, xo), Math.max(xi, xo), fcTop(zc) + 0.02, fcTop(zc) + 0.24, zc - 0.11, zc + 0.11, 0.02));
  }
  // the gangplank's stringers, cleats, stanchions, bearers and toe
  T.push(...gangTimber(phone));
  // the gangway head's lamp post, on its seat just forward of the port, stepped on the deck inside the rail
  T.push(chamfer('timber', LAMP0[0] - 0.03, LAMP0[0] + 0.03, DECK_Y, LAMP0[1] - 0.2, LAMP0[2] - 0.03, LAMP0[2] + 0.03, 0.008));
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
  T.push(box('timber', 13.42, 13.5, DECK_Y, DECK_Y + 1.5, -27.04, -26.96));
  // the channels: a board outboard of the rail each side abreast the mast, where the shrouds come down to their deadeyes
  for (const side of [-1, 1]) { const x = sideX(side, CH - 0.17, MAST.z) - side * 0.03; T.push(chamfer('timber', Math.min(x, x + side * (CHANNEL + 0.03)), Math.max(x, x + side * (CHANNEL + 0.03)), CH - 0.2, CH - 0.14, MAST.z - 2.25, MAST.z + 2.25, 0.012)); }
  // blocks: a shell at each yardarm and three at the masthead (fewer on the phone tier)
  for (const p of blockSeats(phone)) { const b = new THREE.SphereGeometry(0.075, phone ? 5 : 6, phone ? 3 : 4); b.scale(0.62, 1.25, 1); b.translate(p[0], p[1], p[2]); T.push(b); }
  return T;
}

// the yards: [height above the deck, length]; a sail hangs from each, and drops in order (SAILS.start)
const YARDS = Object.freeze([[5.4, 7.8], [8.4, 5.8], [10.9, 4.0]]);
const SAIL = Object.freeze([{ w: 7.4, h: 3.2 }, { w: 5.4, h: 2.6 }, { w: 3.6, h: 1.9 }]);
const CHANNEL = 0.36; // how far a channel stands out from the hull
const SHROUD_Z = [-1.8, -0.6, 0.6, 1.8];
const STEM_HEAD_Y = () => fcTop(STEM_Z) + 0.45;
const CH = TOP + 0.2; // the channels' line: just above the covering board, outboard of the open rail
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
const LAMP0 = [PLACES.gangwayLamp.x, 4.4, PLACES.gangwayLamp.z]; // the gangway head's lamp: on a post inside the rail, just forward of the port (dockart.js LIGHT_SEATS deck 3)
const SHIP_LAMPS = [LAMP0, [MAST.x + 0.55, DECK_Y + 3.0, MAST.z], [13.45, DECK_Y + 1.5, -27]];

function boneGeometry(phone) {
  // the ship round: the whalebone rail is the cap of an open rail (railGeometry), round the whole ship on her sheer and
  // across both breaks; the transom's two mouldings (the whaleboats have their own painted draw now, and the hand-lines' pale edge is gone: the critic fix round)
  const B = [railGeometry(phone).bone];
  // the transom: a whalebone band at the main deck's line and a carved arch board under the taffrail, so the stern is not a blank wall from the quay
  const tLine = (y, in0, lift0) => { const t = (y - HULL_Y0) / (railY(Z1) - HULL_Y0); const e = sternBody(t) - HULL.quarter - in0; const P = []; for (let k = 0; k <= 4; k++) { const x = MID_X - e + 2 * e * (k / 4); P.push([x, y, transomZ(x, t) + lift0]); } return P; };
  B.push(moulding(tLine(DECK_Y - 0.05, 0.3, 0.05), 'bead', { out: [0, 0, 1], kind: 'bone', scale: 1.5 }));
  B.push(moulding(tLine(poopTop(Z1) - 0.3, 0.5, 0.06), 'ogee', { out: [0, 0, 1], kind: 'bone', scale: 1.6 }));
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
  const topY = DECK_Y + 11.4; const top = CH;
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
      for (const [y, len] of YARDS) R.push(line('tarredRope', [MAST.x + side * (len / 2 - 0.12), DECK_Y + y - 0.2, MAST.z - 0.34], [MID_X + side * railHalfAt(MAST.z + 5 + y * 0.35), capY(MAST.z + 5 + y * 0.35) + 0.07, MAST.z + 5 + y * 0.35], 0.012, 4));
    }
    // a footrope under each yard, and the lookout's hoop at the masthead on its stay
    for (const [y, len] of (phone ? [] : YARDS)) R.push(line('tarredRope', [MAST.x + side * 0.2, DECK_Y + y - 0.12, MAST.z - 0.3], [MAST.x + side * (len / 2 - 0.2), DECK_Y + y - 0.42, MAST.z - 0.3], 0.011, 4));
    const hoop = new THREE.TorusGeometry(0.27, 0.02, 3, phone ? 7 : 10); hoop.rotateX(Math.PI / 2); hoop.translate(MAST.x + side * 0.36, DECK_Y + 12.02, MAST.z); R.push(hoop);
    R.push(line('tarredRope', [MAST.x + side * 0.58, DECK_Y + 11.2, MAST.z], [MAST.x + side * 0.62, DECK_Y + 12.02, MAST.z], 0.016, 4));
  }
  // iron bands round the mast
  for (const y of (phone ? [3.0, 8.0] : [1.2, 3.0, 4.6, 8.0, 9.9])) { const r = 0.3 - 0.12 * (y / 12) + 0.012; const b = new THREE.CylinderGeometry(r, r, 0.08, phone ? 8 : 12, 1, true); b.translate(MAST.x, DECK_Y + y, MAST.z); R.push(b); }
  R.push(...gangRope(phone)); // sea-3: the gangplank's manropes, lashings and sling
  // K1 (the critic fix round): two rope fenders hung over her stern on lanyards from the taffrail, between her transom and the quay's capping log
  for (const x of STERN_FENDERS) {
    // (the follow-up: they hang in the open water between her transom and the quay's face, their feet just clear of the swell)
    const ty = (y) => (y - HULL_Y0) / (railY(Z1) - HULL_Y0); const zf = transomZ(x, ty(0.3)) + 0.16;
    const f = new THREE.CylinderGeometry(0.13, 0.13, 0.6, 5); { const uv = f.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * 1.5); } f.translate(x, 0.32, zf); R.push(f);
    R.push(line('tarredRope', [x, poopTop(Z1) + 0.02, transomZ(x, 1) + 0.05], [x, 0.62, zf], 0.012, 3));
  }
  // stays fore and aft, and the bowsprit's own
  const bs = (f) => BOWSPRIT[0].map((v, i) => v + (BOWSPRIT[1][i] - v) * f); // a point along the bowsprit
  // the sails addendum: with three masts the head stays lead from the fore mast (the two the jibs hang on, and the forestay to the stem head), and the mizzen's stay leads forward to the main mast
  for (const [a, b] of JIB_STAYS()) R.push(line('tarredRope', a, b, 0.024, 4));
  R.push(line('tarredRope', FORE_TOP, [MID_X, STEM_HEAD_Y(), STEM_Z + 0.2], 0.03, 4));
  R.push(line('tarredRope', MIZ_TOP, [MAST.x, DECK_Y + 6.4, MAST.z], 0.024, 4));
  R.push(line('tarredRope', bs(0.86), [MID_X, BOBSTAY_Y, stemZAt((BOBSTAY_Y - HULL_Y0) / (railY(STEM_Z) - HULL_Y0)) - 0.2], 0.03, 4)); // the bobstay, bowsprit to the stem above the water
  // the best bower, catted on the west bow (the pier's side): shank, stock, crown and arms, hung from the cathead on its ring
  { const zc = BOW_Z - 3.2; const ax = MID_X - (hullHalfBreadthAt(zc) + 0.8); const ay = fcTop(zc) + 0.02; const sd = phone ? 4 : 6;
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
  const p = g.attributes.position; const uv = g.attributes.uv; const hang = [];
  for (let k = 0; k < p.count; k++) {
    const u = p.getX(k) / w + 0.5; const v = 0.5 - p.getY(k) / h; // v 0 at the yard, 1 at the foot
    const col = Math.round(u * cloths * 2); const mid = col % 2 === 1; // odd columns are a cloth's middle, even ones its seams
    const q = hungAt(i, u, v, phone);
    p.setXYZ(k, q[0], q[1], q[2] + (mid ? (phone ? 0.035 : 0.022) * Math.sin(Math.PI * Math.min(1, v + 0.08)) : 0)); // top edge on the yard
    uv.setXY(k, uv.getX(k) * (w / TILE.canvas), uv.getY(k) * (h / TILE.canvas));
    hang.push(v, q[3]);
  }
  g.setAttribute('aHang', new THREE.Float32BufferAttribute(hang, 2)); // x: how far down the cloth a vertex is (the stir's weight); y: its fold's shade
  g.computeVertexNormals();
  if (phone) return g;
  const parts = [g];
  const bandV = 0.32;
  const band = new THREE.PlaneGeometry(w * 0.98, 0.07, cloths * 2, 1); // the reef band: a doubled strip standing a finger proud of the cloth
  const bp = band.attributes.position; const buv = band.attributes.uv; const bh = [];
  for (let k = 0; k < bp.count; k++) { const u = 0.01 + 0.98 * (bp.getX(k) / (w * 0.98) + 0.5); const q = hungAt(i, u, bandV - bp.getY(k) / h, phone); bp.setXYZ(k, q[0], q[1], q[2] + 0.03); buv.setXY(k, buv.getX(k) * (w / TILE.canvas), 0.5); bh.push(bandV, q[3] * 0.94); }
  band.setAttribute('aHang', new THREE.Float32BufferAttribute(bh, 2)); band.computeVertexNormals(); parts.push(band);
  for (let c = 1; c < cloths; c++) { // reef points: a short end of line hanging at each seam
    const q = hungAt(i, c / cloths, bandV, phone); const x = q[0]; const bandY = q[1]; const z = q[2] + 0.04;
    { const pt = strand('canvas', [x, bandY, z], [x + 0.015, bandY - 0.3, z + 0.01], 0.012, 3); pt.setAttribute('aHang', new THREE.Float32BufferAttribute(new Array(pt.attributes.position.count).fill(0).flatMap(() => [0.36, 0.9]), 2)); parts.push(pt); }
  }
  return mergeCloth(parts);
}
/**
 * Where a point of main-mast sail `i` hangs, in the sail's own space (the yard at y 0, x across, z fore and aft): u is 0..1
 * across, v 0 at the yard and 1 at the foot. The canvas follow-up: slack cloth, not a set sail. The clews are hauled a
 * little up so the foot hangs in a swag between them, the foot is gathered narrower than the head, the cloth lies in
 * upright folds that deepen toward the foot (kept forward of the mast), and the foot's edge curls. Returns [x, y, z, shade].
 */
function hungAt(i, u, v0, phone) {
  const { w, h } = SAIL[i]; const v = Math.max(0, Math.min(1, v0));
  const wave = Math.sin(Math.PI * (phone ? CLOTH.foldsPhone : CLOTH.folds) * u + 0.9 + i);
  const swag = Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.7); const foot = v > 0.999 ? 1 : 0;
  return [(u - 0.5) * w * (1 - CLOTH.gather * v), -h * v * (1 - CLOTH.clewUp * (1 - swag)) + foot * CLOTH.curl * 0.35,
    (CLOTH.fold - 0.04 * i) * Math.pow(v, 0.8) * (wave - 0.7) - foot * CLOTH.curl, 1 - CLOTH.shade * v * (0.5 - 0.5 * wave)];
}
/** Merges pieces of canvas into one geometry, keeping `aHang` (engraving.js mergeGeo carries position, normal and uv only, so a merged sail lost its stir). */
function mergeCloth(list) {
  const g = mergeGeo(list); const hang = [];
  for (const q of list) { const a = q.attributes.aHang; for (let k = 0; k < q.attributes.position.count; k++) hang.push(a ? a.getX(k) : 0, a ? a.getY(k) : 1); }
  g.setAttribute('aHang', new THREE.Float32BufferAttribute(hang, 2));
  return g;
}

// ---- the sails addendum (the owner, 2026-11-29: "the ship need more sails. a jib, a spinakker and two mainsails
// instead of just one", after a painting of a three-masted whaling bark; "hung loose to dry") ------------------------
// She is a bark now: a fore mast and the main mast square-rigged (course, topsail, topgallant each), a mizzen on the
// poop carrying the spanker on its gaff and boom with a gaff topsail over it, two jibs on stays to the bowsprit, and
// three whaleboats on davits along her seaward side. Moored in still fog, all her canvas is let down and hangs slack to
// dry: nothing is set or filled. Low-poly: a sail is a few quads; all the new canvas is one draw; the new spars ride the
// timber's draw and the boats the rail's; the new rigging is line segments (one draw, no triangles).
const FORE = PLACES.foreMast; const MIZ = PLACES.mizzenMast;
const FORE_H = 11.2; const MIZ_H = 10; // the fore mast's height above the main deck, the mizzen's above the poop
const FORE_YARDS = Object.freeze([[5.0, 7.2], [7.8, 5.4], [10.1, 3.7]]); // [height above the deck, length]
const FORE_SAIL = Object.freeze([{ w: 6.8, h: 3.0 }, { w: 5.0, h: 2.4 }, { w: 3.3, h: 1.8 }]);
const HUNG = SAIL_DRY.hung; // how far down a square sail hangs while she is moored
/** The canvas follow-up (the owner: the sails read as flat dark-grey boards): how slack cloth hangs. Folds in half-waves across a square sail; lengths in metres; `clewUp` and `gather` are parts of the sail's drop and width; `shade` is how much darker a fold's hollow is at the foot. */
const CLOTH = Object.freeze({ folds: 4, foldsPhone: 3, fold: 0.26, curl: 0.12, clewUp: 0.2, gather: 0.14, shade: 0.4 });
/** The canvas's look: a warm off-white, a greyer and darker foot and seams, and the fog's own light coming through the cloth (no light is added: the term is the scene's fog colour times the cloth's own). */
const CANVAS_LOOK = Object.freeze({ tint: 0xfff4e0, through: 0.42, foot: 0.2, seam: 0.2, footTone: [0.9, 0.93, 0.97] });
/** How many of the main mast's sails a tier carries: the phone drops the topgallant (the owner, the canvas follow-up). */
const mainSails = (phone) => (phone ? 2 : SAIL.length);
const GAFF = Object.freeze({ throat: [MIZ.x, POOP_Y + 6.0, MIZ.z + 0.25], peak: [MIZ.x, POOP_Y + 8.2, MIZ.z + 4.4] });
const BOOM = Object.freeze({ tack: [MIZ.x, POOP_Y + 2.4, MIZ.z + 0.25], clew: [MIZ.x, POOP_Y + 2.4, MIZ.z + 5.9] });
const FORE_TOP = [FORE.x, DECK_Y + FORE_H - 0.6, FORE.z]; const MIZ_TOP = [MIZ.x, POOP_Y + MIZ_H - 0.4, MIZ.z];
const bsAt = (f) => BOWSPRIT[0].map((v, i) => v + (BOWSPRIT[1][i] - v) * f); // a point along the bowsprit
const JIB_STAYS = () => [[FORE_TOP, bsAt(0.5)], [[FORE.x, DECK_Y + FORE_H - 1.6, FORE.z], bsAt(0.93)]];
/** The whaleboats: [z of the boat's middle]. All three hang on the seaward (east) side: the pier stands 1.2 m off her west side, and a boat there would hang over the pier's own walk. */
const BOATS = Object.freeze([-20.6, -10.2, -4.3]);
export const BOAT = Object.freeze({ len: 5.6, beam: 1.5, depth: 0.55 });
const boatSeat = (z) => ({ x: MID_X + hullHalfBreadthAt(z) + 0.3 + BOAT.beam / 2, y: topsideAt(z) + 0.2, z });

/**
 * A piece of canvas hung between four corners (head: tl, tr; foot: bl, br), as a small grid of quads: the foot sags
 * between its corners and the cloth lies in soft upright folds that deepen toward the foot; the foot's edge curls.
 * `across` is the way the folds stand out of the cloth's own plane; `bias` leans them to one side (a square sail's are
 * kept forward of its mast). `aHang` is [0 along the head and 1 at the foot (the stir's weight), the fold's shade].
 */
function hungCloth(tl, tr, bl, br, { nu = 3, nv = 3, sag = 0.25, fold = 0.07, across = [0, 0, 1], folds = 2.5, curl = 0, phase = 0.6, bias = 0 } = {}) {
  const pos = []; const uv = []; const hang = []; const idx = [];
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const wide = Math.hypot(tr[0] - tl[0], tr[1] - tl[1], tr[2] - tl[2]) || Math.hypot(br[0] - bl[0], br[1] - bl[1], br[2] - bl[2]); const deep = Math.hypot(bl[0] - tl[0], bl[1] - tl[1], bl[2] - tl[2]);
  const deepen = Math.min(1, fold / 0.12);
  for (let j = 0; j <= nv; j++) for (let i = 0; i <= nu; i++) {
    const u = i / nu; const v = j / nv; const q = mix(mix(tl, tr, u), mix(bl, br, u), v);
    const wave = Math.sin(Math.PI * folds * u + phase); const foot = j === nv ? curl : 0;
    const f = fold * Math.pow(v, 0.8) * (wave - bias) - foot;
    pos.push(q[0] + across[0] * f, q[1] - sag * v * v * Math.pow(Math.max(0, Math.sin(Math.PI * u)), 0.7) + foot * 0.35 + across[1] * f, q[2] + across[2] * f);
    uv.push((u * wide) / TILE.canvas, (v * deep) / TILE.canvas); hang.push(v, 1 - CLOTH.shade * deepen * v * (0.5 - 0.5 * wave));
  }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = j * (nu + 1) + i; const b = a + 1; const c = a + nu + 1; const d = c + 1; idx.push(a, c, b, b, c, d); }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('aHang', new THREE.Float32BufferAttribute(hang, 2));
  g.setIndex(idx); g.computeVertexNormals();
  return g;
}
/** A square sail hung from its yard at (x, y, z): its clews hauled a little up and in, the foot in a swag between them. `low` is the phone's and the far ship's simpler cloth. */
function hungSquare(q, i, x, y, z, low) {
  const foot = q.w * (0.5 - CLOTH.gather / 2); const clew = q.h * HUNG * (1 - CLOTH.clewUp);
  return hungCloth([x - q.w / 2, y, z], [x + q.w / 2, y, z], [x - foot, y - clew, z + 0.05], [x + foot, y - clew, z + 0.05],
    low ? { nu: 4, nv: 3, sag: q.h * HUNG * CLOTH.clewUp, fold: 0.2 - 0.03 * i, folds: 2, curl: 0.08, phase: 0.5 + i, bias: 0.7 }
      : { nu: 8, nv: 4, sag: q.h * HUNG * CLOTH.clewUp, fold: CLOTH.fold - 0.04 * i, folds: CLOTH.folds, curl: CLOTH.curl, phase: 0.4 + i, bias: 0.7 });
}
/**
 * The canvas hung out to dry, but for the main mast's sails (they fall at cast-off, so they are their own meshes): the
 * fore mast's square sails, two jibs, the spanker and its gaff topsail. The phone tier carries simpler cloths and no
 * topgallant (the owner, the canvas follow-up); `far` is the far ship's (simple cloths, the tier's own sails).
 * Returns { geo: [...], count: { square, jibs, spanker, gaffTopsail } }.
 */
function hungCanvas(phone, far = false) {
  const C = []; const low = phone || far; const squares = phone ? FORE_SAIL.slice(0, 2) : FORE_SAIL;
  squares.forEach((q, i) => C.push(hungSquare(q, i, FORE.x, DECK_Y + FORE_YARDS[i][0] - 0.06, FORE.z - 0.38, low)));
  // the jibs: each hoisted on its stay, its sheet let go, so the cloth hangs off the stay in loose folds and the clew droops aft of the tack
  JIB_STAYS().forEach(([a, b], k) => { const on = (t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t]; const head = on(0.14); const tack = on(0.9);
    C.push(hungCloth(head, head, tack, [tack[0], tack[1] + 0.2, tack[2] + 3.9], low ? { nu: 2, nv: 3, sag: 0.5, fold: 0.2, across: [1, 0, 0], folds: 1.5, phase: k } : { nu: 3, nv: 4, sag: 0.7, fold: 0.26, across: [1, 0, 0], folds: 2.5, curl: 0.1, phase: k })); });
  // the spanker, brailed slack between its gaff and boom, and the gaff topsail over it
  C.push(hungCloth(GAFF.throat, [GAFF.peak[0], GAFF.peak[1] - 0.1, GAFF.peak[2] - 0.15], [BOOM.tack[0], BOOM.tack[1] + 0.12, BOOM.tack[2]], [BOOM.clew[0], BOOM.clew[1] + 0.75, BOOM.clew[2] - 1.3], low ? { sag: 0.4, fold: 0.22, across: [1, 0, 0], folds: 2 } : { nu: 6, nv: 4, sag: 0.5, fold: 0.28, across: [1, 0, 0], folds: 3.5, curl: 0.1 }));
  C.push(hungCloth(MIZ_TOP, MIZ_TOP, [GAFF.throat[0], GAFF.throat[1] + 0.3, GAFF.throat[2]], [GAFF.peak[0], GAFF.peak[1] + 0.25, GAFF.peak[2] - 0.3], low ? { nu: 2, nv: 2, sag: 0.2, fold: 0.1, across: [1, 0, 0], folds: 1.5 } : { nu: 3, nv: 3, sag: 0.3, fold: 0.14, across: [1, 0, 0], folds: 2.5 }));
  return { geo: C, count: { square: squares.length, jibs: 2, spanker: 1, gaffTopsail: 1 } };
}
/** The new spars, for the timber's draw: the fore mast and the mizzen, a top on each, the fore mast's three yards, the spanker's gaff and boom. */
function barkSpars(phone, far = false) {
  // K9 (the critic fix round): the fore mast and the mizzen were five- and six-sided, and close to (the mizzen from the taffrail) they
  // read as square posts. Both are true eight-sided spars on both tiers, tapered as they were, shaded round by their own normals.
  // The far ship keeps the five- and six-sided ones.
  const T = []; const sides = far ? (phone ? 5 : 6) : 8;
  const spar = (r0, r1, h) => new THREE.CylinderGeometry(r0, r1, h, sides, 1, true); // (the grain runs the spar's whole length in one tile, as it did: a spar has no butt joints)
  const fore = spar(0.16, 0.28, FORE_H); fore.translate(FORE.x, DECK_Y + FORE_H / 2, FORE.z); T.push(fore);
  const miz = spar(0.13, 0.23, MIZ_H); miz.translate(MIZ.x, POOP_Y + MIZ_H / 2, MIZ.z); T.push(miz);
  T.push(slab('timber', FORE.x - 0.7, FORE.x + 0.7, DECK_Y + 5.95, DECK_Y + 6.02, FORE.z - 0.5, FORE.z + 0.6), slab('timber', MIZ.x - 0.5, MIZ.x + 0.5, POOP_Y + 6.3, POOP_Y + 6.36, MIZ.z - 0.4, MIZ.z + 0.45));
  for (const [y, len] of FORE_YARDS) T.push(strand('timber', [FORE.x - len / 2, DECK_Y + y, FORE.z - 0.34], [FORE.x + len / 2, DECK_Y + y, FORE.z - 0.34], 0.085, 4));
  T.push(strand('timber', GAFF.throat, GAFF.peak, 0.07, 4), strand('timber', BOOM.tack, BOOM.clew, 0.085, 4));
  for (const m of [[FORE, DECK_Y], [MIZ, POOP_Y]]) T.push(slab('timber', m[0].x - 0.3, m[0].x + 0.3, m[1], m[1] + 0.4, m[0].z - 0.3, m[0].z + 0.3)); // each mast's step: the logic's own box
  return T;
}
/** One whaleboat, 40 triangles: a double-ended hull in two strakes a side and its canvas cover, lying fore and aft with its keel at the origin's height. */
export function whaleboat() {
  const S = shell(); const n = 4; const L = BOAT.len / 2; const st = []; for (let k = 0; k <= n; k++) st.push(-1 + (2 * k) / n);
  const half = (t) => (BOAT.beam / 2) * (1 - Math.pow(Math.abs(t), 2.4)) + 0.02; const rise = (t) => 0.22 * t * t; // the sheer and the rocker rise toward both ends
  const line = (side, k, y) => st.map((t) => [side * half(t) * k, y + rise(t) * (y > 0 ? 1 : 1.6), t * L]);
  for (const side of [-1, 1]) { const gun = line(side, 1, BOAT.depth); const bilge = line(side, 0.72, 0.16); const keel = line(side, 0, 0);
    S.ribbon(bilge, gun, [side, -0.25, 0], TILE.bone); S.ribbon(keel, bilge, [side * 0.5, -1, 0], TILE.bone); }
  S.ribbon(line(-1, 1, BOAT.depth), line(1, 1, BOAT.depth), [0, 1, 0], TILE.bone); // her cover, laced over the gunwales
  // K3 (the critic fix round; re-painted in the follow-up, where the owner found them dark teardrops from below): each boat is painted,
  // at no triangle, as a whaleboat was: pale grey-white from the keel's tarred band up to the sheer, a dark sheer strake under the
  // gunwale so the line of her rail reads against the pale side and against the fog, and a canvas cover. From below the eye sees the
  // pale bottom and bilge with a narrow dark band down the keel.
  // The paint is a strip of tones (boatPaint); each ribbon's uv picks its rows: ribbons are laid topside, bottom, topside, bottom, cover.
  const g = S.geo(); const uv = g.attributes.uv; const per = 2 * (n + 1);
  const ROWS = [[BOAT_V.bilge, BOAT_V.sheer], [BOAT_V.keel, BOAT_V.bilge], [BOAT_V.bilge, BOAT_V.sheer], [BOAT_V.keel, BOAT_V.bilge], [BOAT_V.cover, BOAT_V.cover]];
  for (let k = 0; k < uv.count; k++) { const rb = ROWS[Math.floor(k / per)]; uv.setXY(k, 0.5, rb[k % 2]); } // a ribbon's vertices come in pairs: its lower line, then its upper
  return g;
}
/** The boats' paint, bottom to top of the strip (8 rows: 1 of tar at the keel, 5 of the pale side, 1 of the dark sheer strake, 1 of the cover's canvas). v picks a row. */
const BOAT_TONES = Object.freeze({ tar: 0x17130f, side: 0xcdd0c8, sheer: 0x1c2630, cover: 0x9a917c });
export const BOAT_WASH = 0.22;
const BOAT_V = Object.freeze({ keel: 0.03, bilge: 0.5, sheer: 0.865, cover: 0.94 }); // the bottom ribbon's lowest fifth is the keel's tar; the topside ribbon's top third is the sheer strake
export function boatPaint() {
  const rows = ['tar', 'side', 'side', 'side', 'side', 'side', 'sheer', 'cover']; const d = new Uint8Array(rows.length * 4); const c = new THREE.Color();
  rows.forEach((k, i) => { c.set(BOAT_TONES[k]).convertLinearToSRGB(); d[i * 4] = Math.round(c.r * 255); d[i * 4 + 1] = Math.round(c.g * 255); d[i * 4 + 2] = Math.round(c.b * 255); d[i * 4 + 3] = 255; });
  const t = new THREE.DataTexture(d, 1, rows.length, THREE.RGBAFormat); t.colorSpace = THREE.SRGBColorSpace; t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.generateMipmaps = false; t.needsUpdate = true;
  return t;
}
/** A boat for the far ship's painted draw: the same tones by vertex (tar at the keel, the pale side, the dark sheer, the cover's canvas). */
function paintBoat(g, tone) {
  const uv = g.attributes.uv; const n = g.attributes.position.count; const col = new Float32Array(n * 3); const c = new THREE.Color();
  for (let k = 0; k < n; k++) { const v = uv.getY(k); c.set(v < 0.1 ? BOAT_TONES.tar : v < 0.7 ? BOAT_TONES.side : v < 0.9 ? BOAT_TONES.sheer : BOAT_TONES.cover); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return g;
}
/** The three whaleboats where they hang, for the rail's draw. */
function whaleboats() { return BOATS.map((z) => { const q = boatSeat(z); return whaleboat().translate(q.x, q.y, q.z); }); }
/**
 * The new rigging, as line segments [[a, b], ...]: shrouds and backstays for the fore mast and the mizzen, the main stay,
 * the fore yards' lifts and braces, the spanker's halyard, topping lift and sheet, the jibs' slack sheets, and each
 * boat's two davits and falls.
 */
function barkLines(phone) {
  const L = []; const seg = (a, b) => L.push([a, b]);
  for (const [m, base, h, offs] of [[FORE, DECK_Y, FORE_H, [0.3, 1.1, 1.9]], [MIZ, POOP_Y, MIZ_H, [0.3, 1.0, 1.7]]]) {
    for (const side of [-1, 1]) for (const o of (phone ? [offs[0], offs[2]] : offs)) { const z = m.z + o; seg([m.x + side * 0.1, base + h - 0.6, m.z], [MID_X + side * railHalfAt(z), capY(z) + 0.07, z]); }
  }
  seg([MAST.x, DECK_Y + 11.4, MAST.z], [FORE.x, DECK_Y + 3.4, FORE.z]); // the main stay, down to the fore mast
  for (const side of [-1, 1]) { const z = FORE.z + 5.5; seg(FORE_TOP, [MID_X + side * railHalfAt(z), capY(z) + 0.07, z]); } // the fore backstays
  for (const [y, len] of FORE_YARDS) for (const side of [-1, 1]) {
    seg([FORE.x, DECK_Y + Math.min(FORE_H - 0.5, y + 1.4), FORE.z], [FORE.x + side * len / 2, DECK_Y + y, FORE.z - 0.34]); // lifts
    if (!phone) seg([FORE.x + side * (len / 2 - 0.1), DECK_Y + y - 0.15, FORE.z - 0.34], [MID_X + side * railHalfAt(FORE.z + 4 + y * 0.3), capY(FORE.z + 4 + y * 0.3) + 0.07, FORE.z + 4 + y * 0.3]); // braces
  }
  seg(GAFF.peak, MIZ_TOP); seg(BOOM.clew, MIZ_TOP); seg(BOOM.clew, [MID_X + 1.2, capY(Z1) + 0.07, Z1 - 0.6]); seg(BOOM.clew, [MID_X - 1.2, capY(Z1) + 0.07, Z1 - 0.6]);
  for (const [a, b] of JIB_STAYS()) { const t = 0.88; const tack = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t + 0.5 - 0.35, a[2] + (b[2] - a[2]) * t + 3.0]; seg(tack, [MID_X + 2.2, FC_Y + 1.0, FC_BREAK_Z - 2.5]); }
  for (const z of BOATS) { const q = boatSeat(z); const rx = MID_X + railHalfAt(z); const top = capY(z) + 1.0;
    for (const dz of [-BOAT.len * 0.36, BOAT.len * 0.36]) { const zz = z + dz; seg([rx, topsideAt(zz), zz], [rx + 0.1, top - 0.35, zz]); seg([rx + 0.1, top - 0.35, zz], [q.x - 0.3, top, zz]); seg([q.x - 0.3, top, zz], [q.x, top - 0.1, zz]); seg([q.x, top - 0.1, zz], [q.x, q.y + BOAT.depth + 0.12, zz]); } }
  return L;
}
/** The line segments as one geometry. */
function linesGeometry(L) { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap(([a, b]) => [...a, ...b]), 3)); return g; }

// ---- sea-3, the atmosphere round (sea3-atmosphere-design-note.md, item 5): the ship's far version -----------------
// What is left of a whaler in the fog: the hull's own fair form in a few broad strakes (the same loft, the same
// stations, so the outline is the near hull's to the centimetre), the pale rail on its sheer, the deck's dark, the
// mast with its top, the three yards with their sails furled, the bowsprit, the standing rigging as single lines, the
// gangplank with its hand-lines, and the try-works, binnacle, windlass and forecastle break as plain blocks. One draw,
// painted by vertex in each kit material's own mean tone. It takes the low sun and the lamps like the near ship but
// casts no shadow. The lit things (lamp glass, the try-works' fire, the binnacle's lamp and gauge) are never swapped:
// they stay the near ship's own meshes at every distance, so no light changes when a section swaps.
const FAR_STRAKES = (phone) => (phone ? 4 : 8);
/** The ship's three sections as boxes [x0, x1, y0, y1, z0, z1]: the eye's distance to each steps that section's fade. */
export const SHIP_SECTIONS = Object.freeze([
  Object.freeze([GANGWAY.rect.minX, EX, 0, 6, ATMO.lod.cuts[0], Z1 + HULL_OUT]), // the aft section holds the gangplank, outside the hull on her west side
  Object.freeze([WX, EX, 0, 6, ATMO.lod.cuts[1], ATMO.lod.cuts[0]]),
  Object.freeze([WX, EX, 0, 6, STEM_Z, ATMO.lod.cuts[1]]),
]);
function farShip(phone, tone) {
  const P = [];
  const put = (c, ...gs) => { for (const g of gs) { if (!g.attributes.normal) g.computeVertexNormals(); P.push(paint(g, c)); } };
  put(tone.plank, hullLoft(phone, FAR_STRAKES(phone), false, 0.06, 1)); // the same outline: the narrower stern, the raised poop and forecastle
  // the open rail: its cap and covering board as they are, a plain stanchion every other place
  { const rail = railGeometry(phone, true); put(tone.bone, rail.bone); put(tone.timber, ...rail.timber); }
  // the main deck's dark, the poop and forecastle decks, the two breaks
  put(tone.rope, new THREE.PlaneGeometry(X1 - X0 + 0.6, POOP_BREAK_Z - FC_BREAK_Z).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, DECK_Y - 0.03, (FC_BREAK_Z + POOP_BREAK_Z) / 2));
  put(tone.plank, forecastleDeck(true), poopDeck(true));
  const T = [];
  for (const [z, y, d] of [[POOP_BREAK_Z, POOP_Y, 1], [FC_BREAK_Z, FC_Y, -1]]) { const h = hullHalfBreadthAt(z) - 0.03; T.push(slab('timber', MID_X - h, MID_X + h, DECK_Y, y, Math.min(z, z + d * 0.1), Math.max(z, z + d * 0.1))); }
  for (const lad of [...POOP_STAIRS, FC_LADDER]) for (const x of [lad.rect.minX + 0.04, lad.rect.maxX - 0.04]) T.push(strand('timber', [x, DECK_Y, lad.head + lad.dir * (lad.landing + (lad.treads - (lad.smooth ? 0 : 1)) * lad.run)], [x, lad.top, lad.head], 0.05, 3));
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
    T.push(slab('timber', Math.min(xi, xo), Math.max(xi, xo), fcTop(zc) + 0.02, fcTop(zc) + 0.24, zc - 0.11, zc + 0.11));
    const x = sideX(side, CH - 0.17, MAST.z) - side * 0.03; T.push(slab('timber', Math.min(x, x + side * (CHANNEL + 0.03)), Math.max(x, x + side * (CHANNEL + 0.03)), CH - 0.2, CH - 0.14, MAST.z - 2.25, MAST.z + 2.25));
  }
  const wz = BOW_Z - 2.0; T.push(slab('timber', MID_X - 1.5, MID_X + 1.5, fcY(wz) + 0.25, fcY(wz) + 0.75, wz - 0.25, wz + 0.25));
  const tb = dockProps().find((q) => q.kind === 'tiller'); T.push(slab('timber', tb.x - BIN.w / 2, tb.x + BIN.w / 2, POOP_Y, POOP_Y + tb.h - BIN.rim, tb.z - BIN.w / 2, tb.z + BIN.w / 2)); // the binnacle's pillar (K6)
  // the gangplank: its boards as one run on the logic's slope, its stanchions, the lamp post at its head
  for (const x of G_POST_X) for (const z of gangwayPosts(phone)) T.push(slab('timber', x - 0.035, x + 0.035, rampHeightAt(z) - 0.2, rampHeightAt(z) + G_POST_H, z - 0.035, z + 0.035));
  T.push(slab('timber', LAMP0[0] - 0.03, LAMP0[0] + 0.03, DECK_Y, LAMP0[1] - 0.2, LAMP0[2] - 0.03, LAMP0[2] + 0.03));
  for (const [x, z] of HEAD_POSTS) T.push(slab('timber', x - 0.035, x + 0.035, DECK_Y - 0.06, DECK_Y + G_POST_H, z - 0.035, z + 0.035));
  put(tone.timber, ...T);
  put(tone.plank, onSlope(slab('plank', GX0 + 0.02, GX1 - 0.02, -0.06, 0, -G_LEN(), 0)), slab('plank', GX0 + 0.02, X0 + 0.08, DECK_Y - 0.06, DECK_Y, GH + 0.04, GZ0));
  put(tone.brass, slab('brass', tb.x - BIN.w / 2 - 0.025, tb.x + BIN.w / 2 + 0.025, POOP_Y + tb.h - BIN.rim, POOP_Y + tb.h, tb.z - BIN.w / 2 - 0.025, tb.z + BIN.w / 2 + 0.025));
  // the try-works: the furnace as one block, its two flues
  const tw = dockProps().find((q) => q.kind === 'tryworks');
  put(tone.brick, slab('brick', tw.minX, tw.maxX, DECK_Y, DECK_Y + tw.h, tw.minZ, tw.maxZ));
  put(tone.iron, ...[tw.minX + 0.52, tw.maxX - 0.52].map((x) => slab('steelPlate', x - 0.12, x + 0.12, DECK_Y + tw.h, DECK_Y + tw.h + 1.1, tw.minZ + 0.08, tw.minZ + 0.32)));
  // the canvas, hung out to dry: the main mast's three as plain cloths, the rest as the near ship's own few quads; the new spars; the boats
  put(tone.canvas, ...SAIL.slice(0, mainSails(phone)).map((q, i) => hungSquare(q, i, MAST.x, DECK_Y + YARDS[i][0] - 0.06, MAST.z - 0.38, true)), ...hungCanvas(phone, true).geo);
  put(tone.timber, ...barkSpars(phone, true)); for (const b of whaleboats()) P.push(paintBoat(b, tone)); // the boats two-toned, as the near ones are (K3)
  // the standing rigging and the hand-lines, each one line
  const L = []; const MR = []; const topY = DECK_Y + 11.4; const r = phone ? 0.03 : 0.024;
  for (const side of [-1, 1]) {
    const rx = sideX(side, CH - 0.17, MAST.z) + side * (CHANNEL - 0.1);
    for (const o of (phone ? [SHROUD_Z[0], SHROUD_Z[3]] : SHROUD_Z)) L.push(line('tarredRope', [MAST.x + side * 0.1, topY, MAST.z], [rx, CH + 0.02, MAST.z + o], r, 3));
    for (const [y, len] of YARDS) L.push(line('tarredRope', [MAST.x, DECK_Y + Math.min(11.5, y + 1.5), MAST.z], [MAST.x + side * len / 2, DECK_Y + y, MAST.z - 0.34], r * 0.8, 3));
    if (!phone) for (const [y, len] of YARDS) L.push(line('tarredRope', [MAST.x + side * (len / 2 - 0.12), DECK_Y + y - 0.2, MAST.z - 0.34], [MID_X + side * railHalfAt(MAST.z + 5 + y * 0.35), capY(MAST.z + 5 + y * 0.35) + 0.07, MAST.z + 5 + y * 0.35], r * 0.7, 3));
  }
  const bs = (f) => BOWSPRIT[0].map((v, i) => v + (BOWSPRIT[1][i] - v) * f);
  for (const [a, b] of JIB_STAYS()) L.push(line('tarredRope', a, b, r, 3));
  L.push(line('tarredRope', FORE_TOP, [MID_X, STEM_HEAD_Y(), STEM_Z + 0.2], r * 1.2, 3), line('tarredRope', MIZ_TOP, [MAST.x, DECK_Y + 6.4, MAST.z], r, 3));
  L.push(line('tarredRope', bs(0.86), [MID_X, BOBSTAY_Y, stemZAt((BOBSTAY_Y - HULL_Y0) / (railY(STEM_Z) - HULL_Y0)) - 0.2], r * 1.2, 3));
  for (const x of G_POST_X) { // the manropes, post to post (their sag is under a pixel from where this is drawn)
    const pts = ropePts(x, phone);
    for (let k = 0; k + 1 < pts.length; k++) MR.push(line('tarredRope', pts[k], pts[k + 1], phone ? 0.04 : 0.026, 3));
  }
  put(tone.rope, ...L); put(new THREE.Color(ROPE_TONES.side), ...MR); // the hand-lines in their own hemp brown, as the near ones are
  const geo = mergePainted(P);
  for (const g of P) g.dispose();
  return geo;
}

/**
 * The yard round (the owner, 2026-11-30: "from the yard, I can't tell I am looking at a dock"): the far ship's one painted
 * geometry in the dock's own space, for the yard's view of her over its east wall (yardvista.js). The tones are the
 * fallbacks buildPequod's own far version starts from; the caller owns (and disposes) the geometry.
 */
export function farShipGeometry(phone = false) {
  const C = (hex) => new THREE.Color(hex);
  const tone = { plank: C(0x3a2c20), timber: C(0x30241a), bone: C(0xb8b09c), rope: C(0x1c1610), canvas: C(0xa8a08c),
    brick: C(0x4a3026).lerp(new THREE.Color(OIL_AMBER), 0.18), iron: C(0x2c3032), brass: C(0x8a6c30) };
  return farShip(phone, tone);
}

// ---- the critic fix round: the hull's paint (K1, K7). No triangle, no light: colour only, placed in the ship's own space ----
// K1 ("she must float"): below BOOT.top the planking is wet and dark (the boot-top), with a thin pale line of dried salt
// above it, so the eye finds where she floats from every quay view. Only the hull (x > BOOT.x0): the gangplank is not wetted.
// K7 (the owner's T2a, 2026-11-29: "paint ... a pale carved name board across the upper transom; a row of three or four dark
// stern windows below it, with lighter frames"; the stern is not reshaped): on the transom's flat (where the planking faces
// aft), between the whalebone band at the main deck's line and the arch board under the taffrail, a pale board with a dark
// carved border and a row of carved marks (no readable word: the house rule), and under it four dark lights, each in a
// lighter frame with a glazing bar up and across.
export const STERN_PAINT = Object.freeze({
  board: Object.freeze({ half: 2.05, y0: 5.12, y1: 5.46, tone: [0.56, 0.52, 0.41], ink: [0.05, 0.04, 0.035] }), // the dock round: under the taffrail of the taller poop (it was 3.86 to 4.2)
  lights: Object.freeze({ at: Object.freeze([-1.74, -0.58, 0.58, 1.74]), half: 0.42, y0: 4.1, y1: 4.9, // the dock round: the captain's cabin's stern lights, where its windows are from inside (cabin.js): 0.9 to 1.7 m over its floor (they were 0.49 m high at 3.26)
    frame: 0.05, bar: 0.014, glass: [0.012, 0.016, 0.022], wood: [0.36, 0.33, 0.26] }),
});
/** K1: where her two rope fenders hang over the stern (x, metres), one toward each quarter. */
export const STERN_FENDERS = Object.freeze([6.55, 11.45]);
export const BOOT = Object.freeze({ top: SEA_Y + 0.41, x0: 3.55, dark: 0.36, salt: 0.3 }); // the dock round: 0.41 m over the sea's surface, as it was (0.33 over a sea at -0.08)
const BOBSTAY_Y = SEA_Y + 0.58; // where the bobstay meets the stem, above the water (it was 0.5 over the old sea)
function hullPaint(mat) {
  const prev = Object.prototype.hasOwnProperty.call(mat, 'onBeforeCompile') ? mat.onBeforeCompile : null;
  const base = typeof mat.customProgramCacheKey === 'function' ? mat.customProgramCacheKey() : '';
  const f = (v) => v.toFixed(3); const v3 = (a) => `vec3(${a.map(f).join(', ')})`; const B = STERN_PAINT.board; const L = STERN_PAINT.lights;
  mat.onBeforeCompile = (sh, r) => {
    if (typeof prev === 'function') prev.call(mat, sh, r);
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vHullP;\nvarying vec3 vHullN;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n  vHullP = position; vHullN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vHullP;\nvarying vec3 vHullN;')
      .replace('#include <color_fragment>', `#include <color_fragment>
  if (vHullP.x > ${f(BOOT.x0)}) { // the boot-top: wet and dark to ${f(BOOT.top)} m, a line of salt over it
    float wet = 1.0 - smoothstep(${f(BOOT.top - 0.03)}, ${f(BOOT.top + 0.02)}, vHullP.y);
    diffuseColor.rgb *= mix(1.0, ${f(BOOT.dark)}, wet);
    float salt = smoothstep(${f(BOOT.top + 0.01)}, ${f(BOOT.top + 0.04)}, vHullP.y) * (1.0 - smoothstep(${f(BOOT.top + 0.07)}, ${f(BOOT.top + 0.11)}, vHullP.y));
    diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.40, 0.41, 0.38), ${f(BOOT.salt)} * salt);
  }
  if (vHullP.z > ${f(Z1 - 0.66)} && normalize(vHullN).z > 0.6) { // the transom's flat
    float dx = vHullP.x - ${f(MID_X)}; float y = vHullP.y;
    if (abs(dx) < ${f(B.half)} && y > ${f(B.y0)} && y < ${f(B.y1)}) { // the name board
      float edge = min(min(${f(B.half)} - abs(dx), y - ${f(B.y0)}), ${f(B.y1)} - y);
      vec3 c = ${v3(B.tone)} * (0.75 + 0.25 * dot(diffuseColor.rgb, vec3(1.6)));
      c = mix(c, ${v3(B.ink)}, step(0.035, edge) * (1.0 - step(0.06, edge))); // its carved border
      float lx = (dx + 1.2) / 2.4; float cell = fract(lx * 6.0); float mid = abs(y - ${f((B.y0 + B.y1) / 2)});
      float cut = step(0.0, lx) * step(lx, 1.0) * step(0.16, cell) * step(cell, 0.84) * step(mid, 0.075) * step(0.35, fract(cell * 2.6 + floor(lx * 6.0) * 0.37) + step(0.045, mid) * 0.4); // six carved marks, each broken its own way
      diffuseColor.rgb = mix(c, ${v3(B.ink)}, cut);
    }
    if (y > ${f(L.y0)} && y < ${f(L.y1)}) { // the stern lights
      float best = 9.0; ${L.at.map((x) => `best = min(best, abs(dx - (${f(x)})));`).join(' ')}
      if (best < ${f(L.half)}) {
        float inx = ${f(L.half)} - best; float iny = min(y - ${f(L.y0)}, ${f(L.y1)} - y);
        float frame = 1.0 - step(${f(L.frame)}, min(inx, iny));
        float bar = max(1.0 - step(${f(L.bar)}, best), 1.0 - step(${f(L.bar)}, abs(y - ${f((L.y0 + L.y1) / 2)})));
        diffuseColor.rgb = mix(${v3(L.glass)}, ${v3(L.wood)}, max(frame, bar));
      }
    }
  }`);
  };
  mat.customProgramCacheKey = () => `${base}|hull-paint`;
  return mat;
}

/** The binnacle (K6): a pillar `w` square (the logic's 'tiller' box is 1.6 by 1.2 m and stays the collider), `rim` of brass at its head; the lamp `lampX` east of its middle, its box `lampDrop` under the pillar's head. */
export const BIN = Object.freeze({ w: 0.6, rim: 0.045, lampX: 0.44, lampDrop: 0.2 });

/** The two manropes as one painted geometry: open-ended four-sided pieces, each running into the next; a vertex is toned by how far up the rope's round it sits (ROPE_TONES). */
function manropeGeometry(phone) {
  const r = ROPE_R(phone); const P = []; const top = new THREE.Color(ROPE_TONES.top); const side = new THREE.Color(ROPE_TONES.side); const under = new THREE.Color(ROPE_TONES.under); const c = new THREE.Color();
  for (const x of G_POST_X) for (const [a, b] of ropeRun(x, phone)) {
    const g = line('tarredRope', a, b, r, 4); const q = g.attributes.position; const col = new Float32Array(q.count * 3);
    const dx = b[0] - a[0]; const dy = b[1] - a[1]; const dz = b[2] - a[2]; const L2 = dx * dx + dy * dy + dz * dz || 1;
    for (let k = 0; k < q.count; k++) { const t = ((q.getX(k) - a[0]) * dx + (q.getY(k) - a[1]) * dy + (q.getZ(k) - a[2]) * dz) / L2; const up = (q.getY(k) - (a[1] + dy * t)) / r; // -1 under the rope, 1 on top
      c.copy(side); if (up > 0) c.lerp(top, Math.min(1, up * 1.2)); else c.lerp(under, Math.min(1, -up * 1.2)); col[k * 3] = c.r; col[k * 3 + 1] = c.g; col[k * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); P.push(g);
  }
  const geo = mergePainted(P); for (const g of P) g.dispose();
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
  // the hull's own clone of the plank material (the decks keep the ship's shared one): it carries her paint (hullPaint: the wet boot-top at the waterline, K1; the stern's name board and windows, K7)
  const hullMat = lodFade(hullPaint(mats.plank ? ownClone(mats.plank) : flat(0x5a4330)), lod.fade, 'near');
  merged(hullList, hullMat, { recv: true, name: 'pequod:hull' });
  merged(timberGeometry(phone), M('timber', 0x3b2a1e), { cast: true, recv: true, name: 'pequod:timber' });
  merged(boneGeometry(phone), M('bone', 0xe6ddc6), { name: 'pequod:rail' });
  // the gangplank's two hand-lines: their own small painted draw (K2, the follow-up)
  const ropeMat = lodFade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), lod.fade, 'near');
  add(manropeGeometry(phone), ropeMat, { name: 'pequod:manropes' });
  // the three whaleboats on their davits: their own draw, in their own paint (K3). No triangle is added: they left the rail's draw.
  const boatTex = boatPaint(); const boatMat = lodFade(new THREE.MeshStandardMaterial({ map: boatTex, roughness: 0.85, emissive: 0xffffff, emissiveMap: boatTex, emissiveIntensity: BOAT_WASH }), lod.fade, 'near'); // the follow-up: a constant wash of the paint's own colour (under the 0.34 cap the casts' washes keep, no time term, no light), so a boat seen from below, where no lamp reaches, still shows its pale side
  merged(whaleboats(), boatMat, { name: 'pequod:boats' });
  merged([...ropeGeometry(phone), ...deck.pitch], M('tarredRope', 0x2a2018), { name: 'pequod:rigging' });
  merged([...deck.boards, forecastleDeck(phone), poopDeck(phone)], M('plank', 0x5a4330), { recv: true, name: 'pequod:deck', to: onDeck });

  // the three sails, furled on their yards until cast-off
  // the canvas (the sails addendum): weathered, a little darker and greyer than new cloth, so it sits in the fog; it stirs very slowly
  // along its own normal, more toward its foot (SAIL_DRY: one sway in ten seconds, 3 cm). One material for every sail.
  const stir = { value: 0 }; let stirT = 0;
  const sky = { value: new THREE.Color(0, 0, 0) }; // the fog's own colour, read off the scene each frame: the light that comes through the cloth
  const sailMat = mats.canvas ? mats.canvas.clone() : flat(0xd9cfb8); sailMat.side = THREE.DoubleSide; sailMat.color.multiply(new THREE.Color(CANVAS_LOOK.tint));
  sailMat.onBeforeCompile = (sh) => { sh.uniforms.uStir = stir; sh.uniforms.uSkyThrough = sky;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 aHang;\nuniform float uStir;\nvarying vec3 vCloth;')
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n  vCloth = vec3(uv.x, aHang.x, aHang.y);\n  transformed += normalize(normal) * (${SAIL_DRY.amp.toFixed(3)} * aHang.x * sin(uStir + position.x * 0.5 + position.y * 0.3));`);
    // weathering: a greyer, darker foot and seams (a seam every cloth's width: uv.x counts cloths), and each fold's hollow a little darker; then the fog's light through the cloth
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vCloth;\nuniform vec3 uSkyThrough;')
      .replace('#include <color_fragment>', `#include <color_fragment>\n  { float seam = 1.0 - smoothstep(0.03, 0.1, abs(fract(vCloth.x + 0.5) - 0.5)); float foot = smoothstep(0.55, 1.0, vCloth.y);\n    diffuseColor.rgb *= mix(vec3(1.0), vec3(${CANVAS_LOOK.footTone.map((v) => v.toFixed(2)).join(', ')}), max(foot, seam)) * (1.0 - ${CANVAS_LOOK.foot.toFixed(2)} * foot) * (1.0 - ${CANVAS_LOOK.seam.toFixed(2)} * seam) * vCloth.z; }`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * uSkyThrough * ${CANVAS_LOOK.through.toFixed(2)};`); };
  sailMat.customProgramCacheKey = () => 'pequod-canvas-dry-2';
  lodFade(sailMat, lod.fade, 'near');
  const sails = SAIL.map((s, i) => {
    if (i >= mainSails(phone)) return null; // the phone carries no topgallant: its yard stands bare
    const m = add(sailGeometry(i, phone), sailMat, { cast: true, name: `pequod:sail${i}` });
    m.position.set(MAST.x, DECK_Y + YARDS[i][0] - 0.06, MAST.z - 0.34 - 0.04); m.scale.y = HUNG;
    return m;
  });
  // every other sail: one draw, never a shadow caster (a caster is drawn twice)
  const dry = hungCanvas(phone);
  const canvasMesh = add(mergeCloth(dry.geo), sailMat, { name: 'pequod:canvas-hung' });
  // the new rigging: one draw of line segments, no triangles; it takes the fog as everything does, and is always drawn
  const lineList = barkLines(phone); const lineGeo = linesGeometry(lineList); const lineMat = new THREE.LineBasicMaterial({ color: meanTone(mats.tarredRope, 0x1c1610) });
  const lines = new THREE.LineSegments(lineGeo, lineMat); lines.name = 'pequod:lines'; group.add(lines); own.push(lineGeo);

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

  // the deck's own timber: the binnacle's cabinet (the logic's 'tiller' box, panelled, a moulded top; on the poop now), the fife
  // rail at the mast's foot and a pin rail inside the open rail each side abreast it
  const tb = dockProps().find((p) => p.kind === 'tiller');
  // K6 (the critic fix round): the binnacle was the logic's whole box (1.6 by 1.2 m) as a cabinet under a slab of brass, and read as a
  // sea chest. It is a narrow, waist-high wooden pillar now, BIN.w square and as tall as the box (1.1 m), standing in the middle
  // of the box on a low grating that fills the box's own footprint (the collider is the logic's and is not moved). Dark wood to
  // its top, where a thin brass rim carries the compass bowl under its hood; the lamp hangs on a bracket at its side.
  const topY = POOP_Y + tb.h; const PX0 = tb.x - BIN.w / 2; const PX1 = tb.x + BIN.w / 2; const PZ0 = tb.z - BIN.w / 2; const PZ1 = tb.z + BIN.w / 2;
  const DT = [
    chamfer('timber', PX0 + 0.03, PX1 - 0.03, POOP_Y + 0.08, topY - BIN.rim, PZ0 + 0.03, PZ1 - 0.03, 0.01), // the pillar's panels
    chamfer('timber', tb.minX, tb.maxX, POOP_Y, POOP_Y + 0.09, tb.minZ, tb.maxZ, 0.02), // the grating it stands on: the box's footprint
    chamfer('timber', PX0 - 0.03, PX1 + 0.03, POOP_Y + 0.09, POOP_Y + 0.2, PZ0 - 0.03, PZ1 + 0.03, 0.02), // its plinth
  ];
  for (const x of [PX0, PX1 - 0.06]) for (const z of [PZ0, PZ1 - 0.06]) DT.push(chamfer('timber', x, x + 0.06, POOP_Y + 0.2, topY - BIN.rim, z, z + 0.06, 0.012)); // the corner posts: the panels sit back between them
  const mb = dockProps().find((p) => p.kind === 'mastBase'); const fifeY = DECK_Y + 0.95; const pinAt = [];
  for (const x of [mb.minX + 0.06, mb.maxX - 0.06]) for (const z of [mb.minZ + 0.06, mb.maxZ - 0.06]) DT.push(chamfer('timber', x - 0.045, x + 0.045, DECK_Y + mb.h, fifeY, z - 0.045, z + 0.045, 0.012));
  for (const z of [mb.minZ + 0.06, mb.maxZ - 0.06]) { DT.push(chamfer('timber', mb.minX, mb.maxX, fifeY, fifeY + 0.06, z - 0.07, z + 0.07, 0.012)); for (let i = 0; i < (phone ? 2 : 4); i++) pinAt.push([mb.minX + 0.2 + i * (phone ? 0.8 : 0.27), fifeY + 0.06, z]); }
  for (const x of [X0 + 0.02, X1 - 0.02]) { DT.push(chamfer('timber', x - 0.07, x + 0.07, DECK_Y + 0.78, DECK_Y + 0.84, MAST.z - 2.1, MAST.z + 2.1, 0.012)); for (const dz of [-2.0, 0, 2.0]) DT.push(box('timber', x - 0.03, x + 0.03, DECK_Y, DECK_Y + 0.78, MAST.z + dz - 0.03, MAST.z + dz + 0.03)); for (let i = 0; i < (phone ? 3 : 6); i++) pinAt.push([x, DECK_Y + 0.84, MAST.z - 1.75 + i * (phone ? 1.75 : 0.7)]); }
  // the two breaks (the ship round): on each bulkhead, stiles and a coaming along its head. The forecastle carries the
  // windlass between its bitts, the bowsprit's heel bitts, and the ship's bell in a belfry at the forward end of its walk.
  const cut = (kind, x0, x1, y0, y1, z0, z1, c) => (phone ? slab(kind, x0, x1, y0, y1, z0, z1) : chamfer(kind, x0, x1, y0, y1, z0, z1, c)); // the phone tier's are plain
  const nStile = phone ? 4 : 6;
  for (const [z, y, d, gaps] of [[POOP_BREAK_Z, POOP_Y, -1, [...POOP_STAIRS, CABIN_DOOR]], [FC_BREAK_Z, FC_Y, 1, [FC_LADDER]]]) { // d: the way the bulkhead faces (toward the main deck); gaps: no stile stands behind a stair or a ladder, nor in the cabin's doorway
    const h = hullHalfBreadthAt(z) - 0.45;
    for (let i = 0; i < nStile; i++) { const x = MID_X - h + 2 * h * (i / (nStile - 1)); if (gaps.some((g) => x > g.rect.minX - 0.1 && x < g.rect.maxX + 0.1)) continue; DT.push(cut('timber', x - 0.07, x + 0.07, DECK_Y, y - 0.02, Math.min(z, z + d * 0.06), Math.max(z, z + d * 0.06), 0.015)); }
    DT.push(cut('timber', MID_X - h - 0.3, MID_X + h + 0.3, y - 0.03, y + 0.05, z - 0.13, z + 0.13, 0.02)); // the coaming along the break's head
  }
  const wz = BOW_Z - 2.0; const wy = FC_Y;
  const barrel = new THREE.CylinderGeometry(0.27, 0.27, 3.0, phone ? 6 : 8); barrel.rotateZ(Math.PI / 2); { const uv = barrel.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 2, uv.getY(k) * (3.0 / TILE.timber)); } barrel.translate(MID_X, wy + 0.5, wz); DT.push(barrel);
  for (const s of [-1, 1]) DT.push(cut('timber', MID_X + s * 1.6 - 0.11, MID_X + s * 1.6 + 0.11, wy, wy + 0.95, wz - 0.11, wz + 0.11, 0.02)); // the windlass bitts
  DT.push(cut('timber', MID_X - 0.12, MID_X + 0.12, wy, wy + 1.1, wz - 0.5, wz - 0.26, 0.02)); // the pawl bitt
  for (const s of [-1, 1]) DT.push(cut('timber', MID_X + s * 0.3 - 0.09, MID_X + s * 0.3 + 0.09, FC_Y, BOWSPRIT[0][1] + 0.35, BOWSPRIT[0][2] - 0.1, BOWSPRIT[0][2] + 0.3, 0.02)); // the bowsprit's heel bitts
  const BELL = PLACES.bell;
  for (const s of [-1, 1]) DT.push(cut('timber', BELL.x + s * 0.3 - 0.05, BELL.x + s * 0.3 + 0.05, FC_Y, FC_Y + 1.5, BELL.z - 0.05, BELL.z + 0.05, 0.012)); // the belfry
  DT.push(cut('timber', BELL.x - 0.4, BELL.x + 0.4, FC_Y + 1.5, FC_Y + 1.58, BELL.z - 0.07, BELL.z + 0.07, 0.02));
  merged(DT, M('timber', 0x3b2a1e), { cast: true, recv: true, name: 'pequod:deck-timber', to: onDeck });
  merged(pins(pinAt, phone), M('bone', 0xe6ddc6), { name: 'pequod:pins', to: onDeck });

  // the binnacle's brass: a rim, a gimballed compass bowl under a half hood that opens aft to the helmsman, a lamp box at the pillar's side, the depth gauge's rim
  const seg = phone ? 8 : 14;
  const brass = [box('brass', PX0 - 0.025, PX1 + 0.025, topY - BIN.rim, topY, PZ0 - 0.025, PZ1 + 0.025)]; // the brass rim round the pillar's head (it was a slab a third of a metre thick over the whole box)
  const bowl = new THREE.LatheGeometry([[0.0, 0.0], [0.2, 0.0], [0.27, 0.03], [0.29, 0.07], [0.26, 0.075], [0.25, 0.045]].map(([r, h]) => new THREE.Vector2(r, h)), seg); bowl.translate(tb.x, topY, tb.z); brass.push(bowl);
  for (const [r, flip] of [[0.31, false], [0.295, true]]) { // the hood, outside and in: a quarter sphere over the forward half of the bowl
    const h = new THREE.SphereGeometry(r, seg, phone ? 4 : 6, Math.PI, Math.PI, 0, Math.PI / 2);
    if (flip) { const ix = h.index.array; for (let k = 0; k < ix.length; k += 3) { const t = ix[k + 1]; ix[k + 1] = ix[k + 2]; ix[k + 2] = t; } const nn = h.attributes.normal; for (let k = 0; k < nn.count; k++) nn.setXYZ(k, -nn.getX(k), -nn.getY(k), -nn.getZ(k)); }
    h.translate(tb.x, topY + 0.04, tb.z); brass.push(h);
  }
  // the side lamp: its box on a bracket against the pillar's east side, its chimney standing a hand above the pillar's head
  const LX = tb.x + BIN.lampX; const LY = topY - BIN.lampDrop;
  const lampBox = new THREE.CylinderGeometry(0.13, 0.16, 0.16, phone ? 6 : 8); lampBox.translate(LX, LY + 0.08, tb.z); brass.push(lampBox);
  const lampCap = new THREE.ConeGeometry(0.15, 0.1, phone ? 6 : 8); lampCap.translate(LX, LY + 0.41, tb.z); brass.push(lampCap);
  for (const a of [0.6, 2.2, 3.8, 5.4]) brass.push(strand('brass', [LX + Math.cos(a) * 0.11, LY + 0.16, tb.z + Math.sin(a) * 0.11], [LX + Math.cos(a) * 0.11, LY + 0.37, tb.z + Math.sin(a) * 0.11], 0.008, 3));
  const gRim = new THREE.TorusGeometry(0.125, 0.02, 4, seg); gRim.translate(tb.x, topY - 0.35, PZ1 + 0.05); brass.push(gRim); // the depth gauge's rim, on the pillar's after face
  const bell = new THREE.LatheGeometry([[0.0, 0.3], [0.05, 0.29], [0.08, 0.2], [0.1, 0.08], [0.15, 0.0], [0.13, 0.0]].map(([r, h]) => new THREE.Vector2(r, h)), phone ? 6 : 10); bell.translate(PLACES.bell.x, FC_Y + 1.18, PLACES.bell.z); brass.push(bell); // the ship's bell, in its belfry on the forecastle
  merged(brass, M('brass', 0xb08a3c), { cast: true, name: 'pequod:binnacle', to: onDeck });
  const face = new THREE.CylinderGeometry(0.24, 0.24, 0.02, phone ? 10 : 16); face.translate(tb.x, topY + 0.05, tb.z);
  add(face, compassFaceMat || M('newsprint', 0xd9cfb8), { name: 'pequod:compass', to: onDeck, always: !!compassFaceMat });
  const arcMat = new THREE.MeshStandardMaterial({ color: ARC_WHITE, emissive: ARC_WHITE, emissiveIntensity: 1.3, roughness: 0.4 }); // steady: nothing writes this
  const lamp = new THREE.CylinderGeometry(0.085, 0.085, 0.19, phone ? 6 : 8); lamp.translate(LX, LY + 0.265, tb.z);
  add(lamp, arcMat, { name: 'pequod:binnacle-lamp', to: onDeck, always: true });
  const gauge = new THREE.CylinderGeometry(0.11, 0.11, 0.02, phone ? 8 : 12); gauge.rotateX(Math.PI / 2); gauge.translate(tb.x, topY - 0.35, PZ1 + 0.05);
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
  const farMat = lodFade(hullPaint(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 })), lod.fade, 'far'); // the far ship wears the same boot-top and the same stern (the paint is placed by where a fragment is, so it lies on the far hull as on the near one)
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
    stirT += Math.max(0, Math.min(0.1, dt || 0)); stir.value = (2 * Math.PI * stirT) / SAIL_DRY.period; // the hung canvas stirs on the frame's own time step
    { let root = group; while (root.parent) root = root.parent; if (root.fog && root.fog.color) sky.value.copy(root.fog.color); } // the light through the cloth is the fog's own
    // the far swap and the frustum: from the eye this frame is drawn from, and the fog's own density (the band moves out as the fog thins)
    if (view && view.camera) { band = lodBand('ship', phone ? 'phone' : 'desktop', view.density); lod.update(view.camera, dt, band); }
    if (!w) return;
    // the sails: from the scene's own clock (a held or skipped scene shows the right drop for its t); after cast-off they hang; before, they are furled
    const sc = w.scene && w.scene.kind === 'castoff' ? w.scene : null;
    const t = sc ? sc.t : (w.stage >= 4 ? 1e9 : -1);
    for (let i = 0; i < sails.length; i++) {
      drops[i] = sailDrop(i, t);
      if (sails[i]) sails[i].scale.y = HUNG + (1 - HUNG) * drops[i]; // hung loose until cast-off, then sheeted home
    }
    // the coin and the low sun, over the glass's hold; the telescope hides the try-works as it always did
    const need = (sim.cfg && sim.cfg.glass && sim.cfg.glass.hold) || 0.6;
    coinK = coinHoldK(w.glass, need);
    sunGain = sunGainAt(coinK, reduced);
    coinMat.emissiveIntensity = COIN_GLOW * sunGainAt(coinK, false);
    if (sun) { sun.intensity = sun.intensity * (1 + SUN_RISE * sunGainAt(coinK, reduced)); }
    tryworks.visible = !(w.glass && w.glass.up);
  }
  const ropeSpan = gangwayPosts(phone); const railStanchions = railGeometry(phone).stanchions;
  return {
    group, update,
    setReducedFlash(v) { reduced = !!v; },
    // sea-3: the gangplank's own count for the pass (16 cleats, the tier's stanchions a side, no wall)
    probe: () => ({ sail0: drops[0], sail1: drops[1], sail2: drops[2], coinK, sunGain, gangCleats: GANGWAY.treads, gangStanchions: gangwayPosts(phone).length, gangWalls: 0, gangSlope: G_ANG() * 180 / Math.PI, gangWide: GX1 - GX0, gangFootZ: GZ1, gangHeadZ: GH, gangOutsideHull: GX1 <= MID_X - hullHalfBreadthAt(GZ0) + 1e-9 ? 1 : 0,
      // the ship round: open rails (how many stanchions), the raised decks' heights above the main deck, each ladder's treads, the stern's beam as a share of the midship beam
      // the sails addendum: three masts, the sails by kind, the boats, the new canvas's and the lines' counts, how the canvas hangs and stirs
      masts: 3, squareSails: mainSails(phone) + dry.count.square, jibs: dry.count.jibs, spanker: dry.count.spanker, gaffTopsail: dry.count.gaffTopsail, whaleboats: BOATS.length, canvasHungTris: tris(canvasMesh.geometry), lineSegments: lineList.length, sailHung: HUNG, sailStirPeriod: SAIL_DRY.period, sailStirAmp: SAIL_DRY.amp, sailStirNow: Math.sin(stir.value) * SAIL_DRY.amp,
      railStanchions, railOpen: 1, poopUp: POOP_Y - DECK_Y, forecastleUp: FC_Y - DECK_Y, poopTreads: stairTreads(POOP_STAIRS[0]).length, poopStairs: POOP_STAIRS.length, poopStairPitch: stairPitch(POOP_STAIRS[0]), poopStairWide: POOP_STAIRS[0].rect.maxX - POOP_STAIRS[0].rect.minX, cabinDoorWide: CABIN_DOOR.rect.maxX - CABIN_DOOR.rect.minX, cabinDoorHigh: CABIN_DOOR.h, forecastleTreads: ladderTreads(FC_LADDER).length, sternBeamShare: (HALF - STERN_IN) / HALF, hullCutouts: 0,
      // the manropes' drawn width (the dark core and its lit edge), and where the lowest span between two posts hangs, for the pass's width read
      ropeWide: ropeWidth(phone), ropeX0: G_POST_X[0], ropeX1: G_POST_X[1], ropeZ: (ropeSpan[0] + ropeSpan[1]) / 2, ropeY: (ropeTop(ropeSpan[0]) + ropeTop(ropeSpan[1])) / 2 - ROPE_SAG_AT(phone) - ROPE_R(phone), ropeSagM: ROPE_SAG_AT(phone), ropeSides: 4, ropeDraws: 1,
      sternFenders: STERN_FENDERS.length, bootTopM: BOOT.top, sternLights: STERN_PAINT.lights.at.length, sternBoard: 1, binnacleW: BIN.w, boatDraws: 1, plankRun: PLANK_RUN, sparSides: 8,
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
    dispose() { for (const g of own) g.dispose(); hullMat.dispose(); ropeMat.dispose(); boatMat.dispose(); boatTex.dispose(); sailMat.dispose(); lineMat.dispose(); coinMat.dispose(); arcMat.dispose(); fireMat.dispose(); brickMat.dispose(); farMat.dispose(); for (const m of shipMats.values()) m.dispose(); }, // shipMats are the ship's own clones, never the kit's
  };
}