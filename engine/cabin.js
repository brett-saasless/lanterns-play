// The captain's cabin, under the Pequod's poop (the dock round; the owner, 2026-11-30: "put the captains cabin beneath the
// deck, with swinging doors with windows. the cabin should be an explorable room with a bed a desk a globe and captin
// accoutrements"; and, on its light: "make it light by allowing light thru the windows, enough to see the cabin well").
//
// Two things are built here, both hung on the ship's own group so they stay with her at cast-off:
//   - the doors: a pair of glazed leaves in the poop's forward bulkhead (dockmap.js CABIN_DOOR), opening out onto the main deck, the castle's own planked
//     leaf (doorleaf.js leafParts) with a four-paned light in its upper half and a brass pull. The swing is the sim's
//     (logic/dock.js stepDoor, sim.waves.cabinDoor.angle); update() turns the hinges to it. Always drawn with the ship.
//   - the room: drawn only while the warden is in the cabin or its doors stand open (dock.js sets `room.visible`), so
//     no view from the open deck with the doors shut draws any of it. A boarded floor and a beamed ceiling, panelled
//     sides, the stern wall with four glazed lights (the same four the stern's paint shows from the quay), the mizzen
//     mast coming down through the room, and the captain's things, each on the logic's own rectangle (dockmap.js
//     CABIN_FURNITURE, solid there through the one kit): a box bed with a red quilt, a sea chest at its foot, a locker,
//     the chart desk with a chart, dividers, a logbook, a sextant and the chronometer in its box, a chair, a globe on a
//     stand, a window seat with a green cushion under the stern lights, a brass telescope on the starboard side, a
//     whale's tooth and a harpoon on the forward bulkhead, a rug, and a brass oil lamp hung from a beam.
// Light: nothing here makes a light. The room is lit by the dock's own pool of five point lights, re-seated to the
// cabin's seats while the warden is in it (dockart.js LIGHT_SEATS.cabin): two stand just inside the stern lights and one
// inside the doors' glass, the fog's own cool grey, and one is the hung lamp's warm flame. The window panes are drawn in
// the fog's own colour (read from the scene each frame, so they follow the sky as the dawn and the atmosphere move it);
// they do not flicker. Nothing here moves but the doors. No clock, no random number.

import * as THREE from 'three';
import { tint, merge as mergeTinted } from './sculpt.js';
import { TILE, mergeGeo, slab, strand, tilePlane, chamfer } from './engraving.js';
import { leafParts } from './doorleaf.js';
import { DECK_Y, POOP_Y, CABIN, CABIN_DOOR, CABIN_LEAF, CABIN_FURNITURE, PLACES, cabinLeafFrame, cabinLeafPose } from '../logic/dockmap.js';

const OIL_AMBER = 0xe8a040; const BRASS = 0xb08a3c; const PAPER = 0xd9cfb8; const IRON = 0x15120f;
/** The stern lights from inside: four, at these x off the centre line, this wide and this high over the cabin's floor (pequod.js STERN_PAINT.lights shows the same four from the quay). */
export const CABIN_LIGHTS = Object.freeze({ at: Object.freeze([-1.74, -0.58, 0.58, 1.74]), half: 0.42, y0: 0.9, y1: 1.7 });
/** Where the hung lamp's flame is (dockart.js LIGHT_SEATS.cabin seat 1 stands on it). */
export const CABIN_LAMP = Object.freeze([9.0, DECK_Y + 1.85, -3.7]);

const rectOf = (id) => CABIN_FURNITURE.find((p) => p.id === id);

