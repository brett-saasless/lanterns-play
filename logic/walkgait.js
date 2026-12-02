// A man's walk, for the dock's cast (the owner, 2026-11-30: "qeequeg just glide.he needs joints and he needs to walk").
//
// Pure: numbers in, numbers out, no three.js. The engine (engine/castrig.js) reads the pose and lays the sculpt kit's
// limb segments (thigh, shin, boot; upper arm, forearm, hand) along it, as the Rose Court's guards are laid
// (engine/cast.js placeLeg). The werewolf's run (werewolfgait.js) is phased by distance and plants its paws in the rig's
// frame, which holds while he runs straight on a road; Queequeg follows a man who turns, stops and starts, so here every
// foot is planted in the WORLD: while it stands it does not move at all, and in the air it swings to where the body will
// be at the middle of its next stance. Only a planted foot's own contact point (the heel as it strikes, the ball as it
// pushes off) touches the ground, so the foot rolls heel to toe and never skates.
//
// The legs stay in reach because the hips ride as high as the planted feet allow (the compass gait): the pelvis is the
// nominal height, or lower wherever a planted foot would otherwise be out of reach. That is the body's bob.
//
// World frame: metres, y up, a heading h faces (-sin h, 0, -cos h) (three.js rotation.y = h on a figure that faces -z);
// his right is (cos h, 0, -sin h). Side -1 is his left foot (at -x in his own frame), +1 his right.

const TAU = Math.PI * 2;
const clamp = (k, a = 0, b = 1) => Math.max(a, Math.min(b, k));
const smooth = (k) => { const c = clamp(k); return c * c * (3 - 2 * c); };
const lerp = (a, b, k) => a + (b - a) * k;
const wrap = (a) => { const r = (a + Math.PI) % TAU; return (r < 0 ? r + TAU : r) - Math.PI; };
const f = (o) => { Object.values(o).forEach((v) => { if (v && typeof v === 'object' && !Object.isFrozen(v)) f(v); }); return Object.freeze(o); };

/**
 * The gait's numbers. A walk, never a run: a foot is always on the ground (duty over 0.5). `vRef` is the speed the
 * fast end of each [slow, fast] pair belongs to (mate.js MATE_SPEED, 3.2 m/s).
 *   step: L(v) = max * (1 - exp(-(v + v0) / k)) metres a step (one foot's advance is two of them); the cadence is v / L.
 *   duty: share of a cycle each foot stands, [slow, fast]. idleCadence: steps a second when he steps without walking
 *   (turning on the spot, or settling his feet as he stops).
 */
export const WALK = f({
  vRef: 3.2,
  step: { max: 0.86, v0: 0.35, k: 1.1 },
  duty: [0.62, 0.54],
  minCadence: 1.4,
  idleCadence: 2.4,
  speedTau: 0.12, // seconds: the speed the stride reads is smoothed this much (the logic's speed is all or nothing)
  turnRate: 5, // rad/s, the body coming round to the way he walks
  faceRate: 0.7, // rad/s, the body coming round on the spot to what he faces
  faceStart: 0.9, faceStop: 0.08, // rad: he turns his body once what he faces is this far off his front, till it is this near
  settle: 0.05, settleYaw: 0.3, // a foot is home within this of its rest spot (m, rad)
  startOff: 0.14, startYaw: 0.35, // a standing foot this far from home (m, rad) makes him step
  teleport: 1.0, // metres in one frame: a reseat, not a step
  edge: 0.6, // metres a foothold may differ from the floor under his hips before it is an edge, not a step
  catchAt: 0.72, // a standing foot further than this share of the leg from its hip (on the plan) is lifted at once
  width: [1.0, 0.75], // stance width, a share of the hips' width, [slow, fast]
  aft: [0.025, 0.075], // metres each footfall lands behind the body's mid-stance spot: the leg reaches less in front, pushes off further behind, as a man's does
  toeOut: 0.07, // rad each foot turns out
  lift: [0.05, 0.1], // swing clearance (m)
  heelUp: 0.1, // the heel's extra rise early in the swing at full speed (m)
  heelStrike: [0.12, 0.3], toeOff: [0.3, 0.8], // foot pitch (rad): toes up as it lands, heel up as it leaves
  drop: 0.035, // the hips ride this much lower at full speed (m)
  bob: [0.006, 0.014], // added lift of the hips over a standing foot (m)
  sway: [0.026, 0.014], // the hips over the standing foot (m)
  pelvisYaw: 0.35, pelvisYawMax: 0.2, // rad per metre the feet are split, and its limit
  roll: [0.025, 0.045], // the swinging side's hip drops (rad)
  lean: 0.05, // forward lean at full speed (rad)
  slopeShort: 0.45, // share of the step taken off per unit of the ground's rise (the gangway rises 0.49 a metre)
  slopeLean: 0.45, // rad of lean per unit of the ground's rise ahead (into a climb; back a little going down)
  arm: { k: 0.8, max: 0.5, elbow: [0.12, 0.42] }, // swing rad per metre of foot split; elbow bend [slow, fast]
  idle: { shift: 0.012, rate: 0.19, roll: 0.02 }, // weight from foot to foot while he stands (m, Hz, rad)
});

