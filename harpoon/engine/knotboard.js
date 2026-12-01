// The knot board round (the owner, 2026-11-30: "the knots are hard to find, th box where they are kept does not give any
// indication tehy are there and it is hard to see them. ther is no sign, clue or shopkeeper"). Pure data, no three: the
// ship chandler's knot board on its stand's quay face, the six knots on it as tarred-hemp line along paths, the painted
// names and header, and the chandler's hanging shop sign over his window. engine/chandlery.js draws all of it from here;
// tests/knotboard.test.js reads the same numbers (each knot hangs where the logic's peg is, dockmap.js KNOT_PEGS).
//
// A knot's own space: u to the warden's right as he faces the board from the quay (world -z), v up, w out of the board
// toward him (world +x); the origin is its peg's middle on the board's face. Each knot is one or two lines, each a run
// of points the line's middle passes through (the engine runs a smooth curve through them); `r` is the line's radius.

import { KNOT_PEGS, PLACES, KNOTS } from '../logic/dockmap.js';

/**
 * The board. `faceX` its front face (it is 0.035 m thick, its back on the stand's quay face, x -13.4, over the stand's
 * two battens); y0..y1 and z0..z1 its extent (1.84 by 0.9 m: six knots 0.3 m apart want 1.8 m); `pegY` the pegs' height
 * (a man's eye is at 1.65 m); `pegOut` how far a peg stands out and `pegR` its radius; `header` the painted board across
 * the top (y0..y1); `names` the row of painted names under the knots (their middle's height and each one's width and
 * height); `border` the rope frame round the board's edge (its inset and radius); `wash` the constant share of its own
 * colour every surface of the board carries (under the 0.34 cap, no time term), as the inn's door leaves carry 0.22:
 * the chandler's lamp pool stands behind the board's plane (dockart.js LIGHT_SEATS, x -14), so no lamp falls on its face.
 */
export const KNOT_BOARD = Object.freeze({
  faceX: -13.337, thick: 0.035, y0: 1.0, y1: 1.9, z0: PLACES.knotBoard.z - 0.92, z1: PLACES.knotBoard.z + 0.92,
  pegY: 1.68, pegOut: 0.075, pegR: 0.013, knobR: 0.02,
  header: Object.freeze({ y0: 1.775, y1: 1.885, inset: 0.05, proud: 0.006 }),
  names: Object.freeze({ y: 1.205, w: 0.29, h: 0.14, proud: 0.004 }), // (KB2a: "make the names bigger"; it was 0.27 by 0.06 at 1.3 m) two lines of condensed sign-writer's letters, about 45 mm tall
  border: Object.freeze({ inset: 0.022, r: 0.011 }),
  wash: 0.24,
  title: 'KNOTS FOR THE GREEN HAND', // painted across the header (the brief's own words, for the owner's review)
  stain: 0x2a1f17, pale: 0xd8ccae, ink: 0x1a1410, hemp: 0x9a7448, hemp2: 0xb08a5a, tar: 0x4a3524,
  // (KB2a: "colour the sheet bend's two lines differently") a knot that joins two lines shows them in two lines of the
  // chandler's stock: a barked (cutch-tanned, red-brown) line and a white manila one, apart at any distance; one-line knots
  // stay in the tarred hemp. tones[i] is a line's colour by its `tone`.
  tones: Object.freeze([0x9a7448, 0xe6d8b4, 0x8c4a26]),
});

/**
 * The chandler's hanging shop sign (the owner: "ther is no sign"): a painted board on an iron bracket over his shop
 * window (the inn's east face, dockart.js innFrontPlan: the shop window's middle at z 7.25, 1.2 to 2.25 m up), its face
 * to the quay. The bracket is a bar along the wall `out` metres from it, held by two arms with a brace under each; the
 * board hangs from it by two iron eyes. Nothing above 2.2 m stands more than 0.35 m from the wall (dockart.js INN.highProud).
 * The board is pale with a dark rule round it and dark lettering, the Pequod's name board's way (pequod.js STERN_PAINT),
 * with a painted fouled anchor before the words.
 */
