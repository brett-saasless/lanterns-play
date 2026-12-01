// The dock back-view round (the owner, 2026-11-30 21:40 PST: "the back of the dock, directly across from the boat's stern,
// you should be able to look back into the yard for continuity"). Until now the quay ended at its south edge box
// (dockmap.js dockEdges, z 18 to 18.4: solid, never drawn) and past it lay the open sea in fog. This draws, south of the
// quay, the salvage yard the warden came from, placed by the one frame both rooms share (logic/yardframe.js): across an
// 8 m basin, its east wall facing north onto the water, the blown breach due south of the Pequod's stern. yardvista.js
// draws the same world the other way, from the same frame, so the gap seen from her stern and her stern seen from the gap
// lie on one line (tests/yardframe.test.js).
//
// What is drawn, in the yard's own metres under one group posed by the frame (yardGroupOnDock), so every number is the
// yard's own (config.js boxes, breachDebris; world.js quayEdge; breach.js's tumble):
//   - near, real geometry, lit by the dock's own lights (no light added): the yard's quay edge with its coping, face and
//     bollards, the wharf lamp (its glass unlit amber, a halo sprite) and the back of the NEW BEDFORD WHARF board
//     (yardvista.js yardEdgeParts: the same parts the yard draws); the east wall either side of the gap in the yard's own
//     riveted hull plate under its rust cap; and the breach's heap at rest, piece for piece where breach.js lays it
//     (dockart.js tumblePlan, the same seed and the tier's own count);
//   - beyond the gap, the yard itself in its own colour: the concrete floor, the north, south and west fences, the
//     stencilled crates with their rust bands, the winch and the beached rib, the gantry cranes and the wreck, as painted
//     silhouettes, their colour pre-mixed toward the yard's teal fog by their depth into the yard, the dock's fog thinned
//     on them (the yard round's own thinFog) so they still read at 30 to 60 m; and a soft teal haze standing in the yard,
//     its light seen through the gap and over the fences;
//   - in the dock's own metres: the quay's south face down into the basin, and a timber guard rail on the edge box itself
//     (yardvista.js quaySouthParts), so the invisible edge that keeps the warden on the quay is now seen. The rail is the
//     bound: no collider is added or moved, the logic's edge box (aabb, solidkit.js) already stops him at z 18.
// Always there, never swapped (no far/near, no fade), so nothing pops as he turns on the quay; the hand-over from the yard
// is the passage's own cover. Hidden in the tavern, the cabin and under the pier (none can see it); each mesh is otherwise
// left out of the frame by its own bounds.

import * as THREE from 'three';
import { CONFIG } from '../logic/config.js';
import { YARD_FRAME, GAP_X, YARD_EDGE_X, yardGroupOnDock } from '../logic/yardframe.js';
import { vistaPlan, yardEdgeParts, quaySouthParts } from './yardvista.js';
import { tumblePlan } from './dockart.js';

const SEED = 20261124; // breach.js's own: the same seed cuts the same heap
const YARD_TEAL = 0x16343a; // world.js PALETTE.teal: the yard's fog and sky
const YARD_FOG = 0.032; // world.js yardFog density
const THIN = 0.4; // the share of the dock's fog depth the yard beyond the wall takes (as yardvista.js thins hers)

/** The yard's fog over `d` metres (FogExp2), the share a colour at that depth into the yard has gone to teal. */
const yardFogAt = (d) => 1 - Math.exp(-(YARD_FOG * d) * (YARD_FOG * d));
const premix = (hex, k) => new THREE.Color(hex).lerp(new THREE.Color(YARD_TEAL), Math.max(0, Math.min(1, k)));

/** The dock's own fog taken over `k` of the depth (the yard round's thinFog, keyed for this file). */
function thinFog(mat, k) {
  const kk = Number(k).toFixed(3);
  mat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <fog_fragment>', `#ifdef USE_FOG
  float thinD = vFogDepth * ${kk};
  #ifdef FOG_EXP2
    float fogFactor = 1.0 - exp( - fogDensity * fogDensity * thinD * thinD );
  #else
    float fogFactor = smoothstep( fogNear, fogFar, thinD );
  #endif
  gl_FragColor.rgb = mix( gl_FragColor.rgb, fogColor, fogFactor );
#endif`);
  };
  mat.customProgramCacheKey = () => `dockvista-thin-${kk}`;
  mat.userData.fogNoise = 'own'; // distance.js fogNoiseUnder leaves it be: its fog is this file's
  return mat;
}

