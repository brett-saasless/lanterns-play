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
import { TAVERN_FIDDLER, TAVERN_FURNITURE } from './dockmap.js'; // quay-fixes R18: the inn's bystanders, where they sit
import { leafAngle } from './solidkit.js';
import { swingStep } from './solidkit.js';
import { aabb, firstBoxHit } from './solidkit.js'; // harpoon-collide: the one kit's swept segment, and its boxes
import { turnedBox, turnedRun } from './solidkit.js'; // nautilus-solid: the Nautilus's hull as boxes in her own frame
import { REVEAL, revealPose, revealScale } from './nautiluspose.js'; // nautilus-solid: her drawn pose (the one place nautilus.js poses her from, through dockart.js), so her boxes cannot drift from her drawing
import { FC_Y, FC_BREAK_Z, tavernLeafPose, cabinLeafPose, TAVERN_BARKEEP } from './dockmap.js'; // harpoon-collide: what a flying iron strikes
import { DOCK_NOTICE_TEMPLATES, DOCK_KNOT_NAMES, DOCK_LAY_NAMES } from './script.js';
import { createHarpoon, aim as aimHarpoon, throwIron, stepFlight, land as landHarpoon, startHaul, stepHaul, standIn } from './harpoon.js';
import { createContest, startContest, barrelAt, nedThrow, wardenThrow, finished as contestFinished, tally, splits, nedFlightAt } from './contest.js';
import { createProofs, takeKnot, takeLay, takeLog, readClipping, rightness, missing as proofsMissing, allRight } from './proofs.js';
import { createGlass, raise as raiseGlass, lower as lowerGlass, stepCollar, stepHold } from './doubloon.js';
import { createMate, stepMate } from './mate.js';
import { stepDawn } from './dawn.js';
import { createWeapon, carried, carryFist, carryWeapon, seatCarried, swapWeapon } from './weapon.js';
import { speak, addEntry } from './journal.js';
import { talkTo, greet, talkState, stepSpeaker } from './talk.js';
import { seatCarry } from './journey.js';
import { UNDER_PIER, LOG_BOAT, SCARE_KEEP_OUT, SCARE_SEA, scareSeenFrom } from './dockmap.js'; // sea-3 log-nautilus: the landing's floor, the log's boat, the reveal's open water
import { LADDERS, ladderAt, ladderHeight, ladderStair, seaAt, wetAt, SEA_SOLIDS, SWIM_BOUND, SWIM_EYE, LANDING_PILES, pierTopOnly } from './dockmap.js'; // dock-swim: the water, its ladders and what stops a swimmer
import { ladderLimit } from './climb.js';
import { stairHeight, STEP_UP } from './levels.js'; // dock-swim: the yard's ladder pace, reused for the dock's ladders
import { moveCircle } from './collide.js';
import { castBoxes, wardenBox, aboard, createCrewman, stepCrewman, CREW_STATIONS, MOVER_R } from './crew.js'; // post-merge: the people as solids, and the crew aboard
import { surfaceAt } from './surfaces.js';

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
    contestPhase: null, // null | 'nedThrowing' (Ned's turn: nedTurn) | 'nedThrown' (the warden's turn) | 'struck' (the warden's iron stands where it struck, STRUCK_STAND) | 'hauling'
    nedTurn: null, // (contest-ned) while contestPhase is 'nedThrowing': { round, hit, phase: 'turn' | 'wind' | 'throw' | 'flight' | 'landed', t, flight } (stepNedTurn)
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
    boatFarCool: 0, // quay-fixes R10: seconds before the boat's "too far" notice may come again on focus (it was boatFarSeen, never read); E always answers
    markCool: 0, // quay-fixes R7: seconds before markStand may come again (the dunkCool pattern: at most once a second)
    contestEnd: null, // quay-fixes R13: { ned, you } from a lost contest's end until the warden speaks to Ned again or leaves the pier's top
    crew: null, // (post-merge, the owner: "ned and qeequeg shoudl ocom on board the ship when the user does - but never get off the ship") once the warden first stands aboard after the contest is won: { ned, queequeg } (crew.js createCrewman), aboard for good
    doubloonSeen: false, // (post-merge) the doubloon's notice has been shown: the first time the glass comes up and the coin is first seen
    dunkCool: 0,
    hush: 0, // the tavern's murmur (R7, Numbers): 0 full, 1 hushed; see stepTavernHush
    door: { p: 0, settle: 0, hold: 0, angle: 0 }, // the Spouter-Inn's leaves (stepDoor): p 0 shut to 1 open, the rebound's seconds left, the dwell's, and the angle they stand at
    cabinDoor: { p: 0, settle: 0, hold: 0, angle: 0 }, // the captain's cabin's two leaves, the same
    tier: 'main', // which of the poop's two levels the collision is standing for: 'poop' on the poop deck (and the upper half of its stairs), 'sea' in the water or on a ladder's rungs (dock-swim), else 'main'
    swim: null, // dock-swim: while in the water or on a ladder's rungs (stepSwim): { t, air, afloat, dipT, splash }; null on the planks
    ladderAuto: null, // dock-swim: E's climb (interact on a ladder's focus): { id, left }, driven by dockMove until he stands on the planks
  };
}

// ---- floor and collision (security A3, as the castle's) ---------------------------------------

export function dockFloor(sim, x, z, y) {
  // dock-swim: a ladder's own rise (its stairs, no lower than the swimmer's floor) for a warden on it or stepping onto it within a
  // step's reach (levels.js's own rule); a falling warden goes past its rungs into the water. Then the sea's floor, then the plan's.
  const L = ladderAt(x, z, y);
  if (L) {
    const h = ladderHeight(L, x, z);
    if (ladderOut(L, x, z) <= 0) return h; // on the planks past its head
    const grounded = !sim.player || sim.player.grounded;
    if (grounded && h <= y + STEP_UP) return Math.max(h, swimFloor(sim));
  }
  if (seaAt(x, z)) return swimFloor(sim);
  return floorZoneAt(x, z, y).floor;
}

export function dockGround(sim) {
  const w = sim.waves;
  const pl = sim.player;
  const under = floorZoneAt(pl.x, pl.z, pl.y).under;
  // the dock round: the poop's deck and the cabin under it share a footprint; above the half height of the poop's stairs the
  // collision is the poop's (its breastwork, the binnacle), below it the main deck's and the cabin's (the bulkhead, the doors, the furniture)
  // dock-swim: in the water, what stops a swimmer; on the landing under the pier, its own piles and not the planks' west rail overhead
  const tier = wetAt(pl.x, pl.z, pl.y) ? 'sea' : under === 'underPier' ? 'landing' : pl.y > DECK_Y + POOP_TIER_UP ? 'poop' : 'main';
  if (under !== w.under || tier !== w.tier) {
    w.under = under; w.tier = tier;
    sim.boxes = dockBoxes(sim.cfg, w);
  }
}

/** Live collision: the plan's walls, rails and named props - all always solid; nothing swaps by floor on the dock (the stage under the pier and the deck are reached by their own ramps, not a door) - and the Spouter-Inn's two door leaves at the angle they stand at this frame (the dock round: solid shut, swinging and open, as the castle's are). */
export function dockBoxes(cfg, w) {
  if (w && w.tier === 'sea') return [...cfg.boxes.filter((b) => SEA_KINDS.includes(b.kind)), ...SEA_SOLIDS, ...nautilusSwimBoxes(cfg, w)]; // dock-swim: at the water's level (nautilus-solid: and her hull while she is up)
  const poop = !!w && w.tier === 'poop';
  const landing = !!w && w.tier === 'landing'; // dock-swim (dockmap.js LANDING_PILES)
  const out = cfg.boxes.filter((b) => (poop ? !(typeof b.kind === 'string' && b.kind.startsWith('cabin')) : !POOP_ONLY.includes(b.kind)) && !(landing && pierTopOnly(b)));
  if (landing) out.push(...LANDING_PILES);
  // post-merge (the owner: "all characters are solid and should follow collision rules"): the dock's people where they stand
  // this step (crew.js castBoxes: Elijah, Ned, Queequeg; Peleg on the poop's level only); the chandler, the barkeep and the fiddler are cfg.boxes' own
  for (const b of castBoxes(w)) if (!!b.poopOnly === poop) out.push(b);
  tavernLeafBoxes(w && w.door ? w.door.angle || 0 : 0, out);
  if (!poop) cabinLeafBoxes(w && w.cabinDoor ? w.cabinDoor.angle || 0 : 0, out); // the cabin's doors stand under the poop's deck: nothing of them is in the way up there
  return out;
}
const POOP_TIER_UP = 1.3; // metres over the main deck: past this the warden is on the poop's level (the forecastle is 1.2 m up and is not)
/** dock-swim: the plan's own kinds that stand down into the water (the Pequod's sides, the inn's walls); the rest stand on the planks. */
const SEA_KINDS = Object.freeze(['hull', 'wall']);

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
  // the bare hands in hand, the carbine slung on the warden's back (the owner, 2026-11-30): he walks the quay bare-handed
  seatCarried(sim, [createWeapon(cfg, cfg.weapons.fist), createWeapon(cfg, cfg.weapons.carbine)]);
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

/** Drops the carbine at signing on (R3): the hands and the harpoon are carried on; the next on Q comes to hand if the carbine was in it. */
function stowCarbine(sim) {
  seatCarried(sim, carried(sim).filter((x) => x && x.name !== 'carbine'));
  if (!sim.weapon) seatCarried(sim, [createWeapon(sim.cfg, sim.cfg.weapons.fist)]);
  sim.waves.kit = 'stowed';
}

/** The contest iron to hand at Ned's word: any earlier contest iron goes back to the rack; the hands (and the carbine, slung) stay carried. */
function contestIronToHand(sim) {
  const rest = carried(sim).filter((x) => x && x.name !== 'harpoon');
  seatCarried(sim, rest.length ? rest : [createWeapon(sim.cfg, sim.cfg.weapons.fist)]);
  carryFist(sim);
  const iron = createWeapon(sim.cfg, sim.cfg.weapons.harpoon);
  carryWeapon(sim, iron); // at its place on Q (cfg.weaponOrder)
  swapWeapon(sim, 'harpoon');
  iron.cooldown = 0; // put in hand by Ned, not drawn: ready at once, as it always was
}

/** The contest won: the hands come up and Queequeg's harpoon goes on the warden's back, drawn on Q (or key 7 back to the hands). */
function harpoonToBack(sim, events) {
  carryFist(sim);
  if (sim.weapon && sim.weapon.name !== 'fist' && swapWeapon(sim, 'fist')) events.push({ type: 'swap', weapon: sim.weapon.name });
}

// ---- focus (what E would act on) -------------------------------------------------------------

/**
 * The clippings round (the owner, 2026-11-30: "it is hard to find the newspaper clipping and to get teh read cta to flash"): a
 * clipping is offered from a little further than the interact reach (3 m, not 2.3) and in a wider cone (cosine 0.7, 46 degrees
 * either side, not 37). Scoring is unchanged, so of two candidates the one nearer the middle of the view still wins.
 */