/**
 * A figure's legs from its height and build (dockcast.js figure(): the hips at half the height, the hip joints 3 cm
 * under them inside the coat). Feet: the ankle `ankleH` over the ground, the heel `heel` behind it, the ball `ball`
 * ahead, the toe `toe` ahead. Arms: upper arm and forearm lengths (the figure's own, from its hanging arm).
 */
export function walkerDims({ h = 1.8, build = 1 } = {}) {
  const s = h / 1.8;
  return f({ h, s, hipY: 0.5 * h - 0.03, hipX: 0.092 * build * 1.04, thigh: 0.41 * s, shin: 0.39 * s, ankleH: 0.08, heel: 0.07, ball: 0.13, toe: 0.2 });
}

/** Metres a step at speed v. */
export const stepLength = (v) => WALK.step.max * (1 - Math.exp(-(Math.max(0, v) + WALK.step.v0) / WALK.step.k));
/** Steps a second at speed v (walking). */
export const cadence = (v) => Math.max(WALK.minCadence, Math.max(0, v) / stepLength(v));
/** The share of a cycle a foot stands at speed v. */
export const dutyAt = (v) => lerp(WALK.duty[0], WALK.duty[1], clamp(v / WALK.vRef));

// a foot may stand up to a stair's rise above the hips' own floor, so a foot's floor is asked from this much over it
// (levels.js answers the highest surface within a step of the height it is asked from)
const FOOT_HINT = 0.6;
const fwdX = (h) => -Math.sin(h); const fwdZ = (h) => -Math.cos(h);
const rightX = (h) => Math.cos(h); const rightZ = (h) => -Math.sin(h);

function newFoot(side) {
  return { side, off: side < 0 ? 0 : 0.5, planted: true, skip: false, k0: 0, x: 0, y: 0, z: 0, yaw: 0, gp: 0, theta: 0, k: 0, q: 0.5,
    fx: 0, fy: 0, fz: 0, fyaw: 0, fgp: 0, ftheta: 0, tx: 0, ty: 0, tz: 0, tyaw: 0, tgp: 0 };
}

/** A walker standing at (x, z) on `ground` (ground(x, z, yHint) -> floor height), facing `heading`. */
export function createWalker({ x = 0, z = 0, heading = 0, dims = walkerDims(), ground = () => 0, y = 0 } = {}) {
  const w = { dims, x, z, y: 0, slope: 0, heading, omega: 0, vx: 0, vz: 0, speed: 0, raw: 0, moving: false, stepping: false, phase: 0, t: 0, facing: false,
    feet: [newFoot(-1), newFoot(1)], steps: 0, catches: 0 };
  w.y = ground(x, z, y);
  for (const ft of w.feet) home(w, ft, ground);
  return w;
}

// where foot `ft` stands at rest under the body (heading `h`, body at bx, bz), into ft.t*
function restSpot(w, ft, h, bx, bz, vk) {
  const wd = w.dims.hipX * lerp(WALK.width[0], WALK.width[1], vk);
  ft.tx = bx + rightX(h) * ft.side * wd;
  ft.tz = bz + rightZ(h) * ft.side * wd;
  ft.tyaw = h - ft.side * WALK.toeOut;
  if (vk > 0) { const back = lerp(WALK.aft[0], WALK.aft[1], vk); ft.tx -= fwdX(h) * back; ft.tz -= fwdZ(h) * back; }
}
const _g = [0, 0];
/**
 * The foot's lie at (x, z) facing yaw: into _g [y, pitch], the height of the ground point under the ankle and the foot's
 * pitch, taken from the ground under the heel and under the ball so both stand on it (across the plank's head, or a
 * stair's nosing, the chord between them), the pitch limited to 0.6 rad.
 */
