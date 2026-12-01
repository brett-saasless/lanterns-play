// The dock encounter (cfg.encounter 'dock', docs/features/sea-1-dock/02-design.md): five stages
// (0 arrived, 1 harpoon won, 2 signed on, 3 nailed, 4 cast off), what E is looking at, what E and
// the fire button do, the arrival (journey.js seatCarry over the title kit, since the dock has no
// weapon allow-list of its own that the yard's nameless carbine could ever match - security A2
// is journey.js's own, as the claim trace records), the stowed kit, the water dunk, the hint
// ladder, the two scenes (the scare plays inline, not a status-frozen scene; cast-off does), and
// the end (castOff finishing hands the run to main.js's shipped "won" path, R10). No checkpoints
// (the design's own decision: nothing kills the warden here, and nothing is stored).
// State lives in sim.waves; `under` is derived from position by dockmap.js floorZoneAt (A3, as
// the castle's). Rules for each sub-system live in their own pure files (harpoon, contest,
// proofs, doubloon, mate, dawn); this file seats them, calls them, and turns their results into
// events and sim fields.

import {
  PLACES, CLIPPINGS, KNOT_PEGS, LAY_SPOTS, KNOTS, LAY_TICKETS, inWater, zoneAt, floorZoneAt, SEA_Y,
  TAVERN_LEAF, tavernLeafBoxes, tavernDoorHolds,
  DECK_Y, POOP_ONLY, CABIN_LEAF, cabinLeafBoxes, cabinDoorHolds, nearestOpenWater, POOP_BREAK_Z, POOP_Y, CHANDLER,
} from './dockmap.js';
import { leafAngle } from './solidkit.js';
import { swingStep } from './solidkit.js';
import { DOCK_NOTICE_TEMPLATES, DOCK_KNOT_NAMES, DOCK_LAY_NAMES } from './script.js';
import { createHarpoon, aim as aimHarpoon, throwIron, stepFlight, land as landHarpoon, startHaul, stepHaul } from './harpoon.js';
import { createContest, startContest, barrelAt, nedThrow, wardenThrow, finished as contestFinished, tally } from './contest.js';
import { createProofs, takeKnot, takeLay, takeLog, readClipping, rightness, missing as proofsMissing, allRight } from './proofs.js';
import { createGlass, raise as raiseGlass, lower as lowerGlass, stepCollar, stepHold } from './doubloon.js';
import { createMate, stepMate } from './mate.js';
import { stepDawn } from './dawn.js';
import { createWeapon } from './weapon.js';
import { speak, addEntry } from './journal.js';
import { talkTo, greet, talkState, stepSpeaker } from './talk.js';
import { seatCarry } from './journey.js';
import { UNDER_PIER, LOG_BOAT, SCARE_KEEP_OUT, SCARE_SEA, scareSeenFrom } from './dockmap.js'; // sea-3 log-nautilus: the landing's floor, the log's boat, the reveal's open water

const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
const DOCK_SPEAK_REACH = 7;
const PELEG_UP_CLEAR = 1.0; // how far forward of the poop's break the warden must stand on the main deck to speak up to Peleg
const PELEG_HEAD = 1.5; // Peleg's face over the poop's deck
const PELEG_UP_CONE = 0.9; // the cosine of the half-angle (26 degrees) the warden's look must fall within to speak up to him from the main deck
const CHANDLER_REACH = 4; // the knot board round: metres within which the ship chandler is spoken to (from the quay alone)
const CHANDLER_CONE = 0.94; // ...and the cosine of the half-angle (20 degrees) the warden's look must fall within
const MARK_RADIUS = 3; // metres of the contest mark the warden must stand within to throw its iron
// Below this, a thrown iron that struck nothing has gone into the sea (a miss): 0.22 m under the sea's surface, as it
// was under the old surface (-0.3 under a sea at -0.08). The dock round: the sea lies at SEA_Y, 3.05 m below the dock.
const WATER_Y = SEA_Y - 0.22;
const GROUND_Y = -0.3; // ...and over the quay, the pier, the inn or the ship it has struck the ground where it always did
/**
 * sea-3 log-nautilus (the owner, 2026-11-30: "i got the log, but it did not register"): whether an iron that struck nothing
 * has come down this frame, from height fromY a frame ago to p now, on the real surface under it at its height. The pier's
 * planking (GROUND_Y) only when it comes down onto it from above; an iron below the planking (thrown from the landing under
 * the pier) goes on to the landing's floor (UNDER_PIER.floor) over the landing, or the sea beyond it, and strikes the
 * planking's underside if it rises into it, or the quay's face, the inn or the hull if it flies into them below their tops.
 * (The plan's zone stood for the ground at every height, so an iron thrown from the landing's eye, 0.65 m under the
 * planking's GROUND_Y, struck "the ground" on its first frame and was hauled home: that read as pulling in the log.)
 */
const PLANK_UNDER = 0.25; // metres under GROUND_Y where the planking's underside and its beams stop an iron rising from the landing
function ironDown(fromY, p) {
  const zone = zoneAt(p.x, p.z);
  if (zone && fromY > GROUND_Y) return p.y <= GROUND_Y; // onto the planking (or the quay, the inn, the ship) from above
  if (zone && zone !== 'pier' && p.y < GROUND_Y) return true; // into the quay's face, the inn or the hull, below their tops
  if (zone === 'pier' && p.y >= GROUND_Y - PLANK_UNDER) return true; // up into the planking's underside from the landing
  const r = UNDER_PIER.rect;
  const floor = p.x >= r.minX && p.x <= r.maxX && p.z >= r.minZ && p.z <= r.maxZ ? UNDER_PIER.floor : WATER_Y;
  return p.y <= floor;
}
/**
 * The contest feedback round (the owner, 2026-11-30: "i think i threw the harpoon correctly, but none of my shots counted
 * as a hit"): a contest iron that has struck stands where it struck - in the cask, riding its bob and drift, or in the sea
 * - for this long before the line hauls it home. It was hauled in the very step it struck, so a hit was never seen.
 */
export const STRUCK_STAND = 0.8;
/**
 * Where Ned's own iron stands for the live round, from that round's cask middle (contest.barrelAt), metres: in the cask's
 * top when he struck it, in the sea a little short of it and to its east when he missed. Ned's iron marks the live cask:
 * the one that counts this round. The engine draws it there (harpoonview.js createNedIron) and rides it with the cask.
 */
export const NED_IRON = Object.freeze({ hit: Object.freeze({ dx: 0.12, dy: 0.18, dz: 0.1 }), miss: Object.freeze({ dx: 0.85, dy: -0.12, dz: 0.6 }) });

/** A fresh dock state (resetSim). */
export function createDock(cfg, rng = () => 0.5) {
  return {
    stage: 0,
    kit: 'slung',
    contest: createContest(),
    contestPhase: null, // null | 'nedThrown' | 'struck' (the warden's iron stands where it struck, STRUCK_STAND) | 'hauling'
    struck: null, // while contestPhase is 'struck': { left, round, hit } - seconds until the haul, the cask it stands in
    nedIron: null, // Ned's iron for the live round: { round, hit } (NED_IRON), null when no contest is live
    harpoon: createHarpoon('none', PLACES.contestMark),
    proofs: createProofs(),
    mate: null, // created once Queequeg is won
    scare: { armed: false, played: false, t: 0, surfaceT: 0, phase: null, phaseT: 0, x: PLACES.burstSpot.x, z: PLACES.burstSpot.z, nx: 1, nz: 0, cues: 0, nextCue: 0, stirred: false }, // sea-3 log-nautilus: the reveal (stepScare)
    glass: createGlass(),
    dawn: 0,
    talk: {},
    log: [],
    hints: { proofsIdle: 0, proofsRung: false, glassIdle: 0, glassRung: 0 },
    scene: null, // the cast-off scene; the scare plays inline (status stays 'playing')
    focus: null, // what E would act on this frame (stepDock; the use prompt reads it)
    latch: null,
    under: null,
    notice: null,
    line: null,
    lineAfter: null, // a line waiting for the one on the plate to have its time: { who, key, after } (Ned's "Fair throw" after his challenge)
    boatFarSeen: false,
    dunkCool: 0,
    hush: 0, // the tavern's murmur (R7, Numbers): 0 full, 1 hushed; see stepTavernHush
    door: { p: 0, settle: 0, hold: 0, angle: 0 }, // the Spouter-Inn's leaves (stepDoor): p 0 shut to 1 open, the rebound's seconds left, the dwell's, and the angle they stand at
    cabinDoor: { p: 0, settle: 0, hold: 0, angle: 0 }, // the captain's cabin's two leaves, the same
    tier: 'main', // which of the poop's two levels the collision is standing for: 'poop' on the poop deck (and the upper half of its stairs), else 'main'
  };
}

