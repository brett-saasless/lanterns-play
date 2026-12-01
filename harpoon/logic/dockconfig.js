// Every balance number for the dock (room 'dock', encounter 'dock'): the design's Numbers table
// (docs/features/sea-1-dock/02-design.md), the harpoon's allow-list, the contest table, the fog
// and dawn table, and tier limits. Positions are dockmap.js's. A number for a thing that did not
// exist before this design is a starting value (the design's own words); the build may tune it
// within 20 percent.

import { dockWalls, dockEdges, dockProps, PLACES, UNDER_PIER } from './dockmap.js';
import { FIST } from './config.js';

function deepFreeze(o) {
  Object.values(o).forEach((v) => {
    if (v && typeof v === 'object' && !Object.isFrozen(v)) deepFreeze(v);
  });
  return Object.freeze(o);
}

// The harpoon: the dock's only weapon in hand once signed on; thrown with fire, hauled back with
// the use control. Before signing on the carbine is carried slung (R3, Conflicts 2): it will not
// fire, and is not in cfg.weapons at all (nothing to swap to; security A2's allow-list check is
// still by name, against this table).
const HARPOON = {
  name: 'harpoon',
  harpoon: true, // sim.js: fire goes to harpoon.js, not the hitscan path
  speed: 30, // m/s
  gravity: 4, // m/s^2 the thrown iron falls under
  reach: 20, // metres the line can haul in
  haulTime: 1.2, // seconds for the line to bring a thrown iron home
  releaseAt: 0.3, // (sea-3 fix round, H2a) seconds from the press to the iron leaving the hand: a 0.15 s draw-back and a 0.15 s thrust (dock.js holdIron)
  magazine: 0,
  startReserve: 0,
  maxReserve: 0,
  fireInterval: 0.6,
  dryInterval: 0,
  reloadTime: 0,
  autoReloadDelay: 0,
};

// The carbine, carried slung from arrival (never fired on the dock): zero ammunition, as the
// castle's ward and lamp weapons are (A2: no weapon arithmetic ever meets undefined).
const CARBINE_SLUNG = {
  name: 'carbine',
  slung: true, // sim.js: the fire button does nothing while it is up
  magazine: 0,
  startReserve: 0,
  maxReserve: 0,
  fireInterval: 0,
  dryInterval: 0,
  reloadTime: 0,
  autoReloadDelay: 0,
};

// The bare hands (config.js FIST, every room's), harmless here: the dock's rule is no harm to people, so fire
// throws the punch (it is seen, the owner, 2026-11-30: "fist should punch when the fire button is hit") but it
// strikes no one (sim.js swing: no one in front is struck; the harpoon's stayed arm, dock.js aimHarpoon, is the same rule).
const FIST_DOCK = { ...FIST, harmless: true };