function footLie(w, x, z, yaw, hint, ground) {
  const d = w.dims; const hx = fwdX(yaw); const hz = fwdZ(yaw);
  const yb = ground(x + hx * d.ball, z + hz * d.ball, hint); const yh = ground(x - hx * d.heel, z - hz * d.heel, hint);
  const yc = ground(x, z, hint);
  if (Math.abs(yb - yc) > WALK.edge || Math.abs(yh - yc) > WALK.edge) { _g[0] = yc; _g[1] = 0; return _g; } // over an edge: flat on what is under the ankle
  const gp = clamp(Math.atan2(yb - yh, d.ball + d.heel), -0.6, 0.6);
  _g[0] = yh + (yb - yh) * d.heel / (d.ball + d.heel); _g[1] = gp;
  return _g;
}
function home(w, ft, ground) {
  restSpot(w, ft, w.heading, w.x, w.z, 0);
  ft.x = ft.tx; ft.z = ft.tz; ft.yaw = ft.tyaw; footLie(w, ft.x, ft.z, ft.yaw, w.y + FOOT_HINT, ground); ft.y = _g[0]; ft.gp = _g[1];
  ft.theta = 0; ft.planted = true; ft.skip = false; ft.k = 0;
}
const offHome = (w, ft) => { restSpot(w, ft, w.heading, w.x, w.z, 0); return [Math.hypot(ft.x - ft.tx, ft.z - ft.tz), Math.abs(wrap(ft.yaw - ft.tyaw))]; };

/**
 * One frame. `to` is where the logic has put him this frame ({ x, z }: mate.js's position, the truth); `face` an optional
 * heading he would turn his body to while he stands (what he is looking at), or null. Returns w.
 */
