// sea-1-dock-art (docs/features/sea-1-dock-art/02-design.md, Components, Interfaces, Decisions):
// the art pass's own numbers as frozen data and pure functions, so tests/dockart.test.js imports
// this directly (no three, no DOM, no built-in random source - the house rule, as keepcues.js and hud.js are
// already importable by node:test). Nothing here writes the sim; the engine reads it.

import { makeRng } from '../logic/rng.js';
import { stairHeight } from '../logic/levels.js';
import { GANGWAY } from '../logic/dockmap.js';

// ---- tier (R1, R2, R3, R5, R9) ---------------------------------------------------------------

/** Architecture > Tier table. Every phone number is at or under its desktop number. */
const TIERS = Object.freeze({
  desktop: Object.freeze({
    name: 'desktop', mapSize: 512, waterVertexMotion: true, waterSegments: 64,
    fogSheets: 8, sprayCards: 24, dustPuffs: 9, figureRings: 'full', shadowMap: 1024, tumblePieces: 12,
  }),
  phone: Object.freeze({
    name: 'phone', mapSize: 256, waterVertexMotion: false, waterSegments: 1,
    fogSheets: 3, sprayCards: 10, dustPuffs: 4, figureRings: 'halved', shadowMap: 512, tumblePieces: 7,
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
  nedWindup: Object.freeze({ label: "Ned's wind-up", target: 0.4, unit: 's', tolerancePct: 15 }),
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
  throwArm: Object.freeze({ label: "Ned's throwing arm", target: 0.25, unit: 's', tolerancePct: 15 }),
  queequegWalk: Object.freeze({ label: "Queequeg's walk", target: 3.2, unit: 'm/s (logic)', exact: true }),
  queequegArm: Object.freeze({ label: "Queequeg's harpoon arm", target: 0.6, unit: 's', tolerancePct: 15 }),
  swellCrest: Object.freeze({ label: 'Swell crest', target: 2.3, unit: 'm/s', tolerancePct: 15 }),
  dustEase: Object.freeze({ label: "Dust's reduced ease-in", target: 0.3, unit: 's', tolerancePct: 15 }),
  lightReseat: Object.freeze({ label: 'Light re-seat cross-fade', target: 0.4, unit: 's', tolerancePct: 15 }),
  sailFall: Object.freeze({ label: 'Each sail falls', target: 1.5, unit: 's', tolerancePct: 15 }),
  coinWarm: Object.freeze({ label: 'The coin warms', target: 0.6, unit: 's', tolerancePct: 15 }),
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
 * murmur, 1 hushed). The murmur is scaled by one minus hush; the fire, clock and sign are always
 * on in the tavern (it is never silent) and are not scaled by hush at all.
 */
export function bedGains(zone, hush = 0) {
  const h = clamp01(Number.isFinite(hush) ? hush : 0);
  const outdoor = OUTDOOR_ZONES.includes(zone);
  return Object.freeze({
    water: zone === 'underPier' ? 0.8 : outdoor ? 0.5 : 0,
    rigging: zone === 'quay' || zone === 'deck' ? 0.35 : 0,
    gulls: outdoor && zone !== 'underPier' ? 0.3 : 0,
    bellBuoy: outdoor ? 0.15 : 0,
    murmur: zone === 'tavern' ? 0.6 * (1 - h) : 0,
    fireClockSign: zone === 'tavern' ? 0.4 : 0,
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
export const CAST_ARM = Object.freeze({ elijahUpS: 0.5, elijahDownS: 0.7, nedWindS: 0.4, nedThrowS: 0.25, nedRecoverS: 0.4 });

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
/** The arm's pitch about the shoulder, radians: rest -0.2, cocked back to -1.4, thrown forward to +1.1. Negative is back. */
export function nedArmAngle(s) {
  const REST = -0.2; const BACK = -1.4; const FWD = 1.1;
  if (s.throwT >= 0) return BACK + _sm(s.throwT / CAST_ARM.nedThrowS) * (FWD - BACK);
  if (s.recT >= 0) return FWD + _sm(s.recT / CAST_ARM.nedRecoverS) * (REST - FWD);
  if (s.windT >= 0) return REST + _sm(s.windT / CAST_ARM.nedWindS) * (BACK - REST);
  if (s.cocked) return BACK;
  return REST;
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

// ---- sea-2 wave 3: the ship's sails and coin, the tavern's heads (pure; pequod.js and tavern.js read these) ----

/** Cast-off, UI direction "Speeds and dwell": the three sails start at 1.0, 2.5 and 4.0 s of the 9 s scene and each takes 1.5 s to fall (course, topsail, topgallant). */
export const SAILS = Object.freeze({ start: Object.freeze([1.0, 2.5, 4.0]), fallS: 1.5, furled: 0.07 });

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
