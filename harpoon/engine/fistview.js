// The bare hands in the warden's view (logic config.js FIST, the owner, 2026-11-30: "fist would be for all
// levels"): two closed fists at the bottom of the view, each coming out of a rolled, undyed linen shirt cuff over
// a bare, weathered forearm (a nineteenth-century working sailor's hands, no glove).
//
// fist-sway (the owner, 2026-11-30: "fist should swing and piston as i walk, right now they stick out straight like
// zombie arms"; and "fist should punch when the fire button is hit"), built to the art critic's findings:
// - the walk: fistswing.js, a swing tied to ground covered (the sim's footstep counter), opposite arms, the fists
//   pumping forward-and-up and back-and-down, hanging lower while walking, pumping harder and higher at a sprint,
//   easing to rest over 0.3 s when the walk stops, and never moving while the warden stands;
// - the turn: the fists lag a touch against the look and roll with it (0.12 s);
// - the punch: both hands come up to a guard over the rules' 0.1 s draw-back (the thrower cocks back 4 cm), then on
//   the rules' `punch` event the thrower drives out toward the crosshair in 0.10 s (ease-out, 21 cm seen, about 2.1 m/s),
//   holds 0.06 s and comes back to the guard in 0.16 s (0.32 s out-hold-back; 0.42 s from the press), stopping
//   below the crosshair so it stays clear. Hands alternate. On the dock the punch is thrown the same, and strikes no one;
// - the hands: four separate knuckles with dark creases between them, the curled fingers under them, the thumb on
//   the inner side wrapped over the index and middle fingers, a bevelled back of the hand, a wrist that tapers into
//   a forearm, a thick turned-back cuff in a lighter linen with a dark turned edge; period touches by colour and a
//   few triangles: a tarred-rope band on the left wrist, a faded blue anchor tattoo on the right forearm, and
//   a pale scar across one knuckle. 432 triangles in all (228 the right hand with its marks, 204 the left; was about 340).
// Pose only; nothing is made per frame. Two meshes (one per hand), one material, no light of its own.

import * as THREE from 'three';
import * as S from './sculpt.js';
import { createFistSwing } from './fistswing.js';

const SKIN = 0x9a6346; // weathered, sun-browned
const KNUCKLE = 0x8e5440; // the knuckles a shade redder
const CREASE = 0x5a3426; // between the fingers
const SCAR = 0xc29a82;
const LINEN = 0xb88c68; // undyed oatmeal sleeve, pushed warm: under the yard and dock teal light (which takes red down) it still reads linen, not sage
const CUFF = 0xd0a882; // the rolled cuff, lighter
const CUFF_EDGE = 0x806450; // its turned edge
const TAR = 0x2a2218; // a tarred-rope wrist band
const INK = 0x3e4654; // the anchor tattoo: faded blue-black ink

// Motion (seconds), the critic's target spec. Distances in the group's metres (drawn at 1.25).
const OUT = 0.1; // the drive out, ease-out
const HOLD = 0.06;
const BACK = 0.16; // ease-in-out, back to the guard
const COCK = 0.032; // metres the thrower cocks back over the draw-back (4 cm seen)
const LOWER = 0.12; // a draw-back called off settles over this long
// The strike's end, from the thrower's rest: out along the look, in toward the middle and up (it stops below the crosshair)
const STRIKE = { right: [-0.03, -0.012, -0.17], left: [0.03, -0.012, -0.17] }; // (and the forearm turns 0.12 rad in: no straight tube)
const TURN_LAG = 0.025; // metres the fists trail the look at 1 rad/s (3 cm seen)
const TURN_ROLL = 0.09; // radians they roll with it at 1 rad/s (5 degrees)
const TURN_TAU = 0.15;

// Rest poses in the rig: [x, y, z, rotX, rotY, rotZ]. Right low and right of the middle, left low and left; forearms
// angled in toward the middle (rotY), knuckles a little forward (rotX).
const RIGHT = [-0.04, -0.03, 0.0, 0.5, 0.3, 0.12]; // (in from the right edge: the cuff shows left of the touch sprint button)
const LEFT = [-0.22, -0.045, 0.02, 0.46, -0.31, -0.14];

const clamp01 = (k) => Math.max(0, Math.min(1, k));
const smooth = (k) => k * k * (3 - 2 * k);
const easeOut = (k) => 1 - (1 - k) * (1 - k);

