// The harpoon contest (R5, R22; Numbers): three rounds, one barrel a round, nearest first; each
// barrel's bob and drift are sines of sim time (contest.barrelAt), so the view and the hit test
// read the one value and no random number is drawn. Ned Land's throws are fixed (hit, hit, miss);
// the tally of barrels hit; win on three of three, a loss costs nothing and restarts. Pure.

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
  return { active: false, round: 0, nedHits: [], wardenHits: [], nedStuck: [false, false, false], wardenStuck: [false, false, false], won: false };
}

/** Starts (or restarts, "fresh barrels") the contest at round 0. */
export function startContest(c) {
  c.active = true;
  c.round = 0;
  c.nedHits = [];
  c.wardenHits = [];
  c.nedStuck = [false, false, false];
  c.wardenStuck = [false, false, false];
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

/** Ned's throw for the current round (cfg.contest.nedHits[round]): records the hit and whether his iron stands in the barrel. */
export function nedThrow(c, cfg) {
  const hit = !!cfg.contest.nedHits[c.round];
  c.nedHits.push(hit);
  c.nedStuck[c.round] = hit;
  return hit;
}

/** The warden's result for the current round: records it, moves to the next (or finishes at 3). */
export function wardenThrow(c, hit) {
  c.wardenHits.push(!!hit);
  c.wardenStuck[c.round] = !!hit;
  const done = c.round >= 2;
  if (!done) c.round += 1;
  else c.won = c.wardenHits.filter(Boolean).length >= 3;
  return done;
}

/** True once all three rounds have been thrown both ways. */
export function finished(c) {
  return c.wardenHits.length >= 3 && c.nedHits.length >= 3;
}

/** The notice line's tally: Ned's barrels hit, the warden's (script.js NOTICES "notice, score"). */
export function tally(c) {
  return { ned: c.nedHits.filter(Boolean).length, warden: c.wardenHits.filter(Boolean).length };
}