export function stepWalker(w, to, ground, dt, face = null) {
  dt = Number.isFinite(dt) ? clamp(dt, 0, 0.1) : 0;
  const tx = Number.isFinite(to && to.x) ? to.x : w.x; const tz = Number.isFinite(to && to.z) ? to.z : w.z;
  const dx = tx - w.x; const dz = tz - w.z; const moved = Math.hypot(dx, dz);
  if (moved > WALK.teleport) { // reseated (a restore, the contest's hand-over): stand where he is put
    w.x = tx; w.z = tz; w.y = ground(tx, tz, w.y); w.vx = 0; w.vz = 0; w.speed = 0; w.raw = 0; w.omega = 0; w.stepping = false; w.moving = false;
    for (const ft of w.feet) home(w, ft, ground);
    return w;
  }
  w.t += dt;
  // his speed: the logic's own when it gives one (to.speed, mate.js: the engine's frame time need not be the step the
  // logic took), else what he covered over dt; his way: the way he moved
  const given = Number.isFinite(to && to.speed) ? Math.max(0, to.speed) : null;
  let rvx = dt > 0 ? dx / dt : 0; let rvz = dt > 0 ? dz / dt : 0;
  if (given !== null) { const k = moved > 1e-9 ? given / moved : 0; rvx = dx * k; rvz = dz * k; if (moved <= 1e-9 && given > 0) { rvx = w.vx; rvz = w.vz; } }
  w.raw = given !== null ? given : Math.hypot(rvx, rvz);
  const a = dt > 0 ? 1 - Math.exp(-dt / WALK.speedTau) : 0;
  w.vx += (rvx - w.vx) * a; w.vz += (rvz - w.vz) * a;
  w.speed = Math.hypot(w.vx, w.vz);
  if (w.speed < 1e-4 && w.raw === 0) { w.vx = 0; w.vz = 0; w.speed = 0; }
  w.x = tx; w.z = tz; w.y = ground(tx, tz, w.y);
  { // the ground's rise per metre along his heading (the gangway's plank, a stair): he leans into a climb
    const ax = fwdX(w.heading) * 0.3; const az = fwdZ(w.heading) * 0.3;
    const ya = ground(tx + ax, tz + az, w.y + FOOT_HINT); const yb = ground(tx - ax, tz - az, w.y + FOOT_HINT);
    const edge = Math.abs(ya - w.y) > WALK.edge || Math.abs(yb - w.y) > WALK.edge; // a drop at an edge is not a slope
    const sl = edge ? 0 : (ya - yb) / 0.6;
    w.slope = Number.isFinite(sl) ? clamp(sl, -1, 1) : 0;
  }
  w.moving = w.raw > 0.05 || w.speed > 0.1;
  w.v = 0;
  // the body comes round: to the way he walks, or on the spot to what he faces
  const h0 = w.heading;
  if (w.raw > 0.05 && w.speed > 0.2) {
    w.heading += clamp(wrap(Math.atan2(-w.vx, -w.vz) - w.heading), -WALK.turnRate * dt, WALK.turnRate * dt);
    w.facing = false;
  } else if (!w.moving && Number.isFinite(face)) {
    const off = wrap(face - w.heading);
    if (!w.facing && Math.abs(off) > WALK.faceStart) w.facing = true;
    if (w.facing) { w.heading += clamp(off, -WALK.faceRate * dt, WALK.faceRate * dt); if (Math.abs(off) < WALK.faceStop) w.facing = false; }
  } else w.facing = false;
  w.heading = wrap(w.heading);
  const om = dt > 0 ? wrap(w.heading - h0) / dt : 0;
  w.omega += (om - w.omega) * a;

  // the logic's own speed this frame is exact (mate.js moves him at MATE_SPEED or not at all), so the stride reads it at
  // once; the smoothed speed only carries him through the frame or two either side of a stop
  const v = w.moving ? Math.max(w.raw, w.speed) : 0;
  const pvx = w.raw > 0.05 ? rvx : 0; const pvz = w.raw > 0.05 ? rvz : 0; // the velocity a swinging foot leads (none once the logic has stopped him: the foot comes down beside the other)
  const vk = clamp(v / WALK.vRef);
  // on a slope he shortens his step (and so quickens it): the gangway's 26 degrees take about a fifth off
  const short = 1 - WALK.slopeShort * Math.min(1, Math.abs(w.slope || 0));
  const c = w.moving ? Math.max(WALK.minCadence, v / (stepLength(v) * short)) : WALK.idleCadence;
  const rate = c / 2; // cycles a second (a cycle is two steps)
  const duty = w.moving ? dutyAt(v) : WALK.duty[0];
  const sw = 1 - duty;
  w.v = v; w.cadence = w.stepping ? c : 0; w.stepLen = w.moving ? stepLength(v) * short : 0; w.duty = duty;

  if (!w.stepping) {
    let lead = null; let worst = 0;
    for (const ft of w.feet) {
      const [d, y] = offHome(w, ft);
      const bad = Math.max(d / WALK.startOff, y / WALK.startYaw);
      if (bad > worst) { worst = bad; lead = ft; }
    }
    if (w.moving || worst > 1) {
      w.stepping = true;
      if (w.moving) { // the foot behind goes first
        const fh = (ft) => (ft.x - w.x) * fwdX(w.heading) + (ft.z - w.z) * fwdZ(w.heading);
        lead = fh(w.feet[0]) <= fh(w.feet[1]) ? w.feet[0] : w.feet[1];
      }
      // from a stand straight into his walking speed (the logic has no acceleration), the first step is a quick one: it
      // starts part way through its swing, so the foot left standing lifts before the body is out of its reach
      w.phase = lead.off + (w.moving ? sw * 0.6 * clamp(v / WALK.vRef) : 0) - 1e-6;
      for (const ft of w.feet) { ft.skip = false; ft.q = 0.5; }
    }
  }
  if (w.stepping) {
    // walking, the phase is the ground covered (a cycle is two steps), so the feet keep pace with the body whatever the
    // frame's clock says; stepping on the spot, it is time
    w.phase += w.moving && w.raw > 0.05 ? moved / (2 * stepLength(v) * short) : rate * dt;
    if (w.phase > 1e6) w.phase -= Math.floor(w.phase);
    for (const ft of w.feet) {
      const u = ((w.phase - ft.off) % 1 + 1) % 1;
      if (u < sw) {
        if (ft.planted && !ft.skip) {
          // the start of this foot's swing: does it need to go anywhere?
          const [d, y] = offHome(w, ft);
          if (!w.moving && d < WALK.settle && y < WALK.settleYaw) ft.skip = true;
          else { ft.planted = false; ft.k0 = u / sw; ft.fx = ft.x; ft.fy = ft.y; ft.fz = ft.z; ft.fyaw = ft.yaw; ft.fgp = ft.gp; ft.ftheta = ft.theta; }
        }
        if (!ft.planted) {
          const k = clamp((u / sw - ft.k0) / Math.max(1e-6, 1 - ft.k0)); ft.k = k; // through what is left of the swing
          const lead = (sw - u) / rate + duty / (2 * rate); // seconds to the middle of its next stance
          const ht = w.heading + clamp(w.omega * lead, -0.35, 0.35);
          restSpot(w, ft, ht, w.x + pvx * (w.moving ? lead : 0), w.z + pvz * (w.moving ? lead : 0), vk);
          ft.ty = ground(ft.tx, ft.tz, w.y + FOOT_HINT);
          // a foothold off the edge he walks on (past the plank's head, over a deck's break) is no foothold: the foot
          // comes down beside him instead
          if (Math.abs(ft.ty - w.y) > WALK.edge) restSpot(w, ft, ht, w.x, w.z, 0);
          footLie(w, ft.tx, ft.tz, ft.tyaw, w.y + FOOT_HINT, ground); ft.ty = _g[0]; ft.tgp = _g[1];
          const e = smooth(k);
          ft.x = lerp(ft.fx, ft.tx, e); ft.z = lerp(ft.fz, ft.tz, e);
          // the clearance over the swing, and early in it the heel coming up behind as the knee folds (the thigh is already
          // coming through while the foot is still behind)
          const lift = lerp(WALK.lift[0], WALK.lift[1], vk) * Math.sin(Math.PI * k) + WALK.heelUp * vk * Math.sin(Math.PI * clamp(k / 0.55));
          const ey = ft.ty > ft.fy ? smooth(k / 0.45) : e; // uphill the foot rises ahead of its travel, as a man lifts his knee to a step
          ft.y = Math.max(lerp(ft.fy, ft.ty, ey), ground(ft.x, ft.z, w.y + FOOT_HINT)) + lift;
          ft.yaw = ft.fyaw + wrap(ft.tyaw - ft.fyaw) * e;
          ft.gp = lerp(ft.fgp, ft.tgp, e);
          const hs = lerp(WALK.heelStrike[0], WALK.heelStrike[1], vk);
          ft.theta = ft.ftheta * (1 - smooth(k / 0.3)) - hs * smooth((k - 0.55) / 0.45);
        }
      } else {
        if (!ft.planted) { // it lands where it was going
          ft.planted = true; ft.x = ft.tx; ft.z = ft.tz; ft.y = ft.ty; ft.yaw = ft.tyaw; ft.gp = ft.tgp; ft.k = 0; w.steps += 1;
        }
        ft.skip = false;
        const q = (u - sw) / duty; ft.q = q;
        if (w.moving) {
          const hs = lerp(WALK.heelStrike[0], WALK.heelStrike[1], vk); const to2 = lerp(WALK.toeOff[0], WALK.toeOff[1], vk);
          ft.theta = q < 0.15 ? -hs * (1 - smooth(q / 0.15)) : q > 0.55 ? to2 * smooth((q - 0.55) / 0.45) : 0;
        } else ft.theta *= Math.exp(-dt * 12); // settling: the foot goes flat
      }
    }
    // the catch: a standing foot the hips are about to leave behind (a turn of the logic's path no stride foresaw) lifts
    // now, while the other stands, rather than be dragged
    for (const ft of w.feet) {
      const other = ft === w.feet[0] ? w.feet[1] : w.feet[0];
      if (!ft.planted || !other.planted || !w.moving) continue;
      const hx = w.x + rightX(w.heading) * ft.side * w.dims.hipX; const hz = w.z + rightZ(w.heading) * ft.side * w.dims.hipX;
      if (Math.hypot(ft.x - hx, ft.z - hz) > WALK.catchAt * (w.dims.thigh + w.dims.shin)) {
        w.phase = ft.off + 1e-6; w.catches += 1;
        ft.planted = false; ft.k0 = 0; ft.fx = ft.x; ft.fy = ft.y; ft.fz = ft.z; ft.fyaw = ft.yaw; ft.fgp = ft.gp; ft.ftheta = ft.theta;
        break;
      }
    }
    if (!w.moving && w.feet.every((ft) => ft.planted)) {
      const home2 = w.feet.every((ft) => { const [d, y] = offHome(w, ft); return d < WALK.settle && y < WALK.settleYaw; });
      if (home2) w.stepping = false;
    }
  } else {
    for (const ft of w.feet) { ft.theta *= Math.exp(-dt * 12); ft.k = 0; }
  }
  return w;
}

