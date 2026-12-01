// The harpoon contest (R5, R22; Numbers): three rounds, one barrel a round, nearest first; each
// barrel's bob and drift are sines of sim time (contest.barrelAt), so the view and the hit test
// read the one value and no random number is drawn. Ned Land's throws are fixed (hit, hit, miss);
// the tally of barrels hit; win on three of three, a loss costs nothing and restarts. Pure.
// (contest-ned) Ned's iron flies a real arc (nedFlightAt), and a cask the warden strikes after Ned splits (splits, splitHalf).

import { PLACES, SEA_Y } from './dockmap.js';

const MARK = PLACES.contestMark;

/**
 * Each cask's standing place to the side of the throwing line, metres (the owner's T3b, 2026-11-29): alternating 0.3 m
 * west, east, west, so from the mark the three no longer stand one behind another in a stack. A place only: the hit
 * radius, the bob, the drift each way and every distance out from the mark are as they were, so a cask is as hard to
 * hit as it was; the warden's aim turns about 2.1, 1.4 and 1.1 degrees off the line for the 8, 12 and 16 m casks.
 */
export const CASK_SIDE = Object.freeze([-0.3, 0.3, -0.3]);

/**
 * The height a cask's middle rides at, before its bob (the dock round; the owner, 2026-11-30: the sea lies 10 ft below
 * the dock): 0.08 m over the sea's surface, which is where it rode over the old surface (y 0 over a sea at -0.08).
 * The casks float on the new surface, 2.97 m lower than they did; their places, bob, drift and hit radius are as they were.
 */
export const CASK_FLOAT = SEA_Y + 0.08;

/** A fresh contest: round 0, nothing thrown yet. */
export function createContest() {
  return { active: false, round: 0, nedHits: [], wardenHits: [], nedStuck: [false, false, false], wardenStuck: [false, false, false], split: [false, false, false], splitAt: [-1, -1, -1], won: false };
}

/** Starts (or restarts, "fresh barrels") the contest at round 0. */
export function startContest(c) {
  c.active = true;
  c.round = 0;
  c.nedHits = [];
  c.wardenHits = [];
  c.nedStuck = [false, false, false];
  c.wardenStuck = [false, false, false];
  c.split = [false, false, false]; // (contest-ned) fresh barrels: every cask whole again
  c.splitAt = [-1, -1, -1];
  c.won = false;
}

/**
 * The barrel of `round` (0 to 2) at sim time `t`: its place, bobbing up and down
 * (cfg.contest.bobPeriod, bobAmplitude) and, past the nearest, drifting side to side
 * (cfg.contest.drift[round] each way, over driftPeriod) about its own place CASK_SIDE[round] to the
 * side of the throwing line. y is CASK_FLOAT and the bob (the cask rides on the sea, SEA_Y); the hit test (dock.js,
 * against harpoon.stepFlight's position) uses x, y, z and cfg.contest.hitRadius.
 */
export function barrelAt(round, t, cfg) {
  const C = cfg.contest;
  const dist = C.distances[round];
  const bob = Math.sin((2 * Math.PI * t) / C.bobPeriod) * C.bobAmplitude;
  const amt = C.drift[round] || 0;
  const drift = amt > 0 ? Math.sin((2 * Math.PI * t) / C.driftPeriod) * amt : 0;
  return { x: MARK.x + (CASK_SIDE[round] || 0) + drift, y: CASK_FLOAT + bob, z: MARK.z - dist };
}

/**
 * Ned's throw for the current round (cfg.contest.nedHits[round]): records the hit and whether his iron stands in the barrel.
 * `hit` overrides the table (post-merge: false when his iron struck a solid on its way, dock.js nedIronStrikes).
 */
export function nedThrow(c, cfg, hit = !!cfg.contest.nedHits[c.round]) {
  hit = !!hit;
  c.nedHits.push(hit);
  c.nedStuck[c.round] = hit;
  return hit;
}

/**
 * (contest-ned, the owner 2026-11-30: "a barrell shoudl split in half if the user hits it after ned") whether the warden's
 * hit splits the current round's cask: it does when Ned's iron already stands in it (rounds 1 and 2), never when Ned missed.
 */
export function splits(c, hit) {
  return !!hit && !!c.nedStuck[c.round];
}

/** The warden's result for the current round: records it (and a split, at sim time `at`), moves to the next (or finishes at 3). */
export function wardenThrow(c, hit, at = 0) {
  if (splits(c, hit)) { c.split[c.round] = true; c.splitAt[c.round] = at; }
  c.wardenHits.push(!!hit);
  c.wardenStuck[c.round] = !!hit;
  const done = c.round >= 2;
  if (!done) c.round += 1;
  else c.won = c.wardenHits.filter(Boolean).length >= 3;
  return done;
}

/**
 * (contest-ned) Ned's thrown iron on its arc: `f` = { from, to, T, g } (dock.js startNedFlight), `tau` seconds since it left
 * his hand. A real ballistic arc under g that leaves `from` and reaches `to` at T. Returns the place and the velocity.
 */
export function nedFlightAt(f, tau) {
  const k = Math.max(0, Math.min(f.T, tau));
  const vx = (f.to.x - f.from.x) / f.T; const vz = (f.to.z - f.from.z) / f.T;
  const vy0 = (f.to.y - f.from.y + 0.5 * f.g * f.T * f.T) / f.T;
  return { x: f.from.x + vx * k, y: f.from.y + vy0 * k - 0.5 * f.g * k * k, z: f.from.z + vz * k, vx, vy: vy0 - f.g * k, vz };
}

/**
 * (contest-ned) How far a split cask's two halves have come apart, `since` seconds after the split: `sep` metres each half
 * has moved out from the cask's middle, `roll` radians each has turned outward about the cask's length (open side coming
 * up), `dy` metres it has settled. Eased out over cfg.contest.split.partS, then they ride the sea's bob as the cask did.
 */
export function splitHalf(since, cfg) {
  const S = cfg.contest.split;
  if (!(since >= 0)) return { sep: 0, roll: 0, dy: 0 };
  const k = Math.min(1, since / S.partS); const e = 1 - (1 - k) * (1 - k) * (1 - k); // ease out: quick at the crack, settling
  return { sep: S.sep * e, roll: S.roll * e, dy: -S.sink * e };
}

/** True once all three rounds have been thrown both ways. */
export function finished(c) {
  return c.wardenHits.length >= 3 && c.nedHits.length >= 3;
}

/** The notice line's tally: Ned's barrels hit, the warden's (script.js NOTICES "notice, score"). */
export function tally(c) {
  return { ned: c.nedHits.filter(Boolean).length, warden: c.wardenHits.filter(Boolean).length };
}