// ---- floor and collision (security A3, as the castle's) ---------------------------------------

export function dockFloor(sim, x, z, y) {
  return floorZoneAt(x, z, y).floor;
}

export function dockGround(sim) {
  const w = sim.waves;
  const pl = sim.player;
  const under = floorZoneAt(pl.x, pl.z, pl.y).under;
  // the dock round: the poop's deck and the cabin under it share a footprint; above the half height of the poop's stairs the
  // collision is the poop's (its breastwork, the binnacle), below it the main deck's and the cabin's (the bulkhead, the doors, the furniture)
  const tier = pl.y > DECK_Y + POOP_TIER_UP ? 'poop' : 'main';
  if (under !== w.under || tier !== w.tier) {
    w.under = under; w.tier = tier;
    sim.boxes = dockBoxes(sim.cfg, w);
  }
}

/** Live collision: the plan's walls, rails and named props - all always solid; nothing swaps by floor on the dock (the stage under the pier and the deck are reached by their own ramps, not a door) - and the Spouter-Inn's two door leaves at the angle they stand at this frame (the dock round: solid shut, swinging and open, as the castle's are). */
export function dockBoxes(cfg, w) {
  const poop = !!w && w.tier === 'poop';
  const out = cfg.boxes.filter((b) => (poop ? !(typeof b.kind === 'string' && b.kind.startsWith('cabin')) : !POOP_ONLY.includes(b.kind)));
  tavernLeafBoxes(w && w.door ? w.door.angle || 0 : 0, out);
  if (!poop) cabinLeafBoxes(w && w.cabinDoor ? w.cabinDoor.angle || 0 : 0, out); // the cabin's doors stand under the poop's deck: nothing of them is in the way up there
  return out;
}
const POOP_TIER_UP = 1.3; // metres over the main deck: past this the warden is on the poop's level (the forecastle is 1.2 m up and is not)

/**
 * The Spouter-Inn's door (the dock round; the owner: "as i walk up", "small bounce"). The leaves open by themselves
 * while the warden or the mate is near (dockmap.js tavernDoorHolds: 2 m of the doorway's middle, or in a leaf's
 * sweep), stay open TAVERN_LEAF.dwell seconds after the last of them is clear, then close, with a small rebound off
 * the stop. They never shut on anyone: nobody is in a leaf's sweep when it starts to close, and anyone who comes
 * near while it closes sends it open again. The collision list is rebuilt whenever the angle changes, so what stops
 * the warden is the leaf where it stands. Events: gateOpen as the latch lifts, gateSeal as the leaves come to rest
 * (the catalogue's own names for a gate's two sounds; dockcues.js gives the dock its door's recipe for each).
 */
function stepDoor(sim, dt, events) {
  const { waves: w, player: pl } = sim;
  let moved = swingDoor(w, 'door', 'tavern', TAVERN_LEAF, (pl && !pl.dead && tavernDoorHolds(pl.x, pl.z)) || (w.mate && tavernDoorHolds(w.mate.x, w.mate.z)), dt, events);
  // the captain's cabin (the dock round): the same door, on the ship. It answers only to someone on the main deck's level; a
  // warden on the poop overhead does not open it. (The mate keeps to the open deck: mate.js walks him on the quay, pier and deck's plan.)
  const low = pl && !pl.dead && pl.y <= DECK_Y + POOP_TIER_UP && pl.y >= DECK_Y - 0.5;
  moved = swingDoor(w, 'cabinDoor', 'cabin', CABIN_LEAF, low && cabinDoorHolds(pl.x, pl.z), dt, events) || moved;
  if (moved) sim.boxes = dockBoxes(sim.cfg, w);
}

/** One door's swing for a frame (the state lives at w[key]); true when its leaves' angle changed. */
function swingDoor(w, key, id, L, near, dt, events) {
  const d = w[key] || (w[key] = { p: 0, settle: 0, hold: 0, angle: 0 });
  d.hold = near ? L.dwell : Math.max(0, d.hold - dt);
  const goal = near || d.hold > 0 ? 1 : 0;
  const before = d.p;
  d.p = swingStep(d.p, goal, dt, L.opening, L.closing);
  if (before === 0 && d.p > 0) { d.settle = 0; events.push({ type: 'gateOpen', door: id }); }
  else if (before > 0 && d.p === 0) { d.settle = L.settle; events.push({ type: 'gateSeal', door: id }); }
  else if (d.settle > 0) d.settle = Math.max(0, d.settle - dt);
  const a = leafAngle(d.p || 0, L.open); const angle = d.settle > 0 ? a + L.bounce * Math.sin(Math.PI * (1 - d.settle / L.settle)) : a; // (dockmap.js tavernDoorAngle's own formula, for either door)
  if (angle === d.angle) return false;
  d.angle = angle;
  return true;
}

// ---- kit -----------------------------------------------------------------------------------

function seatTitle(sim) {
  const { cfg, waves: w } = sim;
  sim.weapon = createWeapon(cfg, cfg.weapons.carbine);
  sim.holster = null;
  sim.rack = [];
  sim.player.health = cfg.titleKit.health;
  w.log = ['dockArrive'];
  w.kit = 'slung';
}

/** The breach's arrival (R1, G1): seats the title kit, then overlays what was carried (health, log) - journey.js seatCarry, as the yard's own hand-overs do. No weapon of the yard's ever matches the dock's allow-list by name (A2, the claim trace), so the carbine always starts fresh and slung. */
export function arrive(sim, carry) {
  if (!sim || !sim.cfg || sim.cfg.encounter !== 'dock') return [];
  seatTitle(sim);
  if (carry) seatCarry(sim, carry);
  return [];
}

/** Drops the carbine from hand at signing on (R3): only the harpoon is ever carried again. */
function stowCarbine(sim) {
  sim.weapon = sim.rack && sim.rack.length ? sim.rack[0] : sim.weapon;
  if (sim.weapon && sim.weapon.name === 'carbine') sim.weapon = null;
  sim.holster = null;
  sim.rack = [];
  sim.waves.kit = 'stowed';
}

// ---- focus (what E would act on) -------------------------------------------------------------

/** The knot board's middle: the pegs' own (dockmap.js KNOT_PEGS), what focusOf scores them from. */
const KNOT_MIDDLE = Object.freeze({ x: KNOT_PEGS.reduce((a, p) => a + p.x, 0) / KNOT_PEGS.length, z: KNOT_PEGS.reduce((a, p) => a + p.z, 0) / KNOT_PEGS.length });

function within(player, x, z, reach) {
  return Math.hypot(player.x - x, player.z - z) <= reach;
}

/**
 * The one thing E would act on, or null: { kind, verb, x, z, ...extra }. Throwing the harpoon is
 * the fire button (contest barrels, the boat, the monster), never E: focusOf never offers 'throw'.
 * Candidates are scored by distance alone (as keep.js's consider, less the facing cone, which
 * the dock's tight clusters - the knot pegs 0.3 m apart, the lay tickets 0.25 m apart - need: the
 * nearest one wins, never whichever happens to be listed first.
 */
