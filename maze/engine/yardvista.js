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

import * as THREE from 'three';
import { SEA_Y } from '../logic/dockmap.js';

/** The vista's places in the yard's own metres (x east, z south). gapX: the stack's middle (22.6). */
export function vistaPlan(gapX) {
  const edge = gapX + 2.0; // the quay's edge: 1.4 m past the wall's outer face (24.6)
  return Object.freeze({
    edge,
    sea: SEA_Y,
    // her space's origin and heading: broadside, her stern quarter nearest (its near corner about 33.4 m east) and her bow
    // swung 18 degrees away, so her rail and sheer run off in perspective and a wedge of water opens off her bow; the main
    // mast (dock 9, -15) stands at about (43.3, 2), in line with the gap
    ship: Object.freeze({ x: gapX + 7.4, z: 13.4, yaw: -0.32 }),
    thin: 0.75, // the share of the yard's fog depth her and the sea's colour takes (thinFog): she reads at 43 m as a real 32 m would
    jetty: Object.freeze({ x0: edge, x1: gapX + 11.1, z0: 11.0, z1: 13.9 }), // under her gangplank's foot (dock 3, -2: yard 33.5, 12.5)
    // inside the debris' lane (WAYOUT.breach.lane 3 m), so the gap frames them: a bollard just left of the middle, the lamp
    // just right with the board hung under it; two more bollards down the edge outside the gap
    bollards: Object.freeze([[edge - 0.45, -1.05], [edge - 0.45, 6.5], [edge - 0.45, -7.0]]),
    lamp: Object.freeze({ x: edge - 0.5, z: 0.55, h: 3.4 }),
    sign: Object.freeze({ x: edge - 0.62, z: 0.55, w: 1.5, y0: 2.05, y1: 2.45 }), // hung on the lamp post, facing the yard
    lighthouse: Object.freeze({ x: gapX + 76, z: -30, h: 24 }), // far past her bow, peeping over the south fence
  });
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
  const stone = new THREE.Color(0x4a4d48); const iron = new THREE.Color(0x1c1e1f); const timber = new THREE.Color(0x3a2e22); const tar = new THREE.Color(0x1a1612);
  const parts = [];
  parts.push([new THREE.BoxGeometry(0.6, 0.22, 120).translate(V.edge - 0.3, 0.11, 0), stone]); // the coping
  parts.push([new THREE.BoxGeometry(0.4, -V.sea + 0.02, 120).translate(V.edge - 0.2, V.sea / 2, 0), new THREE.Color(0x2a2e2b)]); // the quay's face down to the water
  // the jetty under her gangplank: a plank deck on two rows of piles
  const J = V.jetty;
  parts.push([new THREE.BoxGeometry(J.x1 - J.x0, 0.16, J.z1 - J.z0).translate((J.x0 + J.x1) / 2, -0.08, (J.z0 + J.z1) / 2), timber]);
  for (let x = J.x0 + 1.2; x < J.x1; x += 2.2) for (const z of [J.z0 + 0.2, J.z1 - 0.2]) parts.push([new THREE.CylinderGeometry(0.14, 0.16, -V.sea + 0.4, 6).translate(x, V.sea / 2 + 0.2, z), tar]);
  // two iron bollards and two more down the edge
  for (const [x, z] of V.bollards) {
    parts.push([new THREE.CylinderGeometry(0.16, 0.2, 0.55, 8).translate(x, 0.275, z), iron]);
    parts.push([new THREE.CylinderGeometry(0.24, 0.24, 0.08, 8).translate(x, 0.58, z), iron]);
  }
  // the wharf lamp's post and its head's frame (the glass is its own unlit draw below)
  const L = V.lamp;
  parts.push([new THREE.CylinderGeometry(0.06, 0.09, L.h, 6).translate(L.x, L.h / 2, L.z), iron]);
  parts.push([new THREE.ConeGeometry(0.26, 0.22, 4).rotateY(Math.PI / 4).translate(L.x, L.h + 0.5, L.z), iron]);
  parts.push([new THREE.BoxGeometry(0.34, 0.04, 0.34).translate(L.x, L.h + 0.02, L.z), iron]);
  // the sign's two posts
  const S = V.sign;
  parts.push([new THREE.BoxGeometry(0.06, 0.06, S.w).translate(S.x + 0.02, S.y1 + 0.12, S.z), iron]); // the bracket it hangs from
  for (const dz of [-S.w / 2 + 0.12, S.w / 2 - 0.12]) parts.push([new THREE.BoxGeometry(0.015, 0.12, 0.015).translate(S.x, S.y1 + 0.06, S.z + dz), iron]);
  const kitMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0.1 }); mats.push(kitMat);
  add(merge(parts), kitMat, 'yard:vista-quay');

  const glassMat = new THREE.MeshBasicMaterial({ color: 0xf0b860 }); mats.push(glassMat); // emissive only: no light
  add(new THREE.BoxGeometry(0.28, 0.42, 0.28).translate(L.x, L.h + 0.25, L.z), glassMat, 'yard:vista-lamp');
  const halo = haloTexture();
  if (halo) {
    const hm = new THREE.SpriteMaterial({ map: halo, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0.55 }); mats.push(hm);
    const sp = new THREE.Sprite(hm); sp.scale.set(1.5, 1.5, 1); sp.position.set(L.x, L.h + 0.25, L.z); sp.name = 'yard:vista-halo'; group.add(sp);
  }
  const signMap = signTexture();
  if (signMap) {
    const sm = new THREE.MeshStandardMaterial({ map: signMap, roughness: 0.9 }); mats.push(sm);
    const board = add(new THREE.PlaneGeometry(S.w, S.y1 - S.y0), sm, 'yard:vista-sign');
    board.rotation.y = -Math.PI / 2; board.position.set(S.x, (S.y0 + S.y1) / 2, S.z);
  }

  // ---- far rooflines and the lighthouse: painted silhouettes, the fog's share fixed in their colour ---------------
  const roofs = [];
  const gable = (x, z, w, d, h, ridge, rot) => { // a warehouse: a box and a pitched roof, its ridge along its length
    const body = new THREE.BoxGeometry(w, h, d).translate(0, h / 2, 0);
    const shape = new THREE.Shape([new THREE.Vector2(-w / 2, 0), new THREE.Vector2(w / 2, 0), new THREE.Vector2(0, ridge)]);
    const roof = new THREE.ExtrudeGeometry(shape, { depth: d, bevelEnabled: false }).translate(0, h, -d / 2);
    for (const g of [body, roof]) { g.rotateY(rot); g.translate(x, 0, z); }
    roofs.push(body, roof);
  };
  // north-east and south-east of her, along the curve of the shore: a ragged line of three- and four-storey stores
  for (const [x, z, w, d, h, r] of [[46, -34, 9, 14, 10, 3.5], [56, -30, 8, 12, 12, 3], [64, -38, 10, 16, 9, 4], [38, -42, 8, 12, 11, 3.2],
    [44, 36, 9, 14, 11, 3.4], [54, 32, 8, 12, 9, 3.6], [62, 40, 10, 14, 12, 3], [36, 44, 7, 10, 10, 3]]) gable(x, z, w, d, h, r, 0.3 * Math.sign(z));
  // a chimney or two for the line's ragged top
  roofs.push(new THREE.BoxGeometry(0.8, 3, 0.8).translate(56, 14, -28), new THREE.BoxGeometry(0.8, 3, 0.8).translate(54, 13.5, 34));
  const roofMat = new THREE.MeshBasicMaterial({ color: premix(0x0d1517, fogHex, 0.55), fog: false }); mats.push(roofMat);
  const rg = merge(roofs.map((g) => [g, new THREE.Color(1, 1, 1)]));
  add(rg, roofMat, 'yard:vista-rooflines');
  const H = V.lighthouse;
  const towerMat = new THREE.MeshBasicMaterial({ color: premix(0xc8c2b0, fogHex, 0.9), fog: false }); mats.push(towerMat);
  add(new THREE.CylinderGeometry(0.8, 1.3, H.h, 8, 1, true).translate(H.x, H.h / 2, H.z), towerMat, 'yard:vista-lighthouse');
  const headMat = new THREE.MeshBasicMaterial({ color: premix(0xe8b060, fogHex, 0.25), fog: false }); mats.push(headMat); // the lit head: an unlit colour, no light
  add(new THREE.CylinderGeometry(0.6, 0.6, 1.1, 8).translate(H.x, H.h + 0.7, H.z), headMat, 'yard:vista-lighthouse-head');

  // ---- the ship: her far version, broadside ------------------------------------------------------------------------
  const ship = new THREE.Group(); ship.name = 'yard:vista-ship'; ship.position.set(V.ship.x, 0, V.ship.z); ship.rotation.y = V.ship.yaw; group.add(ship);
  const shipMat = thinFog(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), V.thin); mats.push(shipMat);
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
  const flight = [ // centre x, z, height, radius, seconds a lap, phase, direction
    [V.ship.x + 9, 0, 15, 9, 7.5, 0, 1], [V.ship.x + 12, -8, 18, 12, 9.5, 2.1, -1], [V.edge + 6, 6, 9, 6, 6.5, 4.0, 1]];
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
