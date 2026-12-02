// The Bat's sun shaft and the low cloud over the deeper wood, as plain numbers (the owner, 2026-12-01: "the ray of
// light comes from a gap in the clouds shining thru a gap in the trees"). Pure: no three, no randomness. forest.js
// draws the beam, its pool, the canopy gap (engine/sunshaft.js) and the cloud (engine/mazeclouds.js) from these;
// hybrids.js lights the Bat from MAZE.bat.shaft and COURT_CONFIG.bat.shaftRadius, which the pool here is.
//
// The beam: its pool on the ground is the logic's light exactly (centre MAZE.bat.shaft, radius shaftRadius), and it
// rises toward the sun's bearing (SUN_LIGHT's, from the south and a little west) but steeper than the shadows'
// 35 degrees: at 35 degrees the beam would need 13 m of open sky south of its pool, and the glade is under 11 m
// across, so it would come out of the south wall's trees again. At 62 degrees it climbs to the canopy gap 11.5 m up
// still over the glade, and on up through the matching break in the cloud.
//
// The cloud: nothing before the Rabbit's gate; past it a cover that thickens with depth, smoothly, to its full at the
// Bat's glade and full from there to the end of the level (and #28's clearing past the Caterpillar's gate parts it,
// in the engine). One gap in it, over the shaft, along the beam's own line.

import { MAZE } from './courtmap.js';
import { SUN_LIGHT } from './courtlook.js';

const clamp = (k, a = 0, b = 1) => Math.max(a, Math.min(b, k));
const smooth = (k) => { const t = clamp(k); return t * t * (3 - 2 * t); };

const ELEVATION = 62 * (Math.PI / 180);
const H = Math.hypot(SUN_LIGHT[0], SUN_LIGHT[2]);
const RUN = 1 / Math.tan(ELEVATION); // metres along the ground per metre up

/** The sun shaft: its pool, its slope, the canopy gap it falls through. */
export const SHAFT = Object.freeze({
  x: MAZE.bat.shaft.x,
  z: MAZE.bat.shaft.z,
  elevation: ELEVATION,
  // per metre up, how far the beam's centre line moves on the ground (toward the light)
  lean: Object.freeze({ x: (SUN_LIGHT[0] / H) * RUN, z: (SUN_LIGHT[2] / H) * RUN }),
  canopy: 11.5, // the height of the gap in the crowns the beam falls through
  gapR: 3.2, // the gap's open radius at that height (crowns stand outside it)
  topR: 1.7, // the beam's radius at the canopy; at the ground it is the pool's, shaftRadius
  top: 14, // where the drawn beam fades out, above the crowns
});

/** The beam's centre line at height y: { x, z }. */
export function beamAt(y) {
  return { x: SHAFT.x + SHAFT.lean.x * y, z: SHAFT.z + SHAFT.lean.z * y };
}

/**
 * The beam's cross-section at height y: { x, z, r }. A horizontal circle on the centre line, the pool's own radius
 * (`poolR`, COURT_CONFIG.bat.shaftRadius) on the ground and SHAFT.topR at the canopy (and on up). The drawn beam is
 * these circles stacked (a sheared cone), so its footprint on the ground is the logic's light exactly.
 */
export function beamRing(y, poolR) {
  const c = beamAt(y);
  return { x: c.x, z: c.z, r: poolR + (SHAFT.topR - poolR) * clamp(y / SHAFT.canopy) };
}

/** The glade's open floor, inside its walls (the Bat's lair; the lanterns hang in it). */
export function lairFloor() {
  const g = MAZE.glades[2];
  const half = (8 - 2.7) / 2; // the walls' half thickness in band 3 (courtmap.js corridor(): 2.7 m by row 8)
  return { minX: g.minX + half, maxX: g.maxX - half, minZ: g.minZ + half, maxZ: g.maxZ - half };
}

export const CLOUD = Object.freeze({
  startZ: MAZE.glades[0].gate.z, // the Rabbit's gate: no cloud this side of it
  fullZ: MAZE.glades[2].z, // the Bat's glade: the cover is full from here on
  endZ: MAZE.approach.endZ,
  layers: Object.freeze({ desktop: Object.freeze([19, 22.5, 26]), phone: Object.freeze([20, 24.5]) }),
  // bat-pass2 (the critic's 8 and 9: no break showed from the glade): the break is narrower than it was (5 to 9.5 m),
  // so its soft lit edge falls inside the canopy gap's frame seen from the pool (the gap's rim is 18 degrees off the
  // beam's line there; the break's edge is 7 to 14 degrees off it at the layers' heights)
  gapIn: 2.6, // metres round the beam's line at a layer's height: open sky
  gapOut: 5.6, // and fully cloud again by here
  drift: 0.35, // m/s, the banks' drift (as the quay's fog sheets, 0.15 to 0.3, a little faster up high)
});

/** The cover (0 none, 1 full) over the wood at z: 0 short of the Rabbit's gate, smoothly to 1 at the Bat's glade, 1 on to the end. */
export function cloudCover(z) {
  return smooth((CLOUD.startZ - z) / (CLOUD.startZ - CLOUD.fullZ));
}

/** How open the cloud is at (x, z) in a layer at height y: 1 in the gap over the shaft, 0 away from it. */
export function cloudGap(x, z, y) {
  const c = beamAt(y);
  return 1 - smooth((Math.hypot(x - c.x, z - c.z) - CLOUD.gapIn) / (CLOUD.gapOut - CLOUD.gapIn));
}

/** The cloud at (x, z) in a layer at height y (defaults to the middle layer): cover with the gap cut out. */
export function cloudAt(x, z, y = CLOUD.layers.desktop[1]) {
  return cloudCover(z) * (1 - cloudGap(x, z, y));
}