export function focusOf(sim) {
  const { cfg, player: pl, waves: w } = sim;
  if (!w || pl.dead || w.scene) return null;
  const haul = boatHaulFocus(w);
  if (haul) return haul; // sea-3 log-nautilus: while the iron stands in the log's boat, E hauls her in, whatever else is near
  const ic = cfg.interact;
  let best = null;
  let bestD = Infinity;
  // The follow-up (DP4a ii; the owner saw "E SPEAK" at the pier's end looking out to sea, and in the cabin): the castle's
  // own rule (keep.js focusOf). A thing is in focus only within its reach AND before the warden - inside the cone
  // cfg.interact.cone (the cosine of the half-angle: 0.8, 37 degrees either side of where he looks) - and of two the one
  // nearer the middle of his view wins (distance times 2 - cosine). Nothing behind him or beside him is offered.
  const fx = -Math.sin(pl.yaw); const fz = -Math.cos(pl.yaw);
  // `near` (the knot board round): a cluster's own middle. Its members are scored from the warden's distance to that middle,
  // so among them the one nearest the middle of his view wins (the peg the crosshair is on), not the one nearest him; with
  // each peg's own distance, aimed at an outer knot from 1.5 m before the board, the next one in won.
  const consider = (cand, x, z, reach, near = null) => {
    const dx = x - pl.x; const dz = z - pl.z; const d = Math.hypot(dx, dz);
    if (d > reach) return;
    const cos = d < 0.25 ? 1 : (dx * fx + dz * fz) / d;
    if (cos < ic.cone) return;
    const score = (near ? Math.hypot(near.x - pl.x, near.z - pl.z) : d) * (2 - cos);
    if (score >= bestD) return;
    bestD = score;
    best = { ...cand, x, z };
  };
  // and each speaker only from where he really is: Elijah from the quay or the pier's top (not from under the pier, the inn
  // or the ship); Peleg from aboard, on her open decks (not from the quay through her side); Ned from the pier's top
  const zone = zoneAt(pl.x, pl.z); const open = !w.under;

  if (open && (zone === 'quay' || zone === 'pier')) consider({ kind: 'elijah', verb: 'speak' }, PLACES.gangwayFoot.x, PLACES.gangwayFoot.z, DOCK_SPEAK_REACH);
  // the knot board round: the ship chandler, beside his board, from the quay alone (not from the inn's doorway or the pier)
  // ...and only when he is looked at: within CHANDLER_CONE (20 degrees), not the whole cone, so the knot board beside him is not taken for him from 3 m
  if (open && zone === 'quay') { const dx = CHANDLER.x - pl.x; const dz = CHANDLER.z - pl.z; const d = Math.hypot(dx, dz); if (d < 0.25 || (dx * fx + dz * fz) / d >= CHANDLER_CONE) consider({ kind: 'chandler', verb: 'speak' }, CHANDLER.x, CHANDLER.z, CHANDLER_REACH); }
  if (w.stage < 2) {
    for (const peg of KNOT_PEGS) consider({ kind: 'knot', verb: 'take', name: peg.name }, peg.x, peg.z, ic.reach, KNOT_MIDDLE);
    for (const spot of LAY_SPOTS) consider({ kind: 'lay', verb: 'take', key: spot.key }, spot.x, spot.z, ic.reach);
  }
  for (const c of CLIPPINGS) {
    if (w.proofs.clippings.includes(c.key)) continue;
    consider({ kind: 'clipping', verb: 'read', key: c.key }, c.x, c.z, ic.reach);
  }
  // (the follow-up, the Opus hand-off: at the cabin's doors, looking at them or in, he was offered over the warden's head, and the
  // prompt read as the doors'.) Peleg is the one speaker on another level. On the poop (and the upper half of its stairs) the rule
  // is the castle's, as before. From the main deck he is spoken UP to: only from at least a metre forward of the poop's break, and
  // only when the warden's look, pitch and all, goes up to him (the same cone in three dimensions, narrowed to PELEG_UP_CONE).
  // (Aft of the break below is the cabin, closed by `open`.)
  if (open && zone === 'deck') {
    const up = w.tier !== 'poop' && pl.z <= POOP_BREAK_Z;
    if (!up) consider({ kind: 'peleg', verb: 'speak' }, PLACES.pelegSeat.x, PLACES.pelegSeat.z, DOCK_SPEAK_REACH);
    else if (pl.z < POOP_BREAK_Z - PELEG_UP_CLEAR) {
      const dx = PLACES.pelegSeat.x - pl.x; const dz = PLACES.pelegSeat.z - pl.z; const dy = (POOP_Y + PELEG_HEAD) - ((pl.y || 0) + cfg.player.eyeHeight);
      const d3 = Math.hypot(dx, dy, dz); const cp = Math.cos(pl.pitch || 0);
      const cos3 = (dx * fx * cp + dy * Math.sin(pl.pitch || 0) + dz * fz * cp) / d3;
      if (cos3 >= PELEG_UP_CONE) consider({ kind: 'peleg', verb: 'speak' }, PLACES.pelegSeat.x, PLACES.pelegSeat.z, DOCK_SPEAK_REACH);
    }
  }
  // Ned: looked at, from the pier's top (he stands beside the mark; it was anywhere within 7 m of the mark, whichever way the warden faced), and not mid-round, when Speak does nothing
  if (w.stage < 1 && !w.contest.active && open && zone === 'pier') consider({ kind: 'ned', verb: 'speak' }, PLACES.nedStand.x, PLACES.nedStand.z, DOCK_SPEAK_REACH);
  // (the knot board fix round, KB2a: "fix 'E TAKE' showing at the empty peg") the peg of the knot the warden holds stands empty: nothing there to take
  if (best) return best.kind === 'knot' && best.name === w.proofs.knot ? null : best;
  if (!w.proofs.log && within(pl, PLACES.logBoat.x, PLACES.logBoat.z, ic.reach + 2)) {
    return { kind: 'boatFar', verb: null, x: PLACES.logBoat.x, z: PLACES.logBoat.z };
  }
  if (w.stage >= 2 && within(pl, PLACES.mast.x, PLACES.mast.z, ic.reach + 1)) {
    if (!w.glass.up) return { kind: 'glass', verb: 'raiseGlass', x: PLACES.mast.x, z: PLACES.mast.z };
    return { kind: 'glass', verb: w.glass.nailed ? 'nailIt' : 'lowerGlass', x: PLACES.mast.x, z: PLACES.mast.z };
  }
  return null;
}

/** The log's boat's haul, or null: offered whenever the iron stands in her and the log is not yet in (it was offered only when nothing else was in focus). */
function boatHaulFocus(w) {
  if (w.proofs.log || !w.harpoon.stands || w.harpoon.stands.target !== 'boat') return null;
  return { kind: 'boat', verb: 'haul', x: PLACES.logBoat.x, z: PLACES.logBoat.z };
}

// ---- interact (E) ----------------------------------------------------------------------------

function noticeText(sim, text, events) {
  sim.waves.notice = { key: null, left: sim.cfg.noticeTime };
  events.push({ type: 'notice', text });
}

function noticeKey(sim, key, events) {
  sim.waves.notice = { key, left: sim.cfg.noticeTime };
  events.push({ type: 'notice', key });
}

function speakPeleg(sim, events) {
  const { cfg, waves: w } = sim;
  const t = talkState(sim, 'peleg');
  // (the knot board fix round) once signed on he has nothing more to take: a line of his own, and signOn never runs again
  if (w.stage >= 2) { speak(sim, 'peleg', 'pelegAfter', events); w.lineAfter = null; t.at = Math.max(t.at, 1); return; }
  const p = w.proofs; const holds = p.knot != null || p.lay != null || p.log === true;
  if (t.at === 0 && !holds) { speak(sim, 'peleg', 'peleg1', events); t.at = 1; return; } // his ask, only to a warden who brings nothing (holding proofs, the first E goes straight to them)
  t.at = 1;
  const [first, ...then] = pelegAnswers(p, cfg);
  speak(sim, 'peleg', first, events);
  w.lineAfter = then.length ? { who: 'peleg', key: then[0], after: first, then: then.slice(1) } : null;
  if (allRight(p, cfg)) signOn(sim, events); // (the lines run on after it: his acknowledgements, then peleg3)
}