/**
 * One right fist, knuckles forward (-Z), back of the hand up (+Y), the forearm running back toward the eye (+Z).
 * mark: 'rope' (the tarred wrist band) or 'ink' (the anchor tattoo and the knuckle scar); the left hand is this
 * geometry mirrored. 192 triangles before its mark (+36 ink, +12 rope).
 */
function fistGeometry(seed, mark) {
  const box = (w, h, d, x, y, z, hex, vary = 0.06) => S.tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, vary, seed);
  // a tube along z (rEye: the radius at the eye's end, rFar: toward the knuckles); open-ended where its ends are hidden
  const along = (rEye, rFar, len, z, hex, open = true, sides = 6, vary = 0.05) => S.tint(
    new THREE.CylinderGeometry(rEye, rFar, len, sides, 1, open).rotateX(Math.PI / 2).translate(0, 0, z), hex, vary, seed,
  );
  const fingers = [0, 1, 2, 3].map((i) => box(0.019, 0.044, 0.04, -0.033 + i * 0.022, -0.004 - Math.abs(i - 1.5) * 0.003, -0.072 + Math.abs(i - 1.5) * 0.004, KNUCKLE, 0.08));
  const parts = [
    along(0.05, 0.056, 0.32, 0.32, LINEN), // the sleeve, long enough that its far (open) end never shows
    along(0.062, 0.062, 0.022, 0.15, CUFF, false), // its rolled cuff, thick, capped (its turned face shows)
    along(0.064, 0.064, 0.006, 0.137, CUFF_EDGE), // the cuff's dark turned edge
    along(0.042, 0.036, 0.06, 0.11, SKIN), // the bare forearm, swelling toward the elbow
    along(0.036, 0.03, 0.05, 0.055, SKIN), // the wrist, tapering into the hand
    box(0.084, 0.04, 0.075, 0, -0.002, -0.012, SKIN), // the palm and the back of the hand
    box(0.068, 0.01, 0.065, -0.004, 0.022, -0.014, SKIN), // its bevelled back: narrower on top, pulled in at the little finger
    box(0.08, 0.036, 0.03, 0, -0.008, -0.062, CREASE, 0.02), // dark behind the knuckles: the creases between them
    ...fingers, // four knuckles, separate
    box(0.082, 0.026, 0.024, 0, -0.035, -0.074, SKIN, 0.07), // the curled fingers under the knuckles, facing out
    box(0.045, 0.018, 0.02, -0.024, -0.026, -0.09, SKIN), // the thumb, wrapped over the index and middle fingers
    box(0.022, 0.026, 0.045, -0.036, -0.02, -0.042, SKIN), // its root, on the inner side of the hand, tucked in
  ];
  if (mark === 'rope') parts.push(along(0.039, 0.037, 0.014, 0.07, TAR, true, 6, 0.12)); // the tarred-rope band
  if (mark === 'ink') {
    parts.push(box(0.004, 0.003, 0.024, 0.004, 0.0395, 0.11, INK, 0.1)); // the faded anchor on top of the forearm: its shank
    parts.push(box(0.016, 0.003, 0.004, 0.004, 0.0395, 0.1, INK, 0.1)); // and its stock (arms and stock read as one bar at this size)
    parts.push(box(0.016, 0.003, 0.004, 0.011, 0.019, -0.079, SCAR, 0.02)); // a pale scar across a knuckle
  }
  return S.merge(parts);
}

