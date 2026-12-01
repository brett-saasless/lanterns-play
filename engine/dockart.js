// sea-1-dock-art (docs/features/sea-1-dock-art/02-design.md, Components, Interfaces, Decisions):
// the art pass's own numbers as frozen data and pure functions, so tests/dockart.test.js imports
// this directly (no three, no DOM, no built-in random source - the house rule, as keepcues.js and hud.js are
// already importable by node:test). Nothing here writes the sim; the engine reads it.

import { makeRng } from '../logic/rng.js';
import { stairHeight } from '../logic/levels.js';
import { GANGWAY, PLACES, DECK_Y, POOP_Y, SEA_Y, CABIN, CABIN_DOOR, zoneAt, floorZoneAt } from '../logic/dockmap.js';

// ---- tier (R1, R2, R3, R5, R9) ---------------------------------------------------------------

/** Architecture > Tier table. Every phone number is at or under its desktop number. */
const TIERS = Object.freeze({
  desktop: Object.freeze({
    name: 'desktop', mapSize: 512, waterVertexMotion: true, waterSegments: 64,
    fogSheets: 8, sprayCards: 24, dustPuffs: 9, figureRings: 'full', shadowMap: 1024, tumblePieces: 12,
    // sea-3 (02-design.md, Data, tier rows): the geometry kit's cut and the wave-2 counts, phone at or under desktop
    settVerts: 3, settBand: 1.8, settOuter: 0, plankPairs: false, plankGap: 0.006, plates: 21, rivets: true, figureTris: 4500,
  }),
  phone: Object.freeze({
    name: 'phone', mapSize: 256, waterVertexMotion: false, waterSegments: 1,
    fogSheets: 3, sprayCards: 10, dustPuffs: 4, figureRings: 'halved', shadowMap: 512, tumblePieces: 7,
    settVerts: 2, settBand: 1.8, settOuter: 0, plankPairs: true, plankGap: 0.01, plates: 13, rivets: false, figureTris: 1500,
  }),
});

/**
 * Which tier a device gets (the shipped rule, logic/tunnelwalk.js tunnelTier): a coarse pointer
 * or a short side under 600 px is the phone tier; an explicit override ('phone'|'desktop') wins.
 */
export function dockTier({ coarse = false, minSide = Infinity, override = null } = {}) {
  if (override === 'phone' || override === 'desktop') return TIERS[override];
  return coarse || minSide < 600 ? TIERS.phone : TIERS.desktop;
}

// ---- hatching (R1): the engraving method, planned as strokes, drawn to canvas by engraving.js ---

/** Every material kind engraving.js names. `water` is the one kind with no strokes (UI direction, Water). */
export const HATCH_KINDS = Object.freeze([
  'timber', 'plank', 'cobble', 'brick', 'canvas', 'tarredRope', 'brass', 'bone', 'steelPlate', 'newsprint', 'water',
]);

const WEIGHT = Object.freeze({ fine: 0.6, mid: 1.0, bold: 1.6 }); // line weights on a 512 map (UI direction, The hatch)
const clamp01 = (v) => Math.max(0, Math.min(1, v));

/** A long stroke along the grain, with a chance of a knot-break (two shorter strokes with a gap). */
function grainStrokes(rng, out, count, w, wobble) {
  for (let i = 0; i < count; i++) {
    const x = (i + 0.5) / count + (rng() - 0.5) * wobble;
    const knot = rng() < 0.18;
    const y0 = 0.03 + rng() * 0.05;
    const y1 = 0.97 - rng() * 0.05;
    const cx0 = clamp01(x);
    if (knot) {
      const gapAt = 0.3 + rng() * 0.4;
      const gap = 0.05 + rng() * 0.05;
      if (rng() < 0.9) out.push({ x0: cx0, y0, x1: clamp01(x + (rng() - 0.5) * wobble), y1: clamp01(gapAt - gap / 2), w });
      out.push({ x0: cx0, y0: clamp01(gapAt + gap / 2), x1: clamp01(x + (rng() - 0.5) * wobble), y1, w });
    } else if (rng() < 0.94) {
      out.push({ x0: cx0, y0, x1: clamp01(x + (rng() - 0.5) * wobble * 1.5), y1, w });
    }
  }
}

function hatchTimberOrPlank(rng, jointEvery) {
  const strokes = [];
  grainStrokes(rng, strokes, 11, WEIGHT.mid, 0.02);
  // butt joints every plank length: a thin cross-grain tick, a few skipped (a machine never ruled this)
  const cross = [];
  for (let y = jointEvery / 2; y < 1; y += jointEvery) {
    if (rng() < 0.8) cross.push({ x0: clamp01(0.02 + rng() * 0.03), y0: clamp01(y), x1: clamp01(0.95 + rng() * 0.03), y1: clamp01(y + (rng() - 0.5) * 0.015), w: WEIGHT.fine });
  }
  return { strokes, cross };
}

function hatchCobble(rng) {
  const strokes = [];
  const cols = 5; const rows = 5;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      if (rng() < 0.12) continue; // a few skipped stones
      const cx = (c + 0.5) / cols + (rng() - 0.5) * 0.08;
      const cy = (r + 0.5) / rows + (rng() - 0.5) * 0.08;
      const rad = 0.09 + rng() * 0.02;
      const start = Math.PI * (0.15 + rng() * 0.1); // the lee side: a short arc, not a full ring
      const span = Math.PI * 0.5;
      const SEGS = 4;
      for (let s = 0; s < SEGS; s++) {
        const a0 = start + (span * s) / SEGS;
        const a1 = start + (span * (s + 1)) / SEGS;
        strokes.push({
          x0: clamp01(cx + rad * Math.cos(a0)), y0: clamp01(cy + rad * Math.sin(a0)),
          x1: clamp01(cx + rad * Math.cos(a1)), y1: clamp01(cy + rad * Math.sin(a1)), w: WEIGHT.fine,
        });
      }
    }
  }
  return { strokes, cross: [] };
}

function hatchBrick(rng) {
  const strokes = [];
  const courses = 6;
  for (let i = 1; i < courses; i++) {
    const y = i / courses;
    strokes.push({ x0: 0.02, y0: clamp01(y), x1: 0.98, y1: clamp01(y + (rng() - 0.5) * 0.008), w: WEIGHT.mid });
  }
  const cross = [];
  const joints = 8;
  for (let r = 0; r < courses; r++) {
    const offset = (r % 2) * (1 / (joints * 2));
    for (let j = 0; j < joints; j++) {
      const x = offset + (j + 0.5) / joints;
      if (x > 0.99) continue;
      cross.push({ x0: clamp01(x), y0: clamp01(r / courses + 0.01), x1: clamp01(x), y1: clamp01(r / courses - 0.01 + 1 / courses), w: WEIGHT.fine });
    }
  }
  return { strokes, cross };
}

function hatchCanvas(rng) {
  // two fine sets crossing at a shallow angle (sailcloth), edge to edge, inside the unit tile
  const mk = (sign) => {
    const out = [];
    for (let i = 0; i < 14; i++) {
      const t = i / 13;
      const jitter = (rng() - 0.5) * 0.01;
      out.push({ x0: 0, y0: clamp01(t + jitter), x1: 1, y1: clamp01(t + 0.14 * sign + jitter), w: WEIGHT.fine });
    }
    return out;
  };
  return { strokes: mk(1), cross: mk(-1) };
}

function hatchTarredRope(rng) {
  const strokes = [];
  for (let i = 0; i < 16; i++) {
    const t = i / 15;
    const len = 0.12 + rng() * 0.02;
    strokes.push({ x0: clamp01(t), y0: 0, x1: clamp01(t + len), y1: 1, w: WEIGHT.mid });
  }
  return { strokes, cross: [] };
}

function hatchBrass(rng) {
  const strokes = [];
  const bareBandAt = 0.5 + (rng() - 0.5) * 0.15; // the clean bare band for the highlight
  const bandW = 0.14;
  for (let i = 0; i < 22; i++) {
    const x = i / 21;
    if (Math.abs(x - bareBandAt) < bandW / 2) continue;
    strokes.push({ x0: clamp01(x), y0: 0.02, x1: clamp01(x + (rng() - 0.5) * 0.01), y1: 0.98, w: WEIGHT.fine });
  }
  return { strokes, cross: [] };
}

function hatchBone(rng) {
  const strokes = [];
  grainStrokes(rng, strokes, 4, WEIGHT.fine, 0.015); // sparse, long: most paper left
  return { strokes, cross: [] };
}

function hatchSteelPlate(rng) {
  // "no hatching, only the seam of each plate and a row of rivet dots" - seams, then dot-strokes.
  const strokes = [];
  strokes.push({ x0: 0.02, y0: 0.5, x1: 0.98, y1: 0.5 + (rng() - 0.5) * 0.01, w: WEIGHT.bold }); // the plate seam
  for (let i = 0; i < 9; i++) {
    const x = 0.06 + (i / 8) * 0.88;
    const y = 0.5 + 0.09 * (rng() < 0.5 ? -1 : 1);
    strokes.push({ x0: x, y0: y, x1: x + 0.001, y1: y + 0.001, w: WEIGHT.mid }); // a rivet, drawn as a dot (zero-length stroke)
  }
  return { strokes, cross: [] };
}

function hatchNewsprint(rng) {
  const strokes = [];
  for (let i = 0; i < 9; i++) {
    const y = 0.06 + (i / 8) * 0.88;
    const bar = rng() < 0.4; // a grey bar of type where no real line is approved, never readable text
    strokes.push({ x0: 0.04, y0: y, x1: 0.96, y1: y, w: bar ? WEIGHT.bold : WEIGHT.fine });
  }
  return { strokes, cross: [] };
}

const HATCH_BUILDERS = Object.freeze({
  timber: (rng) => hatchTimberOrPlank(rng, 1 / 3),
  plank: (rng) => hatchTimberOrPlank(rng, 1 / 4),
  cobble: hatchCobble,
  brick: hatchBrick,
  canvas: hatchCanvas,
  tarredRope: hatchTarredRope,
  brass: hatchBrass,
  bone: hatchBone,
  steelPlate: hatchSteelPlate,
  newsprint: hatchNewsprint,
  water: () => ({ strokes: [], cross: [] }),
});

/**
 * { strokes: [{x0,y0,x1,y1,w}], cross: [...] } in a unit tile (0..1), seeded through logic/rng.js.
 * `water` returns no strokes. The same seed always cuts the same plate.
 */
export function hatchPlan(kind, seed = 1) {
  const build = HATCH_BUILDERS[kind];
  if (!build) return { strokes: [], cross: [] };
  const rng = makeRng(seed >>> 0);
  return build(rng);
}

// ---- flash (R11, Security A1/A2/A3) --------------------------------------------------------

/**
 * Strengths in the unit the shipped scare light uses (times pi in the light's intensity).
 * scare.reduced (2.0) is the dock's own shipped reduced peak (dock.js, pre-rebuild), a real,
 * already-live number - not derived from this table.
 *
 * breach.reduced: Security A3 (owner decided, option a) - the self-referential "a quarter of
 * full" (6.0 / 4 = 1.5) is removed. Pinned instead to a real, already-shipped number: the
 * crater's own way-light (game/engine/passages.js:757, `createCrater`'s `light.intensity`),
 * its ambient ember-glow term (the `9` coefficient of `(fol ? 6 : 9) * glow * ...`, the
 * no-follow case - the crater's *sustained* glow, not its one-off 900-candela strike flash,
 * which is a different scale of light and would make breach's "reduced" brighter than its own
 * full peak). Converted to this table's unit (intensity / pi): 9 / Math.PI =~ 2.8648.
 */
export const FLASH = Object.freeze({
  scare: Object.freeze({ full: 4.0, reduced: 2.0, rise: 0.15, fall: 0.4, duration: 1.6 }),
  breach: Object.freeze({ full: 6.0, reduced: 9 / Math.PI, rise: 0.12, fall: 0.6, duration: 0.72 }),
});

/**
 * The light's strength at `t` seconds into its own envelope (0 at the start), for `kind` 'scare'
 * or 'breach'. One rise then one fall (scare holds near peak between them over its 1.6 s dwell;
 * breach does not hold - "one pulse"); 0 before 0 and after the envelope's duration.
 */
export function glowAt(kind, t, reduced = false) {
  const f = FLASH[kind];
  if (!f || !Number.isFinite(t) || t < 0 || t > f.duration) return 0;
  const peak = reduced ? f.reduced : f.full;
  const ramp = Math.min(1, t / f.rise, (f.duration - t) / f.fall);
  return peak * Math.max(0, ramp);
}

// ---- motion (R12, B11): the targets the re-run critique measures against --------------------