/**
 * The knot board fix round (the owner, 14:40 PST, of the log hauled in: "teh captain never acknowledges that i have it"). What
 * Peleg says, in order: each proof held, in his order (knot, lay, log), answered on
 * his plate (a right one owned in a word, a wrong one sent back in his lines as written), then what he still wants, named on
 * the plate itself, or with all three right, peleg3 (script.js pelegWant*; it was a bare "I am still wanting:" with the list in a notice that waited under the
 * plate). Line keys, the first said at once and the rest each after the one before has had its time (stepDock's lineAfter).
 */
function pelegAnswers(p, cfg) {
  const r = rightness(p, cfg); const out = [];
  if (r.knot != null) out.push(r.knot ? 'pelegKnotOk' : 'pelegKnot');
  if (r.lay != null) out.push(r.lay ? 'pelegLayOk' : LAY_TICKETS.indexOf(p.lay) < LAY_TICKETS.indexOf(cfg.proofs.lay) ? 'pelegLayFat' : 'pelegLayThin');
  if (r.log) out.push('pelegLogOk');
  const miss = proofsMissing(p, cfg);
  if (!miss.length) out.push('peleg3'); // all three right: owned one by one, then "Sign there"
  else out.push(`pelegWant${miss.length === 3 ? 'All' : miss.map((m) => m[0].toUpperCase() + m.slice(1)).join('')}`);
  return out;
}

/** The knot board round: the ship chandler's two lines (script.js chandler1, chandler2), the first once, then the second each time. */
function speakChandler(sim, events) {
  const t = talkState(sim, 'chandler');
  if (t.at === 0) { speak(sim, 'chandler', 'chandler1', events); t.at = 1; return; }
  speak(sim, 'chandler', 'chandler2', events);
}

function signOn(sim, events) {
  const w = sim.waves;
  w.stage = 2;
  stowCarbine(sim);
  noticeKey(sim, 'stowed', events);
  addEntry(sim, 'dockProofs', events);
  events.push({ type: 'signedOn' });
  events.push({ type: 'kitStowed' });
}

function startNedRound(sim, events) {
  const { cfg, waves: w } = sim;
  nedThrow(w.contest, cfg);
  w.contestPhase = 'nedThrown';
  const i = w.contest.round;
  const hit = !!w.contest.nedStuck[i];
  w.nedIron = { round: i, hit };
  events.push({ type: 'contestRound', round: i, who: 'ned', hit });
  // each its own cue (sounds.js, dockcues.js; the owner's CF3a): barrelHit a wooden thunk, barrelMiss a splash, Ned's and the warden's alike
  events.push(hit ? { type: 'barrelHit', who: 'ned', round: i } : { type: 'barrelMiss', who: 'ned', round: i, on: 'sea' });
  // (ned2's "Fair throw" also covers Ned's own good first throws, visually.) The newest line wins and lines never stack, so said
  // here it replaced ned1 in the very step ned1 was spoken, and Ned's challenge was never seen: it follows ned1 now (stepDock).
  if (i === 0) { if (w.line && w.line.key === 'ned1') w.lineAfter = { who: 'ned', key: 'ned2', after: 'ned1' }; else speak(sim, 'ned', 'ned2', events); }
}

function startContestAt(sim, events) {
  const { waves: w } = sim;
  startContest(w.contest);
  w.harpoon = { ...w.harpoon, held: 'contest' };
  sim.weapon = createWeapon(sim.cfg, sim.cfg.weapons.harpoon);
  sim.holster = null;
  sim.rack = [];
  speak(sim, 'ned', 'ned1', events);
  noticeKey(sim, 'contestIron', events);
  startNedRound(sim, events);
}

/** Handles E on the current focus (main.js calls this; keep.js's and trail.js's own `read`/`take` helpers are the pattern). */
export function interact(sim, focus, events) {
  const { cfg, waves: w } = sim;
  if (!focus) return;
  if (focus.kind === 'elijah') {
    if (!greet(sim, 'elijah', events)) talkTo(sim, 'elijah', events);
    return;
  }
  if (focus.kind === 'peleg') { speakPeleg(sim, events); return; }
  if (focus.kind === 'chandler') { speakChandler(sim, events); return; }
  if (focus.kind === 'ned') {
    if (w.contest.active) return; // a round is already live: fire throws, Speak does nothing mid-round
    startContestAt(sim, events);
    return;
  }
  if (focus.kind === 'knot') {
    takeKnot(w.proofs, focus.name);
    const label = DOCK_KNOT_NAMES[Math.max(0, KNOTS.indexOf(focus.name))];
    noticeText(sim, DOCK_NOTICE_TEMPLATES.knot(label), events);
    events.push({ type: 'proof', proof: 'knot', value: focus.name });
    bumpProofsIdle(sim, true);
    return;
  }
  if (focus.kind === 'lay') {
    takeLay(w.proofs, focus.key);
    const label = DOCK_LAY_NAMES[Math.max(0, LAY_TICKETS.indexOf(focus.key))];
    noticeText(sim, DOCK_NOTICE_TEMPLATES.lay(label), events);
    events.push({ type: 'proof', proof: 'lay', value: focus.key });
    bumpProofsIdle(sim, true);
    return;
  }
  if (focus.kind === 'clipping') {
    const r = readClipping(w.proofs, focus.key);
    events.push({ type: 'read', key: focus.key });
    addEntry(sim, focus.key, events);
    events.push({ type: 'clipping', key: focus.key, count: w.proofs.clippings.length });
    noticeText(sim, DOCK_NOTICE_TEMPLATES.clipping(w.proofs.clippings.length), events);
    if (r.allFour) {
      addEntry(sim, 'dockMonster', events);
      events.push({ type: 'monsterKnown' });
    }
    return;
  }
  if (focus.kind === 'boat') {
    if (!w.harpoon.haul) startHaul(w.harpoon, cfg.boatHaul.time);
    return;
  }
  if (focus.kind === 'glass') {
    if (focus.verb === 'raiseGlass') { raiseGlass(w.glass); events.push({ type: 'glassUp' }); return; }
    if (focus.verb === 'lowerGlass') { lowerGlass(w.glass); return; }
    if (focus.verb === 'nailIt') {
      w.stage = 3;
      lowerGlass(w.glass);
      events.push({ type: 'nailed' });
      startCastOff(sim, events);
    }
  }
}

function bumpProofsIdle(sim, progressed) {
  if (progressed) { sim.waves.hints.proofsIdle = 0; sim.waves.hints.proofsRung = false; }
}

// ---- fire (the harpoon) -----------------------------------------------------------------------

/** sim.js routes fire here while the weapon in hand is the harpoon. Returns true when a throw started. */
export function fireHarpoon(sim, events) {
  const { cfg, player: pl, waves: w } = sim;
  if (w.harpoon.flight || w.harpoon.haul || w.contestPhase === 'struck') return false; // (struck: the iron still stands where it struck)
  if (w.harpoon.held === 'contest' && !within(pl, PLACES.contestMark.x, PLACES.contestMark.z, MARK_RADIUS)) return false; // off the mark: the round pauses
  const figures = pelegEtAl(sim);
  const a = aimHarpoon(pl, figures, cfg);
  if (!a.can) return false;
  const cp = Math.cos(pl.pitch || 0);
  const dir = { x: -Math.sin(pl.yaw) * cp, y: Math.sin(pl.pitch || 0), z: -Math.cos(pl.yaw) * cp };
  const from = { x: pl.x, y: pl.y + cfg.player.eyeHeight, z: pl.z };
  const stands = w.harpoon.stands;
  throwIron(w.harpoon, cfg, from, dir);
  holdIron(w.harpoon.flight, cfg, stands);
  events.push({ type: 'harpoonThrow' });
  return true;
}

/**
 * (sea-3 fix round, H2a: the owner, "overhand, the whaleman's way") the throw is a draw-back and a thrust before the iron
 * leaves the hand: a thrown iron is held `releaseAt` seconds (dockconfig.js HARPOON) at the warden's hand, re-aimed each
 * frame along his look, and is let go at the thrust. Only then does it fly and meet anything. `stands` is where it rested,
 * so a throw stayed at the release (a figure stepped into its line) puts it back.
 */
