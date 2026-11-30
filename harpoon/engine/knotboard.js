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
  names: Object.freeze({ y: 1.3, w: 0.27, h: 0.06, proud: 0.004 }),
  border: Object.freeze({ inset: 0.022, r: 0.011 }),
  wash: 0.24,
  title: 'KNOTS FOR THE GREEN HAND', // painted across the header (the brief's own words, for the owner's review)
  stain: 0x2a1f17, pale: 0xd8ccae, ink: 0x1a1410, hemp: 0x9a7448, hemp2: 0xb08a5a, tar: 0x4a3524,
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
  wallX: -16, out: 0.3, thick: 0.04, y0: 2.42, y1: 2.84, z0: 6.2, z1: 7.8, barY: 2.98, arms: Object.freeze([6.3, 7.7]), eyes: Object.freeze([6.45, 7.55]),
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
const HI = 0.052; const LO = 0.022; const MID = 0.037; // over, under and between at a crossing

/**
 * Each knot as lines: [{ pts, r, tone }] (tone 0 the hemp, 1 the paler second line where a knot joins two). The shapes
 * are made to read at arm's length by what each knot is for: the bowline a fixed loop hung below a small collar with its
 * end inside the loop; the reef knot two lines' bights locked flat with each end alongside its own line; the sheet bend
 * a thin line bent round the bight of a thick one; the clove hitch two turns round a short spar, riding over each other;
 * the figure of eight an "8" in the end of a line; the granny the reef's lines with the ends standing across.
 */
export function knotLines(name) {
  switch (name) {
    case 'bowline': return [{ tone: 0, r: R, pts: [
      ...drape(0), P(0.002, -0.06, MID), // the standing part
      P(0.022, -0.078, HI), P(0.02, -0.1, HI), P(0.0, -0.108, MID), P(-0.02, -0.097, LO), P(-0.018, -0.076, LO), P(0.0, -0.07, MID), // the small loop (the rabbit's hole), round the standing part
      P(-0.03, -0.098, HI), P(-0.055, -0.14, MID), ...arc(0, -0.205, 0.068, 0.085, Math.PI * 0.9, Math.PI * 2.1, 14, MID), // down the loop's left side, round its foot, up its right
      P(0.04, -0.13, MID), P(0.018, -0.104, LO), P(0.006, -0.082, LO), // up through the small loop from behind
      P(-0.008, -0.062, LO), P(-0.02, -0.052, LO), P(0.0, -0.044, LO * 0.7), P(0.022, -0.054, MID), // round behind the standing part
      P(0.018, -0.082, HI), P(0.014, -0.106, HI), P(0.012, -0.135, MID), P(0.012, -0.17, MID), // and back down through the small loop: the end lies inside the big loop
    ] }];
    case 'reef': { // a sling from the peg, its two ends joined at the foot by a reef knot; each end lies along its own line
      const c = -0.2;
      return [
        { tone: 0, r: R, pts: [...drape(-0.006), P(-0.03, -0.08, MID), P(-0.058, c + 0.03, MID), // the left line down to the knot
          P(-0.045, c + 0.012, HI), P(-0.01, c + 0.014, LO), P(0.03, c + 0.012, HI), ...arc(0.04, c, 0.016, 0.014, Math.PI / 2, -Math.PI / 2, 6, lerpW(HI, LO)), // across the top and round the right
          P(0.01, c - 0.014, HI), P(-0.03, c - 0.012, LO), P(-0.058, c - 0.02, MID), P(-0.07, c - 0.05, MID), P(-0.072, c - 0.085, MID)] }, // back under and out left: its end hangs beside its own line
        { tone: 1, r: R, pts: [P(0.004, -0.03, 0.04), P(0.03, -0.08, MID), P(0.058, c + 0.034, MID), // the right line down (it shares the peg's drape)
          P(0.045, c + 0.02, LO), P(0.01, c + 0.022, HI), P(-0.03, c + 0.02, LO), ...arc(-0.04, c, 0.018, 0.022, Math.PI / 2, Math.PI * 1.5, 6, lerpW(LO, HI)), // across the top, round the left, outside the left line's bight
          P(-0.01, c - 0.022, LO), P(0.03, c - 0.02, HI), P(0.058, c - 0.026, MID), P(0.07, c - 0.055, MID), P(0.072, c - 0.09, MID)] }, // back and out right: its end beside its own line
      ];
    }
    case 'granny': { // the reef's sling, but its second half turned the wrong way: the ends stand across the lines, one up, one down
      const c = -0.2;
      return [
        { tone: 0, r: R, pts: [...drape(-0.006), P(-0.03, -0.08, MID), P(-0.058, c + 0.03, MID),
          P(-0.045, c + 0.012, HI), P(-0.01, c + 0.014, LO), P(0.03, c + 0.012, HI), ...arc(0.04, c, 0.016, 0.014, Math.PI / 2, -Math.PI / 2, 6, lerpW(HI, LO)),
          P(0.01, c - 0.014, HI), P(-0.012, c - 0.02, LO), P(-0.006, c - 0.05, MID), P(0.0, c - 0.09, MID)] }, // its end goes straight down out of the middle, across its own line
        { tone: 1, r: R, pts: [P(0.004, -0.03, 0.04), P(0.03, -0.08, MID), P(0.058, c + 0.034, MID),
          P(0.045, c + 0.02, LO), P(0.01, c + 0.022, HI), P(-0.03, c + 0.02, LO), ...arc(-0.04, c, 0.018, 0.022, Math.PI / 2, Math.PI * 1.5, 6, lerpW(LO, HI)),
          P(-0.01, c - 0.022, LO), P(0.012, c - 0.006, HI), P(0.008, c + 0.03, HI), P(0.004, c + 0.07, MID)] }, // and this one stands straight up the sling's middle
      ];
    }
    case 'sheetbend': { // a thick line's bight hangs from the peg; a thin, paler line comes up through it, round behind its neck and under itself
      const T = 0.0135; const t = 0.0075;
      return [
        { tone: 0, r: T, pts: [...drape(-0.012), P(-0.03, -0.09, MID), P(-0.034, -0.16, MID), ...arc(0, -0.2, 0.034, 0.05, Math.PI, Math.PI * 2, 10, MID), P(0.034, -0.15, MID), P(0.03, -0.115, MID)] }, // its end: the bight's right leg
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