// ---- bat-pass2: the sky column and the English trees round the canopy gap ---------------------------------------
// The critic (2026-12-01, 7 and 9): the crowns read as black ink on bare poles, a crown hung in the gap like a lollipop
// and a dark mass sat where the beam starts. The owner wants the gap clear and ringed with English trees.

const EYE = 1.65; // the warden's eye over the pool

/**
 * The sky column: how far from the beam's centre line, at height y, nothing of a tree may reach. Below the canopy it
 * is the beam itself and a margin (no crown in the light); from the canopy up it is the view from the pool through
 * the gap's rim, widening with height, so the cloud's break above is seen clear through the gap.
 */
export function skyColumn(y, poolR = 2.5) {
  const beam = beamRing(Math.min(y, SHAFT.top), poolR).r + 0.6;
  const view = y >= SHAFT.canopy - 1 ? (SHAFT.gapR * (y - EYE)) / (SHAFT.canopy - EYE) : 0;
  return Math.max(beam, view);
}

/** True when a tree's crown, a column at (x, z) from y0 to y1 reaching `reach` round its centre, keeps out of the sky column. */
export function crownClear(x, z, y0, y1, reach, poolR = 2.5) {
  const c0 = beamAt(0);
  if (Math.hypot(x - c0.x, z - c0.z) > 40) return true; // far from the glade
  for (let y = Math.max(0, y0); y <= y1 + 1e-9; y += 0.5) {
    const c = beamAt(y);
    if (Math.hypot(x - c.x, z - c.z) - reach < skyColumn(y, poolR)) return false;
  }
  return true;
}

/**
 * The trees round the canopy gap, as numbers (engine/sunshaft.js draws them; tests read them). Six broad English crowns
 * (oak, beech and elm-like: leafy lobed masses) on trunks standing in the glade's walls, each trunk forking at
 * `fork` into limbs that run up into its crown's lobes, the crowns leaning in over the glade toward the light and
 * ringing the gap at the canopy's height. Every lobe and limb keeps out of the sky column.
 * Returns [{ kind, trunk: [x, z], fork: [x, y, z], lobes: [[x, y, z, r, flat]], limbs: [[[x, y, z], [x, y, z], r0, r1]] }].
 */
export function canopyTrees(poolR = 2.5) {
  const hole = beamAt(SHAFT.canopy);
  let seed = 0x0a4e;
  const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  // trunks in the walls round the glade (x, z): west, south-west, south, east, north, north-west; kind 0 oak, 1 beech, 2 elm
  const TRUNKS = [[-20.2, -126.2, 0], [-19.6, -119.4, 1], [-12.6, -119.5, 0], [-4.4, -125.6, 2], [-12.2, -136.4, 1], [-20.1, -133.6, 0]];
  const trees = [];
  for (const [tx, tz, kind] of TRUNKS) {
    const ax = hole.x - tx; const az = hole.z - tz; const al = Math.hypot(ax, az);
    const ux = ax / al; const uz = az / al; // toward the gap
    const px = -uz; const pz = ux; // across
    const reachIn = Math.max(0, al - SHAFT.gapR - 1.4); // how far its crown leans in over the glade toward the gap's rim
    const forkY = kind === 2 ? 7.2 : 5.6 + rnd() * 0.8; // the elm's clean bole is the tallest
    const fork = [tx + ux * Math.min(1.2, reachIn * 0.15), forkY, tz + uz * Math.min(1.2, reachIn * 0.15)];
    const lobes = [];
    const n = kind === 2 ? 5 : 6;
    for (let i = 0; i < n; i++) {
      const t = n === 1 ? 0.5 : i / (n - 1); // back of the crown (over the trunk) to its front (at the gap's rim)
      const side = (rnd() - 0.5) * (kind === 1 ? 5.2 : 4.4);
      const along = -1.2 + t * (reachIn + 1.2);
      const r = (kind === 1 ? 2.0 : 1.75) + rnd() * 0.7 - t * 0.35;
      const y = forkY + 2.6 + t * (SHAFT.canopy - forkY - 2.0) + (rnd() - 0.3) * 1.4 + (kind === 2 ? 1.2 * (1 - t) : 0);
      let lx = tx + ux * along + px * side; let lz = tz + uz * along + pz * side;
      // out of the sky column: pushed straight away from the beam's line at its height until clear
      for (let k = 0; k < 40; k++) {
        const c = beamAt(y);
        const d = Math.hypot(lx - c.x, lz - c.z);
        const need = skyColumn(y, poolR) + r * 0.95;
        if (d >= need) break;
        lx = c.x + ((lx - c.x) / (d || 1)) * need; lz = c.z + ((lz - c.z) / (d || 1)) * need;
      }
      lobes.push([lx, y, lz, r, kind === 2 ? 0.85 : 0.72]);
    }
    // a limb from the fork into each lobe (ending inside it, so the crown's leaf hides its tip), and the bole
    const limbs = [[[tx, -0.1, tz], fork, kind === 2 ? 0.36 : 0.44, 0.3]];
    for (const [lx, ly, lz, r] of lobes) {
      const k = 1 - (r * 0.45) / Math.max(1, Math.hypot(lx - fork[0], ly - fork[1], lz - fork[2]));
      limbs.push([fork, [fork[0] + (lx - fork[0]) * k, fork[1] + (ly - fork[1]) * k, fork[2] + (lz - fork[2]) * k], 0.22, 0.07]);
    }
    trees.push({ kind, trunk: [tx, tz], fork, lobes, limbs });
  }
  return trees;
}
