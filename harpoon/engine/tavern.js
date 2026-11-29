// sea-2 R14 (02-design.md, Components, wave 3): the Spouter-Inn's inside. Ceiling and wainscot (one plank mesh), beams,
// benches, the bar and its backbar (timber), the whale-jaw arch behind the bar (bone), the central hearth (brick, a lit
// fire, an iron hood and flue), three hung lamps, the lay tickets (taken over from dock.js, one atlas, one draw), four
// seated sailors as TWO instanced draws (bodies, heads) on wall benches with no collider, and drifting smoke sheets.
// Motion: when the hush falls (sim.waves.hush reaches 0.5, which is the instant the warden is within 3 m of the bar's
// spike) each head starts turning to the warden after its own 0.10, 0.15, 0.20 or 0.25 s (all inside the 0.3 s limit),
// at no more than 120 degrees a second (dockart.js headTurnStep), and stays on him while he stays; when the murmur is
// half back (hush under 0.5, one second after he steps away) each head turns back to look at the hearth at the same
// rate. A head never turns more than 100 degrees from its body. Smoke sheets sway 1.5 m either side of home at 0.15,
// 0.20, 0.25 and 0.30 m/s at their fastest (two sheets on the phone tier); nothing else moves. Reduced flash: nothing
// here flashes. Draws: about 15 (desktop), 13 (phone).

import * as THREE from 'three';
import { merge, tint } from './sculpt.js';
import { PLACES, LAY_SPOTS, ZONES } from '../logic/dockmap.js';
import { ticketPlan, TAVERN, headTurnStep } from './dockart.js';
import { TILE, mergeGeo, slab, strand, tilePlane } from './engraving.js';

const D2R = Math.PI / 180;
const LAMP = 0x14110f; const TAR = 0x3b2a1e; const PAPER = 0xd9cfb8; const SKIN = 0xb98a64; const OIL_AMBER = 0xe8a040;
const PLATE_PAPER = 0xd9cfb8;

// the room, from dockmap.js (the walls' inner faces)
const TR = ZONES.find((z) => z.id === 'tavern').rects[0]; // x -28..-16, z -6..8
const WX0 = TR.minX; const WX1 = -16.4; const WZ0 = TR.minZ; const WZ1 = 7.6;
const CEIL = 3.2;
const HEARTH = { x: -24.2, z: -1 };

