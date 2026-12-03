// The Rabbit's stare (quay-fixes R24, R25; the owner's G2): from the moment his supper attack is
// certain the warden is held and the view is turned onto his face. Pure: no three, no randomness.
// The lock is derived each frame from the encounter's `stare` hook (hybrids.js supperStare), never
// stored, so it cannot leak into another room or outlive a restore.
//
// security A3 (quay-fixes): stareInput neutralises ONLY the copy of the input handed to
// movePlayer (feet and look). fire, interact and swap still reach the room's own step unchanged,
// by design (R26: fire, E and swap behave as they do today); tests/rabbitsupper.test.js asserts
// that nothing a held input could start (a scene's end, an item's use) happens across the lock.

/** Seconds of exponential ease (the time constant) as the view turns onto him. */
export const STARE_EASE = 0.12;
/** From this many seconds of the stare on, yaw and pitch are set exactly to the bearing. */
export const STARE_SNAP = 0.6;

/** The input movePlayer is given under the stare: no move, no look, no jump, no sprint. */
export function stareInput(input) {
  return { ...input, moveX: 0, moveZ: 0, lookDX: 0, lookDY: 0, jump: false, sprint: false };
}

const wrap = (a) => {
  let x = a;
  while (x > Math.PI) x -= 2 * Math.PI;
  while (x < -Math.PI) x += 2 * Math.PI;
  return x;
};

/** The yaw and pitch from the warden's eye to `target` ({ x, y, z }), pitch clamped to the player's limit. */
export function bearingTo(pl, target, pc) {
  const eye = pl.y + pc.eyeHeight;
  const dx = target.x - pl.x;
  const dz = target.z - pl.z;
  const yaw = Math.atan2(-dx, -dz); // forward is (-sin yaw, -cos yaw) (sim.js movePlayer)
  const lim = Number.isFinite(pc.pitchLimit) ? pc.pitchLimit : Math.PI / 2;
  const pitch = Math.max(-lim, Math.min(lim, Math.atan2(target.y - eye, Math.hypot(dx, dz))));
  return { yaw, pitch };
}

/**
 * Turns pl.yaw and pl.pitch toward `target` by an exponential ease-out (shortest arc), and from
 * STARE_SNAP seconds of the stare (`t`) on sets them exactly to the bearing. Mutates pl.
 */
export function stareStep(pl, target, t, dt, pc) {
  const b = bearingTo(pl, target, pc);
  if (t >= STARE_SNAP) {
    pl.yaw = pl.yaw + wrap(b.yaw - pl.yaw); // the same heading, kept continuous with the yaw it had
    pl.pitch = b.pitch;
    return;
  }
  const k = 1 - Math.exp(-Math.max(0, dt) / STARE_EASE);
  pl.yaw += wrap(b.yaw - pl.yaw) * k;
  pl.pitch += (b.pitch - pl.pitch) * k;
}
