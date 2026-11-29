// sea-2 R8 (02-design.md, Components, UI direction "Cast"): Elijah, Ned Land, Captain Peleg and Queequeg,
// sculpted from primitives with sculpt.js's merge and tint, a figure at most 3 draws (body, head, and the
// hand that works with what it holds: 12 in all). Starting heights are dockart.js CAST (Ned 1.88, Queequeg
// 1.85, Peleg 1.70 seated to 1.25, Elijah 1.68 stooped to 1.60). Silhouette carries each one at 16 m: Elijah's
// stoop and lifted arm, Ned's shoulders against the rack, Peleg's seated bulk, Queequeg's upright line with the
// iron standing a head above him. Face hatching (brow, nose, under-lip) is dropped beyond 8 m by swapping the
// head to its plain twin, so it never shimmers. Dignity, no caricature (the design's rule the stills are read by).
// Placed where the logic places them (dockmap.js PLACES; Queequeg from sim.waves.mate, 3.2 m/s and 2.2 m behind,
// both fixed by logic/mate.js: the engine only draws him there). Nobody blocks: no collider. Speeds: heads turn at
// most CAST.headTurnMax (120 deg/s), starting within 0.15 s, only within CAST.reach (7 m); Elijah's arm lifts over
// 0.5 s, holds while his line shows, lowers over 0.7 s; Peleg pushes the paper over 0.8 s; Ned winds up 0.4 s, throws
// with 0.25 s of arm, and nods once over 0.5 s on his line; Queequeg turns head first, then the harpoon arm over 0.6 s.

import * as THREE from 'three';
import { merge, tint } from './sculpt.js';
import { PLACES, DECK_Y } from '../logic/dockmap.js';
import { CAST, CAST_TIMING, elijahArmStep, newNedArm, nedArmStep, nedArmAngle } from './dockart.js';

const D2R = Math.PI / 180;
const LAMP = 0x14110f; const TAR = 0x3b2a1e; const BONE = 0xe6ddc6; const PAPER = 0xd9cfb8; const SKIN = 0xb98a64; const SKIN_DARK = 0x8a5f3f;
const smooth = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };
const stepAngle = (a, to, max) => { let d = ((to - a + Math.PI * 3) % (Math.PI * 2)) - Math.PI; d = Math.max(-max, Math.min(max, d)); return a + d; };

function piece(geo, hex, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1], vary = 0.08) {
  geo.scale(sx, sy, sz); geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz); geo.translate(x, y, z);
  return tint(geo, hex, vary, Math.round(x * 31 + y * 17 + z * 7));
}
const cyl = (r0, r1, h, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);
const sph = (r) => new THREE.SphereGeometry(r, 10, 8);
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);

/**
 * spec: { h (metres), coat, trousers, skin, hat: 'brim'|'cap'|'beaver'|'none', stoop (0..1), bulk (1 = lean), seated }
 * Everything is built at 1.8 m and scaled to spec.h. Faces -z. The head pivots at the neck (0, 1.55, 0); the hand/arm
 * mesh at the right shoulder (-0.26, 1.45, 0) so a swing is a rotation about x.
 */
