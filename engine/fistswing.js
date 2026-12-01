// The bare hands' walk (fist-sway; the owner, 2026-11-30: "fist should swing and piston as i walk, right now they stick
// out straight like zombie arms"). Pure: no three.js, no DOM, so Node tests it (tests/fistswing.test.js).
//
// The swing is driven by ground covered, never by the clock: its phase is the sim's own footstep counter
// (logic/sim.js footfalls: player.stride runs 0..1 over one footstep's metres, player.foot flips each step), so a
// full arm cycle (left forward, then right forward) is two footsteps: 4.2 m walking (5.5 m/s: 1.31 cycles a second),
// 4.7 m at a sprint (8.5 m/s: 1.81 a second). Standing, the phase does not move, so neither do the arms; the swing's
// size eases to nothing over SETTLE and the hands come to rest. Opposite arm to the leading foot, as people walk:
// one fist comes forward and up (the piston) as the other drops back and down. At a sprint the swing is bigger
// and the fists pump higher. A punch (the draw-back or the strike playing) brings both hands up to a guard and
// stills the swing over GUARD_RISE.

export const FIST_SWING = Object.freeze({
  // per hand, at full walk, in the fist group's metres (the group is drawn at 1.25: the critic's view numbers / 1.25):
  // forward/back (z, ±5.8 cm seen), up/down with it (y, the piston, ±2.5 cm seen), tilt (rx, ±11°), hang (drop: the
  // walking hands 4 cm lower), the body's dip on each footfall (bob), and the fist coming in across the body (inward)
  walk: Object.freeze({ z: 0.046, y: 0.02, rx: 0.2, drop: 0.032, bob: 0.006, inward: 0.008 }),
  // at a sprint: ±9.4 cm, ±3.5 cm, ±19°, and the fists pump 2 cm higher, not lower
  sprint: Object.freeze({ z: 0.075, y: 0.028, rx: 0.34, drop: -0.016, bob: 0.01, inward: 0.014 }),
  settle: 0.3, // seconds: the swing's size eases to rest when the walk stops
  rise: 0.18, // seconds: the swing's size grows to full when a walk starts
  guardRise: 0.12, // seconds: both hands come up to the guard on a punch (over the rules' 0.1 s draw-back)
  guardFall: 0.3, // seconds: and settle back after it
  // the guard: both hands up 6 cm and in, knuckles toward the line of sight (metres, radians)
  guard: Object.freeze({ y: 0.048, z: -0.024, x: 0.012, rx: -0.14 }),
});

const TAU = Math.PI * 2;

/** The arm cycle's phase 0..1 from the sim's footstep counter: one cycle is two footsteps. */
export function stridePhase(player) {
  if (!player) return 0;
  const s = Number.isFinite(player.stride) ? player.stride : 0;
  const foot = player.foot ? 1 : 0;
  const p = (foot + s) / 2;
  return p - Math.floor(p);
}

/** How much of the swing the gait asks for: 0 standing or in the air, 1 walking, the sprint's weight sprinting. */
export function gaitWeight(player) {
  if (!player || !player.moving || !player.grounded || player.climbing) return { walk: 0, sprint: 0 };
  return player.sprinting ? { walk: 0, sprint: 1 } : { walk: 1, sprint: 0 };
}

const ZERO = () => ({ x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 });

/**
 * The two hands' offsets from their rest poses for a phase, the walk and sprint weights (0..1 each) and the guard
 * (0..1). side: +1 the right hand, -1 the left. Plain numbers; zero everywhere when every weight is zero.
 */
export function swingPose(phase, walk, sprint, guard = 0) {
  const W = FIST_SWING.walk; const S = FIST_SWING.sprint; const G = FIST_SWING.guard;
  const free = 1 - guard; // the guard stills the swing
  const amp = (k) => (walk * W[k] + sprint * S[k]) * free;
  const out = {};
  for (const [name, side] of [['right', 1], ['left', -1]]) {
    const o = ZERO();
    const sw = Math.sin(TAU * phase) * side; // +1: this hand forward
    const step = 0.5 - 0.5 * Math.cos(TAU * 2 * phase); // 0 at each footfall, 1 mid-step: the body's own dip and rise
    o.z = -amp('z') * sw; // forward is -z
    o.y = amp('y') * sw - amp('drop') - amp('bob') * (1 - step); // the piston: forward is up; walking, the hands hang lower
    o.x = -side * amp('inward') * Math.max(0, sw); // coming forward, the fist swings in across the body a touch
    o.rx = -amp('rx') * sw; // forward, the knuckles tip up; back, down
    o.rz = side * amp('rx') * 0.25 * sw;
    o.y += G.y * guard;
    o.z += G.z * guard;
    o.x += -side * G.x * guard;
    o.rx += G.rx * guard;
    out[name] = o;
  }
  return out;
}

const ease = (cur, target, dt, tau) => {
  if (!(dt > 0)) return cur;
  const next = tau > 0 ? cur + (target - cur) * Math.min(1, dt / tau) : target;
  return Math.abs(target - next) < 1e-3 ? target : next; // arrives, and then holds exactly still
};

/**
 * One pair of hands' swing state. step(dt, player, punching) returns swingPose's offsets for this frame. The phase is
 * read from the player only while he is walking on the ground (held otherwise, so a stop never jumps it); the weights
 * ease toward the gait over rise/settle seconds; the guard eases toward `punching`.
 */
export function createFistSwing() {
  let phase = 0;
  let walk = 0;
  let sprint = 0;
  let guard = 0;
  return {
    step(dt, player, punching = false) {
      const d = dt > 0 ? dt : 0;
      const want = gaitWeight(player);
      if (want.walk || want.sprint) phase = stridePhase(player);
      const moving = want.walk + want.sprint > 0;
      walk = ease(walk, want.walk, d, (moving ? FIST_SWING.rise : FIST_SWING.settle) / 3);
      sprint = ease(sprint, want.sprint, d, (moving ? FIST_SWING.rise : FIST_SWING.settle) / 3);
      if (walk < 1e-4) walk = want.walk ? walk : 0;
      if (sprint < 1e-4) sprint = want.sprint ? sprint : 0;
      guard = ease(guard, punching ? 1 : 0, d, (punching ? FIST_SWING.guardRise : FIST_SWING.guardFall) / 3);
      if (guard < 1e-4 && !punching) guard = 0;
      return swingPose(phase, walk, sprint, guard);
    },
    reset() { phase = 0; walk = 0; sprint = 0; guard = 0; },
    get state() { return { phase, walk, sprint, guard }; },
  };
}
