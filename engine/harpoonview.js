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
import { barrelAt, nedFlightAt } from '../logic/contest.js';
import { NED_IRON, STAND, CLANG } from '../logic/dock.js';
import { SEA_Y, LOG_BOAT } from '../logic/dockmap.js';
import { logBookGeometry, logBookMaterial, createRope, LOG_TIE, LOG_BOOK } from './logbook.js'; // (sea-3 fix-b) the leather-bound log and the whale line, drawn there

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
// (sea-3 r2, F4a: "lengthen the draw-back to about 0.3 s"; F5 unanswered, so the release stays 0.3 s after the press) the
// draw-back takes most of the hold now: 0.18 s of cocking, slower than the 0.15 s it was, and 0.04 s held at the top so the
// cocked arm reads, then a short 0.08 s thrust to the release. A full 0.3 s draw-back would leave no thrust inside the hold.
const DRAW_MOVE_S = 0.18; // the draw-back proper: the iron comes back and up over the shoulder
const DRAW_TOP_S = 0.04; // held at the top, the arm cocked
const DRAW_S = DRAW_MOVE_S + DRAW_TOP_S; // 0.22 s
const THRUST_S = 0.08; // the thrust: forward along its own line, quickening, to the release
const FOLLOW_S = 0.25; // the follow-through: the hand empty, the line streaming out after the iron
const THROW_S = DRAW_S + THRUST_S + FOLLOW_S; // 0.55 s, the whole throw
const RETURN_S = 0.45; // the iron comes back up into the hand over this long once it is home
const LAUNCH_S = 0.35; // (r2, F4a) the flying iron leaves from where the hand's iron was and joins the logic's line over this long

const smooth = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