/** UI direction > "Speeds and dwell". `exact: true` rows are fixed by logic and must match to the frame; the rest pass within 15%. */
export const MOTION = Object.freeze({
  scareDwell: Object.freeze({ label: 'Scare on the surface', target: 1.6, unit: 's', exact: true }),
  scareRise: Object.freeze({ label: 'Scare rise', target: 1.3, unit: 'm/0.3s', tolerancePct: 15 }),
  scareRoll: Object.freeze({ label: 'Scare roll', target: 20, unit: 'deg/1.0s', tolerancePct: 15 }),
  scareSlide: Object.freeze({ label: 'Scare forward slide', target: 1.2, unit: 'm', tolerancePct: 15 }),
  wakeRing: Object.freeze({ label: 'Wake ring', target: 4, unit: 'm/s, gone at 2.5s', tolerancePct: 15 }),
  ironFlight: Object.freeze({ label: 'Iron in flight', target: 30, unit: 'm/s', exact: true }),
  ironHaul: Object.freeze({ label: 'Iron hauled home', target: 1.2, unit: 's', exact: true }),
  barrelBob: Object.freeze({ label: 'Barrel bob and drift', target: 0.08, unit: 'm/2.4s', exact: true }),
  nedWindup: Object.freeze({ label: "Ned's wind-up", target: 0.6, unit: 's', tolerancePct: 15 }), // (post-merge: the javelin's raise and draw-back, the logic's whole 'wind' step; it was 0.4)
  breachTiming: Object.freeze({ label: 'Breach', target: 5.75, unit: 's total', exact: true }),
  castOff: Object.freeze({ label: 'Cast-off', target: 9, unit: 's', exact: true }),
  tavernHeadTurn: Object.freeze({ label: 'Heads turning in the tavern', target: 120, unit: 'deg/s max', tolerancePct: 15 }),
  fogSheets: Object.freeze({ label: 'Fog sheets', target: 0.225, unit: 'm/s (0.15-0.3)', tolerancePct: 33 }),
  // sea-2 wave 0/1: the dock cast and the water (02-design.md, UI direction, "Speeds and dwell, added rows").
  castHeadTurn: Object.freeze({ label: 'Dock cast head turn', target: 120, unit: 'deg/s max', tolerancePct: 15 }),
  elijahPointUp: Object.freeze({ label: "Elijah's arm lifts", target: 0.5, unit: 's', tolerancePct: 15 }),
  elijahPointDown: Object.freeze({ label: "Elijah's arm lowers", target: 0.7, unit: 's', tolerancePct: 15 }),
  pelegPush: Object.freeze({ label: "Peleg pushes the paper", target: 0.8, unit: 's', tolerancePct: 15 }),
  nedNod: Object.freeze({ label: "Ned's nod", target: 0.5, unit: 's', tolerancePct: 15 }),
  throwArm: Object.freeze({ label: "Ned's throwing arm", target: 0.42, unit: 's', tolerancePct: 15 }), // (post-merge: the whip to the release, 0.12, and the follow-through; it was 0.25)
  queequegWalk: Object.freeze({ label: "Queequeg's walk", target: 3.2, unit: 'm/s (logic)', exact: true }),
  queequegArm: Object.freeze({ label: "Queequeg's harpoon arm", target: 0.6, unit: 's', tolerancePct: 15 }),
  swellCrest: Object.freeze({ label: 'Swell crest', target: 2.3, unit: 'm/s', tolerancePct: 15 }),
  dustEase: Object.freeze({ label: "Dust's reduced ease-in", target: 0.3, unit: 's', tolerancePct: 15 }),
  lightReseat: Object.freeze({ label: 'Light re-seat cross-fade', target: 0.4, unit: 's', tolerancePct: 15 }),
  sailFall: Object.freeze({ label: 'Each sail falls', target: 1.5, unit: 's', tolerancePct: 15 }),
  coinWarm: Object.freeze({ label: 'The coin warms', target: 0.6, unit: 's', tolerancePct: 15 }),
  // sea-3 wave 1: the zone fog factor cross-fades with the lights (02-design.md, Speeds and dwell)
  zoneFog: Object.freeze({ label: 'Zone fog factor cross-fade', target: 0.4, unit: 's', tolerancePct: 15 }),
  // sea-3 atmosphere round (the atmosphere design note, Limits: "every new motion gets a row"): each is slow enough to read on a Pixel
  fogBankDrift: Object.freeze({ label: 'Fog-bank density drift', target: 0.6, unit: 'm/s (banks about 48 m apart)', tolerancePct: 20 }),
  groundFogDrift: Object.freeze({ label: 'Ground-fog drift', target: 0.2, unit: 'm/s', tolerancePct: 15 }),
  lightEnvelope: Object.freeze({ label: 'Light envelope, shortest period', target: 25, unit: 's (25-60; 40-80 reduced)', exact: true }),
  birdSpeed: Object.freeze({ label: 'Gull crossing speed', target: 2.95, unit: 'm/s (2.1-3.8) at 12-20 m: about 11 deg/s at the nearest, as it was at 20-35 m', tolerancePct: 29 }),
  birdInterval: Object.freeze({ label: 'Gull flights, mean gap', target: 35, unit: 's (20-50)', tolerancePct: 15 }),
  sailStir: Object.freeze({ label: 'Hung sails stirring', target: 10, unit: 's a sway (3 cm at the foot; no flapping)', tolerancePct: 5 }),
  lodFade: Object.freeze({ label: 'Far-version cross-fade', target: 1.0, unit: 's (once the eye has crossed a 3 to 4 m band)', tolerancePct: 15 }),
  // the dock round: the barkeep (BARKEEP below; his head turns at tavernHeadTurn's cap)
  barkeepWipe: Object.freeze({ label: "The barkeep's wiping hand", target: 0.37, unit: 'm/s at its fastest (0.14 m either side, 2.4 s a sweep)', tolerancePct: 15 }),
  barkeepGlance: Object.freeze({ label: "The barkeep's glance at the door", target: 2.5, unit: 's held, once every 18 s', exact: true }),
  // the dock round: the Spouter-Inn's door (logic/dockmap.js TAVERN_LEAF; the sim swings it, the view draws it)
  innDoorOpen: Object.freeze({ label: "The inn's door opens", target: 1.4, unit: 's for 90 deg, eased (96 deg/s at its fastest; the free edge 2.0 m/s)', exact: true }),
  innDoorClose: Object.freeze({ label: "The inn's door closes", target: 1.1, unit: 's for 90 deg, eased (123 deg/s at its fastest; the free edge 2.6 m/s)', exact: true }),
  innDoorDwell: Object.freeze({ label: "The inn's door stands open after the last of them is clear", target: 1.5, unit: 's', exact: true }),
  innDoorBounce: Object.freeze({ label: "The inn's door settles off its stop", target: 0.02, unit: 'rad (1.1 deg), over 0.25 s', exact: true }),
  // sea-3 log-nautilus: the Nautilus reveal (the beat sheet; the phases are the logic's cfg.scare, the metres REVEAL's). The scare* rows above are the old jump scare's.
  revealHint: Object.freeze({ label: 'Nautilus: the hint, the boil (nautilus-now: at once after the log; boiling patch, spray, shade, slick rings)', target: 8.0, unit: 's', exact: true }),
  revealBoil: Object.freeze({ label: 'Nautilus: the boil widens (nautilus-now: 1.5 to 11 m over 7 s, 2.0 m/s at its fastest)', target: 1.36, unit: 'm/s average', tolerancePct: 15 }),
  revealShadow: Object.freeze({ label: 'Nautilus: the shadow slides beneath', target: 0.875, unit: 'm/s (7 m in 8 s; nautilus-now, it was 3.5 s)', tolerancePct: 15 }),
  revealRise: Object.freeze({ label: 'Nautilus: the rise', target: 0.66, unit: 'm/s average (3.3 m in 5.0 s; 0.99 at its fastest; fix-b: the spindle\'s back 2.3 m clear)', tolerancePct: 15 }),
  revealHold: Object.freeze({ label: 'Nautilus: the hold, still on the surface', target: 9.0, unit: 's', exact: true }),
  revealSink: Object.freeze({ label: 'Nautilus: the going', target: 0.73, unit: 'm/s average (3.3 m in 4.5 s; 1.1 at its fastest)', tolerancePct: 15 }),
  revealFoam: Object.freeze({ label: 'Nautilus: the foam lingers', target: 5.0, unit: 's', exact: true }),
});

/** A measured value passes if it is within the row's tolerance of target (15% default), or matches exactly when `exact`. */
export function withinMotionTarget(row, measured) {
  if (!row || !Number.isFinite(measured)) return false;
  if (row.exact) return measured === row.target;
  const pct = row.tolerancePct || 15;
  return Math.abs(measured - row.target) <= row.target * (pct / 100);
}

// ---- sound bed (R8): the gain table dockcues.js's bed reads ----------------------------------

const OUTDOOR_ZONES = Object.freeze(['quay', 'pier', 'underPier', 'deck']);

/**
 * Per-layer gain (0..1) for `zone` ('quay'|'pier'|'underPier'|'deck'|'tavern') and `hush` (0 full
 * murmur, 1 hushed). The murmur is scaled by one minus hush; the fire, the sign and the clock are
 * always on in the tavern (it is never silent) and are not scaled by hush at all.
 * The tavern-sound round (the owner, 2026-11-30: "reduce the murmur ... turn down the ticking"):
 * the murmur is nine voices now (murmur.js), at half the old murmur's loudness (MURMUR_LEVEL); the
 * clock's tick has its own layer (it shared fireClockSign's 0.4), turned down to TICK_LEVEL.
 */
export const MURMUR_LEVEL = 0.36; // was 0.6 (three noise voices): measured offline, the nine voices at 0.36 are 6 dB (half) under the old murmur's RMS
export const TICK_LEVEL = 0.15; // was 0.4 (shared with the fire and the sign)
export function bedGains(zone, hush = 0) {
  const h = clamp01(Number.isFinite(hush) ? hush : 0);
  const outdoor = OUTDOOR_ZONES.includes(zone);
  return Object.freeze({
    water: zone === 'underPier' ? 0.8 : outdoor ? 0.5 : 0,
    rigging: zone === 'quay' || zone === 'deck' ? 0.35 : 0,
    gulls: outdoor && zone !== 'underPier' ? 0.3 : 0,
    bellBuoy: outdoor ? 0.15 : 0,
    murmur: zone === 'tavern' ? MURMUR_LEVEL * (1 - h) : 0,
    fireSign: zone === 'tavern' ? 0.4 : 0,
    clock: zone === 'tavern' ? TICK_LEVEL : 0,
  });
}

// ---- sea-2 wave 0: tickets, bed events, tumble, the two reduced-flash curves, the probe --------

const TICKET_TEXT = Object.freeze({ lay90: ['90th', 'lay'], lay300: ['300th', 'lay'], lay777: ['777th', 'lay'] });
const TICKET_KEYS = Object.freeze(['lay90', 'lay300', 'lay777']);

/**
 * R3: one lay ticket as a pure plan, in the slip's own millimetres (a pixel a millimetre: the atlas
 * cell is 160 x 260). The text is the approved text moved unchanged from dock.js. Seeded, no canvas.
 * `cell` is the slip's rectangle in the shared 480 x 260 atlas (three cells side by side).
 */
export function ticketPlan(key) {
  const idx = Math.max(0, TICKET_KEYS.indexOf(key));
  const rng = makeRng((1000 + idx) >>> 0);
  const w = 160; const h = 260;
  const script = [];
  for (let x = 24; x <= w - 24; x += 6) script.push({ x, y: h * 0.62 + Math.sin((x + 1000 + idx) * 0.22) * 5 + (rng() - 0.5) * 2 });
  return {
    w: 0.16, h: 0.26, lines: TICKET_TEXT[key] || [key, ''], numeralH: 0.09,
    numeralPx: Math.round(h * (0.09 / 0.26)), numeralBaseY: h * 0.4,
    border: [{ x: 8, y: 8, w: w - 16, h: h - 16, line: 2.5 }, { x: 13, y: 13, w: w - 26, h: h - 26, line: 1 }],
    script, hole: { x: w / 2, y: 24, r: 4.4 }, skewDeg: (idx - 1) * 3,
    cell: { x: idx * w, y: 0, w, h },
  };
}

/** R5: the next gap and the length of one event for 'gulls', 'bellBuoy' or 'clock', in seconds. */
export function bedEvent(layer, rng) {
  if (layer === 'gulls') return { gap: 6 + rng() * 8, length: 0.6 };
  if (layer === 'bellBuoy') return { gap: 7 + rng() * 4, length: 1.8 };
  if (layer === 'clock') return { gap: 1.0, length: 0.012 };
  return { gap: Infinity, length: 0 };
}

/**
 * R5 + Security A7: the pure scheduler dockcues.js drives with `now` = the AudioContext clock
 * (ctx.currentTime), which freezes on pause, so nothing is owed on resume. update(now) returns the
 * events due: { layer, at, length }. A layer more than one gap overdue is re-based, not fired.
 */
export function createBedClock(seed = 1) {
  const rng = makeRng(seed >>> 0);
  const layers = ['gulls', 'bellBuoy', 'clock'];
  const due = { gulls: null, bellBuoy: null, clock: null };
  const gapOf = { gulls: 0, bellBuoy: 0, clock: 0 };
  return {
    update(now) {
      const fired = [];
      if (!Number.isFinite(now)) return fired;
      for (const layer of layers) {
        if (due[layer] === null) { gapOf[layer] = bedEvent(layer, rng).gap; due[layer] = now + gapOf[layer]; continue; }
        if (now < due[layer]) continue;
        const ev = bedEvent(layer, rng);
        if (now - due[layer] <= gapOf[layer]) fired.push({ layer, at: now, length: ev.length });
        gapOf[layer] = ev.gap;
        due[layer] = layer === 'clock' && now - due[layer] <= 1 ? due[layer] + ev.gap : now + ev.gap;
      }
      return fired;
    },
  };
}

/**
 * R4: where the breach's pieces land, as a pure plan from the tier's piece count. `footprints` is
 * CONFIG.breachDebris (two boxes either side of the 3 m lane). One cask per footprint, the rest
 * boards, split across the footprints. Seeded; every landing z stays outside the lane.
 */
export function tumblePlan(count, footprints, seed = 20261124) {
  const rng = makeRng(seed >>> 0);
  const fps = footprints || [];
  const casks = Math.min(fps.length, count);
  const boards = Math.max(0, count - casks);
  const boxes = []; const kegs = [];
  fps.forEach((fp, fi) => {
    const nBoards = Math.floor(boards / fps.length) + (fi < boards % fps.length ? 1 : 0);
    const towardLane = fp.z > 0 ? -1 : 1;
    for (let i = 0; i < nBoards; i++) {
      const t = (i + 0.5) / nBoards;
      const z = fp.z + towardLane * (fp.d / 2) * (1 - 2 * t);
      const hh = Math.max(0.25, fp.h * (1 - 0.55 * t) * (0.7 + rng() * 0.3));
      const x = fp.minX + rng() * fp.w * 0.7 + fp.w * 0.15;
      boxes.push({
        fi,
        land: { x, y: hh / 2, z, rotX: (rng() - 0.5) * 0.5, rotY: rng() * Math.PI * 2, rotZ: (rng() - 0.5) * 0.6 },
        scale: { x: 0.55 + rng() * 0.5, y: hh, z: 0.55 + rng() * 0.5 }, arcH: 1.2 + rng() * 1.6, delay: rng() * 0.15,
      });
    }
    if (fi < casks) {
      const cx = fp.minX + rng() * fp.w * 0.6 + fp.w * 0.2;
      const cz = fp.z + towardLane * (fp.d * 0.3);
      kegs.push({
        fi,
        land: { x: cx, y: 0.3, z: cz, rotX: Math.PI / 2 + (rng() - 0.5) * 0.4, rotY: rng() * Math.PI * 2, rotZ: 0 },
        scale: { x: 1, y: 1, z: 1 }, arcH: 1.6 + rng() * 1.2, delay: rng() * 0.1,
      });
    }
  });
  return { boxes, kegs };
}

/** The fog-grey the dust plane always wears (flash table, row 3): one named constant, never a literal at the site. */
export const DUST_COLOR = 0x8a908c;
const DUST_FADE_S = 3.0; // the shipped fade-out (WAYOUT.breach.dust)
const DUST_EASE_S = 0.3; // the reduced-flash ease-in (G6)
const smoothK = (k) => { const t = clamp01(k); return t * t * (3 - 2 * t); };

/** The breach dust plane's opacity `t` seconds after the strike. Reduced: eases in over 0.3 s, never steps; out as shipped. */
export function dustOpacityAt(t, reduced = false) {
  if (!Number.isFinite(t) || t < 0) return 0;
  const out = Math.max(0, 1 - t / DUST_FADE_S);
  return reduced ? smoothK(t / DUST_EASE_S) * out : out;
}

