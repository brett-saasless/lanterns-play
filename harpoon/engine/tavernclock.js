// The Spouter-Inn's wall clock (the tavern-sound round; the owner, 2026-11-30: "add the wall clock"): the tick the room
// always had now comes from somewhere. A seconds-beat wall regulator on the south wall behind the bar (clockplan.js has
// the shape, the swing and why). Two draws in the sailors' own material (no new shader program, no light): the case,
// still, and the pendulum, turned about its suspension each frame. 200 triangles on every tier.
//
// Sync: the pendulum reads the bed's tick (clockplan.js clockBeat, written by dockcues.js on the AudioContext clock), so
// each tick falls as the bob reaches the end of its swing. Before the bed runs, or while the context is stopped, it
// keeps its own clock from wherever it was, so it never jumps.

import * as THREE from 'three';
import { clockCasePlan, clockPendulumPlan, pendulumAt, clockBeat, CLOCK } from './clockplan.js';

function geometryOf(plan) {
  const pos = new Float32Array(plan.tris.length * 9); const col = new Float32Array(plan.tris.length * 9);
  const c = new THREE.Color();
  plan.tris.forEach((t, i) => {
    c.setHex(t.c);
    for (let k = 0; k < 3; k++) {
      pos.set(t.p[k], i * 9 + k * 3);
      col[i * 9 + k * 3] = c.r; col[i * 9 + k * 3 + 1] = c.g; col[i * 9 + k * 3 + 2] = c.b;
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/** Builds the clock into `group` with `mat` (a vertex-coloured material: the sailors'). Returns { update(dt), probe() }. */
export function buildTavernClock(group, mat) {
  const casePlan = clockCasePlan(); const penPlan = clockPendulumPlan();
  const body = new THREE.Mesh(geometryOf(casePlan), mat); body.name = 'tavern:clock'; body.castShadow = false;
  const pend = new THREE.Mesh(geometryOf(penPlan), mat); pend.name = 'tavern:clock-pendulum'; pend.castShadow = false;
  pend.position.set(...penPlan.pivot);
  group.add(body); group.add(pend);
  let own = 0; let lastNow = null; let stale = 0; let angle = 0; let synced = false; let maxRate = 0;
  function update(dt) {
    dt = Math.max(0, Math.min(0.1, dt || 0));
    own += dt;
    if (clockBeat.now !== lastNow) { lastNow = clockBeat.now; stale = 0; } else stale += dt;
    const was = synced;
    synced = clockBeat.at != null && clockBeat.now != null && stale < 0.25;
    if (synced) own = clockBeat.n * (CLOCK.period / 2) + Math.max(0, Math.min(CLOCK.period / 2 - 1e-6, clockBeat.now - clockBeat.at + stale));
    const next = pendulumAt(own);
    if (dt > 0 && was === synced) maxRate = Math.max(maxRate, Math.abs(next - angle) / dt); // (the one frame it takes up the bed's beat, unseen from outside the inn, is not a swing)
    angle = next; pend.rotation.z = angle;
  }
  update(0);
  return {
    update,
    probe: () => ({ clockTris: casePlan.count + penPlan.count, clockCaseTris: casePlan.count, clockPendulumTris: penPlan.count, clockDraws: 2,
      clockAngleDeg: angle * 180 / Math.PI, clockSynced: synced ? 1 : 0, clockTick: clockBeat.n, clockBobSpeedMax: maxRate * CLOCK.pendulumLength,
      clockX: CLOCK.x, clockZ: CLOCK.wallZ, clockY: CLOCK.dialY, clockPeriod: CLOCK.period }),
  };
}
