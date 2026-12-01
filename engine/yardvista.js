// The yard round (the owner, 2026-11-30 07:12 PST: "from the yard, I can't tell I am looking at a dock"; his screenshot
// shows teal fog and a flat grey rectangle through the gap). The rectangle was breach.js's old harbour backdrop: an
// unlit 14 x 10 m plane in fog grey 18 m past the stack (with three box masts and three amber spheres). This replaces it
// with the harbour itself, seen from the yard inside the yard's own fog (FogExp2 0.032):
//   - the quay's edge 1.4 m past the wall's outer face, its granite coping, and the sea 10 ft (3.05 m) under it
//     (dockmap.js SEA_Y), the yard's concrete now ending at that edge (world.js);
//   - the Pequod broadside beyond it, her far version (pequod.js farShipGeometry: the same hull, the three masts with
//     their yards and her canvas hung to dry), her main mast in line with the gap and her fore and mizzen over the fences;
//   - a timber jetty under her gangplank's foot, two iron bollards and a wharf lamp at the edge (its glass unlit and
//     emissive only, a soft halo sprite, no light), and a weathered board, NEW BEDFORD WHARF;
//   - far rooflines of the town's warehouses north-east and south-east, and the lighthouse's lit head in line past her
//     bow: painted silhouettes the fog has already taken a fixed share of (fog off, colour pre-mixed), so they hold at
//     the distance a real roofline in that fog would still read;
//   - three gulls wheeling slowly over her (one instanced draw, about 7 s a lap: readable, never darting).
// It is always there and never swaps (no far/near, no fade), so nothing pops from the yard to the breach; the hand-over
// to the quay is the passage's own cover. No light is added: every lit-looking thing is an unlit colour.
//
// The dock back-view round (the owner, 2026-11-30 21:40 PST: from the quay behind her stern "you should be able to look
// back into the yard for continuity"): the two rooms now share one placement (logic/yardframe.js), and this view is drawn
// from it. The yard lies south of the quay across an 8 m basin, its east wall facing north onto the water, the breach due
// south of her stern. So she is seen stern-on, 28.4 m out from the gap's line, bow away, her three masts in line through
// the gap; between, the quay's south face and its guard rail (quaySouthParts: the very parts dockvista.js draws on the
// quay), the quay's paving, the Spouter-Inn's block to the left and two of the quay's lamps. The jetty is gone (her
// gangplank's foot is on the far side of the quay). The lighthouse and the steeple stand where the dock draws them, the
// town's stores round the harbour where neither room's walk reaches (yardframe.js TOWN).

import * as THREE from 'three';
import { SEA_Y } from '../logic/dockmap.js';
import { dockGroupInYard, dockToYard, DOCK_MARKS, TOWN, STERN, QUAY_SOUTH_Z } from '../logic/yardframe.js';

/**
 * The vista's places in the yard's own metres (x east, z south). gapX: the stack's middle (22.6).
 * The dock back-view round: the harbour's places now come from the one frame both rooms share (logic/yardframe.js): the
 * yard lies south of the quay across a basin, its east wall facing north onto the water, and the breach due south of
 * the Pequod's stern. She is seen stern-on, 28.4 m out from the gap's line, her bow away; the quay's south face, its
 * rail and its lamps between; the lighthouse and the steeple where the dock draws them. `dock` is the pose that sets a
 * dock-space group into the yard (the ship, the quay seen across the water, the marks and the town).
 */