/** The low sun's strengthen gain at coin-hold fraction k (0..1). Reduced: half of full at every k (flash table, row 4). */
export function sunGainAt(k, reduced = false) {
  const full = smoothK(Number.isFinite(k) ? k : 0);
  return reduced ? full * 0.5 : full;
}

export const RESEAT_S = 0.4;
/** Security A3: the zone light re-seat cross-fade, 0 to 1 over 0.4 s, continuous, the same in both flash settings. */
export function reseatGainAt(t) {
  return smoothK((Number.isFinite(t) ? t : 0) / RESEAT_S);
}

/**
 * Security A5: the probe contract. Copies only finite numbers out of a builder's probe, one level
 * deep, under a prefix; never spreads or aliases the builder's own object.
 */
export function copyNumbers(into, prefix, src) {
  if (!src || typeof src !== 'object') return into;
  for (const k of Object.keys(src)) {
    const v = src[k];
    if (typeof v === 'number' && Number.isFinite(v)) into[prefix ? `${prefix}_${k}` : k] = v;
  }
  return into;
}

// ---- sea-2 wave 1: the numbers the floor's builders read (frozen, one home) ----------------------

/** UI direction, Cast: starting heights in metres, and the head-turn limit (deg/s). */
export const CAST = Object.freeze({
  ned: Object.freeze({ h: 1.88 }), queequeg: Object.freeze({ h: 1.85 }),
  peleg: Object.freeze({ h: 1.70, seatedH: 1.25 }), elijah: Object.freeze({ h: 1.68, stoopH: 1.60 }),
  headTurnMax: 120, reach: 7, faceHatchMaxDist: 8,
});

/**
 * sea-2 cast fix: the dock cast's arm timings as pure steps (no three), so a test can walk them a millisecond at a time.
 * Elijah's arm: k runs 0..1, up over 0.5 s while his line shows, down over 0.7 s after.
 * Ned's arm: a wind-up of exactly 0.4 s, then a throw of 0.25 s, then a 0.4 s ease back to rest. The logic throws at once
 * (its record shows at round start), so the arm always plays the full wind-up first and the throw follows it; a record
 * that arrives while the arm is already cocked throws at once.
 */
// post-merge (the owner, 2026-11-30 about 23:15 PST: "ned should have an overhead throw like a javelin, not an underhanded
// toss"): his wind is the logic's whole 0.6 s 'wind' step, a raise (nedRaiseS) and a draw-back (the rest); his throw is the
// whip to the release (nedReleaseS, the logic's 0.12 s 'throw' step: the iron leaves the hand there) and the follow-through
// down and across his body (to nedThrowS); then the ease back to rest. It was a 0.4 s wind, a 0.25 s sweep, a 0.4 s ease.
export const CAST_ARM = Object.freeze({ elijahUpS: 0.5, elijahDownS: 0.7, nedWindS: 0.6, nedRaiseS: 0.25, nedReleaseS: 0.12, nedThrowS: 0.42, nedRecoverS: 0.45 });

/** The three cast timings dockcast.js times itself (seconds): the smoke's motion table reads these, so the table and the figures cannot drift apart. */
export const CAST_TIMING = Object.freeze({ pelegPushS: 0.8, nedNodS: 0.5, queequegArmS: 0.6 });

export function elijahArmStep(k, speaking, dt) {
  return Math.max(0, Math.min(1, k + (speaking ? dt / CAST_ARM.elijahUpS : -dt / CAST_ARM.elijahDownS)));
}

export function newNedArm() { return { windT: -1, throwT: -1, recT: -1, pending: false, cocked: false }; }

/** One step of Ned's arm. `ev` = { roundStart, thrown } (both optional, true only on the step they happen). Mutates and returns `s`. */
export function nedArmStep(s, dt, ev = {}) {
  const EPS = 1e-9; const W = CAST_ARM.nedWindS; const T = CAST_ARM.nedThrowS; const R = CAST_ARM.nedRecoverS;
  if (ev.roundStart && s.windT < 0 && s.throwT < 0 && !s.cocked) { s.windT = 0; s.recT = -1; }
  if (ev.thrown) {
    if (s.cocked) { s.cocked = false; s.throwT = 0; s.pending = false; s.recT = -1; }
    else { s.pending = true; if (s.windT < 0 && s.throwT < 0) { s.windT = 0; s.recT = -1; } }
  }
  // each phase takes the time it is owed; what is left of dt carries into the next, so a long frame cannot stretch a phase
  let left = dt;
  for (let guard = 0; guard < 4 && left > 0; guard++) {
    if (s.windT >= 0) {
      const use = Math.min(left, W - s.windT); s.windT += use; left -= use;
      if (s.windT >= W - EPS) { s.windT = -1; if (s.pending) { s.pending = false; s.throwT = 0; } else { s.cocked = true; left = 0; } }
    } else if (s.throwT >= 0) {
      const use = Math.min(left, T - s.throwT); s.throwT += use; left -= use;
      if (s.throwT >= T - EPS) { s.throwT = -1; s.recT = 0; }
    } else if (s.recT >= 0) {
      const use = Math.min(left, R - s.recT); s.recT += use; left -= use;
      if (s.recT >= R - EPS) { s.recT = -1; }
    } else break;
  }
  return s;
}

const _sm = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const _lerpPose = (a, b, k) => { const o = {}; for (const key of Object.keys(a)) o[key] = a[key] + (b[key] - a[key]) * k; return o; };

/**
 * post-merge (item 6): Ned's overhead javelin throw, as key poses. theta: the working arm's pitch about the shoulder (the
 * pivot's x; 0 hangs, negative swings it back and up; carried on past -pi it comes over the top and forward), across: its
 * turn across the body (y), abduct: how far it is held out from the head (z, negative out), bend: the elbow (the forearm's
 * pitch on the upper arm, positive folds it), iron: the iron's own pitch in his frame (0 level, point forward; positive
 * point up), sway: his weight, metres back (+) or forward (-) of his stand, the step.
 * raised: the iron up beside his head, the upper arm up and back with the elbow high, the hand behind his ear;
 * drawn: the arm drawn back and long, the hand at shoulder height behind him, his weight on the back foot;
 * release: the arm over the top, 31 degrees forward of upright, straight, the hand above his head, his weight stepping through
 * (the iron's pitch here is the flight's own, set by the caller); through: down and across his body, past his front foot.
 */
export const NED_POSES = Object.freeze({
  rest: Object.freeze({ theta: -0.2, across: 0, abduct: 0, bend: 0, iron: 0, sway: 0 }),
  raised: Object.freeze({ theta: -2.75, across: 0, abduct: -0.3, bend: 0.7, iron: 0.1, sway: 0.05 }),
  drawn: Object.freeze({ theta: -2.15, across: 0, abduct: -0.25, bend: 0.3, iron: 0.15, sway: 0.14 }),
  release: Object.freeze({ theta: -Math.PI - 0.55, across: 0.1, abduct: -0.2, bend: 0, iron: 0, sway: -0.12 }),
  through: Object.freeze({ theta: -2 * Math.PI + 0.6, across: 0.55, abduct: 0, bend: 0.25, iron: -0.6, sway: -0.2 }),
});

/** Ned's pose for the arm state `s` (nedArmStep's), with the iron at the release pitched `releasePitch` (the flight's own). */
export function nedThrowPose(s, releasePitch = 0) {
  const P = NED_POSES; const A = CAST_ARM; const rel = { ...P.release, iron: releasePitch };
  if (s.windT >= 0) {
    if (s.windT < A.nedRaiseS) return _lerpPose(P.rest, P.raised, _sm(s.windT / A.nedRaiseS));
    return _lerpPose(P.raised, P.drawn, _sm((s.windT - A.nedRaiseS) / (A.nedWindS - A.nedRaiseS)));
  }
  if (s.cocked) return { ...P.drawn };
  if (s.throwT >= 0) {
    if (s.throwT < A.nedReleaseS) { const k = s.throwT / A.nedReleaseS; return _lerpPose(P.drawn, rel, k * k); } // the whip: gathering speed, fastest at the release
    const k = (s.throwT - A.nedReleaseS) / (A.nedThrowS - A.nedReleaseS); return _lerpPose(rel, P.through, 1 - (1 - k) * (1 - k)); // the follow-through: easing out
  }
  if (s.recT >= 0) { const home = { ...P.rest, theta: P.rest.theta - 2 * Math.PI }; return _lerpPose(P.through, home, _sm(s.recT / A.nedRecoverS)); } // (one full turn on: the same rest)
  return { ...P.rest };
}

/** The arm's pitch about the shoulder, radians (nedThrowPose's theta): rest -0.2, drawn back -2.15, over the top at the release. Negative is back. */
export function nedArmAngle(s) {
  return nedThrowPose(s).theta;
}

/**
 * post-merge (item 6): where Ned's hand (the iron's grip) is in his own frame (facing -z, feet at y 0, +x to his left)
 * for a pose: the shoulder `rig.work`, the arm's points as dockcast.js keeps them in the shoulder's unrotated space (rig.elbow,
 * rig.grip), the elbow's bend about x, then the pivot's Euler (x theta, y across, z abduct, three's XYZ), then the sway.
 * NED_RIG is his figure's own numbers (dockcast.js figure(): h 1.88, build 1.3), so the logic's release point can be checked.
 */
export const NED_RIG = Object.freeze({ work: Object.freeze([-0.282, 1.4943, 0]), elbow: Object.freeze([0, -0.31 * (1.88 / 1.8), 0.02]), grip: Object.freeze([0.005, -0.64 * (1.88 / 1.8) - 0.012, -0.12 + 0.03]), rest: -0.2 });
export function nedHandAt(pose, rig = NED_RIG) {
  const rx = (v, a) => [v[0], v[1] * Math.cos(a) - v[2] * Math.sin(a), v[1] * Math.sin(a) + v[2] * Math.cos(a)];
  const ry = (v, a) => [v[0] * Math.cos(a) + v[2] * Math.sin(a), v[1], -v[0] * Math.sin(a) + v[2] * Math.cos(a)];
  const rz = (v, a) => [v[0] * Math.cos(a) - v[1] * Math.sin(a), v[0] * Math.sin(a) + v[1] * Math.cos(a), v[2]];
  const local = (p) => rx(p, -rig.rest); // the spec's points are authored at the rest pitch (dockcast.js: applyQuaternion(inv))
  const e = local(rig.elbow); const g = local(rig.grip);
  const bent = rx([g[0] - e[0], g[1] - e[1], g[2] - e[2]], pose.bend); const hand = [e[0] + bent[0], e[1] + bent[1], e[2] + bent[2]];
  const w = rx(ry(rz(hand, pose.abduct), pose.across), pose.theta);
  return { x: rig.work[0] + w[0], y: rig.work[1] + w[1], z: rig.work[2] + w[2] + pose.sway };
}

/** UI direction, Water and foam: two crossing sines of 0.03 m each. */
export const SWELL = Object.freeze({
  amp: 0.03, waves: Object.freeze([
    Object.freeze({ len: 7, period: 3.1, dirDeg: 0 }),
    Object.freeze({ len: 11, period: 4.3, dirDeg: 70 }),
  ]), ripple: 0.05, foamWidth: 0.12, fadeLast: 20,
});

// ---- the scare (sea-2 R12): pure poses, posed from t alone ----------------------------------------

/** The scare's numbers (brief R12, motion paragraph): on the surface 1.6 s (logic), rises 1.3 m in 0.3 s, rolls 20 degrees over the middle 1.0 s, slides forward 1.2 m in all; the wake ring runs out at 4 m/s and is gone at 2.5 s. */
export const SCARE = Object.freeze({
  surface: 1.6, riseS: 0.3, rise: 1.3, rollDeg: 20, rollStart: 0.3, rollS: 1.0, slide: 1.2, ringSpeed: 4, ringGone: 2.5, ringWidth: 0.3, sprayG: 4.5, tail: 2.8,
});
const _clamp01 = (v) => Math.max(0, Math.min(1, v));

/** The sea's surface for the engine files that read no logic of their own (the dock round): `y` is the logic's SEA_Y (3.05 m below the dock), `drop` how far it has come down from where the water plane lay (-0.08). */
export const SEA = Object.freeze({ y: SEA_Y, drop: SEA_Y + 0.08 });

/** The creature's rise above its hidden depth (0 to SCARE.rise metres), roll (radians) and forward slide (metres) at t seconds into the burst; null when it is not on the surface. */
export function scarePose(t, surface = SCARE.surface) {
  if (!Number.isFinite(t) || t < 0 || t > surface) return null;
  const e = t < SCARE.riseS ? _sm(t / SCARE.riseS) : t > surface - SCARE.riseS ? _sm((surface - t) / SCARE.riseS) : 1;
  const roll = (SCARE.rollDeg * Math.PI / 180) * _sm((t - SCARE.rollStart) / SCARE.rollS);
  return { rise: SCARE.rise * e, roll, slide: SCARE.slide * (t / surface) };
}

/** The wake ring t seconds after the burst: radius (4 m/s) and strength 0 to 1; gone at 2.5 s. */
export function ringAt(t) {
  if (!Number.isFinite(t) || t < 0 || t >= SCARE.ringGone) return { r: 0, a: 0 };
  return { r: SCARE.ringSpeed * t, a: _clamp01(t / 0.1) * (1 - t / SCARE.ringGone) };
}

/** One spray card's seeded launch: where along the back (-1 to 1), sideways, its up and sideways speeds, when it is born, its size. */
export function sprayCard(i) {
  const r = makeRng(900 + i * 7);
  return { u: r() * 2 - 1, lat: (r() - 0.5) * 0.9, vy: 1.6 + r() * 1.4, vlat: (r() - 0.5) * 1.2, born: r() * 0.45, size: 0.18 + r() * 0.16 };
}

/** A card's place `t` seconds into the burst: offsets from where it was born (up and sideways), a 0 to 1 size (it stands in the air, falls, and is gone at the surface). Null before birth and after landing. */
export function sprayAt(c, t, base = 1.3) {
  const age = t - c.born;
  if (age < 0) return null;
  const dy = c.vy * age - 0.5 * SCARE.sprayG * age * age;
  if (dy < -base) return null;
  return { dy, side: c.vlat * age, k: Math.min(1, age / 0.12) * Math.min(1, (dy + base) / 0.3) };
}

// ---- sea-3 log-nautilus: the Nautilus reveal (docs/features/sea-3-nautilus-reveal/beat-sheet.md), pure, posed from the logic's phase clock ----

/**
 * The reveal's art numbers. The phases' seconds are the logic's (dockconfig.js cfg.scare: hint, rise, hold, sink, foam)
 * and so is the creature's length (cfg.scare.length): nautilus.js scales its 5.4 m model to it (REVEAL.model).
 * hidden / held: how far the plated back's top stands under / over the sea, metres (the body's half height is the model's
 * 0.62 m times the scale). pitchDeg: the nose's lift as it breaks the surface, easing level by the end of the rise.
 * shadow: the shade slides from `from` to `to` metres along the axis through the hint, then the body glides its last
 * `riseGlide` metres forward through the rise and `sinkGlide` on through the going. bob: metres either way, seconds a
 * cycle, on the hold. glow: the dim port glow's ease in and out (s), and its light's strength (the re-seated pool light,
 * in this table's unit: intensity / pi) and reach. ring: the slick rings' and the foam ring's speed (m/s) and spacing (m).
 */