export function buildCabin(parent, tier, { mats = {} } = {}) {
  const phone = !!(tier && tier.name === 'phone');
  const flat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  const M = (k, c) => mats[k] || flat(c);
  const keep = new Set(Object.values(mats).filter(Boolean));
  const R = CABIN.rect; const F = DECK_Y; const C = CABIN.ceil; const MX = (R.minX + R.maxX) / 2;
  const W = R.maxX - R.minX; const D = R.maxZ - R.minZ;
  const cut = (kind, x0, x1, y0, y1, z0, z1, c = 0.012) => (phone ? slab(kind, x0, x1, y0, y1, z0, z1) : chamfer(kind, x0, x1, y0, y1, z0, z1, c));
  const cyl = (r0, r1, h, n, x, y, z) => new THREE.CylinderGeometry(r0, r1, h, n).translate(x, y, z);
  let seed = 300;
  const tb = (x0, x1, y0, y1, z0, z1, hex, vary = 0.1) => tint(new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0).translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2), hex, vary, seed++);

  // ---- the doors (always drawn with the ship) ----------------------------------------------------------------------
  const doors = new THREE.Group(); doors.name = 'cabin:doors';
  const tintMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8, metalness: 0 });
  // a constant wash of each surface's own colour (0.22, under the 0.34 cap; no time term), as the inn's door and the sailors' cloth carry
  tintMat.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.22;'); };
  tintMat.customProgramCacheKey = () => 'cabin-tinted';
  const hinges = []; let doorTris = 0;
  { const LF = cabinLeafFrame(); const L = CABIN_LEAF;
    const lbox = (x, y, z, w, h, d, hex, _turn, vary) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, vary, seed++);
    for (const side of [0, 1]) {
      const parts = leafParts(LF, { ...L, ring: null }, lbox, { strapLen: 0.22, ring: false, tone: { board: 0x6a4526, strap: BRASS } }); // mahogany-brown boards on short brass butts
      parts.splice(parts.length - 3, 3); // (the three butts are left off: 36 triangles a leaf for a hand's width of brass each, and the deck's view has none to spare)
      for (const f of [-1, 1]) { // the glazed light in the leaf's upper half, on both faces: four panes of the fog's pale grey between dark glazing bars
        const z = f * (L.board / 2 + 0.004); const u = LF.length / 2;
        parts.push(lbox(u, 1.42, z, LF.length - 0.24, 0.78, 0.006, 0x9aa6a8, 0, 0.04));
        parts.push(lbox(u, 1.42, f * (L.board / 2 + 0.009), LF.length - 0.2, 0.026, 0.012, 0x2d1f15, 0, 0), lbox(u, 1.42, f * (L.board / 2 + 0.009), 0.026, 0.82, 0.012, 0x2d1f15, 0, 0));
        parts.push(lbox(LF.length - 0.09, 0.98, f * (L.board / 2 + 0.03), 0.03, 0.16, 0.03, BRASS, 0, 0.1)); // a brass pull by the meeting edge
      }
      let geo = mergeTinted(parts); for (const g of parts) g.dispose();
      if (side === 1) { geo = geo.scale(-1, 1, 1); if (geo.index) geo.index.array.reverse(); geo.computeVertexNormals(); }
      const hinge = new THREE.Group(); hinge.name = `cabin:door-${side === 0 ? 'port' : 'starboard'}`;
      const m = new THREE.Mesh(geo, tintMat); m.name = 'cabin:door-leaf'; hinge.add(m);
      const pose = cabinLeafPose(side, 0); hinge.position.set(pose.hx, pose.y, pose.hz); hinge.rotation.y = pose.rotY;
      doors.add(hinge); hinges.push(hinge); doorTris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    } }
  parent.add(doors);

  // ---- the room (drawn only from inside, or through its open doors) -----------------------------------------------
  const room = new THREE.Group(); room.name = 'dock:cabin'; room.visible = false;
  const add = (geo, mat, name) => { const m = new THREE.Mesh(geo, mat); m.name = name; m.receiveShadow = false; room.add(m); return m; };
  const P = []; const T = []; const B = []; const S = []; const BR = []; const CL = []; const LIT = [];

  // plank: the floor's boards and the ceiling's
  P.push(tilePlane(new THREE.PlaneGeometry(W, D), W, D, TILE.plank).rotateX(-Math.PI / 2).translate(MX, F + 0.006, (R.minZ + R.maxZ) / 2));
  P.push(tilePlane(new THREE.PlaneGeometry(W, D), W, D, TILE.plank).rotateX(Math.PI / 2).translate(MX, C, (R.minZ + R.maxZ) / 2));
  // plank: the sides' panelling, and the stern wall round its four lights (a dado under them, a frieze over them, a pier between each two)
  P.push(tilePlane(new THREE.PlaneGeometry(D, C - F), D, C - F, TILE.plank).rotateY(Math.PI / 2).translate(R.minX + 0.004, (F + C) / 2, (R.minZ + R.maxZ) / 2));
  P.push(tilePlane(new THREE.PlaneGeometry(D, C - F), D, C - F, TILE.plank).rotateY(-Math.PI / 2).translate(R.maxX - 0.004, (F + C) / 2, (R.minZ + R.maxZ) / 2));
  { const Dr = CABIN_DOOR.rect; const fwd = (x0, x1, y0, y1) => P.push(tilePlane(new THREE.PlaneGeometry(x1 - x0, y1 - y0), x1 - x0, y1 - y0, TILE.plank).translate((x0 + x1) / 2, (y0 + y1) / 2, R.minZ + 0.004));
    fwd(R.minX, Dr.minX, F, C); fwd(Dr.maxX, R.maxX, F, C); fwd(Dr.minX, Dr.maxX, F + CABIN_DOOR.h, C); } // the forward bulkhead's inner face, round the doorway
  const WL = CABIN_LIGHTS; const AZ = R.maxZ; const lightX = WL.at.map((dx) => MX + dx);
  const aft = (x0, x1, y0, y1) => P.push(tilePlane(new THREE.PlaneGeometry(x1 - x0, y1 - y0), x1 - x0, y1 - y0, TILE.plank).rotateY(Math.PI).translate((x0 + x1) / 2, (y0 + y1) / 2, AZ - 0.004));
  aft(R.minX, R.maxX, F, F + WL.y0); aft(R.minX, R.maxX, F + WL.y1, C);
  { let x = R.minX; for (const lx of lightX) { aft(x, lx - WL.half, F + WL.y0, F + WL.y1); x = lx + WL.half; } aft(x, R.maxX, F + WL.y0, F + WL.y1); }
  // the panes themselves: one draw, the fog's own colour (update() below), with a sill, a head and a glazing cross on each in timber
  for (const lx of lightX) {
    LIT.push(new THREE.PlaneGeometry(2 * WL.half, WL.y1 - WL.y0).rotateY(Math.PI).translate(lx, F + (WL.y0 + WL.y1) / 2, AZ - 0.002));
    T.push(slab('timber', lx - WL.half - 0.05, lx + WL.half + 0.05, F + WL.y0 - 0.05, F + WL.y0, AZ - 0.09, AZ), slab('timber', lx - WL.half - 0.05, lx + WL.half + 0.05, F + WL.y1, F + WL.y1 + 0.05, AZ - 0.06, AZ));
    T.push(slab('timber', lx - 0.015, lx + 0.015, F + WL.y0, F + WL.y1, AZ - 0.03, AZ), slab('timber', lx - WL.half, lx + WL.half, F + 1.285, F + 1.315, AZ - 0.03, AZ));
    for (const s of [-1, 1]) T.push(slab('timber', lx + s * WL.half - 0.025, lx + s * WL.half + 0.025, F + WL.y0, F + WL.y1, AZ - 0.05, AZ));
  }
  // timber: the deck beams overhead, the mizzen mast coming down through the room, a skirting
  for (let z = R.minZ + 0.7; z < R.maxZ - 0.3; z += 1.25) T.push(cut('timber', R.minX, R.maxX, C - 0.16, C, z - 0.08, z + 0.08, 0.02));
  { const m = PLACES.mizzenMast; const g = new THREE.CylinderGeometry(0.27, 0.29, C - F, phone ? 8 : 12); const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.6, uv.getY(i) * ((C - F) / TILE.timber)); g.translate(m.x, (F + C) / 2, m.z); T.push(g);
    T.push(cyl(0.34, 0.36, 0.09, phone ? 8 : 12, m.x, F + 0.05, m.z)); } // its mast coat at the deck
  // the bed: a box bed against the port side - a deep base, a high head board forward and a foot board aft, a low front board, the bedding inside
  { const [x0, x1, z0, z1] = rectOf('bed').rect;
    T.push(cut('timber', x0, x1, F, F + 0.5, z0, z1, 0.02), cut('timber', x0, x1, F + 0.5, F + 1.45, z0, z0 + 0.06), cut('timber', x0, x1, F + 0.5, F + 1.1, z1 - 0.06, z1), cut('timber', x1 - 0.05, x1, F + 0.5, F + 0.72, z0, z1));
    if (!phone) for (const z of [z0 + 0.03, z1 - 0.03]) T.push(cyl(0.035, 0.035, 0.12, 6, x1 - 0.03, F + (z === z0 + 0.03 ? 1.51 : 1.16), z)); // a turned finial on each post
    CL.push(tb(x0 + 0.04, x1 - 0.06, F + 0.5, F + 0.62, z0 + 0.07, z1 - 0.07, 0xd8d2bf, 0.06)); // the mattress' ticking
    CL.push(tb(x0 + 0.04, x1 - 0.06, F + 0.62, F + 0.7, z0 + 0.62, z1 - 0.07, 0x8a2f2a, 0.12)); // a red wool quilt, drawn up
    CL.push(tb(x0 + 0.04, x1 - 0.06, F + 0.69, F + 0.72, z0 + 0.62, z0 + 0.8, 0xd8d2bf, 0.06)); // the sheet turned down over it
    CL.push(tb(x0 + 0.12, x1 - 0.16, F + 0.62, F + 0.74, z0 + 0.12, z0 + 0.55, 0xe2dccb, 0.05)); } // the pillow
  // the sea chest at the bed's foot: a dark chest, iron-bound, with a rope becket at each end
  { const [x0, x1, z0, z1] = rectOf('chest').rect;
    T.push(cut('timber', x0, x1, F, F + 0.4, z0, z1, 0.015), cut('timber', x0 - 0.01, x1 + 0.01, F + 0.4, F + 0.5, z0 - 0.01, z1 + 0.01, 0.03));
    for (const z of [z0 + 0.14, z1 - 0.14]) S.push(slab('steelPlate', x0 - 0.012, x1 + 0.012, F, F + 0.51, z - 0.025, z + 0.025));
    S.push(slab('steelPlate', x1, x1 + 0.02, F + 0.3, F + 0.4, (z0 + z1) / 2 - 0.04, (z0 + z1) / 2 + 0.04)); }
  // the locker forward of the bed, his sea boots' place: a plain cupboard with a brass knob
  { const [x0, x1, z0, z1] = rectOf('locker').rect; T.push(cut('timber', x0, x1, F, F + 1.1, z0, z1, 0.015)); BR.push(new THREE.SphereGeometry(0.025, 6, 5).translate(x1 + 0.02, F + 0.7, (z0 + z1) / 2)); }
  // the chart desk: a heavy top on four legs with a drawer rail, and on it the chart, the dividers, the logbook, the sextant and the chronometer
  { const [x0, x1, z0, z1] = rectOf('desk').rect; const top = F + 0.78;
    T.push(cut('timber', x0, x1, top - 0.05, top, z0, z1, 0.012), slab('timber', x0 + 0.06, x1 - 0.06, top - 0.2, top - 0.05, z0 + 0.06, z1 - 0.06));
    for (const x of [x0 + 0.05, x1 - 0.11]) for (const z of [z0 + 0.05, z1 - 0.11]) T.push(slab('timber', x, x + 0.06, F, top - 0.05, z, z + 0.06));
    CL.push(tb(x0 + 0.2, x0 + 1.25, top, top + 0.004, z0 + 0.12, z1 - 0.12, PAPER, 0.05)); // the chart, spread
    CL.push(tb(x0 + 0.34, x0 + 0.8, top + 0.004, top + 0.006, z0 + 0.3, z0 + 0.62, 0x9db0a8, 0.1), tb(x0 + 0.75, x0 + 1.1, top + 0.004, top + 0.006, z0 + 0.5, z1 - 0.2, 0xb9b08f, 0.1)); // its sea and its coast, washed in
    CL.push(tb(x1 - 0.62, x1 - 0.3, top, top + 0.05, z0 + 0.14, z0 + 0.58, 0x2f5240, 0.08), tb(x1 - 0.6, x1 - 0.32, top + 0.05, top + 0.054, z0 + 0.16, z0 + 0.56, PAPER, 0.04)); // the logbook, open at its page
    { const roll = new THREE.CylinderGeometry(0.035, 0.035, 0.7, 7); roll.rotateZ(Math.PI / 2); roll.translate(x0 + 0.7, top + 0.035, z1 - 0.08); CL.push(tint(roll, PAPER, 0.06, seed++)); } // a second chart, rolled
    // the dividers: two brass legs, open on the chart
    BR.push(strand('bone', [x0 + 0.5, top + 0.012, z0 + 0.42], [x0 + 0.62, top + 0.05, z0 + 0.5], 0.006, 4), strand('bone', [x0 + 0.74, top + 0.012, z0 + 0.44], [x0 + 0.62, top + 0.05, z0 + 0.5], 0.006, 4));
    // the sextant: a frame, its arc, the index arm and a small telescope, lying on the chart's corner
    { const cx = x0 + 1.02; const cz = z0 + 0.3; const arc = new THREE.TorusGeometry(0.11, 0.007, 4, phone ? 6 : 10, Math.PI / 3); arc.rotateX(-Math.PI / 2); arc.rotateY(Math.PI / 3); arc.translate(cx, top + 0.02, cz); BR.push(arc);
      BR.push(strand('bone', [cx, top + 0.02, cz], [cx + 0.11, top + 0.02, cz - 0.02], 0.006, 4), strand('bone', [cx, top + 0.02, cz], [cx + 0.055, top + 0.02, cz - 0.096], 0.006, 4), strand('bone', [cx, top + 0.03, cz], [cx + 0.09, top + 0.03, cz - 0.06], 0.005, 4));
      const scope = new THREE.CylinderGeometry(0.011, 0.011, 0.09, 6); scope.rotateZ(Math.PI / 2); scope.translate(cx + 0.02, top + 0.045, cz + 0.02); BR.push(scope); }
    // the chronometer: a brass timepiece in a square mahogany box, its lid up
    { const bx = x1 - 0.2; const bz = z1 - 0.26;
      CL.push(tb(bx - 0.09, bx + 0.09, top, top + 0.09, bz - 0.09, bz + 0.09, 0x5a2d1a, 0.08), tb(bx - 0.09, bx + 0.09, top + 0.09, top + 0.27, bz + 0.08, bz + 0.1, 0x5a2d1a, 0.08));
      const dial = new THREE.CylinderGeometry(0.062, 0.062, 0.012, phone ? 8 : 12); dial.translate(bx, top + 0.094, bz); BR.push(dial);
      CL.push(tint(new THREE.CylinderGeometry(0.05, 0.05, 0.004, phone ? 8 : 12).translate(bx, top + 0.102, bz), 0xe6ddc6, 0.03, seed++)); } }
  // the chair: a plain captain's chair, pushed back from the desk
  { const [x0, x1, z0, z1] = rectOf('chair').rect;
    T.push(cut('timber', x0, x1, F + 0.43, F + 0.47, z0, z1, 0.01), slab('timber', x0, x1, F + 0.47, F + 0.92, z0, z0 + 0.04));
    for (const x of [x0 + 0.02, x1 - 0.06]) for (const z of [z0 + 0.02, z1 - 0.06]) T.push(slab('timber', x, x + 0.04, F, F + 0.43, z, z + 0.04)); }
  // the globe: a sphere of sea blue with its lands in ochre, tilted in a brass meridian on a turned stand
  { const [x0, x1, z0, z1] = rectOf('globe').rect; const gx = (x0 + x1) / 2; const gz = (z0 + z1) / 2; const gy = F + 0.86; const gr = 0.26;
    T.push(cyl(0.035, 0.05, 0.5, 8, gx, F + 0.3, gz), cyl(0.2, 0.24, 0.05, phone ? 8 : 12, gx, F + 0.025, gz), cyl(0.07, 0.035, 0.06, 8, gx, F + 0.56, gz));
    const g = new THREE.SphereGeometry(gr, phone ? 10 : 16, phone ? 7 : 12); g.rotateZ(23.5 * Math.PI / 180); g.translate(gx, gy, gz);
    const q = g.attributes.position; const col = new Float32Array(q.count * 3); const sea = new THREE.Color(0x3d6f7c); const land = new THREE.Color(0xb49a5a);
    for (let i = 0; i < q.count; i++) { const a = Math.atan2(q.getZ(i) - gz, q.getX(i) - gx); const b = (q.getY(i) - gy) / gr; const k = Math.sin(a * 2.3 + 0.6) * Math.cos(b * 2.6) + 0.45 * Math.sin(a * 5.1 - b * 3.7); const c = k > 0.32 ? land : sea; col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); CL.push(g);
    const ring = new THREE.TorusGeometry(gr + 0.025, 0.012, 4, phone ? 12 : 20); ring.rotateY(Math.PI / 2); ring.rotateZ(23.5 * Math.PI / 180); ring.translate(gx, gy, gz); BR.push(ring);
    const hor = new THREE.TorusGeometry(gr + 0.05, 0.014, 4, phone ? 12 : 20); hor.rotateX(Math.PI / 2); hor.translate(gx, gy - 0.02, gz); T.push(hor);
    for (const a of [0.5, 2.6, 4.7]) T.push(strand('timber', [gx, F + 0.56, gz], [gx + Math.cos(a) * (gr + 0.05), gy - 0.03, gz + Math.sin(a) * (gr + 0.05)], 0.014, 4)); }
  // the window seat under the stern lights: a long locker with a green cushion on it
  { const [x0, x1, z0, z1] = rectOf('seat').rect; T.push(cut('timber', x0, x1, F, F + 0.44, z0, z1, 0.015)); CL.push(tb(x0 + 0.04, x1 - 0.04, F + 0.44, F + 0.52, z0 + 0.03, z1 - 0.02, 0x2f5240, 0.12)); }
  // a rug in the middle of the room: deep red with a dark border
  CL.push(tb(7.0, 9.2, F + 0.008, F + 0.016, -5.2, -2.0, 0x4a2622, 0.08), tb(7.14, 9.06, F + 0.016, F + 0.02, -5.06, -2.14, 0x7a302a, 0.14));
  // the brass telescope on two brackets on the starboard side, over the desk: three draws of tube
  { const x = R.maxX - 0.09; const y = F + 1.5; const zc = -3.2;
    for (const [z0, z1, r] of [[zc - 0.42, zc - 0.05, 0.03], [zc - 0.05, zc + 0.25, 0.024], [zc + 0.25, zc + 0.46, 0.018]]) { const g = new THREE.CylinderGeometry(r, r, z1 - z0, phone ? 6 : 8); g.rotateX(Math.PI / 2); g.translate(x, y, (z0 + z1) / 2); BR.push(g); }
    for (const z of [zc - 0.3, zc + 0.32]) T.push(slab('timber', R.maxX - 0.09, R.maxX, y - 0.06, y - 0.03, z - 0.02, z + 0.02)); }
  // on the forward bulkhead, port of the doors: a harpoon on two pegs, and a whale's tooth on a little shelf (scrimshaw)
  { const z = R.minZ + 0.06; const y = F + 1.55;
    T.push(strand('timber', [5.9, y, z], [7.6, y + 0.05, z], 0.018, 5)); S.push(strand('steelPlate', [7.6, y + 0.05, z], [7.95, y + 0.06, z], 0.008, 4));
    { const head = new THREE.ConeGeometry(0.045, 0.16, 4); head.rotateZ(-Math.PI / 2); head.scale(1, 1, 0.25); head.translate(8.02, y + 0.062, z); S.push(head); }
    T.push(slab('timber', 6.5, 6.9, F + 1.1, F + 1.13, R.minZ, R.minZ + 0.12));
    { const tooth = new THREE.ConeGeometry(0.035, 0.17, phone ? 5 : 7); tooth.rotateZ(0.5); tooth.translate(6.7, F + 1.2, R.minZ + 0.07); B.push(tooth); } }
  // the hung lamp: a brass font and gallery on a chain from the beam, its chimney lit (the flame's draw)
  { const [x, y, z] = CABIN_LAMP;
    S.push(strand('steelPlate', [x, C - 0.16, z], [x, y + 0.2, z], 0.006, 4));
    BR.push(cyl(0.075, 0.05, 0.07, phone ? 6 : 10, x, y - 0.12, z), cyl(0.035, 0.035, 0.03, 6, x, y - 0.07, z), cyl(0.012, 0.11, 0.05, phone ? 6 : 10, x, y + 0.2, z));
    LIT.lamp = cyl(0.04, 0.05, 0.2, phone ? 6 : 8, x, y + 0.05, z); }

  const brassMat = new THREE.MeshStandardMaterial({ color: BRASS, roughness: 0.4, metalness: 0.6, emissive: BRASS, emissiveIntensity: 0.12 });
  const paneMat = new THREE.MeshBasicMaterial({ color: 0x8a908c, fog: false }); // the fog's own colour, set each frame: the sky seen through the stern lights
  const flameMat = new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.6, roughness: 0.5 });
  const count = (list) => list.reduce((n, g) => n + (g.index ? g.index.count : g.attributes.position.count) / 3, 0);
  const tris = { plank: count(P), timber: count(T), bone: count(B), iron: count(S), brass: count(BR), cloth: count(CL), panes: count(LIT) + count([LIT.lamp]) };
  add(mergeGeo(P), M('plank', 0x5a4330), 'cabin:plank');
  add(mergeGeo(T), M('timber', 0x3b2a1e), 'cabin:timber');
  add(mergeGeo(B), M('bone', 0xe6ddc6), 'cabin:bone');
  add(mergeGeo(S), M('steelPlate', 0x3a3f40), 'cabin:iron');
  add(mergeGeo(BR), brassMat, 'cabin:brass');
  { const g = mergeTinted(CL); for (const q of CL) q.dispose(); add(g, tintMat, 'cabin:cloth'); }
  add(mergeGeo(LIT), paneMat, 'cabin:stern-lights');
  add(LIT.lamp, flameMat, 'cabin:lamp-flame');
  parent.add(room);

  const paneScale = 1.0; let angle = 0;
  function update(sim) {
    const d = sim && sim.waves && sim.waves.cabinDoor; angle = d && Number.isFinite(d.angle) ? d.angle : 0;
    for (let i = 0; i < hinges.length; i++) hinges[i].rotation.y = cabinLeafPose(i, angle).rotY;
    let root = parent; while (root.parent) root = root.parent;
    if (root.fog && root.fog.color) paneMat.color.copy(root.fog.color).multiplyScalar(paneScale); // the panes show the sky's own grey, and move with it
  }
  const roomTris = Object.values(tris).reduce((a, b) => a + b, 0);
  return {
    doors, room, update,
    setReducedFlash() { /* nothing here flashes or flickers */ },
    probe: () => ({ cabinDoorAngle: angle * 180 / Math.PI, cabinDoorTris: doorTris, cabinRoomTris: roomTris, cabinDraws: room.children.length, cabinShown: room.visible ? 1 : 0, cabinLights: 0,
      cabinSternLights: WL.at.length, cabinFurniture: CABIN_FURNITURE.length, cabinCeil: C - F, cabinW: W, cabinD: D, cabinDoorW: CABIN_DOOR.rect.maxX - CABIN_DOOR.rect.minX, poopUp: POOP_Y - DECK_Y }),
    dispose() {
      for (const g of [doors, room]) { g.traverse((m) => { if (!m.isMesh) return; if (m.geometry) m.geometry.dispose(); if (m.material && !keep.has(m.material)) m.material.dispose(); }); if (g.parent) g.parent.remove(g); }
    },
  };
}
