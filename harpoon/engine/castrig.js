// The dock cast's walking rig (the owner, 2026-11-30: "qeequeg just glide.he needs joints and he needs to walk").
//
// A dockcast.js figure built with `walk: true` has no legs in its torso mesh: its legs are the sculpt kit's limb segments
// (sculpt.js limbs(), the one instanced draw that already held its arms and boots), so the hips, knees and ankles are
// joints, laid every frame along logic/walkgait.js's pose as the Rose Court's guards lay theirs (cast.js placeLeg). The
// shoulders and elbows swing the same segments; the trunk (torso, coat, head) rides the pelvis; the neck undoes the
// trunk's sway so the head holds steady. No new draw, no new material, no light: the limbs draw gains four segments
// (two thighs, two shins) and the torso loses the two lofted legs it carried.
//
// Kept apart from dockcast.js (whose working arm another builder is animating) so the wiring there is a few lines:
// figure() skips the lofted legs and asks limbs() for four more segments, and buildCast() hands the walker the mate's
// position and calls pose() where it would have called poseArm(). Pure maths in the logic; three.js only here.

import * as THREE from 'three';
import { createWalker, stepWalker, walkerPose, walkerDims, WALK } from '../logic/walkgait.js';
import { floorZoneAt } from '../logic/dockmap.js';

/**
 * The limb segments a walker lays, by index in dockcast.js's limbs draw (0-3 the hanging arm, 4-7 the working arm, 8 and
 * 9 the boots, 10 Elijah's long forefinger): the thighs and shins follow. A figure without the forefinger (Queequeg) lends
 * its empty slot 10 to the left thigh, so the draw grows by three segments, not four (80 triangles each on the phone).
 * [left, right] each; `count` the draw's size.
 */
export function walkLimbs(spec) {
  const o = spec.finger ? 11 : 10;
  return { count: o + 4, thigh: [o, o + 2], shin: [o + 1, o + 3], boot: [9, 8] };
}

/** The dock's floor under (x, z) for feet at y: the quay, the gangway's plank, the deck, the poop's stairs (dockmap.js, the logic's own answer). */
export const dockGround = (x, z, y) => floorZoneAt(x, z, y).floor;

const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);
const X = V(1, 0, 0);
const approach = (v, to, dt, rate) => v + (to - v) * (1 - Math.exp(-rate * dt));

/**
 * The walker for figure `F` (a dockcast.js figs entry: F.f the parts figure() returned, F.spec its spec). Returns
 * { walker, follow(to, dt, face), pose(t), probe() }: follow() steps the gait to where the logic has put him (to: { x, z })
 * and seats the root there, on the floor, facing his heading; pose() lays his legs and arms and moves his trunk.
 */
