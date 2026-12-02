// The ways out of the yard and the cave open in a short cut scene (issue #29, the owner, 23:0x and
// 23:3x PST). The yard: the last foe killed spins off through the air and slams into the concrete;
// its blast breaks the floor and leaves a ramp of rubble down into the dark under it (the owner,
// 2026-11-18: rubble.js). The cave: the Cantor, dying, fires one last blast up at the vault; it
// bores a ragged hole, the rock falls over about two seconds and settles into the heap that is
// climbed up to it, and daylight pours down through the hole (the shaft).
//
// Where: anywhere in the room's open space (the yard's concrete, the Nave's floor under its vault)
// with room for the mouth and what falls round it, clear of crates, walls, rock, water, pads and
// pores, reachable on foot, and never within WAYOUT.min metres of the warden as it opens. And the
// rubble's lane: the site is the path's END (the yard's black opening, the top of the cave's heap),
// and the path runs RUBBLE.length back from it along one of sixteen headings to its start, with
// RUBBLE.apron of clear floor before that for the approach. A site is only taken with a heading
// whose whole corridor (approach, lane, the rim or the heap's flank, the far edge) is clear by the
// same rules, whose lane stands clear of the warden, and (the cave) whose vault leaves an eye's
// headroom over the heap all the way up; of a site's clear headings, the one whose start is
// nearest the warden (laneFor). Seeded and pure (no Math.random, no DOM). The site is kept in
// sim.waves.wayout ({ x, z, r, dx, dz: the heading, start to end }), and journey.js reads it as
// the room's mouth and its rubble path.
//
// The scene (sim.waves.scene, kind 'crater' or 'vault'): sim.js steps it first and returns, so the
// warden is held and nothing else moves (the same freeze as the Rose Court's bloom scene, A4).
// E, Enter, Space or a fresh click skips it (as the bloom scene's). Whatever is held as it ends
// counts for nothing until it is let go (sim.waves.latch, security A6). Nothing here hurts anyone:
// this file imports no damage path and has no damage number (tests/wayout.test.js).
//
// The split (yard-split, the owner, 2026-11-30: "when the last foe is killed in the Yard, it splits
// in two and one careens and spirals aeay and that half blows a hole in the floor to get to the
// cave, and the othe half spirals and careens into the wall and blows open the pathway to the
// quay"): config.js wayout 'split' (the shipped default). One scene of kind 'split': the foe
// shudders over the crater's own beat, breaks in two, half A flies the crater's own flight into the
// concrete (the crater, its site searched by the same rules and kept clear of the breach) and half
// B a longer, spiralling one into the east wall's stack (the breach, at its fixed place). Both ways
// stay open: sim.waves.wayout is the crater (its rubble path, journey.js), sim.waves.wayoutB the
// breach. 'breach' alone (ec2c255, the harbour build) and 'crater' alone (7ab9a76, pre-sea) stay
// selectable in config (tests/yardending.test.js holds each to exactly what it did).

import { makeRng } from './rng.js';
import { caveField, spaceIndexAt, ceilingAt, isOpen, SPACE_DEFS, BOUNDS } from './cavemap.js';
import { RUBBLE, pathFor, heightAt, seatAllOnPath } from './rubble.js';

const f = Object.freeze;
const clamp = (k, a = 0, b = 1) => Math.max(a, Math.min(b, k));

export const WAYOUT = f({
  min: 6, // metres (across the ground) the site keeps from the warden as it opens
  cell: 0.5, // the site search's grid
  yard: f({
    r: 2.0, // the crater's mouth (journey.js MOUTHS.yard.r)
    clear: 1.9, // its torn rim and slabs (passages.js draws them out to about r + 1.8): this much more round the mouth, clear of everything
    beat: 0.6, // seconds from the kill to the foe leaving the ground: its lantern overloads, it shudders and lifts (CS-7: long enough to read)
    fly: 1.15, // seconds it spins through the air
    apex: 3.2, // metres it rises over the higher of its two ends, at the least
    sight: 7, // metres the scene's camera may rise over the warden's eye to see the site; a site it could not see is not chosen
    steep: 0.36, // and this much more for every metre it has to cross, so it always comes down steeply
    apexMax: 11, // never higher than this
    girth: 1.0, // metres either side of its path a crate counts as under it
    over: 1.6, // metres it clears a crate's top by (the winch's drum and the hull ribs stand over their boxes)
    lift: 0.5, // metres it lifts off the ground as its lantern overloads, before it is flung
    sink: 0.3, // metres into the concrete it ends
    spin: 11, // radians a second it tumbles
    home: 1.0, // seconds at the end over which the view comes home, to the warden's eye turned toward the way out (CS-1)
    length: 4.2, // the whole scene, seconds
  }),
  cave: f({
    r: 1.8, // the shaft's mouth (journey.js MOUTHS.cave.r)
    clear: 1.2, // the rubble round it: this much more, clear of the rock face (and its scree) and the stumps
    edge: 0.6, // to a pool: the rubble (passages.js rests it within about r + 0.85) may reach a bowl's outer, dry rim (its r), never the water
    pad: 0.9, // to a pad's pickup ring: the rubble never on it
    beat: 0.9, // seconds from the kill to the Cantor's last blast: it rears, its ribs part, its core gathers
    shot: 0.35, // seconds the blast takes to reach the vault
    trail: 0.16, // seconds the blast's tail runs behind its head
    crack: 0.5, // seconds the cracks take to run out across the vault from where it is struck
    drop: 0.5, // seconds after the strike the dust starts to come down the shaft as a veil (the rock's own fall and the heap's piling: rubblefall.js)
    gravity: 13, // metres a second squared the pieces fall at (rubblefall.js FALL.gravity)
    bore: 0.6, // seconds the hole takes to open from a 0.3 m bore to its full size, from the strike
    hold: 1.0, // seconds the view holds on the hole after the strike before it comes down with the rock
    light: 1.5, // seconds from the first daylight in the shaft to the shaft fully lit
    lightAt: 0.55, // seconds after the strike the first daylight comes down the shaft
    chest: 2.0, // metres above its feet the Cantor's blast leaves from
    home: 1.0, // seconds at the end over which the view comes home, to the warden's eye turned toward the way out (CS-1)
    length: 6.4, // (4.6 before the heap; 5.4 with the two-second fall; 6.4 with the 1 s hold on the hole, the art critic)
  }),
  // sea-1-dock (R1, R2): the yard's third way out, chosen by config.js's wayout: 'breach' instead
  // of the crater. The site is fixed (the stack in the east wall), never searched; the flight
  // into it reuses the crater's own beat, fly, lift, sink, spin and apex numbers (WAYOUT.yard)
  // unchanged, since it is the same foe flung the same way, just at a different wall.
  // The yard round (the owner, 2026-11-30: "it is supposed to careen off and hit the wall of the
  // yard and explode to reveal the dock ... like how it spirals off in the main Lantern yard
  // branch to create the cave entrance"): the flight is the crater's own (foeFlightAt, flightApex),
  // ending `hit` metres up the stack's face instead of `sink` into the concrete.
  breach: f({
    r: 3, // the mouth's radius: half the design's 6 m gap
    hit: 2.4, // metres up the stack its feet are as it strikes (its middle then about 3.3 m up a 6 m stack)
    face: 0.35, // metres short of the wall's line its feet end: its body meets the stack's face
    lane: 3, // the walkable lane's width through the debris either side of it (config.js breachDebris)
    beat: 0.6, // the last foe's shudder before it is flung (the yard's own number, reused)
    flight: 1.15, // its flight into the stack (the yard's own fly number, reused)
    dust: 3.0, // seconds the view holds on the wall while the dust clears
    home: 1.0, // seconds the view takes to come home, facing the gap (CS-1)
    length: 5.75, // beat + flight + dust + home
  }),
  // yard-split: one foe, two halves. A strikes first (the crater, at the crater's own 1.75 s), B
  // 0.8 s later (the breach, at 2.55 s): the view has the crater's blast in frame, then turns to
  // the wall for B's last half second. B's flight is the longer and spirals round its own line.
  split: f({
    beat: 0.6, // the foe shudders as one (the yard's own beat), then breaks in two
    flyA: 1.15, // half A's flight into the concrete (the yard's own fly): strikes at 1.75 s
    flyB: 1.95, // half B's into the stack: strikes at 2.55 s, 0.8 s after A
    spiral: 0.9, // metres B's corkscrew swings off its line at the widest (mid-flight; none at either end)
    turns: 2, // turns of B's corkscrew over its flight
    hold: 1.6, // seconds the view holds on both ways after B strikes (the stack's pieces land by 1.15 s)
    home: 1.0, // seconds the view takes to come home (CS-1)
    length: 5.15, // beat + flyB + hold + home
    keep: 7, // metres in from the east wall's line the crater (and its rubble's corridor) keeps clear of the gap's approach
    side: 1.5, // and this much more either side of the gap's own half width
    cone: 60, // degrees: of the crater's sites, those within this of the gap's bearing from the warden are drawn first (both in one frame)
    both: 70, // degrees: the warden turns home to between the two when they lie within this of each other (else to the crater)
  }),
});