function holdIron(f, cfg, stands) {
  const hold = cfg.weapons.harpoon.releaseAt || 0;
  if (f && hold > 0) { f.hold = hold; f.rested = stands ? { ...stands } : null; }
}

/** One frame of a held iron: true while it is still in the hand (nothing flies); at the release it is aimed and let go. */
function stepHeldIron(sim, dt) {
  const { cfg, player: pl, waves: w } = sim; const f = w.harpoon.flight;
  if (!f || !(f.hold > 0)) return false;
  f.hold = Math.max(0, f.hold - dt);
  const cp = Math.cos(pl.pitch || 0); const sp = cfg.weapons.harpoon.speed;
  f.x = pl.x; f.y = pl.y + cfg.player.eyeHeight; f.z = pl.z; f.from = { x: f.x, y: f.y, z: f.z };
  f.vx = -Math.sin(pl.yaw) * cp * sp; f.vy = Math.sin(pl.pitch || 0) * sp; f.vz = -Math.cos(pl.yaw) * cp * sp;
  if (f.hold > 0) return true;
  if (!aimHarpoon(pl, pelegEtAl(sim), cfg).can) { w.harpoon.flight = null; w.harpoon.stands = f.rested; } // the arm stayed at the release
  return true;
}

function pelegEtAl(sim) {
  const w = sim.waves;
  const list = [PLACES.gangwayFoot, PLACES.pelegSeat];
  if (w.contest.active) list.push({ x: PLACES.contestMark.x, z: PLACES.contestMark.z });
  if (w.mate) list.push({ x: w.mate.x, z: w.mate.z });
  return list;
}

/** One frame of an in-flight iron: tests against the live contest round's barrel, the log boat, or the scare's monster. */
function stepHarpoonFlight(sim, dt, events) {
  const { cfg, waves: w } = sim;
  if (stepHeldIron(sim, dt)) return; // (H2a) still in the hand: the draw-back and the thrust
  const f0 = w.harpoon.flight; const from = f0 ? { x: f0.x, y: f0.y, z: f0.z } : null;
  const p = stepFlight(w.harpoon, cfg, dt);
  if (!p) return;
  if (w.contest.active && w.contestPhase === 'nedThrown') {
    const b = barrelAt(w.contest.round, sim.time, cfg);
    // (the contest feedback round, swept) the iron's whole path this frame is tested, not only where it ends: at 30 m/s a
    // frame of 1/30 s carries it 1 m, more than the 0.9 m the hit sphere spans, so a true throw could pass through a cask
    // between two frames (the far cask at 30 fps, the middle one at 20). The same sphere, the same radius.
    const q = from ? closestOnSegment(from, p, b) : p;
    const d = Math.hypot(q.x - b.x, q.y - b.y, q.z - b.z);
    if (d <= cfg.contest.hitRadius) {
      landHarpoon(w.harpoon, q, 'barrel', w.contest.round);
      finishWardenThrow(sim, true, events, q);
      return;
    }
    if (ironDown(from ? from.y : Infinity, p)) {
      landHarpoon(w.harpoon, p, 'ground');
      finishWardenThrow(sim, false, events, p);
      return;
    }
    return;
  }
  if (!w.proofs.log && w.harpoon.held === 'own' && inLogBoat(p)) {
    landHarpoon(w.harpoon, p, 'boat');
    w.harpoon.stands.beat = BOAT_BEAT; // (fix-b) the haul starts by itself after this beat (stepBoatBeat); E may start it sooner
    events.push({ type: 'harpoonStick' });
    return;
  }
  if (w.scare.armed && !w.scare.played && w.scare.surfaceT > 0) {
    const burst = w.scare; // the reveal point, fixed when the reveal begins (stepScare): where it is drawn
    if (Math.hypot(p.x - burst.x, p.z - burst.z) <= 2.5) {
      landHarpoon(w.harpoon, p, 'monster');
      events.push({ type: 'harpoonRing' });
      startHaul(w.harpoon, cfg.weapons.harpoon.haulTime);
      return;
    }
  }
  if (ironDown(from ? from.y : Infinity, p)) {
    landHarpoon(w.harpoon, p, 'ground');
    startHaul(w.harpoon, cfg.weapons.harpoon.haulTime);
  }
}

/**
 * sea-3 fix-b (the owner, 2026-11-30, about 14:35 PST: "the log still did not register as being won. after harpooing it the
 * log was not crossed off in the HUD"): striking the log's boat is the win. The iron stands in her for BOAT_BEAT seconds,
 * so the strike reads, then the line hauls the log home by itself (cfg.boatHaul.time; onHaulDone takes the log, the
 * dockLog notice, the proof event). E in the beat starts it sooner (boatHaulFocus, interact); nothing else changes.
 */
const BOAT_BEAT = 0.6;
function stepBoatBeat(sim, dt) {
  const { cfg, waves: w } = sim; const st = w.harpoon.stands;
  if (!st || st.target !== 'boat' || w.harpoon.haul || w.proofs.log || !(st.beat > 0)) return;
  st.beat -= dt;
  if (st.beat <= 0) startHaul(w.harpoon, cfg.boatHaul.time);
}

/**
 * sea-3 log-nautilus: an iron over the log's boat. Her footprint (dockmap.js LOG_BOAT, 5.6 m by 1.5 m, moored along z) and
 * 0.3 m about it, or within 1.2 m of her middle as before: a throw at her bow or stern from the landing sticks, as one at
 * her middle from the pier's top always did.
 */
function inLogBoat(p) {
  const B = LOG_BOAT;
  if (Math.hypot(p.x - B.x, p.z - B.z) <= 1.2) return true;
  return Math.abs(p.x - B.x) <= B.beam / 2 + 0.3 && Math.abs(p.z - B.z) <= B.len / 2 + 0.3;
}

/** The point of segment a-b nearest c. */
function closestOnSegment(a, b, c) {
  const dx = b.x - a.x; const dy = b.y - a.y; const dz = b.z - a.z; const L2 = dx * dx + dy * dy + dz * dz;
  const k = L2 > 0 ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy + (c.z - a.z) * dz) / L2)) : 1;
  return { x: a.x + dx * k, y: a.y + dy * k, z: a.z + dz * k };
}

/** The warden's iron has struck (a cask, or the sea): the result, its cue and the score now; the haul after STRUCK_STAND (stepStruck). */
function finishWardenThrow(sim, hit, events, at) {
  const { waves: w } = sim;
  const round = w.contest.round;
  // the cue's own event (CF3a): a thunk for a hit; for a miss a splash, or on the planks (`on: 'ground'`) the iron's old stick
  events.push(hit ? { type: 'barrelHit', who: 'warden', round, x: at.x, y: at.y, z: at.z }
    : { type: 'barrelMiss', who: 'warden', round, x: at.x, y: at.y, z: at.z, on: zoneAt(at.x, at.z) ? 'ground' : 'sea' });
  const t = tally(w.contest);
  noticeText(sim, DOCK_NOTICE_TEMPLATES.score(t.ned, hit ? t.warden + 1 : t.warden), events);
  wardenThrow(w.contest, hit);
  w.contestPhase = 'struck';
  w.struck = { left: STRUCK_STAND, round, hit, at: sim.time };
}

/** While a struck iron stands: in a cask it rides the cask's bob and drift (contest.barrelAt); then the line hauls it home. */
function stepStruck(sim, dt) {
  const { cfg, waves: w } = sim;
  if (w.contestPhase !== 'struck' || !w.struck) return;
  const s = w.struck; const st = w.harpoon.stands;
  if (s.hit && st) {
    const a = barrelAt(s.round, s.at, cfg); const b = barrelAt(s.round, sim.time, cfg);
    st.x += b.x - a.x; st.y += b.y - a.y; st.z += b.z - a.z;
    s.at = sim.time;
  }
  s.left -= dt;
  if (s.left > 0) return;
  w.struck = null;
  w.contestPhase = 'hauling';
  startHaul(w.harpoon, cfg.weapons.harpoon.haulTime);
}

