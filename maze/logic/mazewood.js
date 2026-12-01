// The maze wood prototype (the owner, 2026-11-30: "build the prototyps on the first seciton of the maaze
// betweeen the rose court and the rabbits gate"): band 1 only (MAZE.bands[0], rows 0 to 3, z -24 to -56: the
// Rose Court's maze entrance to the White Rabbit's gate), behind a switch (window.__mazeWood). Off, band 1 is drawn exactly as
// before. On, engine/mazewood.js draws it:
//   - the tall trees (the wall junctions' and the belt's outside) as the walk's rich trees (tunnelwood.js:
//     its blueprints, fluted trunks, limbs, the 512 px leaf atlas's cards and its wind), each at its own
//     tall-tree spot, full within R metres of the eye and the maze's own simple tree beyond;
//   - the hedge walls still as the bushes that fill the collision boxes (so a wall reads as a wall), with the
//     walk's leaf and bark textures laid over them and its wind, and the walk's leaf cards on their faces that
//     look onto a corridor (never on a face buried in the wall).
// Pure data and geometry: no DOM, no three.js, no randomness. Collision is untouched: every rich tree's trunk
// stands inside the existing wall boxes (thinned or drawn toward its junction until it does), or wholly beyond
// the outer walls where no one can walk; no box is added (solidkit.js stays the one kit).

import { MAZE, mazeBoxes } from './courtmap.js';

const f = (o) => {
  Object.values(o).forEach((v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) f(v); });
  return Object.freeze(o);
};

/**
 * The switch (off unless asked for, so the before and the after are the same build): the page's
 * window.__mazeWood set to true (or 1) before the game loads, as the walk's tier hook window.__smokeTunnelTier is.
 * The game reads nothing from its address (wonderland A4), so there is no address toggle. Pure: the caller
 * passes the global's value; anything else, or nothing (node, tests), is off.
 */
export function mazeWoodOn(flag) {
  return flag === true || flag === 1 || flag === '1';
}

const BAND = MAZE.bands[0];
/** Band 1's zone (forest.js zoneZ(1)): the court's maze entrance (z0) to the Rabbit's gate line. */
export const ZONE = f({ band: 1, minZ: MAZE.z0 - MAZE.cell * (BAND.rows[1] + 1), maxZ: MAZE.z0 - MAZE.cell * BAND.rows[0] });

/**
 * Per tier (logic/tunnelwalk.js TIERS names; the phone tier's kit is the walk's phone kit: plainer trunks and
 * limbs, flat one-segment cards, no bump or roughness maps, about a quarter of each crown's cards kept):
 *   R: metres from the eye within which a chunk is alive (its rich trees full, its hedge cards drawn); hyst: how
 *   much farther an alive chunk stays alive; richCap: the most rich trees full at once in the zone; cardCap: the
 *   most leaf cards (the rich trees' and the hedges' together) alive at once in the zone; hedgeCards: cards on
 *   each hedge face that looks onto a corridor; budgetMs: the expansion's time a frame (one chunk at least).
 * The caps were set by the zone's triangle cap (the wood's frame cap then, 600 thousand triangles and 250 draw
 * calls: wonderland 02-design.md; band 1's walk peaked at 568.6 thousand before the prototype). The maze's cap is now
 * MAZE_CAP (below); these are unchanged.
 */
export const MAZE_WOOD = f({
  tiers: {
    desktop: { R: 26, hyst: 4, richCap: 5, cardCap: 1600, hedgeCards: 2, budgetMs: 2 },
    phone: { R: 18, hyst: 3, richCap: 4, cardCap: 1100, hedgeCards: 1, budgetMs: 1.5 },
  },
  chunk: 8, // metres: the chunks are the maze's own cells, and as wide in the belt
  clear: 5.2, // a limb or a card below this height that reaches a corridor is left off (the walk's own clearing)
  trunkBase: 1.8, // the walk's unit trunk's widest reach (sculptedWood: bottom radius 1.04, root flare 0.52, ridges): engine checks it
  trunkMin: 0.45, // a trunk is thinned to fit its wall no further than this share of its own width
  margin: 0.05, // metres a trunk stays inside its wall's faces
  hedgeReach: 1.0, // metres past a wall box the hedge's bushes and their cards reach at most
});

