// sea-2 R11 (docs/features/sea-2-dock-floor-scare/02-design.md, Components, wave 1): Melville's iron.
// Two parts, both read from the sim and neither writing it: the hand tool (the seventh viewmodel tool,
// the shipped tool contract: group, onEvent, update, cancel, setConfig, setActive, setReducedFlash)
// and the iron in the world (createIron), which flies, stands where it landed and is hauled home on
// its line. Speeds are the logic's own: 30 m/s in flight, 1.2 s to haul (dockconfig.js HARPOON).
// No light, so no flash of its own; every draw is plain lamp-black and tar-brown, no texture.
//
// sea-3 wave 2 (docs/features/sea-3-hifi-art/02-design.md, "The iron"; R12, R24): forged, not turned. ironGeometry
// builds the iron once for the hand, the world and Queequeg (dockcast.js merges it into his seventh draw): a hickory
// pole lofted on the sculpt.js kit (it swells at the grip and tapers to the socket, its edge not ruled), a whipped
// line (geometry on the desktop tier, colour on the phone tier), and the iron proper in forge facets: socket, slim
// shank, a flat two-flued head on its pivot, lamp-black with the ground edge lighter. Two draws (pole with whipping;
// shank and head), scored on dockart.js BAR.iron. Throw 0.25 s of arm, flight 30 m/s, haul 1.2 s, return 0.3 s: all
// as shipped. Security A1 (a): both irons free their trees through freeTree(root, keep), the keepcast.js shape, so a
// kit material can never be disposed here; both irons' materials are this file's own.

import * as THREE from 'three';
import { skin, merge, tint, count, materials } from './sculpt.js';
import { BAR, dockTier } from './dockart.js';
import { barrelAt } from '../logic/contest.js';
import { NED_IRON } from '../logic/dock.js';
import { SEA_Y, LOG_BOAT } from '../logic/dockmap.js';

const LAMP_BLACK = 0x14110f;
const TAR_BROWN = 0x3b2a1e;
const WHALEBONE = 0xe6ddc6;
const STEEL_EDGE = 0x6b6a66; // the ground edge: lighter, never bright

const THROW_ARM_S = 0.25; // the throw's arm (MOTION.throwArm); the iron is then in flight and the hand shows empty
const RETURN_S = 0.3; // the iron comes back up into the hand over this long once it is home

const smooth = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

/** Frees what a view built for itself; the kit's shared materials are left alone (keepcast.js freeTree's shape; security A1 a). */
function freeTree(root, keep) {
  root.traverse((m) => {
    if (!m.isMesh && !m.isLine) return;
    if (m.geometry) m.geometry.dispose();
    const mat = m.material;
    if (mat && !keep.has(mat)) mat.dispose();
  });
  if (root.parent) root.parent.remove(root);
}
const kitKeep = () => new Set(Object.values(materials()));

/** This device's tier for the hand iron (viewmodel.js hands none in and takes no edit): the rule world.js uses. */
function tierNow() {
  let coarse = false; let minSide = Infinity; let override = null;
  try { coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; } catch { coarse = false; }
  try { minSide = Math.min(screen.width, screen.height); } catch { minSide = Infinity; }
  try { override = globalThis.__smokeTunnelTier || null; } catch { override = null; }
  return dockTier({ coarse, minSide, override });
}

