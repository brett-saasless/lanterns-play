// sea-2 R12 (02-design.md, carried design "The scare under the pier"): the creature, 3 draws (steel, brass, lens).
// sea-3 wave 2 (R9, R26): plated, brass on its fittings only, its own steel clone. sea-3 log-nautilus: the slow reveal,
// posed from the logic's reveal clock (sim.waves.scare.phase and phaseT) through dockart.js revealPose, at the logic's
// place and heading (scare.x, z, nx, nz), fixed when the reveal begins; the light is one of the pool's own, re-seated
// toward the ports only as the glow comes up (no new light). After the going the creature is hidden and `state` keeps
// counting the foam's tail (cfg.scare.foam) for the sea.
//
// sea-3 fix-b (the owner's N1a, 2026-11-30: "Reshape it as Verne's Nautilus: a long pointed iron spindle with a ram at the
// bow, a low wheelhouse, riveted plates, glowing round ports and a warm amber lantern instead of the white ring"). The
// plated turtle (both ends rounded, read as a saucer from the pier) and its cool lantern dome in a brass ring (read as a
// UFO beacon) are gone. Still three meshes, built in metres at its full 22 m (dockart.js REVEAL.model):
//  - silhouette first: one smooth spindle, 1.8 m in the radius, a 6 m straight middle and long pointed ends (bow and
//    stern taper to a point on its axis, which lies 0.4 m over the sea in the hold, so both points and the ram stand just
//    clear of the water), a steel ram spur running on 2.6 m from the bow, a low lozenge wheelhouse forward of the middle,
//    the lantern's cage abaft it, a flat walking platform between them, and the rudder and a four-bladed screw at the stern;
//  - form follows function: the ram is the bow's point carried on in solid steel; the wheelhouse is a low, long helm
//    with ports all round (Verne's pilot's cage), the lantern stands clear on the back where it can sweep, the rudder
//    and the screw are where she is driven and steered from;
//  - cheap period details in texture and colour, not geometry (hullMap): the plates in staggered strakes, each seam a
//    dark line with a lit lap edge, a row of pale rivet heads either side of every seam, a pale boot-top stripe just over
//    her waterline and red oxide under it;
//  - the ports (three a side on the hull, seven round the wheelhouse) and the lantern's glass are the lens mesh: warm
//    amber, faintly warm through the rise and the going (REVEAL.glow.ember) and glowing through the hold on the one
//    envelope (revealGlow); brass on the port rims, the lantern's cage and the ram's collar only.
// The waterline is smooth (the hull is one smooth surface; sea.js draws a soft foam line where the water meets it).

import * as THREE from 'three';
import { BAR, dockTier, REVEAL, revealScale, revealPose, revealWater, revealGlow, revealBreak } from './dockart.js';
import { SEA_Y } from '../logic/dockmap.js';

const VERNE_BRASS = 0xb08a3c;
const LAMP_AMBER = 0xffa846; // the ports' and the lantern's warm glass (it was ARC_WHITE, a cold blue-white)
const HIDDEN_Y = SEA_Y - 0.6; // (the dock round) the sea's surface less 0.6 m: posed from it as HIDDEN_Y + 0.6 + pose.y
const R = REVEAL.halfH; // the spindle's radius, metres
// along its axis (x, the nose +x): the stern's point, where the middle begins and ends, the bow's point, the ram's point
const { stern: X_STERN, mid0: X_MID0, mid1: X_MID1, bow: X_BOW, ram: X_RAM, taper: TAPER } = REVEAL.spindle; // (dockart.js; TAPER: the ends' ogive, r = R cos(s pi/2)^TAPER, a long point, not a round cap)
const PLATE_LEN = 2.4; // metres a plate runs along her (one texture tile)
const STRAKES = 8; // plate rows round her
const WH = Object.freeze({ x: 3.2, rx: 1.45, rz: 0.62, y0: 1.4, y1: 2.3, dome: 0.16 }); // the wheelhouse: middle, half length, half breadth, foot, top, dome (low: 0.5 m over her back, and a lozenge, pointed fore and aft)
const LANTERN = Object.freeze({ x: -1.4, y0: R + 0.06, k: 1.3 }); // k: the cage's size over the first cut (it read small at 13 m)
const PLATFORM = Object.freeze({ x0: -5.0, x1: WH.x - WH.rx + 0.1, w: 1.1, h: 0.06 });
const HULL_PORTS = Object.freeze([-3.0, -0.6, 1.8]); // x of the three ports a side
const PORT_A = (62 * Math.PI) / 180; // their angle down from the top
const WH_PORTS = Object.freeze([0.55, 1.15, 1.6, 2.1].flatMap((t) => [t, -t])); // round the wheelhouse's sides, four a side (its pointed front and back have none)