// ---- water, the scare, the hint ladder --------------------------------------------------------

function stepDunk(sim, dt, events) {
  const { player: pl, waves: w } = sim;
  w.dunkCool = Math.max(0, w.dunkCool - dt);
  if (inWater(pl.x, pl.z) && w.dunkCool <= 0) {
    pl.x = 0; pl.z = -2; pl.y = 0; pl.vy = 0; pl.grounded = true;
    w.dunkCool = 1.0;
    events.push({ type: 'dunk' });
    noticeKey(sim, 'dockDunk', events);
  }
}

/**
 * sea-3 log-nautilus (the owner, 2026-11-30: "the nautils scare is too quick. it shoud be impressive more so than the
 * jumpscare ... an impressive view while the usere is faced that way and given time to wonder what it is"): the
 * Nautilus is a slow reveal now, not a jump scare (docs/features/sea-3-nautilus-reveal/beat-sheet.md). After the log it
 * arms; after cfg.scare.delayAfterLog seconds of calm it waits for the warden's look: it begins only when he stands on
 * the pier's top, the landing or the quay's edge (revealStand; the quay's edge since sea-3 fix-b) and his look (pitch and
 * all, within cfg.scare.lookCone degrees) takes in a reveal point in open water (placeReveal). Until then, every cueEvery seconds from cueAfter, a soft cue invites him (nautilusStir:
 * the gulls go quiet and lift away, a groan through the piles); nothing is in the water behind his back. Then the
 * phases run on their own clock, whatever he does: hint, rise, hold, sink (cfg.scare's seconds), and it is played.
 * waves.scare: { armed, played, t (seconds since armed), phase (null | 'wait' | 'hint' | 'rise' | 'hold' | 'sink' |
 * 'done'), phaseT, x, z (the reveal point: where it is drawn and what a thrown iron is tested against), nx, nz (its
 * nose's heading, fixed when it begins), surfaceT (seconds left on the surface: > 0 through rise, hold and sink, so the
 * monster hit and the gulls read it as they did), cues, nextCue, stirred (the invitation or the reveal has begun) }.
 */
export const REVEAL_PHASES = Object.freeze(['hint', 'rise', 'hold', 'sink']);
const REVEAL_TURN = (20 * Math.PI) / 180; // its axis turned this far off square to the look, nose toward the warden: broadside, with the bow's depth
const REVEAL_LIES = Object.freeze([[1, REVEAL_TURN], [-1, REVEAL_TURN], [1, 2 * REVEAL_TURN], [-1, 2 * REVEAL_TURN]]); // which way round it lies, and how far off square: 20 degrees, else 40

/** The 3-D unit look of the warden (yaw and pitch, as fireHarpoon's throw). */
function lookOf(pl) {
  const cp = Math.cos(pl.pitch || 0);
  return { x: -Math.sin(pl.yaw) * cp, y: Math.sin(pl.pitch || 0), z: -Math.cos(pl.yaw) * cp };
}

/**
 * Where the reveal may lie for a warden at pl looking along pl.yaw, or null: { x, z, nx, nz }. Searched at cfg.scare.dist
 * metres, then 3 m farther, 3 m nearer, 6 and 9 m farther, each from dead ahead outward to cfg.scare.spread degrees either
 * side, lying broadside either way round (20 degrees off square, nose toward him), else 40 degrees off; a place must hold
 * the whole body (cfg.scare.length by cfg.scare.beam, a metre about it) in open water (bodyInOpenWater) where the ship's
 * hull hides none of it (scareSeenFrom). sea-3 fix-b (the owner, N2a: "have it rise where the whaleboat or the pier's
 * piles are in view, a little nearer, so you can judge it against something"): the first such place with a scale
 * reference in the same view (revealScaleRef) wins; only where none has one does the first plain place stand. Pure and
 * the same every time.
 */
export function placeReveal(pl, cfg) {
  const S = cfg.scare; const hl = S.length / 2 + 1; const hb = S.beam / 2 + 0.8;
  const step = (5 * Math.PI) / 180; const n = Math.round(((S.spread || 25) * Math.PI) / 180 / step);
  const eyeH = (cfg.player && cfg.player.eyeHeight) || 1.6;
  let plain = null;
  for (const d of [S.dist, S.dist + 3, S.dist - 3, S.dist + 6, S.dist + 9]) {
    for (let k = 0; k <= 2 * n; k++) {
      const a = pl.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step;
      const lx = -Math.sin(a); const lz = -Math.cos(a); // the line from the warden to it
      const x = pl.x + lx * d; const z = pl.z + lz * d;
      for (const [side, turn] of REVEAL_LIES) { // square to the line (either way round), turned toward him; more end-on only where broadside will not fit
        const nx = side * lz * Math.cos(turn) - lx * Math.sin(turn); const nz = -side * lx * Math.cos(turn) - lz * Math.sin(turn);
        if (!bodyInOpenWater(x, z, nx, nz, hl, hb) || ![-1, -0.5, 0, 0.5, 1].every((u) => [-1, 1].every((v) => scareSeenFrom(pl, x + nx * u * hl - nz * v * hb, z + nz * u * hl + nx * v * hb)))) continue;
        const at = { x, z, nx, nz };
        if (revealScaleRef(pl, at, S.length / 2, S.beam / 2, eyeH)) return at;
        if (!plain) plain = at;
      }
    }
  }
  return plain;
}

/**
 * The scale references (N2a): the log's boat (her middle and both ends, on the water) and the pier's piles (both rows,
 * every 2.5 m, as engine/dock.js stands them), each a point the eye can judge the creature against.
 */
const REVEAL_PILES = Object.freeze(Array.from({ length: 12 }, (_, i) => UNDER_PIER.rect.minZ + 1.5 + 2.5 * i).flatMap((z) => [UNDER_PIER.rect.minX + 0.3, UNDER_PIER.rect.maxX - 0.3].map((x) => Object.freeze({ x, z, pile: true }))));
const REVEAL_BOAT = Object.freeze([-1, 0, 1].map((u) => Object.freeze({ x: LOG_BOAT.x, z: LOG_BOAT.z + u * (LOG_BOAT.len / 2 - 0.4), pile: false })));
export const REVEAL_REF = Object.freeze({ near: 10, cone: 34, clear: 2.5, below: 30 }); // metres from the body's outline at most; degrees from the line to its middle at most; metres from the eye at least; degrees under the level at most
/**
 * The scale reference the warden sees beside a reveal at `at` (half length hl, half beam hb), or null: a reference within
 * REVEAL_REF.near metres of the body's outline, within REVEAL_REF.cone degrees of the line from his eye to the body's
 * middle and no more than REVEAL_REF.below degrees under his level look (so one frame holds both), not at his feet, and not hidden: the ship's hull hides what lies beyond her
 * (scareSeenFrom); from the pier's top its own planking hides its piles; from the quay the pier and its landing hide what
 * lies on their far side.
 */
export function revealScaleRef(pl, at, hl, hb, eyeH = 1.6) {
  const under = floorZoneAt(pl.x, pl.z, pl.y || 0).under; const onTop = !under && zoneAt(pl.x, pl.z) === 'pier';
  const ey = (pl.y || 0) + eyeH; const mx = at.x - pl.x; const my = SEA_Y + 0.5 - ey; const mz = at.z - pl.z; const md = Math.hypot(mx, my, mz);
  const cosCone = Math.cos((REVEAL_REF.cone * Math.PI) / 180);
  for (const r of [...REVEAL_BOAT, ...REVEAL_PILES]) {
    if (r.pile && onTop) continue;
    if (!under && !onTop && Math.sign(r.x) !== Math.sign(pl.x)) continue; // from the quay: only the near side of the pier
    if (!scareSeenFrom(pl, r.x, r.z)) continue;
    const ry = r.pile ? Math.max(SEA_Y + 0.3, Math.min(-0.4, ey)) : SEA_Y + 0.4; // a pile's nearest visible height to the eye; the boat on the water
    const dx = r.x - pl.x; const dy = ry - ey; const dz = r.z - pl.z; const d = Math.hypot(dx, dy, dz);
    if (Math.hypot(dx, dz) < REVEAL_REF.clear) continue;
    if (Math.atan2(dy, Math.hypot(dx, dz)) < -(REVEAL_REF.below * Math.PI) / 180) continue; // too far under his level look to share the frame
    if ((dx * mx + dy * my + dz * mz) / (d * md) < cosCone) continue;
    const cx = r.x - at.x; const cz = r.z - at.z; const u = Math.abs(cx * at.nx + cz * at.nz) - hl; const v = Math.abs(-cx * at.nz + cz * at.nx) - hb;
    if (Math.hypot(Math.max(u, 0), Math.max(v, 0)) <= REVEAL_REF.near) return r;
  }
  return null;
}