/** A flat forged blade in the x-z plane, point toward -z: a faceted top and bottom meeting at a ground edge. Flat-shaded. */
function bladeGeometry(len, wide, thick) {
  // outline (the ground edge), clockwise from the point; ridge points down the middle, proud by `thick`
  const E = [[0, -len], [wide * 0.2, -len * 0.62], [wide * 0.5, 0], [wide * 0.3, -len * 0.12], [wide * 0.13, -len * 0.3], [wide * 0.1, len * 0.08],
    [-wide * 0.1, len * 0.08], [-wide * 0.13, -len * 0.3], [-wide * 0.3, -len * 0.12], [-wide * 0.5, 0], [-wide * 0.2, -len * 0.62]];
  const Rz = [-len * 0.8, -len * 0.5, -len * 0.22, len * 0.06];
  const near = (z) => { let b = 0; for (let i = 1; i < Rz.length; i++) if (Math.abs(Rz[i] - z) < Math.abs(Rz[b] - z)) b = i; return b; };
  const pos = []; const col = [];
  const dark = new THREE.Color(LAMP_BLACK); const edge = new THREE.Color(STEEL_EDGE);
  const put = (p, c) => { pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); };
  for (const sgn of [1, -1]) {
    for (let i = 0; i < E.length; i++) {
      const a = E[i]; const b = E[(i + 1) % E.length];
      const ra = near(a[1]); const rb = near(b[1]);
      const A = [a[0], 0, a[1]]; const B = [b[0], 0, b[1]]; const RA = [0, sgn * thick, Rz[ra]]; const RB = [0, sgn * thick, Rz[rb]];
      const tri = (p, q, r, cp, cq, cr) => { if (sgn > 0) { put(p, cp); put(q, cq); put(r, cr); } else { put(p, cp); put(r, cr); put(q, cq); } };
      tri(A, RA, B, edge, dark, edge);
      if (ra !== rb) tri(B, RA, RB, edge, dark, dark);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  // every face looks away from the blade's middle plane
  const n = g.attributes.normal; const p = g.attributes.position;
  for (let i = 0; i < p.count; i += 3) {
    const up = (p.getY(i) + p.getY(i + 1) + p.getY(i + 2)) >= 0 ? 1 : -1;
    if (n.getY(i) * up < 0) {
      for (const at of [p, g.attributes.color]) { const x = at.getX(i + 1); const y = at.getY(i + 1); const z = at.getZ(i + 1); at.setXYZ(i + 1, at.getX(i + 2), at.getY(i + 2), at.getZ(i + 2)); at.setXYZ(i + 2, x, y, z); }
    }
  }
  g.computeVertexNormals();
  return g;
}

/**
 * The forged iron as two geometries with position, normal and colour, pointing -z in the shipped frame: the point at
 * -0.24 L, the pole's butt at +0.9 L (so a thrown iron stands in a cask where sea-2's stood). `shaftR` is the pole's
 * thickest radius. `phone` halves the pole's rings and paints the whipping instead of winding it.
 * Returns { pole, steel } (the caller owns and frees both).
 */
export function ironGeometry(L, shaftR, phone = false) {
  const tip = -0.24 * L; const headLen = 0.1 * L; const wide = Math.max(0.095 * L, shaftR * 5); const shank = 0.27 * L; const socket = 0.07 * L;
  const zHead = tip + headLen; // the blade's back, where the pivot sits
  const zSocket0 = zHead + shank; const zPole0 = zSocket0 + socket * 0.6; const zButt = 0.9 * L;
  const span = zButt - zPole0;
  const at = (k) => zPole0 + span * k;
  // the pole: socket end first, so the loft's thick end is the grip
  const whipA = 0.16; const whipB = 0.23;
  const rings = [
    { at: [0, 0, at(0)], r: shaftR * 0.72, color: TAR_BROWN }, { at: [0, 0, at(0.12)], r: shaftR * 0.8 },
    ...(phone ? [{ at: [0, 0, at(whipA)], r: shaftR * 0.92, color: WHALEBONE }, { at: [0, 0, at(whipB)], r: shaftR * 0.94, color: WHALEBONE }, { at: [0, 0, at(whipB + 0.015)], r: shaftR * 0.86, color: TAR_BROWN }] : []),
    { at: [0, 0, at(0.42)], r: shaftR * 0.92, color: TAR_BROWN }, { at: [0, 0, at(0.62)], r: shaftR }, { at: [0, 0, at(0.85)], r: shaftR * 0.9 }, { at: [0, 0, at(1)], r: shaftR * 0.8 },
  ];
  const poleParts = [skin(rings, { sides: phone ? 6 : 9, detail: phone ? 1 : 3, budget: phone ? 140 : 420, seed: 31, noise: 0.07, grain: 2.2, color: TAR_BROWN, mottle: 0.16, shade: 0.2, capLen: 0.5 })];
  if (!phone) { // the whipped line: seven turns of seizing where the line is made fast
    for (let i = 0; i < 7; i++) {
      const z = at(whipA + (whipB - whipA) * (i / 6));
      const t = new THREE.TorusGeometry(shaftR * 0.98, shaftR * 0.2, 4, 9);
      t.translate(0, 0, z);
      poleParts.push(tint(t, WHALEBONE, 0.12, 40 + i));
    }
  }
  const pole = merge(poleParts);
  // the iron proper: a forged socket, a slim five-sided shank, the head on its pivot
  const flat = (g) => { const f = g.toNonIndexed(); f.computeVertexNormals(); return f; };
  const sock = flat(skin([{ at: [0, 0, zPole0 + socket * 0.5], r: shaftR * 0.95 }, { at: [0, 0, zPole0], r: shaftR * 0.9 }, { at: [0, 0, zSocket0], r: shaftR * 0.42 }],
    { sides: 6, detail: 1, budget: 60, seed: 3, noise: 0, color: LAMP_BLACK, mottle: 0.25, shade: 0, caps: 'flat' }));
  const shk = flat(skin([{ at: [0, 0, zSocket0 + 0.01 * L], r: shaftR * 0.42 }, { at: [0, 0, zSocket0 - shank * 0.5], r: shaftR * 0.3 }, { at: [0, 0, zHead - headLen * 0.1], r: shaftR * 0.36 }],
    { sides: 5, detail: 1, budget: 40, seed: 5, noise: 0, color: LAMP_BLACK, mottle: 0.3, shade: 0, caps: 'flat' }));
  const blade = bladeGeometry(headLen, wide, Math.max(0.004, shaftR * 0.3));
  blade.translate(0, 0, zHead);
  const pin = flat(skin([{ at: [-shaftR * 0.7, 0, zHead - headLen * 0.08], r: shaftR * 0.2 }, { at: [shaftR * 0.7, 0, zHead - headLen * 0.08], r: shaftR * 0.2 }], { sides: 4, detail: 1, budget: 20, noise: 0, color: STEEL_EDGE, mottle: 0, shade: 0, caps: 'flat' }));
  const steel = merge([sock, shk, blade, pin]);
  return { pole, steel };
}

let HAND = { triangles: 0, meshes: 0 }; // the hand iron's own count, for the world iron's probe (plain numbers)

/**
 * The iron's meshes, built once for the hand and the world: two draws (the pole with its whipping; the shank and
 * head). Length L metres, pointing -z. A forged build that throws warns once and returns an empty group: an empty
 * hand, never a broken view model (viewmodel.js has no guard round it and serves every chapter).
 */
let ironWarned = false;
function ironMeshes(L, shaftR, phone = false) {
  const g = new THREE.Group();
  try {
    const geo = ironGeometry(L, shaftR, phone);
    const poleMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
    const steelMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.5, metalness: 0.55, flatShading: true });
    const pole = new THREE.Mesh(geo.pole, poleMat); pole.name = 'iron:pole';
    const steel = new THREE.Mesh(geo.steel, steelMat); steel.name = 'iron:steel';
    for (const m of [pole, steel]) { m.frustumCulled = false; g.add(m); }
  } catch (err) {
    if (!ironWarned) { ironWarned = true; console.warn('the iron is not forged, the hand is empty:', err && err.message); }
  }
  return g;
}