/** The spindle's radius at x: the straight middle, the long pointed ends (never quite 0, so its normals hold). */
export function spindleR(x) {
  if (x >= X_MID0 && x <= X_MID1) return R;
  const s = x > X_MID1 ? (x - X_MID1) / (X_BOW - X_MID1) : (X_MID0 - x) / (X_MID0 - X_STERN);
  if (s >= 1) return 0.015;
  return Math.max(0.015, R * (1 - s) * (1 + TAPER * s));
}

/** Joins geometries that carry position, normal and uv (sculpt.js merge drops uv). */
function concat(list) {
  const pos = []; const nor = []; const uv = []; const idx = []; let base = 0;
  for (const g0 of list) {
    const g = g0; // (r2: an indexed or a non-indexed geometry, each handled below; toNonIndexed on a non-indexed one only warns)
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

/** Every geometry in the list takes one uv: a plain iron spot of the hull's map (no seam, no rivet), for the fittings. */
function plainUV(g, u = 0.3, v = 0.47) { const a = g.attributes.uv; if (a) for (let i = 0; i < a.count; i++) a.setXY(i, u, v); return g; }

/** The stations along her: dense toward the two points, where the ogive turns. */
function stations(nEnd, nMid) {
  const out = [];
  for (let i = 0; i <= nEnd; i++) out.push(X_MID0 - (X_MID0 - X_STERN) * Math.sin(((nEnd - i) / nEnd) * Math.PI / 2)); // the stern's taper, point first, dense at the point
  for (let i = 1; i < nMid; i++) out.push(X_MID0 + ((X_MID1 - X_MID0) * i) / nMid);
  for (let i = 0; i <= nEnd; i++) out.push(X_MID1 + (X_BOW - X_MID1) * Math.sin((i / nEnd) * Math.PI / 2)); // the bow's taper, dense at the point
  return out;
}

/** The smooth spindle: rings of `round` points at each station, top first (a = 0 at the top), uv: along / PLATE_LEN, and round her once. */
function spindleGeometry(nEnd, nMid, round) {
  const xs = stations(nEnd, nMid); const pos = []; const uv = []; const idx = [];
  for (const x of xs) {
    const r = spindleR(x);
    for (let k = 0; k <= round; k++) { const a = -Math.PI + (2 * Math.PI * k) / round; pos.push(x, r * Math.cos(a), r * Math.sin(a)); uv.push(x / PLATE_LEN, a / (2 * Math.PI) + 0.5); }
  }
  const n = round + 1;
  for (let i = 0; i + 1 < xs.length; i++) for (let k = 0; k < round; k++) { const a = i * n + k; const b = a + 1; const c = a + n; const d = c + 1; idx.push(a, b, c, b, d, c); } // wound so every face looks away from the axis
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** The wheelhouse's plan, a lozenge: a round section (radius about WH.rz, axis y) drawn out to WH.rx along her and narrowed toward its two ends, so it comes to a point fore and aft. */
function lozengeAt(c, sn) { return [c * WH.rx, sn * WH.rz * (0.3 + 0.7 * Math.abs(sn))]; }
function lozenge(g) {
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const x = p.getX(i); const z = p.getZ(i); const r = Math.hypot(x, z); if (r < 1e-6) continue; const [lx, lz] = lozengeAt(x / WH.rz, z / WH.rz); p.setXYZ(i, lx, p.getY(i), lz); }
  g.computeVertexNormals(); return g;
}

/** A part of the lantern, built in its own frame (its foot at 0), set on her back at LANTERN.k its first size. */
function atLantern(g) { g.scale(LANTERN.k, LANTERN.k, LANTERN.k); g.translate(LANTERN.x, LANTERN.y0, 0); return g; }

/** Points on her surface: at x, `a` radians down from the top, `out` metres proud. */
function onHull(x, a, out = 0) { const r = spindleR(x) + out; return new THREE.Vector3(x, r * Math.cos(a), r * Math.sin(a)); }

function steelGeometry(T) {
  const phone = T.name === 'phone';
  const list = [spindleGeometry(phone ? 12 : 18, phone ? 4 : 6, phone ? 20 : 32)];
  list.push(ramGeometry());
  // the wheelhouse: a low elliptic drum standing down into the back, with a flattened dome
  const drum = lozenge(new THREE.CylinderGeometry(WH.rz * 0.92, WH.rz, WH.y1 - WH.y0, phone ? 16 : 24)); drum.translate(WH.x, (WH.y0 + WH.y1) / 2, 0); list.push(plainUV(drum));
  const dome = lozenge(new THREE.SphereGeometry(WH.rz * 0.92, phone ? 16 : 24, 4, 0, Math.PI * 2, 0, Math.PI / 2)); dome.scale(1, WH.dome / (WH.rz * 0.92), 1); dome.translate(WH.x, WH.y1, 0); list.push(plainUV(dome));
  // the walking platform on her back, between the wheelhouse and the stern's taper
  const plat = new THREE.BoxGeometry(PLATFORM.x1 - PLATFORM.x0, PLATFORM.h, PLATFORM.w); plat.translate((PLATFORM.x0 + PLATFORM.x1) / 2, R + PLATFORM.h / 2 - 0.01, 0); list.push(plainUV(plat, 0.3, 0.5));
  // the lantern's pedestal and its cap
  const ped = new THREE.CylinderGeometry(0.28, 0.34, 0.3, 10); ped.translate(0, 0.15, 0); list.push(plainUV(atLantern(ped)));
  const cap = new THREE.ConeGeometry(0.36, 0.28, 10); cap.translate(0, 0.3 + 0.42 + 0.14, 0); list.push(plainUV(atLantern(cap)));
  const knob = new THREE.SphereGeometry(0.06, 6, 4); knob.translate(0, 0.3 + 0.42 + 0.3, 0); list.push(plainUV(atLantern(knob)));
  // the rudder at the stern, upright, and a four-bladed screw just forward of the point
  const rudder = new THREE.BoxGeometry(1.0, 2.0, 0.08); rudder.translate(X_STERN + 0.5, 0.05, 0); list.push(plainUV(rudder));
  for (let b = 0; b < 2; b++) { const blade = new THREE.BoxGeometry(0.1, 1.5, 0.28); blade.rotateX((b * Math.PI) / 2 + Math.PI / 4); blade.translate(X_STERN + 1.25, 0, 0); list.push(plainUV(blade)); }
  return concat(list);
}

/**
 * (r2-nautilus, F3a: "make the ram and pointed bow read from every stand") The ram: a four-sided steel spur on the axis,
 * from RAM.x0 (inside the bow's taper) to her point, standing proud of the taper from about 7.2 m on, so 3.8 m of it reads,
 * 2.4 m of that clear of the hull's point (it was 0.42 m at its root and stood proud for about 2 m, a stub: the critic read
 * a cigar). Its faces are flat.
 * Its top and its two sides take the map's bright-steel swatch (RAM_LIT), so it reads pale against the dark water from the
 * pier, the landing and the quay (dark iron, it vanished into the water); its underside stays dark iron. Taller than wide
 * (RAM.tall, RAM.wide), a cutwater blade, not a stub.
 */
export const RAM = Object.freeze({ x0: 6.6, r: 0.62, tall: 1.25, wide: 0.95 });
const RAM_LIT = Object.freeze({ u: 0.02, v: 0.02 }); // the hull map's bright-steel swatch (hullMap), a texel on her keel where no eye reaches
function ramGeometry() {
  const g = new THREE.CylinderGeometry(0.0, RAM.r, X_RAM - RAM.x0, 4, 1, true).toNonIndexed(); g.rotateZ(-Math.PI / 2); g.rotateX(Math.PI / 4);
  g.scale(1, RAM.tall, RAM.wide); g.translate((X_RAM + RAM.x0) / 2, 0, 0); g.computeVertexNormals();
  const n = g.attributes.normal; const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) { if (n.getY(i) > -0.5) uv.setXY(i, RAM_LIT.u, RAM_LIT.v); else uv.setXY(i, 0.3, 0.47); }
  return g;
}

/** A round port on the hull: the brass rim (torus) and the glass (a disc), facing out along the hull's normal at (x, a). */
function hullPort(x, a, rr, brass, lens) {
  const n = new THREE.Vector3(0, Math.cos(a), Math.sin(a)); const p = onHull(x, a, 0.02); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  const rim = new THREE.TorusGeometry(rr, rr * 0.16, 5, 14); rim.applyQuaternion(q); rim.translate(p.x, p.y, p.z); brass.push(plainUV(rim));
  const glass = new THREE.CircleGeometry(rr * 0.92, 12); glass.applyQuaternion(q); glass.translate(p.x, p.y - 0.004 * n.y, p.z - 0.004 * n.z); lens.push(glass);
}
/** A round port on the wheelhouse's elliptic side at angle t from its front (t 0 faces the bow). */
function wheelPort(t, rr, brass, lens) {
  const y = (WH.y0 + WH.y1) / 2 + 0.22; const k = 0.95; // a little under the top, where the side is nearly upright
  const [px0, pz0] = lozengeAt(Math.cos(t) * k, Math.sin(t) * k); const e = 0.01;
  const [ax, az] = lozengeAt(Math.cos(t - e), Math.sin(t - e)); const [bx, bz] = lozengeAt(Math.cos(t + e), Math.sin(t + e));
  const n = new THREE.Vector3(bz - az, 0, -(bx - ax)).normalize(); if (n.x * px0 + n.z * pz0 < 0) n.negate(); // the side's outward normal there
  const px = WH.x + px0 + 0.03 * n.x; const pz = pz0 + 0.03 * n.z; const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), n);
  const rim = new THREE.TorusGeometry(rr, rr * 0.2, 5, 12); rim.applyQuaternion(q); rim.translate(px, y, pz); brass.push(plainUV(rim));
  const glass = new THREE.CircleGeometry(rr * 0.9, 10); glass.applyQuaternion(q); glass.translate(px - 0.004 * n.x, y, pz - 0.004 * n.z); lens.push(glass);
}