// ---- the pose ---------------------------------------------------------------------------------------------------

/** Foot `ft`'s points (world): ankle, heel, ball, toe into out.{ankle, heel, ball, toe} ([x, y, z] each). */
function footPoints(w, ft, o, theta = ft.theta) {
  const d = w.dims; const hx = fwdX(ft.yaw); const hz = fwdZ(ft.yaw);
  // in the foot's vertical plane: (along, up) from the ground point under the ankle, flat on ground pitch gp, then rolled
  // about the heel (theta < 0, toes up) or the ball (theta > 0, heel up)
  const gp = ft.gp; const al = gp - theta;
  const rot = (a, u, ang) => [a * Math.cos(ang) - u * Math.sin(ang), a * Math.sin(ang) + u * Math.cos(ang)];
  const piv = theta < 0 ? -d.heel : d.ball;
  const P = rot(piv, 0, gp); // the pivot on the ground
  const at = (a, u) => { const r = rot(a - piv, u, al); return [P[0] + r[0], P[1] + r[1]]; };
  const put = (key, pa) => { const v = o[key] || (o[key] = [0, 0, 0]); v[0] = ft.x + hx * pa[0]; v[1] = ft.y + pa[1]; v[2] = ft.z + hz * pa[0]; };
  put('ankle', at(0, d.ankleH)); put('heel', at(-d.heel, 0)); put('ball', at(d.ball, 0)); put('toe', at(d.toe, 0.012));
  o.yaw = ft.yaw; o.pitch = al;
  return o;
}