/**
 * The harbour the reveal may lie in: dockmap.js SCARE_SEA was cut for the old 5.4 m creature 6 to 9 m out, and stops 24 m
 * past the pier's end; the water plane runs on far beyond it (sea.js, 800 m), so the 22 m creature may lie out to z -80.
 */
const REVEAL_SEA = Object.freeze({ minX: SCARE_SEA.minX - 20, maxX: SCARE_SEA.maxX + 20, minZ: -80, maxZ: SCARE_SEA.maxZ });
/**
 * sea-3 fix-b (N2a): what the reveal keeps clear of. dockmap.js SCARE_KEEP_OUT holds the old creature's own room (its
 * roll and slide, 2.3 m off the log's boat); the spindle neither rolls nor swings, and placeReveal already adds a metre
 * about it, so it may lie nearer the boat and the piles: the pier, its landing and the boat to x -5.4 (0.7 m off her
 * side; the hull's side lies 1.5 m off her), the quay's edge and fender piles to z -3.2, the inn's foundations to
 * x -15.2 and z -7.2. Her bow and head gear as SCARE_KEEP_OUT's.
 */
export const REVEAL_KEEP_OUT = Object.freeze([
  Object.freeze({ minX: -60, maxX: 60, minZ: -3.2, maxZ: 60 }),
  Object.freeze({ minX: -60, maxX: -15.2, minZ: -7.2, maxZ: 60 }),
  Object.freeze({ minX: -5.4, maxX: SCARE_KEEP_OUT[2].maxX, minZ: -35.6, maxZ: 1 }),
  SCARE_KEEP_OUT[3],
]);
/** True when the body's rectangle (middle x, z; nose nx, nz; half length hl, half beam hb) lies wholly in the harbour (REVEAL_SEA) and touches none of REVEAL_KEEP_OUT: the separating-axis test, exact for two rectangles. */
function bodyInOpenWater(x, z, nx, nz, hl, hb) {
  const ex = Math.abs(nx) * hl + Math.abs(nz) * hb; const ez = Math.abs(nz) * hl + Math.abs(nx) * hb; // its bounding box's half sizes
  const A = REVEAL_SEA; if (x - ex < A.minX || x + ex > A.maxX || z - ez < A.minZ || z + ez > A.maxZ) return false;
  for (const r of REVEAL_KEEP_OUT) {
    if (x + ex <= r.minX || x - ex >= r.maxX || z + ez <= r.minZ || z - ez >= r.maxZ) continue; // apart along x or z
    const cx = (r.minX + r.maxX) / 2 - x; const cz = (r.minZ + r.maxZ) / 2 - z; const hx = (r.maxX - r.minX) / 2; const hz = (r.maxZ - r.minZ) / 2;
    if (Math.abs(cx * nx + cz * nz) >= hl + hx * Math.abs(nx) + hz * Math.abs(nz)) continue; // apart along its length
    if (Math.abs(-cx * nz + cz * nx) >= hb + hx * Math.abs(nz) + hz * Math.abs(nx)) continue; // apart across its beam
    return false;
  }
  return true;
}

/**
 * Where the warden stands for the reveal's look, or null: 'landing' (under the pier), 'pier' (its top), or 'quay' (sea-3
 * fix-b, the owner's N4a: "also let it start from the quay's edge when you look out to sea"): on the quay within
 * cfg.scare.quayEdge metres of its seaward edge (z -2).
 */
export function revealStand(pl, cfg) {
  const under = floorZoneAt(pl.x, pl.z, pl.y || 0).under;
  if (under === 'underPier') return 'landing';
  if (under) return null;
  const zone = zoneAt(pl.x, pl.z);
  if (zone === 'pier') return 'pier';
  if (zone === 'quay' && pl.z <= REVEAL_QUAY_EDGE_Z + ((cfg.scare && cfg.scare.quayEdge) || 0)) return 'quay';
  return null;
}
const REVEAL_QUAY_EDGE_Z = -2; // the quay's seaward edge (dockmap.js ZONES quay)

/** The reveal point the warden is looking at now, or null: he stands where revealStand allows, and the point lies within cfg.scare.lookCone of his look, pitch and all (the eye to the water there). */
export function revealInView(sim) {
  const { cfg, player: pl } = sim;
  if (!revealStand(pl, cfg)) return null;
  const at = placeReveal(pl, cfg);
  if (!at) return null;
  const L = lookOf(pl); const ey = (pl.y || 0) + cfg.player.eyeHeight;
  const dx = at.x - pl.x; const dy = SEA_Y - ey; const dz = at.z - pl.z; const d = Math.hypot(dx, dy, dz);
  const cos = (dx * L.x + dy * L.y + dz * L.z) / d;
  return cos >= Math.cos((cfg.scare.lookCone * Math.PI) / 180) ? at : null;
}

/** Seconds each reveal phase lasts (cfg.scare). */
export function revealLength(cfg, phase) {
  return phase === 'hint' || phase === 'rise' || phase === 'hold' || phase === 'sink' ? cfg.scare[phase] : 0;
}

function stepScare(sim, dt, events) {
  const { cfg, waves: w } = sim;
  const sc = w.scare; const S = cfg.scare;
  if (w.proofs.log && !sc.armed) Object.assign(sc, { armed: true, t: 0, phase: 'wait', phaseT: 0, cues: 0, nextCue: S.delayAfterLog + S.cueAfter, stirred: false, surfaceT: 0 });
  if (!sc.armed || sc.played) return;
  sc.t += dt;
  if (sc.phase === 'wait') {
    if (sc.t < S.delayAfterLog) return;
    const at = revealInView(sim);
    if (at) {
      Object.assign(sc, at, { phase: 'hint', phaseT: 0, stirred: true });
      events.push({ type: 'nautilusStir', x: sc.x, z: sc.z, hint: true });
      return;
    }
    if (sc.t >= sc.nextCue) { sc.nextCue += S.cueEvery; sc.cues += 1; sc.stirred = true; events.push({ type: 'nautilusStir', cue: sc.cues }); }
    return;
  }
  sc.phaseT += dt;
  for (let i = 0; i < 4 && sc.phase !== 'done' && sc.phaseT >= revealLength(cfg, sc.phase); i++) {
    sc.phaseT -= revealLength(cfg, sc.phase);
    const next = REVEAL_PHASES[REVEAL_PHASES.indexOf(sc.phase) + 1] || 'done';
    sc.phase = next;
    if (next === 'rise') { events.push({ type: 'nautilusRise', x: sc.x, z: sc.z }); addEntry(sim, 'dockScare', events); }
  }
  if (sc.phase === 'done') { sc.played = true; sc.surfaceT = 0; sc.phaseT = 0; return; }
  // seconds left on the surface (rise, hold and sink): the monster hit (stepHarpoonFlight) and the gulls read it
  if (sc.phase === 'hint') sc.surfaceT = 0;
  else { let left = revealLength(cfg, sc.phase) - sc.phaseT; for (let k = REVEAL_PHASES.indexOf(sc.phase) + 1; k < 4; k++) left += revealLength(cfg, REVEAL_PHASES[k]); sc.surfaceT = Math.max(1e-6, left); }
}

const PROOF_HINTS = ['plainDockKnot', 'plainDockLay'];