function fittings() {
  const brass = []; const lens = [];
  for (const x of HULL_PORTS) for (const s of [-1, 1]) hullPort(x, s * PORT_A, 0.3, brass, lens);
  for (const t of WH_PORTS) wheelPort(t, 0.13, brass, lens);
  // the lantern: amber glass in a brass cage of six bars between two rings
  const y0 = 0.3; const y1 = y0 + 0.42; // (in the lantern's own frame: atLantern sets it on her back at its size)
  const glass = new THREE.CylinderGeometry(0.24, 0.24, y1 - y0, 12); glass.translate(0, (y0 + y1) / 2, 0); lens.push(atLantern(glass));
  for (const y of [y0, y1]) { const ring = new THREE.TorusGeometry(0.27, 0.03, 5, 14); ring.rotateX(Math.PI / 2); ring.translate(0, y, 0); brass.push(plainUV(atLantern(ring))); }
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2; const bar = new THREE.BoxGeometry(0.035, y1 - y0, 0.035); bar.translate(Math.cos(a) * 0.27, (y0 + y1) / 2, Math.sin(a) * 0.27); brass.push(plainUV(atLantern(bar))); }
  // the ram's collar, where the spur leaves the bow
  const cx = RAM.x0 + 0.6; const collar = new THREE.TorusGeometry(spindleR(cx) + 0.03, 0.07, 5, 12); collar.rotateY(Math.PI / 2); collar.translate(cx, 0, 0); brass.push(plainUV(collar)); // (r2) at the ram's root, where it leaves the bow
  return { brass: concat(brass), lens: concat(lens) };
}