export function vistaPlan(gapX) {
  const edge = gapX + 2.0; // the quay's edge: 1.4 m past the wall's outer face (24.6)
  const dock = dockGroupInYard();
  return Object.freeze({
    edge,
    sea: SEA_Y,
    dock,
    ship: dock, // her space is the dock's own (pequod.js farShipGeometry)
    shipThin: 0.35, // her own share: her masts and canvas stand 55 to 90 m out over the gap and the fences, and must still read as a ship's
    stern: Object.freeze(dockToYard(STERN.x, STERN.z)), // (51, 0): straight out of the gap
    thin: 0.5, // the share of the yard's fog depth her, the sea's and the quay's colour takes (thinFog): stern-on she stands 28 m further out than her broadside did, so her masts over the gap and the fences read at 60 m as a real 30 m would (it was 0.75)
    // inside the debris' lane (WAYOUT.breach.lane 3 m), so the gap frames them: a bollard just left of the middle, the lamp
    // just right with the board hung under it; two more bollards down the edge outside the gap
    bollards: Object.freeze([[edge - 0.45, -1.05], [edge - 0.45, 6.5], [edge - 0.45, -7.0]]),
    lamp: Object.freeze({ x: edge - 0.5, z: 0.55, h: 3.4 }),
    sign: Object.freeze({ x: edge - 0.62, z: 0.55, w: 1.5, y0: 2.05, y1: 2.45 }), // hung on the lamp post, facing the yard
    quayLamps: Object.freeze([Object.freeze({ x: 1.2, z: 10, h: 3.45, glass: 2.7, gx: 0 }), Object.freeze({ x: 6.2, z: 1.6, h: 3.85, glass: 3.4, gx: 5, gz: 1 })]), // dock metres (dockart.js LAMP_HEADS quay 3 and the stern's spot post)
    quaySouthZ: QUAY_SOUTH_Z,
    marks: DOCK_MARKS, town: TOWN, // dock metres
  });
}

/**
 * The yard's own quay edge as [geometry, colour] parts, yard metres: the coping, the face down to the water, the bollards,
 * the wharf lamp's post and frame, the sign's bracket and its board's back. Drawn by this file from the yard and by
 * dockvista.js from the dock, so the two are one edge.
 */
export function yardEdgeParts(V) {
  const stone = new THREE.Color(0x4a4d48); const iron = new THREE.Color(0x1c1e1f);
  const parts = [];
  parts.push([new THREE.BoxGeometry(0.6, 0.22, 120).translate(V.edge - 0.3, 0.11, 0), stone]); // the coping
  parts.push([new THREE.BoxGeometry(0.4, -V.sea + 0.6, 120).translate(V.edge - 0.2, (V.sea - 0.6) / 2, 0), new THREE.Color(0x2a2e2b)]); // the quay's face down into the water
  for (const [x, z] of V.bollards) {
    parts.push([new THREE.CylinderGeometry(0.16, 0.2, 0.55, 8).translate(x, 0.275, z), iron]);
    parts.push([new THREE.CylinderGeometry(0.24, 0.24, 0.08, 8).translate(x, 0.58, z), iron]);
  }
  const L = V.lamp;
  parts.push([new THREE.CylinderGeometry(0.06, 0.09, L.h, 6).translate(L.x, L.h / 2, L.z), iron]);
  parts.push([new THREE.ConeGeometry(0.26, 0.22, 4).rotateY(Math.PI / 4).translate(L.x, L.h + 0.5, L.z), iron]);
  parts.push([new THREE.BoxGeometry(0.34, 0.04, 0.34).translate(L.x, L.h + 0.02, L.z), iron]);
  const S = V.sign;
  parts.push([new THREE.BoxGeometry(0.06, 0.06, S.w).translate(S.x + 0.02, S.y1 + 0.12, S.z), iron]); // the bracket it hangs from
  for (const dz of [-S.w / 2 + 0.12, S.w / 2 - 0.12]) parts.push([new THREE.BoxGeometry(0.015, 0.12, 0.015).translate(S.x, S.y1 + 0.06, S.z + dz), iron]);
  parts.push([new THREE.BoxGeometry(0.03, S.y1 - S.y0, S.w).translate(S.x + 0.02, (S.y0 + S.y1) / 2, S.z), new THREE.Color(0x2e271f)]); // the board's back (its painted face is the sign texture)
  return parts;
}

/**
 * The quay's south side as [geometry, colour] parts, DOCK metres: its timber face from the edge down into the basin with
 * two walers and fender piles, and the timber guard rail along the logic's own edge box (dockmap.js dockEdges: x -16.4 to
 * 16.4, z 18 to 18.4, 1.1 m high; the rail is drawn inside it, so what is drawn is what stops the warden). Drawn by
 * dockvista.js on the quay and by this file across the water.
 */