function figure(spec) {
  const s = spec.h / 1.8; const b = spec.bulk || 1;
  const lean = spec.stoop || 0;
  const body = [];
  if (spec.seated) {
    for (const p of (spec.seatProps ? spec.seatProps() : [])) body.push(p); // the stool under him and the chest at his side
    body.push(piece(box(0.46 * b, 0.2, 0.5), spec.trousers, [0, 0.52, 0]));
    for (const x of [-0.12, 0.12]) body.push(piece(cyl(0.1, 0.08, 0.7), spec.trousers, [x, 0.55, -0.4], [Math.PI / 2, 0, 0]));
    for (const x of [-0.12, 0.12]) body.push(piece(cyl(0.08, 0.07, 0.5), spec.trousers, [x, 0.3, -0.72]));
    for (const x of [-0.12, 0.12]) body.push(piece(box(0.12, 0.08, 0.26), LAMP, [x, 0.04, -0.82])); // boots
  } else {
    for (const x of [-0.1, 0.1]) body.push(piece(cyl(0.09, 0.07, 0.85), spec.trousers, [x, 0.43, 0]));
    for (const x of [-0.1, 0.1]) body.push(piece(box(0.13, 0.09, 0.3), LAMP, [x, 0.045, -0.07])); // boots, toe forward
  }
  const ty = spec.seated ? 0.95 : 1.16;
  body.push(piece(cyl(0.21 * b, 0.18 * b, 0.64, 12), spec.coat, [0, ty, 0], [lean * 0.4, 0, 0], [1, 1, 0.8]));
  if (spec.longCoat) body.push(piece(cyl(0.19 * b, 0.27 * b, 0.46, 12), spec.coat, [0, ty - 0.5, lean * 0.04], [0, 0, 0], [1, 1, 0.85])); // the skirt of the coat, a flared lower edge
  body.push(piece(box(0.56 * b, 0.09, 0.3), spec.coat, [0, ty + 0.29, -lean * 0.04])); // the yoke: square shoulders read at 16 m
  body.push(piece(sph(0.085 * b), spec.coat, [0.27 * b, ty + 0.28, 0]));
  body.push(piece(sph(0.085 * b), spec.coat, [-0.27 * b, ty + 0.28, 0]));
  body.push(piece(cyl(0.055, 0.05, 0.6), spec.coat, [0.29 * b, ty - 0.03, 0 - lean * 0.05])); // the arm that hangs (the left, drawn right of the view)
  body.push(piece(sph(0.062), spec.skin, [0.29 * b, ty - 0.36, -lean * 0.05])); // its hand
  body.push(piece(box(0.035, 0.07, 0.05), spec.skin, [0.29 * b, ty - 0.42, -lean * 0.05 - 0.03])); // and the thumb
  body.push(piece(cyl(0.065, 0.07, 0.12), spec.skin, [0, ty + 0.38, -lean * 0.08]));
  body.push(piece(cyl(0.1, 0.14, 0.07, 10), PAPER, [0, ty + 0.34, -lean * 0.08 - 0.01])); // the collar: a pale ring the head sits in
  body.push(piece(box(0.46 * b, 0.06, 0.3), LAMP, [0, ty - 0.2, 0], [0, 0, 0], [1, 1, 0.9], 0)); // belt / sash line, a cut line in the dark
  if (spec.staff) for (const p of spec.staff(b, ty, lean)) body.push(p); // Elijah's stick, in the hand that hangs
  const bodyGeo = merge(body);

  const headY = ty + 0.5; const headZ = -lean * 0.1;
  const mk = (hatch) => {
    const h = [piece(sph(0.115), spec.skin, [0, 0, 0], [0, 0, 0], [0.92, 1.08, 1])];
    h.push(piece(box(0.04, 0.07, 0.07), spec.skin, [0, -0.01, -0.125])); // the nose, proud enough to cut a profile
    h.push(piece(box(0.17, 0.03, 0.05), SKIN_DARK, [0, 0.035, -0.095])); // the brow ridge
    h.push(piece(box(0.1, 0.05, 0.06), spec.skin, [0, -0.085, -0.075])); // the jaw
    for (const x of [-0.105, 0.105]) h.push(piece(sph(0.03), spec.skin, [x, -0.005, 0.01], [0, 0, 0], [0.5, 1, 0.8])); // ears
    if (spec.beard) { h.push(piece(box(0.17, 0.13, 0.1), spec.hair || LAMP, [0, -0.12, -0.05])); h.push(piece(new THREE.ConeGeometry(0.07, 0.14, 6), spec.hair || LAMP, [0, -0.24, -0.05], [Math.PI, 0, 0])); }
    if (spec.hat === 'brim') { h.push(piece(cyl(0.27, 0.27, 0.02), LAMP, [0, 0.085, 0], [0, 0, 0.1])); h.push(piece(cyl(0.1, 0.14, 0.14), LAMP, [0, 0.16, 0], [0, 0, 0.1])); } // a wide slouch brim, tipped
    else if (spec.hat === 'beaver') { h.push(piece(cyl(0.18, 0.18, 0.02), TAR, [0, 0.08, 0])); h.push(piece(cyl(0.1, 0.12, 0.24), TAR, [0, 0.21, 0])); h.push(piece(cyl(0.123, 0.123, 0.03), PAPER, [0, 0.12, 0])); } // a hat band
    else if (spec.hat === 'cap') { h.push(piece(sph(0.125), LAMP, [0, 0.05, 0.01], [0, 0, 0], [1, 0.75, 1.05])); h.push(piece(box(0.17, 0.015, 0.09), LAMP, [0, 0.065, -0.12])); } // knit cap with a peak
    h.push(piece(sph(0.1), spec.hair || LAMP, [0, 0.0, 0.05], [0, 0, 0], [1, 1, 0.85])); // the back of the head
    if (hatch) { // brow, nose, under-lip only: a cut line each
      h.push(piece(box(0.16, 0.012, 0.01), LAMP, [0, 0.02, -0.12], [0, 0, 0], [1, 1, 1], 0));
      h.push(piece(box(0.012, 0.07, 0.01), LAMP, [0.022, -0.01, -0.163], [0, 0, 0], [1, 1, 1], 0));
      h.push(piece(box(0.07, 0.01, 0.01), LAMP, [0, -0.07, -0.128], [0, 0, 0], [1, 1, 1], 0));
    }
    return merge(h);
  };
  const headNear = mk(true); const headFar = mk(false);

  // the working arm and hand (right of the figure, drawn at -x): hangs from the shoulder, pivot at its origin
  const hand = [piece(cyl(0.055, 0.048, 0.6), spec.coat, [0, -0.3, 0]), piece(cyl(0.06, 0.06, 0.04), PAPER, [0, -0.58, 0]), piece(sph(0.065), spec.skin, [0, -0.64, 0]), piece(box(0.035, 0.07, 0.05), spec.skin, [0.03, -0.68, -0.03])];
  if (spec.held) for (const p of spec.held()) hand.push(p);
  const handGeo = merge(hand);
  for (const g of [bodyGeo, headNear, headFar, handGeo]) g.scale(s, s, s);

  return { bodyGeo, headNear, headFar, handGeo, s, neck: new THREE.Vector3(0, headY * s, headZ * s), shoulder: new THREE.Vector3(-0.27 * b * s, (ty + 0.3) * s, 0), seatedLift: 0 };
}