export const CHANDLER_SIGN = Object.freeze({
  // (KB1a: "make the sign bigger"; it was 1.6 by 0.42 m, z 6.2 to 7.8, 2.42 to 2.84 m up) 2.1 by 0.62 m, under the inn's string course
  wallX: -16, out: 0.3, thick: 0.045, y0: 2.3, y1: 2.92, z0: 5.85, z1: 7.95, barY: 3.06, arms: Object.freeze([5.95, 7.85]), eyes: Object.freeze([6.1, 7.7]),
  words: 'SHIP CHANDLER', board: 0xd2c6a6, ink: 0x1a1410, iron: 0x15120f,
});

// ---- the knots, in a knot's own space ----------------------------------------------------------------------------

const R = 0.0105; // the display line: about 21 mm of tarred hemp, stout enough to read at arm's length
const P = (u, v, w) => [u, v, w];
/** Points round an ellipse in the board's plane: centre (cu, cv), radii (ru, rv), from angle a0 to a1 (radians, 0 is +u, PI/2 is +v), n steps, depth w(t) for t 0..1. */
function arc(cu, cv, ru, rv, a0, a1, n, w) {
  const out = [];
  for (let i = 0; i <= n; i++) { const t = i / n; const a = a0 + (a1 - a0) * t; out.push(P(cu + ru * Math.cos(a), cv + rv * Math.sin(a), typeof w === 'function' ? w(t) : w)); }
  return out;
}
/** The top of every line: it comes over its peg from behind and hangs down its front (a short end lies on the board behind it). */
const drape = (u = 0) => [P(u - 0.004, -0.02, 0.012), P(u - 0.006, 0.006, 0.03), P(u, R + 0.013, 0.045), P(u + 0.004, 0.004, 0.058), P(u + 0.004, -0.03, 0.05)];
const lerpW = (a, b) => (t) => a + (b - a) * t;
/** A knot's body drawn `k` times larger about its peg, in the board's plane only (its depths stay those of the crossings). */
const bigger = (k, pts) => pts.map((p) => P(p[0] * k, p[1] * k, p[2]));
const HI = 0.052; const LO = 0.022; const MID = 0.037; // over, under and between at a crossing

/**
 * The reef knot and the granny as one drawing (KB2a: "make the reef and granny a clear matching pair"). Two lines, the barked
 * (tone 2) from the peg's left and the white manila (tone 1) from its right, a sling from the peg, meet at a flat knot under
 * it: each line's bight lies round the other's neck, the barked bight's curve to the right, the white's to the left (each
 * curve `rc` round, each neck `g` either side of the middle line, the knot's middle `c` under the peg). The crossings go
 * over and under in turn, as a reef's do. The two knots differ only in what teaches them apart: in the reef each end comes
 * out beside its own standing part and lies flat along the line (the barked out left, the white out right); in the granny
 * the second half is turned the wrong way, so the ends stand across the line, the barked one down and the white one up.
 */
function reefPair(granny) {
  const c = -0.16; const rc = 0.04; const g = 0.016; const a = 0.04; const k = Math.sqrt(rc * rc - g * g); // k: where a neck crosses the other's curve
  const flip = (w) => (w === HI ? LO : w === LO ? HI : w); // the white line's depth at a crossing is the barked one's turned over
  // the barked line in the knot's own space, from its standing part on the left; `o` its depth at each crossing (A to F, in its own order)
  const o = granny ? [HI, LO, HI, HI, LO, LO] : [HI, LO, HI, LO, HI, LO];
  const core = [
    P(-0.09, c + 0.03, MID), P(-0.082, c + g + 0.002, MID), P(-a - k, c + g, o[0]), P(-0.035, c + g, MID), // in along the upper neck, over the white curve (A)
    P(0, c + 0.028, o[1]), P(a, c + rc, MID), // widening to its own curve, across the white line's upper leg (B)
    P(a + rc * Math.cos(1.0), c + rc * Math.sin(1.0), MID), P(a + k, c + g, o[2]), P(a + rc, c, MID), P(a + k, c - g, o[3]), P(a + rc * Math.cos(1.0), c - rc * Math.sin(1.0), MID), // round its curve, over and under the white legs (C, D)
    P(a, c - rc, MID), P(0, c - 0.028, o[4]), P(-0.035, c - g, MID), P(-a - k, c - g, o[5]), P(-0.082, c - g - 0.002, MID), // back along the lower neck (E), across the white curve (F)
  ];
  const endFlat = [P(-0.1, c - g - 0.003, MID), P(-0.12, c - g - 0.002, MID), P(-0.138, c - g, MID)]; // the reef: out along the line, under its standing part
  const endAcross = [P(-0.094, c - g - 0.012, MID), P(-0.098, c - 0.055, MID), P(-0.1, c - 0.1, MID)]; // the granny: turned down across the line
  const barked = [...drape(-0.006), P(-0.03, -0.06, MID), P(-0.075, c + 0.055, MID), ...core, ...(granny ? endAcross : endFlat)];
  const mirror = (q) => P(-q[0], q[1], flip(q[2]));
  const white = [P(0.004, -0.03, 0.04), P(0.03, -0.06, MID), P(0.075, c + 0.055, MID), ...core.map(mirror),
    ...(granny ? [P(0.094, c - g + 0.012, MID), P(0.098, c + 0.045, MID), P(0.1, c + 0.085, MID)] // the granny's white end stands up across the line
      : endFlat.map(mirror))];
  return [{ tone: 2, r: R, pts: barked }, { tone: 1, r: R, pts: white }];
}