export function quaySouthParts({ phone = false } = {}) {
  const timber = new THREE.Color(0x3a2e22); const tar = new THREE.Color(0x221a13); const wet = new THREE.Color(0x1a1714);
  const z1 = QUAY_SOUTH_Z; const x0 = -16.4; const x1 = 16.4; const foot = SEA_Y - 0.55;
  const parts = [];
  parts.push([new THREE.BoxGeometry(x1 - x0, -foot, 0.2).translate((x0 + x1) / 2, foot / 2, z1 - 0.1), timber]); // the face
  parts.push([new THREE.BoxGeometry(x1 - x0, 1.2, 0.04).translate((x0 + x1) / 2, SEA_Y + 0.3, z1 + 0.02), wet]); // the weed line: wet and dark from the swell up
  for (const y of [-0.95, -2.25]) parts.push([new THREE.BoxGeometry(x1 - x0, 0.22, 0.09).translate((x0 + x1) / 2, y, z1 + 0.045), tar]); // two walers, proud of the face
  for (let x = x0 + 2.4; x < x1 - 1; x += phone ? 6.4 : 4.8) parts.push([new THREE.CylinderGeometry(0.15, 0.18, 0.35 - foot, 5).translate(x, (0.35 + foot) / 2, z1 + 0.27), tar]); // fender piles, their heads a little over the edge
  // the guard rail: square posts and two rails, inside the edge box
  const step = 2.4; const n = Math.round((x1 - x0) / step);
  for (let i = 0; i <= n; i++) parts.push([new THREE.BoxGeometry(0.16, 1.1, 0.16).translate(x0 + 0.1 + i * ((x1 - x0 - 0.2) / n), 0.55, 18.2), timber]);
  parts.push([new THREE.BoxGeometry(x1 - x0, 0.1, 0.14).translate((x0 + x1) / 2, 1.05, 18.2), timber]); // the cap rail
  parts.push([new THREE.BoxGeometry(x1 - x0, 0.08, 0.06).translate((x0 + x1) / 2, 0.55, 18.27), timber]); // the mid rail
  parts.push([new THREE.BoxGeometry(x1 - x0, 0.2, 0.3).translate((x0 + x1) / 2, 0.1, 18.25), tar]); // the kerb (the bull rail) the posts stand in
  return parts;
}

const premix = (hex, fogHex, k) => new THREE.Color(hex).lerp(new THREE.Color(fogHex), k);

/**
 * The yard's own fog (FogExp2), taken over `k` of the depth: the far ship and the sea are drawn as if k times as far, so
 * the masts and the canvas still read at the yard's east edge (a still holds them inside the fog band, never out of it).
 */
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
  mat.customProgramCacheKey = () => `yardvista-thin-${kk}`;
  return mat;
}