/** The three lay tickets as one shared atlas and one hand-built mesh of three quads (sea-2 R3, moved here from dock.js). */
function buildTickets(group, spots) {
  const plans = spots.map((s) => ticketPlan(s.key));
  const AW = 480; const AH = 260;
  let map = null;
  try {
    const c = document.createElement('canvas');
    c.width = AW; c.height = AH;
    const g = c.getContext('2d');
    g.fillStyle = '#d9cfb8'; // plate paper
    g.fillRect(0, 0, AW, AH);
    plans.forEach((p) => {
      const { x: ox, y: oy } = p.cell;
      g.strokeStyle = '#14110f'; g.fillStyle = '#14110f'; g.textAlign = 'center';
      for (const b of p.border) { g.lineWidth = b.line; g.strokeRect(ox + b.x, oy + b.y, b.w, b.h); } // the ruled double border
      g.font = `bold ${p.numeralPx}px Georgia, serif`;
      g.fillText(p.lines[0], ox + 80, oy + p.numeralBaseY);
      g.font = `${Math.round(p.numeralPx * 0.6)}px Georgia, serif`;
      g.fillText(p.lines[1], ox + 80, oy + p.numeralBaseY + p.numeralPx * 0.75);
      g.beginPath(); // one wavy stroke of script: no text, the house rule
      p.script.forEach((pt, i) => { if (i === 0) g.moveTo(ox + pt.x, oy + pt.y); else g.lineTo(ox + pt.x, oy + pt.y); });
      g.lineWidth = 1.5; g.stroke();
      g.save(); g.globalCompositeOperation = 'destination-out'; // the punched hole
      g.beginPath(); g.arc(ox + p.hole.x, oy + p.hole.y, p.hole.r, 0, Math.PI * 2); g.fill();
      g.restore();
    });
    map = new THREE.CanvasTexture(c);
    map.colorSpace = THREE.SRGBColorSpace;
  } catch (err) { console.warn('the tickets\' ink is not drawn:', err && err.message); }
  const pos = []; const uv = []; const idx = [];
  spots.forEach((spot, i) => {
    const p = plans[i];
    const hw = p.w / 2; const hh = p.h / 2;
    const a = (p.skewDeg * Math.PI) / 180;
    const ca = Math.cos(a); const sa = Math.sin(a);
    const base = i * 4;
    for (const [lx, ly, u, v] of [[-hw, -hh, 0, 0], [hw, -hh, 1, 0], [hw, hh, 1, 1], [-hw, hh, 0, 1]]) {
      pos.push(spot.x + lx * ca - ly * sa, 1.3 + lx * sa + ly * ca, spot.z - 0.03);
      uv.push((p.cell.x + u * p.cell.w) / AW, (p.cell.y + v * p.cell.h) / AH);
    }
    idx.push(base, base + 1, base + 2, base, base + 2, base + 3);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  const mat = new THREE.MeshStandardMaterial({ color: map ? 0xffffff : PLATE_PAPER, map, roughness: 0.6, side: THREE.DoubleSide, alphaTest: 0.5 });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.name = 'dock:tickets';
  group.add(mesh);
  return { mesh, dispose() { geo.dispose(); mat.dispose(); if (map) map.dispose(); } };
}

function piece(geo, hex, [x, y, z] = [0, 0, 0], [rx, ry, rz] = [0, 0, 0], [sx, sy, sz] = [1, 1, 1], vary = 0.08) {
  geo.scale(sx, sy, sz); geo.rotateX(rx); geo.rotateY(ry); geo.rotateZ(rz); geo.translate(x, y, z);
  return tint(geo, hex, vary, Math.round(x * 31 + y * 17 + z * 7));
}
const cyl = (r0, r1, h, n = 10) => new THREE.CylinderGeometry(r0, r1, h, n);
const sph = (r) => new THREE.SphereGeometry(r, 10, 8);
const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const NECK_Y = 1.3;

/** A seated sailor's body (one geometry for all four): faces -z, hips on a 0.46 m bench, a mug in the right hand. */
function sailorBody() {
  const P = [];
  P.push(piece(bx(0.4, 0.16, 0.42), 0x2a2018, [0, 0.54, 0]));
  for (const x of [-0.11, 0.11]) {
    P.push(piece(cyl(0.09, 0.075, 0.46), 0x2a2018, [x, 0.55, -0.25], [Math.PI / 2, 0, 0]));
    P.push(piece(cyl(0.075, 0.065, 0.46), 0x2a2018, [x, 0.27, -0.5]));
    P.push(piece(bx(0.12, 0.08, 0.26), LAMP, [x, 0.04, -0.6])); // boots
  }
  P.push(piece(cyl(0.2, 0.17, 0.6, 12), 0x5a544c, [0, 0.92, 0], [0, 0, 0], [1, 1, 0.82]));
  P.push(piece(bx(0.5, 0.08, 0.28), 0x5a544c, [0, 1.2, 0])); // the yoke
  P.push(piece(bx(0.44, 0.06, 0.28), LAMP, [0, 0.72, 0], [0, 0, 0], [1, 1, 0.9], 0)); // the belt, a cut line
  for (const s of [-1, 1]) {
    P.push(piece(cyl(0.05, 0.045, 0.34), 0x5a544c, [s * 0.27, 1.02, 0]));
    P.push(piece(cyl(0.045, 0.04, 0.3), 0x5a544c, [s * 0.25, 0.84, -0.17], [Math.PI / 2, 0, 0]));
    P.push(piece(sph(0.05), SKIN, [s * 0.25, 0.84, -0.34]));
  }
  P.push(piece(cyl(0.045, 0.04, 0.11), PAPER, [0.25, 0.92, -0.36])); // the mug
  P.push(piece(cyl(0.06, 0.065, 0.1), SKIN, [0, NECK_Y, 0])); // the neck
  P.push(piece(cyl(0.1, 0.14, 0.06), PAPER, [0, NECK_Y - 0.03, 0])); // the collar
  return merge(P);
}

/** A head, origin at the neck: knit cap, brow, nose, jaw, ears, a short beard, three cut lines (brow, nose, under-lip). */
function sailorHead() {
  const H = [];
  H.push(piece(sph(0.115), SKIN, [0, 0.14, 0], [0, 0, 0], [0.92, 1.08, 1]));
  H.push(piece(bx(0.04, 0.07, 0.07), SKIN, [0, 0.13, -0.125]));
  H.push(piece(bx(0.17, 0.03, 0.05), 0x8a5f3f, [0, 0.175, -0.095]));
  H.push(piece(bx(0.1, 0.05, 0.06), SKIN, [0, 0.055, -0.075]));
  for (const x of [-0.105, 0.105]) H.push(piece(sph(0.03), SKIN, [x, 0.135, 0.01], [0, 0, 0], [0.5, 1, 0.8]));
  H.push(piece(bx(0.15, 0.1, 0.08), 0x6a6054, [0, 0.03, -0.06]));
  H.push(piece(sph(0.125), LAMP, [0, 0.19, 0.01], [0, 0, 0], [1, 0.75, 1.05])); // the cap
  H.push(piece(sph(0.1), 0x5a544c, [0, 0.14, 0.05], [0, 0, 0], [1, 1, 0.85]));
  H.push(piece(bx(0.16, 0.012, 0.01), LAMP, [0, 0.16, -0.12], [0, 0, 0], [1, 1, 1], 0));
  H.push(piece(bx(0.012, 0.07, 0.01), LAMP, [0.022, 0.13, -0.163], [0, 0, 0], [1, 1, 1], 0));
  H.push(piece(bx(0.07, 0.01, 0.01), LAMP, [0, 0.07, -0.128], [0, 0, 0], [1, 1, 1], 0));
  return merge(H);
}

// the four seats: where the sailor sits, which way the body faces (yaw: forward is -z at 0), his size and tint
const SEATS = Object.freeze([
  { x: -26.0, z: -5.7, yaw: Math.PI, s: 1.0, c: 0.85, bench: [-27.0, -25.0, -5.95, -5.45] },
  { x: -22.6, z: -5.7, yaw: Math.PI, s: 1.04, c: 1.0, bench: [-23.6, -21.6, -5.95, -5.45] },
  { x: -27.7, z: 4.6, yaw: -Math.PI / 2, s: 0.97, c: 0.78, bench: [-27.95, -27.45, 3.6, 5.6] },
  { x: -24.0, z: 7.3, yaw: 0, s: 1.0, c: 0.92, bench: [-25.0, -23.0, 7.05, 7.55] },
]);
const yawTo = (dx, dz) => Math.atan2(-dx, -dz);
const wrap = (a) => ((a + Math.PI * 3) % (Math.PI * 2)) - Math.PI;
const clampDeg = (a) => Math.max(-TAVERN.clampDeg * D2R, Math.min(TAVERN.clampDeg * D2R, a));

function smokeTexture() {
  const c = document.createElement('canvas'); c.width = 128; c.height = 128;
  const g = c.getContext('2d');
  for (let i = 0; i < 26; i++) {
    const x = 64 + Math.sin(i * 12.9898) * 48; const y = 64 + Math.cos(i * 78.233) * 48; const r = 18 + ((i * 37) % 22);
    const grd = g.createRadialGradient(x, y, 0, x, y, r);
    grd.addColorStop(0, 'rgba(255,255,255,0.35)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = grd; g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildTavern(parent, cfg, tier, { mats = {} } = {}) {
  const phone = !!(tier && tier.name === 'phone');
  const flat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  const M = (k, c) => mats[k] || flat(c);
  const group = new THREE.Group(); group.name = 'dock:tavern';
  const own = [];
  const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.frustumCulled = false; group.add(m); own.push(geo); return m; };
  const S = PLACES.layTicketSpike;

  // plank: the ceiling, the wainscot and the bar's top
  const ceil = tilePlane(new THREE.PlaneGeometry(TR.maxX - TR.minX, TR.maxZ - TR.minZ), TR.maxX - TR.minX, TR.maxZ - TR.minZ, TILE.plank).rotateX(Math.PI / 2).translate((TR.minX + TR.maxX) / 2, CEIL, (TR.minZ + TR.maxZ) / 2);
  const wain = (x0, x1, z0, z1) => slab('plank', x0, x1, 0, 1.0, z0, z1);
  const plank = [
    ceil,
    wain(WX0, WX1, WZ0, WZ0 + 0.05), wain(WX0, WX1, WZ1 - 0.05, WZ1), wain(WX0, WX0 + 0.05, WZ0, WZ1),
    wain(WX1 - 0.05, WX1, WZ0, 0.5), wain(WX1 - 0.05, WX1, 3.5, WZ1), // the east wall's door left open
    slab('plank', S.x - 1.6, S.x + 1.6, 1.05, 1.1, S.z + 0.25, S.z + 1.0), // the bar's top, with an overhang
  ];
  add(mergeGeo(plank), M('plank', 0x5a4330), 'tavern:plank');

  // timber: beams, benches, the bar's body, the ticket arm, the backbar shelves, logs
  const T = [];
  for (let x = -27; x <= -17; x += 2) T.push(slab('timber', x - 0.12, x + 0.12, CEIL - 0.22, CEIL, WZ0, WZ1)); // cross beams
  for (const z of [-1, 4.5]) T.push(slab('timber', WX0, WX1, CEIL - 0.3, CEIL - 0.2, z - 0.15, z + 0.15)); // summer beams
  for (const s of SEATS) T.push(slab('timber', s.bench[0], s.bench[1], 0, 0.46, s.bench[2], s.bench[3]));
  T.push(slab('timber', S.x - 1.5, S.x + 1.5, 0, 1.05, S.z + 0.3, S.z + 0.9)); // the bar's body, where it always stood (z 2.3 to 2.9)
  T.push(slab('timber', S.x - 0.04, S.x + 0.04, 1.18, 1.22, S.z, S.z + 0.3)); // the arm that carries the spike out over the bar's edge
  for (const [y, hw] of [[1.5, 1.4], [2.05, 1.1]]) T.push(slab('timber', S.x - hw, S.x + hw, y, y + 0.04, S.z + 1.3, S.z + 1.6)); // the backbar shelves, the upper one narrower where the jaws lean in
  for (const dz of [-0.2, 0.15]) { const l = cyl(0.09, 0.09, 0.9, 8); l.rotateZ(Math.PI / 2); l.rotateY(dz * 2); l.translate(HEARTH.x, 0.56, HEARTH.z + dz); T.push(l); } // logs
  add(mergeGeo(T), M('timber', TAR), 'tavern:timber');

  // bone: the jaw arch behind the bar, the spike, mugs and bottles on the bar and shelves, the foot rail
  const B = [];
  const AZ = S.z + 1.45; const AX = 1.7; const AH = 2.95; const N = 9;
  for (const side of [-1, 1]) {
    let prev = null;
    for (let i = 0; i <= N; i++) {
      const u = i / N;
      const p = [S.x + side * AX * (1 - Math.pow(u, 1.7)), AH * (1 - Math.pow(1 - u, 2)), AZ];
      if (prev) B.push(strand('bone', prev, p, 0.12 - 0.07 * u, 7));
      prev = p;
    }
  }
  B.push(strand('bone', [S.x - AX, 1.2, AZ], [S.x + AX, 1.2, AZ], 0.04, 6)); // a cross rib: the shelves hang from it
  B.push(strand('bone', [S.x, 1.22, S.z], [S.x, 1.5, S.z], 0.02, 6)); // the spike's point
  B.push(strand('bone', [S.x - 1.45, 0.18, S.z + 0.22], [S.x + 1.45, 0.18, S.z + 0.22], 0.03, 6)); // the foot rail
  for (let i = 0; i < 4; i++) { const m = cyl(0.045, 0.04, 0.11, 8); m.translate(S.x - 1.1 + i * 0.6 + ((i * 7) % 3) * 0.05, 1.155, S.z + 0.5 + (i % 2) * 0.1); B.push(m); }
  for (let i = 0; i < 9; i++) { const y = i < 5 ? 1.54 : 2.09; const b = cyl(0.04, 0.05, 0.22, 7); b.translate(S.x - 1.0 + (i % 5) * 0.5, y + 0.11, S.z + 1.45); B.push(b); }
  add(mergeGeo(B), M('bone', 0xe6ddc6), 'tavern:bone');

  // the hearth: brick plinth, a lit fire, an iron hood and flue
  const brick = [slab('brick', HEARTH.x - 0.8, HEARTH.x + 0.8, 0, 0.45, HEARTH.z - 0.8, HEARTH.z + 0.8)];
  add(mergeGeo(brick), M('brick', 0x5a3a2e), 'tavern:hearth');
  const hood = new THREE.ConeGeometry(1.0, 0.7, 4); hood.rotateY(Math.PI / 4); hood.translate(HEARTH.x, 2.3, HEARTH.z);
  const flue = cyl(0.17, 0.17, 0.55, 10); flue.translate(HEARTH.x, 2.92, HEARTH.z);
  const steel = [hood, flue];
  const lampAt = [[S.x, 2.0, S.z], [-18, 2.0, 5]];
  for (const [x, y, z] of lampAt) {
    steel.push(strand('steelPlate', [x, CEIL, z], [x, y + 0.14, z], 0.012, 4)); // the chain
    const shade = new THREE.ConeGeometry(0.2, 0.14, 10, 1, true); shade.translate(x, y + 0.12, z); steel.push(shade);
  }
  add(mergeGeo(steel), M('steelPlate', 0x3a3f40), 'tavern:iron');
  const flameMat = new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.6, roughness: 0.5 });
  const flame = [slab('timber', HEARTH.x - 0.4, HEARTH.x + 0.4, 0.45, 0.62, HEARTH.z - 0.4, HEARTH.z + 0.4)];
  for (const [x, y, z] of lampAt) { const g = sph(0.1); g.translate(x, y, z); flame.push(g); }
  add(mergeGeo(flame), flameMat, 'tavern:flames');

  const tickets = buildTickets(group, LAY_SPOTS);

  // the four sailors: two instanced draws
  const bodyGeo = sailorBody(); const headGeo = sailorHead();
  const sMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  const bodies = new THREE.InstancedMesh(bodyGeo, sMat, SEATS.length); bodies.name = 'tavern:sailors';
  const heads = new THREE.InstancedMesh(headGeo, sMat, SEATS.length); heads.name = 'tavern:heads';
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const up = new THREE.Vector3(0, 1, 0); const col = new THREE.Color();
  const st = SEATS.map((s) => {
    const rest = clampDeg(wrap(yawTo(HEARTH.x - s.x, HEARTH.z - s.z) - s.yaw)); // each looks at the fire until the hush
    return { ...s, rest, head: rest, attend: 0 };
  });
  st.forEach((s, i) => {
    q.setFromAxisAngle(up, s.yaw); m4.compose(new THREE.Vector3(s.x, 0, s.z), q, new THREE.Vector3(s.s, s.s, s.s)); bodies.setMatrixAt(i, m4);
    col.setScalar(s.c); bodies.setColorAt(i, col); heads.setColorAt(i, col);
  });
  const placeHead = (i) => {
    const s = st[i];
    q.setFromAxisAngle(up, s.yaw + s.head);
    m4.compose(new THREE.Vector3(s.x, NECK_Y * s.s, s.z), q, new THREE.Vector3(s.s, s.s, s.s));
    heads.setMatrixAt(i, m4);
  };
  st.forEach((_, i) => placeHead(i));
  for (const m of [bodies, heads]) { m.frustumCulled = false; m.instanceMatrix.needsUpdate = true; if (m.instanceColor) m.instanceColor.needsUpdate = true; group.add(m); }

  // smoke sheets, near the ceiling
  const smokeTex = smokeTexture();
  const nSheets = phone ? 2 : 4;
  const sheets = [];
  const smokeMat = new THREE.MeshBasicMaterial({ map: smokeTex, color: 0x6a5a48, transparent: true, opacity: 0.22, depthWrite: false, side: THREE.DoubleSide });
  for (let i = 0; i < nSheets; i++) {
    const g = new THREE.PlaneGeometry(9, 7.5); g.rotateX(-Math.PI / 2);
    const m = new THREE.Mesh(g, smokeMat); m.frustumCulled = false; m.renderOrder = 2;
    const home = { x: (TR.minX + TR.maxX) / 2 + (i - 1.5) * 0.8, z: (TR.minZ + TR.maxZ) / 2 + (i % 2 ? 1.2 : -1.2) };
    m.position.set(home.x, 2.45 + i * 0.22, home.z);
    group.add(m); own.push(g);
    sheets.push({ m, home, speed: TAVERN.smokeSpeed[i], ph: i * 1.7 });
  }
  parent.add(group);

  let clock = 0; let hushed = 0; let maxRate = 0; let turning = 0; let wasWant = false; // maxRate: the fastest any head turned since the hush last began, deg/s
  function update(sim, dt) {
    const w = sim && sim.waves; const pl = sim && sim.player;
    dt = Math.max(0, Math.min(0.1, dt || 0));
    if (!w) return;
    clock += dt;
    for (const sh of sheets) sh.m.position.x = sh.home.x + TAVERN.smokeSwing * Math.sin((clock * sh.speed) / TAVERN.smokeSwing + sh.ph); // peak speed is exactly sh.speed
    const want = typeof w.hush === 'number' && w.hush >= TAVERN.hushOn && !!pl;
    hushed = want ? 1 : 0;
    if (want !== wasWant) { wasWant = want; maxRate = 0; }
    let moved = false; turning = 0;
    st.forEach((s, i) => {
      s.attend = want ? s.attend + dt : 0;
      let target = s.rest;
      if (want && s.attend >= TAVERN.latency[i]) target = clampDeg(wrap(yawTo(pl.x - s.x, pl.z - s.z) - s.yaw));
      const next = headTurnStep(s.head, target, dt, TAVERN.turnMax);
      if (next !== s.head) {
        if (dt > 0) maxRate = Math.max(maxRate, Math.abs(next - s.head) / D2R / dt);
        s.head = next; moved = true; turning++; placeHead(i);
      }
    });
    if (moved) heads.instanceMatrix.needsUpdate = true;
  }
  return {
    group, update,
    setReducedFlash() { /* nothing here flashes */ },
    probe: () => ({ hushed, turning, maxRate, head0: st[0].head / D2R, head1: st[1].head / D2R, head2: st[2].head / D2R, head3: st[3].head / D2R, smokeX: sheets.length ? sheets[0].m.position.x : 0 }),
    dispose() { for (const g of own) g.dispose(); bodyGeo.dispose(); headGeo.dispose(); sMat.dispose(); flameMat.dispose(); smokeMat.dispose(); smokeTex.dispose(); tickets.dispose(); bodies.dispose(); heads.dispose(); },
  };
}