/** Frees what a view built for itself; the kit's shared materials are left alone (keepcast.js freeTree's shape; security A1 a). */
function freeTree(root, keep) {
  root.traverse((m) => {
    if (!m.isMesh && !m.isLine && !m.isPoints) return; // (nautilus-solid: and the clang's spark heads)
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
  const { headLen, shank, socket, zHead, zSocket0, zPole0, at, bands: BANDS } = ironStations(L); // zHead: the blade's back, where the pivot sits
  const wide = Math.max(0.13 * L, shaftR * 6.5);
  // the pole: socket end first, so the loft's thick end is the grip. (H1a) The whipping is tarred hemp, darker than the
  // pole, in two bands with a gap (never one pale ferrule): painted as ring colours on the phone tier, wound on the desktop.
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
  lowerDown: 0.2, // (r2) metres the empty hand's seat is lowered (it was 0.35, which put the butt behind the weapon plate on the way back up)
  lowerRight: 0.18, // (r2) ...and moved right, so the iron comes back up from the right edge, over the plate rather than through it
});

/** (r2) The hand's offset on the way back up after a haul: [right, up] metres, 0 seated (back 1) .. lowered (back 0). Pure. */
export function returnOffset(back, P = HAND_POSE) { const k = 1 - smooth(back); return [P.lowerRight * k, -P.lowerDown * k]; }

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
  if (phase === 'draw') { const e = smooth(k * DRAW_S / DRAW_MOVE_S); return [-P.drawBack * e, P.drawUp * e, P.drawPitch * e]; } // (r2) the cock, then the hold at the top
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
    const [rx, ry] = returnOffset(back, P); // an empty hand lowers it out of view to the right, then it comes back up
    const [along, up, nod] = throwOffset(ph.phase, ph.k, P); // the draw-back and the thrust, along the iron's own line
    pose(fwd[0] * along + rx, fwd[1] * along + up + ry + P.swayM * s, fwd[2] * along, P.swayRad * s + nod);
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
export const THROW_BEATS = Object.freeze({ draw: DRAW_S, drawMove: DRAW_MOVE_S, drawTop: DRAW_TOP_S, thrust: THRUST_S, follow: FOLLOW_S, whole: THROW_S, ret: RETURN_S, launch: LAUNCH_S });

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
// harpoon-collide: the warden's iron (1.9 m) has its point 0.24 of its length ahead of its pivot (ironGeometry) and its line made fast
// at the whipping, 0.33 of its length behind the pivot (the middle of BANDS on the pole); its line sags 4 cm a metre while it stands
const STAND_TIP = 0.24 * 1.9; const STAND_WHIP = 0.33 * 1.9; const STAND_SAG = 0.04;
const TIE_N = 7; // (fix-b) points on the line's end from the iron to the hitch on the log
const TIE_SLACK = 0.25; // metres that end sags while it lies slack in the boat
const IN_HAND_SAG = 0.12; // (r2) metres the line's bight sags between the book's fore edge and the warden's hand while he holds it

/**
 * (r2) Where along a forged iron of length L its parts sit (metres along its axis, the point toward -z): the point, the
 * blade's back (the pivot is the origin), the socket, the pole's start and the butt, and the whipping where the line is made
 * fast (`whip`, behind the pivot). ironGeometry builds from these.
 */
export function ironStations(L) {
  const tip = -0.24 * L; const headLen = 0.14 * L; const shank = 0.25 * L; const socket = 0.07 * L;
  const zHead = tip + headLen; const zSocket0 = zHead + shank; const zPole0 = zSocket0 + socket * 0.6; const zButt = 0.9 * L;
  const at = (k) => zPole0 + (zButt - zPole0) * k;
  return { tip, headLen, shank, socket, zHead, zSocket0, zPole0, zButt, at, bands: [[0.15, 0.18], [0.21, 0.24]], whip: at(0.195) };
}

/**
 * (r2, F4a) The warden's view as plain numbers: the camera (the logic's eye: dock.js hands in the hand's height, 0.3 m under
 * it), and its forward, right and up from his yaw and pitch.
 */
export function viewBasis(sim, eye) {
  const pl = (sim && sim.player) || { yaw: 0, pitch: 0 }; const yaw = pl.yaw || 0; const pitch = pl.pitch || 0; const cp = Math.cos(pitch); const sp = Math.sin(pitch);
  return { c: { x: eye.x, y: eye.y + 0.3, z: eye.z }, f: { x: -Math.sin(yaw) * cp, y: sp, z: -Math.cos(yaw) * cp }, r: { x: Math.cos(yaw), y: 0, z: -Math.sin(yaw) }, u: { x: Math.sin(yaw) * sp, y: cp, z: Math.cos(yaw) * sp } };
}
const inView = (B, right, up, ahead) => ({ x: B.c.x + B.r.x * right + B.u.x * up + B.f.x * ahead, y: B.c.y + B.r.y * right + B.u.y * up + B.f.y * ahead, z: B.c.z + B.r.z * right + B.u.z * up + B.f.z * ahead });

/**
 * (r2, F4a: "pay the line out from your hand ... and keep it clear of the weapon plate") the warden's right hand, overhand:
 * up beside his head and out to the right, a little ahead of the eye, so the line comes in from the right edge a little
 * above the middle of the screen and runs down to the iron, well over the weapon plate in the bottom right corner.
 */
export const LINE_HAND = Object.freeze({ right: 0.9, up: -0.04, ahead: 0.5 });
export function handPoint(B) { return inView(B, LINE_HAND.right, LINE_HAND.up, LINE_HAND.ahead); }

/**
 * (r2, F4a) Where the iron is when it leaves the hand, in the view: its point where the hand iron's head was at the thrust's
 * end (right of the crosshair and level with it), the iron turned in toward the crosshair and the pole rising back over the
 * right shoulder as the hand held it (HAND_POSE's yaw and pitch), so it is seen side-on, not end-on.
 */
export const LAUNCH = Object.freeze({ right: 0.5, up: 0.06, ahead: 1.25, yaw: 0.36, pitch: -0.16 });

/**
 * (r2, F4a) The flying iron as drawn, t seconds after the release (f.t): the logic's iron flies straight down the look, seen
 * end-on (a dot of a few pixels by 0.1 s), so the drawn iron starts from LAUNCH and joins the logic's line over LAUNCH_S,
 * its place eased (smoothstep) and its axis turned from the hand's slant onto the flight more slowly (k squared), so it
 * reads side-on through the first 0.2 s. Drawn only: the logic's iron is the one that strikes. Returns { x, y, z } (the
 * pivot) and { dx, dy, dz } (the way its point goes, a unit vector). Pure.
 */
export function launchPose(f, B, L = 1.9) {
  const sp = Math.hypot(f.vx, f.vy, f.vz) || 1; const v = { x: f.vx / sp, y: f.vy / sp, z: f.vz / sp };
  const k = Math.max(0, Math.min(1, (f.t || 0) / LAUNCH_S));
  if (k >= 1) return { x: f.x, y: f.y, z: f.z, dx: v.x, dy: v.y, dz: v.z };
  const cy = Math.cos(LAUNCH.pitch); const a0 = { x: -Math.sin(LAUNCH.yaw) * cy, y: Math.sin(LAUNCH.pitch), z: Math.cos(LAUNCH.yaw) * cy }; // in the view: right, up, ahead
  const ax = { x: B.r.x * a0.x + B.u.x * a0.y + B.f.x * a0.z, y: B.r.y * a0.x + B.u.y * a0.y + B.f.y * a0.z, z: B.r.z * a0.x + B.u.z * a0.y + B.f.z * a0.z };
  const pt = inView(B, LAUNCH.right, LAUNCH.up, LAUNCH.ahead); const back = -ironStations(L).tip; // the point is this far ahead of the pivot
  const s = { x: pt.x - ax.x * back, y: pt.y - ax.y * back, z: pt.z - ax.z * back }; // the pivot at the release
  const from = f.from || B.c; const o = 1 - smooth(k); const e = k * k;
  const d = { x: ax.x + (v.x - ax.x) * e, y: ax.y + (v.y - ax.y) * e, z: ax.z + (v.z - ax.z) * e }; const n = Math.hypot(d.x, d.y, d.z) || 1;
  return { x: f.x + (s.x - from.x) * o, y: f.y + (s.y - from.y) * o, z: f.z + (s.z - from.z) * o, dx: d.x / n, dy: d.y / n, dz: d.z / n };
}

/**
 * nautilus-solid (the owner, 2026-12-01: "the harboon should clang off of it"): an iron glancing off the Nautilus turns end
 * over end about its pivot, CLANG.spin turns a second from the clang, about the level line across its flight. Mutates p's
 * direction (dx, dy, dz). Pure.
 */
export function tumble(p, age) {
  let ax = -p.dz; let az = p.dx; const al = Math.hypot(ax, az); // across its flight, level (up x dir)
  if (al < 1e-6) { ax = 1; az = 0; } else { ax /= al; az /= al; }
  const a = 2 * Math.PI * CLANG.spin * age; const c = Math.cos(a); const s = Math.sin(a);
  const cx = -az * p.dy; const cy = az * p.dx - ax * p.dz; const cz = ax * p.dy; // axis x dir (the axis has no y)
  const dx = p.dx * c + cx * s; const dy = p.dy * c + cy * s; const dz = p.dz * c + cz * s; const n = Math.hypot(dx, dy, dz) || 1;
  p.dx = dx / n; p.dy = dy / n; p.dz = dz / n;
  return p;
}

/**
 * nautilus-solid: where spark i of a clang is `age` seconds after it (h.clang: the point, the face's normal): it leaves the
 * point in a cone about the normal, fanned round it by the golden angle, at 4 to 7 m/s, and falls under 9.8 m/s/s. Pure.
 */
export function sparkAt(c, i, age) {
  const n = { x: c.nx, y: c.ny, z: c.nz };
  const u = Math.abs(n.y) < 0.9 ? { x: -n.z, y: 0, z: n.x } : { x: 1, y: 0, z: 0 }; const ul = Math.hypot(u.x, u.y, u.z) || 1; u.x /= ul; u.y /= ul; u.z /= ul;
  const v = { x: n.y * u.z - n.z * u.y, y: n.z * u.x - n.x * u.z, z: n.x * u.y - n.y * u.x };
  const frac = (q) => q - Math.floor(q);
  const phi = i * 2.39996; const rho = 0.5 + 0.9 * frac(i * 0.618); const sp = 4 + 3 * frac(i * 0.371 + 0.2);
  let dx = n.x + rho * (u.x * Math.cos(phi) + v.x * Math.sin(phi)); let dy = n.y + rho * (u.y * Math.cos(phi) + v.y * Math.sin(phi)) + 0.3; let dz = n.z + rho * (u.z * Math.cos(phi) + v.z * Math.sin(phi));
  const dl = Math.hypot(dx, dy, dz) || 1; dx /= dl; dy /= dl; dz /= dl;
  return { x: c.x + dx * sp * age, y: c.y + dy * sp * age - 4.9 * age * age, z: c.z + dz * sp * age };
}
export const SPARK_TAIL = 0.06;
export const SPARK_PX = 3; // each spark's hot head, CSS pixels across // seconds of its path each spark draws behind its head: a short hot streak

/** A 32 px soft white disc for the spark heads (radial falloff), or null where there is no canvas (the tests' node). */
function sparkDisc() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 32; c.height = 32; const g = c.getContext('2d');
  const r = g.createRadialGradient(16, 16, 0, 16, 16, 16); r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.45, 'rgba(255,255,255,0.85)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 32, 32);
  return new THREE.CanvasTexture(c);
}