const NAVE = SPACE_DEFS.findIndex((s) => s.name === 'nave');

/**
 * Which way out a room has here, or null: the yard's crater (or, with cfg.wayout === 'breach',
 * its breach instead - sea-1-dock R1, R2), the cave's vault. cfg is read only for the yard;
 * every other room's kind is fixed.
 */
export function wayoutKind(room, cfg) {
  if (room === 'yard') return cfg && (cfg.wayout === 'breach' || cfg.wayout === 'split') ? cfg.wayout : 'crater';
  return room === 'cave' ? 'vault' : null;
}

/** The kind of the room's first kept way out (sim.waves.wayout): the split keeps the crater there (and the breach in wayoutB). */
export function keptKind(room, cfg) {
  const k = wayoutKind(room, cfg);
  return k === 'split' ? 'crater' : k;
}

/** The kept way out of this kind in a run's waves (wayout, or the split's second, wayoutB), or null. */
export function wayOf(w, kind) {
  if (!w) return null;
  if (w.wayout && w.wayout.kind === kind) return w.wayout;
  if (w.wayoutB && w.wayoutB.kind === kind) return w.wayoutB;
  return null;
}

/** Seconds into a split scene at which half A strikes the concrete, and half B the stack. */
export const SPLIT_A = WAYOUT.split.beat + WAYOUT.split.flyA;
export const SPLIT_B = WAYOUT.split.beat + WAYOUT.split.flyB;

/**
 * The split's crater search: the yard's config with the gap's approach (the stack's place and
 * WAYOUT.split.keep metres in from the wall, its half width and `side` more either side) standing
 * as one more box, so the crater, its rim and its rubble's whole corridor keep off it by the
 * crater's own rules (yardOpen, laneClear). Never drawn, never collided with: the search's alone.
 */
export function splitSearchCfg(cfg) {
  const S = WAYOUT.split;
  const b = breachSite(cfg);
  const half = b.r + S.side;
  const keep = { kind: 'keep', minX: b.x - S.keep, maxX: b.x, minZ: b.z - half, maxZ: b.z + half, minY: 0, maxY: 0 };
  return { ...cfg, boxes: [...cfg.boxes, keep] };
}

/** True when `p` lies within WAYOUT.split.cone degrees of the gap's bearing, seen from the warden. */
function nearGapBearing(cfg, warden) {
  const b = breachSite(cfg);
  const gx = b.x - warden.x; const gz = b.z - warden.z;
  const cos = Math.cos((WAYOUT.split.cone * Math.PI) / 180);
  return (p) => {
    const px = p.x - warden.x; const pz = p.z - warden.z;
    return (px * gx + pz * gz) / ((Math.hypot(px, pz) * Math.hypot(gx, gz)) || 1) >= cos;
  };
}

/** The split's crater site: the crater's rules, clear of the gap's approach, drawn first within the cone. */
export function splitSite(cfg, seed, warden) {
  return siteFor('yard', splitSearchCfg(cfg), seed, warden, undefined, null, nearGapBearing(cfg, warden));
}

/** The split's two halves as scenes foeFlightAt flies (cached per scene; nothing stored in the sim). */
const HALVES = new WeakMap();
export function halfScene(scene, which) {
  let h = HALVES.get(scene);
  if (!h || h.foe !== scene.foe) {
    const S = WAYOUT.split;
    h = {
      foe: scene.foe,
      A: { kind: 'crater', foe: scene.foe, fly: S.flyA, spinSign: 1 },
      B: { kind: 'breach', foe: scene.foe, fly: S.flyB, spinSign: -1, spiral: S.spiral, turns: S.turns },
    };
    HALVES.set(scene, h);
  }
  return h[which];
}

/** Distance from (x, z) to an axis-aligned rect { minX, maxX, minZ, maxZ } (0 inside it). */
function toRect(x, z, b) {
  return Math.hypot(Math.max(b.minX - x, 0, x - b.maxX), Math.max(b.minZ - z, 0, z - b.maxZ));
}