const SPECS = {
  elijah: { h: CAST.elijah.stoopH, coat: 0x2a211a, trousers: 0x1a1512, skin: SKIN_DARK, hat: 'brim', stoop: 0.8, bulk: 0.9, hair: 0x8a8070, beard: true, longCoat: true,
    staff: (b, ty, lean) => [piece(cyl(0.022, 0.026, 1.35), TAR, [0.31 * b, 0.68, -lean * 0.05 - 0.04]), piece(sph(0.045), TAR, [0.31 * b, 1.36, -lean * 0.05 - 0.04])],
    held: () => [piece(cyl(0.012, 0.012, 0.16), SKIN_DARK, [0, -0.74, -0.06], [Math.PI / 2, 0, 0])] }, // the pointing finger
  ned: { h: CAST.ned.h, coat: 0x3b2a1e, trousers: 0x2a2018, skin: SKIN, hat: 'cap', stoop: 0, bulk: 1.28, hair: 0x14110f,
    held: () => [piece(cyl(0.016, 0.016, 1.5), TAR, [0, -0.64, -0.5], [Math.PI / 2, 0, 0]), piece(new THREE.ConeGeometry(0.05, 0.2, 4), LAMP, [0, -0.64, -1.35], [-Math.PI / 2, 0, 0]), piece(box(0.16, 0.02, 0.04), LAMP, [0, -0.64, -1.2])] }, // the iron: shaft, barbed head
  peleg: { h: 1.7, coat: 0x2f2a24, trousers: 0x1a1512, skin: SKIN, hat: 'beaver', stoop: 0.15, bulk: 1.3, seated: true, hair: 0xcfc8b8, beard: true,
    seatProps: () => [
      piece(cyl(0.26, 0.3, 0.42, 10), TAR, [0, 0.21, 0.02]), // the stool: a short cask he sits on
      piece(box(0.65, 0.5, 0.7), TAR, [-0.55, 0.25, -0.2]), // the sea chest at his working side, 0.62 m to the lid
      piece(box(0.68, 0.12, 0.73), TAR, [-0.55, 0.56, -0.2]),
      piece(box(0.05, 0.52, 0.74), LAMP, [-0.4, 0.28, -0.2], [0, 0, 0], [1, 1, 1], 0), piece(box(0.05, 0.52, 0.74), LAMP, [-0.7, 0.28, -0.2], [0, 0, 0], [1, 1, 1], 0), // iron straps
      piece(box(0.08, 0.1, 0.03), PAPER, [-0.55, 0.52, -0.57]), // the hasp
    ],
    held: () => [piece(box(0.22, 0.01, 0.3), PAPER, [0, -0.7, -0.12], [-0.4, 0, 0], [1, 1, 1], 0)] }, // the paper, flat on the lid
  queequeg: { h: CAST.queequeg.h, coat: 0x2a2f33, trousers: 0x3b2a1e, skin: SKIN_DARK, hat: 'beaver', stoop: 0, bulk: 1.05, hair: 0x14110f,
    held: () => [piece(cyl(0.016, 0.016, 2.2), TAR, [0, 0.4, -0.04], [0, 0, 0]), piece(new THREE.ConeGeometry(0.05, 0.24, 4), LAMP, [0, 1.62, -0.04]), piece(box(0.16, 0.02, 0.03), LAMP, [0, 1.5, -0.04])] }, // the iron stands a head above him
};