/**
 * The hull's map (fix-b: rivet rows in texture, not geometry), one canvas: `w` along a plate (PLATE_LEN), `h` round her
 * once (v 0.5 at the top). Staggered strakes of iron plates in three close tones; each seam a dark line with a lit lap edge
 * under it and a row of pale rivet heads either side; a pale boot-top stripe just over her waterline in the hold, and red
 * oxide under it. The same canvas is her bump map (the seams cut in) and, faintly, her emissive map (so the stripe and
 * the rivet rows hold at 13 m in the fog). Returns null where there is no canvas (the tests' node).
 */
function hullMap(w, h) {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d');
  const vOf = (deg) => (deg / 360 + 0.5) * h; // canvas y of an angle from the top (degrees, either way round)
  const TONES = ['#2b3134', '#32393c', '#272d30']; // dark iron (lighter tones cost the silhouette its contrast against the fog at 20 m)
  const strakeH = h / STRAKES; const off = strakeH / 2; // seams at 22.5 degrees and every 45 from it, none on the spine
  for (let i = -1; i < STRAKES; i++) {
    const y = off + i * strakeH; const shift = (i & 1) ? w / 2 : 0;
    for (const x0 of [shift - w, shift]) { g.fillStyle = TONES[(i + 3 + (x0 < 0 ? 1 : 0)) % 3]; g.fillRect(x0, y, w, strakeH); }
  }
  // red oxide under the boot-top, the pale stripe just over the waterline (the hold's waterline lies at about 106 degrees)
  g.fillStyle = '#4b2b23'; g.fillRect(0, 0, w, vOf(-101)); g.fillRect(0, vOf(101), w, h - vOf(101));
  g.fillStyle = '#a9a28e'; g.fillRect(0, vOf(-101), w, vOf(-94) - vOf(-101)); g.fillRect(0, vOf(94), w, vOf(101) - vOf(94));
  const px = Math.max(1, Math.round(h / 512)); // a line's width at this size
  const rivet = (x, y) => { g.fillStyle = '#80878a'; g.fillRect(x - px, y - px, 2 * px, 2 * px); };
  for (let i = -1; i <= STRAKES; i++) { // the strakes' seams, round her, with their rivets
    const y = off + i * strakeH; if (y < vOf(-101) || y > vOf(101)) continue;
    g.fillStyle = '#121517'; g.fillRect(0, y - px, w, 2 * px); g.fillStyle = '#5c6367'; g.fillRect(0, y + px, w, px);
    for (let k = 0; k < 20; k++) { rivet((k + 0.5) * (w / 20), y - 4 * px); rivet((k + 0.5) * (w / 20), y + 5 * px); }
  }
  for (let i = -1; i < STRAKES; i++) { // the butts along her, staggered, with their rivets
    const y = off + i * strakeH; const x = (i & 1) ? w / 2 : 1;
    for (let k = 0; k < 10; k++) { const yy = y + (k + 0.5) * (strakeH / 10); if (yy < vOf(-101) || yy > vOf(101)) continue; g.fillStyle = '#121517'; g.fillRect(x - px, yy - strakeH / 20, 2 * px, strakeH / 10); g.fillStyle = '#5c6367'; g.fillRect(x + px, yy - strakeH / 20, px, strakeH / 10); rivet(x - 4 * px, yy); rivet(x + 5 * px, yy); }
  }
  g.fillStyle = '#c4cccf'; g.fillRect(0, 0, Math.max(2, Math.round(w * 0.04)), Math.max(2, Math.round(h * 0.04))); // (r2) the ram's bright-steel swatch (RAM_LIT)
  const tex = new THREE.CanvasTexture(c); tex.flipY = false; tex.wrapS = THREE.RepeatWrapping; tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return tex;
}