/** The clang's sparks: CLANG.sparks streaks (one LineSegments) with a hot head on each (one Points, a few screen pixels across, so they read at 10 to 20 m), both the file's own unlit additive materials, shown for CLANG.spark seconds. No light. */
function createSparks() {
  const N = CLANG.sparks;
  const pos = new Float32Array(N * 6); const col = new Float32Array(N * 6);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('color', new THREE.BufferAttribute(col, 3));
  const mat = new THREE.LineBasicMaterial({ vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  const lines = new THREE.LineSegments(geo, mat); lines.name = 'dock:iron-sparks'; lines.frustumCulled = false; lines.visible = false;
  const hpos = new Float32Array(N * 3); const hcol = new Float32Array(N * 3); const hgeo = new THREE.BufferGeometry();
  hgeo.setAttribute('position', new THREE.BufferAttribute(hpos, 3)); hgeo.setAttribute('color', new THREE.BufferAttribute(hcol, 3));
  const px = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;
  const hmat = new THREE.PointsMaterial({ size: SPARK_PX * px, sizeAttenuation: false, vertexColors: true, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false });
  const disc = sparkDisc(); if (disc) { hmat.map = disc; hmat.alphaTest = 0.05; } // (the critic: square grey heads read as confetti) a soft round head, hot to the end
  const heads = new THREE.Points(hgeo, hmat); heads.name = 'dock:iron-spark-heads'; heads.frustumCulled = false; lines.add(heads);
  function update(c, now) {
    const age = c ? now - c.time : Infinity;
    if (!(age >= 0 && age < CLANG.spark)) { lines.visible = false; return 0; }
    const fade = (1 - age / CLANG.spark) ** 2;
    for (let i = 0; i < N; i++) {
      const a = sparkAt(c, i, age); const b = sparkAt(c, i, Math.max(0, age - SPARK_TAIL));
      pos.set([a.x, a.y, a.z, b.x, b.y, b.z], i * 6);
      col.set([1.0 * fade, 0.82 * fade, 0.5 * fade, 0.6 * fade, 0.25 * fade, 0.08 * fade], i * 6); // white-gold head, a red tail
      const hot = 1 - age / CLANG.spark; hpos.set([a.x, a.y, a.z], i * 3); hcol.set([1.0 * hot, 0.88 * hot, 0.55 * hot], i * 3); // the head stays hot, dimming straight down, not squared
    }
    geo.attributes.position.needsUpdate = true; geo.attributes.color.needsUpdate = true;
    hgeo.attributes.position.needsUpdate = true; hgeo.attributes.color.needsUpdate = true;
    lines.visible = true;
    return N;
  }
  return { lines, update };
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
  const WHIP = ironStations(1.9).whip; // (r2) metres behind the pivot, where the line is made fast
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
  const sparks = createSparks(); group.add(sparks.lines); // nautilus-solid: the clang's sparks, unlit (no light)

  function pose(x, y, z, dx, dy, dz) {
    iron.position.set(x, y, z);
    dir.set(dx, dy, dz);
    if (dir.lengthSq() < 1e-8) dir.set(0, 0, -1);
    dir.normalize();
    iron.quaternion.setFromUnitVectors(fwd, dir);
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
  /**
   * sea-3 r2-nautilus (the owner, F3a: "the line still on the book in hand"): while the log is held before the eye the line
   * stays made fast to it: from the hitch on its top over its fore edge, then down in a slack bight out of the frame toward
   * the warden's hand, where the iron's end of it is. The same rope (one instanced draw); the iron itself is stowed.
   */
  const _edge = new THREE.Vector3();
  function lineOnBookInHand(sim, eye) {
    book.updateWorldMatrix(true, false);
    _tie.set(LOG_TIE.x, LOG_TIE.y, LOG_TIE.z); book.localToWorld(_tie);
    _edge.set(LOG_BOOK.w / 2 + 0.03, 0, 0.06); book.localToWorld(_edge);
    const pl = sim.player || { yaw: 0 }; const rx = Math.cos(pl.yaw); const rz = -Math.sin(pl.yaw);
    const end = { x: eye.x + rx * 0.2, y: eye.y - 0.45, z: eye.z + rz * 0.2 }; // under the frame, at his right hand
    const N = LINE_N + TIE_N; const n0 = 4; // over the fore edge in the first n0 points, then the bight
    for (let i = 0; i < N; i++) {
      if (i < n0) { const k = i / (n0 - 1); Object.assign(pts[i], { x: _tie.x + (_edge.x - _tie.x) * k, y: _tie.y + (_edge.y - _tie.y) * k + 0.012 * Math.sin(Math.PI * k), z: _tie.z + (_edge.z - _tie.z) * k }); continue; }
      const k = (i - n0 + 1) / (N - n0); Object.assign(pts[i], { x: _edge.x + (end.x - _edge.x) * k, y: _edge.y + (end.y - _edge.y) * k - IN_HAND_SAG * 4 * k * (1 - k), z: _edge.z + (end.z - _edge.z) * k });
    }
    rope.set(pts, N); line.visible = true; iron.visible = false; group.visible = true;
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

  /**
   * harpoon-collide: an iron standing in a solid (logic/dock.js strikeSolid; stands.target 'solid'). The logic keeps its point,
   * driven STAND.embed past the face, and the way it flew (dx, dy, dz): it is drawn at that angle with its point there (the
   * pivot, the blade's back, STAND_TIP behind it), and its line is made fast at the whipping (STAND_WHIP behind the pivot), as a
   * whale line is. Standing, the line sags (STAND_SAG a metre of its length, at most SLACK); hauled, it draws taut over
   * STAND.taut with the iron still, then brings it home butt first at the logic's pace, the whipping into the hand.
   */
  function poseStanding(h, eye, sim) {
    const hand = handPoint(viewBasis(sim, eye)); // (merge-all, with r2's F4a) the standing line runs from, and hauls home to, the warden's hand
    const st = h.stands; const L = Math.hypot(st.dx, st.dy, st.dz) || 1; const ux = st.dx / L; const uy = st.dy / L; const uz = st.dz / L;
    const px = st.x - ux * STAND_TIP; const py = st.y - uy * STAND_TIP; const pz = st.z - uz * STAND_TIP; // the pivot, where it stood
    let ax = px - ux * STAND_WHIP; let ay = py - uy * STAND_WHIP; let az = pz - uz * STAND_WHIP; // the whipping, where the line is fast
    const far = Math.hypot(ax - eye.x, ay - eye.y, az - eye.z);
    let sag = Math.min(SLACK, STAND_SAG * far); let k = 0;
    if (h.haul) {
      const t = h.haul.t; const total = Math.max(STAND.taut + 0.001, h.haul.total);
      sag *= 1 - smooth(Math.min(1, t / STAND.taut));
      k = smooth(Math.max(0, t - STAND.taut) / (total - STAND.taut));
      ax += (hand.x - ax) * k; ay += (hand.y - ay) * k; az += (hand.z - az) * k;
    }
    const x = ax + ux * STAND_WHIP; const y = ay + uy * STAND_WHIP; const z = az + uz * STAND_WHIP;
    pose(x, y, z, ux, uy, uz);
    lineTo(hand, ax, ay, az, sag);
    group.visible = true;
    nums = { state: h.haul ? 3 : 2, x: st.x, y: st.y, z: st.z, sag, k, handX: hand.x, handY: hand.y, handZ: hand.z };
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
      const B = viewBasis(sim, eye); const p = launchPose(f, B); // (r2, F4a) it leaves from where the hand's iron was, side-on, and joins the logic's line
      if (f.clangs && h.clang) tumble(p, Math.max(0, (sim.time || 0) - h.clang.time)); // nautilus-solid: glanced off her, it turns end over end as it falls
      pose(p.x, p.y, p.z, p.dx, p.dy, p.dz);
      const m = WHIP; // the line is made fast at the whipping, and pays out after the iron from the warden's hand
      const hand = handPoint(B);
      lineTo(hand, p.x - p.dx * m, p.y - p.dy * m, p.z - p.dz * m, 0);
      group.visible = true; nums = { state: 1, x: f.x, y: f.y, z: f.z, drawnX: p.x, drawnY: p.y, drawnZ: p.z, handX: hand.x, handY: hand.y, handZ: hand.z };
    } else if (h.stands && h.stands.target === 'solid') { // harpoon-collide: standing in a solid, or hauled out of it
      poseStanding(h, eye, sim);
    } else if (h.haul && h.stands) {
      const boat = h.stands.target === 'boat';
      if (haulSeen !== h.haul) haulSeen = h.haul;
      // (sea-3 log-nautilus) the boat's line first draws taut, the iron still, then brings the iron and the log home
      const tt = boat ? Math.max(0, h.haul.t - TAUT_S) / Math.max(0.001, h.haul.total - TAUT_S) : h.haul.t / Math.max(0.001, h.haul.total);
      const k = smooth(tt); kLog = tt; // hauled home along its line
      const hand = handPoint(viewBasis(sim, eye)); // (r2, F4a) hauled home to the warden's hand, the line running from it
      const x = h.stands.x + (hand.x - h.stands.x) * k;
      const y = h.stands.y + (hand.y - h.stands.y) * k;
      const z = h.stands.z + (hand.z - h.stands.z) * k;
      pose(x, y, z, hand.x - h.stands.x, hand.y - h.stands.y, hand.z - h.stands.z);
      const sag = boat ? SLACK * (1 - smooth(h.haul.t / TAUT_S)) : 0; logNums.sag = sag;
      lineTo(hand, x, y, z, sag); ironAt = { x, y, z };
      group.visible = true; nums = { state: 3, x, y, z, handX: hand.x, handY: hand.y, handZ: hand.z };
    } else if (h.stands && h.stands.target !== 'mark') {
      pose(h.stands.x, h.stands.y, h.stands.z, 0.3, -0.5, -1); // stuck where it landed, slanted in
      const sag = h.stands.target === 'boat' ? SLACK : 0; logNums.sag = sag; // (sea-3 log-nautilus) the line to the boat lies slack until E
      const hand = handPoint(viewBasis(sim, eye)); // (r2, F4a) the standing line runs from the warden's hand
      lineTo(hand, h.stands.x, h.stands.y, h.stands.z, sag);
      group.visible = true; nums = { state: 2, x: h.stands.x, y: h.stands.y, z: h.stands.z, handX: hand.x, handY: hand.y, handZ: hand.z };
    } else { group.visible = false; nums = { state: 0, x: 0, y: 0, z: 0 }; }
    if (sim.cfg && sim.cfg.room === 'dock' && sim.waves.proofs) poseLog(sim, eye, ironAt, kLog, dt); else logGroup.visible = false;
    // (fix-b) the line runs on from the iron to the log while the log is in the boat or on the line: slack, then taut as the haul draws it
    if (line.visible && h.stands && h.stands.target === 'boat' && logGroup.visible && (logNums.logState === 1 || logNums.logState === 2)) tieToLog(TIE_SLACK * (logNums.sag / SLACK));
    iron.visible = true; if (logGroup.visible && logNums.logState === 3 && nums.state === 0) lineOnBookInHand(sim, eye); // (r2) the line stays on the book in hand
    nums.sparks = sparks.update(h.clang, sim.time || 0);
  }

  return {
    group, logGroup, update, setReducedFlash() { /* no light, no flash */ },
    // sea-3 R24: the world iron's and the hand iron's triangles and draws (the shipped line apart), against BAR.iron; (log-nautilus) the log's state, place and the line's sag
    probe: () => ({ ironState: nums.state, ironX: nums.x, ironY: nums.y, ironZ: nums.z, ironDrawnX: nums.drawnX ?? null, ironDrawnY: nums.drawnY ?? null, ironDrawnZ: nums.drawnZ ?? null, lineHandX: nums.handX ?? null, lineHandY: nums.handY ?? null, lineHandZ: nums.handZ ?? null, ironSag: nums.sag || 0, ironHaulK: nums.k || 0, ironSparks: nums.sparks || 0, ironTris: mine.triangles, ironMeshes: mine.meshes, handTris: HAND.triangles || 0, handMeshes: HAND.meshes || 0, ironFloor: phone ? BAR.iron.trisPhone : BAR.iron.trisDesktop, ...logNums, logTris: bookGeo.attributes.position.count / 3 }),
    dispose() { freeTree(group, kitKeep()); freeTree(logGroup, kitKeep()); },
  };
}

/** (contest-ned) Ned's iron let go by a split cask: seconds until its point is down and it starts under, its sinking speed (m/s), and when it is gone. */
export const NED_FALL = Object.freeze({ underAtS: 0.6, sinkV: 1.6, goneS: 1.8 });

/**
 * (post-merge, the owner 2026-11-30 about 23:10 PST: "when neds throw misses on the third barrel the harpoon should sink out
 * of sight") Ned's missed iron in the sea: it stands at its entry `holdS` seconds (the splash reads), then goes straight down
 * at `speed` m/s until its butt is `depth` metres under where its point went in (the whole 2.6 m staff and its waif under
 * the surface), and is hidden from then on: out of sight `goneS` seconds after it landed. Never hauled, never left standing.
 */
export const NED_SINK = Object.freeze({ holdS: 0.35, speed: 1.2, depth: 3.0, goneS: 0.35 + 3.0 / 1.2 });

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
  /**
   * Where it stands now, or null: { x, y, z, dx, dy, dz } (the iron's pivot and the way its point goes). Plain numbers.
   * (contest-ned) In the air on Ned's turn (waves.nedTurn's flight: the logic's arc, contest.nedFlightAt), its point along
   * the way it flies, `flying`; and in a split cask it lets go (NED_FALL): it drops to the sea and goes under, Ned has no line.
   */
  function placeOf(sim) {
    const w = sim && sim.waves; const turn = w && w.nedTurn;
    if (!w || !w.contest || !w.contest.active || !sim.cfg || !sim.cfg.contest) return null;
    if (turn && turn.phase === 'flight' && turn.flight) {
      const q = nedFlightAt(turn.flight, turn.t);
      return { x: q.x, y: q.y, z: q.z, dx: q.vx, dy: q.vy, dz: q.vz, flying: true };
    }
    const n = w.nedIron; if (!n) return null;
    if (n.solid) return { x: n.solid.x, y: n.solid.y, z: n.solid.z, dx: n.solid.dx, dy: n.solid.dy, dz: n.solid.dz }; // (post-merge) his iron stands in a solid that took it on its way
    const b = barrelAt(n.round, sim.time || 0, sim.cfg);
    if (n.hit) {
      const o = NED_IRON.hit; const at = { x: b.x + o.dx, y: b.y + o.dy, z: b.z + o.dz, dx: 0.1, dy: -0.55, dz: -0.9 }; // leaning back toward the mark, low, so the pole and its waif stand over this cask from the mark
      const c = w.contest; const since = c.split && c.split[n.round] ? (sim.time || 0) - c.splitAt[n.round] : -1;
      return since >= 0 ? fallOf(at, since) : at;
    }
    const o = NED_IRON.miss; const at = { x: b.x + o.dx, y: Math.min(b.y + o.dy, SEA_Y + 0.1), z: b.z + o.dz, dx: 0.1, dy: -1, dz: -0.35 };
    if (n !== missOf) { missOf = n; missAt = sim.time || 0; missPose = at; } // (post-merge) when and where this miss went in: the view's own note, the logic is untouched; it no longer rides the cask's drift
    return sinkOf(missPose, (sim.time || 0) - missAt);
  }
  let missOf = null; let missAt = 0; let missPose = null;
  /** (post-merge) A missed iron `since` seconds after it went in: held, then sinking straight down (NED_SINK); null once out of sight. */
  function sinkOf(at, since) {
    if (since >= NED_SINK.goneS) return null;
    const down = Math.min(NED_SINK.depth, Math.max(0, since - NED_SINK.holdS) * NED_SINK.speed);
    return { ...at, y: at.y - down, sinking: down > 0 };
  }
  /** (contest-ned) The iron let go by a split cask, `since` seconds on: it drops (9.8 m/s^2) to the sea, tips over, and goes under; null once gone. */
  function fallOf(at, since) {
    if (since >= NED_FALL.goneS) return null;
    const drop = Math.min(0.5 * 9.8 * since * since, at.y - SEA_Y); const under = Math.max(0, since - NED_FALL.underAtS) * NED_FALL.sinkV;
    const k = Math.min(1, since / NED_FALL.underAtS); // the point goes down as it falls
    return { x: at.x, y: at.y - drop - under, z: at.z, dx: at.dx * (1 - k), dy: at.dy * (1 - k) - k, dz: at.dz * (1 - k) };
  }
  function update(sim) {
    const p = placeOf(sim);
    if (!p) { group.visible = false; nums = { state: 0, x: 0, y: 0, z: 0, round: -1 }; return; }
    waif.visible = !p.flying; // the waif is planted in a struck fish, never flown on the throw (Moby-Dick, ch. 87)
    iron.position.set(p.x, p.y, p.z);
    dir.set(p.dx, p.dy, p.dz).normalize();
    iron.quaternion.setFromUnitVectors(fwd, dir);
    const k = WAIF.at; const bx = p.x - dir.x * k; const by = p.y - dir.y * k; const bz = p.z - dir.z * k;
    const pl = sim.player; const face = pl ? Math.atan2(pl.x - bx, pl.z - bz) : 0;
    waif.position.set(bx, by, bz); waif.rotation.set(0, face + Math.PI, 0); // its fly away from the warden's right hand, its face to him
    group.visible = true;
    nums = p.flying ? { state: 3, x: p.x, y: p.y, z: p.z, round: sim.waves.nedTurn.round } : { state: sim.waves.nedIron.hit ? 1 : p.sinking ? 4 : 2, x: p.x, y: p.y, z: p.z, round: sim.waves.nedIron.round };
  }
  return {
    group, update, placeOf, setReducedFlash() { /* no light, no flash */ },
    probe: () => ({ nedIronState: nums.state, nedIronRound: nums.round, nedIronX: nums.x, nedIronY: nums.y, nedIronZ: nums.z, nedIronTris: mine.triangles, nedIronMeshes: mine.meshes }),
    dispose() { freeTree(group, kitKeep()); },
  };
}