const CLIPPING_REACH = 3; const CLIPPING_CONE = 0.7;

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
  const pull = standHaulFocus(w);
  if (pull) return pull; // harpoon-collide: while the iron stands in a wall, a post or a hull, E hauls it home, whatever else is near
  if (wetAt(pl.x, pl.z, pl.y)) return ladderFocus(sim); // dock-swim: in the water the one other thing E acts on is a ladder before him (read from where he is, as the floors are)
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
  const consider = (cand, x, z, reach, near = null, cone = ic.cone) => {
    const dx = x - pl.x; const dz = z - pl.z; const d = Math.hypot(dx, dz);
    if (d > reach) return;
    const cos = d < 0.25 ? 1 : (dx * fx + dz * fz) / d;
    if (cos < cone) return;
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
    for (const spot of LAY_SPOTS) if (spot.key !== w.proofs.lay) consider({ kind: 'lay', verb: 'take', key: spot.key }, spot.x, spot.z, ic.reach); // (the tavern-fiddler round: the ticket held is gone from the spike, so it is not offered there)
  }
  for (const c of CLIPPINGS) {
    if (w.proofs.clippings.includes(c.key)) continue;
    consider({ kind: 'clipping', verb: 'read', key: c.key }, c.x, c.z, CLIPPING_REACH, null, CLIPPING_CONE); // (the clippings round) a little further and wider than the rest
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
  // quay-fixes R17: once the right knot (the bowline) is held every peg is inert: aimed at the board nothing is offered (as
  // at the held knot's own empty peg), and interact refuses a knot focus; a wrong knot held can still be swapped as before
  if (best) return best.kind === 'knot' && (best.name === w.proofs.knot || rightness(w.proofs, cfg).knot === true) ? null : best;
  // quay-fixes R18: the bystanders answer Speak with one line each, considered only when nothing to take, read or haul and no
  // main speaker is in focus: the inn's sailors, its fiddler and its barkeep (with the chandler's 20 degree cone, so the spike
  // beside him keeps its tickets), and Queequeg from the pier's top before he is won.
  if (open && zone === 'tavern') {
    for (const p of TAVERN_FURNITURE) if (p.kind === 'bench') consider({ kind: 'sailor', verb: 'speak' }, p.x, p.z, BYSTANDER_REACH);
    consider({ kind: 'fiddler', verb: 'speak' }, TAVERN_FIDDLER.x, TAVERN_FIDDLER.z, BYSTANDER_REACH);
    const dx = TAVERN_BARKEEP.x - pl.x; const dz = TAVERN_BARKEEP.z - pl.z; const d = Math.hypot(dx, dz);
    if (d < 0.25 || (dx * fx + dz * fz) / d >= CHANDLER_CONE) consider({ kind: 'barkeep', verb: 'speak' }, TAVERN_BARKEEP.x, TAVERN_BARKEEP.z, CHANDLER_REACH);
  }
  if (open && zone === 'pier' && w.stage < 1 && !w.mate) consider({ kind: 'queequeg', verb: 'speak' }, PLACES.queequegWait.x, PLACES.queequegWait.z, BYSTANDER_REACH);
  if (best) return best;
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
  if (!miss.length) out.push('peleg3', 'pelegMast'); // all three right: owned one by one, then "Sign there", then (quay-fixes R15) the gold on the mainmast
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

/**
 * (contest-ned, the owner 2026-11-30, about 21:20 PST: "when shooting harpoons with ned he should take teh first turn each
 * round and miss on the the last one") a round opens on Ned's turn, seen: he turns to the sea, winds, throws, and his iron
 * flies its arc to the round's cask (stepNedTurn). His result is the same fixed table (cfg.contest.nedHits: hit, hit, miss),
 * recorded when the iron lands, not when the round opens; the warden's turn opens a beat after that (openWardenTurn).
 */
function startNedRound(sim, events) {
  const { cfg, waves: w } = sim;
  const i = w.contest.round;
  w.contestPhase = 'nedThrowing';
  w.nedTurn = { round: i, hit: !!cfg.contest.nedHits[i], phase: 'turn', t: 0, flight: null };
  if (i > 0) noticeKey(sim, 'nedThrows', events); // (round 1 opens with contestIron's notice, and the warden is facing Ned: he just spoke to him)
  // (ned2's "Fair throw" also covers Ned's own good first throws, visually.) The newest line wins and lines never stack, so said
  // here it replaced ned1 in the very step ned1 was spoken, and Ned's challenge was never seen: it follows ned1 now (stepDock).
  if (i === 0) { if (w.line && w.line.key === 'ned1') w.lineAfter = { who: 'ned', key: 'ned2', after: 'ned1' }; else speak(sim, 'ned', 'ned2', events); }
}

/** (contest-ned) The seconds each step of Ned's turn lasts (cfg.contest.ned), the flight's by round. */
function nedTurnSpan(cfg, turn) {
  const N = cfg.contest.ned;
  if (turn.phase === 'turn') return N.turnS;
  if (turn.phase === 'wind') return N.windS;
  if (turn.phase === 'throw') return N.throwS;
  if (turn.phase === 'flight') return turn.flight.T;
  return N.beatS; // 'landed'
}

/**
 * (contest-ned) One frame of Ned's turn: each step takes its own time and what is left of dt carries into the next, so a
 * long frame cannot stretch or skip one (the iron is released, and lands, on the step it is due).
 */
function stepNedTurn(sim, dt, events) {
  const { cfg, waves: w } = sim;
  if (w.contestPhase !== 'nedThrowing' || !w.nedTurn) return;
  const turn = w.nedTurn; let left = Math.max(0, dt || 0);
  for (let guard = 0; guard < 6 && w.nedTurn === turn; guard++) {
    const span = nedTurnSpan(cfg, turn); const use = Math.min(left, span - turn.t);
    const t0 = turn.t; turn.t += use; left -= use;
    if (turn.phase === 'flight' && use > 0 && nedIronStrikes(sim, events, t0)) return; // (post-merge) his iron meets the solids too
    if (turn.t < span - 1e-9) return;
    turn.t = 0;
    if (turn.phase === 'turn') turn.phase = 'wind';
    else if (turn.phase === 'wind') turn.phase = 'throw';
    else if (turn.phase === 'throw') releaseNedIron(sim, events, left);
    else if (turn.phase === 'flight') landNedIron(sim, events);
    else openWardenTurn(sim, events);
  }
}

/** (contest-ned) Where Ned's iron goes in for this round: the round's cask as it will be when the iron gets there (NED_IRON). */
function nedAim(cfg, round, hit, at) {
  const b = barrelAt(round, at, cfg); const o = hit ? NED_IRON.hit : NED_IRON.miss;
  return { x: b.x + o.dx, y: hit ? b.y + o.dy : Math.min(b.y + o.dy, SEA_Y + 0.1), z: b.z + o.dz };
}

/** (contest-ned) The iron leaves Ned's hand, over his shoulder on the side toward the cask, on an arc to where it goes in. */
function releaseNedIron(sim, events, late) {
  const { cfg, waves: w } = sim; const turn = w.nedTurn; const N = cfg.contest.ned;
  const T = N.flight[turn.round] || N.flight[N.flight.length - 1];
  const to = nedAim(cfg, turn.round, turn.hit, sim.time + T - late);
  const nx = to.x - PLACES.nedStand.x; const nz = to.z - PLACES.nedStand.z; const n = Math.hypot(nx, nz) || 1;
  const fx = nx / n; const fz = nz / n; // facing the cask; his own +x (handSide) is (-fz, fx) (post-merge: from his drawn hand at the javelin's release)
  const from = { x: PLACES.nedStand.x + fx * N.handFwd - fz * N.handSide, y: N.handY, z: PLACES.nedStand.z + fz * N.handFwd + fx * N.handSide };
  turn.flight = { from, to, T, g: N.gravity };
  turn.phase = 'flight';
  events.push({ type: 'contestRound', round: turn.round, who: 'ned', x: from.x, y: from.y, z: from.z }); // his throw's rush (dockcues.js)
}

/** (contest-ned) Ned's iron lands: his result is recorded now, his iron stands (or floats) where it went in, and its cue sounds. */
function landNedIron(sim, events) {
  const { cfg, waves: w } = sim; const turn = w.nedTurn;
  nedThrow(w.contest, cfg);
  const i = turn.round; const hit = !!w.contest.nedStuck[i];
  w.nedIron = { round: i, hit };
  turn.phase = 'landed';
  const at = turn.flight.to;
  // each its own cue (sounds.js, dockcues.js; the owner's CF3a): barrelHit a wooden thunk, barrelMiss a splash, Ned's and the warden's alike
  events.push(hit ? { type: 'barrelHit', who: 'ned', round: i, x: at.x, y: at.y, z: at.z } : { type: 'barrelMiss', who: 'ned', round: i, on: 'sea', x: at.x, y: at.y, z: at.z });
  if (!hit) speak(sim, 'ned', 'nedWide', events); // (contest-ned, for the owner's review) his grunt at the miss
}

/**
 * (post-merge, the brief's item 1) Ned's iron on its arc meets the same solids as the warden's (ironSolids, solidkit's
 * firstBoxHit), swept from where it was at `t0` to where it is now. When one stands in its way, the iron stands in it at
 * its flight's angle (waves.nedIron.solid: STAND.embed past the face), his throw is the round's miss whatever his table
 * says (no iron in the cask, so nothing for the warden to split), and his turn goes on to its beat as after any landing.
 * True when it struck. His real arcs from his stand to the three casks clear every solid (tests/contestsolids.test.js).
 */
function nedIronStrikes(sim, events, t0) {
  const { cfg, waves: w } = sim; const turn = w.nedTurn; const f = turn.flight;
  const a = nedFlightAt(f, t0); const b = nedFlightAt(f, turn.t);
  const hit = firstBoxHit(a, b, ironSolids(cfg, w));
  if (!hit) return false;
  const dx = b.x - a.x; const dy = b.y - a.y; const dz = b.z - a.z; const L = Math.hypot(dx, dy, dz) || 1;
  const dir = { x: dx / L, y: dy / L, z: dz / L };
  const at = { x: hit.at.x + dir.x * STAND.embed, y: hit.at.y + dir.y * STAND.embed, z: hit.at.z + dir.z * STAND.embed };
  const i = turn.round;
  nedThrow(w.contest, cfg, false);
  w.nedIron = { round: i, hit: false, solid: { ...at, dx: dir.x, dy: dir.y, dz: dir.z, kind: hit.box.kind } };
  turn.phase = 'landed'; turn.t = 0;
  events.push({ type: 'harpoonStick', who: 'ned', x: at.x, y: at.y, z: at.z, kind: hit.box.kind });
  speak(sim, 'ned', 'nedWide', events);
  return true;
}

/** (contest-ned) A beat after Ned's iron lands, the warden's turn opens: fire may throw now. */
function openWardenTurn(sim, events) {
  const w = sim.waves;
  w.nedTurn = null;
  w.contestPhase = 'nedThrown';
  noticeKey(sim, 'yourThrow', events);
}

function startContestAt(sim, events) {
  const { waves: w } = sim;
  startContest(w.contest);
  w.nedIron = null; // (contest-ned) a restarted contest: fresh barrels, and Ned's iron is in his hand again
  w.harpoon = { ...w.harpoon, held: 'contest' };
  contestIronToHand(sim);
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
  if (focus.kind === 'ladder') { w.ladderAuto = { id: focus.id, left: LADDER_AUTO_S }; return; } // dock-swim: E climbs it (dockMove drives the climb)
  if (focus.kind === 'chandler') { speakChandler(sim, events); return; }
  if (BYSTANDER_LINES[focus.kind]) { speak(sim, focus.kind, BYSTANDER_LINES[focus.kind], events); return; } // quay-fixes R18
  if (focus.kind === 'boatFar') { noticeKey(sim, boatFarKey(w), events); return; } // quay-fixes R10: E always answers
  if (focus.kind === 'ned') {
    if (w.contest.active) return; // a round is already live: fire throws, Speak does nothing mid-round
    w.contestEnd = null; // quay-fixes R13: a fresh "Round 1 of 3" replaces the lasting end line
    startContestAt(sim, events);
    return;
  }
  if (focus.kind === 'knot') {
    if (rightness(w.proofs, cfg).knot === true) return; // quay-fixes R17: belt and braces for a queued press: the bowline held, the pegs are inert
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
  if (focus.kind === 'iron') { haulStanding(sim); return; } // harpoon-collide
  if (focus.kind === 'glass') {
    if (focus.verb === 'raiseGlass') {
      raiseGlass(w.glass); events.push({ type: 'glassUp' });
      // (quay-fixes R15: the doubloon notice is said on the warden's first approach to the mast after signing on, stepDoubloon;
      // it was said here, the first time the glass came up, which a first-timer never reached)
      return;
    }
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
  if (w.contestPhase === 'nedThrowing') return false; // (contest-ned) Ned's turn comes first: fire is refused until his iron has landed
  if (w.swim || wetAt(pl.x, pl.z, pl.y)) return false; // dock-swim: in the water or on a ladder's rungs both hands are busy: fire does nothing
  if (ironStanding(w)) return false; // harpoon-collide: there is one iron, and it stands in a solid; the prompt reads "Haul"
  if (w.harpoon.held === 'contest' && !within(pl, PLACES.contestMark.x, PLACES.contestMark.z, MARK_RADIUS)) { // off the mark: the round pauses
    // quay-fixes R7: say why, at most once a second (markCool, the dunkCool pattern); never in Ned's turn (refused above)
    if (!(w.markCool > 0)) { noticeKey(sim, 'markStand', events); w.markCool = 1.0; }
    return false;
  }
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
  const list = [PLACES.gangwayFoot, PLACES.pelegSeat]; // (quay-fixes R7: the empty mark is no longer a figure that stays the arm; it is drawn flat on the planks)
  if (w.mate) list.push({ x: w.mate.x, z: w.mate.z });
  list.push(CHANDLER, TAVERN_BARKEEP); // harpoon-collide: the two men who stand in the collision as boxes; the iron never strikes them, so the arm is stayed
  return list;
}

/** One frame of an in-flight iron: tests against the live contest round's barrel, the log boat, and every solid (the Nautilus's hull among them while she is up). */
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
    // (post-merge, the brief's item 1) a contest iron meets the same solids as any other throw (harpoon-collide's ironSolids,
    // through solidkit's firstBoxHit): a wall, a post or a hull nearer along this frame's path than the cask takes it. It is the
    // round's miss, and the iron stands in the solid until E hauls it (or the auto-recall does); a deck is the planks' miss.
    const solid = from ? firstBoxHit(from, p, ironSolids(cfg, w)) : null;
    const caskT = d <= cfg.contest.hitRadius && from ? Math.hypot(q.x - from.x, q.y - from.y, q.z - from.z) / (Math.hypot(p.x - from.x, p.y - from.y, p.z - from.z) || 1) : Infinity;
    if (solid && solid.t < caskT) {
      if (isNautilus(solid.box)) { clangOff(sim, from, p, solid, events); return; } // nautilus-solid: never reached (the contest is over before the log can raise her), but the rule is the same: it clangs off
      if (solid.box.kind === 'deckBody') { landHarpoon(w.harpoon, solid.at, 'ground'); finishWardenThrow(sim, false, events, solid.at); return; }
      const at = standInSolid(sim, from, p, solid, events);
      finishWardenThrow(sim, false, events, at, 'solid');
      return;
    }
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
  // nautilus-solid: the Nautilus is no longer a 2.5 m ring about her middle that took the iron in ('monster'); her hull is
  // boxes among the solids (ironSolids, nautilusBoxes), and an iron that meets them clangs off (strikeSolid, clangOff)
  if (strikeSolid(sim, from, p, events)) return; // harpoon-collide: the first solid along its path this frame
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

// ---- harpoon-collide: the iron meets solids, and stands in them ------------------------------------------------------
/**
 * The owner, 2026-11-30, about 21:25 PST: "the harpoon should be effected by collisions. if thrown at a wall it should stick
 * to the wall until pulled pack". A flying iron is tested along its whole path a frame (solidkit.js firstBoxHit, the one
 * kit's swept segment) against every solid (ironSolids), after the contest's cask and the log's boat (the Nautilus is among the solids now, and an iron clangs off her: clangOff), and
 * before the ground and the sea (ironDown). In an upright solid it stands: its point STAND.embed past the face along its
 * flight, at its flight's angle, with the stick's thunk, until E hauls it home (standHaulFocus: "Haul"). While it stands no
 * second iron is thrown (there is one). It is hauled home by itself after STAND.max seconds, or as soon as the warden is
 * STAND.far metres from it, so it is never lost. In a door leaf it rides the leaf (stepStanding). The decks are the ship's
 * ground: an iron that comes down on one lands as on the quay, and is hauled home as before.
 * embed: metres the point goes in. max, far: the auto-haul. taut: seconds the line draws taut before the iron comes away
 * (harpoonview.js reads it). speed: metres a second it comes home on the line after that, between haul.min and haul.max seconds.
 */
export const STAND = Object.freeze({ embed: 0.04, max: 20, far: 25, taut: 0.5, speed: 8, haul: Object.freeze({ min: 0.6, max: 2.5 }) });
const IRON_SKIP = new Set(['edge', 'chandler', 'barkeep']); // the plan's boundary is never drawn; the two men are people, and the iron never strikes a person
const SHIP_PROPS = Object.freeze({ mastBase: DECK_Y, tryworks: DECK_Y, mizzenMast: DECK_Y, foreMast: DECK_Y, tiller: POOP_Y, windlass: FC_Y, bell: FC_Y }); // the deck each stands on
const SHIP_RAIL = 0.15 + 0.9; // the hull's planking stands 0.15 m over its deck and the rail's cap 0.9 m over that (engine/pequod.js WATERWAY, RAIL_H)
const HULL_FOOT = SEA_Y - 0.6;
const shipDeckAt = (z) => (z >= POOP_BREAK_Z ? POOP_Y : z <= FC_BREAK_Z ? FC_Y : DECK_Y);
let ironStatic = null; let ironStaticOf = null;

/**
 * The boxes a flying iron strikes, in world heights: cfg.boxes (every level's at once: the iron is on no tier) read through
 * the one kit's aabb, and the doors' leaves at their angles this frame (tavernLeafBoxes, cabinLeafBoxes, as dockBoxes). The
 * collision list is flat (the warden's), so each box is stood at its real height here: the ship's props on their decks;
 * the hull from under the water to its rail's cap, solid to its planking's top and the cap above (its rail is open between);
 * the poop's breastwork and the cabin's bulkhead each on their own level; the masts to their heads; the decks themselves
 * ('deckBody', the ship's ground). A rail ('rail') is struck where it is drawn (engine/dock.js: its posts every 1.8 m or
 * less, its mid-rail and its cap), not in the air between. Never the plan's undrawn edges, and never a person.
 */
export function ironSolids(cfg, w) {
  if (ironStaticOf !== cfg.boxes) { ironStatic = ironStaticBoxes(cfg.boxes); ironStaticOf = cfg.boxes; }
  const out = ironStatic.slice();
  tavernLeafBoxes(w && w.door ? w.door.angle || 0 : 0, out);
  cabinLeafBoxes(w && w.cabinDoor ? w.cabinDoor.angle || 0 : 0, out);
  if (w && w.scare) out.push(...nautilusBoxes(cfg, w.scare)); // nautilus-solid: her hull while she is up
  return out;
}

function ironStaticBoxes(boxes) {
  const out = [];
  const lift = (b, y0, y1, kind = b.kind) => out.push({ ...aabb(b.minX, b.maxX, b.minZ, b.maxZ, y1, kind, y0), ...(b.id != null ? { id: b.id } : {}) });
  for (const b of boxes) {
    if (IRON_SKIP.has(b.kind)) continue;
    if (b.kind === 'rail') { railParts(b, out); continue; }
    if (b.kind === 'hull') {
      if (b.minX < 3.55) continue; // the gangway's closed head: no hull there
      const top = shipDeckAt(b.z) + 0.15;
      lift(b, HULL_FOOT, top);
      lift(b, shipDeckAt(b.z) + SHIP_RAIL - 0.1, shipDeckAt(b.z) + SHIP_RAIL, 'hullRail');
      continue;
    }
    if (b.kind === 'breastwork') { lift(b, POOP_Y, POOP_Y + 1.0); continue; }
    if (b.kind === 'cabinWall' && !(b.minY > 0)) { lift(b, DECK_Y, POOP_Y); continue; }
    if (b.kind === 'break') { lift(b, DECK_Y, FC_Y + 1.0); continue; }
    if (b.kind === 'ladder') { lift(b, DECK_Y, b.maxZ < -20 ? FC_Y : POOP_Y); continue; }
    if (b.kind in SHIP_PROPS) { lift(b, SHIP_PROPS[b.kind], SHIP_PROPS[b.kind] + b.h); continue; }
    out.push(b); // the quay's and the inn's, at y 0; and the cabin's, already at its deck
  }
  // the masts (engine/pequod.js: the main 12 m over the deck, the fore 11.2, the mizzen 10 over the poop)
  for (const [m, top] of [[PLACES.mast, DECK_Y + 12], [PLACES.foreMast, DECK_Y + 11.2], [PLACES.mizzenMast, POOP_Y + 10]]) out.push(aabb(m.x - 0.25, m.x + 0.25, m.z - 0.25, m.z + 0.25, top, 'mast', DECK_Y));
  // the decks: the main deck over her hull's footprint, the forecastle stepping in down the bow's taper, the poop's planking over the cabin
  out.push(aabb(4, 14, FC_BREAK_Z, 0, DECK_Y, 'deckBody', HULL_FOOT));
  for (const [x0, x1, z0, z1] of [[4.3, 13.7, -32.5, FC_BREAK_Z], [5.2, 12.8, -34.5, -32.5], [6.4, 11.6, -36.2, -34.5]]) out.push(aabb(x0, x1, z0, z1, FC_Y, 'deckBody', HULL_FOOT));
  out.push(aabb(4, 14, POOP_BREAK_Z, 0, POOP_Y, 'deckBody', POOP_Y - 0.24));
  return out;
}

/** A rail's parts where engine/dock.js draws them on its box: a 0.12 m post every 1.8 m or less, the mid-rail (0.5 to 0.58 m), the cap (its top 0.1 m). Pushed onto `out`. */
function railParts(b, out) {
  const alongX = b.maxX - b.minX >= b.maxZ - b.minZ;
  const len = alongX ? b.maxX - b.minX : b.maxZ - b.minZ;
  const cx = (b.minX + b.maxX) / 2; const cz = (b.minZ + b.maxZ) / 2;
  const n = Math.max(1, Math.ceil(len / 1.8));
  for (let i = 0; i <= n; i++) {
    const t = (alongX ? b.minX : b.minZ) + Math.min(len - 0.06, Math.max(0.06, (len * i) / n));
    const [px, pz] = alongX ? [t, cz] : [cx, t];
    out.push(aabb(px - 0.06, px + 0.06, pz - 0.06, pz + 0.06, b.h - 0.08, 'railPost'));
  }
  const run = (y0, y1, half, kind) => out.push(alongX ? aabb(b.minX, b.maxX, cz - half, cz + half, y1, kind, y0) : aabb(cx - half, cx + half, b.minZ, b.maxZ, y1, kind, y0));
  run(0.5, 0.58, 0.035, 'railMid');
  run(b.h - 0.1, b.h, 0.08, 'railCap');
  return out;
}

/** The first solid on the iron's path this frame, from `from` to `p`: it stands in it (or, on a deck, lands as on the ground). True when it struck. */
function strikeSolid(sim, from, p, events) {
  const { cfg, waves: w } = sim;
  if (!from) return false;
  const hit = firstBoxHit(from, p, ironSolids(cfg, w));
  if (!hit) return false;
  if (isNautilus(hit.box)) { clangOff(sim, from, p, hit, events); return true; } // nautilus-solid: steel plate; it never stands in her
  if (hit.box.kind === 'deckBody') { // the ship's ground: as the quay's (ironDown), hauled home at once
    landHarpoon(w.harpoon, hit.at, 'ground');
    startHaul(w.harpoon, cfg.weapons.harpoon.haulTime);
    return true;
  }
  standInSolid(sim, from, p, hit, events);
  return true;
}

/** The iron stands in the solid `hit` (firstBoxHit's) on its path from `from` to `p`: STAND.embed past the face, at its flight's angle; its cue. Returns where. */
function standInSolid(sim, from, p, hit, events) {
  const w = sim.waves;
  const dx = p.x - from.x; const dy = p.y - from.y; const dz = p.z - from.z; const L = Math.hypot(dx, dy, dz) || 1;
  const dir = { x: dx / L, y: dy / L, z: dz / L };
  const at = { x: hit.at.x + dir.x * STAND.embed, y: hit.at.y + dir.y * STAND.embed, z: hit.at.z + dir.z * STAND.embed };
  standIn(w.harpoon, at, dir, hit.box);
  if (hit.box.kind === 'leaf') w.harpoon.stands.rotY = leafRotY(w, hit.box);
  events.push({ type: 'harpoonStick', x: at.x, y: at.y, z: at.z, kind: hit.box.kind });
  return at;
}

// ---- nautilus-solid: her hull is solid, and an iron clangs off it ---------------------------------------------------
/**
 * The owner, 2026-12-01: "the nautilis is solid and has colissions. the harboon should clang off of it and not penetrate and
 * stick into it". While she is up (the rise, the hold and the sink: revealPose's `shown`), the Nautilus is seven boxes in her
 * own frame (solidkit.js turnedBox), posed exactly as nautilus.js draws her (dockart.js revealPose at waves.scare's phase
 * and phaseT, her place and heading, slide and pitch, scaled by revealScale): four along the spindle (the stern's taper, the
 * straight middle, the bow's taper in two), the ram's proud spur, the wheelhouse and the lantern's cage. Each taper's box
 * stands at the spindle's radius a set way along it (NAUTILUS_TAPER_AT), so it is neither a fat block past her point nor
 * hollow at her shoulder. When she is gone there are none.
 * Metres in her model frame (x along her, the nose +x; y up; z across), from REVEAL.spindle and nautilus.js (WH, LANTERN, RAM).
 */
const NS = REVEAL.spindle; const NR = REVEAL.halfH;
const nautilusR = (s) => NR * (1 - s) * (1 + NS.taper * s); // the taper's radius a fraction s of the way from the shoulder to the point (nautilus.js spindleR)
export const NAUTILUS_TAPER_AT = Object.freeze({ stern: 0.4, bow: 0.3, bowPoint: 0.7 });
export const NAUTILUS_HULL = Object.freeze([
  Object.freeze({ kind: 'nautilusHull', part: 'stern', x0: NS.stern, x1: NS.mid0, r: nautilusR(NAUTILUS_TAPER_AT.stern) }),
  Object.freeze({ kind: 'nautilusHull', part: 'middle', x0: NS.mid0, x1: NS.mid1, r: NR }),
  Object.freeze({ kind: 'nautilusHull', part: 'bow', x0: NS.mid1, x1: (NS.mid1 + NS.bow) / 2, r: nautilusR(NAUTILUS_TAPER_AT.bow) }),
  Object.freeze({ kind: 'nautilusHull', part: 'bowPoint', x0: (NS.mid1 + NS.bow) / 2, x1: NS.bow, r: nautilusR(NAUTILUS_TAPER_AT.bowPoint) }),
  Object.freeze({ kind: 'nautilusRam', part: 'ram', x0: NS.bow, x1: NS.ram, y0: -0.32, y1: 0.32, hz: 0.25 }), // the spur clear of the bow's point (nautilus.js RAM: 1.25 tall by 0.95 wide at its root, 0.62 m, to nothing at 11 m)
  Object.freeze({ kind: 'nautilusTower', part: 'wheelhouse', x0: 1.75, x1: 4.65, y0: 1.5, y1: 2.46, hz: 0.62 }), // nautilus.js WH: x 3.2 either side 1.45, 0.62 across, its dome's top 2.46 m over her axis
  Object.freeze({ kind: 'nautilusTower', part: 'lantern', x0: -1.87, x1: -0.93, y0: 1.8, y1: 3.24, hz: 0.47 }), // nautilus.js LANTERN: x -1.4, foot 1.86 m, the cage and cap at 1.3 times, 1.38 m tall and 0.47 m about
]);
const NAUTILUS_UP = Object.freeze(['rise', 'hold', 'sink']);
const isNautilus = (box) => typeof box.kind === 'string' && box.kind.startsWith('nautilus');

/** Her frame now, or null when she is not up: { o (her middle, slide counted), ex (her nose), ey (her up), ez (across), k (scale), pose }. As nautilus.js: turned atan2(-nz, nx) about y, pitched nose up about her own z. */
export function nautilusFrame(cfg, sc) {
  if (!sc || !sc.armed || sc.played || !NAUTILUS_UP.includes(sc.phase) || !cfg.scare) return null;
  const S = cfg.scare; const P = revealPose(sc.phase, sc.phaseT || 0, S);
  if (!P.shown) return null;
  const nx = Number.isFinite(sc.nx) ? sc.nx : 1; const nz = Number.isFinite(sc.nz) ? sc.nz : 0;
  const c = Math.cos(P.pitch); const s = Math.sin(P.pitch);
  return {
    o: { x: sc.x + nx * P.slide, y: SEA_Y + P.y, z: sc.z + nz * P.slide },
    ex: { x: c * nx, y: s, z: c * nz }, ey: { x: -s * nx, y: c, z: -s * nz }, ez: { x: -nz, y: 0, z: nx },
    k: revealScale(S), pose: P,
  };
}

/** Her boxes now (turnedBox, kind 'nautilusHull' | 'nautilusRam' | 'nautilusTower', with `part`), or [] when she is not up. */
export function nautilusBoxes(cfg, sc) {
  const F = nautilusFrame(cfg, sc);
  if (!F) return [];
  const k = F.k;
  return NAUTILUS_HULL.map((b) => {
    const y0 = b.r != null ? -b.r : b.y0; const y1 = b.r != null ? b.r : b.y1; const hz = b.r != null ? b.r : b.hz;
    return turnedBox(F.o, F.ex, F.ey, F.ez, b.x0 * k, b.x1 * k, y0 * k, y1 * k, -hz * k, hz * k, { kind: b.kind, part: b.part });
  });
}

/** What a swimmer meets of her: each box's band at the sea's surface (NAUTILUS_SWIM, metres under and over SEA_Y) cut into world boxes every NAUTILUS_SWIM.step metres (solidkit.js turnedRun). [] when she is not up. */
export const NAUTILUS_SWIM = Object.freeze({ under: 1.2, over: 0.5, step: 0.6 });
export function nautilusSwimBoxes(cfg, w) {
  const out = [];
  for (const b of nautilusBoxes(cfg, w && w.scare)) turnedRun(b, SEA_Y - NAUTILUS_SWIM.under, SEA_Y + NAUTILUS_SWIM.over, NAUTILUS_SWIM.step, 'nautilus', out);
  return out;
}

/** One frame: while the warden swims and she is up (or has just gone), his collision is rebuilt so it follows her hull, then drops it. */
function stepNautilusSolid(sim) {
  const w = sim.waves;
  const up = !!nautilusFrame(sim.cfg, w.scare);
  if (w.tier === 'sea' && (up || w.nautilusSolid)) sim.boxes = dockBoxes(sim.cfg, w);
  w.nautilusSolid = up && w.tier === 'sea';
}

/**
 * The clang. An iron that meets her boxes is never driven in: it leaves the struck face CLANG.gap metres proud of it, along
 * the face's normal, with its velocity reflected off the face, damped: CLANG.e of its speed into the face comes back out
 * of it, CLANG.keep of its speed along the face stays. It is pushed at least CLANG.off m/s outward across her, level, so it
 * falls off her round side and never comes to rest on her back, and up at least CLANG.lift m/s, so it hops clear and is seen in the
 * air; its speed is held to CLANG.min..CLANG.max m/s. From there it
 * falls as dead iron (CLANG.g, real gravity, not the throw's floaty 4 m/s/s), tumbling end over end in the view
 * (harpoonview.js, CLANG.spin turns a second), and the sea takes it as it takes any miss (ironDown): it lands there and the
 * line hauls it home (cfg.weapons.harpoon.haulTime), the normal recall. The first contact sounds harpoonClang (dockcues.js:
 * iron on steel plate) and throws CLANG.sparks sparks for CLANG.spark seconds at the point (harpoonview.js; no light); a later
 * touch as it falls clicks softer (again: true). Past CLANG.most contacts the sea takes it where it is. A contact under the
 * sea's surface is the sea's, not hers: the iron is in the water. Striking her counts for nothing else, as before (the old
 * 'monster' hit only rang harpoonRing and hauled the line home: no notice, no line, no proof).
 */
export const CLANG = Object.freeze({ e: 0.2, keep: 0.4, off: 2.5, lift: 3.5, min: 1.5, max: 6, gap: 0.05, g: 9.8, spin: 1.25, sparks: 10, spark: 0.35, most: 6 });
function clangOff(sim, from, p, hit, events) {
  const { cfg, waves: w } = sim; const f = w.harpoon.flight; const n = hit.normal;
  if (!f || hit.at.y < SEA_Y || (f.clangs || 0) >= CLANG.most) { // under the surface (or done ringing): the sea takes it, the normal recall
    landHarpoon(w.harpoon, { x: hit.at.x, y: Math.max(hit.at.y, WATER_Y), z: hit.at.z }, 'ground');
    startHaul(w.harpoon, cfg.weapons.harpoon.haulTime);
    return;
  }
  const vin = Math.hypot(f.vx, f.vy, f.vz);
  const vn = f.vx * n.x + f.vy * n.y + f.vz * n.z; // < 0: into the face
  const tx = f.vx - vn * n.x; const ty = f.vy - vn * n.y; const tz = f.vz - vn * n.z;
  const back = Math.abs(vn) * CLANG.e;
  const v = { x: tx * CLANG.keep + n.x * back, y: ty * CLANG.keep + n.y * back, z: tz * CLANG.keep + n.z * back };
  const F = nautilusFrame(cfg, w.scare);
  if (F) { // outward across her, level: off her round side
    const dx = hit.at.x - F.o.x; const dy = hit.at.y - F.o.y; const dz = hit.at.z - F.o.z; const along = dx * F.ex.x + dy * F.ex.y + dz * F.ex.z;
    let rx = dx - along * F.ex.x; let rz = dz - along * F.ex.z; let rl = Math.hypot(rx, rz);
    if (rl < 0.2) { const toward = (from.x - F.o.x) * F.ez.x + (from.z - F.o.z) * F.ez.z; const sg = toward >= 0 ? 1 : -1; rx = F.ez.x * sg; rz = F.ez.z * sg; rl = 1; } // dead on her spine: toward the thrower's side
    rx /= rl; rz /= rl;
    const out = v.x * rx + v.z * rz;
    if (out < CLANG.off) { v.x += rx * (CLANG.off - out); v.z += rz * (CLANG.off - out); }
  }
  if (v.y < CLANG.lift) v.y = CLANG.lift; // it jumps off the plate: up at least CLANG.lift m/s, so it is seen in the air (about 0.7 s) before the sea takes it
  let sp = Math.hypot(v.x, v.y, v.z);
  if (sp > CLANG.max) { v.x *= CLANG.max / sp; v.y *= CLANG.max / sp; v.z *= CLANG.max / sp; sp = CLANG.max; }
  if (sp < CLANG.min && sp > 1e-9) { v.x *= CLANG.min / sp; v.y *= CLANG.min / sp; v.z *= CLANG.min / sp; sp = CLANG.min; }
  f.x = hit.at.x + n.x * CLANG.gap; f.y = hit.at.y + n.y * CLANG.gap; f.z = hit.at.z + n.z * CLANG.gap;
  f.vx = v.x; f.vy = v.y; f.vz = v.z; f.g = CLANG.g;
  f.clangs = (f.clangs || 0) + 1;
  const again = f.clangs > 1;
  if (!again) w.harpoon.clang = { x: hit.at.x, y: hit.at.y, z: hit.at.z, nx: n.x, ny: n.y, nz: n.z, time: sim.time || 0, vx: v.x, vy: v.y, vz: v.z };
  events.push({ type: 'harpoonClang', x: hit.at.x, y: hit.at.y, z: hit.at.z, kind: hit.box.kind, part: hit.box.part, speedIn: vin, speedOut: sp, again });
}

/** True while the iron stands in a solid, not being hauled. */
function ironStanding(w) {
  return !!(w.harpoon.stands && w.harpoon.stands.target === 'solid' && !w.harpoon.haul);
}

/** E's haul of a standing iron, or null: offered wherever the warden is, while it stands. */
function standHaulFocus(w) {
  if (!ironStanding(w)) return null;
  return { kind: 'iron', verb: 'haul', x: w.harpoon.stands.x, z: w.harpoon.stands.z };
}

/** Starts the haul of a standing iron: the line draws taut (STAND.taut), then it comes home at STAND.speed. */
function haulStanding(sim) {
  const { cfg, player: pl, waves: w } = sim; const st = w.harpoon.stands;
  if (!ironStanding(w)) return false;
  const d = Math.hypot(st.x - pl.x, st.y - (pl.y + cfg.player.eyeHeight), st.z - pl.z);
  return startHaul(w.harpoon, STAND.taut + Math.max(STAND.haul.min, Math.min(STAND.haul.max, d / STAND.speed)));
}

/** The turn (three.js rotation.y) of the door leaf a box belongs to, at its door's angle now. */
function leafRotY(w, box) {
  const tavern = box.id === 'tavern';
  const d = tavern ? w.door : w.cabinDoor; const a = d ? d.angle || 0 : 0;
  return (tavern ? tavernLeafPose(box.side, a) : cabinLeafPose(box.side, a)).rotY;
}

/** One frame of a standing iron: in a leaf it rides the leaf about its hinge; it is hauled home by itself after STAND.max seconds, or once the warden is STAND.far metres off. */
function stepStanding(sim, dt) {
  const { player: pl, waves: w } = sim; const st = w.harpoon.stands;
  if (!ironStanding(w)) return;
  if (st.kind === 'leaf') {
    const tavern = st.id === 'tavern'; const d = tavern ? w.door : w.cabinDoor; const a = d ? d.angle || 0 : 0;
    const pose = tavern ? tavernLeafPose(st.side, a) : cabinLeafPose(st.side, a);
    const turn = pose.rotY - st.rotY;
    if (turn !== 0) {
      const c = Math.cos(turn); const s = Math.sin(turn);
      const ox = st.x - pose.hx; const oz = st.z - pose.hz;
      st.x = pose.hx + ox * c + oz * s; st.z = pose.hz - ox * s + oz * c;
      const ddx = st.dx * c + st.dz * s; const ddz = -st.dx * s + st.dz * c; st.dx = ddx; st.dz = ddz;
      st.rotY = pose.rotY;
    }
  }
  st.t += dt;
  if (st.t >= STAND.max || Math.hypot(st.x - pl.x, st.z - pl.z) > STAND.far) haulStanding(sim);
}

/** The warden's iron has struck (a cask, or the sea): the result, its cue and the score now; the haul after STRUCK_STAND (stepStruck). */
function finishWardenThrow(sim, hit, events, at, on = null) {
  const { waves: w } = sim;
  const round = w.contest.round;
  const split = splits(w.contest, hit); // (contest-ned) Ned's iron already stands in this cask: the warden's hit splits it
  // the cue's own event (CF3a): a thunk for a hit (a split's heavier crack, `split: true`); for a miss a splash, or on the planks (`on: 'ground'`) the iron's old stick
  events.push(hit ? { type: 'barrelHit', who: 'warden', round, x: at.x, y: at.y, z: at.z, split }
    : { type: 'barrelMiss', who: 'warden', round, x: at.x, y: at.y, z: at.z, on: on || (zoneAt(at.x, at.z) ? 'ground' : 'sea') });
  const t = tally(w.contest);
  noticeText(sim, DOCK_NOTICE_TEMPLATES.score(t.ned, hit ? t.warden + 1 : t.warden), events);
  wardenThrow(w.contest, hit, sim.time);
  w.contestPhase = 'struck';
  w.struck = { left: STRUCK_STAND, round, hit, at: sim.time, split, fall: 0 };
}

/** While a struck iron stands: in a cask it rides the cask's bob and drift (contest.barrelAt); then the line hauls it home. */
function stepStruck(sim, dt) {
  const { cfg, waves: w } = sim;
  if (w.contestPhase !== 'struck' || !w.struck) return;
  const s = w.struck; const st = w.harpoon.stands;
  // (post-merge) a contest iron standing in a solid stands as any other does: until E hauls it, or the auto-recall
  // (stepStanding); the round moves on when that haul has begun, and onHaulDone opens the next as for any struck iron.
  if (st && st.target === 'solid') {
    if (!w.harpoon.haul) return;
    w.struck = null; w.contestPhase = 'hauling';
    return;
  }
  if (s.hit && st) {
    const a = barrelAt(s.round, s.at, cfg); const b = barrelAt(s.round, sim.time, cfg);
    st.x += b.x - a.x; st.y += b.y - a.y; st.z += b.z - a.z;
    s.at = sim.time;
    if (s.split) fallFromSplit(s, st, dt);
  }
  s.left -= dt;
  if (s.left > 0) return;
  w.struck = null;
  w.contestPhase = 'hauling';
  startHaul(w.harpoon, cfg.weapons.harpoon.haulTime);
}

/**
 * (contest-ned) A split cask lets go of the warden's iron: it drops into the sea between the halves (from rest under 9.8 m/s^2)
 * and lies at the surface, in reach of its line, until the haul brings it home as any struck iron's does.
 */
const SPLIT_FLOAT_Y = SEA_Y - 0.05;
function fallFromSplit(s, st, dt) {
  const v0 = 9.8 * s.fall; s.fall += Math.max(0, dt || 0);
  st.y = Math.max(SPLIT_FLOAT_Y, st.y - (v0 + 4.9 * Math.max(0, dt || 0)) * Math.max(0, dt || 0));
  st.fallen = st.y <= SPLIT_FLOAT_Y + 1e-9;
}

// ---- water, the scare, the hint ladder --------------------------------------------------------

// ---- dock-swim: the water and its ladders (the owner, 2026-11-30, about 21:15 PST: "if you fall in off the dock the user should end
// up in the water and have to swim to a laddr at the dock near where he fell in to climb out instead of respawining"). It was the
// dunk: a warden in the water was set back on the quay at once. Now he falls into the sea and swims to a ladder (dockmap.js
// LADDERS) and climbs out. The floor under him (dockFloor), what stops him (dockBoxes 'sea'), his pace and no jump (dockGait),
// the climb's pace (dockMove), and what is underfoot (dockSurface) are all read from his position, as the floors are (A3).

/**
 * The swim's numbers. speed: metres a second through the water (a steady breaststroke; sprint does nothing). climb: metres a
 * second up or down a ladder (the yard's ladders are 1.6; these are wet and slower, so the climb reads). bob: metres up and
 * down about SWIM_EYE, over bobPeriod seconds. dip: how far the eye goes down after a fall in (to 0.03 m over the surface)
 * and dipTime the seconds it takes to come back up: the camera's plunge. splash: seconds the ring on the water is drawn
 * (engine/dockladders.js). push: metres a second the open harbour's edge (SWIM_BOUND) pushes back, at `soft` metres past it.
 */
export const SWIM = Object.freeze({ speed: 1.8, climb: 1.2, bob: 0.04, bobPeriod: 2.6, dip: 0.12, dipTime: 0.9, splash: 1.4, push: 1.8, soft: 1.5 });
/** Seconds E's climb may run before it gives up (the longest climb, the quay's 4.6 m, takes under 4). */
const LADDER_AUTO_S = 8;
/** How far onto the planks E's climb walks him past the ladder's head before it lets go, metres. */
const STEP_OFF = 0.45;

/** The sea's floor for a swimmer: his feet where his eye is SWIM_EYE over the surface, riding the bob, and the plunge after a fall in. */
export function swimFloor(sim) {
  const eye = (sim.cfg && sim.cfg.player && sim.cfg.player.eyeHeight) || 1.65;
  const s = sim.waves && sim.waves.swim;
  const dip = s && s.dipT > 0 ? SWIM.dip * Math.sin(Math.PI * (1 - s.dipT / SWIM.dipTime)) : 0;
  return SEA_Y + SWIM_EYE - eye + SWIM.bob * Math.sin((2 * Math.PI * (sim.time || 0)) / SWIM.bobPeriod) - dip;
}

/** sim.js movePlayer's gait hook: in the water (or on a ladder's rungs) the swim's pace and no jump; on the planks, none. */
export function dockGait(sim) {
  return sim.waves && sim.waves.swim ? SWIM_GAIT : null;
}
const SWIM_GAIT = Object.freeze({ speed: SWIM.speed, noJump: true });

/** sim.js groundAt's surface hook: water in the sea, iron rungs on a ladder below its head, else the room's own surfaces. */
export function dockSurface(sim, x, z) {
  const y = sim.player ? sim.player.y : 0;
  const L = ladderAt(x, z, y);
  if (L && wetAt(x, z, y)) return y > swimFloor(sim) + 0.05 ? RUNGS : WATER_UNDER;
  if (!L && seaAt(x, z)) return WATER_UNDER;
  return surfaceAt(sim, x, z);
}
const WATER_UNDER = Object.freeze({ material: 'pool', family: 'wet' });
const RUNGS = Object.freeze({ material: 'ramp', family: 'metal' }); // the yard's ladder reads the same (climb.js climbSurface)

/** Metres out from a ladder's head toward the sea at (x, z) (0 or less on the planks). */
const ladderOut = (L, x, z) => ((L.axis === 'x' ? x : z) - L.head) * L.dir;

/** True while the warden's middle at (x, z) is on a ladder's rungs: on its stair, above the swimmer's floor and below its top. */
function onRungs(sim, L, x, z) {
  if (!L || !inLadder(L, x, z)) return false;
  const h = ladderHeight(L, x, z);
  return h < L.top - 1e-6 && h > swimFloor(sim) + 1e-6;
}
/** True while a grounded warden at pl is on the landing's stair or stepping onto its slope at (nx, nz): standing on its surface (not walking under it) with its slope here or there. */
function onLandingStair(pl, nx, nz) {
  const st = UNDER_PIER.stair; const r = st.rect;
  const inR = (x, z) => x >= r.minX && x <= r.maxX && z >= r.minZ && z <= r.maxZ;
  const slope = (x, z) => { const h = stairHeight(st, x, z); return h < st.top - 1e-6 && h > UNDER_PIER.floor + 1e-6; };
  if (!inR(pl.x, pl.z) && !inR(nx, nz)) return false;
  if (inR(pl.x, pl.z) && pl.y < stairHeight(st, pl.x, pl.z) - 0.05) return false; // under it, on the landing
  return (inR(pl.x, pl.z) && slope(pl.x, pl.z)) || (inR(nx, nz) && slope(nx, nz));
}
const inLadder = (L, x, z) => x >= L.rect.minX && x <= L.rect.maxX && z >= L.rect.minZ && z <= L.rect.maxZ;

/**
 * sim.js movePlayer's move hook (the dock): the move by `delta`, at the climb's pace on a ladder's rungs (climb.js ladderLimit:
 * the ground covered for SWIM.climb metres a second of rise, as the yard's ladders), E's climb driven in toward the head and
 * on onto the planks, the kit's own moveCircle against this tier's boxes, and in the water a gentle push back from the
 * open harbour's edge. Returns true on a collision.
 */
export function dockMove(sim, pl, delta, radius, grounded, dt) {
  const { cfg, waves: w } = sim;
  let dx = delta.x; let dz = delta.z;
  const auto = w.ladderAuto && LADDERS.find((L) => L.id === w.ladderAuto.id);
  if (auto) {
    const ux = auto.axis === 'x' ? -auto.dir : 0; const uz = auto.axis === 'z' ? -auto.dir : 0; // in toward the head
    const along = auto.axis === 'x' ? pl.x : pl.z; const past = (along - (auto.head - auto.dir * STEP_OFF)) * -auto.dir;
    w.ladderAuto.left -= dt;
    if (dx * ux + dz * uz < -1e-9 || past >= 0 || w.ladderAuto.left <= 0 || !grounded) w.ladderAuto = null; // backed off, stepped off onto the planks, or gave out
    else {
      const side = (auto.axis === 'x' ? pl.z : pl.x) - auto.along; const step = Math.max(SWIM.speed, cfg.player.walkSpeed * 0.5) * dt;
      dx = ux * step - (auto.axis === 'z' ? side : 0) * Math.min(1, 4 * dt);
      dz = uz * step - (auto.axis === 'x' ? side : 0) * Math.min(1, 4 * dt);
    }
  }
  if (grounded) {
    const L = ladderAt(pl.x, pl.z, pl.y) || ladderAt(pl.x + dx, pl.z + dz, pl.y);
    // the pace of the steeper of the stairs he is on and steps onto (the rungs, or the step over the edge), as the yard's ladders
    // (not for a swimmer in under the rungs' overhang, out of a step's reach: he swims at his own pace)
    const under = !!L && inLadder(L, pl.x, pl.z) && ladderOut(L, pl.x, pl.z) > 0 && ladderHeight(L, pl.x, pl.z) > pl.y + STEP_UP;
    const stairs = [];
    if (L && !under && onRungs(sim, L, pl.x, pl.z)) stairs.push(ladderStair(L, pl.x, pl.z));
    if (L && !under && onRungs(sim, L, pl.x + dx, pl.z + dz)) stairs.push(ladderStair(L, pl.x + dx, pl.z + dz));
    if (!stairs.length && onLandingStair(pl, pl.x + dx, pl.z + dz)) stairs.push(UNDER_PIER.stair); // the landing's own steep stair, at the same pace
    if (stairs.length) {
      const len = Math.hypot(dx, dz); const max = Math.min(...stairs.map((st) => ladderLimit(null, st, dt, SWIM.climb)));
      if (len > max) { dx *= max / len; dz *= max / len; }
    }
    // in the water, a ladder's rungs out of a step's reach overhead are as solid as its face: he swims round to its foot (each axis alone, so he slides)
    if (w.swim) {
      const hereH = (L2) => (inLadder(L2, pl.x, pl.z) ? ladderHeight(L2, pl.x, pl.z) : -Infinity);
      const high = (nx, nz) => { const L2 = ladderAt(nx, nz, pl.y); if (!L2 || ladderOut(L2, nx, nz) <= 0) return false; const h = ladderHeight(L2, nx, nz); return h > pl.y + STEP_UP && h > hereH(L2) + 1e-9; }; // (in under them, never out)
      if (high(pl.x + dx, pl.z + dz)) { if (!high(pl.x + dx, pl.z)) dz = 0; else if (!high(pl.x, pl.z + dz)) dx = 0; else { dx = 0; dz = 0; } }
    }
  }
  const hit = moveCircle(pl, { x: dx, z: dz }, radius, sim.boxes, cfg.arena.half);
  if (w.swim) holdInHarbour(pl, dt);
  return hit;
}

/** The open harbour's edge (SWIM_BOUND): past it the sea pushes a swimmer back, gently, harder the farther out (SWIM.push at SWIM.soft metres past it). */
function holdInHarbour(pl, dt) {
  const B = SWIM_BOUND;
  const back = (over) => Math.min(over, SWIM.push * Math.min(1, over / SWIM.soft) * dt);
  if (pl.x < B.minX) pl.x += back(B.minX - pl.x);
  if (pl.x > B.maxX) pl.x -= back(pl.x - B.maxX);
  if (pl.z < B.minZ) pl.z += back(B.minZ - pl.z);
}

/**
 * quay-fixes R14: in the water the Climb prompt holds through 60 degrees either side of a ladder (the cosine 0.5; it was the
 * standard interact.cone, 0.8, 37 degrees). Its own constant, not a SWIM field: tests/dock-swim.test.js pins SWIM's fields.
 */
export const SWIM_LADDER_CONE = 0.5;

/** The ladder E would climb: one whose foot is within reach and before him (the cone), while he is in the water at its foot (not already on its rungs). */
function ladderFocus(sim) {
  const { cfg, player: pl } = sim;
  if (ladderAt(pl.x, pl.z, pl.y) && pl.y > swimFloor(sim) + 0.1) return null; // on the rungs: forward climbs
  const fx = -Math.sin(pl.yaw); const fz = -Math.cos(pl.yaw); const ic = cfg.interact;
  let best = null; let bestD = Infinity;
  for (const L of LADDERS) {
    const x = L.axis === 'x' ? L.rungs : L.along; const z = L.axis === 'z' ? L.rungs : L.along;
    const dx = x - pl.x; const dz = z - pl.z; const d = Math.hypot(dx, dz);
    if (d > ic.reach || (d > 0.25 && (dx * fx + dz * fz) / d < SWIM_LADDER_CONE) || d >= bestD) continue; // (quay-fixes R14: the water's own, wider cone)
    bestD = d; best = { kind: 'ladder', verb: 'climb', id: L.id, x, z };
  }
  return best;
}

/**
 * dock-swim: one frame of the water. While the warden is in it or on a ladder's rungs (dockmap.js wetAt) waves.swim holds:
 * the first frame he is afloat after a fall (he was in the air) is the splash: the 'dunk' event (its own cue, dockcues.js),
 * the dockDunk notice (once a second at most), the ring on the water and the camera's plunge (swimFloor's dip). Climbed down
 * into it, he goes in quietly. Both hands are busy (the climb pose: nothing in hand, fire does nothing). Out on the planks,
 * the swim is over: waves.swim is null again and the pose is dropped.
 */
function stepSwim(sim, dt, events) {
  const { player: pl, waves: w } = sim;
  w.dunkCool = Math.max(0, w.dunkCool - dt);
  if (!wetAt(pl.x, pl.z, pl.y)) {
    if (w.swim) { w.swim = null; pl.climbing = false; }
    return;
  }
  const s = w.swim || (w.swim = { t: 0, air: false, afloat: false, dipT: 0, splash: null });
  s.t += dt;
  s.dipT = Math.max(0, s.dipT - dt);
  if (s.splash) { s.splash.t += dt; if (s.splash.t >= SWIM.splash) s.splash = null; }
  const afloat = pl.grounded && pl.y <= swimFloor(sim) + 0.05; // (on the rungs he is over the water's floor)
  if (!pl.grounded) s.air = true;
  if (afloat && !s.afloat && s.air) {
    s.dipT = SWIM.dipTime; s.splash = { x: pl.x, z: pl.z, t: 0 };
    events.push({ type: 'dunk' });
    if (w.dunkCool <= 0) { noticeKey(sim, 'dockDunk', events); w.dunkCool = 1.0; }
  }
  if (afloat) s.air = false;
  s.afloat = afloat;
  pl.climbing = true; // in the water or on the rungs: nothing in hand (the viewmodel's ladder dip, sim.js's fire)
}

/**
 * sea-3 nautilus-now (the owner, 2026-11-30, about 21:35 PST: "the nautilis shoudl start bubbling immediatel after the log is
 * pulled in and make loud splashing sounds to get teh users attention. it can come up long after a user has looked away.
 * there should be no pause between landing the log an dseeing the sub"). The Nautilus no longer waits for calm or for the
 * warden's look. The step that lands the log (proofs.log) arms it and places it at once (placeRevealNow: placeReveal's
 * open water, the boat or a pile for scale, from where he stands, his own look first) and the hint begins: the boil, a
 * widening patch of boiling water and spray with loud splashing at the spot (nautilusBoil, at its x and z), cfg.scare.hint
 * seconds. Then the rise, the hold and the sink run on their own clock, whatever he does. The hold rule (revealHoldLength):
 * if he has not looked at her (revealLooked) by the hold's cfg.scare.hold seconds, counting from the rise's start, the hold
 * runs on until cfg.scare.afterLook seconds after his first look, never past cfg.scare.holdMax seconds. (It was: 2.5 s of
 * calm, then a wait for his look from a stand, with a soft invitation every 20 s.)
 * waves.scare: { armed, played, t (seconds since armed), phase (null | 'hint' | 'rise' | 'hold' | 'sink' | 'done'), phaseT,
 * x, z (the reveal point: where it is drawn and what a thrown iron is tested against), nx, nz (its nose's heading, fixed
 * when it begins), surfaceT (seconds left on the surface: > 0 through rise, hold and sink, so the monster hit and the gulls
 * read it as they did), stirred (it has begun: the gulls go quiet), seenAt (seconds into the hold of his first look since
 * the rise began, 0 when it was in the rise; null until then), holdLen (the hold's seconds as the rule sets them now) }.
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
  let plain = null; let withRef = null; let bowOnly = null;
  for (const d of [S.dist, S.dist + 3, S.dist - 3, S.dist + 6, S.dist + 9]) {
    for (let k = 0; k <= 2 * n; k++) {
      const a = pl.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step;
      const lx = -Math.sin(a); const lz = -Math.cos(a); // the line from the warden to it
      const x = pl.x + lx * d; const z = pl.z + lz * d;
      for (const [side, turn] of REVEAL_LIES) { // square to the line (either way round), turned toward him; more end-on only where broadside will not fit
        const nx = side * lz * Math.cos(turn) - lx * Math.sin(turn); const nz = -side * lx * Math.cos(turn) - lz * Math.sin(turn);
        if (!bodyInOpenWater(x, z, nx, nz, hl, hb) || ![-1, -0.5, 0, 0.5, 1].every((u) => [-1, 1].every((v) => scareSeenFrom(pl, x + nx * u * hl - nz * v * hb, z + nz * u * hl + nx * v * hb)))) continue;
        const at = { x, z, nx, nz };
        const ref = revealScaleRef(pl, at, S.length / 2, S.beam / 2, eyeH); const bow = revealBowSeen(pl, at, S.length / 2);
        if (ref && bow) return at;
        if (ref && !withRef) withRef = at;
        if (bow && !bowOnly) bowOnly = at;
        if (!plain) plain = at;
      }
    }
  }
  return withRef || bowOnly || plain;
}

/**
 * sea-3 r2-nautilus (the owner, F3a: "make the ram and pointed bow read from every stand"): true when the line from the
 * warden to her ram's point (and to a point 3 m back along her bow) crosses none of the dock's solid blocks
 * (REVEAL_KEEP_OUT) but the one he stands in, so the bow lies against open water and fog. From the quay's west end the
 * inn's wall hid the bow of the place first found; placeReveal now prefers a place with both a scale reference and a
 * seen bow, then a reference alone (N2a stands), then a seen bow alone, then the first plain place. Pure.
 */
export function revealBowSeen(pl, at, hl) {
  const pts = [hl, hl - 3].map((u) => ({ x: at.x + at.nx * u, z: at.z + at.nz * u }));
  const inside = (r, x, z) => x > r.minX && x < r.maxX && z > r.minZ && z < r.maxZ;
  for (const r of REVEAL_KEEP_OUT) {
    if (inside(r, pl.x, pl.z)) continue; // the block he stands on hides nothing he looks out over
    for (const q of pts) if (segHitsRect(pl.x, pl.z, q.x, q.z, r)) return false;
  }
  return pts.every((q) => scareSeenFrom(pl, q.x, q.z));
}
/** True when the segment (x0, z0) to (x1, z1) passes through the open rectangle r (the slab method). */
function segHitsRect(x0, z0, x1, z1, r) {
  let t0 = 0; let t1 = 1; const dx = x1 - x0; const dz = z1 - z0;
  for (const [p, d, lo, hi] of [[x0, dx, r.minX, r.maxX], [z0, dz, r.minZ, r.maxZ]]) {
    if (Math.abs(d) < 1e-9) { if (p <= lo || p >= hi) return false; continue; }
    let a = (lo - p) / d; let b = (hi - p) / d; if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a); t1 = Math.min(t1, b); if (t0 >= t1) return false;
  }
  return true;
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

/** (nautilus-now) True when the warden's look (pitch and all) falls within cfg.scare.lookCone degrees of her middle or a point 0.8 of the way to either end, on the water: he has looked at her. From wherever he stands. */
export function revealLooked(sim) {
  const { cfg, player: pl, waves: { scare: sc } } = sim;
  const L = lookOf(pl); const ey = (pl.y || 0) + cfg.player.eyeHeight; const hl = 0.8 * (cfg.scare.length / 2);
  const cone = Math.cos((cfg.scare.lookCone * Math.PI) / 180);
  for (const u of [0, hl, -hl]) {
    const dx = sc.x + sc.nx * u - pl.x; const dy = SEA_Y - ey; const dz = sc.z + sc.nz * u - pl.z; const d = Math.hypot(dx, dy, dz);
    if (d > 1e-6 && (dx * L.x + dy * L.y + dz * L.z) / d >= cone) return true;
  }
  return false;
}

/** (nautilus-now) The fallback stand when no look from where he stands has a place: the pier's outer end, looking south-west toward the log's boat (fix-b's own stand). */
const REVEAL_FALLBACK = Object.freeze({ x: -1.6, z: -30, y: 0, yaw: 2.2, pitch: -0.1 });
/**
 * (nautilus-now) Where the reveal lies, chosen the instant the log is landed: placeReveal for his own look first, then for
 * looks turned 30 degrees at a time either way (nearest first) from where he stands, so it lies where he is likely to
 * turn; failing all, placeReveal from REVEAL_FALLBACK. Never null. Pure.
 */
export function placeRevealNow(pl, cfg) {
  const step = Math.PI / 6;
  for (let k = 0; k <= 12; k++) {
    const at = placeReveal({ ...pl, yaw: pl.yaw + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * step }, cfg);
    if (at) return at;
  }
  return placeReveal(REVEAL_FALLBACK, cfg) || { x: -12, z: -22, nx: 0, nz: 1 };
}

/** (nautilus-now) The hold's seconds now: cfg.scare.hold once he has looked at her early enough; until he looks, cfg.scare.holdMax; after a late look, afterLook seconds more, within hold and holdMax. */
export function revealHoldLength(S, seenAt) {
  if (seenAt == null) return S.holdMax;
  return Math.min(S.holdMax, Math.max(S.hold, seenAt + S.afterLook));
}

/** Seconds each reveal phase lasts (cfg.scare; the hold as sc's rule sets it, when sc is given). */
export function revealLength(cfg, phase, sc = null) {
  if (phase === 'hold' && sc && Number.isFinite(sc.holdLen)) return sc.holdLen;
  return phase === 'hint' || phase === 'rise' || phase === 'hold' || phase === 'sink' ? cfg.scare[phase] : 0;
}

/** (nautilus-now) The log is in: placed at once, and the boil begins this same step, loud, at the spot. */
function beginReveal(sim, events) {
  const { cfg, player: pl, waves: { scare: sc } } = sim;
  const at = placeRevealNow(pl, cfg);
  Object.assign(sc, at, { armed: true, played: false, t: 0, phase: 'hint', phaseT: 0, stirred: true, surfaceT: 0, seenAt: null, holdLen: cfg.scare.holdMax });
  events.push({ type: 'nautilusBoil', x: sc.x, z: sc.z, d: Math.hypot(sc.x - pl.x, sc.z - pl.z) });
  events.push({ type: 'nautilusStir', x: sc.x, z: sc.z, hint: true }); // the old groan through the piles, kept under the boil as flavour
}

/** (nautilus-now) The hold rule's bookkeeping: his first look at her from the rise's start on. */
function noteLook(sim) {
  const sc = sim.waves.scare;
  if (sc.seenAt == null && (sc.phase === 'rise' || sc.phase === 'hold') && revealLooked(sim)) sc.seenAt = sc.phase === 'rise' ? 0 : sc.phaseT;
  sc.holdLen = revealHoldLength(sim.cfg.scare, sc.seenAt);
}

function stepScare(sim, dt, events) {
  const { cfg, waves: w } = sim;
  const sc = w.scare;
  if (w.proofs.log && !sc.armed) { beginReveal(sim, events); return; }
  if (!sc.armed || sc.played) return;
  sc.t += dt;
  sc.phaseT += dt;
  noteLook(sim);
  for (let i = 0; i < 4 && sc.phase !== 'done' && sc.phaseT >= revealLength(cfg, sc.phase, sc); i++) {
    sc.phaseT -= revealLength(cfg, sc.phase, sc);
    const next = REVEAL_PHASES[REVEAL_PHASES.indexOf(sc.phase) + 1] || 'done';
    sc.phase = next;
    if (next === 'rise') { events.push({ type: 'nautilusRise', x: sc.x, z: sc.z }); addEntry(sim, 'dockScare', events); }
    noteLook(sim);
  }
  if (sc.phase === 'done') { sc.played = true; sc.surfaceT = 0; sc.phaseT = 0; return; }
  // seconds left on the surface (rise, hold and sink): the monster hit (stepHarpoonFlight) and the gulls read it
  if (sc.phase === 'hint') sc.surfaceT = 0;
  else { let left = revealLength(cfg, sc.phase, sc) - sc.phaseT; for (let k = REVEAL_PHASES.indexOf(sc.phase) + 1; k < 4; k++) left += revealLength(cfg, REVEAL_PHASES[k], sc); sc.surfaceT = Math.max(1e-6, left); }
}

const PROOF_HINTS = ['plainDockKnot', 'plainDockLay'];

/** quay-fixes R11: a plain dock hint written to the log also says so on screen: { type: 'logNew' } (the HUD's 4 s flash and the log's tag). */
function hintEntry(sim, key, events) {
  if (addEntry(sim, key, events)) events.push({ type: 'logNew', key });
}

function stepHints(sim, dt, events) {
  const { cfg, waves: w } = sim;
  if (!allRight(w.proofs, cfg)) {
    w.hints.proofsIdle += dt;
    if (!w.hints.proofsRung && w.hints.proofsIdle >= cfg.hints.proofs) {
      w.hints.proofsRung = true;
      const r = rightness(w.proofs, cfg);
      const key = r.knot !== true ? 'plainDockKnot' : r.lay !== true ? 'plainDockLay'
        : w.harpoon.held !== 'own' ? 'plainDockLogNoHarpoon' : 'plainDockLog';
      hintEntry(sim, key, events);
    }
  }
  if (w.glass.up && !w.glass.nailed) {
    w.hints.glassIdle += dt;
    const rungs = cfg.hints.glass;
    if (w.hints.glassRung < 1 && w.hints.glassIdle >= rungs[0]) { w.hints.glassRung = 1; hintEntry(sim, 'plainDockGlass1', events); }
    if (w.hints.glassRung < 2 && w.hints.glassIdle >= rungs[1]) { w.hints.glassRung = 2; hintEntry(sim, 'plainDockGlass2', events); }
    if (w.hints.glassRung < 3 && w.hints.glassIdle >= rungs[2]) { w.hints.glassRung = 3; hintEntry(sim, 'plainDockGlass3', events); }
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
  w.markCool = Math.max(0, (w.markCool || 0) - dt); // quay-fixes R7
  w.boatFarCool = Math.max(0, (w.boatFarCool || 0) - dt); // quay-fixes R10
  stepTavernHush(sim, dt);
  stepDoor(sim, dt, events);
  stepNedTurn(sim, dt, events);
  stepStruck(sim, dt);
  stepHarpoonFlight(sim, dt, events);
  stepBoatBeat(sim, dt);
  stepStanding(sim, dt); // harpoon-collide
  if (w.harpoon.haul) {
    const done = stepHaul(w.harpoon, dt);
    if (done) onHaulDone(sim, events);
  }
  stepSwim(sim, dt, events); // dock-swim (it was stepDunk: set back on the quay)
  stepScare(sim, dt, events);
  stepNautilusSolid(sim); // nautilus-solid: a swimmer's collision follows her hull while she is up, and lets it go when she is gone
  stepDawn(sim, dt);
  stepHints(sim, dt, events);
  stepContestEnd(sim); // quay-fixes R13
  stepDoubloon(sim, events); // quay-fixes R15
  // E (the dock round): what E would act on is set every frame, so the use prompt shows (pages.prompt reads
  // waves.focus), and a fresh press - input.interact, one-shot from the E key or the touch hand - acts on it; then the
  // focus is read again so the prompt follows what the press changed. As keep.js's stepKeep and trail.js's stepTrail.
  const was = w.focus ? w.focus.kind : null;
  w.focus = focusOf(sim);
  // quay-fixes R10: the boat says it is too far on the frame she becomes the focus, at most once every 8 s (an E press says it
  // anyway). On focus only from the landing under the pier, where she is moored: from the pier's planks over her, only E asks.
  if (w.focus && w.focus.kind === 'boatFar' && was !== 'boatFar' && w.under === 'underPier' && !(input && input.interact) && !(w.boatFarCool > 0)) {
    noticeKey(sim, boatFarKey(w), events); w.boatFarCool = BOAT_FAR_COOL;
  }
  if (input && input.interact) {
    if (w.focus && w.focus.kind === 'boatFar') w.boatFarCool = BOAT_FAR_COOL;
    interact(sim, w.focus, events);
    w.focus = focusOf(sim);
  }
  if (w.glass.up) {
    stepCollar(w.glass, input ? input.moveX : 0, cfg, dt);
    if (stepHold(w.glass, cfg, dt)) { /* nailed goes true; the prompt changes, the player still presses E to drive it home */ }
  }
  if (w.mate && !w.crew && w.stage >= 1 && !w.swim && aboard(sim.player.x, sim.player.z, sim.player.y || 0)) boardCrew(sim); // post-merge: the warden is aboard after the win: Ned and Queequeg follow him up
  if (w.crew) stepCrew(sim, dt);
  else if (w.mate) {
    const followZones = ['quay', 'pier', 'deck'];
    const zone = w.swim ? 'sea' : zoneAt(sim.player.x, sim.player.z) || 'quay'; // dock-swim: he does not follow into the water; he waits where he stands
    const missingList = proofsMissing(w.proofs, cfg);
    const lookTarget = w.kit === 'stowed' ? null : (missingList.length ? targetForMissing(missingList[0]) : null);
    const edgePos = zone === 'tavern' ? PLACES.tavernDoor : zone === 'underPier' ? PLACES.whaleboatSteps : null;
    // post-merge (item 8): he walks against the dock's solids as the warden does (the kit's moveCircle): mate.js gives the way, this the slide
    const x0 = w.mate.x; const z0 = w.mate.z;
    stepMate(w.mate, sim.player, zone, followZones, lookTarget, edgePos, dt);
    const dx = w.mate.x - x0; const dz = w.mate.z - z0; w.mate.x = x0; w.mate.z = z0;
    if (dx || dz) { moveCircle(w.mate, { x: dx, z: dz }, MOVER_R, moverBoxes(sim, 'queequeg'), cfg.arena.half); w.mate.speed = dt > 0 ? Math.hypot(w.mate.x - x0, w.mate.z - z0) / dt : 0; }
  }
  if (w.mate || w.crew) sim.boxes = dockBoxes(cfg, w); // the people moved: the warden's collision follows them each step
}

/** post-merge (item 7): what a walking man keeps off: the dock's solids at the main deck's level and the quay's, the other people, the warden. */
function moverBoxes(sim, id) {
  const w = sim.waves;
  const base = sim.cfg.boxes.filter((b) => !POOP_ONLY.includes(b.kind));
  tavernLeafBoxes(w.door ? w.door.angle || 0 : 0, base); cabinLeafBoxes(w.cabinDoor ? w.cabinDoor.angle || 0 : 0, base);
  for (const b of castBoxes(w, id)) if (!b.poopOnly) base.push(b);
  if (sim.player && !sim.player.dead) base.push(wardenBox(sim.player, sim.cfg.player.radius));
  return base;
}

/** post-merge (item 7): Ned leaves his stand and Queequeg the warden's side; both walk up the gangway to their stations. */
function boardCrew(sim) {
  const w = sim.waves;
  w.crew = { ned: createCrewman(PLACES.nedStand, CREW_STATIONS.ned), queequeg: createCrewman(w.mate, CREW_STATIONS.queequeg) };
  w.mate.state = 'aboard'; w.mate.lookAt = null;
}

/** post-merge (item 7): one frame of the crew: each walks his way (crew.js stepCrewman) and then keeps his station, aboard for good; the mate is where Queequeg is. */
function stepCrew(sim, dt) {
  const w = sim.waves;
  for (const id of ['ned', 'queequeg']) stepCrewman(w.crew[id], sim.player, moverBoxes(sim, id), dt, sim.cfg.arena.half);
  const q = w.crew.queequeg; w.mate.x = q.x; w.mate.z = q.z; w.mate.speed = q.speed; w.mate.state = 'aboard'; w.mate.lookAt = null;
}

/** quay-fixes R10: seconds between two "too far" notices on focus alone. */
const BOAT_FAR_COOL = 8;
/** quay-fixes R10: the boat's notice key: before the harpoon is won, boatFar; after (harpoon.held 'own'), boatFarThrow. */
function boatFarKey(w) {
  return w.harpoon && w.harpoon.held === 'own' ? 'boatFarThrow' : 'boatFar';
}

/** quay-fixes R18: the bystanders' one line each (script.js DOCK_LINES), by focus kind; the speaker is the kind. */
const BYSTANDER_LINES = Object.freeze({ sailor: 'sailorAsk', fiddler: 'fiddlerQuiet', barkeep: 'barkeepSpike', queequeg: 'queequegNed' });
/** quay-fixes R18: metres within which a sailor, the fiddler or Queequeg is spoken to (the barkeep: CHANDLER_REACH and its cone). */
const BYSTANDER_REACH = 2.3; // (the interact reach: from the contest mark, 3 m off, Queequeg is not offered over Ned)

/**
 * quay-fixes R13, the rule the brief asks to be stated: the lasting end line (waves.contestEnd) is set when a contest ends
 * unwon, and cleared when a contest starts (speaking to Ned) and on the first frame the warden is no longer on the pier's top:
 * zoneAt is not 'pier', or he is under the planking (waves.under), or in the water or on a ladder's rungs (waves.swim).
 */
function stepContestEnd(sim) {
  const { player: pl, waves: w } = sim;
  if (!w.contestEnd) return;
  if (zoneAt(pl.x, pl.z) !== 'pier' || w.under || w.swim || wetAt(pl.x, pl.z, pl.y)) w.contestEnd = null;
}

/**
 * quay-fixes R10, R13 (pure, read by the HUD each render as text only): the tally plate while the contest is live,
 * { kind: 'round', round, of, ned, you } (round 1 to 3); from a lost contest's end until it is cleared, { kind: 'end',
 * ned, you }; else null.
 */
export function tallyOf(waves) {
  if (!waves || !waves.contest) return null;
  const c = waves.contest;
  if (c.active) {
    const t = tally(c);
    return { kind: 'round', round: Math.min(3, (c.round || 0) + 1), of: 3, ned: t.ned, you: t.warden };
  }
  if (waves.contestEnd) return { kind: 'end', ned: waves.contestEnd.ned, you: waves.contestEnd.you };
  return null;
}

/**
 * quay-fixes R15: the doubloon notice, once (doubloonSeen), on the first frame at stage 2 or later on which the warden is
 * within the glass's reach of the mast (the reach focusOf offers the glass from). It was said when the glass first came up.
 */
function stepDoubloon(sim, events) {
  const { cfg, player: pl, waves: w } = sim;
  if (w.doubloonSeen || w.stage < 2) return;
  if (!within(pl, PLACES.mast.x, PLACES.mast.z, cfg.interact.reach + 1)) return;
  w.doubloonSeen = true;
  noticeKey(sim, 'doubloonFound', events);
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
        harpoonToBack(sim, events);
        w.mate = createMate(PLACES.queequegWait);
      } else {
        speak(sim, 'ned', 'ned3', events);
        const t = tally(w.contest);
        w.contestEnd = { ned: t.ned, you: t.warden }; // quay-fixes R13: the lasting end line, with the real score
      }
    } else {
      startNedRound(sim, events);
    }
  }
}