export function createNautilus(tier, parent, { mats = {}, light = null } = {}) {
  const T = tier && tier.plates ? tier : dockTier({ override: tier && tier.name === 'phone' ? 'phone' : 'desktop' });
  const phone = T.name === 'phone';
  const group = new THREE.Group(); group.name = 'dock:nautilus'; group.visible = false;
  const pivot = new THREE.Group(); group.add(pivot);
  const hull = new THREE.Group(); pivot.add(hull);
  const map = hullMap(phone ? 128 : 256, phone ? 512 : 1024);
  const steelMat = mats.steelPlate ? mats.steelPlate.clone() : new THREE.MeshStandardMaterial({ color: 0x3a3f40, roughness: 0.5, metalness: 0.4 });
  if (map) { steelMat.map = map; steelMat.bumpMap = map; steelMat.bumpScale = 0.6; steelMat.color = new THREE.Color(0xffffff); steelMat.emissiveMap = map; }
  steelMat.emissive = new THREE.Color(map ? 0xffffff : 0x26323a); steelMat.emissiveIntensity = map ? 0.08 : 0.3; // a constant wash of her own paint, so the plates, the rivet rows and the stripe read in the fog (as shipped, a wash; no time term)
  steelMat.roughness = 0.65; // this file's own clone, no hard hotspot
  steelMat.metalness = 0.45;
  const brassMat = new THREE.MeshStandardMaterial({ color: VERNE_BRASS, emissive: VERNE_BRASS, emissiveIntensity: 0, roughness: 0.45, metalness: 0.35 });
  const lensMat = new THREE.MeshStandardMaterial({ color: 0x5a3a14, emissive: LAMP_AMBER, emissiveIntensity: 0, roughness: 0.25 });
  const F = fittings();
  const steel = new THREE.Mesh(steelGeometry(T), steelMat);
  const brass = new THREE.Mesh(F.brass, brassMat);
  const lens = new THREE.Mesh(F.lens, lensMat);
  hull.add(steel, brass, lens);
  parent.add(group);

  let reduced = false; let live = false; let tail = 0;
  const state = { on: false, active: false, T: 0, phase: null, tail: 0, x: 0, z: 0, ax: 1, az: 0, nx: 1, nz: 0, hl: 0, hb: 0, backY: SEA_Y - 1, axisY: SEA_Y - 2, pitch: 0, water: null, scale: 1 };
  const pr = { y: 0, roll: 0, slide: 0, glow: 0, pitch: 0, lens: 0 };

  function hide() { group.visible = false; state.on = false; state.active = false; state.water = null; brassMat.emissiveIntensity = revealGlow(0, reduced) * BAR.creature.brassCatch; lensMat.emissiveIntensity = 0; }
  for (const m of [steel, brass, lens]) m.frustumCulled = false;
  const tris = [steel, brass, lens].reduce((n, m) => n + m.geometry.index.count / 3, 0);
  const _v = new THREE.Vector3(); const _c = new THREE.Color(); const _amber = new THREE.Color(LAMP_AMBER);
  const mark = (o, key, x, y, z) => { hull.updateWorldMatrix(true, false); _v.set(x, y, z); hull.localToWorld(_v); o[`${key}X`] = _v.x; o[`${key}Y`] = _v.y; o[`${key}Z`] = _v.z; };
  const PHASES = ['hint', 'rise', 'hold', 'sink'];
  let holdMemo = null; const holdS = (S0, h) => (holdMemo && holdMemo.base === S0 && holdMemo.S.hold === h ? holdMemo.S : (holdMemo = { base: S0, S: { ...S0, hold: h } }).S);
  function update(sim, dt) {
    const sc = sim && sim.waves && sim.waves.scare; const S0 = sim && sim.cfg && sim.cfg.scare;
    // (nautilus-now) the hold as the logic's rule sets it (dock.js revealHoldLength): the glow eases out at its own end
    const S = S0 && sc && Number.isFinite(sc.holdLen) && sc.holdLen !== S0.hold ? holdS(S0, sc.holdLen) : S0;
    if (!sc || !sc.armed || !S || !S.length) { live = false; tail = 0; hide(); return state; }
    const phase = sc.phase;
    if (PHASES.includes(phase)) { live = true; tail = 0; }
    else if (phase === 'done' && live) { tail += Math.max(0, dt || 0); if (tail > (S.foam || 5)) live = false; }
    else live = false;
    if (!live) { hide(); return state; }
    const k = revealScale(S); const t = phase === 'done' ? 0 : sc.phaseT || 0;
    const pose = revealPose(phase, t, S);
    const nx = Number.isFinite(sc.nx) ? sc.nx : 1; const nz = Number.isFinite(sc.nz) ? sc.nz : 0;
    Object.assign(state, { on: true, active: pose.shown, T: t, phase, tail, x: sc.x, z: sc.z, ax: nx, az: nz, nx, nz, hl: S.length / 2, hb: S.beam / 2, scale: k,
      backY: SEA_Y + pose.y + REVEAL.halfH * k, axisY: SEA_Y + pose.y, pitch: pose.pitch, water: revealWater(phase, t, S, tail), slide: pose.slide, breakU: revealBreak(S).u }); // (nautilus-now follow-up) breakU: where her hull first breaks the surface, the boil's middle
    group.visible = pose.shown;
    if (!pose.shown) { brassMat.emissiveIntensity = 0; lensMat.emissiveIntensity = 0; return state; }
    hull.scale.setScalar(k);
    pivot.rotation.y = Math.atan2(-nz, nx); // the model's nose (+x) along the logic's heading
    pivot.position.set(sc.x + nx * pose.slide, HIDDEN_Y + 0.6 + pose.y, sc.z + nz * pose.slide); // (HIDDEN_Y + 0.6 is the sea's surface)
    hull.rotation.set(0, 0, pose.pitch); // the bow lifts as it breaks the surface
    const g = revealGlow(pose.glow, reduced); // the ports' and the lantern's glow, never a flash
    lensMat.emissiveIntensity = REVEAL.glow.lens * Math.max(pose.glow, pose.ember || 0) * (reduced ? 0.5 : 1);
    brassMat.emissiveIntensity = g * BAR.creature.brassCatch; // the brass catches only the glow
    if (light && pose.glow > 0) { // re-seated into the lantern's cage as the glow comes up (it lights her back and the water round her, not her flank): the seat's own place and strength cross-fade into the glow's
      const w = pose.glow; hull.updateWorldMatrix(true, false);
      _v.set(LANTERN.x, LANTERN.y0 + 0.66 * LANTERN.k, 0); hull.localToWorld(_v);
      light.position.lerp(_v, w);
      light.intensity = light.intensity * (1 - w) + g * Math.PI * w;
      light.distance = light.distance * (1 - w) + REVEAL.glow.reach * w;
      light.color.lerp(_c.copy(_amber), w);
    }
    pr.y = pivot.position.y; pr.seaY = SEA_Y; pr.seatX = sc.x; pr.seatZ = sc.z; pr.seatMoved = 0; pr.roll = 0; pr.pitch = pose.pitch; pr.slide = pose.slide; pr.glow = g; pr.lens = lensMat.emissiveIntensity;
    return state;
  }
  return {
    group, update, hide, state,
    setReducedFlash(v) { reduced = !!v; },
    probe: () => {
      const o = { T: state.T, on: state.on ? 1 : 0, shown: state.active ? 1 : 0, phase: state.phase, tail: state.tail, scale: state.scale, drawX: state.x, drawZ: state.z, y: pr.y, roll: pr.roll, pitch: pr.pitch, slide: pr.slide, glow: pr.glow, lens: pr.lens, backY: state.backY,
        plates: STRAKES, tris, meshes: 3, brassCatch: brassMat.emissiveIntensity, length: X_RAM - X_STERN, beam: 2 * R, mapped: map ? 1 : 0 };
      for (const [side, sz] of [['L', -1], ['R', 1]]) { // two marks along her back, a hand's breadth either side of the spine
        const p0 = onHull(X_MID1, 0.42 * sz, 0.01); const p1 = onHull(X_MID0, 0.42 * sz, 0.01);
        mark(o, `back${side}0`, p0.x, p0.y, p0.z); mark(o, `back${side}1`, p1.x, p1.y, p1.z);
      }
      const y0 = (WH.y0 + WH.y1) / 2 + 0.25; // the wheelhouse's front ports
      mark(o, 'brass0', WH.x + WH.rx, y0 - 0.2, -0.4); mark(o, 'brass1', WH.x + WH.rx, y0 + 0.2, 0.4);
      mark(o, 'bow', X_RAM, 0, 0); mark(o, 'stern', X_STERN, 0, 0); mark(o, 'lantern', LANTERN.x, LANTERN.y0 + 0.5, 0);
      return o;
    },
    dispose() { steel.geometry.dispose(); brass.geometry.dispose(); lens.geometry.dispose(); steelMat.dispose(); brassMat.dispose(); lensMat.dispose(); if (map) map.dispose(); },
  };
}