/** The yard's open places for a mouth of radius r with `clear` round it (every one, in grid order). */
function yardOpen(cfg) {
  const Y = WAYOUT.yard;
  const room = Y.r + Y.clear;
  const half = cfg.arena.half;
  const blocks = [...cfg.boxes, ...(cfg.levels || []).map((L) => L.rect)];
  const zones = (cfg.surfaces && cfg.surfaces.zones) || [];
  const wet = zones.filter((z) => z.shape === 'ellipse');
  const out = [];
  for (let x = -half + room; x <= half - room + 1e-9; x += WAYOUT.cell) {
    for (let z = -half + room; z <= half - room + 1e-9; z += WAYOUT.cell) {
      if (blocks.some((b) => toRect(x, z, b) < room)) continue;
      if ((cfg.pads || []).some((p) => Math.hypot(p.x - x, p.z - z) < room + (cfg.pickupRadius || 1.1))) continue;
      if (wet.some((q) => Math.hypot(q.x - x, q.z - z) < room + Math.max(q.rx, q.rz))) continue;
      out.push({ x, z });
    }
  }
  return out;
}

/** The boxes that reach within `m` of a rect: the only ones a search inside it need ask. */
function within(boxes, a, m) {
  return boxes.filter((b) => b.maxX > a.minX - m && b.minX < a.maxX + m && b.maxZ > a.minZ - m && b.minZ < a.maxZ + m);
}

/** True when (x, z) is somewhere a warden stands: open rock floor, out of every box (radius rad). */
function walkable(boxes, x, z, rad) {
  return isOpen(x, z) && !boxes.some((b) => toRect(x, z, b) < rad);
}

/** The cells reachable on foot from (x, z) in the cave, on the site grid (a Set of "i,j" keys). */
function reachable(boxes, x0, z0, rad, area = BOUNDS) {
  const c = WAYOUT.cell;
  boxes = within(boxes, area, rad);
  const key = (i, j) => `${i},${j}`;
  const i0 = Math.round(x0 / c); const j0 = Math.round(z0 / c);
  const seen = new Set([key(i0, j0)]);
  const q = [[i0, j0]];
  const lo = { i: Math.ceil(area.minX / c), j: Math.ceil(area.minZ / c) };
  const hi = { i: Math.floor(area.maxX / c), j: Math.floor(area.maxZ / c) };
  while (q.length) {
    const [i, j] = q.pop();
    for (const [di, dj] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const ni = i + di; const nj = j + dj;
      if (ni < lo.i || ni > hi.i || nj < lo.j || nj > hi.j) continue;
      const k = key(ni, nj);
      if (seen.has(k) || !walkable(boxes, ni * c, nj * c, rad)) continue;
      seen.add(k);
      q.push([ni, nj]);
    }
  }
  return seen;
}

/** The Nave's open places under its vault for the shaft and its rubble (every one, in grid order). */
function caveOpen(cfg, boxes) {
  const C = WAYOUT.cave;
  const room = C.r + C.clear;
  const s = cfg.spaces[NAVE];
  const zones = (cfg.surfaces && cfg.surfaces.zones) || [];
  const pools = zones.filter((z) => z.material === 'pool');
  boxes = within(boxes, s, room);
  const c = WAYOUT.cell;
  const out = [];
  for (let x = Math.ceil(s.minX / c) * c; x <= s.maxX; x += c) {
    for (let z = Math.ceil(s.minZ / c) * c; z <= s.maxZ; z += c) {
      if (spaceIndexAt(x, z) !== NAVE || caveField(x, z) < room) continue; // under the vault, rock and scree clear
      if (boxes.some((b) => toRect(x, z, b) < room)) continue;
      if (pools.some((q) => Math.hypot(q.x - x, q.z - z) < C.r + C.edge + q.r)) continue;
      if ((cfg.pads || []).some((p) => Math.hypot(p.x - x, p.z - z) < C.r + C.pad + (cfg.pickupRadius || 1.1))) continue;
      if ((cfg.pores || []).some((p) => Math.hypot(p.x - x, p.z - z) < room + 0.5)) continue;
      out.push({ x, z });
    }
  }
  return out;
}

/** The sixteen headings a rubble path may run along (start to end), in a fixed order. */
const HEADINGS = Object.freeze(Array.from({ length: 16 }, (_, i) => Object.freeze([Math.cos((i * Math.PI) / 8), Math.sin((i * Math.PI) / 8)])));

/** How far round the approach's centre line it must be clear: room to walk (the warden's radius and a little). Water and pads may lie on it. */
const APRON_NEED = 0.6;

/** The places along a path's corridor that must be clear: [u, need] (metres along from its start; how far round the centre line). */
function corridor(cave) {
  const far = RUBBLE.length + (cave ? RUBBLE.back.cave : RUBBLE.back.yard);
  const side = RUBBLE.half + (cave ? RUBBLE.flank : RUBBLE.rim);
  const out = [];
  for (let u = -RUBBLE.apron; u <= far + 1e-9; u += 0.5) out.push([u, u < 0 ? APRON_NEED : side]);
  return out;
}
const CORRIDOR = Object.freeze({ yard: corridor(false), cave: corridor(true) });
const UP = Object.freeze({ sign: 1, height: RUBBLE.height, length: RUBBLE.length, run: RUBBLE.run }); // the heap's slope, for its headroom

/**
 * True when a path ending at `site` along (dx, dz) has its whole corridor clear (the approach, the
 * lane, the rim or the flank, the far edge), its lane clear of the warden (the lane's side room and
 * 0.6 m more: nothing opens under their feet) and of a body that stays, and (the cave) its approach
 * reachable on foot and a vault over its lane with an eye's headroom over the heap.
 * ctx: { cfg, boxes, warden, body, reach }.
 */
function laneClear(cave, site, dx, dz, ctx) {
  const { cfg } = ctx;
  const L = RUBBLE.length;
  const eye = ((cfg.player && cfg.player.eyeHeight) || 1.65) + 0.4;
  const keep = RUBBLE.half + (cave ? RUBBLE.flank : RUBBLE.rim) + 0.6;
  const zones = (cfg.surfaces && cfg.surfaces.zones) || [];
  const pr = cfg.pickupRadius || 1.1;
  for (const [u, need] of CORRIDOR[cave ? 'cave' : 'yard']) {
    const x = site.x - dx * (L - u); const z = site.z - dz * (L - u);
    const lane = u >= 0;
    if (lane && Math.hypot(x - ctx.warden.x, z - ctx.warden.z) < keep) return false;
    if (lane && ctx.body && Math.hypot(x - ctx.body.x, z - ctx.body.z) < need + (ctx.body.r || 0)) return false;
    if (ctx.boxes.some((b) => toRect(x, z, b) < need)) return false;
    if (lane && (cfg.pads || []).some((p) => Math.hypot(p.x - x, p.z - z) < need + pr)) return false;
    if (cave) {
      if (caveField(x, z) < need || !isOpen(x, z)) return false;
      if (lane && spaceIndexAt(x, z) !== NAVE) return false;
      if (lane && u <= L && ceilingAt(x, z) < heightAt(UP, u) + eye) return false;
      // a pool: the lane never in its bowl; the heap's flank may reach the bowl's dry rim (as the old rubble's C.edge rule)
      if (lane && zones.some((q) => q.material === 'pool' && Math.hypot(q.x - x, q.z - z) < Math.min(need, RUBBLE.half + 0.3) + q.r)) return false;
      if (lane && (cfg.pores || []).some((p) => Math.hypot(p.x - x, p.z - z) < need + 0.5)) return false;
      if (u <= -RUBBLE.apron + 1e-9 && ctx.reach && !ctx.reach.has(`${Math.round(x / WAYOUT.cell)},${Math.round(z / WAYOUT.cell)}`)) return false;
    } else {
      const half = cfg.arena.half;
      if (Math.abs(x) > half - need || Math.abs(z) > half - need) return false;
      if (lane && zones.some((q) => q.shape === 'ellipse' && Math.hypot(q.x - x, q.z - z) < need + Math.max(q.rx, q.rz))) return false;
      if (lane && zones.some((q) => q.shape === 'rect' && toRect(x, z, q) < need)) return false; // the steel plates: the floor breaks on concrete
    }
  }
  return true;
}

