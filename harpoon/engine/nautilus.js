// sea-2 R12 (02-design.md, carried design "The scare under the pier"): the creature, 3 draws (steel, brass, lens).
// A long back of overlapping steel plates (each plate's edge steps up over the next, so the line breaks like
// plate), a low pilot-house with two round port frames facing the warden, a lantern behind it with a ring, a thin
// seam down the spine. Brass sits on the port frames, the lantern ring and the spine seam only: no fins, teeth or
// ornament. Steel takes the steelPlate engraving (seams and rivets, no hatch). It is posed from `t` alone
// (t = surface time - sim.waves.scare.surfaceT) through dockart.js scarePose: rises 1.3 m in 0.3 s, rolls 20 deg
// over the middle 1.0 s, slides forward 1.2 m in all, sinks over the last 0.3 s. The light is the pool's first
// point light (handed in by dock.js) and is set only through glowAt; the lens follows the same envelope.
// Its long axis runs along the line from the warden to the burst, nose toward the warden. After the sim says
// played, the creature is hidden and the glow is 0; `state.T` keeps counting for the ring and spray (to 2.8 s).

import * as THREE from 'three';
import { glowAt, FLASH, SCARE, scarePose } from './dockart.js';

const VERNE_BRASS = 0xb08a3c;
const ARC_WHITE = 0xcfe9ff;
const HALF_L = 2.7; const HALF_H = 0.62; const HALF_W = 0.85; // metres
const YAW_OFF = Math.PI / 4; // seen end-on a long back reads as a ball: the axis turns 45 degrees off the line to the warden, so the length shows and still fits the 6 m stage
const HIDDEN_Y = -3.0; // the hull's centre when fully under, relative to the stage floor of -2.4 (the carried stand-in's own depth)