//
// sea-3 fix-b (the owner, N1a: "reshape it as Verne's Nautilus"): the model is Verne's iron spindle, built in metres at
// its full 22 m (model 22, so the scale is 1 at cfg.scare.length), 1.8 m in the radius (halfH, halfW). Its back stands
// 2.3 m clear in the hold (the axis 0.5 m over the sea, so the pointed ends and the ram lie just above the water), 1.0 m
// under through the hint. The bow lifts 10 degrees as it breaks (6 was too little to see from the pier), and it glides
// less (1.2 m in, 1.0 m on: it neither rolls nor swings). glow.ember: the ports' and the lantern's faint warmth through
// the rise and the going, a share of the hold's glow (they read as glass before they light).
//
// sea-3 r2-nautilus (the owner, F3a: "make the ram and pointed bow read from every stand, lose the saucer moment early in the
// rise (bow first, tilted)"): the bow comes up first, tilted. pitchDeg is the rise's opening pitch, 26 degrees (it was 10: at
// 10 the wheelhouse's crown broke the surface before anything else, a saucer in a hard oval); held through the first
// tilt.hold of the rise, then eased level by its end. The rise starts from deeper so all of her is under at its first
// instant: the ram's point tilt.under metres under the sea (revealRiseFrom), the middle of her axis 5.1 m down. The ram
// breaks at 0.64 s and stands 0.7 m clear before the wheelhouse's crown breaks at 1.33 s. The bow is
// a straighter cone (taper 0.35, was 0.9: the 0.9 ogive read as a rounded cap) and ends at 8.6 m, so the ram runs on
// 2.4 m clear of it, and more of the spur stands proud of the taper (nautilus.js RAM).
export const REVEAL = Object.freeze({
  model: 22, halfH: 1.8, halfW: 1.8, hidden: 1.0, held: 2.3, pitchDeg: 26,
  tilt: Object.freeze({ hold: 0.35, under: 0.25 }),
  shadow: Object.freeze({ from: -9, to: -2 }), riseGlide: 1.2, sinkGlide: 1.0,
  bob: Object.freeze({ amp: 0.03, period: 6 }),
  glow: Object.freeze({ ease: 1.5, light: 0.55, reach: 12, lens: 1.4, ember: 0.18 }), // (fix-b: light 0.55, it was 1.1: the critic read the hold's glow as a beacon, and at 1.1 it lit her flank paler than the fog)
  // fix-b: the spindle's shape (nautilus.js builds it, sea.js draws its waterline from it): along its axis, metres, the nose +x
  spindle: Object.freeze({ stern: -11.0, mid0: -3.5, mid1: 2.5, bow: 8.6, ram: 11.0, taper: 0.35 }), // (r2: bow 8.6, was 9.4; taper 0.35, was 0.9) // the ends: r = R (1 - s)(1 + taper s), a long straight point
  ring: Object.freeze({ slick: 1.2, gap: 2.2, wake: 1.0, foam: 1.0 }),
});

/** The model's scale for the creature cfg.scare asks for (fix-b: the spindle is built at its 22 m, so 1). */
export function revealScale(S) { return ((S && S.length) || REVEAL.model) / REVEAL.model; }

/** (r2) The rise's pitch (radians, nose up) at fraction u of it: REVEAL.pitchDeg held through REVEAL.tilt.hold, then eased level by its end. */
export function revealRisePitch(u) {
  const p0 = (REVEAL.pitchDeg * Math.PI) / 180; const h = REVEAL.tilt.hold;
  return p0 * (1 - _sm((u - h) / (1 - h)));
}
/** (r2) Where the rise starts (the axis's middle over the sea, metres): deep enough that at the opening pitch the ram's point lies REVEAL.tilt.under under the sea. */
export function revealRiseFrom(S) {
  return -(REVEAL.spindle.ram * revealScale(S)) * Math.sin((REVEAL.pitchDeg * Math.PI) / 180) - REVEAL.tilt.under;
}

/**
 * The creature's pose at `t` seconds into `phase` (cfg.scare S): { shown, y (the body's middle over SEA_Y, metres), pitch
 * (radians, nose up), slide (metres along its nose), glow (0 to 1, the dim port glow) }. shown is false through the hint
 * (it is under the water; the shade shows it) and before and after.
 */
export function revealPose(phase, t, S) {
  const k = revealScale(S); const half = REVEAL.halfH * k;
  const yHidden = -REVEAL.hidden - half; const yHeld = REVEAL.held - half;
  if (phase === 'rise') { // (r2) bow first, tilted: see revealRisePitch and revealRiseFrom
    const e = _sm(t / S.rise); const y0 = revealRiseFrom(S);
    return { shown: true, y: y0 + (yHeld - y0) * e, pitch: revealRisePitch(t / S.rise), slide: -REVEAL.riseGlide * (1 - e), glow: 0, ember: REVEAL.glow.ember * e };
  }
  if (phase === 'hold') {
    const g = Math.min(_sm(t / REVEAL.glow.ease), _sm((S.hold - t) / REVEAL.glow.ease));
    return { shown: true, y: yHeld + REVEAL.bob.amp * Math.sin((2 * Math.PI * t) / REVEAL.bob.period), pitch: 0, slide: 0, glow: g, ember: REVEAL.glow.ember };
  }
  if (phase === 'sink') {
    const e = _sm(t / S.sink);
    return { shown: true, y: yHeld + (yHidden - yHeld) * e, pitch: 0, slide: REVEAL.sinkGlide * e, glow: 0, ember: REVEAL.glow.ember * (1 - e) };
  }
  return { shown: false, y: yHidden, pitch: 0, slide: phase === 'hint' ? REVEAL.shadow.from + (REVEAL.shadow.to - REVEAL.shadow.from) * _sm(t / S.hint) : 0, glow: 0, ember: 0 };
}

/**
 * What the water shows at `t` seconds into `phase` (or `tail` seconds after it went, phase 'done'): the shade (0 to 1:
 * darkened, slick and on the desktop tier bulged over the body's shape) and where along the axis it lies, rings (radius
 * out from the body's outline, metres; strength 0 to 1; spacing, 0 for one ring) and foam (0 to 1, a pale slick).
 */
// (r2-nautilus, F3a: "no wedge past the stern") the shade fades as she comes up (to 0.2 by the hold, it was 0.5) and follows
// her own pointed plan (sea.js revHull), so no dark blunt end runs on past her points while she lies on the surface.
export function revealWater(phase, t, S, tail = 0) {
  const ease = (a, b) => _sm(a / b);
  if (phase === 'hint') {
    const k = ease(t, S.hint);
    return { shade: 0.15 + 0.85 * k, bulge: k, slide: revealPose('hint', t, S).slide, ringR: REVEAL.ring.slick * t, ringA: _clamp01(t / 0.6) * 0.7, ringGap: REVEAL.ring.gap, foam: 0 };
  }
  if (phase === 'rise') {
    const k = ease(t, S.rise); const p = revealPose('rise', t, S);
    return { shade: 1 - 0.8 * k, bulge: _clamp01(1 - k / 0.3), slide: p.slide, ringR: 0.4 + REVEAL.ring.wake * t, ringA: 0.85 * (1 - 0.4 * k), ringGap: REVEAL.ring.gap * 1.4, foam: 0.35 + 0.4 * k };
  }
  if (phase === 'hold') {
    return { shade: 0.2, bulge: 0, slide: 0, ringR: 0.4 + REVEAL.ring.wake * (S.rise + t), ringA: 0.5 * _clamp01(1 - t / 4), ringGap: REVEAL.ring.gap * 1.4, foam: 0.75 - 0.35 * _clamp01(t / 4) };
  }
  if (phase === 'sink') {
    const k = ease(t, S.sink);
    return { shade: 0.2 + 0.6 * k, bulge: 0, slide: revealPose('sink', t, S).slide, ringR: 0.3 + REVEAL.ring.foam * t * 0.6, ringA: 0.75 * _clamp01(t / 0.8), ringGap: REVEAL.ring.gap, foam: 0.4 + 0.5 * k };
  }
  if (phase === 'done' && tail >= 0 && tail < (S.foam || 5)) {
    const f = 1 - tail / (S.foam || 5);
    return { shade: 0.8 * f * f, bulge: 0, slide: REVEAL.sinkGlide, ringR: 0.3 + REVEAL.ring.foam * (S.sink * 0.6 + tail), ringA: 0.75 * f, ringGap: REVEAL.ring.gap, foam: 0.9 * f };
  }
  return { shade: 0, bulge: 0, slide: 0, ringR: 0, ringA: 0, ringGap: 0, foam: 0 };
}

// sea-3 nautilus-now (the owner: "the nautilis shoudl start bubbling immediatel after the log is pulled in"): the boil over
// her through the hint, the instant the log is in. A patch of boiling water widens from r0 to r1 metres along her axis over
// `grow` seconds (eased: 1.4 m/s on average, 2.0 at its fastest), its cross axis beamK of that plus a metre; it is at full
// churn within inS seconds. Spray jets leap 0.3 to 2.1 m out of it (higher as it widens) and fall back under gravity (`g`).
// (Pure numbers here beside revealWater, so the tests can read them; sea.js draws them.)
// The follow-up (the owner: "there should be no pause between landing the log an dseeing the sub"): the patch is centred
// where her hull first breaks the surface (revealBreak: the ram's point, 8.7 m forward of her middle), not on the sliding
// shadow, so her bow comes up through the white water; and it stays at full churn through the rise's first holdS seconds
// (the ram breaks at 0.64 s, the bow's cone at 1.5 s, 6.5 m of bow out by 2.0 s), falling away by outS. There is no step
// from the log to the hull with neither the boil nor the hull to see.
export const BOIL_SEA = Object.freeze({ r0: 1.5, r1: 11, grow: 7, inS: 0.4, holdS: 2.0, outS: 3.5, beamK: 0.55, g: 9.8 });
/** The boil at `t` seconds into `phase`: { r (the patch's half length, metres), k (its strength, 0 to 1) }. Pure. */
export function revealBoil(phase, t) {
  const B = BOIL_SEA; const sm = (x) => { const q = Math.max(0, Math.min(1, x)); return q * q * (3 - 2 * q); };
  if (phase === 'hint') return { r: B.r0 + (B.r1 - B.r0) * sm(t / B.grow), k: Math.max(0, Math.min(1, t / B.inS)) * 0.6 + 0.4 }; // (follow-up: 0.4 at its first instant, was 0.15)
  if (phase === 'rise' && t < B.outS) return { r: B.r1 + 0.6 * t, k: 1 - sm((t - B.holdS) / (B.outS - B.holdS)) };
  return { r: 0, k: 0 };
}
/**
 * (nautilus-now follow-up) The highest point of her hull over the sea at pose P (revealPose) for cfg.scare S: { h (metres
 * over the sea; > 0: something of her is out), u (where it lies along her axis from the logic's spot, metres, slide and
 * pitch counted) }. The spindle's top along her (REVEAL.spindle's plan) and the ram's ridge from the bow's point to its own.
 */
export function revealHullTop(P, S) {
  const k = revealScale(S); const sp = REVEAL.spindle; const R = REVEAL.halfH; const sn = Math.sin(P.pitch || 0); const cs = Math.cos(P.pitch || 0);
  const rAt = (x) => { if (x >= sp.mid0 && x <= sp.mid1) return R; const q = x > sp.mid1 ? (x - sp.mid1) / (sp.bow - sp.mid1) : (sp.mid0 - x) / (sp.mid0 - sp.stern); return q >= 1 ? 0 : R * (1 - q) * (1 + sp.taper * q); };
  let best = { h: -Infinity, u: 0 };
  for (let x = sp.stern; x <= sp.ram + 1e-9; x += 0.25) {
    const y = x <= sp.bow ? rAt(x) : 0; const h = P.y + (x * sn + y * cs) * k;
    if (h > best.h) best = { h, u: (P.slide || 0) + (x * cs - y * sn) * k };
  }
  return best;
}
let breakMemo = null;
/** (nautilus-now follow-up) When and where her hull first breaks the surface in the rise: { t (seconds in), u (metres along her axis from the spot) }. Pure; the boil is centred at u. */
export function revealBreak(S) {
  if (breakMemo && breakMemo.rise === S.rise && breakMemo.len === S.length) return breakMemo.at;
  let at = { t: S.rise, u: 0 };
  for (let t = 0; t <= S.rise; t += 0.01) { const top = revealHullTop(revealPose('rise', t, S), S); if (top.h > 0) { at = { t, u: top.u }; break; } }
  breakMemo = { rise: S.rise, len: S.length, at: Object.freeze(at) };
  return breakMemo.at;
}
/** The dim port glow's light (the re-seated pool light, in this table's unit), 0 to REVEAL.glow.light, halved with reduced flash on: never a flash (it eases over 1.5 s). */
export function revealGlow(glow, reduced = false) {
  return _clamp01(glow) * REVEAL.glow.light * (reduced ? 0.5 : 1);
}

// ---- sea-2 wave 3: the ship's sails and coin, the tavern's heads (pure; pequod.js and tavern.js read these) ----

/** Cast-off, UI direction "Speeds and dwell": the three sails start at 1.0, 2.5 and 4.0 s of the 9 s scene and each takes 1.5 s to fall (course, topsail, topgallant). */
export const SAILS = Object.freeze({ start: Object.freeze([1.0, 2.5, 4.0]), fallS: 1.5, furled: 0.07 });
/**
 * The sails addendum (the owner: "hung loose to dry"): moored, her canvas is let down from its yards and gaffs and hangs slack.
 * `hung` is how far down a square sail hangs before cast-off (at cast-off the main mast's three are sheeted home on SAILS' own
 * schedule). The canvas stirs, very slowly: `period` seconds a sway, `amp` metres at a sail's foot, nothing at its head. No flapping.
 */
export const SAIL_DRY = Object.freeze({ hung: 0.8, period: 10, amp: 0.03 });
/** How far a hung sail's foot stands off its rest at t seconds, metres (a point at (x, y) on the cloth: the sway travels across it). */
export function sailStirAt(t, x = 0, y = 0) { return SAIL_DRY.amp * Math.sin((2 * Math.PI * t) / SAIL_DRY.period + x * 0.5 + y * 0.3); }

/** Sail `i`'s drop, 0 (furled on its yard) to 1 (hanging full), `t` seconds into the cast-off scene; smooth, so it starts and ends at rest. Null/NaN t is furled. */
export function sailDrop(i, t) {
  const s = SAILS.start[i];
  if (s === undefined || !Number.isFinite(t)) return 0;
  return _sm((t - s) / SAILS.fallS);
}