/**
 * The maze's own per-frame cap with the maze wood on (draw calls and triangles in view at once, the shadow pass
 * included), the one place it is set: every reader goes through mazeCap (the measuring harness,
 * scripts/mazewood-measure.mjs; the browser smoke never turns the maze wood on, and its 600 thousand and 250 still
 * judge the wood it draws). The wood's cap was 600 thousand triangles and 250 draw calls on both
 * tiers (wonderland 02-design.md, Cross-cutting). The owner, 2026-12-01, raised it for the maze's natural shapes:
 * "the maze works fine on the phone and on the computer the number of triangles and polygons can be raised ... There
 * are no issues at all with gameplay refresh rates so that's up the complexity of the number of polygons and triangles
 * available." The ceiling given was 900 thousand and 375 on desktop, the phone scaled the same way from its figures
 * (the same 600 thousand and 250: so at most 900 thousand and 375 too). These are what the natural shapes need, with
 * room: the measured peaks (the harness's stands and walks, 2026-12-01) were 742 thousand and 239 on desktop and 700
 * thousand and 233 on the phone tier.
 */
export const MAZE_CAP = f({
  desktop: { triangles: 850000, calls: 300 },
  phone: { triangles: 800000, calls: 300 },
});
/** The owner's ceiling for the raise (2026-12-01): no cap above it without asking. */
export const MAZE_CAP_CEILING = f({ triangles: 900000, calls: 375 });
/** The maze's cap on a tier ('desktop' or 'phone'; anything else is desktop's). */
export const mazeCap = (tier) => MAZE_CAP[tier] || MAZE_CAP.desktop;

/** The wall boxes that touch band 1 (with a cell's margin), for the fit and the clearing. */
export const BAND_BOXES = f(mazeBoxes().filter((b) => b.maxZ > ZONE.minZ - MAZE.cell && b.minZ < ZONE.maxZ + MAZE.cell));
/** The outer walls' far faces (x): past them no one walks. */
export const OUTER = f({
  minX: Math.min(...BAND_BOXES.map((b) => b.minX)),
  maxX: Math.max(...BAND_BOXES.map((b) => b.maxX)),
});

const inBox = (b, x, z, pad) => x > b.minX - pad && x < b.maxX + pad && z > b.minZ - pad && z < b.maxZ + pad;
/** True when (x, z) lies in a wall box (pad: metres around each box, negative inside it). */
export function walledAt(x, z, pad = 0, boxes = BAND_BOXES) {
  for (const b of boxes) if (inBox(b, x, z, pad)) return true;
  return false;
}
/** True when (x, z) with reach r lies wholly beyond the outer walls (the belt: nobody walks there). */
export const beyondWalls = (x, r = 0) => x - r > OUTER.maxX || x + r < OUTER.minX;

const RING = 16;
/** True when the disc of radius r round (x, z) lies inside the union of the wall boxes (sampled: the centre, a ring at r and one at r / 2). */
export function discInWalls(x, z, r, boxes = BAND_BOXES) {
  if (!walledAt(x, z, 0, boxes)) return false;
  for (const k of [1, 0.5]) {
    for (let i = 0; i < RING; i++) {
      const a = (i / RING) * Math.PI * 2;
      if (!walledAt(x + Math.cos(a) * r * k, z + Math.sin(a) * r * k, 0, boxes)) return false;
    }
  }
  return true;
}

/**
 * Where a rich tree's trunk can stand for a tall-tree spot (x, z), its junction (jx, jz) and its trunk's full
 * reach (metres): { x, z, thin, where } with thin (0..1] the share of its width it keeps and where 'wall'
 * (inside the wall boxes) or 'belt' (beyond the outer walls); null when it cannot stand there at all (then the
 * spot keeps its simple tree). Tries the spot itself, thinning down to trunkMin; then steps toward its junction.
 */