/**
 * The hand tool (viewmodel.js's seventh). Held at the lower right like a whaleman's iron poised at the shoulder: the head
 * forward and a little up, right of and just below the crosshair, the pole running back past the hand and out of the
 * frame's right edge above the weapon plate (harpoon-hand, the owner 2026-11-30: "it shoudl show in your hand like other
 * weapons"). Two seats: the short view's (viewmodel.js D9 shrinks and drops the rig under 400 px tall, which this seat
 * answers to, so the pole clears the plate at 667x320 and 844x390) and the tall view's (the same pose 0.1 m lower).
 */
export const HAND_POSE = Object.freeze({
  L: 0.9, // metres, the hand iron's length (the head and the forward pole in frame; the butt is out of it)
  shaftR: 0.012,
  restShort: Object.freeze([0.22, 0.25, -0.4]), // in the rig, under SHORT_VIEW_PX (the rig's scale under 1)
  restTall: Object.freeze([0.22, 0.15, -0.4]),
  pitch: 0.04, // the head up (radians)
  yaw: 0.4, // the head turned in toward the crosshair
  roll: 1.3, // the flat head turned to face the eye, so its two flues read
  swayRate: 1.5, // rad/s standing (a 4.2 s breath, braid.js's clock); 6 rad/s walking
  swayWalkRate: 6,
  swayM: 0.004, // metres of rise and fall
  swayRad: 0.012, // radians of nod
  throwReach: 0.45, // metres forward along the iron at the arm's end
});