/** Two-bone reach: the knee (or elbow) for root H, tip A, lengths l1, l2, bending toward unit `bend`; into k. Returns |A - H| over the reach. */
function ik(H, A, l1, l2, bend, k) {
  let dx = A[0] - H[0]; let dy = A[1] - H[1]; let dz = A[2] - H[2];
  const D = Math.hypot(dx, dy, dz);
  const L = Math.max(1e-4, Math.min(D, (l1 + l2) * 0.9999));
  if (D > 1e-9) { dx /= D; dy /= D; dz /= D; } else { dx = 0; dy = -1; dz = 0; }
  const ca = clamp((l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), -1, 1); const sa = Math.sqrt(1 - ca * ca);
  const dot = bend[0] * dx + bend[1] * dy + bend[2] * dz;
  let ex = bend[0] - dot * dx; let ey = bend[1] - dot * dy; let ez = bend[2] - dot * dz;
  const el = Math.hypot(ex, ey, ez);
  if (el < 1e-6) { ex = 0; ey = 0; ez = -1; } else { ex /= el; ey /= el; ez /= el; }
  k[0] = H[0] + dx * ca * l1 + ex * sa * l1; k[1] = H[1] + dy * ca * l1 + ey * sa * l1; k[2] = H[2] + dz * ca * l1 + ez * sa * l1;
  return D / (l1 + l2);
}

/**
 * A man's ankle: the foot from square to the shin, pointed down at most `plantar`, drawn up at most `dorsal` (rad). A
 * standing foot whose shin leans further over it than `dorsal` lifts its heel (it rolls about the ball, which stays put):
 * up the gangway's 26 degrees he goes on the balls of his feet, as a man does.
 */
export const ANKLE = f({ plantar: 0.8, dorsal: 0.35 });
/** The ankle's bend for a shin (unit, knee to ankle) and a foot (heel, toe): + drawn up (toes toward the shin), - pointed. */
function ankleBend(ux, uy, uz, heel, toe) {
  let fx = toe[0] - heel[0]; let fy = toe[1] - heel[1]; let fz = toe[2] - heel[2];
  const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  return Math.acos(clamp(ux * fx + uy * fy + uz * fz, -1, 1)) - Math.PI / 2;
}
/**
 * A swinging foot the shin has carried past what an ankle allows (the logic stops him dead mid-stride, or turns him
 * sharply) is turned about the ankle back inside it. A standing foot is never turned: it is where the ground says.
 */
