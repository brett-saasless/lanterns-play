// sea-2 R11 (docs/features/sea-2-dock-floor-scare/02-design.md, Components, wave 1): Melville's iron.
// Two parts, both read from the sim and neither writing it: the hand tool (the seventh viewmodel tool,
// the shipped tool contract: group, onEvent, update, cancel, setConfig, setActive, setReducedFlash)
// and the iron in the world (createIron), which flies, stands where it landed and is hauled home on
// its line. Speeds are the logic's own: 30 m/s in flight, 1.2 s to haul (dockconfig.js HARPOON).
// No light, so no flash of its own; every draw is plain lamp-black and tar-brown, no texture.

import * as THREE from 'three';

const LAMP_BLACK = 0x14110f;
const TAR_BROWN = 0x3b2a1e;
const WHALEBONE = 0xe6ddc6;

const THROW_ARM_S = 0.25; // the throw's arm (MOTION.throwArm); the iron is then in flight and the hand shows empty
const RETURN_S = 0.3; // the iron comes back up into the hand over this long once it is home

const smooth = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

/** The iron's meshes: a tar-brown shaft, a lamp-black leaf-and-barb head, a whalebone collar. Length L metres, pointing -z. */
function ironMeshes(L, shaftR) {
  const g = new THREE.Group();
  const shaftMat = new THREE.MeshStandardMaterial({ color: TAR_BROWN, roughness: 0.85 });
  const steelMat = new THREE.MeshStandardMaterial({ color: LAMP_BLACK, roughness: 0.45, metalness: 0.6 });
  const collarMat = new THREE.MeshStandardMaterial({ color: WHALEBONE, roughness: 0.7 });
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(shaftR, shaftR * 1.15, L, 8), shaftMat);
  shaft.rotation.x = Math.PI / 2;
  shaft.position.z = L / 2 - L * 0.1; // the butt behind the origin, the head ahead
  const head = new THREE.Mesh(new THREE.ConeGeometry(shaftR * 2.6, L * 0.14, 4), steelMat);
  head.rotation.x = -Math.PI / 2; // the point forward (-z)
  head.position.z = -L * 0.17; // just ahead of the shaft's front end
  head.rotation.y = Math.PI / 4;
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(shaftR * 1.7, shaftR * 1.7, L * 0.03, 8), collarMat);
  collar.rotation.x = Math.PI / 2;
  collar.position.z = -L * 0.1;
  for (const m of [shaft, head, collar]) { m.frustumCulled = false; g.add(m); }
  return g;
}

/** The hand tool (viewmodel.js's seventh). At the right shoulder, the head a hand's width right of and below the crosshair. */
export function createHarpoonTool() {
  const group = new THREE.Group();
  const holder = new THREE.Group();
  group.add(holder);
  holder.add(ironMeshes(0.8, 0.012));
  const REST = [0.06, 0.06, -0.35]; // right shoulder, low, behind the rig's seat
  holder.position.set(REST[0], REST[1], REST[2]);
  holder.rotation.set(0.3, -0.1, 0); // head up and turned a little in, still right of and below the crosshair
  let throwT = -1; // seconds into the throw's arm, or -1
  let outT = 0; // how long the iron has been out in the world (flight, haul, stuck)
  let back = 1; // 0 empty hand .. 1 iron in hand (it rises over RETURN_S once home)
  let sway = 0;

  function cancel() { throwT = -1; outT = 0; back = 1; holder.visible = true; }

  function update(dt, player, weapon, sim) {
    const h = sim && sim.waves && sim.waves.harpoon;
    const out = !!(h && (h.flight || h.haul || (h.stands && h.stands.target !== 'mark')));
    if (throwT >= 0) throwT += dt;
    if (out) { outT += dt; back = 0; } else { outT = 0; back = Math.min(1, back + dt / RETURN_S); }
    const arm = throwT >= 0 && throwT < THROW_ARM_S ? Math.sin((throwT / THROW_ARM_S) * Math.PI * 0.5) : 0;
    if (throwT >= THROW_ARM_S && !out) throwT = -1;
    holder.visible = !out || arm > 0;
    sway += dt * (player && player.moving ? 6 : 1.5);
    const rise = (1 - smooth(back)) * -0.35; // an empty hand lowers it out of view, then it comes back up
    holder.position.set(REST[0], REST[1] + rise + 0.004 * Math.sin(sway), REST[2] - arm * 0.45);
    holder.rotation.x = 0.3 + arm * 0.1;
  }

  return {
    group, update, cancel,
    onEvent(ev) { if (ev && ev.type === 'harpoonThrow') throwT = 0; },
    setReducedFlash() { /* nothing flashes */ },
    setConfig() { /* the logic owns every number */ },
    setActive(on) { group.visible = !!on; if (!on) cancel(); },
  };
}