export function createHarpoonTool() {
  const P = HAND_POSE;
  const group = new THREE.Group();
  const holder = new THREE.Group();
  holder.rotation.order = 'YXZ';
  group.add(holder);
  const iron = ironMeshes(P.L, P.shaftR, tierNow().name === 'phone');
  holder.add(iron);
  HAND = count(iron);
  const fwd = [-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch)]; // the way the head points, in the rig
  const seat = () => (group.parent && group.parent.scale && group.parent.scale.x < 1 ? P.restShort : P.restTall);
  const pose = (dx, dy, dz, nod) => { const r = seat(); holder.position.set(r[0] + dx, r[1] + dy, r[2] + dz); holder.rotation.set(P.pitch + nod, P.yaw, P.roll); };
  pose(0, 0, 0, 0);
  let throwT = -1; // seconds into the throw's arm, or -1
  let outT = 0; // how long the iron has been out in the world (flight, haul, stuck)
  let back = 1; // 0 empty hand .. 1 iron in hand (it rises over RETURN_S once home)
  let sway = 0;
  let reduced = false;

  function cancel() { throwT = -1; outT = 0; back = 1; holder.visible = true; }

  function update(dt, player, weapon, sim) {
    const h = sim && sim.waves && sim.waves.harpoon;
    const out = !!(h && (h.flight || h.haul || (h.stands && h.stands.target !== 'mark')));
    if (throwT >= 0) throwT += dt;
    const arm = throwT >= 0 && throwT < THROW_ARM_S ? Math.sin((throwT / THROW_ARM_S) * Math.PI * 0.5) : 0;
    // the logic puts the iron in flight the frame it is thrown: the arm still plays out in the hand, not lowered (harpoon-hand)
    if (out) { outT += dt; if (!(arm > 0)) back = 0; } else { outT = 0; back = Math.min(1, back + dt / RETURN_S); }
    if (throwT >= THROW_ARM_S && !out) throwT = -1;
    holder.visible = !out || arm > 0;
    sway += dt * (player && player.moving ? P.swayWalkRate : P.swayRate);
    const s = reduced ? 0 : Math.sin(sway);
    const rise = (1 - smooth(back)) * -0.35; // an empty hand lowers it out of view, then it comes back up
    const k = arm * P.throwReach; // the arm drives the iron out along its own line
    pose(fwd[0] * k, fwd[1] * k + rise + P.swayM * s + arm * 0.03, fwd[2] * k, P.swayRad * s + arm * 0.06);
    return { arm, back, out };
  }

  return {
    group, update, cancel,
    onEvent(ev) { if (ev && ev.type === 'harpoonThrow') throwT = 0; },
    setReducedFlash(v) { reduced = !!v; }, // nothing flashes; the reduced-motion setting stills the sway
    setConfig() { /* the logic owns every number */ },
    setActive(on) { group.visible = !!on; if (!on) cancel(); },
    probe: () => { const c = count(iron); return { handTris: c.triangles, handMeshes: c.meshes }; },
    /** (harpoon-hand) what the hand shows now, plain values: the iron drawn, how far up it is (0 lowered .. 1 seated), the throw's arm. */
    hand: () => ({ visible: group.visible && holder.visible, back: smooth(back), arm: throwT >= 0 && throwT < THROW_ARM_S ? throwT / THROW_ARM_S : 0 }),
    dispose() { freeTree(group, kitKeep()); },
  };
}

/**
 * sea-3 log-nautilus (the owner, 2026-11-30: "i got the log, but it did not register with the game that i had pulled it off the
 * boat"): the log is seen to come off the boat. It is the boat's own pale book (it was merged into her mesh, on her after
 * thwart, and stayed there after it was taken), drawn here now as the ship's log it is: a quarto book in tarred oilskin,
 * wet (a low roughness), lashed twice round with tarred marline, its paper edges pale on three sides. It lies on the after
 * thwart (LOG_REST) until the boat's haul: then the slack line draws taut (TAUT_S, the iron still), the book lifts off the
 * thwart onto the line and rides it up under the iron into the warden's hand, where it is held a moment (IN_HAND_S) before
 * it is stowed, and it is never in the boat again. One draw, 6 boxes (72 triangles). No light.
 */