/**
 * The heading of the rubble path at a site, start to end ({ dx, dz }), or null when no heading has
 * its corridor clear: of the clear ones, the one whose start is nearest the warden, so they walk
 * straight on to it. reach: the cave's cells reachable on foot from the warden (siteFor's).
 */
export function laneFor(room, cfg, site, warden, boxes = cfg.boxes, body = null, reach = null) {
  const cave = room === 'cave';
  const ctx = { cfg, boxes: cave ? boxes : [...cfg.boxes, ...(cfg.levels || []).map((L) => L.rect)], warden, body, reach };
  let best = null; let bd = Infinity;
  for (const [dx, dz] of HEADINGS) {
    const d = Math.hypot(site.x - dx * RUBBLE.length - warden.x, site.z - dz * RUBBLE.length - warden.z);
    if (d < bd - 1e-9 && laneClear(cave, site, dx, dz, ctx)) { best = { dx, dz }; bd = d; }
  }
  return best;
}

/**
 * Where the way out opens: { x, z, r, dx, dz }. room 'yard' or 'cave'; seed: the run's; warden: { x, z }
 * where the warden stands as it opens; boxes: the live collision list (the cave's closed veils
 * keep what is behind them out of reach). Uniform over the open places at least WAYOUT.min from the
 * warden (and, in the cave, reachable from where they stand) that also have a clear rubble lane
 * (laneFor: drawn in seeded order, the first draw as before, until one has); with none, the
 * farthest open place with no heading (no rubble path: the old mouth). body: { x, z, r } of a foe that stays where
 * it fell (the Cantor's folded body): the shaft, its heap and its lane keep off it (review 3); null
 * for none (the yard's foe flies into the crater).
 */
export function siteFor(room, cfg, seed, warden, boxes = cfg.boxes, body = null, prefer = null) {
  const cave = room === 'cave';
  let open = cave ? caveOpen(cfg, boxes) : yardOpen(cfg);
  if (body && Number.isFinite(body.x)) {
    const P = cave ? WAYOUT.cave : WAYOUT.yard;
    const clearOf = open.filter((p) => Math.hypot(p.x - body.x, p.z - body.z) >= P.r + P.clear + (body.r || 0));
    if (clearOf.length) open = clearOf;
  }
  let reach = null;
  if (cave) {
    const rad = (cfg.player && cfg.player.radius) || 0.4;
    const s = cfg.spaces[NAVE]; // the Nave and a margin: its entry veil is sealed behind the warden
    reach = reachable(boxes, warden.x, warden.z, rad, { minX: s.minX - 2, maxX: s.maxX + 2, minZ: s.minZ - 2, maxZ: s.maxZ + 2 });
    const c = WAYOUT.cell;
    const near = open.filter((p) => reach.has(`${Math.round(p.x / c)},${Math.round(p.z / c)}`));
    if (near.length) open = near;
    else reach = null; // the warden is not in the Nave (a level ended directly): nothing there is asked to be reached from them
  }
  let far = open.filter((p) => Math.hypot(p.x - warden.x, p.z - warden.z) >= WAYOUT.min);
  if (!cave) {
    // the yard: only where the scene's camera, risen at most `sight` over the warden's eye, sees the ground
    const eye = ((cfg.player && cfg.player.eyeHeight) || 1.65) + WAYOUT.yard.sight;
    const seen = far.filter((p) => sightTop(warden, p, cfg.boxes) <= eye);
    if (seen.length) far = seen;
  }
  const r = (cave ? WAYOUT.cave : WAYOUT.yard).r;
  if (!far.length) {
    let best = open[0] || { x: 0, z: 0 };
    for (const p of open) if (Math.hypot(p.x - warden.x, p.z - warden.z) > Math.hypot(best.x - warden.x, best.z - warden.z)) best = p;
    const h = laneFor(room, cfg, best, warden, boxes, body, reach);
    return h ? { x: best.x, z: best.z, r, dx: h.dx, dz: h.dz } : { x: best.x, z: best.z, r }; // (no heading: the old mouth, journey.js)
  }
  const rng = makeRng(((seed >>> 0) ^ (cave ? 0x5ca7e : 0xc4a7e5)) >>> 0);
  // prefer (yard-split): the places it holds true for are drawn first, then the rest; with none,
  // the draw is exactly as before (the same rng calls in the same order)
  const pools = prefer ? [far.filter(prefer), far] : [far];
  let first = null;
  for (const pool of pools) {
    if (!pool.length) continue;
    const pick = pool[Math.floor(rng() * pool.length)];
    if (!first) first = pick;
    // drawn in seeded order (the first draw as before) until a site has a clear lane
    const left = pool.slice();
    let p = pick;
    for (let n = 0; n < 600 && left.length; n++) {
      const h = laneFor(room, cfg, p, warden, boxes, body, reach);
      if (h) return { x: p.x, z: p.z, r, dx: h.dx, dz: h.dz };
      left.splice(left.indexOf(p), 1);
      if (!left.length) break;
      p = left[Math.floor(rng() * left.length)];
    }
  }
  // none far enough has a clear lane: the first open place (in grid order) that has one; failing
  // all, the first draw with NO heading: no rubble path, so the way on is the old mouth stood in
  // (journey.js PASSAGE.through), never a lane that cannot be walked (the technical critic)
  for (const q of open) {
    const hq = laneFor(room, cfg, q, warden, boxes, body, reach);
    if (hq) return { x: q.x, z: q.z, r, dx: hq.dx, dz: hq.dz };
  }
  return { x: first.x, z: first.z, r };
}