/** worldCamera is accepted for the same call shape as the other tools; the hands have no world-side part. */
export function createFistTool(worldCamera) { // eslint-disable-line no-unused-vars
  const group = new THREE.Group();
  // seated up and enlarged in the rig (whose seat is the guns' grip, low right): both fists in frame, the right at the
  // lower middle-right and the left at the lower middle-left, at 844x390 and 667x320 as on a desktop window
  group.position.set(0.01, 0.12, -0.02);
  group.scale.setScalar(1.25);
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.82, metalness: 0, emissive: 0x1a1208 }); // a warm floor under the teal light (not a light)
  const rightGeo = fistGeometry(3, 'ink');
  const leftGeo = fistGeometry(5, 'rope');
  const right = new THREE.Mesh(rightGeo, mat);
  const left = new THREE.Mesh(leftGeo, mat);
  left.scale.x = -1; // a right hand, mirrored (three flips the winding for a mirrored object)
  for (const m of [right, left]) m.frustumCulled = false;
  group.add(right, left);

  const swing = createFistSwing();
  let cfg = { windup: 0.1 };
  let side = 0; // 0: the right fist throws the next punch, 1: the left
  let strike = -1; // seconds since the punch landed; -1 when none is playing
  let drawn = 0; // 0 at rest .. 1 drawn back
  let lowerT = -1;
  let drawnFrom = 0;
  let lastYaw = null;
  let turn = 0; // the eased look rate, rad/s

  function pose(m, p, o, dx = 0, dy = 0, dz = 0) {
    m.position.set(p[0] + o.x + dx, p[1] + o.y + dy, p[2] + o.z + dz);
    m.rotation.set(p[3] + o.rx, p[4] + o.ry, p[5] + o.rz);
  }

  function cancel() {
    strike = -1;
    drawn = 0;
    lowerT = -1;
    lastYaw = null;
    turn = 0;
    swing.reset();
    const o = { x: 0, y: 0, z: 0, rx: 0, ry: 0, rz: 0 };
    pose(right, RIGHT, o);
    pose(left, LEFT, o);
  }

  function onEvent(ev) {
    if (ev.type !== 'punch') return;
    strike = 0;
    lowerT = -1;
  }

  /** How far out the thrower is (0 at the guard, 1 at full reach, negative: cocked back) for the punch playing. */
  function strikeOut() {
    if (strike < OUT) return easeOut(strike / OUT) * (1 + drawn * COCK / 0.2) - drawn * COCK / 0.2;
    if (strike < OUT + HOLD) return 1;
    return 1 - smooth(clamp01((strike - OUT - HOLD) / BACK));
  }

  function update(dt, player, weapon) {
    const step = dt > 0 ? dt : 0;
    const windLeft = weapon && weapon.windup > 0 ? weapon.windup : 0;
    if (strike >= 0) strike += step;
    if (strike >= OUT + HOLD + BACK) { strike = -1; drawn = 0; side = 1 - side; }
    const punching = windLeft > 0 || strike >= 0;
    const o = swing.step(step, player, punching);
    // the turn: the fists trail the look and roll with it
    if (player && Number.isFinite(player.yaw) && step > 0) {
      const rate = lastYaw === null ? 0 : (player.yaw - lastYaw) / step;
      lastYaw = player.yaw;
      turn += (Math.max(-4, Math.min(4, rate)) - turn) * Math.min(1, step / TURN_TAU);
    }
    for (const h of [o.right, o.left]) { h.x += turn * TURN_LAG; h.rz += turn * TURN_ROLL; }

    const thrower = side === 0 ? right : left;
    const key = side === 0 ? 'right' : 'left';
    const rest = side === 0 ? RIGHT : LEFT;
    const other = side === 0 ? left : right;
    pose(other, side === 0 ? LEFT : RIGHT, side === 0 ? o.left : o.right);
    const ho = o[key];
    if (windLeft > 0 && strike < 0) { // the draw-back: cocked back a little, under the guard
      drawn = smooth(clamp01(1 - windLeft / (cfg.windup || 0.1)));
      pose(thrower, rest, ho, 0, -0.008 * drawn, COCK * drawn);
      return;
    }
    if (strike >= 0) {
      const k = strikeOut();
      const t = STRIKE[key];
      const kk = Math.max(0, k);
      pose(thrower, rest, ho, t[0] * kk, t[1] * kk, t[2] * k);
      thrower.rotation.x -= 0.25 * kk; // the knuckles come round to face the line thrower.rotation.y += (side === 0 ? 0.12 : -0.12) * kk; // the forearm angles in toward the line: a punch, not a straight tube
      return;
    }
    if (drawn > 0) { // a draw-back called off (a swap, a pause): it settles back
      if (lowerT < 0) { lowerT = 0; drawnFrom = drawn; }
      lowerT += step;
      drawn = drawnFrom * (1 - smooth(clamp01(lowerT / LOWER)));
      pose(thrower, rest, ho, 0, -0.008 * drawn, COCK * drawn);
      if (drawn <= 0) { drawn = 0; lowerT = -1; }
      return;
    }
    pose(thrower, rest, ho);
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
    /** triangles in both hands (the budget check) */
    triangles() { return [rightGeo, leftGeo].reduce((n, g) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0); },
    dispose() { rightGeo.dispose(); leftGeo.dispose(); mat.dispose(); },
  };
}
