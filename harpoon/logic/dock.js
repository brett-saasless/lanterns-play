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
  DECK_Y, POOP_ONLY, CABIN_LEAF, cabinLeafBoxes, cabinDoorHolds, nearestOpenWater, POOP_BREAK_Z, POOP_Y,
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

const clone = (o) => (o == null ? o : JSON.parse(JSON.stringify(o)));
const DOCK_SPEAK_REACH = 7;
const PELEG_UP_CLEAR = 1.0; // how far forward of the poop's break the warden must stand on the main deck to speak up to Peleg
const PELEG_HEAD = 1.5; // Peleg's face over the poop's deck
const PELEG_UP_CONE = 0.9; // the cosine of the half-angle (26 degrees) the warden's look must fall within to speak up to him from the main deck
const MARK_RADIUS = 3; // metres of the contest mark the warden must stand within to throw its iron
// Below this, a thrown iron that struck nothing has gone into the sea (a miss): 0.22 m under the sea's surface, as it
// was under the old surface (-0.3 under a sea at -0.08). The dock round: the sea lies at SEA_Y, 3.05 m below the dock.
const WATER_Y = SEA_Y - 0.22;
const GROUND_Y = -0.3; // ...and over the quay, the pier, the inn or the ship it has struck the ground where it always did
/** The height at which an iron that struck nothing has landed, at (x, z): the ground's over the plan, the sea's over open water. */
const missY = (x, z) => (zoneAt(x, z) ? GROUND_Y : WATER_Y);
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
    scare: { armed: false, played: false, t: 0, surfaceT: 0, x: PLACES.burstSpot.x, z: PLACES.burstSpot.z },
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
  const ic = cfg.interact;
  let best = null;
  let bestD = Infinity;
  // The follow-up (DP4a ii; the owner saw "E SPEAK" at the pier's end looking out to sea, and in the cabin): the castle's
  // own rule (keep.js focusOf). A thing is in focus only within its reach AND before the warden - inside the cone
  // cfg.interact.cone (the cosine of the half-angle: 0.8, 37 degrees either side of where he looks) - and of two the one
  // nearer the middle of his view wins (distance times 2 - cosine). Nothing behind him or beside him is offered.
  const fx = -Math.sin(pl.yaw); const fz = -Math.cos(pl.yaw);
  const consider = (cand, x, z, reach) => {
    const dx = x - pl.x; const dz = z - pl.z; const d = Math.hypot(dx, dz);
    if (d > reach) return;
    const cos = d < 0.25 ? 1 : (dx * fx + dz * fz) / d;
    if (cos < ic.cone) return;
    const score = d * (2 - cos);
    if (score >= bestD) return;
    bestD = score;
    best = { ...cand, x, z };
  };
  // and each speaker only from where he really is: Elijah from the quay or the pier's top (not from under the pier, the inn
  // or the ship); Peleg from aboard, on her open decks (not from the quay through her side); Ned from the pier's top
  const zone = zoneAt(pl.x, pl.z); const open = !w.under;

  if (open && (zone === 'quay' || zone === 'pier')) consider({ kind: 'elijah', verb: 'speak' }, PLACES.gangwayFoot.x, PLACES.gangwayFoot.z, DOCK_SPEAK_REACH);
  if (w.stage < 2) {
    for (const peg of KNOT_PEGS) consider({ kind: 'knot', verb: 'take', name: peg.name }, peg.x, peg.z, ic.reach);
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
  if (best) return best;
  if (!w.proofs.log && w.harpoon.stands && w.harpoon.stands.target === 'boat') {
    return { kind: 'boat', verb: 'haul', x: PLACES.logBoat.x, z: PLACES.logBoat.z };
  }
  if (!w.proofs.log && within(pl, PLACES.logBoat.x, PLACES.logBoat.z, ic.reach + 2)) {
    return { kind: 'boatFar', verb: null, x: PLACES.logBoat.x, z: PLACES.logBoat.z };
  }
  if (w.stage >= 2 && within(pl, PLACES.mast.x, PLACES.mast.z, ic.reach + 1)) {
    if (!w.glass.up) return { kind: 'glass', verb: 'raiseGlass', x: PLACES.mast.x, z: PLACES.mast.z };
    return { kind: 'glass', verb: w.glass.nailed ? 'nailIt' : 'lowerGlass', x: PLACES.mast.x, z: PLACES.mast.z };
  }
  return null;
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
  if (t.at === 0) { speak(sim, 'peleg', 'peleg1', events); t.at = 1; return; }
  const miss = proofsMissing(w.proofs, cfg);
  if (miss.length) {
    speak(sim, 'peleg', 'peleg2', events);
    noticeText(sim, `Still wanting: ${miss.join(', ')}.`, events);
    return;
  }
  speak(sim, 'peleg', 'peleg3', events);
  signOn(sim, events);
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
  throwIron(w.harpoon, cfg, from, dir);
  events.push({ type: 'harpoonThrow' });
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
    if (p.y <= missY(p.x, p.z)) {
      landHarpoon(w.harpoon, p, 'ground');
      finishWardenThrow(sim, false, events, p);
      return;
    }
    return;
  }
  if (!w.proofs.log && w.harpoon.held === 'own') {
    const boat = PLACES.logBoat;
    if (Math.hypot(p.x - boat.x, p.z - boat.z) <= 1.2) {
      landHarpoon(w.harpoon, p, 'boat');
      events.push({ type: 'harpoonStick' });
      return;
    }
  }
  if (w.scare.armed && !w.scare.played && w.scare.surfaceT > 0) {
    const burst = w.scare; // P5: placed relative to the warden at arming time (stepScare), not a fixed world point
    if (Math.hypot(p.x - burst.x, p.z - burst.z) <= 2.5) {
      landHarpoon(w.harpoon, p, 'monster');
      events.push({ type: 'harpoonRing' });
      startHaul(w.harpoon, cfg.weapons.harpoon.haulTime);
      return;
    }
  }
  if (p.y <= missY(p.x, p.z)) {
    landHarpoon(w.harpoon, p, 'ground');
    startHaul(w.harpoon, cfg.weapons.harpoon.haulTime);
  }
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