function signTexture() {
  if (typeof document === 'undefined') return null;
  const c = document.createElement('canvas'); c.width = 512; c.height = 112;
  const g = c.getContext('2d');
  g.fillStyle = '#3a3128'; g.fillRect(0, 0, 512, 112);
  for (let i = 0; i < 5; i++) { g.fillStyle = i % 2 ? 'rgba(0,0,0,0.12)' : 'rgba(255,240,210,0.05)'; g.fillRect(0, i * 22 + 3, 512, 2); } // board seams
  for (let i = 0; i < 40; i++) { g.fillStyle = 'rgba(20,16,12,0.18)'; g.fillRect((i * 97) % 512, 0, 2 + (i % 3), 112); } // weather streaks
  g.fillStyle = '#cdbf9e'; g.font = 'bold 54px Georgia, "Times New Roman", serif'; g.textAlign = 'center'; g.textBaseline = 'middle';
  g.fillText('NEW BEDFORD WHARF', 256, 60);
  g.globalCompositeOperation = 'destination-out'; // the paint worn off in places
  for (let i = 0; i < 160; i++) { g.fillStyle = `rgba(0,0,0,${0.25 + ((i * 37) % 50) / 100})`; g.fillRect((i * 131) % 512, (i * 53) % 112, 3 + (i % 5), 2); }
  g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#3a3128'; g.fillRect(0, 0, 512, 112);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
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

/** An M-winged gull, 1.4 m across, as plain triangles (pale, dark tips). */
function gullGeometry() {
  const P = [0, 0, 0.3, 0.06, 0, 0, -0.06, 0, 0, 0, 0, -0.3, // body (two triangles)
    0.04, 0, 0.1, 0.36, 0.12, 0.08, 0.04, 0, -0.08, 0.36, 0.12, -0.02, // right arm
    0.36, 0.12, 0.08, 0.7, -0.02, -0.12, 0.36, 0.12, -0.02, // right hand
    -0.04, 0, 0.1, -0.36, 0.12, 0.08, -0.04, 0, -0.08, -0.36, 0.12, -0.02,
    -0.36, 0.12, 0.08, -0.7, -0.02, -0.12, -0.36, 0.12, -0.02];
  const idx = [0, 1, 3, 0, 3, 2, 4, 5, 7, 4, 7, 6, 8, 9, 10, 11, 13, 12, 11, 14, 13, 15, 17, 16];
  const pale = [0.82, 0.83, 0.8]; const tip = [0.2, 0.2, 0.21];
  const col = []; for (let i = 0; i < P.length / 3; i++) col.push(...((i === 9 || i === 16) ? tip : pale));
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  return g;
}

/**
 * Builds the vista under `yard` (the yard's group). `gapX`: the stack's middle. `fogHex`: the yard's fog colour.
 * Returns { update(dt), probe(), dispose() }. The ship arrives with pequod.js (already loaded at boot by the dock).
 */
export function buildYardVista(yard, gapX, { fogHex = 0x16343a, phone = false } = {}) {
  const V = vistaPlan(gapX);
  const group = new THREE.Group(); group.name = 'yard:vista'; yard.add(group);
  const own = []; const mats = [];
  const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; own.push(geo); group.add(m); return m; };
  const merge = (list) => { // plain merge (position, normal, colour) of non-indexed or indexed geometries with a colour each
    const pos = []; const nor = []; const col = [];
    for (const [g, c] of list) {
      const n = g.index ? g.toNonIndexed() : g; n.computeVertexNormals();
      const p = n.attributes.position; const q = n.attributes.normal;
      for (let i = 0; i < p.count; i++) { pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(q.getX(i), q.getY(i), q.getZ(i)); col.push(c.r, c.g, c.b); }
      if (n !== g) n.dispose(); g.dispose();
    }
    const out = new THREE.BufferGeometry();
    out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); out.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    return out;
  };

  // ---- the sea, 10 ft down, and the quay's edge -------------------------------------------------------------------
  const seaMat = thinFog(new THREE.MeshStandardMaterial({ color: 0x0a1618, roughness: 0.22, metalness: 0.25 }), V.thin); mats.push(seaMat);
  const sea = add(new THREE.PlaneGeometry(140, 200).rotateX(-Math.PI / 2).translate(V.edge + 70, V.sea, 0), seaMat, 'yard:vista-sea');
  sea.renderOrder = -1;
  const kitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.1 }); mats.push(kitMat);
  add(merge(yardEdgeParts(V)), kitMat, 'yard:vista-quay');
  const L = V.lamp; const S = V.sign;

  // ---- the dock across the basin (the dock back-view round): one dock-space group, posed by the shared frame -------
  // Her far version, the quay's south face and rail (the same parts the quay itself draws: quaySouthParts), the quay's
  // paving as a slab, the Spouter-Inn's block, and the two lamps on the quay a warden passes behind her stern.
  const dockside = new THREE.Group(); dockside.name = 'yard:vista-dock'; dockside.position.set(V.dock.x, 0, V.dock.z); dockside.rotation.y = V.dock.yaw; group.add(dockside);
  const addTo = (parent, geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; own.push(geo); parent.add(m); return m; };
  const quayMat = thinFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0.05 }), V.thin); mats.push(quayMat);
  { const iron = new THREE.Color(0x1c1e1f); const cobble = new THREE.Color(0x3c3a35); const brick = new THREE.Color(0x4a3026); const slate = new THREE.Color(0x24282a);
    const q = quaySouthParts({ phone });
    q.push([new THREE.BoxGeometry(32.4, 0.3, 20.4).translate(0, -0.15, 8.2), cobble]); // the quay's paving, x -16.2 to 16.2, z -2 to 18.4
    q.push([new THREE.BoxGeometry(0.4, -SEA_Y + 0.6, 20.4).translate(16.2, (SEA_Y - 0.6) / 2, 8.2), new THREE.Color(0x3a2e22)]); // its east face
    // the Spouter-Inn (dockart.js INN: x -28.4 to -16, z -6.4 to 8, eaves 6.2, ridge 8.6 along x at z 0.8): its block and its roof
    q.push([new THREE.BoxGeometry(12.4, 6.2, 14.4).translate(-22.2, 3.1, 0.8), brick]);
    const roof = new THREE.ExtrudeGeometry(new THREE.Shape([new THREE.Vector2(-7.45, 0), new THREE.Vector2(7.45, 0), new THREE.Vector2(0.25, 2.4)]), { depth: 12.6, bevelEnabled: false });
    roof.rotateY(Math.PI / 2); roof.translate(-28.5, 6.2, 0.55); q.push([roof, slate]);
    for (const lp of V.quayLamps) { q.push([new THREE.CylinderGeometry(0.06, 0.09, lp.h, 6).translate(lp.x, lp.h / 2, lp.z), iron]); q.push([new THREE.BoxGeometry(Math.abs(lp.x - (lp.gx || 0)) + 0.1, 0.05, 0.05).translate(((lp.gx || 0) + lp.x) / 2, lp.h - 0.05, lp.gz !== undefined ? lp.gz : lp.z), iron]); }
    addTo(dockside, merge(q), quayMat, 'yard:vista-dockside'); }

  const glassMat = new THREE.MeshBasicMaterial({ color: 0xf0b860 }); mats.push(glassMat); // emissive only: no light
  { const glass = [new THREE.BoxGeometry(0.28, 0.42, 0.28).translate(L.x, L.h + 0.25, L.z)];
    add(merge(glass.map((g) => [g, new THREE.Color(1, 1, 1)])), glassMat, 'yard:vista-lamp');
    addTo(dockside, merge(V.quayLamps.map((lp) => [new THREE.BoxGeometry(0.3, 0.42, 0.3).translate(lp.gx || 0, lp.glass, lp.gz !== undefined ? lp.gz : lp.z), new THREE.Color(1, 1, 1)])), glassMat, 'yard:vista-dock-lamps'); }
  const halo = haloTexture();
  if (halo) {
    const hm = new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }); mats.push(hm);
    const sp = new THREE.Sprite(hm); sp.scale.set(1.5, 1.5, 1); sp.position.set(L.x, L.h + 0.25, L.z); sp.name = 'yard:vista-halo'; group.add(sp);
    for (const lp of V.quayLamps) { const s2 = new THREE.Sprite(hm); s2.scale.set(1.6, 1.6, 1); s2.position.set(lp.gx || 0, lp.glass, lp.gz !== undefined ? lp.gz : lp.z); s2.name = 'yard:vista-dock-halo'; dockside.add(s2); }
  }
  const signMap = signTexture();
  if (signMap) {
    const sm = new THREE.MeshStandardMaterial({ map: signMap, roughness: 0.9 }); mats.push(sm);
    const board = add(new THREE.PlaneGeometry(S.w, S.y1 - S.y0), sm, 'yard:vista-sign');
    board.rotation.y = -Math.PI / 2; board.position.set(S.x, (S.y0 + S.y1) / 2, S.z);
  }

  // ---- far rooflines, the lighthouse and the steeple: painted silhouettes, the fog's share fixed in their colour -----
  // Dock metres (yardframe.js TOWN, DOCK_MARKS): the lighthouse and the steeple stand where the dock draws them.
  const roofs = [];
  const gable = (x, z, w, d, h, ridge, rot) => { // a warehouse: a box and a pitched roof, its ridge along its length
    const body = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
    const shape = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, ridge)]);
    const roof = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }).translate(0, h, -d / 2);
    for (const g of [body, roof]) { g.rotateY(rot); g.translate(x, 0, z); }
    roofs.push(body, roof);
  };
  for (const [x, z, w, d, h, r, rot] of V.town) gable(x, z, w, d, h, r, rot);
  roofs.push(new THREE.BoxGeometry(0.8, 3, 0.8).translate(-53, 14.5, 4), new THREE.BoxGeometry(0.8, 3, 0.8).translate(47, 14.5, 11)); // a chimney or two for the line's ragged top
  const st = V.marks.steeple; const spire = new THREE.ConeGeometry(1.15, 5.2, 4, 1, true); spire.rotateY(Math.PI / 4);
  roofs.push(new THREE.BoxGeometry(3, 12.2, 3).translate(st.x, 6.1, st.z), new THREE.BoxGeometry(2.1, 2.2, 2.1).translate(st.x, 13.3, st.z), spire.translate(st.x, 17, st.z)); // the meeting-house steeple
  const roofMat = new THREE.MeshBasicMaterial({ color: premix(0x0d1517, fogHex, 0.55), fog: false }); mats.push(roofMat);
  addTo(dockside, merge(roofs.map((g) => [g, new THREE.Color(1, 1, 1)])), roofMat, 'yard:vista-rooflines');
  const H = V.marks.lighthouse;
  const towerMat = new THREE.MeshBasicMaterial({ color: premix(0xc8c2b0, fogHex, 0.9), fog: false }); mats.push(towerMat);
  addTo(dockside, new THREE.CylinderGeometry(0.96, 1.6, H.head - 0.6, 8, 1, true).translate(H.x, (H.head - 0.6) / 2, H.z), towerMat, 'yard:vista-lighthouse');
  const headMat = new THREE.MeshBasicMaterial({ color: premix(0xe8b060, fogHex, 0.25), fog: false }); mats.push(headMat); // the lit head: an unlit colour, no light
  addTo(dockside, new THREE.CylinderGeometry(0.72, 0.72, 1.3, 8).translate(H.x, H.head, H.z), headMat, 'yard:vista-lighthouse-head');

  // ---- the ship: her far version, in the dock's own space -----------------------------------------------------------
  const ship = dockside;
  const shipMat = thinFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), V.shipThin); mats.push(shipMat);
  let shipTris = 0;
  import('./pequod.js').then((mod) => {
    if (!mod.farShipGeometry) return;
    const geo = mod.farShipGeometry(phone); own.push(geo);
    shipTris = geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3;
    const m = new THREE.Mesh(geo, shipMat); m.name = 'yard:vista-pequod'; ship.add(m);
  }).catch((err) => console.warn('the yard\'s view of the Pequod is not drawn:', err && err.message));

  // ---- the gulls: three, wheeling slowly over her ------------------------------------------------------------------
  const gullMat = new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.DoubleSide }); mats.push(gullMat);
  const gullGeo = gullGeometry(); own.push(gullGeo);
  const gulls = new THREE.InstancedMesh(gullGeo, gullMat, 3); gulls.name = 'yard:vista-gulls'; gulls.frustumCulled = false; group.add(gulls);
  const flight = [[9, -12, 15, 9, 7.5, 0, 1], [13, -24, 18, 12, 9.5, 2.1, -1], [6, 23, 9, 6, 6.5, 4.0, 1]] // dock metres: over her, over her waist, and over the basin
    .map(([x, z, ...rest]) => { const p = dockToYard(x, z); return [p.x, p.z, ...rest]; }); // centre x, z (yard), height, radius, seconds a lap, phase, direction
  const o3 = new THREE.Object3D(); let clock = 0;
  function poseGulls() {
    flight.forEach(([cx, cz, y, r, lap, ph, dir], i) => {
      const a = ph + dir * (2 * Math.PI * clock) / lap;
      o3.position.set(cx + r * Math.cos(a), y + 0.6 * Math.sin(a * 2 + i), cz + r * Math.sin(a));
      o3.rotation.set(0, -a + (dir > 0 ? Math.PI : 0), dir * 0.35, 'YXZ'); // heading along the circle, banked into it
      o3.updateMatrix(); gulls.setMatrixAt(i, o3.matrix);
    });
    gulls.instanceMatrix.needsUpdate = true;
  }
  poseGulls();

  return {
    group,
    update(dt) { clock += Math.max(0, Math.min(0.1, dt || 0)); poseGulls(); },
    probe() {
      let tris = 0; let draws = 0;
      group.traverse((o) => { if (o.isMesh || o.isSprite) { draws++; const g = o.geometry; if (g) tris += (g.index ? g.index.count : g.attributes.position.count) / 3 * (o.isInstancedMesh ? o.count : 1); } });
      return { tris: Math.round(tris), draws, shipTris, edge: V.edge };
    },
    dispose() { for (const g of own) g.dispose(); for (const m of mats) { if (m.map) m.map.dispose(); m.dispose(); } },
  };
}