function keepAnkle(L, ux, uy, uz) {
  // the shin's direction from the knee down (ux, uy, uz) and the foot's heel to toe
  let fx = L.toe[0] - L.heel[0]; let fy = L.toe[1] - L.heel[1]; let fz = L.toe[2] - L.heel[2];
  const fl = Math.hypot(fx, fy, fz) || 1; fx /= fl; fy /= fl; fz /= fl;
  const a = Math.acos(clamp(ux * fx + uy * fy + uz * fz, -1, 1)) - Math.PI / 2; // + drawn up
  const over = a > ANKLE.dorsal ? a - ANKLE.dorsal : a < -ANKLE.plantar ? a + ANKLE.plantar : 0;
  if (!over) return;
  // turn the foot about the axis shin x foot, through the ankle, by `over` (toward square)
  let ax = uy * fz - uz * fy; let ay = uz * fx - ux * fz; let az = ux * fy - uy * fx;
  const al = Math.hypot(ax, ay, az); if (al < 1e-9) return; ax /= al; ay /= al; az /= al;
  const c = Math.cos(-over); const sn = Math.sin(-over); const P = L.ankle; // rotating by +over about shin x foot would open the angle further
  for (const key of ['heel', 'ball', 'toe']) {
    const v = L[key]; const px = v[0] - P[0]; const py = v[1] - P[1]; const pz = v[2] - P[2];
    const dt = ax * px + ay * py + az * pz;
    const cx = ay * pz - az * py; const cy = az * px - ax * pz; const cz = ax * py - ay * px;
    v[0] = P[0] + px * c + cx * sn + ax * dt * (1 - c); v[1] = P[1] + py * c + cy * sn + ay * dt * (1 - c); v[2] = P[2] + pz * c + cz * sn + az * dt * (1 - c);
  }
}

const _fp = [{}, {}]; const _extra = [0, 0];
/** The feet, the hips' height and both legs' reach; `extra` lifts each standing heel (rad). Returns the hips' height. */
function legsPass(w, out, c, extra) {
  const d = w.dims; const h = w.heading; const { cx, cz, py, roll, rise, vk, R } = c;
  let top = w.y + d.hipY - WALK.drop * vk + rise;
  for (let i = 0; i < 2; i++) {
    const ft = w.feet[i]; const L = out.legs[i]; const th = ft.theta + (ft.planted ? extra[i] : 0);
    const fp = footPoints(w, ft, _fp[i], th);
    L.ankle[0] = fp.ankle[0]; L.ankle[1] = fp.ankle[1]; L.ankle[2] = fp.ankle[2];
    for (const key of ['heel', 'ball', 'toe']) { L[key][0] = fp[key][0]; L[key][1] = fp[key][1]; L[key][2] = fp[key][2]; }
    L.yaw = fp.yaw; L.pitch = fp.pitch; L.planted = ft.planted; L.theta = th;
    const hx = cx + rightX(py) * ft.side * d.hipX; const hz = cz + rightZ(py) * ft.side * d.hipX;
    L.hip[0] = hx; L.hip[2] = hz;
    const horiz = Math.hypot(fp.ankle[0] - hx, fp.ankle[2] - hz);
    const reachY = fp.ankle[1] + Math.sqrt(Math.max(0, R * R - horiz * horiz)) - ft.side * d.hipX * Math.sin(roll);
    const relax = ft.planted ? 0 : 0.12 * smooth(ft.k / 0.3) * (1 - smooth((ft.k - 0.6) / 0.4)) * (1 - clamp(Math.abs(w.slope || 0) * 3)); // on a slope the swinging leg holds the hips down too
    if (ft.planted || horiz < R * 0.95) top = Math.min(top, reachY + relax); // a swinging foot too far out on the plan to reach never drags the hips down to it
  }
  for (let i = 0; i < 2; i++) {
    const ft = w.feet[i]; const L = out.legs[i];
    L.hip[1] = top + ft.side * d.hipX * Math.sin(roll);
    const ba = h + 0.5 * wrap(ft.yaw - h); // the knee goes over the toes, between the foot's way and the body's
    const bend = [fwdX(ba), 0.05, fwdZ(ba)];
    L.reach = ik(L.hip, L.ankle, d.thigh, d.shin, bend, L.knee);
    // the ankle the thigh and shin really reach (equal to L.ankle while in reach)
    const kx = L.knee[0]; const ky = L.knee[1]; const kz = L.knee[2];
    const sx = L.ankle[0] - kx; const sy = L.ankle[1] - ky; const sz = L.ankle[2] - kz; const sl = Math.hypot(sx, sy, sz) || 1;
    L.reached[0] = kx + sx / sl * d.shin; L.reached[1] = ky + sy / sl * d.shin; L.reached[2] = kz + sz / sl * d.shin;
    if (!ft.planted) keepAnkle(L, sx / sl, sy / sl, sz / sl);
    L.bend = ankleBend(sx / sl, sy / sl, sz / sl, L.heel, L.toe);
  }
  return top;
}
/**
 * The whole pose, in the world, into `out` (reused): { root: { x, y, z, heading }, pelvis: { x, y, z, yaw, roll, lean,
 * sway, rise, thoraxYaw }, legs: [left, right] each { hip, knee, ankle, heel, ball, toe, yaw, pitch, planted, reach,
 * reached } ([x, y, z] points; `reached` the ankle the thigh and shin actually reach), arms: [left, right] each
 * { swing (rad, + forward), elbow (rad of bend) }, head: { yaw, roll, lean, rise } (what the head undoes of the trunk's
 * motion, so it holds steady) }.
 */