/**
 * Each knot as lines: [{ pts, r, tone }] (tone 0 the hemp, 1 the paler second line where a knot joins two). The shapes
 * are made to read at arm's length by what each knot is for: the bowline a fixed loop hung below a small collar with its
 * end inside the loop; the reef knot two lines' bights locked flat with each end alongside its own line; the sheet bend
 * a thin line bent round the bight of a thick one; the clove hitch two turns round a short spar, riding over each other;
 * the figure of eight an "8" in the end of a line; the granny the reef's lines with the ends standing across.
 */
export function knotLines(name) {
  switch (name) {
    case 'bowline': return [{ tone: 0, r: R, pts: [ // (KB2a: "show the bowline's collar") larger, the collar round the standing part over the small loop shown on its open face
      ...drape(0), ...bigger(1.12, [P(0.0, -0.048, MID), P(0.001, -0.08, HI), // the standing part, down over the small loop's crossing
      ...arc(-0.03, -0.11, 0.032, 0.032, 0, -Math.PI * 1.5, 12, MID), // the small loop (the rabbit's hole): round its right, foot, left and top
      P(0.002, -0.081, LO), P(0.03, -0.1, MID), // under the standing part and out to the right
      ...arc(0, -0.235, 0.074, 0.095, Math.PI * 0.36, -Math.PI * 1.36, 18, MID), // the big loop: down its right side, round its foot, up its left
      P(-0.04, -0.158, MID), P(-0.035, -0.142, LO), P(-0.03, -0.11, MID), P(-0.027, -0.076, HI), // the end up through the small loop: behind its foot, before its top
      P(-0.03, -0.052, HI), P(-0.014, -0.033, HI + 0.006), P(0.0, -0.03, HI + 0.008), P(0.018, -0.034, HI), P(0.034, -0.048, MID), // the collar: across the standing part's face...
      P(0.02, -0.062, LO), P(0.0, -0.064, LO * 0.6), P(-0.016, -0.068, LO), // ...and round behind it
      P(-0.016, -0.082, HI), P(-0.014, -0.11, MID), P(-0.012, -0.142, LO), P(-0.01, -0.18, MID), P(-0.008, -0.212, MID), // back down through the small loop: the end lies inside the big loop
    ])] }];
    case 'reef': return reefPair(false); // (KB2a: "make the reef and granny a clear matching pair") one drawing, the ends told apart
    case 'granny': return reefPair(true);
    case 'sheetbend': { // a thick barked line's bight hangs from the peg; a thin white line comes up through it, round behind its neck and under itself
      const T = 0.0135; const t = 0.0085;
      return [
        { tone: 2, r: T, pts: [...drape(-0.012), P(-0.03, -0.09, MID), P(-0.034, -0.16, MID), ...arc(0, -0.2, 0.034, 0.05, Math.PI, Math.PI * 2, 10, MID), P(0.034, -0.15, MID), P(0.03, -0.115, MID)] }, // its end: the bight's right leg
        { tone: 1, r: t, pts: [P(0.004, -0.33, MID), P(0.002, -0.27, MID), P(0.0, -0.245, LO), P(0.0, -0.215, HI), P(0.0, -0.175, HI), // up through the bight, front of it
          P(0.035, -0.156, HI), P(0.056, -0.148, MID), P(0.042, -0.136, LO), P(0.0, -0.134, LO * 0.6), P(-0.042, -0.138, LO), P(-0.058, -0.15, MID), // round behind both legs of the bight
          P(-0.04, -0.163, HI + 0.004), P(-0.012, -0.152, HI + 0.008), P(0.012, -0.142, LO + 0.01), P(0.03, -0.122, MID), P(0.04, -0.1, MID)] }, // over the left leg, under itself, its end up beside the bight
      ];
    }
    case 'clove': { // over its peg, down to a short spar under it, two turns round the spar riding over each other, the end out under the second
      const S = CLOVE_SPAR; const rr = S.r + R + 0.001;
      const turn = (u0, u1, a0, a1, n) => { const out = []; for (let i = 0; i <= n; i++) { const k = i / n; const a = a0 + (a1 - a0) * k; out.push(P(u0 + (u1 - u0) * k, S.v + rr * Math.sin(a), S.w + rr * Math.cos(a))); } return out; };
      return [{ tone: 0, r: R, pts: [...drape(-0.03), P(-0.034, -0.04, 0.05), // down to the spar
        ...turn(-0.034, -0.012, Math.PI / 2 - 0.3, -Math.PI * 1.5, 14), // the first turn: down its face, under, up behind and over
        ...turn(-0.012, 0.02, Math.PI / 2, -Math.PI * 1.5 - 0.2, 14).slice(1), // riding across the first, the second turn
        P(0.004, S.v - rr * 0.6, S.w + rr + 0.004), P(0.004, S.v - 0.05, MID), P(0.0, S.v - 0.1, MID), P(-0.002, S.v - 0.15, MID)] }]; // the end out under the riding turn, hanging
    }
    case 'figureeight': return [{ tone: 0, r: R, pts: [ // a stopper in the line's end: an "8", the end out of its top and hanging down its right
      ...drape(0), P(0.0, -0.052, HI),
      ...arc(0, -0.098, 0.045, 0.046, Math.PI / 2, -Math.PI / 2 + 0.25, 9, HI), // the upper lobe's right side, down to the crossing (over)
      P(-0.02, -0.16, MID), ...arc(0, -0.2, 0.05, 0.048, Math.PI * 0.82, Math.PI * 2.18, 14, MID), // round the lower lobe
      P(0.012, -0.152, LO), P(-0.02, -0.13, LO), ...arc(0, -0.098, 0.045, 0.046, Math.PI * 1.25, Math.PI * 0.62, 6, MID), // up through the crossing (under) and the upper lobe's left side
      P(-0.008, -0.05, LO), P(0.03, -0.054, LO), P(0.068, -0.08, MID), P(0.078, -0.15, MID), P(0.074, -0.22, MID)] }]; // behind the standing part, out and down
    default: return [];
  }
}