/** The breach's fixed site (sea-1-dock R1, R2): the stack's own place, never searched. */
function breachSite(cfg) {
  const B = WAYOUT.breach;
  return { x: (cfg.arena && cfg.arena.half) || 22, z: 0, r: B.r }; // no dx/dz: no rubble path (Decisions)
}

/** The yard's live boxes once the breach has struck: the stack (config.js) swapped for the
 * debris either side of its lane, the same live-collision-swap pattern chambers.js's closed
 * veils use. Not called for the crater, which never changes the room's boxes. */
export function breachBoxes(cfg) {
  return cfg.breachDebris ? [...cfg.boxes.filter((b) => b.kind !== 'stack'), ...cfg.breachDebris] : cfg.boxes;
}

/** The scene's length, from its own way (not the room): the crater's, the vault's, or the breach's. */
function sceneLength(kind) {
  if (kind === 'split') return WAYOUT.split.length;
  return kind === 'vault' ? WAYOUT.cave.length : kind === 'breach' ? WAYOUT.breach.length : WAYOUT.yard.length;
}

/**
 * Starts the scene as the room is won (sim.js, on allClear in the yard or the cave). foe: the kill
 * that won it { id, enemy, x, y, z } (the yard's last foe; the Cantor). Picks and keeps the site
 * (fixed for the breach; searched for the crater and the vault). Once a run: a room whose way out
 * is already open does nothing.
 */
export function startWayout(sim, foe, input, events) {
  const w = sim && sim.waves;
  const kind = w && wayoutKind(sim.cfg.room, sim.cfg);
  if (!kind || w.wayout) return false;
  const pl = sim.player;
  const from = foe && Number.isFinite(foe.x) ? { id: foe.id, enemy: foe.enemy, x: foe.x, y: foe.y || 0, z: foe.z } : { id: null, enemy: null, x: pl.x, y: 0, z: pl.z };
  const stays = kind === 'vault' && from.id != null ? { x: from.x, z: from.z, r: (sim.cfg.cantor && sim.cfg.cantor.radius) || 1.2 } : null;
  if (kind === 'split') return startSplit(sim, from, input, events);
  const site = kind === 'breach' ? breachSite(sim.cfg) : siteFor(sim.cfg.room, sim.cfg, sim.seed, { x: pl.x, z: pl.z }, sim.boxes || sim.cfg.boxes, stays);
  w.wayout = { kind, x: site.x, z: site.z, r: site.r, dx: site.dx, dz: site.dz, open: false };
  if (kind === 'vault') w.wayout.vault = ceilingAt(site.x, site.z);
  const home = homeLook(sim, site, kind);
  w.scene = { kind, t: 0, length: sceneLength(kind), foe: from, struck: false, fireHeld: !!(input && input.fire), homeYaw: home.yaw, homePitch: home.pitch };
  events.push({ type: 'sceneStart', kind, x: site.x, z: site.z, foe: from });
  return true;
}

/**
 * Keeps both of the split's ways (closed until their halves strike, or open at once for a level
 * ended directly): the crater in sim.waves.wayout, the breach in sim.waves.wayoutB. Returns them.
 */
export function keepSplit(sim, open) {
  const w = sim.waves;
  const pl = sim.player;
  const a = splitSite(sim.cfg, sim.seed, { x: pl.x, z: pl.z });
  const b = breachSite(sim.cfg);
  w.wayout = { kind: 'crater', x: a.x, z: a.z, r: a.r, dx: a.dx, dz: a.dz, open: !!open };
  w.wayoutB = { kind: 'breach', x: b.x, z: b.z, r: b.r, open: !!open };
  if (open) sim.boxes = breachBoxes(sim.cfg);
  return { a: w.wayout, b: w.wayoutB };
}

/** The split's scene starts (startWayout): both sites kept, closed; the one foe about to break in two. */
function startSplit(sim, from, input, events) {
  const w = sim.waves;
  const { a, b } = keepSplit(sim, false);
  const home = homeLook(sim, a, 'split', b);
  w.scene = { kind: 'split', t: 0, length: WAYOUT.split.length, foe: from, struck: false, struckA: false, struckB: false, fireHeld: !!(input && input.fire), homeYaw: home.yaw, homePitch: home.pitch };
  events.push({ type: 'sceneStart', kind: 'split', x: a.x, z: a.z, bx: b.x, bz: b.z, foe: from });
  return true;
}

/**
 * The warden's new heading as the scene hands back (CS-1): toward the way out, so the view settles on
 * the crater (looking a little down at its ground) or the shaft (a little up its beam) and play
 * resumes facing it, with no jump. yaw as the player's (forward = (-sin, -cos)); pitch up positive.
 */
export function homeLook(sim, site, kind, second = null) {
  const pl = sim.player;
  if (kind === 'split') {
    // yard-split: between the crater and the gap when both lie within WAYOUT.split.both degrees of
    // each other (both in view as play resumes), else the crater's own (the gap is the size of a
    // wall: it is found again by turning; the hole in the floor is not)
    const a = homeLook(sim, site, 'crater');
    if (!second) return a;
    const ya = a.yaw; const yb = Math.atan2(-(second.x - pl.x), -(second.z - pl.z));
    const d = angleDiffRad(yb, ya);
    if (Math.abs(d) > (WAYOUT.split.both * Math.PI) / 180) return a;
    return { yaw: ya + d / 2, pitch: clamp(a.pitch * 0.5, -0.2, -0.05) };
  }
  const eye = (pl.y || 0) + ((sim.cfg.player && sim.cfg.player.eyeHeight) || 1.65);
  const dx = site.x - pl.x; const dz = site.z - pl.z;
  const d = Math.max(0.5, Math.hypot(dx, dz));
  const aim = kind === 'vault' ? 2.2 : kind === 'breach' ? eye : 0.3; // mid-beam, eye level through the gap, or the crater's ground
  const pitch = kind === 'vault' ? clamp(Math.atan2(aim - eye, d), -0.05, 0.35)
    : kind === 'breach' ? clamp(Math.atan2(aim - eye, d), -0.05, 0.05) // level: a gap in a wall, not a pit (camera lift 0)
    : clamp(Math.atan2(aim - eye, d), -0.35, -0.05);
  return { yaw: Math.atan2(-dx, -dz), pitch };
}

/** Turns the warden to the scene's home heading (its end, or a skip). */
function faceHome(sim, s) {
  if (!sim || !sim.player || !Number.isFinite(s.homeYaw)) return;
  sim.player.yaw = s.homeYaw;
  sim.player.pitch = s.homePitch;
}