export function fitTrunk(x, z, reach, jx = x, jz = z, boxes = BAND_BOXES) {
  const { trunkMin, margin } = MAZE_WOOD;
  for (const step of [0, 0.25, 0.5, 0.75, 1]) {
    const px = x + (jx - x) * step; const pz = z + (jz - z) * step;
    for (let thin = 1; thin >= trunkMin - 1e-9; thin -= 0.05) {
      const r = reach * thin + margin;
      if (beyondWalls(px, r)) return { x: px, z: pz, thin: +thin.toFixed(2), where: 'belt' };
      if (discInWalls(px, pz, r, boxes)) return { x: px, z: pz, thin: +thin.toFixed(2), where: 'wall' };
    }
  }
  return null;
}

/**
 * The clearing (the walk's own rule, tunnelwood.js intrudes): a limb or a card at (x, y, z) reaching r below
 * `clear` metres that is not wholly inside a wall, nor wholly beyond the outer walls, would hang in a corridor.
 */
export function intrudes(x, y, z, r, boxes = BAND_BOXES) {
  if (y > MAZE_WOOD.clear) return false;
  if (beyondWalls(x, r)) return false;
  if (z - r > MAZE.z0) return false; // (the court's side of its hedge)
  return !(walledAt(x, z, -r, boxes));
}

/** Which chunk holds (x, z): { i, cx, cz } (cells of MAZE_WOOD.chunk metres from x -72 and from the zone's near edge). */
export const CHUNK_X0 = -72;
export const CHUNK_COLS = 18;
export const CHUNK_ROWS = Math.round((ZONE.maxZ - ZONE.minZ) / MAZE_WOOD.chunk);
export function chunkOf(x, z) {
  const cx = Math.max(0, Math.min(CHUNK_COLS - 1, Math.floor((x - CHUNK_X0) / MAZE_WOOD.chunk)));
  const cz = Math.max(0, Math.min(CHUNK_ROWS - 1, Math.floor((ZONE.maxZ - z) / MAZE_WOOD.chunk)));
  return cz * CHUNK_COLS + cx;
}
/** A chunk's nearest distance (metres, top view) to (x, z). */
export function chunkDistance(i, x, z) {
  const cx = i % CHUNK_COLS; const cz = Math.floor(i / CHUNK_COLS);
  const x0 = CHUNK_X0 + cx * MAZE_WOOD.chunk; const z1 = ZONE.maxZ - cz * MAZE_WOOD.chunk;
  const dx = Math.max(x0 - x, 0, x - (x0 + MAZE_WOOD.chunk));
  const dz = Math.max(z1 - MAZE_WOOD.chunk - z, 0, z - z1);
  return Math.hypot(dx, dz);
}

/**
 * The radial window: which chunks are alive for an eye at (x, z), nearest first, within R (an alive chunk
 * within R + hyst), and only while the zone's caps hold. counts[i] = { trees, cards } of chunk i; alive: a
 * Set of the chunks alive now (for the hysteresis). Returns { list, trees, cards } (list: chunk indices).
 */
export function radialWindow(x, z, tier, counts, alive = new Set()) {
  const cand = [];
  for (let i = 0; i < counts.length; i++) {
    if (!counts[i] || (!counts[i].trees && !counts[i].cards)) continue;
    const d = chunkDistance(i, x, z);
    if (d <= tier.R || (alive.has(i) && d <= tier.R + tier.hyst)) cand.push([d, i]);
  }
  cand.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const list = []; let trees = 0; let cards = 0;
  for (const [, i] of cand) {
    const c = counts[i];
    if (trees + c.trees > tier.richCap || cards + c.cards > tier.cardCap) continue; // (a nearer chunk always wins its place)
    list.push(i); trees += c.trees; cards += c.cards;
  }
  return { list, trees, cards };
}