/** The coin-hold fraction 0..1: the glass's hold seconds over the hold it needs, and 1 once the coin is nailed. */
export function coinHoldK(glass, need = 0.6) {
  if (!glass) return 0;
  if (glass.nailed) return 1;
  return _clamp01((Number.isFinite(glass.hold) ? glass.hold : 0) / (need > 0 ? need : 0.6));
}

/** The low sun's extra strength at its fullest, as a fraction of what dawn.js already set (flash table row 4: reduced halves the rise, via sunGainAt). */
export const SUN_RISE = 0.5;
/** The coin's warm glow (emissive intensity) at its fullest. */
export const COIN_GLOW = 1.4;

/**
 * UI direction, tavern: four heads turn to the warden when the hush falls and stay turned until the murmur is half back.
 * Each starts after its own latency (all within 0.3 s of the hush) and turns at no more than `turnMax` deg/s.
 */
export const TAVERN = Object.freeze({
  latency: Object.freeze([0.1, 0.15, 0.2, 0.25]), turnMax: 120, clampDeg: 100, hushOn: 0.5, smokeSpeed: Object.freeze([0.15, 0.2, 0.25, 0.3]), smokeSwing: 1.5,
});

/**
 * The Spouter-Inn's barkeep (the dock round): his idle life, all from one clock, nothing random. Every `cycle` seconds
 * he wipes the bar's top for `wipeFor` s (whole sweeps of `sweep` s, his hand `reach` m either side of its rest, so
 * its fastest is 2 pi reach / sweep = 0.37 m/s; the first and last half sweep, `ramp` s, ease in and out), then stands with his hand still; `glanceAt` s into the cycle he looks
 * toward the door for `glanceFor` s and back to his work. When the hush falls he looks at the warden after `latency` s
 * and his hand stops within `ease` s. His head turns through headTurnStep at TAVERN.turnMax (120 deg/s), as the sailors'.
 */
export const BARKEEP = Object.freeze({ cycle: 18, wipeFor: 9.6, sweep: 2.4, reach: 0.14, armLen: 0.42, ramp: 1.2, ease: 0.8, glanceAt: 11.5, glanceFor: 2.5, latency: 0.2, tiltDeg: 14 });

/** Where the barkeep is in his cycle at clock `t` (s): { wipe: the sweep's share 0 to 1 (eased in and out over `ramp`, half a sweep), swing: -1 to 1 (where the hand is in its sweep), glance: looking at the door }. */
export function barkeepAt(t) {
  const B = BARKEEP; const u = (((Number.isFinite(t) ? t : 0) % B.cycle) + B.cycle) % B.cycle;
  const ramp = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  const wipe = u < B.wipeFor ? Math.min(ramp(u / B.ramp), ramp((B.wipeFor - u) / B.ramp)) : 0;
  return { wipe, swing: Math.sin((2 * Math.PI * u) / B.sweep), glance: u >= B.glanceAt && u < B.glanceAt + B.glanceFor };
}

/**
 * The ship chandler (the knot board round; dockmap.js CHANDLER): his idle life, all from one clock, nothing random, in the
 * barkeep's way. Every `cycle` seconds he coils down a line for `coilFor` s: whole loops of `loop` s, his right hand
 * carrying `reach` m out from the coil on his left forearm and back (its fastest 2 pi reach / loop = 0.40 m/s; the first
 * and last half loop, `ramp` s, ease in and out); then he stands with the coil still for the rest of the cycle, and
 * `glanceAt` s in he looks up the quay toward the spawn for `glanceFor` s. When the warden comes within `near` m he looks
 * at him after `latency` s and his hands stop within `ease` s. His head turns through headTurnStep at TAVERN.turnMax
 * (120 deg/s), as the barkeep's and the sailors'. At work he looks down at the coil, `tiltDeg` degrees.
 */
export const CHANDLER_IDLE = Object.freeze({ cycle: 16, coilFor: 11.2, loop: 2.8, reach: 0.18, armLen: 0.5, ramp: 1.4, ease: 0.8, glanceAt: 12.5, glanceFor: 2.5, near: 4, latency: 0.3, tiltDeg: 16 });

/** Where the chandler is in his cycle at clock `t` (s): { coil: the loops' share 0 to 1 (eased in and out over `ramp`), swing: -1 to 1 (where his hand is in its loop), lift: 0 to 1 (his hand's rise as it carries the line out), glance: looking up the quay }. */
export function chandlerAt(t) {
  const C = CHANDLER_IDLE; const u = (((Number.isFinite(t) ? t : 0) % C.cycle) + C.cycle) % C.cycle;
  const ramp = (x) => { const k = Math.max(0, Math.min(1, x)); return k * k * (3 - 2 * k); };
  const coil = u < C.coilFor ? Math.min(ramp(u / C.ramp), ramp((C.coilFor - u) / C.ramp)) : 0;
  const a = (2 * Math.PI * u) / C.loop;
  return { coil, swing: Math.sin(a), lift: 0.5 - 0.5 * Math.cos(a), glance: u >= C.glanceAt && u < C.glanceAt + C.glanceFor };
}

/** One head-turn step: `yaw` moves toward `target` by at most `maxDegPerS` degrees a second over `dt`, the short way round. Radians in and out. */
export function headTurnStep(yaw, target, dt, maxDegPerS = TAVERN.turnMax) {
  const max = (maxDegPerS * Math.PI / 180) * Math.max(0, dt || 0);
  const d = Math.max(-max, Math.min(max, target - yaw));
  return yaw + d;
}

/** Sea-2 wave 3, the gangway bug: the height of the walkable ramp at world z (x anywhere in its strip), straight from the logic's own stair, so the ship's drawn ramp is the floor the warden walks. */
export function rampHeightAt(z) {
  return stairHeight(GANGWAY, (GANGWAY.rect.minX + GANGWAY.rect.maxX) / 2, z);
}

// ---- the ship round: the walk aboard, as data (tests/shipround.test.js and the pass's `ship` part both walk it) -----
/**
 * From the quay to the pier's root, up the gangway, through the port, round the main deck, up the poop's ladder, aft
 * to the tiller and the taffrail, back down, forward and up the forecastle's ladder, along it to the bell, and all the
 * way back to the quay. Each leg: [name, x, z, the height the warden's feet must stand at when he arrives].
 */
export const SHIP_WALK = Object.freeze([
  ['quay, by the plank\'s foot', 3, 0.4, 0], ['gangway foot', 3, -2, 0], ['gangway, half way', 3, -5.3, 1.6], ['gangway head', 3, -9.3, DECK_Y], ['through the port', 4.7, -9.3, DECK_Y], ['main deck, round the port stair\'s foot', 4.8, -11.7, DECK_Y],
  ['main deck, by the mast', 9, -12, DECK_Y], ['main deck, east side', 12, -15, DECK_Y], ['main deck, before the try-works', 9, -19.5, DECK_Y], ['main deck, west side', 6, -15, DECK_Y], ['main deck, aft', 9, -10.5, DECK_Y],
  ['poop stair, foot', 12, -11.4, DECK_Y], ['poop, at the stair\'s head', 12, -7, POOP_Y], ['poop, at the tiller', 9, -4.6, POOP_Y], ['poop, east of the binnacle', 11.2, -3, POOP_Y], ['poop, at the taffrail', 9, -1.3, POOP_Y],
  ['poop, east of the binnacle', 11.2, -3, POOP_Y], ['poop, at the stair\'s head', 12, -7, POOP_Y], ['poop stair, foot', 12, -11.4, DECK_Y], ['main deck, west side', 6.4, -13, DECK_Y],
  ['forecastle ladder, foot', 6.4, -28.3, DECK_Y], ['forecastle, at the ladder\'s head', 6.4, -30.7, DECK_Y + 1.2], ['forecastle, west of the windlass', 5.6, -33.6, DECK_Y + 1.2], ['forecastle, at the bell', 9, -34.6, DECK_Y + 1.2],
  ['forecastle, west of the windlass', 5.6, -33.6, DECK_Y + 1.2], ['forecastle, at the ladder\'s head', 6.4, -30.7, DECK_Y + 1.2], ['forecastle ladder, foot', 6.4, -28.3, DECK_Y],
  ['through the port', 5, -9.3, DECK_Y], ['gangway head', 3, -9.3, DECK_Y], ['gangway foot', 3, -2, 0], ['quay, by the plank\'s foot', 3, 0.4, 0],
].map(Object.freeze));
/**
 * Walks `sim`'s warden to (x, z) with the game's own step (stepSim and its idle input are passed in: this file holds no
 * rule), holding forward and facing the mark. Returns the track: every tenth frame's { x, z, y }, and the last.
 */
export function walkTo(sim, stepSim, idle, x, z, maxFrames = 1500) {
  const pl = sim.player; const track = [];
  const wrap = (a) => { let v = a; while (v > Math.PI) v -= 2 * Math.PI; while (v < -Math.PI) v += 2 * Math.PI; return v; };
  for (let i = 0; i < maxFrames; i++) {
    const dx = x - pl.x; const dz = z - pl.z; if (Math.hypot(dx, dz) < 0.12) break;
    stepSim(sim, { ...idle, lookDX: wrap(pl.yaw - Math.atan2(-dx, -dz)), moveZ: 1 }, 1 / 60);
    if (i % 10 === 9) track.push({ x: pl.x, z: pl.z, y: pl.y, yaw: pl.yaw });
  }
  track.push({ x: pl.x, z: pl.z, y: pl.y, yaw: pl.yaw });
  return track;
}

// ---- sea-3 wave 1: the bar, the light seats, the lamp heads, fog by zone (02-design.md, Data) ---------------------

/**
 * The hi-fi bar as frozen data (R24 to R29; 02-design.md, Data). The brief's numbers are exact (4500, 1500, 7, 3,
 * 4.5, 12, 400); `iron`, `light.litToShadow`, `tris` and `zoneDraws` are the design's own starting values.
 * `light.halo` (security A6): every lamp head's one additive halo, a constant opacity at or under the 0.34 wash cap.
 */
export const BAR = Object.freeze({
  figure: Object.freeze({ trisDesktop: 4500, trisPhone: 1500, draws: 7, sailorDraws: 3 }),
  creature: Object.freeze({ plates: Object.freeze({ desktop: 21, phone: 13 }), minPlates: 10, brassCatch: 0.12 }),
  iron: Object.freeze({ trisDesktop: 400, trisPhone: 150, draws: 2, headPx: 4, silhouette: 3.0 }),
  light: Object.freeze({ litToShadow: 1.6, halo: Object.freeze({ opacity: 0.3, size: 0.5 }) }),
  barrel: Object.freeze({ contrast: 4.5, headLiftGoal: 0.15 }),
  plateLabelPx: 12,
  mapsMs: 400,
  tris: Object.freeze({ desktop: 220000, phone: 90000 }),
  // the owner's decision, 2026-11-29 (the wave-3 fix round): the quay alone may draw more ("everything is running smoothly and loading quickly"); every other zone keeps `tris`
  trisZone: Object.freeze({ quay: Object.freeze({ desktop: 300000, phone: 120000 }) }),
  flatShareMax: 0.25,
  zoneDraws: Object.freeze({ quay: 150, 'wharf-street': 110, tavern: 80, 'under-pier': 100, deck: 130, 'yard-breach': 250 }),
});

/** A zone's own triangle cap on a tier ('desktop' or 'phone'): BAR.trisZone's override if the zone has one, else BAR.tris. Every reader of the cap goes through this. */
export function triCap(zone, tier) {
  const z = BAR.trisZone[zone];
  return (z && z[tier]) || BAR.tris[tier];
}

/**
 * The knot board fix round (KB1a; the owner: "Move the existing quay lantern so its light falls on the board and sign, and
 * make the sign bigger, so both read from where you arrive (no new light)"). The quay's third seat, the chandler's lantern,
 * stood on a post by his sill at (-14, 8), behind the knot board's plane (x -13.34), so none of it fell on the board's face.
 * The same lantern, light and strength (1.2, range 6, amber) now hangs on an iron arm off a timber standard that rises
 * behind the board at its right-hand end (`postX`, in the stand's own footprint, so it needs no collider and no warden walks
 * through it), 0.9 m before the board's face and `y` up (its foot 2.28 m over the setts): 1.2 m from the board's middle and
 * 4.2 m from the sign's, both facing it. `top` is the arm's height (the chain hangs from it to the lantern).
 */
// Fix round 2 (F2a, the owner: "the lamp visibly lighting the board"; the critic: "drop the lantern to about 0.5 m over the
// board"): the same lantern, light, strength, range and colour, moved to hang over the board's middle (z 4, it was 4.35)
// on a shorter arm, 0.55 m before its face (it was 0.9) with its foot 0.25 m over the board's top (2.08 m since the board
// grew). Its standard now rises behind the board's middle, still inside the stand's footprint. The knot board's own
// material carries the lamp's baked warm pool round this point (knotboard.js KNOT_BOARD.glow); no light is added.
export const CHANDLER_LAMP = Object.freeze({ x: -12.79, y: 2.5, z: 4.0, postX: -13.9, top: 2.85 });
const AMB = 0xe8a040; const ARC = 0xcfe9ff; const DAWN = 0xc9d2d2; // (DAWN: the fog's grey a little lifted, the light through a window)
/**
 * The pool's seats by zone, moved out of dock.js (sea-2 values): [x, y, z, intensity (times pi), range, colour].
 * One move, 0.3 m (02-design.md, Light by zone: "never by more than 0.3 m"): the tavern hearth's seat comes down
 * from 1.3 to 1.0 m so the fire it stands for is its head. No intensity changes.
 * The critic fix round (K5; the owner's T1b, 2026-11-29: "move the tavern hearth against a wall"): the hearth's seat
 * moves with its hearth, from (-24, 1.0, -1) in mid-room to (-27.25, 0.9, 0.8), in the mouth of the fireplace on the
 * west wall (dockmap.js TAVERN_HEARTH). The same light at the same strength, range and colour; no light is added.
 */