/** Seconds into the scene at which the blast strikes (the foe lands; the vault is hit; the stack is hit). */
export function strikeAt(kind) {
  if (kind === 'vault') return WAYOUT.cave.beat + WAYOUT.cave.shot;
  if (kind === 'breach') return WAYOUT.breach.beat + WAYOUT.breach.flight;
  if (kind === 'split') return SPLIT_B; // the last of its two strikes (half A's: SPLIT_A)
  return WAYOUT.yard.beat + WAYOUT.yard.fly;
}

/** Seconds into the cave's scene at which the shaft is fully lit. */
export const LIT_AT = strikeAt('vault') + WAYOUT.cave.lightAt + WAYOUT.cave.light;

function strike(sim, w, s, events, skipped) {
  s.struck = true;
  w.wayout.open = true;
  const o = w.wayout;
  // the rubble's lane is ground from now: whatever lies on it is laid on its floor, and whatever
  // lies in its walls' footprint is moved onto it, within reach (rubble.js seatAllOnPath). The
  // breach has no rubble path, so this is a no-op for it (pathFor returns null with no heading).
  seatAllOnPath(pathFor(sim.cfg.room, o), sim.pickups, (sim.cfg.player && sim.cfg.player.radius) || 0.4);
  if (s.kind === 'breach') sim.boxes = breachBoxes(sim.cfg); // the stack swapped for the debris, now the lane is clear
  if (s.kind === 'vault') events.push({ type: 'vaultBreak', x: o.x, z: o.z, y: o.vault, skipped: !!skipped });
  else if (s.kind === 'breach') events.push({ type: 'breach', x: o.x, z: o.z, y: 0, skipped: !!skipped });
  else events.push({ type: 'craterBlast', x: o.x, z: o.z, y: 0, skipped: !!skipped });
}

/** One of the split's halves strikes: A the concrete (the crater opens), B the stack (the breach opens). */
function strikeHalf(sim, w, s, which, events, skipped) {
  if (which === 'A') {
    s.struckA = true;
    const o = w.wayout;
    o.open = true;
    seatAllOnPath(pathFor(sim.cfg.room, o), sim.pickups, (sim.cfg.player && sim.cfg.player.radius) || 0.4);
    events.push({ type: 'craterBlast', x: o.x, z: o.z, y: 0, skipped: !!skipped, half: 'A' });
  } else {
    s.struckB = true;
    const o = w.wayoutB;
    o.open = true;
    sim.boxes = breachBoxes(sim.cfg);
    events.push({ type: 'breach', x: o.x, z: o.z, y: 0, skipped: !!skipped, half: 'B' });
  }
  s.struck = s.struckA && s.struckB;
}

const HELD = ['fire', 'jump', 'interact', 'skip', 'reload', 'sprint', 'hold'];

/** a - b for angles in radians, wrapped to (-PI, PI]. */
function angleDiffRad(a, b) {
  let d = (a - b) % (Math.PI * 2);
  if (d > Math.PI) d -= Math.PI * 2;
  if (d <= -Math.PI) d += Math.PI * 2;
  return d;
}

/** Steps `current` toward `target` (radians) by at most `maxStep` this frame, the short way round. */
export function stepAngleTo(current, target, maxStep) {
  const diff = angleDiffRad(target, current);
  if (diff > maxStep) return current + maxStep;
  if (diff < -maxStep) return current - maxStep;
  return current + diff;
}

export const BREACH_PAN_DEG_PER_S = 60; // art critique A4/A8: an eased pan, never a snap or a smear

/**
 * The breach's own camera (art critique A1, A4, A8): the warden is held, so the view the player
 * gets is sim.player.yaw/pitch alone. Panning those during the scene is the only way to frame the
 * foe's flight and bring the view home onto the gap, rather than leaving it wherever the kill
 * happened. Crater and vault are untouched (their own scenes name no camera work and their tests
 * pin a level pitch at the end, which faceHome alone still guarantees).
 */
function stepBreachCamera(sim, s, dt) {
  const pl = sim.player;
  const o = sim.waves.wayout;
  if (!o) return;
  const eyeH = (sim.cfg.player && sim.cfg.player.eyeHeight) || 1.65;
  const maxStep = (BREACH_PAN_DEG_PER_S * Math.PI) / 180 * Math.max(0, dt || 0);
  // The beat (0 to WAYOUT.breach.beat): look toward the foe as it shudders. From there on (the
  // flight, the strike, the dust and the home beat): look toward the gap, arriving well before
  // the dust clears so "the view comes home facing the gap" is true for most of the scene, not
  // just its last frame.
  const atFoe = s.t < WAYOUT.breach.beat && s.foe;
  const tx = atFoe ? s.foe.x : o.x;
  const tz = atFoe ? s.foe.z : o.z;
  const ty = atFoe ? (s.foe.y || 0) + 1.0 : eyeH;
  const dx = tx - pl.x;
  const dz = tz - pl.z;
  const d = Math.max(0.5, Math.hypot(dx, dz));
  const eye = (pl.y || 0) + eyeH;
  const targetYaw = Math.atan2(-dx, -dz);
  const targetPitch = clamp(Math.atan2(ty - eye, d), -0.3, 0.3);
  pl.yaw = stepAngleTo(pl.yaw, targetYaw, maxStep);
  pl.pitch = stepAngleTo(pl.pitch, targetPitch, maxStep);
}

/**
 * One frame of the way-out scene, or false when none plays (sim.js calls it first). Its clock
 * runs, the blast strikes at strikeAt, and it ends by itself at its length or at once on a skip
 * (the way out already open). Ending sets the latch on whatever is held. True for every frame it
 * consumed.
 */
export function stepWayoutScene(sim, input, dt, events) {
  const w = sim.waves;
  const s = w && w.scene;
  if (!s || (s.kind !== 'crater' && s.kind !== 'vault' && s.kind !== 'breach' && s.kind !== 'split')) return false;
  s.t += Math.max(0, dt || 0);
  if (s.kind === 'breach') stepBreachCamera(sim, s, dt);
  const fire = !!(input && input.fire);
  if (s.fireHeld && !fire) s.fireHeld = false;
  const click = fire && !s.fireHeld;
  const skip = !!(input && (input.interact || click || input.jump || input.skip));
  if (s.kind === 'split') {
    // A then B, each at its own time; a skip opens whichever has not struck yet, at once
    if (!s.struckA && (skip || s.t >= SPLIT_A)) strikeHalf(sim, w, s, 'A', events, skip && s.t < SPLIT_A);
    if (!s.struckB && (skip || s.t >= SPLIT_B)) strikeHalf(sim, w, s, 'B', events, skip && s.t < SPLIT_B);
  } else if (!s.struck && (skip || s.t >= strikeAt(s.kind))) strike(sim, w, s, events, skip && s.t < strikeAt(s.kind));
  if (skip || s.t >= s.length) {
    w.scene = null;
    faceHome(sim, s);
    latch(w, input);
    events.push({ type: 'sceneEnd', kind: s.kind, skipped: skip });
  }
  return true;
}