/** P5 (R8, "so it is seen"): where the scare breaks the surface, placed off the warden's own
 * position and facing at the moment it arms - between burstNear and burstFar metres out, dead
 * ahead (the middle of the view), not dockmap.js's fixed burstSpot.
 * The dock round's follow-up (DP3a): always in open water. With the sea 3.05 m below the dock a
 * point dead ahead can lie under the pier, its landing, the quay or the Pequod's hull; such a
 * point is moved to the nearest open water (dockmap.js nearestOpenWater), never nearer the
 * warden than SCARE_KEEP metres. This one point is where the creature is drawn and what a
 * thrown iron is tested against. */
export const SCARE_KEEP = 3;
export function placeScareBurst(pl, cfg) {
  const dist = (cfg.scare.burstNear + cfg.scare.burstFar) / 2;
  const at = nearestOpenWater(pl.x - Math.sin(pl.yaw) * dist, pl.z - Math.cos(pl.yaw) * dist, pl, SCARE_KEEP);
  return { x: at.x, z: at.z };
}

function stepScare(sim, dt, events) {
  const { cfg, waves: w } = sim;
  if (w.proofs.log && !w.scare.armed) {
    w.scare.armed = true;
    Object.assign(w.scare, placeScareBurst(sim.player, cfg));
  }
  if (!w.scare.armed || w.scare.played) return;
  w.scare.t += dt;
  if (w.scare.t >= cfg.scare.delayAfterLog && w.scare.surfaceT <= 0 && w.scare.t < cfg.scare.delayAfterLog + 0.01) {
    w.scare.surfaceT = cfg.scare.surfaceTime;
    events.push({ type: 'scare' });
    addEntry(sim, 'dockScare', events);
  }
  if (w.scare.surfaceT > 0) {
    w.scare.surfaceT -= dt;
    if (w.scare.surfaceT <= 0) w.scare.played = true;
  }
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
    const q = w.lineAfter; w.lineAfter = null; if (!w.line) speak(sim, q.who, q.key, events);
  }
  stepSpeaker(sim, 'elijah', dt, events);
  stepTavernHush(sim, dt);
  stepDoor(sim, dt, events);
  stepStruck(sim, dt);
  stepHarpoonFlight(sim, dt, events);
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