const LOG_BOOK = Object.freeze({ w: 0.26, h: 0.06, d: 0.19 });
const LOG_REST = Object.freeze({ x: LOG_BOAT.x, y: SEA_Y - 0.18 + 0.4, z: LOG_BOAT.z + 0.52 * (LOG_BOAT.len / 2), yaw: 0.25 });
const TAUT_S = 0.3; // the boat's line draws taut before the iron moves (the haul's own clock is the logic's 2.0 s; this is its start)
const IN_HAND_S = 2.2; // the log held before the eye once it is in, then stowed
const SLACK = 0.45; // metres the standing line sags at its middle, before E

/** The log book: covers, page block and spine, two tarred lashings; vertex colours, one geometry. */
function logBookGeometry() {
  const B = LOG_BOOK; const parts = [];
  const add = (w, h, d, x, y, z, hex) => { const g = new THREE.BoxGeometry(w, h, d).toNonIndexed(); g.translate(x, y, z); const c = new THREE.Color(hex); const n = g.attributes.position.count; const col = new Float32Array(n * 3); for (let i = 0; i < n; i++) { col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; } g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.deleteAttribute('uv'); parts.push(g); };
  const t = 0.011; // a cover's thickness
  add(B.w, t, B.d, 0, B.h / 2 - t / 2, 0, 0x2b2117); // the upper cover, tarred oilskin
  add(B.w, t, B.d, 0, -B.h / 2 + t / 2, 0, 0x2b2117); // the lower cover
  add(B.w - 0.014, B.h - 2 * t, B.d - 0.012, 0.004, 0, 0, 0xcdbf98); // the page block, pale at three edges
  add(0.014, B.h, B.d, -B.w / 2 + 0.007, 0, 0, 0x3a2416); // the spine, leather
  for (const z of [-0.05, 0.05]) add(B.w + 0.008, B.h + 0.008, 0.016, 0, 0, z, 0x1d1712); // two turns of tarred marline round it
  const out = new THREE.BufferGeometry(); const pos = []; const nor = []; const col = [];
  for (const g of parts) { pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); col.push(...g.attributes.color.array); g.dispose(); }
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  return out;
}

/**
 * The iron in the world: group to add to the dock. update(sim, eye) poses it from sim.waves.harpoon:
 * in flight along its velocity, standing where it stuck, hauled home along the line over the haul's own
 * clock. `eye` is { x, y, z } of the warden's hand. Hidden while the iron is at the mark (it is in the hand).
 */