/** Joins geometries that carry position, normal and uv (sculpt.js merge drops uv). */
function concat(list) {
  const pos = []; const nor = []; const uv = []; const idx = []; let base = 0;
  for (const g0 of list) {
    const g = g0.index ? g0 : g0.toNonIndexed();
    const p = g.attributes.position; const n = g.attributes.normal; const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base); else for (let i = 0; i < p.count; i++) idx.push(base + i);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

const PLATES = 9;
/** Height of the plated back's top at x (the plate steps are in it, so the spine seam and the pilot-house sit on the steel). */
function topAt(x) {
  const u = Math.max(-1, Math.min(1, x / HALF_L));
  const k = (u + 1) * 0.5 * PLATES; const f = k - Math.floor(k);
  return HALF_H * Math.sqrt(Math.max(0, 1 - u * u)) * (1 - 0.07 * f);
}

function hullGeometry() {
  const g = new THREE.SphereGeometry(1, 36, 14);
  const p = g.attributes.position; const uv = g.attributes.uv;
  for (let i = 0; i < p.count; i++) {
    const ux = p.getX(i); // -1 to 1 along the length
    const k = (ux + 1) * 0.5 * PLATES; const f = k - Math.floor(k);
    const s = 1 - 0.07 * f; // each plate's edge stands proud of the next: a plate boundary every 6/9 m
    const x = ux * HALF_L; const y = p.getY(i) * HALF_H * s; const z = p.getZ(i) * HALF_W * s;
    p.setXYZ(i, x, y, z);
    uv.setXY(i, x / 1.0, Math.atan2(z, y) * 1.4);
  }
  g.computeVertexNormals();
  return g;
}

function steelGeometry() {
  const list = [hullGeometry()];
  const drum = new THREE.CylinderGeometry(0.5, 0.58, 0.34, 14); // the low pilot-house
  drum.translate(1.0, topAt(1.0) + 0.1, 0);
  list.push(drum);
  const post = new THREE.CylinderGeometry(0.07, 0.09, 0.22, 8); // the lantern's post, behind it
  post.translate(-0.55, topAt(-0.55) + 0.06, 0);
  list.push(post);
  return concat(list);
}

function brassGeometry() {
  const list = [];
  const y0 = topAt(1.0) + 0.1;
  for (const dz of [-0.22, 0.22]) { // two round port frames on the pilot-house's face toward the warden (+x, the nose)
    const t = new THREE.TorusGeometry(0.13, 0.03, 6, 16);
    t.rotateY(Math.PI / 2); t.translate(1.0 + 0.5, y0 + 0.02, dz); list.push(t);
  }
  const ring = new THREE.TorusGeometry(0.2, 0.035, 6, 18); // the lantern's ring
  ring.rotateX(Math.PI / 2); ring.translate(-0.55, topAt(-0.55) + 0.24, 0);
  list.push(ring);
  for (let i = 0; i < 28; i++) { // the spine seam: a thin strip that follows the plated back
    const x = -HALF_L * 0.95 + (i / 27) * HALF_L * 1.9;
    const s = new THREE.BoxGeometry(HALF_L * 1.9 / 27 * 1.25, 0.03, 0.05);
    s.translate(x, topAt(x) + 0.012, 0); list.push(s);
  }
  return concat(list);
}

export function createNautilus(tier, parent, { mats = {}, light = null } = {}) {
  const group = new THREE.Group(); group.name = 'dock:nautilus'; group.visible = false;
  const pivot = new THREE.Group(); group.add(pivot);
  const hull = new THREE.Group(); pivot.add(hull);
  const steelMat = mats.steelPlate ? mats.steelPlate.clone() : new THREE.MeshStandardMaterial({ color: 0x3a3f40, roughness: 0.5, metalness: 0.4 });
  steelMat.emissive = new THREE.Color(0x26323a); steelMat.emissiveIntensity = 0.3; // dark steel still reads its plates in the cold light's spill
  const brassMat = new THREE.MeshStandardMaterial({ color: VERNE_BRASS, roughness: 0.3, metalness: 0.85 });
  const lensMat = new THREE.MeshStandardMaterial({ color: ARC_WHITE, emissive: ARC_WHITE, emissiveIntensity: 0, roughness: 0.3 });
  const steel = new THREE.Mesh(steelGeometry(), steelMat);
  const brass = new THREE.Mesh(brassGeometry(), brassMat);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8).scale(1, 0.7, 1).translate(-0.55, topAt(-0.55) + 0.24, 0), lensMat);
  hull.add(steel, brass, lens);
  parent.add(group);

  let reduced = false; let sawActive = false; let tail = 0;
  const state = { on: false, active: false, T: 0, x: 0, z: 0, ax: 0, az: -1 };
  const pr = { y: 0, roll: 0, slide: 0, glow: 0 };

  function hide() { group.visible = false; state.on = false; state.active = false; }
  function update(sim, dt) {
    const sc = sim && sim.waves && sim.waves.scare; const pl = sim && sim.player;
    const surface = (sim && sim.cfg && sim.cfg.scare && sim.cfg.scare.surfaceTime) || SCARE.surface;
    if (!sc || !sc.armed) { sawActive = false; tail = 0; hide(); return state; }
    let T = -1;
    if (!sc.played && sc.surfaceT > 0) { T = Math.max(0, Math.min(surface, surface - sc.surfaceT)); sawActive = true; tail = 0; }
    else if (sc.played && sawActive) { tail += Math.max(0, dt || 0); T = surface + tail; if (T > SCARE.tail) { sawActive = false; T = -1; } }
    if (T < 0) { hide(); return state; }
    state.on = true; state.T = T; state.x = sc.x; state.z = sc.z;
    // the long axis: warden to burst, nose toward the warden
    let dx = 0; let dz = -1;
    if (pl) { const ex = sc.x - pl.x; const ez = sc.z - pl.z; const l = Math.hypot(ex, ez); if (l > 0.01) { dx = ex / l; dz = ez / l; } }
    const pose = T <= surface ? scarePose(T, surface) : null;
    state.active = !!pose;
    group.visible = !!pose;
    if (!pose) return state;
    const yaw = Math.atan2(dz, -dx) + YAW_OFF; pivot.rotation.y = yaw;
    state.ax = Math.cos(yaw); state.az = -Math.sin(yaw); // the nose, along the axis
    pivot.position.set(sc.x + state.ax * pose.slide, HIDDEN_Y + pose.rise, sc.z + state.az * pose.slide);
    hull.rotation.x = pose.roll; // rolls over about its own length
    const g = glowAt('scare', T, reduced);
    lensMat.emissiveIntensity = 2.6 * (g / FLASH.scare.full);
    if (light) {
      light.position.set(pivot.position.x + state.ax * 1.2 + state.az * 1.5, -1.95, pivot.position.z + state.az * 1.2 - state.ax * 1.5); // low, ahead of the nose: it lights the plates from beneath
      light.color.setHex(ARC_WHITE); light.distance = 9;
      light.intensity = glowAt('scare', T, reduced) * Math.PI;
    }
    pr.y = pivot.position.y; pr.roll = pose.roll; pr.slide = pose.slide; pr.glow = g;
    return state;
  }
  return {
    group, update, hide, state,
    setReducedFlash(v) { reduced = !!v; },
    probe: () => ({ T: state.T, on: state.on ? 1 : 0, y: pr.y, roll: pr.roll, slide: pr.slide, glow: pr.glow }),
    dispose() { steel.geometry.dispose(); brass.geometry.dispose(); lens.geometry.dispose(); brassMat.dispose(); lensMat.dispose(); },
  };
}
