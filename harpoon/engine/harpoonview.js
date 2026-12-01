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
import { logBookGeometry, logBookMaterial, createRope, LOG_TIE } from './logbook.js'; // (sea-3 fix-b) the leather-bound log and the whale line, drawn there

const LAMP_BLACK = 0x14110f;
const TAR_BROWN = 0x3b2a1e;
const WHALEBONE = 0xe6ddc6;
const STEEL_EDGE = 0x6b6a66; // the pivot pin
// (sea-3 fix round, H1a: the owner, "a darker tarred band instead of the pale one, a bigger head with visible barbs and a
// lighter ground edge, a slack loop of line, and rust at the socket") the iron's period colours, all vertex colour, no texture
const IRON_FACE = 0x1f1813; // the forged face: lamp-black, a little warm
const GROUND_EDGE = 0xb3ab9a; // the head's ground edge: pale, so the outline and its barbs read against sea and fog
const TARRED = 0x120d09; // the whipping, tarred hemp: darker than the pole, in two bands with a gap
const HEMP = 0x86765a; // the line's slack loop, weathered hemp
const RUST = 0x7a3f1d; // where the socket meets the shank

// (sea-3 fix round, H2a: the owner, "overhand, the whaleman's way ... a draw-back, a thrust and a follow-through of about
// 0.55 s, with a 0.45 s return") the throw's beats. The draw-back and the thrust together are the logic's own hold
// (dockconfig.js HARPOON.releaseAt, 0.3 s): the iron leaves the hand at the thrust's end. The follow-through is the empty
// hand while the line pays out after the iron (createIron draws it from the hand in flight).
const DRAW_S = 0.15; // the draw-back: the iron comes back and up over the shoulder
const THRUST_S = 0.15; // the thrust: forward along its own line, quickening, to the release
const FOLLOW_S = 0.25; // the follow-through: the hand empty, the line streaming out after the iron
const THROW_S = DRAW_S + THRUST_S + FOLLOW_S; // 0.55 s, the whole throw
const RETURN_S = 0.45; // the iron comes back up into the hand over this long once it is home
const HANDOFF_S = 0.25; // the flying iron starts ahead of the hand and joins the logic's line (from the eye) over this long
const HANDOFF_AHEAD = 1.9; // metres: the 1.9 m world iron's butt starts clear of the eye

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

/**
 * (H1a) The two-flued head, point toward -z, `len` long and `wide` across its barbs, as three convex forged pieces in the
 * x-z plane: the blade (point and neck) and a barb either side, swept back past the blade's back with an open gap at the
 * neck, so the barbs read as barbs at phone size. Each piece is faceted to a raised middle `thick` above and below: the
 * middle dark (IRON_FACE), the outline the pale ground edge (GROUND_EDGE). Flat-shaded, non-indexed.
 */