export function castWalker(F, { x, z, heading = 0, ground = dockGround } = {}) {
  const f = F.f; const spec = F.spec;
  const dims = walkerDims({ h: spec.h, build: spec.build });
  const w = createWalker({ x, z, heading, dims, ground });
  const gait = {}; // walkerPose's output, reused
  const b = spec.build;
  const R = { thigh: 0.09 * b, shin: 0.066 * b, boot: 0.058 };
  const L = f.arms; const WL = walkLimbs(spec);
  for (const i of [...WL.thigh, ...WL.shin]) L.tone(i, spec.trousers);
  // the arms' draw is laid in the root's space now (the legs are), so it leaves the trunk's group
  f.root.add(L.mesh);
  // the hanging arm's rest points (inner space), and its forearm's marks in the torso's own vertices (the last
  // hangInkN of them: dockcast.js merges them in last), so the marks ride the swinging forearm
  const hang = f.hangPts.map((p) => p.clone());
  const thumb0 = [hang[2].clone().add(V(-0.02, -0.02, -0.025)), hang[2].clone().add(V(-0.03, -0.065, -0.05))];
  const pos = f.torsoMesh.geometry.attributes.position;
  const inkN = f.hangInkN || 0; const ink0 = inkN ? pos.array.slice((pos.count - inkN) * 3) : null;
  const H = V(0, dims.hipY, 0); // the trunk turns about the hips
  const propY = f.prop ? f.prop.position.y : 0;
  const coatRot = f.coat.mesh.rotation.x; const coatScaleZ = f.coat.mesh.scale.z;
  const headY = f.headPivot.position.y;
  const st = { walk: 0, swingWork: 0 };
  const q = new THREE.Quaternion(); const q2 = new THREE.Quaternion(); const qe = new THREE.Quaternion();
  const a = V(); const c = V(); const d = V(); const e = V(); const s = V(); const m4 = f.inner.matrix;
  const loc = (p, out) => { // world to the root's space
    const dx = p[0] - w.x; const dz = p[2] - w.z; const ch = Math.cos(w.heading); const sh = Math.sin(w.heading);
    return out.set(dx * ch - dz * sh, p[1] - w.y, dx * sh + dz * ch);
  };
  const inRoot = (v) => v.applyMatrix4(m4); // trunk (inner) space to the root's

  function follow(to, dt, face = null) {
    stepWalker(w, to, ground, dt, face);
    f.root.position.set(w.x, w.y, w.z);
    F.yaw = w.heading;
    F.moving = w.moving || w.stepping;
  }

  function pose(t, dt = 1 / 60) {
    walkerPose(w, gait);
    const P = gait.pelvis; const vk = Math.min(1, (w.v || 0) / WALK.vRef);
    st.walk = approach(st.walk, w.stepping ? 1 : 0, dt, 6);
    // the trunk: over the standing foot, the hips' bob, the counter-turn of the shoulders, the lean and the roll
    const inner = f.inner;
    inner.rotation.set(-P.lean, P.thoraxYaw, P.roll, 'YXZ');
    q.setFromEuler(inner.rotation);
    s.copy(H).applyQuaternion(q);
    inner.position.set(P.sway + H.x - s.x, P.rise + H.y - s.y, H.z - s.z + (F.sway || 0)); // (post-merge: + Ned's javelin weight shift, F.sway, metres back)
    inner.updateMatrix();
    // the head holds steady: the neck undoes the trunk's turn, roll and lean and half its bob
    f.headPivot.rotation.y += gait.head.yaw; f.headPivot.rotation.z = gait.head.roll; f.headPivot.rotation.x = gait.head.lean;
    f.headPivot.position.y = headY + gait.head.rise;
    // the legs: hip, knee, ankle, and the boot from heel to toe
    for (let i = 0; i < 2; i++) {
      const G = gait.legs[i];
      loc(G.hip, a); loc(G.knee, c); loc(G.reached, d);
      L.place(WL.thigh[i], a, c, R.thigh);
      L.place(WL.shin[i], c, d, R.shin);
      // the boot rides the ankle the leg reached (the same as the gait's while in reach), its sole on the ground
      const ox = G.reached[0] - G.ankle[0]; const oy = G.reached[1] - G.ankle[1]; const oz = G.reached[2] - G.ankle[2];
      loc([G.heel[0] + ox, G.heel[1] + oy, G.heel[2] + oz], e); loc([G.toe[0] + ox, G.toe[1] + oy, G.toe[2] + oz], s);
      a.subVectors(s, e).normalize(); c.set(Math.cos(G.yaw - w.heading), 0, -Math.sin(G.yaw - w.heading)); // foot forward, foot right (root space)
      d.crossVectors(c, a).normalize(); // the sole's up
      e.addScaledVector(d, R.boot * 0.85); s.addScaledVector(d, R.boot * 0.55);
      L.place(WL.boot[i], e, s, R.boot);
    }
    // the hanging arm (his right, at +x): swings from the shoulder against the left leg, the elbow bending as it comes forward
    const swR = gait.arms[1].swing; const elR = gait.arms[1].elbow - WALK.arm.elbow[0];
    q.setFromAxisAngle(X, swR); qe.setFromAxisAngle(X, Math.max(0, elR)); q2.copy(q).multiply(qe);
    const sh = hang[0];
    const elbow = a.copy(hang[1]).sub(sh).applyQuaternion(q).add(sh);
    const fore = (p, out) => out.copy(p).sub(hang[1]).applyQuaternion(q2).add(elbow);
    fore(hang[2], c); fore(hang[3], d);
    const shR = s.copy(sh); inRoot(shR); const elW = e.copy(elbow); inRoot(elW);
    L.place(0, shR, elW, f.rA);
    inRoot(c); inRoot(d);
    L.place(1, elW, c, f.rF); L.place(2, c, d, 0.043);
    fore(thumb0[0], c); fore(thumb0[1], d); inRoot(c); inRoot(d); L.place(3, c, d, 0.017);
    if (ink0) { // the forearm's marks, moved as the forearm is (in the trunk's space, where the torso's vertices are)
      const arr = pos.array; const o = (pos.count - inkN) * 3;
      for (let k = 0; k < inkN; k++) { c.set(ink0[k * 3], ink0[k * 3 + 1], ink0[k * 3 + 2]); fore(c, c); arr[o + k * 3] = c.x; arr[o + k * 3 + 1] = c.y; arr[o + k * 3 + 2] = c.z; }
      pos.needsUpdate = true;
    }
    // the working arm (his left, at -x) carries the iron: it swings less, and the iron rides a hand's breadth off the ground
    st.swingWork = gait.arms[0].swing * 0.35;
    f.armPivot.rotation.x += st.swingWork;
    if (f.prop && !f.gripLocal) f.prop.position.y = propY + 0.12 * st.walk; // (post-merge: Ned's iron is set at his grip by dockcast.js)
    poseWorkArm();
    // the coat's skirts trail a little as he walks, and stand off the striding legs
    f.coat.mesh.rotation.x = coatRot - 0.1 * vk * st.walk;
    f.coat.mesh.scale.z = coatScaleZ * (1 + 0.28 * st.walk);
    L.commit();
  }

  /** dockcast.js poseArm's working arm, laid in the root's space through the trunk. */
  function poseWorkArm() {
    q.setFromEuler(f.armPivot.rotation);
    const bend = F.bend || 0; if (bend) qe.setFromAxisAngle(X, bend); // (post-merge: Ned's javelin elbow, as dockcast.js poseArm)
    const at = (p, out) => { out.copy(p); if (bend && p !== f.armPts.elbow) out.sub(f.armPts.elbow).applyQuaternion(qe).add(f.armPts.elbow); return inRoot(out.applyQuaternion(q).add(f.work)); };
    at(f.armPts.elbow, a); at(f.armPts.wrist, c); at(f.armPts.tip, d);
    const sh = inRoot(s.copy(f.work));
    L.place(4, sh, a, f.rA); L.place(5, a, c, f.rF); L.place(6, c, d, 0.043);
    at(f.armPts.thumb, e); s.copy(c).lerp(d, 0.2);
    L.place(7, s, e, 0.017);
  }

  const probe = () => ({ walking: w.stepping ? 1 : 0, speed: w.v || 0, cadence: w.cadence || 0, step: w.stepLen || 0, steps: w.steps, catches: w.catches,
    footL_x: w.feet[0].x, footL_z: w.feet[0].z, footR_x: w.feet[1].x, footR_z: w.feet[1].z, plantedL: w.feet[0].planted ? 1 : 0, plantedR: w.feet[1].planted ? 1 : 0,
    rise: gait.pelvis ? gait.pelvis.rise : 0, heading: w.heading });
  return { walker: w, gait, follow, pose, probe };
}