export const LIGHT_SEATS = Object.freeze({
  quay: Object.freeze([[PLACES.tavernDoor.x, 2.8, PLACES.tavernDoor.z - 0.3, 1.4, 7, AMB], [0, 3.2, -18, 1.5, 9, AMB], [CHANDLER_LAMP.x, CHANDLER_LAMP.y, CHANDLER_LAMP.z, 1.2, 6, AMB], [0, 2.7, 10, 1.3, 8, AMB], [6, 3.0, -2, 0.9, 7, AMB]].map(Object.freeze)), // sea-3 W3a: the quay's post lantern hangs 0.3 m lower (3.0 to 2.7 m), so its pool reaches the setts; no intensity changes
  tavern: Object.freeze([[-27.25, 0.9, 0.8, 1.3, 6, AMB], [PLACES.layTicketSpike.x, 2.0, PLACES.layTicketSpike.z, 1.1, 6, AMB], [-18, 2.0, 5, 0.9, 5, AMB], [PLACES.tavernDoor.x, 2.8, PLACES.tavernDoor.z - 0.3, 1.0, 6, AMB], [-22, 2.4, -3, 0.8, 5, AMB]].map(Object.freeze)),
  underPier: Object.freeze([[-1, -0.8, -18, 0.6, 6, AMB], [0, -1.4, -8, 0.5, 6, AMB], [0, -1.4, -28, 0.5, 6, AMB], [-2, -1.0, -14, 0.4, 5, AMB], [2, -1.0, -22, 0.4, 5, AMB]].map(Object.freeze)),
  // The captain's cabin (the dock round; the owner, 2026-11-30: "make it light by allowing light thru the windows, enough to
  // see the cabin well"). No light is made for it: the pool's own five are re-seated here while the warden is below, as in
  // every zone. Seats 0 and 2 stand just inside the stern lights, port and starboard, and seat 3 inside the doors' glass:
  // the dawn's cool grey through the panes (DAWN). Seat 1 is the binnacle's light, come below to the hung oil lamp (warm).
  // Seat 4 is the same grey, low, on the port side by the bed, where the windows' light would have bounced.
  // The follow-up (DP2a): the window light itself is the pool's one spot now (SPOT_SEATS.cabin below); seats 0 and 2 are its soft
  // spill at the outer stern lights, where the spot's cone does not reach (1.2 each; they were the room's whole window light at 1.5).
  cabin: Object.freeze([[CABIN.rect.minX + 2.0, DECK_Y + 1.45, CABIN.rect.maxZ - 0.45, 1.2, 8, DAWN], [9.0, DECK_Y + 1.85, -3.7, 0.7, 5, AMB], [CABIN.rect.maxX - 2.0, DECK_Y + 1.45, CABIN.rect.maxZ - 0.45, 1.2, 8, DAWN], [6.4, DECK_Y + 1.7, -3.6, 1.0, 7, DAWN], [10.7, DECK_Y + 1.7, CABIN.rect.minZ + 1.0, 1.0, 9, DAWN]].map(Object.freeze)), // (DP2a) seats 3 and 4 are the window light come back, port amidships and starboard forward: what lights the faces turned from the windows. Neither stands over R27's shaded floor in the port forward quarter (one there read 0.8). (Seat 3 was 0.6 at the doors; seat 4 was 0.5 by the bed.)
  deck: Object.freeze([[PLACES.tryworks.x, DECK_Y + 1.3, PLACES.tryworks.z, 1.2, 12, AMB], [PLACES.tiller.x, POOP_Y + 1.1, PLACES.tiller.z, 0.5, 6, ARC], [PLACES.mast.x + 0.55, DECK_Y + 3, PLACES.mast.z, 1.0, 9, AMB], [PLACES.gangwayLamp.x, 4.4, PLACES.gangwayLamp.z, 1.0, 7, AMB], [13.45, DECK_Y + 1.5, -27, 0.8, 8, AMB]].map(Object.freeze)),
});
/** The sea-2 intensity of every seat (the reduced-flash table's ceiling: no seat may rise above it). */
export const SHIPPED_SEAT_I = Object.freeze({ quay: Object.freeze([1.4, 1.5, 1.2, 1.3, 0.9]), tavern: Object.freeze([1.3, 1.1, 0.9, 1.0, 0.8]), underPier: Object.freeze([0.6, 0.5, 0.5, 0.4, 0.4]), deck: Object.freeze([1.2, 0.5, 1.0, 1.0, 0.8]), cabin: Object.freeze([1.2, 0.7, 1.2, 1.0, 1.0]) });

/**
 * Which seats stand for a flame (R27). The two under-pier fills on the stage's centre line (z -8 and -28) are spill
 * from the pier lamps above, not a flame: a lantern there would hang at chest height in the walk. The binnacle's
 * cold lamp is arc white, not amber.
 */
/**
 * The pool's one spot light, by zone (the follow-up, DP2a; the owner, 2026-11-30: "add internal lighting to the cabin make it
 * light by allowing light thru the windows, enough to see the cabin well"). The dock has exactly one SpotLight (dock.js:
 * the stern lantern's on the quay). In the captain's cabin, and only there, that same light is the window light: it is
 * re-seated just inside the middle of the stern lights, aimed forward and down into the room, the dawn's cool grey,
 * wide and soft-edged. Everywhere else it is where it has always been ('home'). No light is made and none is switched on
 * or off, so the scene's light counts are the same in every zone (5 points, 1 spot) and no material is recompiled.
 * A seat: at [x, y, z], to [x, y, z] (its target), strength (times pi), range (m), cone half-angle (rad), penumbra, decay, colour.
 * `decay` is the light's fall-off exponent: 2 for the lamp at home; 1 in the cabin, because a window is a broad source and its
 * light does not die away as a flame's does (at 2 the desk under the lights burned out before the doors, 6.8 m away, were lit;
 * at 0.5 the far floor was as bright as the window seat and R27 fell to 1.39). Its pool falls 3.3 m in, by the desk and globe.
 * It cross-fades with the five points (RESEAT_S through reseatGainAt). `breathe`: it follows the atmosphere's one slow
 * envelope (lightFactors().fog: it only ever falls, by the envelope's amplitude at most; the amplitude is the
 * atmosphere's own, halved under reduced flash). It casts the pool's one shadow on the same rule as at home.
 */
export const SPOT_SEATS = Object.freeze({
  home: Object.freeze({ at: Object.freeze([PLACES.sternLantern.x, 3.4, PLACES.sternLantern.z]), to: Object.freeze([PLACES.sternLantern.x, 0, PLACES.sternLantern.z]), strength: 1.6, range: 9, angle: 0.9, penumbra: 0.5, decay: 2, colour: AMB, breathe: false }),
  cabin: Object.freeze({ at: Object.freeze([9, DECK_Y + 1.62, CABIN.rect.maxZ - 0.12]), to: Object.freeze([9, DECK_Y, CABIN.rect.maxZ - 3.3]), strength: 4.5, range: 13, angle: 1.2, penumbra: 0.85, decay: 1, colour: DAWN, breathe: true }),
});
/** The spot's seat for a zone: the cabin's in the cabin, home everywhere else. */
export function spotSeatOf(zone) { return zone === 'cabin' ? SPOT_SEATS.cabin : SPOT_SEATS.home; }
/**
 * Which zone's lights to seat (the follow-up, DP2a, the Opus hand-off). The zone itself, except at the captain's cabin's open doors:
 * standing on the main deck in the doors' approach (the doorway's width and 0.5 m more each side, up to 1.4 m forward of the
 * bulkhead, at the main deck's level) with the doors open, the warden is looking into the room, so the room's light is seated:
 * the window light and its spill, as inside. With the doors shut, or stepped back, or up on the poop, it is the zone's own.
 */
export const CABIN_THRESHOLD = Object.freeze({ minX: CABIN_DOOR.rect.minX - 0.5, maxX: CABIN_DOOR.rect.maxX + 0.5, minZ: CABIN.rect.minZ - 1.5, maxZ: CABIN.rect.minZ, maxY: DECK_Y + 1.0 });
export function lightKeyAt(zone, x, z, y, doorAngle) {
  const T = CABIN_THRESHOLD;
  if (zone === 'deck' && doorAngle > 0.02 && x >= T.minX && x <= T.maxX && z >= T.minZ && z <= T.maxZ && y <= T.maxY) return 'cabin';
  return zone;
}

export const FLAME_SEATS = Object.freeze({ quay: [0, 1, 2, 3, 4], tavern: [0, 1, 2, 3, 4], underPier: [0, 3, 4], deck: [0, 2, 3, 4], cabin: [1] }); // (the cabin's one flame is its hung lamp; its other four seats are window light)

/**
 * The drawn lantern heads (R27; security A6): one per amber flame seat, within 0.3 m of it. `by` names the file
 * that draws the head (dock.js draws its own; the tavern's two hung lamps and hearth, and the ship's three lamps,
 * are drawn by tavern.js and pequod.js as shipped). `post` [x, z, top] stands a post; `arm` [x, y, z] runs a
 * bracket from that point to above the head; `chain` the top of a chain down to it. Every head carries one halo.
 */
export const LAMP_HEADS = Object.freeze([
  { zone: 'quay', seat: 0, kind: 'bracket', by: 'dock', at: [-15.9, 2.8, 1.7], arm: [-16.0, 3.1, 1.7] },
  { zone: 'quay', seat: 1, kind: 'hung', by: 'dock', at: [0, 3.2, -18], post: [2.2, -18, 3.75], arm: [2.2, 3.7, -18], chain: 3.7 },
  { zone: 'quay', seat: 2, kind: 'post', by: 'dock', at: [CHANDLER_LAMP.x, CHANDLER_LAMP.y, CHANDLER_LAMP.z], post: [CHANDLER_LAMP.postX, CHANDLER_LAMP.z, CHANDLER_LAMP.top + 0.05], arm: [CHANDLER_LAMP.postX, CHANDLER_LAMP.top, CHANDLER_LAMP.z], chain: CHANDLER_LAMP.top }, // KB1a: the chandler's lantern, moved from his sill (-14, 8) to the knot board's standard (CHANDLER_LAMP)
  { zone: 'quay', seat: 3, kind: 'post', by: 'dock', at: [0, 2.7, 10], post: [1.2, 10, 3.45], arm: [1.2, 3.4, 10], chain: 3.4 },
  { zone: 'quay', seat: 4, kind: 'bracket', by: 'dock', at: [5.8, 3.0, -2], arm: [6.0, 3.3, -2] },
  { zone: 'quay', seat: 'spot', kind: 'post', by: 'dock', at: [5, 3.4, 1], post: [6.2, 1.6, 3.85], arm: [6.2, 3.8, 1.6], chain: 3.8 },
  { zone: 'tavern', seat: 0, kind: 'hearth', by: 'dock', at: [-27.45, 0.7, 0.8] }, // K5: the fire in the west wall's fireplace (it was [-24.2, 0.95, -1], on the mid-room plinth)
  { zone: 'tavern', seat: 1, kind: 'hung', by: 'tavern', at: [PLACES.layTicketSpike.x, 2.0, PLACES.layTicketSpike.z] },
  { zone: 'tavern', seat: 2, kind: 'hung', by: 'tavern', at: [-18, 2.0, 5] },
  { zone: 'tavern', seat: 3, kind: 'bracket', by: 'dock', at: [-15.9, 2.8, 1.7], same: 'quay:0' },
  { zone: 'tavern', seat: 4, kind: 'hung', by: 'dock', at: [-22, 2.4, -3], chain: 3.2 },
  { zone: 'underPier', seat: 0, kind: 'hung', by: 'dock', at: [-1, -1.05, -18], chain: -0.06 }, // the follow-up (DP4a iii): hung on its chain from the pier's planking over the landing (it stood on a post on the old boat's thwart, and floated when the boat left)
  { zone: 'underPier', seat: 3, kind: 'bracket', by: 'dock', at: [-2.3, -1.0, -14], arm: [-2.62, -0.75, -14] },
  { zone: 'underPier', seat: 4, kind: 'bracket', by: 'dock', at: [2.3, -1.0, -22], arm: [2.62, -0.75, -22] },
  { zone: 'cabin', seat: 1, kind: 'hung', by: 'cabin', at: [9.0, DECK_Y + 1.85, -3.7] }, // the captain's hung oil lamp (cabin.js CABIN_LAMP)
  { zone: 'deck', seat: 0, kind: 'fire', by: 'pequod', at: [PLACES.tryworks.x, DECK_Y + 1.0, PLACES.tryworks.z] },
  { zone: 'deck', seat: 2, kind: 'hung', by: 'pequod', at: [PLACES.mast.x + 0.55, DECK_Y + 3, PLACES.mast.z] },
  { zone: 'deck', seat: 3, kind: 'post', by: 'pequod', at: [PLACES.gangwayLamp.x, 4.4, PLACES.gangwayLamp.z] },
  { zone: 'deck', seat: 4, kind: 'bracket', by: 'pequod', at: [13.45, DECK_Y + 1.5, -27] },
].map((h) => Object.freeze({ ...h, at: Object.freeze(h.at) })));

/** The tavern fire's flame seats (K5): each [dx, dz] from the hearth head's place, along the firebox. dock.js stands a flame at each; tavern.js's ember bed glows only under them. */
export const EMBER_SEATS = Object.freeze([[0, -0.06], [0.05, 0.2], [-0.04, -0.3], [0.02, 0.4]].map(Object.freeze)); // four, as the old hearth had: the lamp heads' glass is one draw the deck's view also counts, so it may not grow

/** The fog density factor by zone (02-design.md, Light by zone): the logic's density times this, colour held. */
const FOG_K = Object.freeze({ quay: 1.0, 'wharf-street': 1.0, pier: 1.0, deck: 1.0, tavern: 0.5, underPier: 0.85, 'under-pier': 0.85, cabin: 0.3 });
export function zoneFogK(zone) {
  return Object.prototype.hasOwnProperty.call(FOG_K, zone) ? FOG_K[zone] : 1.0;
}
/**
 * The hemisphere fill's factor by zone (R27: lit surfaces visibly different from the shadowed ones): only ever at or
 * under the shipped fill (1.0), eased with the lights. Indoors and under the pier the sky's fill falls away so the
 * lamps carry the light; the quay and pier a little ("the lanterns, not the sky, carry the light", sea-1 B1); the deck,
 * signed on at dawn, as shipped.
 */
const FILL_K = Object.freeze({ quay: 0.32, 'wharf-street': 0.32, pier: 0.6, deck: 1.0, tavern: 0.45, underPier: 0.4, 'under-pier': 0.4, cabin: 0.9 });
export function zoneFillK(zone) {
  return Object.prototype.hasOwnProperty.call(FILL_K, zone) ? FILL_K[zone] : 1.0;
}

/**
 * sea-3 W3a: the zone the engine lights and fogs for. The logic's zoneAt reads x and z only, so the stage under the
 * pier answered 'pier' and the under-pier seats, fog factor and fill never applied there. The engine asks the logic's
 * own floorZoneAt with the warden's feet height: below the pier's planking it is 'underPier'; everywhere else it is
 * zoneAt's answer, unchanged. No rule moves (R2): this picks lights and fog only.
 */
export function dockZoneAt(x, z, y = 0) {
  const f = floorZoneAt(x, z, Number.isFinite(y) ? y : 0);
  if (f && f.under === 'cabin') return 'cabin'; // the dock round: under the poop, in the captain's cabin (the logic's own answer for feet at that height)
  return f && f.under === 'underPier' ? 'underPier' : zoneAt(x, z);
}