/** Latches every input held as a scene or card ends: none counts again until it is let go (A6). */
export function latch(w, input) {
  const keys = {};
  for (const k of HELD) if (input && input[k]) keys[k] = true;
  if (input && (input.moveX || input.moveZ)) keys.move = true;
  w.latch = Object.keys(keys).length ? keys : null;
}

/**
 * The input the rules act on while a latch holds: each latched key counts for nothing until it has
 * been let go (then it is free again). A copy; the caller's input is untouched.
 */
export function releaseLatch(w, input) {
  const L = w && w.latch;
  if (!L || !input) return input;
  const out = { ...input };
  for (const k of Object.keys(L)) {
    if (k === 'move') {
      if (input.moveX || input.moveZ) { out.moveX = 0; out.moveZ = 0; } else delete L.move;
    } else if (input[k]) out[k] = false;
    else delete L[k];
  }
  if (!Object.keys(L).length) w.latch = null;
  return out;
}

/**
 * A run restored mid-scene comes back to the way out already open (no replay); a site kept is kept.
 * Returns the waves it was given. The yard and the cave keep no checkpoint today (main.js restores
 * the court and the castle only), so nothing calls this yet: it is the rule any snapshot of either
 * room must go through, held by its test (review 5).
 */
export function settledWayout(w) {
  if (!w) return w;
  if (w.scene && (w.scene.kind === 'crater' || w.scene.kind === 'vault')) {
    w.scene = null;
    if (w.wayout) w.wayout.open = true;
  }
  if (w.scene && w.scene.kind === 'split') { // yard-split: both ways open (the sim restoring it swaps in breachBoxes)
    w.scene = null;
    if (w.wayout) w.wayout.open = true;
    if (w.wayoutB) w.wayoutB.open = true;
  }
  w.latch = null;
  return w;
}

/** The kept way out of a room as a mouth { x, z, r, way } once open, else null. */
export function wayoutMouth(sim, room) {
  const o = sim && sim.waves && sim.waves.wayout;
  if (!o || !o.open || sim.cfg.room !== room || o.kind !== keptKind(room, sim.cfg)) return null;
  return { x: o.x, z: o.z, r: o.r, way: o.kind === 'vault' ? 'up' : o.kind === 'breach' ? 'level' : 'down' };
}

/** The split's second way out (the breach) as a mouth { x, z, r, way: 'level' } once open, else null. */
export function secondMouth(sim, room) {
  const o = sim && sim.waves && sim.waves.wayoutB;
  if (!o || !o.open || sim.cfg.room !== room || wayoutKind(room, sim.cfg) !== 'split') return null;
  return { x: o.x, z: o.z, r: o.r, way: 'level' };
}

const smooth = (k) => { const t = clamp(k); return t * t * (3 - 2 * t); };

/**
 * How high the yard's foe has to arc (metres over the higher of its two ends) to come down steeply
 * on the site and to clear every crate under its path: WAYOUT.yard.apex at the least, apexMax at
 * the most. boxes: the room's collision list. Pure; the view asks once as the scene starts.
 */
/**
 * How high a box stands as drawn, not as it collides: the yard's winch carries its drum over its
 * box (world.js: up to about 1.5 m more) and the hull rib its arched frames (about 1.0 m more).
 * The scene's arc and camera clear these, so the impact is never hidden behind one.
 */
export function drawnTop(b) {
  return b.maxY + (b.kind === 'winch' ? 1.5 : b.kind === 'rib' ? 1.0 : 0);
}

/**
 * How high an eye over `from` must stand to see the ground at `site` over every box between (as
 * drawn): the yard scene's camera rises to it, and the yard's site is only chosen where it stays
 * under WAYOUT.yard.sight above the warden's eye, so the blast is never hidden.
 */
export function sightTop(from, site, boxes) {
  let top = 0;
  for (let i = 1; i < 32; i++) {
    const q = i / 32;
    const x = from.x + (site.x - from.x) * q; const z = from.z + (site.z - from.z) * q;
    for (const b of boxes) if (toRect(x, z, b) < 0.3) top = Math.max(top, (drawnTop(b) + 0.5 - 0.3 * q) / (1 - q));
  }
  return top;
}

export function flightApex(foe, site, boxes = [], kind = 'crater') {
  const Y = WAYOUT.yard;
  const wall = kind === 'breach';
  const to = flightEnd(foe, site, kind);
  const dx = to.x - foe.x; const dz = to.z - foe.z;
  const y0 = (foe.y || 0) + Y.lift;
  const base = Math.max(foe.y || 0, 0);
  let apex = Math.max(Y.apex, Y.steep * Math.hypot(dx, dz));
  for (let i = 2; i < 24; i++) {
    const u = i / 24;
    const h = along(u);
    const x = foe.x + dx * h; const z = foe.z + dz * h;
    let top = 0;
    for (const b of boxes) {
      if (wall && (b.kind === 'stack' || b.kind === 'wall')) continue; // the breach: the wall is what it hits, not what it clears
      if (toRect(x, z, b) < Y.girth && drawnTop(b) > top) top = drawnTop(b);
    }
    if (!top) continue;
    // foeFlightAt's height at u, solved for the apex that puts it `over` above the crate
    apex = Math.max(apex, (top + Y.over - to.y * u - (1 - u) * y0) / (4 * u * (1 - u)) + 0.5 * y0 - base);
  }
  return Math.min(apex, Y.apexMax);
}

/**
 * Where the flung foe's feet end: { x, y, z }. The crater: the site, `sink` into the concrete. The
 * breach: `face` short of the wall's line along its own path, `hit` up the stack (the yard round).
 */
export function flightEnd(foe, site, kind = 'crater') {
  if (kind !== 'breach') return { x: site.x, y: -WAYOUT.yard.sink, z: site.z };
  const B = WAYOUT.breach;
  const dx = site.x - foe.x; const dz = site.z - foe.z;
  const len = Math.hypot(dx, dz) || 1;
  const back = Math.min(B.face, len);
  return { x: site.x - (dx / len) * back, y: B.hit, z: site.z - (dz / len) * back };
}

/** How far along the ground the foe is, 0 to 1, at u through its flight: straight up first, then over. */
const along = (u) => Math.pow(u, 1.5);