export function createIron({ tier = null } = {}) {
  const group = new THREE.Group();
  group.name = 'dock:iron';
  group.visible = false;
  const phone = !!(tier ? tier.name === 'phone' : tierNow().name === 'phone');
  const iron = ironMeshes(1.9, 0.022, phone);
  const mine = count(iron);
  group.add(iron);
  const LINE_N = 17; // (sea-3 log-nautilus) the line has points along it, so a standing line can sag and then draw taut
  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(new Array(LINE_N * 3).fill(0), 3));
  const line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: WHALEBONE }));
  line.frustumCulled = false;
  line.visible = false;
  group.add(line);
  const fwd = new THREE.Vector3(0, 0, -1);
  const dir = new THREE.Vector3();
  let nums = { state: 0, x: 0, y: 0, z: 0 };
  // sea-3 log-nautilus: the log, in the world (on the after thwart, then on the line) and briefly in hand. Its own group, beside the iron's.
  const bookGeo = logBookGeometry();
  const bookMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.38, metalness: 0.02 }); // wet
  const book = new THREE.Mesh(bookGeo, bookMat); book.name = 'dock:log'; book.frustumCulled = false; book.castShadow = false;
  const logGroup = new THREE.Group(); logGroup.name = 'dock:log-book'; logGroup.add(book);
  let haulSeen = null; let hadLog = null; let inHand = -1; let logNums = { logState: 0, logX: 0, logY: 0, logZ: 0, sag: 0 };

  function pose(x, y, z, dx, dy, dz) {
    iron.position.set(x, y, z);
    dir.set(dx, dy, dz);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0, -1);
    dir.normalize();
    iron.quaternion.setFromUnitVectors(fwd, dir);
  }
  function lineTo(eye, x, y, z, sag = 0) {
    const a = lineGeo.attributes.position;
    for (let i = 0; i < LINE_N; i++) { const k = i / (LINE_N - 1); a.setXYZ(i, eye.x + (x - eye.x) * k, eye.y + (y - eye.y) * k - sag * 4 * k * (1 - k), eye.z + (z - eye.z) * k); }
    a.needsUpdate = true;
    line.visible = true;
  }
  /** The log: on the after thwart until the boat's haul, then on the line under the iron, then before the eye for IN_HAND_S, then stowed. */
  function poseLog(sim, eye, ironAt, k, dt) {
    const w = sim.waves; const h = w.harpoon; const has = !!(w.proofs && w.proofs.log);
    if (has && hadLog === false) inHand = 0; // the haul has just finished: it is in his hand (not on a run that starts with it in)
    hadLog = has;
    if (has) {
      if (inHand < 0 || inHand > IN_HAND_S) { logGroup.visible = false; logNums = { logState: 4, logX: 0, logY: 0, logZ: 0, sag: 0 }; return; } // stowed
      inHand += Math.max(0, dt || 0);
      const pl = sim.player || { yaw: 0, pitch: 0 }; const cp = Math.cos(pl.pitch || 0);
      const f = { x: -Math.sin(pl.yaw) * cp, y: Math.sin(pl.pitch || 0), z: -Math.cos(pl.yaw) * cp }; const r = { x: Math.cos(pl.yaw), z: -Math.sin(pl.yaw) };
      const lift = smooth(inHand / 0.35); // it comes up into view as the line brings it in
      const x = eye.x + f.x * 0.5 + r.x * 0.12; const y = eye.y + 0.3 + f.y * 0.5 - 0.24 - (1 - lift) * 0.25; const z = eye.z + f.z * 0.5 + r.z * 0.12; // (eye is the hand: 0.3 m under the camera)
      book.position.set(x, y, z); book.rotation.set(0.9 - (pl.pitch || 0) * 0.5, pl.yaw + 0.35, 0.15, 'YXZ'); logGroup.visible = true;
      logNums = { logState: 3, logX: x, logY: y, logZ: z, sag: 0 }; return;
    }
    if (h && h.haul && h.stands && h.stands.target === 'boat' && ironAt) { // on the line: it lifts off the thwart and rides up under the iron
      const on = smooth(k * 2.5); const hx = ironAt.x; const hy = ironAt.y - 0.22; const hz = ironAt.z;
      const x = LOG_REST.x + (hx - LOG_REST.x) * on; const y = LOG_REST.y + (hy - LOG_REST.y) * on + Math.sin(Math.PI * on) * 0.25; const z = LOG_REST.z + (hz - LOG_REST.z) * on;
      book.position.set(x, y, z); book.rotation.set(0.5 * on, LOG_REST.yaw * (1 - on), 0.3 * on); logGroup.visible = true;
      logNums = { logState: 2, logX: x, logY: y, logZ: z, sag: logNums.sag }; return;
    }
    book.position.set(LOG_REST.x, LOG_REST.y, LOG_REST.z); book.rotation.set(0, LOG_REST.yaw, 0); logGroup.visible = true; // on the after thwart
    logNums = { logState: 1, logX: LOG_REST.x, logY: LOG_REST.y, logZ: LOG_REST.z, sag: logNums.sag };
  }

  function update(sim, eye, dt = 1 / 60) {
    const h = sim && sim.waves && sim.waves.harpoon;
    line.visible = false;
    if (!h) { group.visible = false; logGroup.visible = false; nums.state = 0; return; }
    let ironAt = null; let kLog = 0;
    if (h.flight) {
      const f = h.flight;
      pose(f.x, f.y, f.z, f.vx, f.vy, f.vz);
      group.visible = true; nums = { state: 1, x: f.x, y: f.y, z: f.z };
    } else if (h.haul && h.stands) {
      const boat = h.stands.target === 'boat';
      if (haulSeen !== h.haul) haulSeen = h.haul;
      // (sea-3 log-nautilus) the boat's line first draws taut, the iron still, then brings the iron and the log home
      const tt = boat ? Math.max(0, h.haul.t - TAUT_S) / Math.max(0.001, h.haul.total - TAUT_S) : h.haul.t / Math.max(0.001, h.haul.total);
      const k = smooth(tt); kLog = tt; // hauled home along its line
      const x = h.stands.x + (eye.x - h.stands.x) * k;
      const y = h.stands.y + (eye.y - h.stands.y) * k;
      const z = h.stands.z + (eye.z - h.stands.z) * k;
      pose(x, y, z, eye.x - h.stands.x, eye.y - h.stands.y, eye.z - h.stands.z);
      const sag = boat ? SLACK * (1 - smooth(h.haul.t / TAUT_S)) : 0; logNums.sag = sag;
      lineTo(eye, x, y, z, sag); ironAt = { x, y, z };
      group.visible = true; nums = { state: 3, x, y, z };
    } else if (h.stands && h.stands.target !== 'mark') {
      pose(h.stands.x, h.stands.y, h.stands.z, 0.3, -0.5, -1); // stuck where it landed, slanted in
      const sag = h.stands.target === 'boat' ? SLACK : 0; logNums.sag = sag; // (sea-3 log-nautilus) the line to the boat lies slack until E
      lineTo(eye, h.stands.x, h.stands.y, h.stands.z, sag);
      group.visible = true; nums = { state: 2, x: h.stands.x, y: h.stands.y, z: h.stands.z };
    } else { group.visible = false; nums = { state: 0, x: 0, y: 0, z: 0 }; }
    if (sim.cfg && sim.cfg.room === 'dock' && sim.waves.proofs) poseLog(sim, eye, ironAt, kLog, dt); else logGroup.visible = false;
  }

  return {
    group, logGroup, update, setReducedFlash() { /* no light, no flash */ },
    // sea-3 R24: the world iron's and the hand iron's triangles and draws (the shipped line apart), against BAR.iron; (log-nautilus) the log's state, place and the line's sag
    probe: () => ({ ironState: nums.state, ironX: nums.x, ironY: nums.y, ironZ: nums.z, ironTris: mine.triangles, ironMeshes: mine.meshes, handTris: HAND.triangles || 0, handMeshes: HAND.meshes || 0, ironFloor: phone ? BAR.iron.trisPhone : BAR.iron.trisDesktop, ...logNums, logTris: bookGeo.attributes.position.count / 3 }),
    dispose() { freeTree(group, kitKeep()); freeTree(logGroup, kitKeep()); },
  };
}