/** The fog factor `t` seconds into a zone change from `from` to `to`: the lights' own 0.4 s cross-fade, never a step. */
export function fogKAt(from, to, t) {
  return from + (to - from) * reseatGainAt(t);
}

/**
 * R27's lit-against-shadowed read: per stills zone, a lit patch (inside a lamp's pool) and a shadowed one (in the same
 * view, about as far from the eye so the fog takes both alike, away from every seat), as world boxes
 * [x0, x1, y0, y1, z0, z1] (a flat patch has y0 = y1; a wall face has x0 = x1). The pass projects them.
 */
export const LIT_READ = Object.freeze({
  quay: Object.freeze({ lit: Object.freeze([-0.6, 0.6, 0, 0, 9.4, 10.6]), shade: Object.freeze([-5.2, -4.2, 0, 0, 9.2, 10.2]) }), // sea-3 W3a: the wave-1 shade patch (x -4 to -3, z 11 to 12) stood 4.9 m from the lamp, inside its pool; this one is on the same cut setts (the walk line to the tavern door), as far from the eye, 5.6 m from the lamp, clear of the HUD's plates at 667x320
  'wharf-street': Object.freeze({ lit: Object.freeze([-16.0, -14.4, 0, 0, 0.8, 2.6]), shade: Object.freeze([-12.0, -11.0, 0, 0, 4.5, 5.5]) }), // sea-3 W3a: the wave-1 shade patch fell under the HUD's health plate at 667x320 and read the plate, not the ground
  tavern: Object.freeze({ lit: Object.freeze([-26.2, -25.6, 0, 0, 0.3, 1.3]), shade: Object.freeze([-24.4, -23.8, 0, 0, 2.0, 2.6]) }), // K5: the lit patch moved with the hearth (it was x -23.0 to -22.4, z -1.5 to -0.5): the boards 1.0 to 1.6 m before the fire, as before
  // the captain's cabin: the window seat's cushion under the stern lights against the floor in the forward port quarter
  cabin: Object.freeze({ lit: Object.freeze([7.2, 10.8, DECK_Y + 0.525, DECK_Y + 0.525, -1.2, -0.8]), shade: Object.freeze([6.6, 7.8, DECK_Y + 0.01, DECK_Y + 0.01, -6.9, -6.0]) }),
  'under-pier': Object.freeze({ lit: Object.freeze([-2.2, -1.6, -2.4, -2.4, -14.3, -13.7]), shade: Object.freeze([1.6, 2.2, -2.4, -2.4, -14.3, -13.7]) }),
  // the ship round: the bulwarks are an open rail now and the gangway boards through a port in the west rail, its lamp on a post
  // just forward of the port. The lit patch is the deck's own boards under that lamp; the shadowed one is the same boards on the
  // east side under the poop's break, past every pool's reach and about as far from the eye.
  deck: Object.freeze({ lit: Object.freeze([4.3, 5.3, DECK_Y, DECK_Y, -11.1, -10.1]), shade: Object.freeze([12.7, 13.6, DECK_Y, DECK_Y, -8.9, -8.0]) }),
  // the knot board round (the owner, 2026-11-30: "it is hard to see them"): the knot board's face, its knots and pegs and names (engine/knotboard.js
  // KNOT_BOARD), against the stand's own quay face under it in the same view, about as far from the eye; seen from 3 m before it on the quay
  'knot-board': Object.freeze({ lit: Object.freeze([-13.33, -13.33, 1.34, 1.7, 3.2, 4.8]), shade: Object.freeze([-13.4, -13.4, 0.25, 0.7, 3.65, 4.35]) }),
});

/** The quay's walkable lines (spawn to the pier, to the tavern door, to the gangway foot; the door to the chandler; the quay's edge): the setts are cut within the tier's band of these ([[x, z], [x, z]] segments). */
export const WALK_LINES = Object.freeze([
  [[PLACES.spawn.x, PLACES.spawn.z], [0, -1.6]],
  [[PLACES.spawn.x, PLACES.spawn.z], [PLACES.tavernDoor.x + 0.4, PLACES.tavernDoor.z]],
  [[PLACES.spawn.x, PLACES.spawn.z], [PLACES.sternLantern.x - 0.6, PLACES.sternLantern.z + 0.6]],
  [[PLACES.tavernDoor.x + 0.4, PLACES.tavernDoor.z], [PLACES.chandlerWindow.x, PLACES.chandlerWindow.z - 1]],
  [[-15.6, -1.4], [3.8, -1.4]],
].map((s) => Object.freeze(s.map(Object.freeze))));

// ---- sea-3 wave 3, the owner's W2a (the wharf-street building fronts design note): the Spouter-Inn's fronts ------
// The plain brown block on the quay is one building, the Spouter-Inn (dockmap.js walls, x -28.4 to -16, z -6.4 to 8,
// 3.2 m high). Its three outward faces are dressed as an 1850s New Bedford waterfront house of trade: brick, two and
// a half storeys, gable-ended, "one side palsied as it were". Everything here is drawn only: the colliders stay 3.2 m,
// nothing below 2.2 m stands more than 0.10 m out from a wall, nothing above it more than 0.35 m.

/** The inn's drawn block and its limits (owner call V2a: at most 10,000 desktop and 5,000 phone triangles, 2 new draws). */
export const INN = Object.freeze({
  x0: -28.4, x1: -16, z0: -6.4, z1: 8, wallH: 3.2, eavesY: 6.2, ridgeY: 8.6, ridgeZ: 0.8, leanDeg: 1.5, sag: 0.06, overhang: 0.25,
  low: 2.2, lowProud: 0.10, highProud: 0.35, trisDesktop: 10000, trisPhone: 5000, newDraws: 2, litEmissive: 1.2,
});

/**
 * Every piece of the fronts as plain data. `face` is east (the quay frontage), north, south or roof; `a` is the
 * piece's middle along the face in world metres (z on the east face, x on the others); `proud` is how far its
 * outermost part stands from the wall; `tris` is what it costs (the kit's own counts: a chamfered piece 32, a slab 12,
 * a moulding four triangles a profile point a run, a lapped course 8 a run). The phone tier drops the muntins, the
 * rake bead, the shutters' boards (flat panels) and the chimney pots.
 */
export function innFrontPlan(phone = false) {
  const P = [];
  const win = (face, a, y0, lit = false) => P.push({ face, kind: 'window', a, y0, w: 0.9, h: 1.5, lit, proud: 0.09, tris: 80 + 2 + (phone ? 0 : 60) + 64 });
  const shut = (face, a) => P.push({ face, kind: 'shutter', a, y0: 1.0, w: 0.9, h: 1.15, proud: 0.09, tris: 80 + (phone ? 24 : 240) + 32 });
  // the quay face: three upper windows (the middle one lit), a four-light transom over the tavern door, the chandler's door and shop window
  win('east', -3.6, 4.0); win('east', 0.8, 4.0, true); win('east', 5.2, 4.0);
  P.push({ face: 'east', kind: 'transom', a: 2.0, y0: 2.5, w: 2.4, h: 0.5, proud: 0.05, tris: 80 + 2 + (phone ? 0 : 36) });
  P.push({ face: 'east', kind: 'door', a: 5.8, y0: 0, w: 0.8, h: 2.0, proud: 0.045, tris: (phone ? 12 : 96) + 84 });
  P.push({ face: 'east', kind: 'shop', a: 7.25, y0: 1.2, w: 1.2, h: 1.05, proud: 0.07, tris: 80 + 2 + (phone ? 0 : 60) + 32 + 12 });
  // the north and south faces: two dark upper windows each, two shuttered ground windows each
  for (const face of ['north', 'south']) { win(face, -25, 4.0); win(face, -19.4, 4.0); shut(face, -25); shut(face, -19.4); }
  for (const face of ['east', 'north', 'south']) P.push({ face, kind: 'string', y0: INN.wallH - 0.06, h: 0.12, proud: 0.05, tris: 32 });
  P.push({ face: 'roof', kind: 'walls', proud: 0.14, tris: 10 }); // the upper storey's three faces and both gables; the east gable leans 1.5 degrees to the quay
  for (const face of ['north', 'south']) P.push({ face, kind: 'cornice', y0: INN.eavesY - 0.2, proud: 0.14, tris: 36 });
  if (!phone) P.push({ face: 'east', kind: 'rake', y0: INN.eavesY, proud: 0.3, tris: 56 });
  P.push({ face: 'east', kind: 'barge', y0: INN.eavesY, proud: 0.33, tris: 64 });
  const courses = phone ? 7 : 16;
  P.push({ face: 'roof', kind: 'slates', courses, proud: INN.overhang, tris: courses * 8 * 4 });
  P.push({ face: 'roof', kind: 'ridge', proud: 0, tris: 64 });
  P.push({ face: 'roof', kind: 'chimney', x: -27.85, proud: 0, tris: 12 + 32 + (phone ? 0 : 96) }); // K5: on the ridge at the west gable, over the fireplace's breast (it stood at x -24.2, over the old mid-room hearth)
  const count = (kind, face) => P.filter((p) => p.kind === kind && p.face === face).length;
  return Object.freeze({
    items: Object.freeze(P.map(Object.freeze)),
    windows: Object.freeze({ east: count('window', 'east') + 1, north: count('window', 'north') + count('shutter', 'north'), south: count('window', 'south') + count('shutter', 'south') }), // the east face's count takes the shop window
    doors: Object.freeze({ east: 2, north: 0, south: 0 }), // the tavern door (wave 1's surround, now with a transom) and the chandler's
    roofRidgeY: INN.ridgeY, tris: P.reduce((n, p) => n + p.tris, 0), draws: INN.newDraws,
  });
}

// ---- sea-3, the atmosphere round (sea3-atmosphere-design-note.md: billowing morning fog, a sky with texture, a light that
// breathes, gulls far off, far versions hidden by the fog). Pure numbers and steps; atmosphere.js, distance.js, dock.js
// and pequod.js read them. Nothing here reads a clock: every step takes its dt, and every random number is seeded. ----

/**
 * The round's numbers as frozen data.
 * light: one slow "break" envelope moves the sky dome, the fog colour's value and the hemisphere fill together. Its
 *   amplitude is 0.12 (0.06 with reduced flash) and one full period (bright to bright) is drawn from 25 to 60 s (40 to
 *   80 s with reduced flash); `ampEase` is how fast the amplitude itself may move when the setting changes (per second).
 * fogNoise: the shader fog's density varies by `amp` around the shipped density, as the product of two slow crossing
 *   waves (k in rad/m, w in rad/s): banks about 48 m apart drifting at 0.5 to 0.7 m/s. It is a thing of the distance:
 *   nothing within `near` metres of the eye varies, and the full amount is reached at `far` (fogNoiseShare).
 * sheets: the fog sheets (the tier's fogSheets) drift at 0.15 to 0.3 m/s (the shipped fogSheets motion row).
 * ground: the ground fog lies from the waterline to about 2 m up and drifts at 0.2 m/s; its layers by tier.
 * birds: gulls, one to three at a time, real size, 12 to 20 m off over the water, 2.1 to 3.8 m/s, a flight every 20 to 50 s, wings at 2 to 3 Hz.
 * lod: where the far versions take over, as [start, end] of the cross-fade band in metres from the eye at arrival fog
 *   (density `fogRef`), by object and tier; the band moves out as the fog thins (lodScale). The band is a latch
 *   (lodLatch) and the fade itself takes `fadeMinS` seconds. `cuts` are where the ship is cut along z into its aft, mid and fore sections.
 */
export const ATMO = Object.freeze({
  light: Object.freeze({ amp: 0.12, periodMin: 25, periodMax: 60, reducedAmp: 0.06, reducedPeriodMin: 40, reducedPeriodMax: 80, ampEase: 0.02, swingMin: 0.6 }),
  fogNoise: Object.freeze({ amp: 0.18, near: 10, far: 26, lane: Object.freeze({ x: 1, half: 4, soft: 6, z0: -30, z1: -36 }), waves: Object.freeze([Object.freeze({ kx: 0.11, kz: 0.07, w: 0.09 }), Object.freeze({ kx: -0.06, kz: 0.12, w: 0.065 })]) }),
  sheets: Object.freeze({ speedMin: 0.15, speedMax: 0.3, alpha: 0.26, span: 26 }),
  ground: Object.freeze({ top: 2.0, speed: 0.2, layers: Object.freeze({ desktop: Object.freeze([0.12, 0.65, 1.3]), phone: Object.freeze([0.15, 0.9]) }), alpha: Object.freeze([0.3, 0.2, 0.11]) }),
  sky: Object.freeze({ contrast: 0.3, sunLift: 0.18, sunAzDeg: 112, drift: 0.004, radius: 150 }),
  // The owner's call A3b (the ship round): real-size gulls with a proper gull shape, closer in, over the water only. A herring gull:
  // 1.4 m across the wings and 0.6 m long, an M-shaped wing bent at the wrist, a white body and underwing that read
  // against the fog (`pale`), a grey back and upper wing when seen from above (`mantle`), dark wingtips, a short tail. 12 to 20 m from the eye at the nearest, 4.5 to 9 m up. The whole of every bird's
  // track lies over water (overWater below): never over the quay, the street, the inn, the pier or the ship. Slower by the ratio of
  // the ranges (the harmonic mean range fell from 26.8 to 15.7 m), so a bird turns through the same angle a second as the shipped
  // flights did: 2.1 to 3.8 m/s where it was 3.6 to 6.5. A crossing is 8 to 12 s. It fades in and out over 2.5 s.
  // A gull crossing in a straight line is seen wing-tip on at its nearest and shows no wing. So each flight wheels: part of a circle
  // 5 to 9 m in radius (`turnMin`, `turnMax`), banked `bank` radians into its turn, which brings the whole wing round to the eye; and the
  // wing itself is cranked (arm up, hand down, wrist forward), so it is an M from ahead, from behind and from below.
  birds: Object.freeze({ max: 3, rangeMin: 12, rangeMax: 20, speedMin: 2.1, speedMax: 3.8, gapMin: 20, gapMax: 50, flapMin: 2, flapMax: 3, fadeS: 2.5, crossMinS: 6, durMin: 8, durMax: 12, heightMin: 4.5, heightMax: 9, scareFadeS: 0.6,
    span: 1.4, length: 0.6, pale: Object.freeze([0.8, 0.82, 0.8]), mantle: Object.freeze([0.2, 0.22, 0.25]), tip: Object.freeze([0.02, 0.02, 0.024]), fogSink: 0.6, bank: 0.4, turnMin: 5, turnMax: 9, margin: 1.0, tries: 1500,
    was: Object.freeze({ rangeMin: 20, rangeMax: 35, speedMin: 3.6, speedMax: 6.5, span: 2.9 }) }),
  lod: Object.freeze({
    fogRef: 0.03, scaleMax: 2.5, fadeMinS: 1.0, cuts: Object.freeze([-10, -21]),
    ship: Object.freeze({ phone: Object.freeze([23, 27]), desktop: Object.freeze([31, 35]) }),
    inn: Object.freeze({ phone: Object.freeze([21.9, 24.9]), desktop: Object.freeze([30, 34]) }),
    // the ship round: the quay's cut setts (and the black joint under them) give way to the flat cobble plane that already lies under
    // them once the eye is this far from the quay's edge: from the forecastle, 28 m off and more, a sett is under two pixels. Fixed: the fog does not move it.
    // post-merge (item 2, the phone's 90k deck cap, not raised): on the phone they give way from 9 m (gone by 11.5; it was 16 to 20). From the
    // main deck's rail the quay's edge is 12 m off; at 844x390 a 0.1 m sett there spans about 3 px, its relief under one.
    setts: Object.freeze({ phone: Object.freeze([9, 11.5]), desktop: Object.freeze([26, 30]) }),
  }),
});

