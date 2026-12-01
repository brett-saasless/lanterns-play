// The lay tickets show they have been taken (the tavern-fiddler round; the owner, 2026-11-30: "there should be some
// indication of the lays disappering when picked up so the user cna see something has changed"). The knot board's way
// (chandlery.js, proofs.knot): the ticket the warden holds is gone from the spike, read straight from
// sim.waves.proofs.lay every frame. Here it also LIFTS off: up over the spike's point and toward the warden, a quarter
// turn of tilt, then gone, in `time` seconds (0.35 s). A ticket swapped back comes down onto its place the same way
// reversed. Pure: no three.js, no DOM (tavern.js applies the pose to the tickets' quads; tests/tavernfiddler.test.js reads it).

export const LAY_LIFT = Object.freeze({ time: 0.35, rise: 0.3, toward: 0.16, tiltDeg: 35, shrinkFrom: 0.6 });

/**
 * A ticket's pose at lift progress k (0 on the spike, 1 gone): { dy, dz, tilt (radians, about its own x), scale }.
 * dz is toward the room (-z, where the warden stands at the bar's front). It rises fast and eases out; it shrinks to
 * nothing over the last 40 % (the material is cut out with alphaTest, so it shrinks rather than fades).
 */
export function liftPose(k) {
  const L = LAY_LIFT; const t = Math.max(0, Math.min(1, Number.isFinite(k) ? k : 0));
  const e = 1 - (1 - t) * (1 - t); // ease out
  const s = t <= L.shrinkFrom ? 1 : 1 - (t - L.shrinkFrom) / (1 - L.shrinkFrom);
  return { dy: L.rise * e, dz: -L.toward * e, tilt: (L.tiltDeg * Math.PI / 180) * e, scale: Math.max(0, s) };
}

/**
 * The three tickets' lift state: update(heldKey, dt) moves each ticket's progress toward 1 if it is the one held and
 * toward 0 otherwise, at 1 / time a second, and returns { [key]: { k, shown, pose } }. `shown` is false only when the
 * ticket is wholly gone (k = 1): then it is not drawn at all. A fresh state starts with whatever is held already gone
 * (a restored game shows no lift).
 */
export function createLayLift(keys, held = null) {
  const k = Object.fromEntries(keys.map((key) => [key, key === held ? 1 : 0]));
  function update(heldKey, dt) {
    const step = Math.max(0, Number.isFinite(dt) ? dt : 0) / LAY_LIFT.time;
    const out = {};
    for (const key of keys) {
      const goal = key === heldKey ? 1 : 0;
      k[key] = goal === 1 ? Math.min(1, k[key] + step) : Math.max(0, k[key] - step);
      out[key] = { k: k[key], shown: k[key] < 1, pose: liftPose(k[key]) };
    }
    return out;
  }
  return { update, progress: (key) => k[key] };
}