/** The plan as plain numbers (the test and the report read it): the frame's pose and what stands where, yard metres. */
export function backviewPlan() {
  const V = vistaPlan(GAP_X);
  const half = CONFIG.arena.half;
  const walls = CONFIG.boxes.filter((b) => b.kind === 'wall');
  const props = CONFIG.boxes.filter((b) => b.kind === 'crate' || b.kind === 'winch' || b.kind === 'rib');
  return { V, half, walls, props, pose: yardGroupOnDock(), gapX: GAP_X, edge: YARD_EDGE_X, breach: YARD_FRAME.breach };
}

/** A seeded riveted hull-plate texture (world.js hullTexture's look, without Math.random: the same every load). */
function plateTexture() {
  if (typeof document === 'undefined') return null;
  const s = 128; const c = document.createElement('canvas'); c.width = c.height = s; const g = c.getContext('2d');
  let seed = 7; const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
  g.fillStyle = '#5b3420'; g.fillRect(0, 0, s, s);
  for (let i = 0; i < 45; i++) { g.fillStyle = rnd() < 0.5 ? 'rgba(138,75,42,0.45)' : 'rgba(30,18,12,0.35)'; g.fillRect(rnd() * s, rnd() * s * 0.3, 1 + rnd() * 2, s * (0.3 + rnd() * 0.7)); }
  g.fillStyle = 'rgba(15,10,8,0.8)'; g.fillRect(0, 0, s, 2); g.fillRect(0, 0, 2, s); // the plate's seams
  g.fillStyle = '#2a1c14'; for (let x = 6; x < s; x += 11) { g.fillRect(x, 4, 2, 2); g.fillRect(x, s - 6, 2, 2); } // rivet rows
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** world.js boxUV: UVs scaled per face so the plate keeps one size on every wall (unit metres a tile). */
function boxUV(geo, w, h, d, unit) {
  const uv = geo.attributes.uv; const faces = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let i = 0; i < 4; i++) { const k = f * 4 + i; uv.setXY(k, uv.getX(k) * faces[f][0] / unit, uv.getY(k) * faces[f][1] / unit); }
  return geo;
}

/** A plain merge of [geometry, colour] parts into one position, normal, colour (and uv, when every part has one) geometry. */
function merge(list, withUV = false) {
  const pos = []; const nor = []; const col = []; const uvs = [];
  for (const [g, c] of list) {
    const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals();
    const p = n.attributes.position; const q = n.attributes.normal; const u = n.attributes.uv;
    for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); col.push(c.r, c.g, c.b); if (withUV) uvs.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0); }
    if (n !== g) n.dispose(); g.dispose();
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  if (withUV) out.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  out.computeBoundingSphere();
  return out;
}

function hazeTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64; const g = c.getContext('2d');
  const img = g.createImageData(64, 64);
  for (let y = 0; y < 64; y++) for (let x = 0; x < 64; x++) {
    const u = (x + 0.5) / 64 - 0.5; const v = (y + 0.5) / 64; // v 0 at the top
    const side = Math.max(0, 1 - Math.pow(Math.abs(u) * 2, 3)); const t = Math.min(1, v / 0.7); const up = t * t * (3 - 2 * t); // clear at its head (15 m up), the yard's whole air from 4 m down
    const a = side * up; const k = (y * 64 + x) * 4;
    img.data[k] = 0x1d; img.data[k + 1] = 0x44; img.data[k + 2] = 0x4a; img.data[k + 3] = Math.round(255 * a);
  }
  g.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function haloTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,200,120,0.9)'); r.addColorStop(0.35, 'rgba(232,160,64,0.35)'); r.addColorStop(1, 'rgba(232,160,64,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/**
 * Builds the yard seen from the quay under `parent` (the dock's group). `tier`: the dock's tier (its tumblePieces cuts the
 * heap as breach.js does). Returns { group, update(sim, zone), probe(), dispose() }.
 */
export function buildDockVista(parent, tier, { phone = false } = {}) {
  const P = backviewPlan(); const V = P.V; const half = P.half;
  const root = new THREE.Group(); root.name = 'dock:backview'; parent.add(root);
  const yard = new THREE.Group(); yard.name = 'dock:backview-yard'; yard.position.set(P.pose.x, 0, P.pose.z); yard.rotation.y = P.pose.yaw; root.add(yard);
  const own = []; const mats = [];
  const add = (to, geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; own.push(geo); to.add(m); return m; };

  // ---- the quay's own south side, dock metres: the face into the basin and the guard rail on the edge box -------------
  const quayMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05 }); mats.push(quayMat);
  add(root, merge(quaySouthParts({ phone })), quayMat, 'dock:backview-quay-rail');

  // ---- near: the yard's quay edge, its lamp, the east wall and its cap, the floor ------------------------------------
  const kit = yardEdgeParts(V);
  const rust = new THREE.Color(0x8a4b2a); const concrete = premix(0x27302f, 0.15);
  for (const b of P.walls) kit.push([new THREE.BoxGeometry(b.w + 0.2, 0.25, b.d + 0.2).translate(b.x, b.h + 0.12, b.z), rust]); // world.js's rust caps
  const groundW = YARD_EDGE_X + 2 * half; // world.js: x -2 half to the quay's edge, z -2 half to 2 half
  kit.push([new THREE.PlaneGeometry(groundW, 4 * half).rotateX(-Math.PI / 2).translate((YARD_EDGE_X - 2 * half) / 2, 0, 0), concrete]);
  const kitMat = thinFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.1 }), 0.85); mats.push(kitMat);
  add(yard, merge(kit), kitMat, 'dock:backview-edge');

  // the walls in the yard's own riveted plate (world.js hullMat), lit the yard's way: a teal cast in their colour
  const plate = plateTexture();
  const wallMat = thinFog(new THREE.MeshStandardMaterial({ map: plate, emissiveMap: plate, emissive: 0xc8b8a8, emissiveIntensity: 0.42, roughness: 0.75, metalness: 0.35 }), THIN); mats.push(wallMat);
  const wallParts = P.walls.map((b) => [boxUV(new THREE.BoxGeometry(b.w, b.h, b.d), b.w, b.h, b.d, 3).translate(b.x, b.h / 2, b.z), new THREE.Color(1, 1, 1)]);
  add(yard, merge(wallParts, true), wallMat, 'dock:backview-walls');

  // ---- the breach's heap at rest, piece for piece where breach.js lays it ---------------------------------------------
  const footprints = CONFIG.breachDebris || [];
  const plan = tumblePlan((tier && tier.tumblePieces) || 12, footprints, SEED);
  const o3 = new THREE.Object3D();
  const heap = (list, geo, mat, name) => {
    const inst = new THREE.InstancedMesh(geo, mat, Math.max(1, list.length)); inst.count = list.length; inst.name = name; own.push(geo);
    list.forEach((p, i) => { o3.position.set(p.land.x, p.land.y, p.land.z); o3.rotation.set(p.land.rotX, p.land.rotY, p.land.rotZ); o3.scale.set(p.scale.x, p.scale.y, p.scale.z); o3.updateMatrix(); inst.setMatrixAt(i, o3.matrix); });
    inst.instanceMatrix.needsUpdate = true; inst.computeBoundingSphere(); yard.add(inst); return inst;
  };
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x5a4330, emissive: 0x1a2620, roughness: 0.9 }); // breach.js's own, with the teal cast the yard's fill gives it there mats.push(boxMat);
  const caskMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.85 }); mats.push(caskMat);
  heap(plan.boxes, new THREE.BoxGeometry(1, 1, 1), boxMat, 'dock:backview-heap');
  heap(plan.kegs, new THREE.CylinderGeometry(0.4, 0.4, 1, 10), caskMat, 'dock:backview-casks');

  // ---- beyond the gap: the yard in its own colour, painted ----------------------------------------------------------
  const far = [];
  const depth = (x) => Math.max(0, GAP_X - x); // metres into the yard from the gap's line
  const crateC = 0x3f5a56; const bandC = 0x8a4b2a; const winchC = 0x2f3d3b; const hullC = 0x5b3420;
  for (const b of P.props) {
    const k = yardFogAt(depth(b.x)) * 0.8;
    if (b.kind === 'crate') {
      far.push([new THREE.BoxGeometry(b.w, b.h, b.d).translate(b.x, b.h / 2, b.z), premix(crateC, k)]);
      far.push([new THREE.BoxGeometry(b.w + 0.03, b.h * 0.08, b.d + 0.03).translate(b.x, b.h * 0.88, b.z), premix(bandC, k)]); // the upper rust band (the lower one is below the haze from the quay)
    } else if (b.kind === 'winch') {
      far.push([new THREE.BoxGeometry(b.w, b.h, b.d).translate(b.x, b.h / 2, b.z), premix(winchC, k)]);
      far.push([new THREE.CylinderGeometry(0.9, 0.9, b.w * 0.8, 8).rotateZ(Math.PI / 2).translate(b.x, b.h + 0.6, b.z), premix(hullC, k)]); // its drum
    } else { // the beached rib: its plate and three frames rising over it
      far.push([new THREE.BoxGeometry(b.w, b.h, b.d).translate(b.x, b.h / 2, b.z), premix(hullC, k)]);
      for (let i = -1; i <= 1; i++) far.push([new THREE.TorusGeometry(1.6, 0.14, 3, 6, Math.PI).rotateY(Math.PI / 2).translate(b.x, b.h - 0.6, b.z + i * 2.6), premix(hullC, k)]);
    }
  }
  // the gantry cranes and the wreck past the fences (world.js's silhouettes, its own dark teal), where world.js stands them
  const dark = new THREE.Color(0x0f2428);
  const gantry = (x, z, h, rot) => {
    const m = new THREE.Matrix4().makeRotationY(rot).setPosition(x, 0, z);
    for (const dx of [-3, 3]) far.push([new THREE.BoxGeometry(0.8, h, 0.8).translate(dx, h / 2, 0).applyMatrix4(m), dark]);
    far.push([new THREE.BoxGeometry(16, 1.2, 1.2).translate(2, h, 0).applyMatrix4(m), dark]);
  };
  gantry(-34, -30, 22, 0.4); gantry(14, -34, 18, -0.7); gantry(10, 36, 20, 2.2);
  far.push([new THREE.BoxGeometry(30, 9, 8).applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(0.05, 0.6, 0.12)).setPosition(-36, 3, 24)), dark]);
  const farMat = thinFog(new THREE.MeshBasicMaterial({ vertexColors: true }), THIN); mats.push(farMat);
  add(yard, merge(far), farMat, 'dock:backview-yard');

  // the yard's own air: a soft teal haze standing across it, 10 m in from the wall, seen through the gap and over the fences
  const hz = hazeTexture();
  if (hz) {
    const hm = new THREE.MeshBasicMaterial({ map: hz, transparent: true, depthWrite: false, fog: false, opacity: 0.9, side: THREE.DoubleSide }); mats.push(hm); // its own colour: the yard's air is not the dock's fog
    const haze = add(yard, new THREE.PlaneGeometry(2 * half + 6, 16).rotateY(Math.PI / 2).translate(GAP_X - 12, 7, 0), hm, 'dock:backview-haze');
    haze.renderOrder = 2;
  }

  // the wharf lamp's glass on the yard's edge (unlit amber, a halo: no light), straight across from her stern
  const L = V.lamp;
  const glassMat = new THREE.MeshBasicMaterial({ color: 0xf0b860 }); mats.push(glassMat);
  add(yard, new THREE.BoxGeometry(0.28, 0.42, 0.28).translate(L.x, L.h + 0.25, L.z), glassMat, 'dock:backview-lamp');
  const halo = haloTexture();
  if (halo) {
    const sm = new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }); mats.push(sm);
    const sp = new THREE.Sprite(sm); sp.scale.set(1.5, 1.5, 1); sp.position.set(L.x, L.h + 0.25, L.z); sp.name = 'dock:backview-halo'; yard.add(sp);
  }
  for (const m of mats) m.userData.fogNoise = m.userData.fogNoise || 'own';

  const HIDDEN = new Set(['tavern', 'cabin', 'underPier', 'under-pier']);
  return {
    group: root,
    update(sim, zone) { // in the inn only while its door is shut: through the open door the quay (and past it the yard's cranes) can be seen
      const d = sim && sim.waves && sim.waves.door; const shut = !d || !(d.angle > 0.02);
      root.visible = !(HIDDEN.has(zone || '') && (zone !== 'tavern' || shut));
    },
    probe() {
      let tris = 0; let draws = 0;
      root.traverse((o) => { if (o.isMesh || o.isSprite) { draws++; const g = o.geometry; if (g) tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } });
      return { tris: Math.round(tris), draws };
    },
    dispose() { for (const g of own) g.dispose(); for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); } },
  };
}