const _ease = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

/** A new light envelope: at rest in the middle, about to swing up. `seed` picks its run of periods. */
export function newLightEnvelope(seed = 20261129) {
  const rng = makeRng(seed >>> 0);
  const L = ATMO.light;
  return { rng, from: 0, to: L.swingMin + (1 - L.swingMin) * rng(), p: 0, period: L.periodMin + (L.periodMax - L.periodMin) * rng(), amp: L.amp, e: 0, value: 0 };
}

/**
 * One step of the envelope. `e` runs between -1 and 1 in eased swings (smoothstep: it starts and ends each swing at
 * rest, so there is never a step); each swing is half of a period drawn for it. `value` is e times the amplitude, so it
 * stays within 0.12 of zero (0.06 with reduced flash). When the setting changes the amplitude moves at `ampEase` a
 * second and the swing in hand is stretched to the reduced setting's shortest period at once. Mutates and returns `s`.
 */
export function lightEnvelopeStep(s, dt, reduced = false) {
  const L = ATMO.light;
  const d = Math.max(0, Math.min(0.25, Number.isFinite(dt) ? dt : 0));
  const want = reduced ? L.reducedAmp : L.amp;
  s.amp += Math.max(-L.ampEase * d, Math.min(L.ampEase * d, want - s.amp));
  const period = reduced ? Math.max(s.period, L.reducedPeriodMin) : s.period;
  s.p += d / (period / 2);
  if (s.p >= 1) {
    s.p -= 1; s.from = s.to;
    s.to = (s.from > 0 ? -1 : 1) * (L.swingMin + (1 - L.swingMin) * s.rng());
    s.period = reduced ? L.reducedPeriodMin + (L.reducedPeriodMax - L.reducedPeriodMin) * s.rng() : L.periodMin + (L.periodMax - L.periodMin) * s.rng();
    if (s.p >= 1) s.p = 0; // a frame cannot be longer than a swing
  }
  s.e = s.from + (s.to - s.from) * _ease(s.p);
  s.value = s.e * s.amp;
  return s;
}

/**
 * What the envelope's value does to each thing it drives, as a factor on today's value. The sky dome moves with it
 * both ways (within the amplitude). The fog colour's value and the hemisphere fill only ever fall: each is today's at
 * the envelope's brightest point and the amplitude under it at the dimmest. Measured: with either of them above
 * today's, the quay's lit-to-shadow read (R27, 1.64 against a gate of 1.6) and the far cask's contrast (R28) fall
 * under their gates; so the break in the fog shows in the sky, and the ground is never brighter than it was.
 * Lamps, halos, lit windows and every reduced-flash row are not in this table: nothing here touches them.
 */
export function lightFactors(value, amp = ATMO.light.amp) {
  const a = Math.max(0, Math.min(ATMO.light.amp, Number.isFinite(amp) ? amp : ATMO.light.amp));
  const v = Math.max(-a, Math.min(a, Number.isFinite(value) ? value : 0));
  return { sky: 1 + v, fog: 1 - (a - v) / 2, fill: 1 - (a - v) / 2 };
}

/** The fog-density factor at a world point (x, z) at time t: 1 plus or minus `amp`, the product of two slow crossing waves. The shader evaluates the same expression. */
export function fogNoiseAt(x, z, t, amp = ATMO.fogNoise.amp) {
  const [a, b] = ATMO.fogNoise.waves;
  return 1 + amp * Math.sin(a.kx * x + a.kz * z + a.w * t) * Math.sin(b.kx * x + b.kz * z - b.w * t);
}
/**
 * The contest's sightline is left at the shipped density: 0 on the water north of the mark within `half` metres of the
 * line from the mark out through the casks (the far cask's contrast, R28, is read against that water), 1 everywhere
 * else, eased over `soft` metres to the side and from z0 to z1 along the pier's end.
 */
export function fogNoiseLane(x, z) { const L = ATMO.fogNoise.lane; return 1 - (1 - _ease((Math.abs(x - L.x) - L.half) / L.soft)) * _ease((L.z0 - z) / (L.z0 - L.z1)); }
/** How much of the variation a fragment d metres from the eye takes: none inside `near`, all of it from `far` on, eased between (the lamp pools at the warden's feet read as they did). */
export function fogNoiseShare(d) { const N = ATMO.fogNoise; return _ease((d - N.near) / (N.far - N.near)); }
/** How fast each of the two waves' banks drift, m/s (the motion table's fog-bank row is their mean). */
export function fogBankSpeeds() { return ATMO.fogNoise.waves.map((q) => q.w / Math.hypot(q.kx, q.kz)); }

/** Exponential-squared fog (three's FogExp2): the share of fog at d metres for a density. */
export function fogShareAt(d, density) { const k = d * density; return 1 - Math.exp(-k * k); }

/** How far the far versions' bands move out as the fog thins: 1 at arrival fog, never under 1, at most scaleMax. */
export function lodScale(density) {
  const L = ATMO.lod;
  if (!(density > 0)) return L.scaleMax;
  return Math.max(1, Math.min(L.scaleMax, L.fogRef / density));
}
/** The cross-fade band [start, end] in metres for 'ship' or 'inn' on a tier ('phone' or 'desktop') at a fog density. */
export function lodBand(kind, tier, density = ATMO.lod.fogRef) {
  const b = (ATMO.lod[kind] || ATMO.lod.ship)[tier === 'phone' ? 'phone' : 'desktop']; const k = lodScale(density);
  return [b[0] * k, b[1] * k];
}
/** Where a fade wants to be at d metres: 0 (the near version alone) to 1 (the far version alone), eased across the band. */
export function lodTarget(d, band) { return _ease((d - band[0]) / (band[1] - band[0])); }
/**
 * Which version a section wants, with the band as a latch: far once the eye is past the band's end, near once it is
 * inside the band's start, and unchanged between the two. So the swap is a cross-fade in time that always runs to its
 * end (lodStep), and nobody standing still inside the band is left looking at a half-made dither.
 */
export function lodLatch(far, d, band) { return d > band[1] ? true : d < band[0] ? false : !!far; }
/** One step of a fade toward its target: never faster than the whole fade in fadeMinS, so a jump of the eye is still a cross-fade and never a pop. */
export function lodStep(k, target, dt) {
  const max = Math.max(0, Number.isFinite(dt) ? dt : 0) / ATMO.lod.fadeMinS;
  return Math.max(0, Math.min(1, k + Math.max(-max, Math.min(max, target - k))));
}
/** Which of the ship's sections a point at z belongs to: 0 aft, 1 mid, 2 fore (ATMO.lod.cuts). */
export function shipSection(z) { let s = 0; for (const c of ATMO.lod.cuts) if (z <= c) s++; return s; }

/** The gap to the next flight of gulls, seconds (20 to 50). */
export function birdGap(rng) { const B = ATMO.birds; return B.gapMin + (B.gapMax - B.gapMin) * rng(); }

/** Everything a gull may not fly over, as [x0, x1, z0, z1]: the quay, the wharf street and all that lies behind them, the inn's block, the pier, and the ship from her taffrail to her bowsprit's end. */
export const GULL_LAND = Object.freeze([[-1000, 1000, -2.4, 1000], [-28.4, -16, -6.4, 8], [-3.4, 3.4, -34.4, -2], [2.4, 14.6, -48, 0.5]].map(Object.freeze)); // everything south of the quay's seaward edge is the town's side: the harbour is to the north
/** True where (x, z) is over open water, at least `margin` metres clear of the quay, the street, the inn, the pier and the ship. */
export function overWater(x, z, margin = 0) { return !GULL_LAND.some((r) => x > r[0] - margin && x < r[1] + margin && z > r[2] - margin && z < r[3] + margin); }

/**
 * One flight of gulls as a pure plan: one to three birds wheeling on one arc, or null where no arc fits. `eye` is
 * where the warden stands (x, z). A gull that crosses in a straight line is seen side-on at its nearest, wing-tip to
 * the eye, and shows no wing at all; a gull that wheels turns its whole shape to the eye as it comes round. So each
 * flight is part of a circle 5 to 9 m in radius, flown at `speed` (2.1 to 3.8 m/s) for `dur` seconds (8 to 12), banked
 * into its turn. Arcs are drawn until one is found that lies over water for every bird from its first moment to its
 * last and passes 12 to 20 m from the eye at its nearest. Each bird has its own place in the flock, wing rate (2 to
 * 3 Hz) and glide rhythm. From deep in the wharf street no water is within 20 m, and no flight sets out.
 */
export function birdFlight(rng, eye = { x: 0, z: -30 }, at = null) {
  const B = ATMO.birds;
  for (let k = 0; k < B.tries; k++) {
    const speed = B.speedMin + (B.speedMax - B.speedMin) * rng();
    const dur = B.durMin + (B.durMax - B.durMin) * rng();
    const rc = B.turnMin + (B.turnMax - B.turnMin) * rng(); // the circle's radius
    const bearing = 2 * Math.PI * rng(); const rho = rc + B.rangeMin + (B.rangeMax - B.rangeMin) * rng(); // the circle's centre, from the eye
    const cx = eye.x + Math.sin(bearing) * rho; const cz = eye.z - Math.cos(bearing) * rho;
    const w = (rng() < 0.5 ? -1 : 1) * speed / rc; const phi0 = 2 * Math.PI * rng();
    if (!overWater(cx, cz, B.margin)) continue; // a quick look first
    const y = B.heightMin + (B.heightMax - B.heightMin) * rng();
    const n = 1 + Math.floor(rng() * B.max * 0.999);
    const birds = [];
    for (let i = 0; i < n; i++) {
      birds.push({ lag: i === 0 ? 0 : 0.8 + 0.8 * rng() + (i - 1) * 0.9, side: i === 0 ? 0 : (i % 2 ? 1 : -1) * (0.7 + 0.7 * rng()), up: i === 0 ? 0 : (rng() - 0.5) * 1.2,
        flapHz: B.flapMin + (B.flapMax - B.flapMin) * rng(), flapS: 1.2 + 1.3 * rng(), glideS: 1.0 + 1.5 * rng(), phase: rng() * 4 });
    }
    const f = { range: 0, speed, dur, y, n, birds, cx, cz, rc, w, phi0, tNear: 0 };
    let ok = true; let near = Infinity; let tNear = 0;
    const N = Math.ceil(dur / 0.1);
    for (let i = 0; i < n && ok; i++) for (let j = 0; j <= N; j++) { const t = (dur * j) / N; const p = birdAt(f, i, t); if (!overWater(p.x, p.z, B.margin)) { ok = false; break; } if (i === 0) { const d = Math.hypot(p.x - eye.x, p.z - eye.z); if (d < near) { near = d; tNear = t; } } }
    if (!ok || near < B.rangeMin || near > B.rangeMax) continue;
    if (Number.isFinite(at) && Math.abs(near - Math.max(B.rangeMin + 1, Math.min(B.rangeMax - 1, at))) > 1) continue; // `at`: the pass's still asks for a flight at a range it can photograph
    f.range = near; f.tNear = tNear;
    return f;
  }
  return null;
}

/** How wide a gull is drawn on screen, in CSS px, d metres off on a screen h px high (the game's 75 degree lens). */
export function birdSpanPx(d, h) { return ATMO.birds.span * (h / 2) / Math.tan((37.5 * Math.PI) / 180) / d; }
/** A gull's angular speed at its nearest, degrees a second. */
export function birdDegPerS(speed, range) { return (speed / range) * 180 / Math.PI; }
/** Where bird `i` of a flight is `t` seconds in: its place, how strongly it shows (it fades in and out over fadeS, inside the fog), and its wing's angle. */
export function birdAt(flight, i, t) {
  const B = ATMO.birds; const b = flight.birds[i];
  const phi = flight.phi0 + flight.w * (t - b.lag); const r = flight.rc + b.side; // each bird on its own ring of the one turn, a little behind the leader
  const x = flight.cx + Math.sin(phi) * r; const z = flight.cz + Math.cos(phi) * r;
  const y = flight.y + b.up + 0.3 * Math.sin(0.5 * t + b.phase);
  const alpha = _ease(t / B.fadeS) * _ease((flight.dur - t) / B.fadeS);
  const turn = flight.w < 0 ? -1 : 1;
  // heading along the arc (three.js rotation.y, the bill toward +z at 0), and banked into the turn: the inside wing down
  return { x, y, z, alpha: t < 0 || t > flight.dur ? 0 : alpha, wing: birdWing(b, t), yaw: Math.atan2(Math.cos(phi) * turn, -Math.sin(phi) * turn), roll: -turn * B.bank };
}

/** The inner wing's angle in a glide (radians above level): with the hand cranked down from the wrist, the M a gull shows. */
export const BIRD_GLIDE = 0.3;
/** A gull's wing angle (radians, up positive) at t: it beats at its own 2 to 3 Hz for a spell, then glides with its wings held a little up, easing between the two over 0.3 s. */
export function birdWing(b, t) {
  const cycle = b.flapS + b.glideS; const u = ((t + b.phase) % cycle + cycle) % cycle;
  const beat = u < b.flapS ? Math.min(1, u / 0.3, (b.flapS - u) / 0.3) : 0;
  return BIRD_GLIDE + beat * (0.62 * Math.sin(2 * Math.PI * b.flapHz * t) - 0.06);
}

/** The seeded source the atmosphere's flights draw from, for a pass or a test that wants its own run of them. */
export function makeAtmoRng(seed = 1) { return makeRng(seed >>> 0); }

/**
 * The hemisphere fill's intensity for a frame, always from the shipped base (never from the frame before, so nothing
 * can compound): the shipped fill, times the zone's factor (at most 1), times the envelope's fill factor (at most 1,
 * at least 1 less the amplitude).
 */
export function hemiFillAt(shipped, zoneK, fill) {
  const f = Math.max(1 - ATMO.light.amp, Math.min(1, Number.isFinite(fill) ? fill : 1));
  return shipped * Math.min(1, zoneK) * f;
}