function headGeometry(len, wide, thick) {
  const w = wide; const l = len;
  const blade = [[0, -l], [w * 0.2, -l * 0.55], [w * 0.13, -l * 0.08], [w * 0.09, l * 0.14], [-w * 0.09, l * 0.14], [-w * 0.13, -l * 0.08], [-w * 0.2, -l * 0.55]];
  const barb = (sg) => [[sg * w * 0.15, -l * 0.42], [sg * w * 0.5, l * 0.3], [sg * w * 0.12, -l * 0.1]];
  const pos = []; const col = [];
  const dark = new THREE.Color(IRON_FACE); const edge = new THREE.Color(GROUND_EDGE);
  const put = (p, c) => { pos.push(p[0], p[1], p[2]); col.push(c.r, c.g, c.b); };
  for (const poly of [blade, barb(1), barb(-1)]) {
    const cx = poly.reduce((t, q) => t + q[0], 0) / poly.length; const cz = poly.reduce((t, q) => t + q[1], 0) / poly.length;
    const ccw = poly.reduce((t, q, i) => { const r = poly[(i + 1) % poly.length]; return t + (q[0] * r[1] - r[0] * q[1]); }, 0) > 0;
    for (const sgn of [1, -1]) {
      const M = [cx, sgn * thick, cz];
      for (let i = 0; i < poly.length; i++) {
        const A = [poly[i][0], 0, poly[i][1]]; const B = [poly[(i + 1) % poly.length][0], 0, poly[(i + 1) % poly.length][1]];
        if ((sgn > 0) === ccw) { put(A, edge); put(M, dark); put(B, edge); } else { put(A, edge); put(B, edge); put(M, dark); } // each face looks away from the head's middle plane
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

/**
 * (H1a) The line made fast at the whipping, hanging in a slack bight below the pole: a part-torus in the plane of the pole,
 * turned `roll` about it so it hangs down when the hand's iron is rolled to show its face. Hemp-pale, one thin tube.
 */
function slackLoopGeometry(z, r, tube, roll, phone) {
  const A = Math.PI * 0.8; // a bight, its two ends made fast along the pole 1.9 r apart, its belly 0.7 r below
  const t = new THREE.TorusGeometry(r, tube, 3, phone ? 8 : 12, A);
  t.rotateZ(Math.PI * 1.5 - A / 2); // the arc's middle at the bottom
  t.rotateY(Math.PI / 2); // into the pole's plane (y-z)
  t.translate(0, r * Math.cos(A / 2), z);
  t.rotateZ(-roll);
  return tint(t, HEMP, 0.1, 61);
}

/**
 * The forged iron as two geometries with position, normal and colour, pointing -z in the shipped frame: the point at
 * -0.24 L, the pole's butt at +0.9 L (so a thrown iron stands in a cask where sea-2's stood). `shaftR` is the pole's
 * thickest radius. `phone` halves the pole's rings and paints the whipping instead of winding it.
 * Returns { pole, steel } (the caller owns and frees both).
 */
export function ironGeometry(L, shaftR, phone = false, roll = 0) {
  // (H1a) the head 1.4x what it was (0.14 L long, 0.13 L across the barbs), so its barbs read at phone size
  const tip = -0.24 * L; const headLen = 0.14 * L; const wide = Math.max(0.13 * L, shaftR * 6.5); const shank = 0.25 * L; const socket = 0.07 * L;
  const zHead = tip + headLen; // the blade's back, where the pivot sits
  const zSocket0 = zHead + shank; const zPole0 = zSocket0 + socket * 0.6; const zButt = 0.9 * L;
  const span = zButt - zPole0;
  const at = (k) => zPole0 + span * k;
  // the pole: socket end first, so the loft's thick end is the grip. (H1a) The whipping is tarred hemp, darker than the
  // pole, in two bands with a gap (never one pale ferrule): painted as ring colours on the phone tier, wound on the desktop.
  const BANDS = [[0.15, 0.18], [0.21, 0.24]];
  const band = (k0, k1) => [{ at: [0, 0, at(k0 - 0.005)], r: shaftR * 0.86, color: TAR_BROWN }, { at: [0, 0, at(k0)], r: shaftR * 0.96, color: TARRED },
    { at: [0, 0, at(k1)], r: shaftR * 0.96, color: TARRED }, { at: [0, 0, at(k1 + 0.005)], r: shaftR * 0.87, color: TAR_BROWN }];
  const rings = [
    { at: [0, 0, at(0)], r: shaftR * 0.72, color: TAR_BROWN }, { at: [0, 0, at(0.12)], r: shaftR * 0.8 },
    ...(phone ? BANDS.flatMap(([k0, k1]) => band(k0, k1)) : []),
    { at: [0, 0, at(0.42)], r: shaftR * 0.92, color: TAR_BROWN }, { at: [0, 0, at(0.62)], r: shaftR }, { at: [0, 0, at(0.85)], r: shaftR * 0.9 }, { at: [0, 0, at(1)], r: shaftR * 0.8 },
  ];
  const poleParts = [skin(rings, { sides: phone ? 6 : 9, detail: phone ? 1 : 3, budget: phone ? 200 : 420, seed: 31, noise: 0.07, grain: 2.2, color: TAR_BROWN, mottle: 0.16, shade: 0.2, capLen: 0.5 })];
  if (!phone) { // the whipped line: two bands of four turns of tarred seizing where the line is made fast
    BANDS.forEach(([k0, k1], j) => { for (let i = 0; i < 4; i++) {
      const t = new THREE.TorusGeometry(shaftR * 0.98, shaftR * 0.2, 4, 9);
      t.translate(0, 0, at(k0 + (k1 - k0) * (i / 3)));
      poleParts.push(tint(t, TARRED, 0.12, 40 + j * 4 + i));
    } });
  }
  poleParts.push(slackLoopGeometry(at((BANDS[0][0] + BANDS[1][1]) / 2), 0.06 * L, shaftR * 0.22, roll, phone)); // (H1a) the line's slack loop off the whipping
  const pole = merge(poleParts);
  // the iron proper: a forged socket rusted where it meets the shank, a slim five-sided shank, the head on its pivot
  const flat = (g) => { const f = g.toNonIndexed(); f.computeVertexNormals(); return f; };
  const sock = flat(skin([{ at: [0, 0, zPole0 + socket * 0.5], r: shaftR * 0.95, color: LAMP_BLACK }, { at: [0, 0, zPole0], r: shaftR * 0.9, color: LAMP_BLACK }, { at: [0, 0, zSocket0], r: shaftR * 0.42, color: RUST }],
    { sides: 6, detail: 1, budget: 60, seed: 3, noise: 0, color: LAMP_BLACK, mottle: 0.25, shade: 0, caps: 'flat' }));
  const sk = phone ? 1.3 : 1; // the shank a little stouter on the phone tier, so it is not a hairline at 667x320
  const shk = flat(skin([{ at: [0, 0, zSocket0 + 0.01 * L], r: shaftR * 0.42 * sk, color: RUST }, { at: [0, 0, zSocket0 - shank * 0.5], r: shaftR * 0.3 * sk, color: LAMP_BLACK }, { at: [0, 0, zHead - headLen * 0.1], r: shaftR * 0.36 * sk, color: LAMP_BLACK }],
    { sides: 5, detail: 1, budget: 40, seed: 5, noise: 0, color: LAMP_BLACK, mottle: 0.3, shade: 0, caps: 'flat' }));
  const head = headGeometry(headLen, wide, Math.max(0.004, shaftR * 0.3));
  head.translate(0, 0, zHead);
  const pin = flat(skin([{ at: [-shaftR * 0.7, 0, zHead - headLen * 0.08], r: shaftR * 0.2 }, { at: [shaftR * 0.7, 0, zHead - headLen * 0.08], r: shaftR * 0.2 }], { sides: 4, detail: 1, budget: 20, noise: 0, color: STEEL_EDGE, mottle: 0, shade: 0, caps: 'flat' }));
  const steel = merge([sock, shk, head, pin]);
  return { pole, steel };
}

let HAND = { triangles: 0, meshes: 0 }; // the hand iron's own count, for the world iron's probe (plain numbers)

/**
 * The iron's meshes, built once for the hand and the world: two draws (the pole with its whipping; the shank and
 * head). Length L metres, pointing -z. A forged build that throws warns once and returns an empty group: an empty
 * hand, never a broken view model (viewmodel.js has no guard round it and serves every chapter).
 */
let ironWarned = false;
function ironMeshes(L, shaftR, phone = false, roll = 0) {
  const g = new THREE.Group();
  try {
    const geo = ironGeometry(L, shaftR, phone, roll);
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
 * The hand tool (viewmodel.js's seventh). (sea-3 fix round, H2a) Held overhand, the whaleman's way: the hand up beside the
 * head, the pole trailing back over the right shoulder and out of the frame's right edge a little above the middle, the
 * head forward and tipped down, right of the crosshair and level with it, clear of the weapon plate and the speech plate
 * below. Two seats: the short view's (viewmodel.js D9 shrinks and drops the rig under 400 px tall, which this seat
 * answers to) and the tall view's, both placing the head at the same place on the screen.
 */
export const HAND_POSE = Object.freeze({
  L: 0.9, // metres, the hand iron's length (the head and the forward pole in frame; the butt is out of it)
  shaftR: 0.012,
  restShort: Object.freeze([0.13, 0.36, -0.32]), // in the rig, under SHORT_VIEW_PX (the rig's scale under 1)
  restTall: Object.freeze([0.11, 0.21, -0.32]),
  pitch: -0.09, // the head tipped down (radians), so the pole rises back over the shoulder
  yaw: 0.36, // the head turned in toward the crosshair
  roll: 1.3, // the flat head turned to face the eye, so its two flues read
  swayRate: 1.5, // rad/s standing (a 4.2 s breath, braid.js's clock); 6 rad/s walking
  swayWalkRate: 6,
  swayM: 0.004, // metres of rise and fall
  swayRad: 0.012, // radians of nod
  drawBack: 0.16, // metres back along the iron at the draw-back's end
  drawUp: 0.05, // metres up at the draw-back's end (the arm cocked)
  drawPitch: 0.1, // radians the head lifts as the arm cocks
  thrustReach: 0.3, // metres forward along the iron at the release
  thrustPitch: -0.05, // radians the head drops into the thrust
});

/** (H2a) Where the throw is, from the logic's held iron: { phase: 'draw' | 'thrust' | null, k } with k 0..1 inside it. Pure. */
export function throwPhase(h, releaseAt) {
  const f = h && h.flight;
  if (!f || !(f.hold > 0)) return { phase: null, k: 0 };
  const tIn = Math.max(0, (releaseAt || DRAW_S + THRUST_S) - f.hold);
  const draw = (releaseAt || DRAW_S + THRUST_S) * (DRAW_S / (DRAW_S + THRUST_S));
  return tIn < draw ? { phase: 'draw', k: tIn / draw } : { phase: 'thrust', k: Math.min(1, (tIn - draw) / Math.max(1e-6, (releaseAt || DRAW_S + THRUST_S) - draw)) };
}

/** (H2a) The hand's offset in the throw: [back-along-axis metres (negative back), up metres, pitch radians]. Pure. */
export function throwOffset(phase, k, P = HAND_POSE) {
  if (phase === 'draw') { const e = smooth(k); return [-P.drawBack * e, P.drawUp * e, P.drawPitch * e]; }
  if (phase === 'thrust') { const e = k * k; return [-P.drawBack + (P.drawBack + P.thrustReach) * e, P.drawUp * (1 - e), P.drawPitch + (P.thrustPitch - P.drawPitch) * e]; }
  return [0, 0, 0];
}

export function createHarpoonTool() {
  const P = HAND_POSE;
  const group = new THREE.Group();
  const holder = new THREE.Group();
  holder.rotation.order = 'YXZ';
  group.add(holder);
  const iron = ironMeshes(P.L, P.shaftR, tierNow().name === 'phone', P.roll);
  holder.add(iron);
  HAND = count(iron);
  const fwd = [-Math.sin(P.yaw) * Math.cos(P.pitch), Math.sin(P.pitch), -Math.cos(P.yaw) * Math.cos(P.pitch)]; // the way the head points, in the rig
  const seat = () => (group.parent && group.parent.scale && group.parent.scale.x < 1 ? P.restShort : P.restTall);
  const pose = (dx, dy, dz, nod) => { const r = seat(); holder.position.set(r[0] + dx, r[1] + dy, r[2] + dz); holder.rotation.set(P.pitch + nod, P.yaw, P.roll); };
  pose(0, 0, 0, 0);
  let since = -1; // seconds since the release, while the follow-through plays, or -1
  let back = 1; // 0 empty hand .. 1 iron in hand (it rises over RETURN_S once home)
  let sway = 0;
  let reduced = false;
  let ph = { phase: null, k: 0 };

  function cancel() { since = -1; back = 1; ph = { phase: null, k: 0 }; holder.visible = true; }

  function update(dt, player, weapon, sim) {
    const h = sim && sim.waves && sim.waves.harpoon;
    const releaseAt = sim && sim.cfg && sim.cfg.weapons && sim.cfg.weapons.harpoon ? sim.cfg.weapons.harpoon.releaseAt : 0;
    ph = throwPhase(h, releaseAt);
    const flying = !!(h && h.flight && !(h.flight.hold > 0));
    const out = !!(h && (flying || h.haul || (h.stands && h.stands.target !== 'mark')));
    if (flying && since < 0) since = 0; else if (since >= 0) since += dt;
    if (since > FOLLOW_S && !flying) since = -1;
    if (out) back = 0; else back = Math.min(1, back + dt / RETURN_S);
    holder.visible = !out;
    sway += dt * (player && player.moving ? P.swayWalkRate : P.swayRate);
    const s = reduced || ph.phase ? 0 : Math.sin(sway);
    const rise = (1 - smooth(back)) * -0.35; // an empty hand lowers it out of view, then it comes back up
    const [along, up, nod] = throwOffset(ph.phase, ph.k, P); // the draw-back and the thrust, along the iron's own line
    pose(fwd[0] * along, fwd[1] * along + up + rise + P.swayM * s, fwd[2] * along, P.swayRad * s + nod);
    return { phase: ph.phase, back, out };
  }

  return {
    group, update, cancel,
    onEvent() { /* (H2a) the throw is read from the logic's held iron (waves.harpoon.flight.hold), not from its event */ },
    setReducedFlash(v) { reduced = !!v; }, // nothing flashes; the reduced-motion setting stills the sway
    setConfig() { /* the logic owns every number */ },
    setActive(on) { group.visible = !!on; if (!on) cancel(); },
    probe: () => { const c = count(iron); return { handTris: c.triangles, handMeshes: c.meshes }; },
    /** what the hand shows now, plain values: the iron drawn, how far up it is (0 lowered .. 1 seated), the throw's phase and k, the follow-through. */
    hand: () => ({ visible: group.visible && holder.visible, back: smooth(back), phase: ph.phase, k: ph.k, follow: since >= 0 && since <= FOLLOW_S }),
    dispose() { freeTree(group, kitKeep()); },
  };
}

/** (H2a) The throw's beats, for tests and the report (seconds). */
export const THROW_BEATS = Object.freeze({ draw: DRAW_S, thrust: THRUST_S, follow: FOLLOW_S, whole: THROW_S, ret: RETURN_S, handoff: HANDOFF_S });

/**
 * sea-3 log-nautilus (the owner, 2026-11-30: "i got the log, but it did not register with the game that i had pulled it off the
 * boat"): the log is seen to come off the boat. It is the boat's own pale book (it was merged into her mesh, on her after
 * thwart, and stayed there after it was taken), drawn here now as the ship's log it is: a quarto book in tarred oilskin,
 * wet (a low roughness), lashed twice round with tarred marline, its paper edges pale on three sides. It lies on the after
 * thwart (LOG_REST) until the boat's haul: then the slack line draws taut (TAUT_S, the iron still), the book lifts off the
 * thwart onto the line and rides it up under the iron into the warden's hand, where it is held a moment (IN_HAND_S) before
 * it is stowed, and it is never in the boat again. One draw, 6 boxes (72 triangles). No light.
 */
const LOG_REST = Object.freeze({ x: LOG_BOAT.x, y: SEA_Y - 0.18 + 0.4, z: LOG_BOAT.z + 0.52 * (LOG_BOAT.len / 2), yaw: 0.25 });
const TAUT_S = 0.5; // the boat's line draws taut before the iron moves (the haul's own clock is the logic's 2.0 s; this is its start). fix-b: 0.5 s (was 0.3), so the draw reads
const IN_HAND_S = 2.2; // the log held before the eye once it is in, then stowed
const SLACK = 0.8; // metres the standing line sags at its middle before the haul (fix-b: 0.8, was 0.45: slack and taut looked alike)
const TIE_N = 7; // (fix-b) points on the line's end from the iron to the hitch on the log
const TIE_SLACK = 0.25; // metres that end sags while it lies slack in the boat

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
  // (sea-3 fix-b) the line is whale line with a body now (logbook.js createRope, one instanced draw; it was a one-pixel line), and in the
  // boat it runs on past the iron to the hitch on the log (TIE_N points), so the log is seen tied to it
  const pts = Array.from({ length: LINE_N + TIE_N }, () => ({ x: 0, y: 0, z: 0 }));
  const rope = createRope(LINE_N + TIE_N); const line = rope.mesh;
  group.add(line);
  const fwd = new THREE.Vector3(0, 0, -1);
  const dir = new THREE.Vector3();
  let nums = { state: 0, x: 0, y: 0, z: 0 };
  // sea-3 log-nautilus: the log, in the world (on the after thwart, then on the line) and briefly in hand. Its own group, beside the iron's.
  const bookGeo = logBookGeometry();
  const bookMat = logBookMaterial(); // (fix-b) dull calf and paper, with a constant wash of its own colour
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
  /**
   * (H2a) The flying iron's drawn offset from the logic's line (which starts at the eye): it starts out ahead of the hand,
   * its butt clear of the eye (HANDOFF_AHEAD) and right of the look, and joins the logic's line over HANDOFF_S, so it is
   * seen to leave the warden's right hand rather than his face. Drawn only; the logic's iron is the one that strikes.
   */
  function handoff(sim, f) {
    const pl = sim && sim.player; const k = Math.max(0, 1 - (f.t || 0) / HANDOFF_S);
    if (!pl || k <= 0) return { x: 0, y: 0, z: 0 };
    const sp = Math.hypot(f.vx, f.vy, f.vz) || 1;
    return { x: (f.vx / sp) * HANDOFF_AHEAD * k + Math.cos(pl.yaw) * 0.22 * k, y: (f.vy / sp) * HANDOFF_AHEAD * k, z: (f.vz / sp) * HANDOFF_AHEAD * k - Math.sin(pl.yaw) * 0.22 * k };
  }
  /** (H2a) The warden's right hand, where the line pays out from in flight: `eye` (the hand's height, 0.3 m under the camera) raised and set right. */
  function handAt(sim, eye) {
    const pl = sim && sim.player; if (!pl) return eye;
    return { x: eye.x + Math.cos(pl.yaw) * 0.25, y: eye.y + 0.22, z: eye.z - Math.sin(pl.yaw) * 0.25 };
  }
  function lineTo(eye, x, y, z, sag = 0) {
    for (let i = 0; i < LINE_N; i++) { const k = i / (LINE_N - 1); Object.assign(pts[i], { x: eye.x + (x - eye.x) * k, y: eye.y + (y - eye.y) * k - sag * 4 * k * (1 - k), z: eye.z + (z - eye.z) * k }); }
    rope.set(pts, LINE_N);
    line.visible = true;
  }
  const _tie = new THREE.Vector3();
  /** (fix-b) The line's end, from the iron (the last point of the line) on to the hitch on the log, sagging `sag` metres at its middle. */
  function tieToLog(sag) {
    book.updateWorldMatrix(true, false); _tie.set(LOG_TIE.x, LOG_TIE.y, LOG_TIE.z); book.localToWorld(_tie);
    const a = pts[LINE_N - 1];
    for (let i = 1; i <= TIE_N; i++) { const k = i / TIE_N; Object.assign(pts[LINE_N - 1 + i], { x: a.x + (_tie.x - a.x) * k, y: a.y + (_tie.y - a.y) * k - sag * 4 * k * (1 - k), z: a.z + (_tie.z - a.z) * k }); }
    rope.set(pts, LINE_N + TIE_N);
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
    if (h.flight && h.flight.hold > 0) { // (H2a) still in the hand: the draw-back and the thrust; the hand tool draws it
      group.visible = false; nums = { state: 0, x: 0, y: 0, z: 0 };
    } else if (h.flight) {
      const f = h.flight;
      const o = handoff(sim, f); // (H2a) it leaves from the hand, not the eye, and joins the logic's line
      pose(f.x + o.x, f.y + o.y, f.z + o.z, f.vx, f.vy, f.vz);
      lineTo(handAt(sim, eye), f.x + o.x, f.y + o.y, f.z + o.z, 0); // (H2a) the follow-through: the line pays out after it from the hand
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
    // (fix-b) the line runs on from the iron to the log while the log is in the boat or on the line: slack, then taut as the haul draws it
    if (line.visible && h.stands && h.stands.target === 'boat' && logGroup.visible && (logNums.logState === 1 || logNums.logState === 2)) tieToLog(TIE_SLACK * (logNums.sag / SLACK));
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