export function walkerPose(w, out = {}) {
  if (!out.legs) {
    out.root = {}; out.pelvis = {}; out.head = {};
    out.legs = [0, 1].map(() => ({ hip: [0, 0, 0], knee: [0, 0, 0], reached: [0, 0, 0], ankle: [0, 0, 0], heel: [0, 0, 0], ball: [0, 0, 0], toe: [0, 0, 0] }));
    out.arms = [{}, {}];
  }
  const d = w.dims; const h = w.heading;
  const vk = clamp((w.v || 0) / WALK.vRef);
  const R = (d.thigh + d.shin) * 0.998;
  // each foot's forward offset from the body, and the swinging foot (if one is in the air)
  const fwdOf = (ft) => (ft.x - w.x) * fwdX(h) + (ft.z - w.z) * fwdZ(h);
  const fL = fwdOf(w.feet[0]); const fR = fwdOf(w.feet[1]);
  let sway = 0; let roll = 0; let rise = 0;
  for (const ft of w.feet) {
    if (ft.planted) continue;
    const s = Math.sin(Math.PI * ft.k);
    sway += -ft.side * lerp(WALK.sway[0], WALK.sway[1], vk) * s; // over the other foot
    roll += ft.side * lerp(WALK.roll[0], WALK.roll[1], vk) * s; // the swinging side drops (+roll lifts the right)
    rise += lerp(WALK.bob[0], WALK.bob[1], vk) * s;
  }
  const still = w.stepping ? 0 : 1;
  const idle = Math.sin(w.t * WALK.idle.rate * TAU);
  sway += still * WALK.idle.shift * idle; roll += still * WALK.idle.roll * idle;
  const yawP = clamp(-WALK.pelvisYaw * (fL - fR), -WALK.pelvisYawMax, WALK.pelvisYawMax) * (w.stepping ? 1 : 0);
  const py = h + yawP;
  const cx = w.x + rightX(h) * sway; const cz = w.z + rightZ(h) * sway;
  // the feet first, then the hips as high as they reach; then, where a standing ankle is bent up past a man's, the heel
  // lifts by the excess and the pass runs again
  const lean = WALK.lean * vk + clamp(WALK.slopeLean * (w.slope || 0), -0.1, 0.25);
  const ctx = { cx, cz, py, roll, rise, vk, R };
  _extra[0] = 0; _extra[1] = 0;
  let top = legsPass(w, out, ctx, _extra);
  for (let pass = 0; pass < 4; pass++) { // the heel's lift moves the ankle, and so the shin: a few passes settle it
    let again = false;
    for (let i = 0; i < 2; i++) {
      const L = out.legs[i];
      if (!L.planted) continue;
      const e = L.bend - ANKLE.dorsal;
      if (e > 0.005) { _extra[i] += e; again = true; }
    }
    if (!again) break;
    top = legsPass(w, out, ctx, _extra);
  }
  const P = out.pelvis;
  P.x = cx; P.y = top; P.z = cz; P.yaw = py; P.roll = roll; P.lean = lean; P.sway = sway; P.rise = top - (w.y + d.hipY); P.thoraxYaw = -0.5 * yawP;
  const r = out.root; r.x = w.x; r.y = w.y; r.z = w.z; r.heading = h;
  // the arms swing against the legs: each forward as the other side's foot is
  const swing = (mine, other) => (w.stepping ? clamp(WALK.arm.k * (other - mine) * 0.5, -WALK.arm.max, WALK.arm.max) : 0);
  const elb = lerp(WALK.arm.elbow[0], WALK.arm.elbow[1], vk);
  out.arms[0].swing = swing(fL, fR); out.arms[1].swing = swing(fR, fL);
  for (const A of out.arms) A.elbow = elb + 0.35 * Math.max(0, A.swing);
  const H = out.head; H.yaw = -P.thoraxYaw; H.roll = -roll * 0.85; H.lean = -lean * 0.8; H.rise = -0.5 * (P.rise + WALK.drop * vk);
  return out;
}