export function buildCast(parent) {
  const mat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const figs = {};
  const place = {
    elijah: { x: PLACES.gangwayFoot.x, z: PLACES.gangwayFoot.z, y: 0, yaw: Math.PI },
    ned: { x: PLACES.contestMark.x + 1.4, z: PLACES.contestMark.z, y: 0, yaw: Math.PI - 0.35 }, // faces the warden, angled toward the mark
    peleg: { x: PLACES.pelegSeat.x, z: PLACES.pelegSeat.z, y: DECK_Y, yaw: Math.PI }, // sea-2 wave 3: one metre in from the logic's mark, on the deck proper, not on the ramp's east wall (x 6 to 6.4)
    queequeg: { x: PLACES.queequegWait.x, z: PLACES.queequegWait.z, y: 0, yaw: Math.PI },
  };
  for (const name of Object.keys(SPECS)) {
    const spec = SPECS[name];
    const f = figure(spec);
    const root = new THREE.Group(); root.name = `cast:${name}`;
    const body = new THREE.Mesh(f.bodyGeo, mat);
    const headPivot = new THREE.Group(); headPivot.position.copy(f.neck);
    const head = new THREE.Mesh(f.headNear, mat);
    headPivot.add(head);
    const armPivot = new THREE.Group(); armPivot.position.copy(f.shoulder);
    const arm = new THREE.Mesh(f.handGeo, mat);
    armPivot.add(arm);
    root.add(body, headPivot, armPivot);
    for (const m of [body, head, arm]) { m.castShadow = false; m.frustumCulled = false; }
    const p = place[name];
    root.position.set(p.x, p.y, p.z); root.rotation.y = p.yaw;
    parent.add(root);
    figs[name] = { root, headPivot, armPivot, head, f, headYaw: 0, attend: 0, armK: 0, arm: newNedArm(), nodT: -1, pushT: -1, hits: 0, round: -1, yaw: p.yaw, seat: p, dist: 99, headDeg: 0 };
  }
  const reach = CAST.reach;
  const clock = { t: 0, lastMate: null };
  const rate = CAST.headTurnMax * D2R;

  function update(sim, dt) {
    dt = Math.max(0, Math.min(0.1, dt || 0));
    const w = sim && sim.waves; const pl = sim && sim.player;
    if (!w || !pl) return;
    const line = w.line && w.line.left > 0 ? w.line : null;
    for (const [name, F] of Object.entries(figs)) {
      // where Queequeg is: the logic walks him (3.2 m/s, 2.2 m behind); the others stand where PLACES puts them
      if (name === 'queequeg' && w.mate) {
        const dx = w.mate.x - F.root.position.x; const dz = w.mate.z - F.root.position.z;
        const moving = Math.hypot(dx, dz) > 0.003;
        F.root.position.x = w.mate.x; F.root.position.z = w.mate.z;
        if (moving) F.yaw = stepAngle(F.yaw, Math.atan2(-dx, -dz), 6 * dt); // the body turns to the way he walks
        F.root.position.y = moving ? 0.015 * Math.abs(Math.sin(clock.t * 9)) : 0;
        F.moving = moving;
      }
      F.root.rotation.y = F.yaw;
      const dx = pl.x - F.root.position.x; const dz = pl.z - F.root.position.z;
      F.dist = Math.hypot(dx, dz);
      // head: follow the warden within reach (not Ned: he watches the barrels), at most 120 deg/s, after a 0.15 s latency
      const wants = name !== 'ned' && F.dist <= reach;
      F.attend = wants ? Math.min(0.3, F.attend + dt) : 0;
      let target = 0;
      if (wants && F.attend >= 0.15) {
        const bearing = Math.atan2(-dx, -dz) - F.yaw; // forward is -z at yaw 0
        target = Math.max(-75 * D2R, Math.min(75 * D2R, ((bearing + Math.PI * 3) % (Math.PI * 2)) - Math.PI));
      } else if (name === 'queequeg' && w.mate && w.mate.lookAt && !F.moving) {
        const bearing = Math.atan2(-(w.mate.lookAt.x - F.root.position.x), -(w.mate.lookAt.z - F.root.position.z)) - F.yaw;
        target = Math.max(-75 * D2R, Math.min(75 * D2R, ((bearing + Math.PI * 3) % (Math.PI * 2)) - Math.PI));
      }
      F.headYaw = stepAngle(F.headYaw, target, rate * dt);
      F.headPivot.rotation.y = F.headYaw;
      F.headDeg = F.headYaw / D2R;
      F.head.geometry = F.dist > CAST.faceHatchMaxDist ? F.f.headFar : F.f.headNear;
      // arms
      const speaking = line && line.who === name;
      if (name === 'elijah') {
        F.armK = elijahArmStep(F.armK, speaking, dt); // up over 0.5 s, holds, down over 0.7 s
        F.armPivot.rotation.set(smooth(F.armK) * 1.45, 0.25 * smooth(F.armK), 0.05); // positive swings the hand forward: he points at the warden
        F.root.rotation.x = 0;
      } else if (name === 'peleg') {
        if (speaking && line.key === 'peleg3' && F.pushT < 0) F.pushT = 0;
        const REST = 0.4; // the hand rests on the chest lid
        if (F.pushT >= 0) { F.pushT += dt; const k = F.pushT / CAST_TIMING.pelegPushS; F.armPivot.rotation.x = REST + Math.sin(Math.min(1, k) * Math.PI) * 0.9; if (F.pushT > 1.6) F.pushT = -1; } else F.armPivot.rotation.x = REST;
        if (!speaking && F.pushT < 0 && F.dist < reach) F.headPivot.rotation.x = -0.18; else F.headPivot.rotation.x = 0; // looks up as the warden comes within reach
      } else if (name === 'ned') {
        const c = w.contest;
        const ev = {};
        if (c && c.active && c.round !== F.round) { F.round = c.round; ev.roundStart = true; }
        if (c && c.nedHits && c.nedHits.length > F.hits) { F.hits = c.nedHits.length; ev.thrown = true; }
        if (speaking && line.key === 'ned2' && F.nodT < 0) F.nodT = 0;
        nedArmStep(F.arm, dt, ev);
        F.armPivot.rotation.x = nedArmAngle(F.arm);
        if (F.nodT >= 0) { F.nodT += dt; F.headPivot.rotation.x = Math.sin(Math.min(1, F.nodT / CAST_TIMING.nedNodS) * Math.PI) * 0.25; if (F.nodT > CAST_TIMING.nedNodS) F.nodT = -1; } else F.headPivot.rotation.x = 0;
      } else if (name === 'queequeg') {
        const looking = !F.moving && w.mate && w.mate.lookAt;
        F.armK = Math.max(0, Math.min(1, F.armK + ((looking && Math.abs(F.headYaw - target) < 0.05) ? dt / CAST_TIMING.queequegArmS : -dt / CAST_TIMING.queequegArmS))); // head first, then the arm over 0.6 s
        F.armPivot.rotation.set(-smooth(F.armK) * 0.35, 0, 0.02);
      }
    }
    clock.t += dt;
  }

  const probe = () => {
    const o = {};
    for (const [n, F] of Object.entries(figs)) {
      o[`${n}_x`] = F.root.position.x; o[`${n}_z`] = F.root.position.z; o[`${n}_y`] = F.root.position.y; o[`${n}_yaw`] = F.yaw;
      o[`${n}_eye`] = F.root.position.y + F.f.neck.y + 0.04; o[`${n}_headDeg`] = F.headDeg; o[`${n}_arm`] = F.armPivot.rotation.x;
    }
    return o;
  };
  return {
    update, probe, setReducedFlash() { /* nothing flashes */ },
    /** the stills' own seat: freeze every head and arm at rest, so a held frame is the frame the player gets */
    group: parent,
    dispose() { for (const F of Object.values(figs)) { F.f.bodyGeo.dispose(); F.f.headNear.dispose(); F.f.headFar.dispose(); F.f.handGeo.dispose(); } mat.dispose(); },
  };
}