/** Ned's staff (CF2a): metres long, and the pole's thickest radius. */
export const NED_STAFF = Object.freeze({ L: 2.6, r: 0.04 });

/**
 * The contest feedback round (the owner, 2026-11-30): Ned Land's own iron, which marks the live cask - the one round's
 * throws count against. It stands where logic/dock.js says (waves.nedIron: the round, and whether he struck), riding that
 * cask's bob and drift from contest.barrelAt at the sim's own clock: in the cask's top, leaning back toward the mark,
 * when he struck it; upright in the sea a little short of it and to its east when he missed. Hidden when no contest is
 * live. The same forged iron as the warden's (ironMeshes: two draws), on a longer, stouter staff (NED_STAFF, CF2a), no light, no line. It flies a waif: the
 * small pale flag a whaleman planted in a struck whale to claim it (Moby-Dick, ch. 87), two triangles and a third draw; it
 * hangs off the pole on the side away from the warden and turns to him, so from the mark it is a pale mark over a dark sea.
 */
export function createNedIron({ tier = null } = {}) {
  const group = new THREE.Group();
  group.name = 'dock:ned-iron';
  group.visible = false;
  const phone = !!(tier ? tier.name === 'phone' : tierNow().name === 'phone');
  const iron = ironMeshes(NED_STAFF.L, NED_STAFF.r, phone); // (CF2a) a longer, stouter staff than the warden's 1.9 m by 22 mm: it stands up out of the cask to be seen from the mark
  const mine = count(iron);
  group.add(iron);
  const fwd = new THREE.Vector3(0, 0, -1);
  const dir = new THREE.Vector3();
  // (CF2a, the owner: "a player picks out at a glance") the waif is bunting now: Turkey red with a white band across its
  // middle, 0.8 m in the fly by 0.5 m in the hoist, made fast 1.2 m up the staff, so it hangs just over its own cask from
  // the mark. Unlit (MeshBasicMaterial, as the spray cards), so it keeps its colour in the dawn's flat light and the fog;
  // it makes no light. Six triangles in three bands, one draw.
  const WAIF = { w: 0.8, h: 0.5, at: 1.2, droop: 0.06 };
  const RED = new THREE.Color(0x9a2a1f); const WHITE = new THREE.Color(0xd9cfb8);
  const waifGeo = new THREE.BufferGeometry();
  { const pos = []; const col = []; const yAt = (x, f) => -WAIF.h * f - WAIF.droop * (x / WAIF.w); // each band edge droops toward the fly
    const bands = [[0, 1 / 3, RED], [1 / 3, 2 / 3, WHITE], [2 / 3, 1, RED]];
    for (const [f0, f1, c] of bands) {
      const q = [[0, yAt(0, f0)], [WAIF.w, yAt(WAIF.w, f0)], [WAIF.w, yAt(WAIF.w, f1)], [0, yAt(0, f1)]];
      for (const k of [0, 1, 2, 0, 2, 3]) { pos.push(q[k][0], q[k][1], 0); col.push(c.r, c.g, c.b); }
    }
    waifGeo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    waifGeo.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); }
  const waifMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide });
  const waif = new THREE.Mesh(waifGeo, waifMat); waif.name = 'dock:ned-waif'; waif.frustumCulled = false;
  group.add(waif);
  let nums = { state: 0, x: 0, y: 0, z: 0, round: -1 };
  /** Where it stands now, or null: { x, y, z, dx, dy, dz } (the iron's pivot and the way its point goes). Plain numbers. */
  function placeOf(sim) {
    const w = sim && sim.waves; const n = w && w.nedIron;
    if (!n || !w.contest || !w.contest.active || !sim.cfg || !sim.cfg.contest) return null;
    const b = barrelAt(n.round, sim.time || 0, sim.cfg);
    if (n.hit) { const o = NED_IRON.hit; return { x: b.x + o.dx, y: b.y + o.dy, z: b.z + o.dz, dx: 0.1, dy: -0.55, dz: -0.9 }; } // leaning back toward the mark, low, so the pole and its waif stand over this cask from the mark
    const o = NED_IRON.miss; return { x: b.x + o.dx, y: Math.min(b.y + o.dy, SEA_Y + 0.1), z: b.z + o.dz, dx: 0.1, dy: -1, dz: -0.35 };
  }
  function update(sim) {
    const p = placeOf(sim);
    if (!p) { group.visible = false; nums = { state: 0, x: 0, y: 0, z: 0, round: -1 }; return; }
    iron.position.set(p.x, p.y, p.z);
    dir.set(p.dx, p.dy, p.dz).normalize();
    iron.quaternion.setFromUnitVectors(fwd, dir);
    const k = WAIF.at; const bx = p.x - dir.x * k; const by = p.y - dir.y * k; const bz = p.z - dir.z * k;
    const pl = sim.player; const face = pl ? Math.atan2(pl.x - bx, pl.z - bz) : 0;
    waif.position.set(bx, by, bz); waif.rotation.set(0, face + Math.PI, 0); // its fly away from the warden's right hand, its face to him
    group.visible = true;
    nums = { state: sim.waves.nedIron.hit ? 1 : 2, x: p.x, y: p.y, z: p.z, round: sim.waves.nedIron.round };
  }
  return {
    group, update, placeOf, setReducedFlash() { /* no light, no flash */ },
    probe: () => ({ nedIronState: nums.state, nedIronRound: nums.round, nedIronX: nums.x, nedIronY: nums.y, nedIronZ: nums.z, nedIronTris: mine.triangles, nedIronMeshes: mine.meshes }),
    dispose() { freeTree(group, kitKeep()); },
  };
}