/**
 * The yard's foe, t seconds into the scene: { x, y, z, ax, az, spin, twist, wind, u, gone } (its
 * feet; spin in radians about the horizontal axis (ax, az) across its flight, twist about its own
 * upright; wind: 0 to 1 as its lantern overloads before it leaves the ground; u: 0 to 1 through
 * the flight; gone once it has hit). It shudders up off the ground over WAYOUT.yard.beat, then is
 * flung: up first, then over in a high tumbling arc that comes down steeply onto the site. apex:
 * flightApex's answer (by default the height its distance alone asks for). A scene of kind
 * 'breach' flies the same flight to the stack's face (flightEnd): the same beat, lift, spin and
 * arc, ending WAYOUT.breach.hit up the wall, where the crater's ends in the concrete.
 */
export function foeFlightAt(scene, site, t, out = {}, apex = null) {
  const Y = WAYOUT.yard;
  const p = scene.foe;
  const kind = scene.kind === 'breach' ? 'breach' : 'crater';
  const to = flightEnd(p, site, kind);
  const fly = scene.fly || Y.fly; // (the split's halves: halfScene; every other scene the yard's own)
  const u = clamp((t - Y.beat) / fly);
  const wind = smooth(t / Y.beat);
  const y0 = p.y + wind * Y.lift;
  const dx = to.x - p.x; const dz = to.z - p.z;
  const len = Math.hypot(dx, dz) || 1;
  const rise = apex == null ? Math.min(Y.apexMax, Math.max(Y.apex, Y.steep * len)) : apex;
  const top = Math.max(p.y, 0) + rise;
  const h = along(u);
  out.x = p.x + dx * h;
  out.z = p.z + dz * h;
  out.y = (1 - u) * y0 + 4 * (top - 0.5 * y0) * u * (1 - u) + to.y * u; // into the concrete at the end (the breach: up the stack's face)
  out.ax = -dz / len; out.az = dx / len;
  if (scene.spiral) {
    // the split's half B: a corkscrew round its own line, widest mid-flight, none at either end
    const swing = scene.spiral * Math.sin(Math.PI * u);
    const a = (scene.turns || 1) * 2 * Math.PI * u;
    out.x += out.ax * swing * Math.cos(a);
    out.z += out.az * swing * Math.cos(a);
    out.y += 0.6 * swing * Math.sin(a);
  }
  const air = Math.max(0, t - Y.beat);
  const sign = scene.spinSign || 1;
  out.spin = sign * Y.spin * (air + 0.08 * wind * wind * Y.beat); // a slow tip as it lifts, then the full tumble
  out.twist = sign * 2.3 * air;
  out.wind = wind;
  out.u = u;
  out.gone = scene.fly ? t >= Y.beat + fly : t >= strikeAt(kind);
  return out;
}

/**
 * The Cantor's last blast, t seconds into the cave's scene: { x, y, z, k, on, gather, tail, tx,
 * ty, tz, y0 } (k: 0 to 1 from its chest to the vault over the site, in a straight line, so its
 * aim is plain; on while in flight; gather: 0 to 1 as its core gathers before it fires; tail and
 * (tx, ty, tz): where its streak ends behind it; y0: the height it leaves from).
 */
export function vaultShotAt(scene, wayout, t, out = {}) {
  const C = WAYOUT.cave;
  const p = scene.foe;
  const k = clamp((t - C.beat) / C.shot);
  const tail = clamp((t - C.beat - C.trail) / C.shot);
  const y0 = (p.y || 0) + C.chest;
  out.x = p.x + (wayout.x - p.x) * k;
  out.z = p.z + (wayout.z - p.z) * k;
  out.y = y0 + (wayout.vault - y0) * k;
  out.tx = p.x + (wayout.x - p.x) * tail;
  out.tz = p.z + (wayout.z - p.z) * tail;
  out.ty = y0 + (wayout.vault - y0) * tail;
  out.k = k;
  out.tail = tail;
  out.y0 = y0;
  out.gather = smooth(t / C.beat);
  out.on = t >= C.beat && t < C.beat + C.shot;
  return out;
}

/** How far the cracks have run across the vault, 0 to 1, t seconds into the cave's scene (1 with none playing). */
export function vaultCrack(scene, t) {
  if (!scene || scene.kind !== 'vault') return 1;
  return smooth((t - strikeAt('vault')) / WAYOUT.cave.crack);
}

/** The hole's ragged edge: its radius at angle a (radians about the site) as a share of MOUTHS.cave.r (0.74 to 1.26). */
export function holeEdge(a) {
  return 1 + 0.14 * Math.sin(5 * a + 1.3) + 0.07 * Math.sin(11 * a + 0.4) + 0.05 * Math.sin(17 * a + 2.2);
}

/**
 * The stalactites round the hole (the art critic, C8): one whose root lies inside the hole's edge
 * (plus `inside` metres) goes with the vault there; one within RIM metres beyond the edge falls with
 * it, `over` metres beyond the edge letting go RIM_FALL.at + RIM_FALL.per * over seconds after the
 * strike, under WAYOUT.cave.gravity, and is gone once its root has fallen to RIM_FALL.gone metres.
 */
export const RIM_FALL = f({ inside: 0.3, rim: 1.4, at: 0.65, per: 0.45, gone: 2.2 });

/** Where a stalactite rooted (dx, dz) from the hole's middle stands to the hole: { over (metres beyond the edge), inside, rim }. */
export function rimOf(dx, dz, r) {
  const over = Math.hypot(dx, dz) - r * holeEdge(Math.atan2(dz, dx));
  return { over, inside: over <= RIM_FALL.inside, rim: over > RIM_FALL.inside && over <= RIM_FALL.rim };
}

/** How far a rim stalactite `over` metres beyond the edge has fallen bt seconds after the strike (0 still up). */
export function rimDrop(over, bt) {
  const tau = bt - (RIM_FALL.at + RIM_FALL.per * Math.max(0, over));
  return tau > 0 ? 0.5 * WAYOUT.cave.gravity * tau * tau : 0;
}

/**
 * How open the hole in the vault is, 0 to 1 of its radius, t seconds into the cave's scene (1 with
 * none playing): nothing before the strike; at the strike a 0.3 m bore, opening to its full size
 * over WAYOUT.cave.bore seconds (the art critic: the blast is seen to bore it).
 */
export function holeOpen(scene, t) {
  if (!scene || scene.kind !== 'vault') return 1;
  const C = WAYOUT.cave;
  const bt = t - strikeAt('vault');
  if (bt < 0) return 0;
  const k0 = 0.3 / C.r;
  return k0 + (1 - k0) * smooth(bt / C.bore);
}

/** How lit the shaft is, 0 to 1, t seconds into the cave's scene (1 with no scene playing: kept open). */
export function shaftLight(scene, t) {
  if (!scene || scene.kind !== 'vault') return 1;
  const C = WAYOUT.cave;
  return smooth((t - strikeAt('vault') - C.lightAt) / C.light);
}