export const DOCK_CONFIG = deepFreeze({
  room: 'dock',
  encounter: 'dock', // sim.js picks dock.js

  arena: { half: 60, wallHeight: 6, wallThickness: 0.5 }, // the bounds clamp is a safety net only

  player: {
    health: 100,
    radius: 0.4,
    eyeHeight: 1.65,
    walkSpeed: 5.5,
    sprintSpeed: 8.5,
    gravity: 22,
    jumpVelocity: 7,
    spawn: { x: PLACES.spawn.x, z: PLACES.spawn.z },
    spawnYaw: PLACES.spawn.yaw,
    pitchLimit: (85 * Math.PI) / 180,
    fallResetY: -10,
    spawnGrace: 0, // nothing on the dock deals damage (Decisions): grace is moot, kept for shape
    stride: { walk: 2.1, run: 2.35 },
    splashCooldown: 0.6,
  },

  surfaces: {
    base: 'plank', // the quay and the pier: timber (wood family)
    zones: [
      { shape: 'rect', minX: -28, maxX: -16, minZ: -6, maxZ: 8, material: 'deck' }, // the tavern's boards
      { shape: 'rect', minX: -16, maxX: 16, minZ: -2, maxZ: 18, material: 'cobble' }, // the wharf street
      { shape: 'rect', minX: 4, maxX: 14, minZ: -30, maxZ: 0, material: 'deck' }, // the Pequod's own deck
    ],
  },

  weapon: HARPOON,
  weapons: { carbine: CARBINE_SLUNG, harpoon: HARPOON, fist: FIST_DOCK },
  // the carbine leaves the cycle once stowed (R3); the hands head it (key 7), so the warden walks the quay
  // bare-handed and the harpoon, once his, is drawn and put away on Q (the owner, 2026-11-30)
  weaponOrder: ['fist', 'carbine', 'harpoon'],
  swapTime: 0.4, // the viewmodel's lower-and-raise; a harpoon just drawn throws once it is up (sim.js)

  interact: { reach: 2.3, cone: 0.8, speakReach: 7 },
  lineTime: 4,
  linePerChar: 0.06,
  lineMax: 16, // fix round 2 (F1a): long lines stand longer (journal.js READING: 1.5 s plus 0.3 s a word); it was 10
  noticeTime: 4,
  loggedTime: 2,

  // The title start (R3, G8): full health, the carbine slung.
  titleKit: { health: 100, carbine: true },

  // The harpoon contest (R5, R22; Numbers). Rounds nearest first; Ned hits, hits, misses.
  contest: {
    distances: [8, 12, 16], // metres from the mark
    barrelLength: 0.9,
    barrelWidth: 0.6,
    hitRadius: 0.45,
    bobAmplitude: 0.08,
    bobPeriod: 2.4, // seconds, up and down
    drift: [0, 0.3, 0.6], // metres each way, by distance index
    driftPeriod: 6, // seconds for a full side to side cycle
    nedHits: [true, true, false], // 8 m, 12 m, 16 m
    wardenWinsAt: 3, // of 3 barrels hit
    haulTime: 1.2, // the line bringing an iron home (same as the harpoon's)
    // (contest-ned, the owner 2026-11-30: Ned "should take the first turn each round") Ned's turn, seconds: he turns from the
    // warden to the sea, winds his arm back (the arm cocks in 0.4 s, dockart.js CAST_ARM, and holds his aim for the rest),
    // sweeps it (the iron leaves his hand `throwS` into the 0.25 s sweep), the iron flies its arc (flight[round] seconds,
    // under gravity, from his hand `handY` m up), and after it lands the beat before the warden's turn opens.
    // (post-merge, the owner: "an overhead throw like a javelin") the iron leaves his hand over his head: `handY` m up, `handFwd`
    // m before his stand toward the cask, `handSide` m to his side (negative: his working side), where his drawn hand is at the
    // release (engine/dockart.js nedHandAt(NED_POSES.release)); it was 1.95 m up and 0.3 m before him, a hip-height toss.
    ned: { turnS: 0.5, windS: 0.6, throwS: 0.12, flight: [1.0, 1.2, 1.4], gravity: 9.8, handY: 2.15, handFwd: 0.27, handSide: -0.43, beatS: 0.9 },
    // (contest-ned) a cask struck by the warden after Ned splits along its length: each half moves out `sep` m and rolls
    // `roll` rad outward (57 degrees: its open inside and its outer staves and hoops both face the mark), settling `sink` m, eased over partS seconds.
    split: { partS: 1.6, sep: 0.65, roll: 1.0, sink: 0 }, // (sink 0: a half rides as high as the whole cask did, so the sea's surface does not cover its open inside)
  },

  // The boat haul (R6, Numbers): seconds of holding the use control to bring the whaleboat in.
  boatHaul: { time: 2.0 },

  // The three proofs (R6): which knot and which lay ticket is right (Melville ch. 16, the 300th).
  proofs: { knot: 'bowline', lay: 'lay300' },

  // The Nautilus (R8; sea-3 log-nautilus, docs/features/sea-3-nautilus-reveal/beat-sheet.md): a slow reveal that waits for
  // the warden's look, not a jump scare. delayAfterLog: seconds of calm after the log before anything may begin. cueAfter,
  // cueEvery: the soft invitation (nautilusStir) if he never looks. lookCone: degrees about his look the reveal point must
  // fall within. dist, spread: metres out along his look, degrees either side searched. length, beam: the creature's
  // size in metres (engine/nautilus.js draws it at this length). hint, rise, hold, sink: each phase's seconds; foam: the
  // seconds its ring and slick linger after (the engine's). (It was { delayAfterLog: 1.0, surfaceTime: 1.6, burstNear: 6, burstFar: 9 }.)
  // sea-3 fix-b (the owner, N1a, N2a): Verne's iron spindle, 22 m from the ram's point to the stern and 3.6 m in the beam
  // (it was the plated turtle's 6.9), and a little nearer: 13 m out (it was 16), where the log's boat or the pier's piles
  // share the view (dock.js placeReveal). Its look may start from the quay's edge too (quayEdge: metres in from the edge).
  // sea-3 nautilus-now (the owner, 2026-11-30, about 21:35 PST: "start bubbling immediatel after the log is pulled in ...
  // loud splashing sounds ... it can come up long after a user has looked away"): no calm and no wait for his look
  // (delayAfterLog, cueAfter and cueEvery are gone). The hint is the boil, 8 s (it was 3.5): long enough for a warden
  // facing away to hear it and turn. lookCone now only serves the hold rule (dock.js revealHoldLength): if he has not
  // looked at her by the hold's 9 s, counting from the rise's start, the hold runs on until afterLook seconds after his
  // first look, never past holdMax seconds of hold.
  scare: { lookCone: 30, dist: 13, spread: 25, length: 22, beam: 3.6, quayEdge: 2.5, hint: 8.0, rise: 5.0, hold: 9.0, holdMax: 20, afterLook: 4, sink: 4.5, foam: 5.0 },

  // The tavern's hush (R7, Numbers).
  tavern: { hushWithin: 3, murmurBack: 2 },

  // The telescope's sightline puzzle (R9, Numbers). Each landmark's azimuth (degrees from the
  // mast, the view's yaw convention) and the answering arc (full width, degrees) within which it
  // holds: tower and cock wide (the search is for the flame, the narrow one). tolerance: how
  // close the engine's drawn marks read as "matched" for the glow (no effect on the win test,
  // which uses the arc alone). hold: seconds all three must hold together before `nailed` fires.
  glass: {
    field: 12, // degrees, the view's width
    marks: { tower: { az: 3, arc: 12 }, flame: { az: 0, arc: 4 }, cock: { az: -3, arc: 12 } },
    tolerance: 0.5,
    hold: 0.6,
    collarSpeed: 20, // degrees a second
  },

  // The hint ladder (R19-style; Numbers): proofs after 240 s with no new one; the glass at 90, 150, 210 s.
  hints: { proofs: 240, glass: [90, 150, 210] },

  // Fog and dawn (dawn.js skyOf; critique F1: the fourth breakpoint is "nailed", matching dawn.js's
  // progress keys, not "at the glass" as the Numbers table first read).
  dawn: {
    fog: { arrive: 0.030, signedOn: 0.012, nailed: 0.006, castOff: 0.003 },
    fogColor: 0x8a908c, // "fog grey": one value for the dock's arrival fog and the breach's cover (UI direction, Palette)
    firstSun: 0xf0c878,
  },

  // The cast-off scene (R10, Numbers): no fanfare, a level camera, the ship under way.
  castOff: { length: 9, shipSpeed: 0.6 },

  drops: { chance: 0, ammo: 0, health: 0, maxLoose: 0 }, // nothing drops on the dock: nothing fights
  pickupRadius: 1.1,
  softlockDelay: 1.2,

  // Always-solid collision: the plan's walls, the pier's rails, the hull and the water's edge (dockEdges, never drawn), every named prop (dockmap.js).
  // The stage under the pier and the Pequod's deck swap in by dock.js dockBoxes (security A3).
  boxes: [...dockWalls(), ...dockEdges(), ...dockProps(), ...UNDER_PIER.props],
  pads: [],
  loot: [],
});