function stepHints(sim, dt, events) {
  const { cfg, waves: w } = sim;
  if (!allRight(w.proofs, cfg)) {
    w.hints.proofsIdle += dt;
    if (!w.hints.proofsRung && w.hints.proofsIdle >= cfg.hints.proofs) {
      w.hints.proofsRung = true;
      const r = rightness(w.proofs, cfg);
      const key = r.knot !== true ? 'plainDockKnot' : r.lay !== true ? 'plainDockLay'
        : w.harpoon.held !== 'own' ? 'plainDockLogNoHarpoon' : 'plainDockLog';
      addEntry(sim, key, events);
    }
  }
  if (w.glass.up && !w.glass.nailed) {
    w.hints.glassIdle += dt;
    const rungs = cfg.hints.glass;
    if (w.hints.glassRung < 1 && w.hints.glassIdle >= rungs[0]) { w.hints.glassRung = 1; addEntry(sim, 'plainDockGlass1', events); }
    if (w.hints.glassRung < 2 && w.hints.glassIdle >= rungs[1]) { w.hints.glassRung = 2; addEntry(sim, 'plainDockGlass2', events); }
    if (w.hints.glassRung < 3 && w.hints.glassIdle >= rungs[2]) { w.hints.glassRung = 3; addEntry(sim, 'plainDockGlass3', events); }
  } else {
    w.hints.glassIdle = 0;
  }
}

// ---- the cast-off scene (R10, Numbers) --------------------------------------------------------

function startCastOff(sim, events) {
  const { cfg, waves: w } = sim;
  w.scene = { kind: 'castoff', t: 0, length: cfg.castOff.length, skippable: true, held: {} };
}

const HELD = ['fire', 'jump', 'interact', 'skip'];

/** sim.js's scene stepper while cast-off plays (the whole frame, as every scene does, A4). */
export function stepDockScene(sim, input, dt, events) {
  const w = sim.waves;
  const s = w.scene;
  if (!s || s.kind !== 'castoff') return false;
  s.t += Math.max(0, dt || 0);
  const skip = HELD.some((k) => input && input[k]);
  if (skip || s.t >= s.length) {
    w.scene = null;
    w.stage = 4;
    events.push({ type: 'castOff' });
    events.push({ type: 'won', stats: { ...sim.stats } });
    sim.status = 'won';
  }
  return true;
}

// ---- the end: main.js reads sim.status 'won' as every other room's; no passage opens (R10: returns to the title) ----

/** The tavern's hush (R7, Numbers; cfg.tavern): within hushWithin metres of the bar's own spike
 * (PLACES.layTicketSpike - "the three lay tickets on the bar's spike", dockmap.js) sim.waves.hush
 * drops to 1 at once; stepping away eases it back to 0 over murmurBack seconds. Pure state only -
 * the ambient murmur bed itself is left for the art pass (dockcues.js's own header comment); this
 * is the mechanism ready for it to read once that bed exists, not an audible effect this pass.
 */
function stepTavernHush(sim, dt) {
  const { cfg, waves: w, player: p } = sim;
  const tav = cfg.tavern || { hushWithin: 3, murmurBack: 2 };
  const dx = p.x - PLACES.layTicketSpike.x;
  const dz = p.z - PLACES.layTicketSpike.z;
  const within = dx * dx + dz * dz <= tav.hushWithin * tav.hushWithin;
  const target = within ? 1 : 0;
  if (target >= w.hush || !(tav.murmurBack > 0)) w.hush = target;
  else w.hush = Math.max(target, w.hush - Math.max(0, dt || 0) / tav.murmurBack);
}

/** One frame (sim.js ENCOUNTERS.dock.step). Order: the scene (handled by sim.js before this runs), the inn's door, flight, hauls, dunk, scare, dawn, hints, the focus and E, the glass, the mate. */
export function stepDock(sim, dt, events, input) {
  const { cfg, waves: w } = sim;
  // a spoken line has its time and goes (as keep.js's stepKeep; nothing counted it down here, so a line once said stood for ever),
  // and Elijah's greeting's second line follows its first (talk.js stepSpeaker, as the court's and the castle's speakers)
  if (w.line) { w.line.left -= dt; if (w.line.left <= 0) w.line = null; }
  if (w.lineAfter && !(w.line && w.line.key === w.lineAfter.after)) { // the line it waits on has had its time (it is said now), or another speaker has spoken over it (it is dropped)
    const q = w.lineAfter; w.lineAfter = null; if (!w.line) { speak(sim, q.who, q.key, events); if (q.then && q.then.length) w.lineAfter = { who: q.who, key: q.then[0], after: q.key, then: q.then.slice(1) }; } // (a run of lines, Peleg's answers, each after the last)
  }
  stepSpeaker(sim, 'elijah', dt, events);
  stepTavernHush(sim, dt);
  stepDoor(sim, dt, events);
  stepStruck(sim, dt);
  stepHarpoonFlight(sim, dt, events);
  stepBoatBeat(sim, dt);
  if (w.harpoon.haul) {
    const done = stepHaul(w.harpoon, dt);
    if (done) onHaulDone(sim, events);
  }
  stepDunk(sim, dt, events);
  stepScare(sim, dt, events);
  stepDawn(sim, dt);
  stepHints(sim, dt, events);
  // E (the dock round): what E would act on is set every frame, so the use prompt shows (pages.prompt reads
  // waves.focus), and a fresh press - input.interact, one-shot from the E key or the touch hand - acts on it; then the
  // focus is read again so the prompt follows what the press changed. As keep.js's stepKeep and trail.js's stepTrail.
  w.focus = focusOf(sim);
  if (input && input.interact) {
    interact(sim, w.focus, events);
    w.focus = focusOf(sim);
  }
  if (w.glass.up) {
    stepCollar(w.glass, input ? input.moveX : 0, cfg, dt);
    if (stepHold(w.glass, cfg, dt)) { /* nailed goes true; the prompt changes, the player still presses E to drive it home */ }
  }
  if (w.mate) {
    const followZones = ['quay', 'pier', 'deck'];
    const zone = zoneAt(sim.player.x, sim.player.z) || 'quay';
    const missingList = proofsMissing(w.proofs, cfg);
    const lookTarget = w.kit === 'stowed' ? null : (missingList.length ? targetForMissing(missingList[0]) : null);
    const edgePos = zone === 'tavern' ? PLACES.tavernDoor : zone === 'underPier' ? PLACES.whaleboatSteps : null;
    stepMate(w.mate, sim.player, zone, followZones, lookTarget, edgePos, dt);
  }
}

function targetForMissing(which) {
  if (which === 'knot') return PLACES.knotBoard;
  if (which === 'lay') return PLACES.layTicketSpike;
  return PLACES.logBoat;
}

function onHaulDone(sim, events) {
  const { cfg, waves: w } = sim;
  const target = w.harpoon.stands ? w.harpoon.stands.target : null;
  if (target === 'boat') {
    takeLog(w.proofs);
    landHarpoon(w.harpoon, PLACES.contestMark, 'mark');
    noticeKey(sim, 'dockLog', events);
    events.push({ type: 'proof', proof: 'log', value: true });
    bumpProofsIdle(sim, true);
    return;
  }
  events.push({ type: 'harpoonHaul' });
  // The contest iron always comes home to the mark; once it is Queequeg's own it is simply back
  // in hand (nothing standing anywhere, ready to throw again at the boat or the scare's monster).
  if (w.harpoon.held === 'contest') landHarpoon(w.harpoon, PLACES.contestMark, 'mark');
  else w.harpoon.stands = null;
  if (w.contest.active && w.contestPhase === 'hauling') {
    if (contestFinished(w.contest)) {
      w.contestPhase = null;
      w.contest.active = false;
      w.nedIron = null;
      if (w.contest.won) {
        events.push({ type: 'contestWon' });
        speak(sim, 'ned', 'ned4', events);
        noticeKey(sim, 'dockHarpoon', events);
        w.stage = 1;
        w.harpoon.held = 'own';
        w.mate = createMate(PLACES.queequegWait);
      } else {
        speak(sim, 'ned', 'ned3', events);
      }
    } else {
      startNedRound(sim, events);
    }
  }
}