/**
 * The iron in the world: group to add to the dock. update(sim, eye) poses it from sim.waves.harpoon:
 * in flight along its velocity, standing where it stuck, hauled home along the line over the haul's own
 * clock. `eye` is { x, y, z } of the warden's hand. Hidden while the iron is at the mark (it is in the hand).
 */
export function createIron() {
  const group = new THREE.Group();
  group.name = 'dock:iron';
  group.visible = false;
  const iron = ironMeshes(1.9, 0.022);
  group.add(iron);
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(6).fill(0), 3));
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: WHALEBONE }));
  line.frustumCulled = false;
  line.visible = false;
  group.add(line);
  const fwd = new THREE.Vector3(0, 0, -1);
  const dir = new THREE.Vector3();
  let nums = { state: 0, x: 0, y: 0, z: 0 };

  function pose(x, y, z, dx, dy, dz) {
    iron.position.set(x, y, z);
    dir.set(dx, dy, dz);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0, -1);
    dir.normalize();
    iron.quaternion.setFromUnitVectors(fwd, dir);
  }
  function lineTo(eye, x, y, z) {
    const a = lineGeo.attributes.position;
    a.setXYZ(0, eye.x, eye.y, eye.z);
    a.setXYZ(1, x, y, z);
    a.needsUpdate = true;
    line.visible = true;
  }

  function update(sim, eye) {
    const h = sim && sim.waves && sim.waves.harpoon;
    line.visible = false;
    if (!h) { group.visible = false; nums.state = 0; return; }
    if (h.flight) {
      const f = h.flight;
      pose(f.x, f.y, f.z, f.vx, f.vy, f.vz);
      group.visible = true; nums = { state: 1, x: f.x, y: f.y, z: f.z };
    } else if (h.haul && h.stands) {
      const k = smooth(h.haul.t / Math.max(0.001, h.haul.total)); // hauled home along its line
      const x = h.stands.x + (eye.x - h.stands.x) * k;
      const y = h.stands.y + (eye.y - h.stands.y) * k;
      const z = h.stands.z + (eye.z - h.stands.z) * k;
      pose(x, y, z, eye.x - h.stands.x, eye.y - h.stands.y, eye.z - h.stands.z);
      lineTo(eye, x, y, z);
      group.visible = true; nums = { state: 3, x, y, z };
    } else if (h.stands && h.stands.target !== 'mark') {
      pose(h.stands.x, h.stands.y, h.stands.z, 0.3, -0.5, -1); // stuck where it landed, slanted in
      lineTo(eye, h.stands.x, h.stands.y, h.stands.z);
      group.visible = true; nums = { state: 2, x: h.stands.x, y: h.stands.y, z: h.stands.z };
    } else { group.visible = false; nums = { state: 0, x: 0, y: 0, z: 0 }; }
  }

  return { group, update, setReducedFlash() { /* no light, no flash */ }, probe: () => ({ ironState: nums.state, ironX: nums.x, ironY: nums.y, ironZ: nums.z }) };
}
