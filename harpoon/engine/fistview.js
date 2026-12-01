// The bare hands in the warden's view (logic config.js FIST, the owner, 2026-11-30: "fist would be for all
// levels"): two closed fists at the bottom of the view, the right a little forward, each coming out of a
// rolled linen shirt cuff over a bare, weathered wrist (a nineteenth-century working man's hands, no glove).
// The four fingers are four knuckle rolls with the thumb laid across them, so the shape reads as a fist and
// not a mitt. On a punch (the rules' `punch` event, after the 0.1 s draw-back read from weapon.windup) one
// fist jabs straight out and comes back, alternating hands. Pose only; nothing is made per frame. One draw:
// both hands are one merged, vertex-tinted mesh per hand under one material (about 340 triangles in all).

import * as THREE from 'three';
import * as S from './sculpt.js';

const SKIN = 0x9a6346; // weathered, sun-browned
const KNUCKLE = 0x8a4f3a; // the knuckles a shade redder
const NAIL = 0xb08a72;
const LINEN = 0x6e6552; // an undyed shirt cuff, rolled
const LINEN_DARK = 0x554d3e;

// Motion (seconds): the jab out, held a moment, then back. Speeds in the view's metres: the fist travels
// about 0.2 m out in JAB (about 3 m/s) and the same back over RECOVER (about 0.9 m/s), so a punch reads
// (the whole of it is 0.34 s, under the rules' 0.5 s between punches).
const JAB = 0.07;
const HOLD = 0.05;
const RECOVER = 0.22;
const REACH = 0.16; // metres the fist goes out past rest
const DRAW = 0.05; // metres it comes back in the draw-back
const LOWER = 0.12; // a draw-back called off settles over this long

// Rest poses in the rig: [x, y, z, rotX, rotY, rotZ]. Right low and to the right; left further left and lower.
const RIGHT = [0.0, -0.03, 0.0, 0.55, 0.22, 0.12];
const LEFT = [-0.28, -0.05, 0.03, 0.5, -0.24, -0.14];

const clamp01 = (k) => Math.max(0, Math.min(1, k));
const smooth = (k) => k * k * (3 - 2 * k);

/** One right fist, knuckles forward (-Z), back of the hand up (+Y), the forearm running back toward the eye (+Z). */
function fistGeometry(seed) {
  const box = (w, h, d, x, y, z, hex, vary = 0.06) => S.tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, vary, seed);
  const along = (rTop, rBot, len, sides, z, hex, vary = 0.05) => S.tint(
    new THREE.CylinderGeometry(rTop, rBot, len, sides).rotateX(Math.PI / 2).translate(0, 0, z), hex, vary, seed,
  );
  const fingers = [0, 1, 2, 3].map((i) => box(0.021, 0.048, 0.042, -0.033 + i * 0.022, -0.006 - Math.abs(i - 1.5) * 0.003, -0.071 + Math.abs(i - 1.5) * 0.004, KNUCKLE, 0.08));
  return S.merge([
    along(0.05, 0.054, 0.2, 7, 0.2, LINEN), // the sleeve
    along(0.056, 0.056, 0.035, 7, 0.11, LINEN_DARK), // its rolled cuff
    along(0.033, 0.037, 0.06, 7, 0.07, SKIN), // the bare wrist
    box(0.088, 0.05, 0.08, 0, 0.002, -0.012, SKIN), // the back of the hand and the palm
    ...fingers, // four knuckle rolls, curled under
    box(0.07, 0.012, 0.03, 0, -0.03, -0.066, NAIL, 0.04), // the curled fingertips' nails, under the rolls
    S.tint(new THREE.BoxGeometry(0.024, 0.022, 0.066).rotateY(0.9).translate(0.03, -0.022, -0.058), SKIN, 0.06, seed), // the thumb, laid across
  ]);
}

/** worldCamera is accepted for the same call shape as the other tools; the hands have no world-side part. */
export function createFistTool(worldCamera) { // eslint-disable-line no-unused-vars
  const group = new THREE.Group();
  // seated up and enlarged in the rig (whose seat is the guns' grip, low right): both fists in frame, the right at the
  // lower middle-right and the left at the lower middle-left, at 844x390 and 667x320 as on a desktop window
  group.position.set(0.01, 0.12, -0.02);
  group.scale.setScalar(1.25);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0 });
  const rightGeo = fistGeometry(3);
  const right = new THREE.Mesh(rightGeo, mat);
  const left = new THREE.Mesh(rightGeo, mat);
  left.scale.x = -1; // the same hand, mirrored (three flips the winding for a mirrored object)
  for (const m of [right, left]) m.frustumCulled = false;
  group.add(right, left);

  let cfg = { windup: 0.1 };
  let side = 0; // 0: the right fist throws the next punch, 1: the left
  let strike = -1; // seconds since the punch landed; -1 when none is playing
  let drawn = 0; // 0 at rest .. 1 drawn back
  let lowerT = -1;
  let drawnFrom = 0;
  let thrower = right;

  function pose(m, p, dz = 0, dy = 0) {
    m.position.set(p[0], p[1] + dy, p[2] + dz);
    m.rotation.set(p[3], p[4], p[5]);
  }

  function cancel() {
    strike = -1;
    drawn = 0;
    lowerT = -1;
    pose(right, RIGHT);
    pose(left, LEFT);
  }

  function onEvent(ev) {
    if (ev.type !== 'punch') return;
    strike = 0;
    lowerT = -1;
  }

  function update(dt, player, weapon) {
    const step = dt > 0 ? dt : 0;
    const left_ = weapon && weapon.windup > 0 ? weapon.windup : 0;
    thrower = side === 0 ? right : left;
    const rest = thrower === right ? RIGHT : LEFT;
    const other = thrower === right ? left : right;
    pose(other, other === right ? RIGHT : LEFT);
    if (left_ > 0) {
      drawn = smooth(clamp01(1 - left_ / (cfg.windup || 0.1)));
      pose(thrower, rest, DRAW * drawn, -0.01 * drawn);
      return;
    }
    if (strike >= 0) {
      strike += step;
      let out;
      if (strike < JAB) out = smooth(strike / JAB) * (1 + DRAW / REACH) - DRAW / REACH; // from drawn back to full reach
      else if (strike < JAB + HOLD) out = 1;
      else out = 1 - smooth(clamp01((strike - JAB - HOLD) / RECOVER));
      pose(thrower, rest, -REACH * out, 0.012 * Math.max(0, out));
      if (strike >= JAB + HOLD + RECOVER) { strike = -1; drawn = 0; side = 1 - side; }
      return;
    }
    if (drawn > 0) { // a draw-back called off (a swap, a pause): it settles back
      if (lowerT < 0) { lowerT = 0; drawnFrom = drawn; }
      lowerT += step;
      drawn = drawnFrom * (1 - smooth(clamp01(lowerT / LOWER)));
      pose(thrower, rest, DRAW * drawn, -0.01 * drawn);
      if (drawn <= 0) { drawn = 0; lowerT = -1; }
      return;
    }
    pose(thrower, rest);
  }

  cancel();

  return {
    group, update, cancel, onEvent,
    setReducedFlash() { /* no flash */ },
    setConfig(spec) { if (spec && spec.windup > 0) cfg = { windup: spec.windup }; },
    setActive(on) {
      group.visible = !!on;
      if (!on) cancel();
    },
    dispose() { rightGeo.dispose(); mat.dispose(); },
  };
}