/** The clove hitch's spar: a short turned bar across the board under its peg, in the knot's own space (v its height, w its middle's depth, half its length, r its radius). */
export const CLOVE_SPAR = Object.freeze({ v: -0.1, w: 0.04, half: 0.085, r: 0.012 });

/** A knot-space point to the world, for the peg at (pz): x = face + w, y = pegY + v, z = pz - u. */
export function knotToWorld(p, pz) {
  return [KNOT_BOARD.faceX + p[2], KNOT_BOARD.pegY + p[1], pz - p[0]];
}

/**
 * The whole board as world data: for each peg (dockmap.js KNOT_PEGS, in order) its knot's lines in world points, the
 * peg, and its name's cell; and the board, its header and its border. `centre` is the mean of the knot's points (plan
 * x and z, and height), what the tests hold against its peg.
 */
export function knotBoardPlan() {
  const B = KNOT_BOARD;
  const knots = KNOT_PEGS.map((peg, i) => {
    const lines = knotLines(peg.name).map((l) => ({ tone: l.tone, r: l.r, pts: l.pts.map((p) => knotToWorld(p, peg.z)) }));
    const all = lines.flatMap((l) => l.pts);
    const centre = all.reduce((a, p) => [a[0] + p[0] / all.length, a[1] + p[1] / all.length, a[2] + p[2] / all.length], [0, 0, 0]);
    return { name: peg.name, index: i, peg: { x: B.faceX, y: B.pegY, z: peg.z }, lines, centre, nameAt: { x: B.faceX + B.names.proud, y: B.names.y, z: peg.z } };
  });
  return Object.freeze({ board: B, knots, sign: CHANDLER_SIGN, names: KNOTS });
}
