// A planked door leaf, shared (the dock round; the owner, 2026-11-30: the Spouter-Inn's door "should behave more like
// the castle doors"). This is the castle's own leaf, lifted out of castle.js's builder unchanged: boards about 0.22 m
// wide with a 3 mm seam at each edge and their own tone, three iron straps proud of them, and a pull ring. The castle
// calls it with no options and gets the parts it always built, in the same order, from its own `box`; the inn calls it
// for a pair of its own (short strap hinges, no ring: an inn's latch is added by its builder).
// Pure geometry planning: every part is made by the caller's `box(x, y, z, w, h, d, colour, turn, vary)`, so each room
// keeps its own material, tinting and merge. No three, no clock, no random number.

/** The castle's tones: warm dark oak boards, near-black iron, a brass ring. */
export const LEAF_TONES = Object.freeze({ board: 0x2d1f15, strap: 0x121010, ring: 0x8a6d36 });

/**
 * One leaf's parts, built along +x from its hinge (x 0) to its free edge, standing on y 0, its thickness about z 0.
 * F: { half: half the doorway's width, length: the leaf's own length (half less the seam), leafH: its height }
 *    (doorleaves.js leafFrameOf, dockmap.js tavernLeafFrame).
 * LEAF: { seam, board, strap, ring: { from, to, d, w, y, h } } (doorleaves.js LEAF's shape).
 * o.strapLen: how far the straps run from the hinge (default: the whole leaf, the castle's bands).
 * o.ring: false leaves the pull ring off. o.tone: { board, strap, ring } overrides.
 */
export function leafParts(F, LEAF, box, o = {}) {
  const tone = { ...LEAF_TONES, ...(o.tone || {}) };
  const lw = F.half; const h = F.leafH;
  const parts = [];
  const n = Math.round(lw / 0.22);
  for (let i = 0; i < n; i++) parts.push(box((i + 0.5) * (lw / n), h / 2, 0, lw / n - 2 * LEAF.seam, h, LEAF.board, tone.board, 0, 0.3));
  // the iron straps stop 3 mm short of the meeting edge, as the boards do: the shut pair meet on a
  // 6 mm seam, with no strap ends lying face to face (shimmer), and a leaf swinging to clears the
  // other's corner (logic/cutaway.js LEAF)
  const sl = o.strapLen || F.length;
  for (const yy of [0.35, h * 0.5, h - 0.35]) parts.push(box(sl / 2, yy, 0, sl, 0.09, LEAF.strap, tone.strap, 0, 0.1));
  if (o.ring !== false) {
    const R = LEAF.ring;
    parts.push(box(lw - (R.from + R.to) / 2, h * R.y, 0, R.w, R.h, R.d, tone.ring, 0, 0.1));
  }
  return parts;
}
