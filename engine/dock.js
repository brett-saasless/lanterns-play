// sea-1-dock: the fifth room's scene (docs/features/sea-1-dock/02-design.md, Components). REDUCED
// FIDELITY, by the owner's own decision after task 3's scope was sized against the castle's own
// engine files (castle.js, keepcast.js, cast.js, sculpt.js, stone.js: 2300-3200 lines each): flat
// palette-colour materials straight from dockmap.js's own boxes and zones, no canvas textures, no
// hatch-line engraving method, no sculpted cast, no telescope mask shader, no water shader. The
// goal is a room that loads, lights, and can be walked and smoke-tested end to end, not the
// design's full visual bar - see sea1-build-report.md for exactly what that leaves undone.
//
// Art fix pass (owner's R5 picks, sea1-art-findings.json), still reduced fidelity - no textures,
// no sculpted cast, no particle or shader work:
// B1 five amber pool lights at named flame sites, the hemisphere fill dropped a stop; B2 the hull
// lightened with a rail strip; C1/C2 the tavern gets a ceiling, three lamps and a built bar/spike;
// C3 the try-works flame moved onto the deck and recoloured; C4 two placeholder landmarks at the
// coin's own bearings; C6 the deck lifted clear of the hull so the two no longer coincide; C7
// brass held back for the tiller (the binnacle's part of the hybrid ledger) alone; C8 a lit door,
// sign, poster and gangway lantern for wayfinding; C5/B10/C10 the dawn clock now warms the low sun
// only (fog and sky hold at fog-grey, as dawn.js's own doc comment says), with one shadow-casting
// light handed from the gangway lantern to the low sun at signing on; B6 the scare's stage closed
// overhead and framed with piles; B7 (cheap stand-in, not the full-fidelity creature) a plain
// spindle that rises, rolls and sinks under an arc-white light; B8/B9 the harbour slides away from
// the ship during cast-off, and the open-sea backdrop is large enough that its edge never shows.

import * as THREE from 'three';
import { dockWalls, dockProps, PLACES, WATER, DECK, DECK_Y, UNDER_PIER, ZONES, TAVERN_DOOR, SEA_Y, LOG_BOAT, zoneAt, TAVERN_LEAF, tavernLeafFrame, tavernLeafPose } from '../logic/dockmap.js';
import { leafParts } from './doorleaf.js';
import { tint, merge as mergeTinted } from './sculpt.js';
import { skyOf } from '../logic/dawn.js';
import { glowAt, copyNumbers, dockTier, dockZoneAt, reseatGainAt, RESEAT_S, LIGHT_SEATS, spotSeatOf, lightKeyAt, LAMP_HEADS, EMBER_SEATS, BAR, zoneFogK, zoneFillK, WALK_LINES, INN, innFrontPlan, lodBand, hemiFillAt, ATMO } from './dockart.js';
import { createLod, lodFade, paint, mergePainted, meanTone, fogNoiseUnder } from './distance.js';
import { createAtmosphere } from './atmosphere.js';
import { buildDockVista } from './dockvista.js'; // the dock back-view round: the yard seen from the quay
import { createEngraving, tileBox, tilePlane, TILE, mergeGeo, slab, strand, chamfer, planking, setts, jointPlane, nearLines, moulding, lapped } from './engraving.js';
import { createSea } from './sea.js';
import { buildCast } from './dockcast.js';
import { createNautilus } from './nautilus.js';
import { createIron, createNedIron } from './harpoonview.js';
import { buildPequod, whaleboat, boatPaint, BOAT, BOAT_WASH } from './pequod.js';
import { buildTavern } from './tavern.js';
import { buildCabin } from './cabin.js';
import { buildChandlery } from './chandlery.js';
import { buildChalkMark } from './chalkmark.js'; // quay-fixes R7: Ned's contest mark, chalked on the pier's planks
import { buildClippings } from './clippings.js';
import { buildLadders } from './dockladders.js'; // dock-swim: the ladders out of the water, and the splash
import { LADDERS } from '../logic/dockmap.js';

/** post-merge (item 2): the quay's setts are drawn in this many tiles across and along (x, z): 4 by 3, about 8 m by 6.7 m. */
export const SETT_TILES = Object.freeze([4, 3]);
/** post-merge (item 2): the radians spare on each side of the doorway's wedge of bearings from inside the inn (settPortal). */
export const SETT_PORTAL_PAD = 0.03;
/**
 * post-merge (item 2): an indexed geometry (mergeGeo's) cut into `n` = [nx, nz] tiles over the plan rect `r`, each triangle
 * to the tile its middle falls in (outside the rect, the nearest). Every attribute is kept. Tile k = j * nx + i; an empty one is null.
 */
export function splitTiles(geo, r, n) {
  const [nx, nz] = n; const idx = geo.index; const P = geo.attributes.position;
  const names = Object.keys(geo.attributes); const buckets = Array.from({ length: nx * nz }, () => []);
  const tri = idx ? idx.count / 3 : P.count / 3; const at = (k) => (idx ? idx.getX(k) : k);
  for (let t = 0; t < tri; t++) {
    const a = at(3 * t); const b = at(3 * t + 1); const c = at(3 * t + 2);
    const cx = (P.getX(a) + P.getX(b) + P.getX(c)) / 3; const cz = (P.getZ(a) + P.getZ(b) + P.getZ(c)) / 3;
    const i = Math.max(0, Math.min(nx - 1, Math.floor(((cx - r.minX) / (r.maxX - r.minX)) * nx)));
    const j = Math.max(0, Math.min(nz - 1, Math.floor(((cz - r.minZ) / (r.maxZ - r.minZ)) * nz)));
    buckets[j * nx + i].push(a, b, c);
  }
  const out = [];
  for (const list of buckets) {
    if (!list.length) { out.push(null); continue; }
    const map = new Map(); const order = [];
    const idxOut = list.map((v) => { let k = map.get(v); if (k === undefined) { k = order.length; map.set(v, k); order.push(v); } return k; });
    const g = new THREE.BufferGeometry();
    for (const nm of names) {
      const A = geo.attributes[nm]; const sz = A.itemSize; const arr = new Float32Array(order.length * sz);
      order.forEach((v, k) => { for (let q = 0; q < sz; q++) arr[k * sz + q] = A.array[v * sz + q]; });
      g.setAttribute(nm, new THREE.Float32BufferAttribute(arr, sz));
    }
    g.setIndex(idxOut); out.push(g);
  }
  return out;
}

// Flat palette colours (UI direction, Palette) - no canvas textures this pass.
const LAMP_BLACK = 0x14110f;
const TAR_BROWN = 0x3b2a1e;
const WHALEBONE = 0xe6ddc6;
const OIL_AMBER = 0xe8a040;
const BOTTLE_GREEN = 0x0e2a26;
const VERNE_BRASS = 0xb08a3c;
const ARC_WHITE = 0xcfe9ff;
const PLATE_PAPER = 0xd9cfb8;
const HULL_LIFT = 0x2a221c; // art critique B2: lighter than lamp-black, so the hull reads as a shape, not a hole

function box(geom, mat, x, y, z) {
  const m = new THREE.Mesh(geom, mat);
  m.position.set(x, y, z);
  return m;
}

/** One box from dockmap.js's own shape (minX/maxX/minZ/maxZ/h, y offset for a raised floor). */
function fromAabb(b, mat, yOffset = 0, tile = 0) {
  const g = new THREE.BoxGeometry(b.w, b.h, b.d);
  if (tile) tileBox(g, b.w, b.h, b.d, tile);
  return box(g, mat, b.x, yOffset + b.h / 2, b.z);
}

/** A soft round spot for the lamp halos (one canvas, 64 px). */
function haloTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 64;
  const g = c.getContext('2d'); const r = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  r.addColorStop(0, 'rgba(255,255,255,1)'); r.addColorStop(0.35, 'rgba(255,255,255,0.45)'); r.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = r; g.fillRect(0, 0, 64, 64);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

/**
 * sea-3 R27: the lantern heads (dockart.js LAMP_HEADS) this file draws, as merged parts: timber posts and arms,
 * lamp-black iron (frames, caps, chains), amber glass at the shipped emissive 1.6 (constant), and one halo each.
 * A head is a visible thing only: the five-light pool owns every light, so no head adds one.
 */
function lampHeadParts(list) {
  const timber = []; const iron = []; const glass = []; const halos = [];
  const box3 = (x0, x1, y0, y1, z0, z1) => { const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2); return g; };
  for (const h of list) {
    if (h.same) continue;
    halos.push(h.at);
    if (h.by !== 'dock') continue;
    const [x, y, z] = h.at;
    const ground = 0;
    if (h.post) { const [px, pz, top] = h.post; timber.push(chamfer('timber', px - 0.06, px + 0.06, ground, top, pz - 0.06, pz + 0.06, 0.015)); }
    if (h.arm) {
      const [ax, ay, az] = h.arm;
      iron.push(chamfer('steelPlate', Math.min(ax, x) - 0.02, Math.max(ax, x) + 0.02, ay - 0.02, ay + 0.02, Math.min(az, z) - 0.02, Math.max(az, z) + 0.02, 0.006));
      if (Math.hypot(ax - x, az - z) > 0.6) { // a brace under a long arm
        const mx = ax + (x - ax) * 0.45; const mz = az + (z - az) * 0.45;
        iron.push(strand('steelPlate', [ax, ay - 0.45, az], [mx, ay - 0.02, mz], 0.012, 4));
      }
    }
    const top = h.chain != null ? h.chain : h.arm ? h.arm[1] : null;
    if (top != null && top > y + 0.22) iron.push(strand('steelPlate', [x, top, z], [x, y + 0.21, z], 0.007, 4));
    if (h.kind === 'hearth') { // the tavern's fire (K5: in the west wall's fireplace now): a flame over each of the ember bed's seats (tavern.js EMBER_SEATS), the tallest in the middle
      const HT = [0.42, 0.3, 0.34, 0.22];
      EMBER_SEATS.forEach(([dx, dz], k) => { const ht = HT[k % HT.length]; const f = new THREE.ConeGeometry(0.075, ht, 5); f.translate(x + dx, y - 0.33 + ht / 2, z + dz); glass.push(f); });
      continue;
    }
    // (K5: the tavern's third seat was a shade over a bare globe; it is the same four-paned lantern on its chain as every other, and as tavern.js hangs at the room's other two)
    // a four-paned lantern: a base, four corner bars, a cap and its ring; the glass box inside lit amber
    iron.push(box3(x - 0.1, x + 0.1, y - 0.17, y - 0.14, z - 0.1, z + 0.1));
    for (const [dx, dz] of [[-0.085, -0.085], [0.085, -0.085], [0.085, 0.085], [-0.085, 0.085]]) iron.push(box3(x + dx - 0.008, x + dx + 0.008, y - 0.14, y + 0.13, z + dz - 0.008, z + dz + 0.008));
    const cap = new THREE.ConeGeometry(0.15, 0.1, 4); cap.rotateY(Math.PI / 4); cap.translate(x, y + 0.18, z); iron.push(cap);
    const ring = new THREE.TorusGeometry(0.03, 0.006, 4, 8); ring.translate(x, y + 0.245, z); iron.push(ring);
    glass.push(box3(x - 0.075, x + 0.075, y - 0.13, y + 0.12, z - 0.075, z + 0.075));
  }
  return { timber, iron, glass, halos };
}


/**
 * K1, the follow-up: the berth, a notch cut out of the quay's drawn plane where her stern lies: x from x0 to x1, from the quay's
 * seaward edge (z -2) back to z. The logic keeps a warden's middle 0.4 m from the stern's boxes (the stern wall, x 4.3 to 13.7, ends
 * at z 0; the quarters' boxes begin at x 4.3 and 13.7), so nobody can stand past z 0.4 before her transom, nor inside x 3.9 to 14.1
 * beside her quarters; the notch's corner is drawn back to where no such middle reaches.
 */
export const BERTH = Object.freeze({ x0: 4.1, x1: 13.9, z: 0.25 });

// the two lit ground windows on the inn's quay face (the fix round): how far the lit pane and its frame stand from the wall (both at or under INN.lowProud)
export const GROUND_LIT_PROUD = 0.05; const GROUND_LIT_FRAME = 0.08;

/**
 * sea-3 wave 3, the owner's W2a (dockart.js innFrontPlan): the Spouter-Inn's three outward faces as merged parts.
 * brick, timber and granite (pale trim) join the dock's cut draws or their own; slate (the roof's lapped courses and
 * the dark window glass) is one new draw; lit is the one lit upper window (the shipped window material, constant).
 * Each piece is built flat on its wall (x along the face, y up, z out) and stood on the face it belongs to; the east
 * face's upper storey leans 1.5 degrees toward the quay. Drawn only: no collider, no light.
 */
export function innFrontParts(phone) {
  const plan = innFrontPlan(phone);
  const out = { brick: [], timber: [], granite: [], slate: [], lit: [], stats: null };
  const lean = Math.tan((INN.leanDeg * Math.PI) / 180);
  const up = new THREE.Vector3(0, 1, 0);
  const FACE = {
    east: { o: new THREE.Vector3(1, 0, 0), at: [INN.x1, 0, 0], a: (v) => -v }, // along is -z
    north: { o: new THREE.Vector3(0, 0, -1), at: [0, 0, INN.z0], a: (v) => -v }, // along is -x
    south: { o: new THREE.Vector3(0, 0, 1), at: [0, 0, INN.z1], a: (v) => v }, // along is +x
  };
  const stand = (face, g) => { // from the wall's own flat space onto the face; the east face's upper storey leans out
    const F = FACE[face];
    if (face === 'east') { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.max(0, p.getY(i) - INN.wallH) * lean); }
    g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, F.o), up, F.o).setPosition(F.at[0], F.at[1], F.at[2]));
    return g;
  };
  const put = (list, face, ...gs) => { for (const g of gs) list.push(stand(face, g)); };
  const pane = (x0, x1, y0, y1, z) => new THREE.PlaneGeometry(x1 - x0, y1 - y0).translate((x0 + x1) / 2, (y0 + y1) / 2, z);
  const frame = (a, y0, w, h, profile = 'chamferStop', scale = 1, sides = 4) => { // a moulded frame round an opening, the head and sill running past the jambs
    const t = 0.05 * scale; const x0 = a - w / 2; const x1 = a + w / 2; const o = { out: [0, 0, 1], kind: 'timber', side: 'right', scale };
    const g = [moulding([[x1, y0, 0], [x1, y0 + h, 0]], profile, o), moulding([[x1 + t, y0 + h, 0], [x0 - t, y0 + h, 0]], profile, o), moulding([[x0, y0 + h, 0], [x0, y0, 0]], profile, o)];
    if (sides === 4) g.push(moulding([[x0 - t, y0, 0], [x1 + t, y0, 0]], profile, o));
    return g;
  };
  const bars = (a, y0, w, h, cols, rows) => { // muntins: thin timber bars, the middle rail (where the sashes meet) a little heavier
    const g = [];
    for (let c = 1; c < cols; c++) { const x = a - w / 2 + (w * c) / cols; g.push(slab('timber', x - 0.012, x + 0.012, y0, y0 + h, 0.012, 0.03)); }
    for (let r = 1; r < rows; r++) { const y = y0 + (h * r) / rows; const k = r * 2 === rows ? 0.022 : 0.012; g.push(slab('timber', a - w / 2, a + w / 2, y - k, y + k, 0.012, 0.032)); }
    return g;
  };
  const sill = (a, y, w) => chamfer('bone', a - w / 2 - 0.08, a + w / 2 + 0.08, y - 0.1, y - 0.03, 0, 0.09, 0.012);
  for (const it of plan.items) {
    const F = FACE[it.face]; const a = F ? F.a(it.a || 0) : 0;
    if (it.kind === 'window') {
      put(out.timber, it.face, ...frame(a, it.y0, it.w, it.h));
      if (!phone) put(out.timber, it.face, ...bars(a, it.y0, it.w, it.h, 3, 4)); // six over six
      put(it.lit ? out.lit : out.slate, it.face, pane(a - it.w / 2, a + it.w / 2, it.y0, it.y0 + it.h, 0.012));
      put(out.granite, it.face, sill(a, it.y0, it.w), chamfer('bone', a - it.w / 2 - 0.1, a + it.w / 2 + 0.1, it.y0 + it.h + 0.05, it.y0 + it.h + 0.2, 0, 0.05, 0.012)); // sill and lintel
    } else if (it.kind === 'shutter') {
      put(out.timber, it.face, ...frame(a, it.y0, it.w, it.h));
      for (const s of [-1, 1]) { // two board leaves, closed
        const x0 = s < 0 ? a - it.w / 2 + 0.01 : a + 0.005; const lw = it.w / 2 - 0.015;
        if (phone) put(out.timber, it.face, slab('timber', x0, x0 + lw, it.y0 + 0.01, it.y0 + it.h - 0.01, 0.005, 0.04));
        else {
          for (let b = 0; b < 3; b++) put(out.timber, it.face, chamfer('timber', x0 + (lw * b) / 3 + 0.003, x0 + (lw * (b + 1)) / 3 - 0.003, it.y0 + 0.01, it.y0 + it.h - 0.01, 0.005, 0.04, 0.008));
          for (const y of [it.y0 + 0.2, it.y0 + it.h - 0.26]) put(out.timber, it.face, slab('timber', x0 + 0.02, x0 + lw - 0.02, y, y + 0.07, 0.04, 0.062));
        }
      }
      put(out.granite, it.face, sill(a, it.y0, it.w));
    } else if (it.kind === 'transom') {
      put(out.timber, it.face, ...frame(a, it.y0, it.w, it.h));
      if (!phone) put(out.timber, it.face, ...bars(a, it.y0, it.w, it.h, 4, 1)); // four lights
      put(out.slate, it.face, pane(a - it.w / 2, a + it.w / 2, it.y0, it.y0 + it.h, 0.012));
    } else if (it.kind === 'door') { // the chandler's narrow shop door: boards, a beaded surround
      if (phone) put(out.timber, it.face, slab('timber', a - it.w / 2, a + it.w / 2, 0, it.h, 0.004, 0.04));
      else for (let b = 0; b < 3; b++) put(out.timber, it.face, chamfer('timber', a - it.w / 2 + (it.w * b) / 3 + 0.003, a - it.w / 2 + (it.w * (b + 1)) / 3 - 0.003, 0, it.h, 0.004, 0.04, 0.008));
      put(out.timber, it.face, ...frame(a, 0, it.w, it.h, 'bead', 1.5, 3));
    } else if (it.kind === 'shop') { // a small-paned shop window (3 by 4), a fascia board over it with a blank sign plate
      put(out.timber, it.face, ...frame(a, it.y0, it.w, it.h));
      if (!phone) put(out.timber, it.face, ...bars(a, it.y0, it.w, it.h, 3, 4));
      put(out.slate, it.face, pane(a - it.w / 2, a + it.w / 2, it.y0, it.y0 + it.h, 0.012));
      put(out.timber, it.face, chamfer('timber', a - it.w / 2 - 0.2, a + it.w / 2 + 0.2, it.y0 + it.h + 0.14, it.y0 + it.h + 0.44, 0, 0.05, 0.012), slab('timber', a - 0.4, a + 0.4, it.y0 + it.h + 0.2, it.y0 + it.h + 0.38, 0.05, 0.07));
    } else if (it.kind === 'string') { // the floor line: one chamfered brick band
      const [lo, hi] = it.face === 'east' ? [-INN.z1, -INN.z0] : it.face === 'north' ? [-INN.x1, -INN.x0] : [INN.x0, INN.x1];
      put(out.brick, it.face, chamfer('brick', lo, hi, it.y0, it.y0 + it.h, 0, 0.05, 0.015));
    } else if (it.kind === 'cornice') { // an ogee under each eave
      const [lo, hi] = it.face === 'north' ? [-INN.x1, -INN.x0] : [INN.x0, INN.x1];
      put(out.timber, it.face, moulding([[lo, it.y0, 0], [hi, it.y0, 0]], 'ogee', { out: [0, 0, 1], kind: 'timber', scale: 2 }));
    }
  }
  // the upper storey and the gables (brick, flat like the walls under them), the roof, the ridge, the verge, the chimney
  const H0 = INN.wallH; const H1 = INN.eavesY; const RY = INN.ridgeY; const RZ = INN.ridgeZ; const TB = TILE.brick;
  const flatFace = (pts) => { // a fan of triangles from the first point, uv from the face's own run
    const g = new THREE.BufferGeometry(); const pos = []; const uv = [];
    for (let i = 1; i + 1 < pts.length; i++) for (const p of [pts[0], pts[i], pts[i + 1]]) { pos.push(p[0], p[1], p[2]); uv.push((p[0] + p[2]) / TB, p[1] / TB); }
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.computeVertexNormals();
    return g;
  };
  const ex = (y) => INN.x1 + (y - H0) * lean; // the leaning east face
  out.brick.push(
    flatFace([[ex(H0), H0, INN.z1], [ex(H0), H0, INN.z0], [ex(H1), H1, INN.z0], [ex(RY), RY, RZ], [ex(H1), H1, INN.z1]]), // east: storey and gable in one
    flatFace([[INN.x1, H0, INN.z0], [INN.x0, H0, INN.z0], [INN.x0, H1, INN.z0], [ex(H1), H1, INN.z0]]), // north
    flatFace([[INN.x0, H0, INN.z1], [INN.x1, H0, INN.z1], [ex(H1), H1, INN.z1], [INN.x0, H1, INN.z1]]), // south
    flatFace([[INN.x0, H0, INN.z0], [INN.x0, H0, INN.z1], [INN.x0, H1, INN.z1], [INN.x0, RY, RZ], [INN.x0, H1, INN.z0]]), // west gable
  );
  const xm = (INN.x0 + INN.x1) / 2; const xe = ex(RY) + INN.overhang; const xw = INN.x0 - 0.1; const courses = plan.items.find((p) => p.kind === 'slates').courses;
  for (const [o, ze] of [[1, INN.z1 + INN.overhang], [-1, INN.z0 - INN.overhang]]) { // each pitch in two runs that meet 6 cm low at mid-span: the ridge sags
    const section = [[Math.abs(ze - RZ), H1 - 0.1 - RY], [0, 0]]; // eave to ridge, measured from the ridge
    for (const [xa, ya, xb, yb] of [[xw, 0, xm, -INN.sag], [xm, -INN.sag, xe, 0]]) {
      const run = o > 0 ? [[xa, RY + ya, RZ], [xb, RY + yb, RZ]] : [[xb, RY + yb, RZ], [xa, RY + ya, RZ]];
      out.slate.push(lapped({ profile: section, strakes: courses, lap: 0.035, run, out: [0, 0, o], kind: 'steelPlate' }));
    }
    // the verge: a barge board down each rake of the quay gable, and a bead on it (desktop)
    const len = Math.hypot(ze - RZ, RY - H1 + 0.1); const ang = Math.atan2(H1 - 0.1 - RY, Math.abs(ze - RZ));
    const bb = chamfer('timber', 0, len, -0.2, 0.02, 0, 0.05, 0.012); bb.rotateZ(ang); bb.rotateY(o > 0 ? -Math.PI / 2 : Math.PI / 2); bb.translate(xe - (o > 0 ? 0.05 : 0), RY, RZ); out.timber.push(bb);
    if (!phone) out.timber.push(moulding([[xe, RY - 0.02, RZ], [xe, H1 - 0.12, ze]], 'bead', { out: [1, 0, 0], kind: 'timber', scale: 1.4 }));
  }
  for (const [xa, ya, xb, yb] of [[xw, 0, xm, -INN.sag], [xm, -INN.sag, xe, 0]]) { const r = chamfer('timber', 0, Math.hypot(xb - xa, yb - ya), -0.03, 0.09, -0.04, 0.04, 0.012); r.rotateZ(Math.atan2(yb - ya, xb - xa)); r.translate(xa, RY + ya, RZ); out.timber.push(r); } // the ridge board
  const ch = plan.items.find((p) => p.kind === 'chimney');
  out.brick.push(slab('brick', ch.x - 0.45, ch.x + 0.45, RY - 0.9, RY + 1.1, RZ - 0.35, RZ + 0.35), chamfer('brick', ch.x - 0.5, ch.x + 0.5, RY + 1.1, RY + 1.22, RZ - 0.4, RZ + 0.4, 0.02));
  if (!phone) for (const dx of [-0.2, 0.2]) { const pot = new THREE.LatheGeometry([[0.11, 0], [0.1, 0.26], [0.13, 0.3], [0.1, 0.34]].map(([r, h]) => new THREE.Vector2(r, h)), 8); pot.translate(ch.x + dx, RY + 1.22, RZ); out.brick.push(pot); }
  const n = (list) => list.reduce((k, g) => k + (g.index ? g.index.count : g.attributes.position.count) / 3, 0);
  out.stats = { frontWindowsEast: plan.windows.east, frontWindowsNorth: plan.windows.north, frontWindowsSouth: plan.windows.south, frontDoorsEast: plan.doors.east, frontDoorsNorth: plan.doors.north, frontDoorsSouth: plan.doors.south,
    roofRidgeY: plan.roofRidgeY, frontTris: n(out.brick) + n(out.timber) + n(out.granite) + n(out.slate) + n(out.lit), frontPlanTris: plan.tris, frontDraws: 2 };
  return out;
}

/**
 * sea-3, the atmosphere round (sea3-atmosphere-design-note.md, item 5): the inn fronts' far version, one painted draw.
 * The big shapes only, on the same faces and the same plan as innFrontParts: each window a dark block in a plain
 * frame with its pale sill (the lit ones keep their own lit pane, which is never swapped), the shutters and doors as
 * panels, the eaves, the barge boards, the ridge, and the roof in a few broad courses. The brick (walls, gables,
 * string courses, chimney) stays in the dock's brick draw at every distance. `tone`: { timber, granite, slate }.
 */
export function innFarParts(phone, tone) {
  const plan = innFrontPlan(phone);
  const P = [];
  const lean = Math.tan((INN.leanDeg * Math.PI) / 180);
  const up = new THREE.Vector3(0, 1, 0);
  const FACE = {
    east: { o: new THREE.Vector3(1, 0, 0), at: [INN.x1, 0, 0], a: (v) => -v },
    north: { o: new THREE.Vector3(0, 0, -1), at: [0, 0, INN.z0], a: (v) => -v },
    south: { o: new THREE.Vector3(0, 0, 1), at: [0, 0, INN.z1], a: (v) => v },
  };
  const put = (c, face, ...gs) => {
    for (const g of gs) {
      const F = FACE[face];
      if (F) {
        if (face === 'east') { const p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, p.getZ(i) + Math.max(0, p.getY(i) - INN.wallH) * lean); }
        g.applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3().crossVectors(up, F.o), up, F.o).setPosition(F.at[0], F.at[1], F.at[2]));
      }
      if (!g.attributes.normal) g.computeVertexNormals();
      P.push(paint(g, c));
    }
  };
  const block = (a, y0, w, h, m, z0, z1) => slab('timber', a - w / 2 - m, a + w / 2 + m, y0 - m, y0 + h + m, z0, z1);
  for (const it of plan.items) {
    const F = FACE[it.face]; const a = F ? F.a(it.a || 0) : 0;
    if (it.kind === 'window' || it.kind === 'transom' || it.kind === 'shop') {
      put(tone.timber, it.face, block(a, it.y0, it.w, it.h, 0.05, 0, 0.03));
      if (!it.lit) put(tone.slate, it.face, block(a, it.y0, it.w, it.h, 0, 0.03, 0.04));
      if (it.kind === 'window') { put(tone.granite, it.face, slab('bone', a - it.w / 2 - 0.08, a + it.w / 2 + 0.08, it.y0 - 0.1, it.y0 - 0.03, 0, 0.09)); if (!phone) put(tone.granite, it.face, slab('bone', a - it.w / 2 - 0.1, a + it.w / 2 + 0.1, it.y0 + it.h + 0.05, it.y0 + it.h + 0.2, 0, 0.05)); }
      if (it.kind === 'shop') put(tone.timber, it.face, slab('timber', a - it.w / 2 - 0.2, a + it.w / 2 + 0.2, it.y0 + it.h + 0.14, it.y0 + it.h + 0.44, 0, 0.05));
    } else if (it.kind === 'shutter') {
      put(tone.timber, it.face, block(a, it.y0, it.w, it.h, 0.05, 0, 0.045));
      put(tone.granite, it.face, slab('bone', a - it.w / 2 - 0.08, a + it.w / 2 + 0.08, it.y0 - 0.1, it.y0 - 0.03, 0, 0.09));
    } else if (it.kind === 'door') {
      put(tone.timber, it.face, block(a, 0, it.w, it.h, 0.06, 0, 0.045));
    } else if (it.kind === 'cornice') {
      const [lo, hi] = it.face === 'north' ? [-INN.x1, -INN.x0] : [INN.x0, INN.x1];
      put(tone.timber, it.face, slab('timber', lo, hi, it.y0, it.y0 + 0.18, 0, 0.12));
    }
  }
  const H0 = INN.wallH; const H1 = INN.eavesY; const RY = INN.ridgeY; const RZ = INN.ridgeZ;
  const ex = (y) => INN.x1 + (y - H0) * lean;
  const xm = (INN.x0 + INN.x1) / 2; const xe = ex(RY) + INN.overhang; const xw = INN.x0 - 0.1; const courses = phone ? 2 : 4;
  for (const [o, ze] of [[1, INN.z1 + INN.overhang], [-1, INN.z0 - INN.overhang]]) {
    const section = [[Math.abs(ze - RZ), H1 - 0.1 - RY], [0, 0]];
    for (const [xa, ya, xb, yb] of [[xw, 0, xm, -INN.sag], [xm, -INN.sag, xe, 0]]) {
      const run = o > 0 ? [[xa, RY + ya, RZ], [xb, RY + yb, RZ]] : [[xb, RY + yb, RZ], [xa, RY + ya, RZ]];
      put(tone.slate, null, lapped({ profile: section, strakes: courses, lap: 0.06, run, out: [0, 0, o], kind: 'steelPlate' }));
    }
    const len = Math.hypot(ze - RZ, RY - H1 + 0.1); const ang = Math.atan2(H1 - 0.1 - RY, Math.abs(ze - RZ));
    const bb = slab('timber', 0, len, -0.2, 0.02, 0, 0.05); bb.rotateZ(ang); bb.rotateY(o > 0 ? -Math.PI / 2 : Math.PI / 2); bb.translate(xe - (o > 0 ? 0.05 : 0), RY, RZ); put(tone.timber, null, bb);
  }
  for (const [xa, ya, xb, yb] of [[xw, 0, xm, -INN.sag], [xm, -INN.sag, xe, 0]]) { const r = slab('timber', 0, Math.hypot(xb - xa, yb - ya), -0.03, 0.09, -0.04, 0.04); r.rotateZ(Math.atan2(yb - ya, xb - xa)); r.translate(xa, RY + ya, RZ); put(tone.timber, null, r); }
  const geo = mergePainted(P);
  for (const g of P) g.dispose();
  return geo;
}

/** Art critique C4: a landmark at bearing `azDeg` (the same frame as cfg.glass.marks' az, 0 = north/-z) from the mast, at `dist` metres. */
function landmark(group, mast, azDeg, dist, build) {
  const rad = (azDeg * Math.PI) / 180;
  const x = mast.x + dist * Math.sin(rad);
  const z = mast.z - dist * Math.cos(rad);
  build(x, z);
}

export function buildDock(scene, cfg, { tier = dockTier({ override: 'desktop' }) } = {}) {
  const group = new THREE.Group();
  group.name = 'dock';
  group.visible = false;
  scene.add(group);

  // sea-2 R7: the engraved materials, cut once for this tier (512 px desktop, 256 phone); mapsMs is read by the pass.
  const eng = createEngraving(tier);
  const M = eng.mats;
  let mapsMs = eng.ms;
  let reducedFlash = false;
  const builders = [];
  let warned = false;
  const xz = (r) => [r.maxX - r.minX, r.maxZ - r.minZ];

  const fogColor = (cfg.dawn && cfg.dawn.fogColor) || PLATE_PAPER;
  const fog = new THREE.FogExp2(fogColor, (cfg.dawn && cfg.dawn.fog && cfg.dawn.fog.arrive) || 0.03);
  const background = new THREE.Color(fogColor);

  // art critique B1: the fill dropped about a stop so the lanterns (below), not the sky, carry the light.
  const HEMI_I = 0.4 * Math.PI; // sea-3: times zoneFillK, eased with the lights (never above this)
  const hemi = new THREE.HemisphereLight(0xcfd0c8, 0x14110f, HEMI_I * zoneFillK('quay'));
  group.add(hemi);
  // art critique B10/C10: a low, long key (about 11 degrees of elevation from the bow's quarter),
  // handed the one shadow budget once signed on (updateShadowCaster below).
  const low = new THREE.DirectionalLight(0xe8dfc0, 0.5 * Math.PI);
  low.position.set(-42, 8, 18);
  low.target.position.set(9, DECK_Y, -15);
  group.add(low);
  group.add(low.target);
  low.shadow.mapSize.set(1024, 1024);
  Object.assign(low.shadow.camera, { left: -26, right: 26, top: 20, bottom: -26, near: 1, far: 90 });

  // art critique B1: five amber pool lights at named flame sites (dockmap.js PLACES), the gangway's
  // own the shadow spot before signing on (Decisions, Numbers: "Light").
  // sea-2 R7: the pool. One gangway spot (the shadow light before signing on) and exactly five point lights,
  // created once and never added to or removed: each zone re-seats them (0.4 s cross-fade, both flash settings).
  // The visible lamp heads stay at every named flame site; they are emissive meshes and cost no light.
  const gangwayLantern = new THREE.SpotLight(OIL_AMBER, 1.6 * Math.PI, 9, 0.9, 0.5, 2);
  gangwayLantern.position.set(PLACES.sternLantern.x, 3.4, PLACES.sternLantern.z); // the ship round: the gangway's foot moved; this light did not
  gangwayLantern.target.position.set(PLACES.sternLantern.x, 0, PLACES.sternLantern.z);
  // The follow-up (DP2a): in the captain's cabin this one spot is the light through the stern windows (dockart.js SPOT_SEATS);
  // it is re-seated there and back with the five points, never made, removed or switched, so no zone's light count changes.
  // spotSlot.w: how far it follows the sky (0 at home, 1 in the cabin), cross-faded with the rest so the envelope never steps in or out
  const spotSlot = { from: spotSeatOf('quay'), to: spotSeatOf('quay'), t: RESEAT_S, base: 1.6, w: 0 }; const spotC = new THREE.Color(); const spotC2 = new THREE.Color();
  gangwayLantern.castShadow = true;
  gangwayLantern.shadow.mapSize.set(tier.shadowMap, tier.shadowMap);
  group.add(gangwayLantern, gangwayLantern.target);
  // sea-3 R27: the seats are data now (dockart.js LIGHT_SEATS, the sea-2 values; one hearth seat 0.3 m lower), and every
  // amber flame seat has a drawn lantern head (dockart.js LAMP_HEADS), built below with the rest of the cut geometry.
  const SEATS = LIGHT_SEATS;
  const slots = SEATS.quay.map((q) => {
    const light = new THREE.PointLight(q[5], q[3] * Math.PI, q[4], 2);
    light.position.set(q[0], q[1], q[2]);
    group.add(light);
    return { light, from: q.slice(), to: q.slice(), t: RESEAT_S };
  });
  let seatKey = 'quay';
  const lerpC = new THREE.Color(); const toC = new THREE.Color();
  // sea-3 R27: fog by zone, a factor on the logic's own density (dawn.js skyOf), colour held. It cross-fades with
  // the lights: 0.4 s through reseatGainAt in both flash settings, never a step (MOTION.zoneFog).
  let fogK = zoneFogK('quay'); let fogFrom = fogK; let fogTo = fogK; let fogT = RESEAT_S;
  let fillK = zoneFillK('quay'); let fillFrom = fillK; let fillTo = fillK;
  function reseat(key) {
    const seats = SEATS[key === 'pier' ? 'quay' : key] || SEATS.quay;
    if (seatKey === key) return;
    seatKey = key;
    { const to = spotSeatOf(key); if (to !== spotSlot.to) { const L = gangwayLantern; spotSlot.from = { at: [L.position.x, L.position.y, L.position.z], to: [L.target.position.x, L.target.position.y, L.target.position.z], strength: spotSlot.base, range: L.distance, angle: L.angle, penumbra: L.penumbra, decay: L.decay, colour: L.color.getHex(), w: spotSlot.w }; spotSlot.to = to; spotSlot.t = 0; } }
    fogFrom = fogK; fogTo = zoneFogK(key); fogT = 0;
    fillFrom = fillK; fillTo = zoneFillK(key);
    slots.forEach((sl, i) => {
      sl.from = [sl.light.position.x, sl.light.position.y, sl.light.position.z, sl.light.intensity / Math.PI, sl.light.distance, sl.light.color.getHex()];
      sl.to = seats[i]; sl.t = 0;
    });
  }
  function stepSeats(dt) {
    fogT = Math.min(RESEAT_S, fogT + dt);
    fogK = fogFrom + (fogTo - fogFrom) * reseatGainAt(fogT);
    fillK = fillFrom + (fillTo - fillFrom) * reseatGainAt(fogT);
    hemi.intensity = HEMI_I * Math.min(1, fillK);
    if (spotSlot.t < RESEAT_S) { // the spot's own cross-fade: place, aim, strength, reach, cone, edge and colour together
      spotSlot.t = Math.min(RESEAT_S, spotSlot.t + dt); const k = reseatGainAt(spotSlot.t); const f = spotSlot.from; const q = spotSlot.to; const L = gangwayLantern; const mix = (a, b) => a + (b - a) * k;
      L.position.set(mix(f.at[0], q.at[0]), mix(f.at[1], q.at[1]), mix(f.at[2], q.at[2])); L.target.position.set(mix(f.to[0], q.to[0]), mix(f.to[1], q.to[1]), mix(f.to[2], q.to[2]));
      spotSlot.base = mix(f.strength, q.strength); L.distance = mix(f.range, q.range); L.angle = mix(f.angle, q.angle); L.penumbra = mix(f.penumbra, q.penumbra); L.decay = mix(f.decay, q.decay);
      L.color.copy(spotC.setHex(f.colour)).lerp(spotC2.setHex(q.colour), k); spotSlot.w = mix(f.w || 0, q.breathe ? 1 : 0, k); L.intensity = spotSlot.base * Math.PI;
    }
    for (const sl of slots) {
      sl.t = Math.min(RESEAT_S, sl.t + dt);
      const k = reseatGainAt(sl.t);
      const f = sl.from; const q = sl.to;
      sl.light.position.set(f[0] + (q[0] - f[0]) * k, f[1] + (q[1] - f[1]) * k, f[2] + (q[2] - f[2]) * k);
      sl.light.intensity = (f[3] + (q[3] - f[3]) * k) * Math.PI;
      sl.light.distance = f[4] + (q[4] - f[4]) * k;
      sl.light.color.copy(lerpC.setHex(f[5])).lerp(toC.setHex(q[5]), k);
    }
  }

  // P2: Verne's other shop-window piece (R25, the hybrid ledger's own 'helmet' row) - a brass
  // diving helmet resting on the chandler's sill (dockmap.js's 'chandlerSill' box), alongside
  // the lantern above and the sill's own geometry (the dockProps loop below).
  const helmetMat = new THREE.MeshStandardMaterial({ color: VERNE_BRASS, roughness: 0.45, metalness: 0.65 });
  const chandlerSill = dockProps().find((p) => p.kind === 'chandlerSill');
  group.add(box(new THREE.SphereGeometry(0.22, 10, 8), helmetMat, chandlerSill.x, chandlerSill.maxY + 0.22, chandlerSill.z));
  group.add(box(new THREE.CylinderGeometry(0.2, 0.24, 0.12, 10), helmetMat, chandlerSill.x, chandlerSill.maxY + 0.06, chandlerSill.z));
  // K11 (the critic fix round): the brass dome on the box is this diving helmet, and it read as a bare glowing dome. It gets what
  // makes a helmet a helmet: a round glazed face port looking out over the quay, in a brass rim (the port's glass is lamp black).
  { const HY = chandlerSill.maxY + 0.24; const rim = new THREE.CylinderGeometry(0.1, 0.1, 0.05, 8); rim.rotateZ(Math.PI / 2); const m = box(rim, helmetMat, chandlerSill.x + 0.2, HY, chandlerSill.z); m.name = 'dock:helmet-port-rim'; group.add(m);
    const glass = new THREE.CylinderGeometry(0.075, 0.075, 0.056, 8); glass.rotateZ(Math.PI / 2); const g = box(glass, new THREE.MeshStandardMaterial({ color: LAMP_BLACK, roughness: 0.3 }), chandlerSill.x + 0.2, HY, chandlerSill.z); g.name = 'dock:helmet-port'; group.add(g); }

  // sea-3 R25 (02-design.md, The geometry kit): the floors are cut, not painted. The quay's cobble is domed setts
  // within the tier's band of its walkable lines (dockart.js WALK_LINES) over a lamp-black joint, the flat engraved
  // plane beyond; the pier and the tavern are boards laid one by one with the dark showing between them.
  const cut = { setts: [], boards: [], backing: [], timber: [], bone: [], brick: [] };
  const frontStats = {};
  const flatMeshes = []; const reliefMeshes = [];
  const near = nearLines(WALK_LINES, tier.settBand || 1.6);
  const outer = nearLines(WALK_LINES, tier.settOuter || 0);
  for (const zn of ZONES) {
    for (const r of zn.rects) {
      if (zn.id === 'quay') {
        // K1, the follow-up (the owner: "she still meets the paving with no water showing"): the quay's plane is cut back round her
        // berth (BERTH), so the sea itself, with its swell and its foam line, lies open between her hull and the quay's face. The plane
        // is three pieces round the notch, tiled as the one plane was (the cobble map runs on across them).
        const W = r.maxX - r.minX; const D = r.maxZ - r.minZ; const cx = (r.minX + r.maxX) / 2; const cz = (r.minZ + r.maxZ) / 2;
        const piece = (x0, x1, z0, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.translate((x0 + x1) / 2 - cx, cz - (z0 + z1) / 2, 0); // the plane's own y is the world's -z once it is laid flat
          const q = g.attributes.position; const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, (q.getX(i) + W / 2) / TILE.cobble, (q.getY(i) + D / 2) / TILE.cobble); return g; };
        const m = box(mergeGeo([piece(r.minX, r.maxX, BERTH.z, r.maxZ), piece(r.minX, BERTH.x0, r.minZ, BERTH.z), piece(BERTH.x1, r.maxX, r.minZ, BERTH.z)]), M.cobble, cx, 0, cz);
        m.rotation.x = -Math.PI / 2;
        m.receiveShadow = true;
        m.userData.flat = true; flatMeshes.push(m);
        group.add(m);
        const joints = [];
        // No sett lies over the berth's water, nor under its kerb. The setts are cut exactly as they were (the same seeded run, so every
        // other sett on the quay is the stone it was) and those over the berth are then left out of the draw, with their joints.
        const wet = (x, z) => x > BERTH.x0 - 0.1 && x < BERTH.x1 + 0.1 && z < BERTH.z + 0.12;
        const dryOnly = (g) => { if (!g) return g; const q = g.attributes.position; const ix = g.index.array; const keep = [];
          for (let i = 0; i < ix.length; i += 3) { const x = (q.getX(ix[i]) + q.getX(ix[i + 1]) + q.getX(ix[i + 2])) / 3; const z = (q.getZ(ix[i]) + q.getZ(ix[i + 1]) + q.getZ(ix[i + 2])) / 3; if (!wet(x, z)) keep.push(ix[i], ix[i + 1], ix[i + 2]); }
          g.setIndex(keep); return g; };
        const fine = dryOnly(setts({ rect: r, verts: tier.settVerts || 3, near, seed: 11, backing: joints }));
        const coarse = (tier.settOuter || 0) > (tier.settBand || 0) ? dryOnly(setts({ rect: r, verts: 3, near: (x, z) => !near(x, z) && outer(x, z), seed: 11, backing: joints })) : null;
        for (const g of [fine, coarse]) if (g) cut.setts.push(g);
        const dryJoints = joints.filter(([x0, x1, z0, z1]) => !wet((x0 + x1) / 2, (z0 + z1) / 2));
        if (dryJoints.length) cut.backing.push(jointPlane(dryJoints)); // the lamp-black joint, 1 mm over the flat plane, only under the cut setts
      } else {
        // boards across the pier (they run in x, 4 m), and along the tavern's long side
        const pk = planking({ x0: r.minX, x1: r.maxX, z0: r.minZ, z1: r.maxZ, y: 0, run: 'x', pairs: !!tier.plankPairs, gap: tier.plankGap || 0.006, seed: zn.id === 'pier' ? 3 : 5, lengths: zn.id === 'pier' ? [1.9, 4.1] : [2.4, 4.2] });
        cut.boards.push(pk.geo);
        if (pk.backing) cut.backing.push(pk.backing);
      }
    }
  }

  // The landing under the pier (dockmap.js UNDER_PIER: floor -2.4, the pier's own planking the top over it). The dock round
  // (the owner, 2026-11-30: "the surface of the sea should be about 10 feet below the dock. this will allow us room beneath
  // the dock to go see the nautilus"): the sea lies at SEA_Y now, so this floor is no longer a green plane standing for the
  // water in a closed dark box. It is a boat landing: a planked stage hung on the pier's piles 0.65 m over the water, with a
  // fascia beam round it, open to the harbour on its west side and at its end, so from it the warden looks out between the
  // piles over the sea (where the Nautilus rises). The piles run on down past it into the water. Drawn only; no collider moved.
  const UR = UNDER_PIER.rect; const LY = UNDER_PIER.floor; const FOOT_Y = SEA_Y - 0.55; // every pile and face goes this far under the surface
  const underW = UR.maxX - UR.minX; const underL = UR.maxZ - UR.minZ; const underCenterX = (UR.minX + UR.maxX) / 2; const underCenterZ = (UR.minZ + UR.maxZ) / 2;
  const landingMat = M.plank.clone(); landingMat.emissive = new THREE.Color(0x5a4330); landingMat.emissiveMap = M.plank.map || null; landingMat.emissiveIntensity = 0.22; // the same constant tar-brown wash its ceiling carries (under the 0.34 cap; no time term): no lamp stands over most of it
  const stage = box(tilePlane(new THREE.PlaneGeometry(underW, underL), underW, underL, TILE.plank), landingMat, underCenterX, LY, underCenterZ);
  stage.rotation.x = -Math.PI / 2; stage.name = 'dock:landing'; stage.receiveShadow = true;
  group.add(stage); // the pier's own planking stands at UNDER_PIER.top (0): the quay/pier zone plane above already draws it
  for (const x of [UR.minX, UR.maxX]) cut.timber.push(slab('timber', x - 0.09, x + 0.09, LY - 0.26, LY + 0.03, UR.minZ, UR.maxZ)); // the fascia down each side
  cut.timber.push(slab('timber', UR.minX, UR.maxX, LY - 0.26, LY + 0.03, UR.minZ - 0.09, UR.minZ + 0.09)); // and across its seaward end
  // the way down (the logic's own stair, UNDER_PIER.stair: from the gap in the pier's west rail, six rises of 0.4 m, steep as a
  // ship's ladder): two stringers and five open treads, a hand post at its head either side. It was never drawn before.
  { const st = UNDER_PIER.stair; const z0 = st.rect.minZ + 0.08; const z1 = st.rect.maxZ - 0.08; const drop = st.rise * st.treads; const run = st.run * st.treads;
    const len = Math.hypot(drop, run) + 0.3; const ang = Math.atan2(drop, run);
    for (const z of [z0, z1]) { const g = new THREE.BoxGeometry(len, 0.2, 0.07); g.rotateZ(ang); g.translate(st.head - run / 2, -drop / 2, z); cut.timber.push(g); }
    for (let k = 1; k < st.treads; k++) cut.timber.push(slab('timber', st.head - k * st.run - 0.15, st.head - k * st.run + 0.1, -k * st.rise - 0.045, -k * st.rise, z0, z1));
    for (const z of [z0, z1]) cut.timber.push(chamfer('timber', st.head - 0.06, st.head + 0.06, 0, 1.0, z - 0.05, z + 0.05, 0.012)); }

  // art critique B6: the quay/pier plane above is single-sided, so its underside showed fog-grey
  // sky through the stage - an explicit underside plane closes it, and pile rows frame the view.
  // sea-3 W3a: the planking's underside faces away from the sky and every lamp sits below the stringers, so it read near
  // black. Its own clone of the plank material carries a constant tar-brown wash (0.3, under the 0.34 cap; no time term).
  const underCeilMat = M.plank.clone(); underCeilMat.emissive = new THREE.Color(0x5a4330); underCeilMat.emissiveMap = M.plank.map || null; underCeilMat.emissiveIntensity = 0.3;
  const underCeil = box(tilePlane(new THREE.PlaneGeometry(underW, underL), underW, underL, TILE.plank), underCeilMat, underCenterX, UNDER_PIER.top - 0.05, underCenterZ);
  underCeil.rotation.x = Math.PI / 2; // facing down
  group.add(underCeil);
  // sea-3: the piles as before (round logs), merged into the cut timber; each pile pair now carries a chamfered cap
  // beam under the deck, and four chamfered stringers run the pier's length on the caps.
  // The dock round: every pile runs down through the landing's edge into the sea (FOOT_Y), 3.6 m of log where 2.4 stood.
  const pileH = UNDER_PIER.top - FOOT_Y;
  for (let z = UR.minZ + 1.5; z < UR.maxZ - 1; z += 2.5) {
    for (const x of [UR.minX + 0.3, UR.maxX - 0.3]) {
      const pile = new THREE.CylinderGeometry(0.18, 0.21, pileH, 9);
      const uvp = pile.attributes.uv; for (let i = 0; i < uvp.count; i++) uvp.setXY(i, uvp.getX(i) * 1.2, uvp.getY(i) * (pileH / TILE.timber));
      pile.translate(x, (UNDER_PIER.top + FOOT_Y) / 2, z); cut.timber.push(pile);
    }
    cut.timber.push(chamfer('timber', UR.minX + 0.05, UR.maxX - 0.05, UNDER_PIER.top - 0.36, UNDER_PIER.top - 0.12, z - 0.12, z + 0.12, 0.02));
  }
  for (const x of [-1.9, -0.65, 0.65, 1.9]) cut.timber.push(chamfer('timber', x - 0.07, x + 0.07, UNDER_PIER.top - 0.12, UNDER_PIER.top - 0.052, UR.minZ + 0.1, UR.maxZ - 0.1, 0.012));
  // The quay's faces (the dock round): with the sea 3.05 m down, the quay and the inn's block stand on timber and stone that
  // go down into it. The quay's seaward and east faces are a wall of timber with two walers along it and a fender pile every
  // few metres; the inn's north end and west side stand on a foundation of its own brick. All drawn only, outside every collider.
  { const face = (kind, list, x0, x1, z0, z1, top = 0) => list.push(slab(kind, x0, x1, FOOT_Y, top, z0, z1));
    const NZ = -2; const K = 0.24;
    const runs = [[-16, BERTH.x0 - K, NZ - 0.2, NZ], [BERTH.x1 + K, 16.2, NZ - 0.2, NZ], [16, 16.2, NZ, 18.2]]; // west of the berth (under the pier's root and the plank's foot too), east of it, and the east face
    for (const [x0, x1, z0, z1] of runs) {
      face('timber', cut.timber, x0, x1, z0, z1, -0.001);
      const alongX = x1 - x0 > z1 - z0;
      const waler = (a, b, c, d, e, f2) => slab('timber', a, b, c, d, e, f2); // (plain beams: the deck's view, which holds them, has no triangles to spare)
      for (const y of [-0.95, -2.25]) cut.timber.push(alongX ? waler(x0, x1, y - 0.11, y + 0.11, z0 - 0.09, z0) : waler(x1, x1 + 0.09, y - 0.11, y + 0.11, z0, z1)); // two walers, proud of the face
      const n = Math.max(1, Math.round((alongX ? x1 - x0 : z1 - z0) / 5));
      for (let k = 0; k < n; k++) { // fender piles standing against it, their heads a little over the quay's edge
        const u = (k + 0.5) / n; const px = alongX ? x0 + (x1 - x0) * u : x1 + 0.27; const pz = alongX ? z0 - 0.27 : z0 + (z1 - z0) * u;
        if (alongX && px > UR.minX - 0.6 && px < 3.8) continue; // none under the pier's root or the gangplank's foot
        if (alongX && LADDERS.some((L) => L.face === 'quay' && Math.abs(px - L.along) < 0.8)) continue; // (dock-swim) nor where a ladder stands on the face
        const h = 0.35 - FOOT_Y; const pile = new THREE.CylinderGeometry(0.15, 0.18, h, 5);
        const uvp = pile.attributes.uv; for (let i = 0; i < uvp.count; i++) uvp.setXY(i, uvp.getX(i) * 1.2, uvp.getY(i) * (h / TILE.timber));
        pile.translate(px, 0.35 - h / 2, pz); cut.timber.push(pile);
      }
    }
    face('brick', cut.brick, -16.4, -16, -6.4, NZ - 0.2); face('brick', cut.brick, -28.4, -16.4, -6.4, -6.0); face('brick', cut.brick, -28.4, -28, -6.0, 8.4); // the inn's foundation: its east wall's seaward end, its north wall, its west wall
    frontStats.quayFaceFoot = FOOT_Y; frontStats.quayFaceRuns = runs.length; frontStats.landingY = LY; frontStats.landingOverSea = LY - SEA_Y; frontStats.pileFoot = FOOT_Y; }
  // R6 item 5 closed the stage in four flat dark planes. The dock round opens it: the west side and the seaward end look out
  // over the water, and the quay's face closes the landward end. Only the east plane is left, and only while the warden is
  // under the pier (update() below): pequod.js is not drawn from down there (the under-pier zone's triangle cap), so this
  // dark wall stands in for her side beyond the gangplank's gap, from the quay's face to past her stem, down into the water.
  const backdropMat = new THREE.MeshBasicMaterial({ color: 0x100b08, side: THREE.DoubleSide });
  const hullStandIn = box(new THREE.PlaneGeometry(47, UNDER_PIER.top - FOOT_Y), backdropMat, UR.maxX + 0.5, (UNDER_PIER.top + FOOT_Y) / 2, -25.4);
  hullStandIn.rotation.y = Math.PI / 2; hullStandIn.name = 'dock:hull-stand-in'; hullStandIn.visible = false;
  group.add(hullStandIn);

  // the water is builder 0: world.js's dockProbe reads the far barrel as b0_ (sea.js), so it is guarded first
  const sea = guarded('water', () => createSea(tier, group));

  // sea-2 R13: pequod.js draws the ship (hull, deck, bulwarks, the gangway ramp on the logic's own stair, mast and yards,
  // rigging, sails, try-works, binnacle, coin). Inside its own guard: if it fails, the plain deck below stands in so the room still plays.
  // The binnacle's compass face and depth-gauge face are this file's two materials (P3, R19), handed to the ship that draws the binnacle.
  const compassFaceMat = new THREE.MeshStandardMaterial({ color: PLATE_PAPER, roughness: 0.5 });
  const gaugeFaceMat = new THREE.MeshStandardMaterial({ color: ARC_WHITE, emissive: ARC_WHITE, emissiveIntensity: 0.3, roughness: 0.4 });
  const pequod = guarded('ship', () => buildPequod(group, cfg, tier, { mats: M, sun: low, compassFaceMat, gaugeFaceMat }));
  // the dock round: the captain's cabin under her poop (cabin.js): its doors and its room hang on the ship's own group, so they are hers at cast-off and are hidden with her
  const cabin = pequod ? guarded('cabin', () => buildCabin(pequod.group, tier, { mats: M })) : null;
  const shipLocal = new Set();
  if (pequod) shipLocal.add(pequod.group);
  else {
    const dr = DECK.rect;
    const deckPlane = box(tilePlane(new THREE.PlaneGeometry(dr.maxX - dr.minX, dr.maxZ - dr.minZ), dr.maxX - dr.minX, dr.maxZ - dr.minZ, TILE.plank), M.plank, (dr.minX + dr.maxX) / 2, DECK_Y, (dr.minZ + dr.maxZ) / 2);
    deckPlane.rotation.x = -Math.PI / 2;
    group.add(deckPlane); shipLocal.add(deckPlane);
  }

  // Walls and props from dockmap.js's own boxes - one flat-coloured mesh per box, by kind.
  // sea-3: the walls merged by kind (one draw for the brick); the rails re-cut as a railing on the logic's own box:
  // chamfered timber posts every 1.8 m or less, a timber mid-rail, and a whalebone cap with a bead moulding.
  for (const b of dockWalls()) {
    if (b.kind !== 'rail') { cut.brick.push(slab('brick', b.minX, b.maxX, 0, b.h, b.minZ, b.maxZ)); continue; }
    const alongX = b.maxX - b.minX >= b.maxZ - b.minZ;
    const len = alongX ? b.maxX - b.minX : b.maxZ - b.minZ;
    const cx = (b.minX + b.maxX) / 2; const cz = (b.minZ + b.maxZ) / 2;
    const n = Math.max(1, Math.ceil(len / 1.8));
    for (let i = 0; i <= n; i++) {
      const t = (alongX ? b.minX : b.minZ) + Math.min(len - 0.06, Math.max(0.06, (len * i) / n));
      const [px, pz] = alongX ? [t, cz] : [cx, t];
      cut.timber.push(chamfer('timber', px - 0.06, px + 0.06, 0, b.h - 0.08, pz - 0.06, pz + 0.06, 0.012));
    }
    const rail = (y0, y1, half, kind, list) => list.push(alongX ? chamfer(kind, b.minX, b.maxX, y0, y1, cz - half, cz + half, 0.012) : chamfer(kind, cx - half, cx + half, y0, y1, b.minZ, b.maxZ, 0.012));
    rail(0.5, 0.58, 0.035, 'timber', cut.timber);
    rail(b.h - 0.1, b.h - 0.02, 0.08, 'bone', cut.bone);
    const capPath = alongX ? [[b.minX, b.h - 0.02, cz], [b.maxX, b.h - 0.02, cz]] : [[cx, b.h - 0.02, b.minZ], [cx, b.h - 0.02, b.maxZ]];
    cut.bone.push(moulding(capPath, 'bead', { out: [0, 1, 0], kind: 'bone', scale: 1.2 }));
  }
  // art critique C7: brass held back for the tiller (the binnacle's own part of the hybrid ledger)
  // alone, so it still reads as an intrusion there; everything else is a lifted tar brown.
  const propMat = M.timber;
  const tillerMat = new THREE.MeshStandardMaterial({ color: VERNE_BRASS, roughness: 0.5, metalness: 0.6 });
  // art critique C3: the try-works box itself carries the flame's own warmth (its light is fixed below).
  const tryworksMat = new THREE.MeshStandardMaterial({ color: TAR_BROWN, emissive: OIL_AMBER, emissiveIntensity: 0.9, roughness: 0.7 });
  for (const b of dockProps()) {
    if (pequod && (b.kind === 'tiller' || b.kind === 'tryworks' || b.kind === 'mastBase')) continue; // pequod.js draws these three
    if (b.kind === 'windlass' || b.kind === 'bell' || b.kind === 'foreMast' || b.kind === 'mizzenMast') continue; // the forecastle's furniture (the ship round): pequod.js draws them
    if (b.kind === 'bench' || b.kind === 'table') continue; // the tavern's furniture: solid here in the logic, drawn by tavern.js from the same table
    if (b.kind === 'hearth') continue; // the tavern's chimney breast (K5): solid in the logic, drawn by tavern.js to the same rectangle
    if (b.kind === 'chandler') continue; // the ship chandler (the knot board round): solid in the logic, drawn by chandlery.js where he stands
    if (b.kind === 'barkeep' || b.kind === 'bar') continue; // the Spouter-Inn's barkeep (the dock round): solid in the logic, drawn by tavern.js where he stands
    if (b.kind === 'fiddler') continue; // the Spouter-Inn's fiddler (the tavern-fiddler round): solid in the logic, drawn by fiddler.js on his sea chest
    const onDeck = b.x >= DECK.rect.minX && b.x <= DECK.rect.maxX && b.z >= DECK.rect.minZ && b.z <= DECK.rect.maxZ;
    if (b.kind !== 'tiller' && b.kind !== 'tryworks' && !onDeck) { // sea-3: the quay's props cut with chamfered edges, merged
      cut.timber.push(chamfer('timber', b.minX, b.maxX, 0, b.h, b.minZ, b.maxZ, 0.02));
      // K11 (the critic fix round): the two blocks before the inn (the knot board's stand and the chandler's sill) were plain dark
      // cubes. Each is a packing case now: a lid of paler board standing a finger proud all round, and two paler battens up its quay face.
      if (b.kind === 'knotBoard' || b.kind === 'chandlerSill') {
        cut.boards.push(slab('plank', b.minX - 0.03, b.maxX + 0.03, b.h - 0.05, b.h + 0.012, b.minZ - 0.03, b.maxZ + 0.03));
        for (const z of [b.minZ + 0.1, b.maxZ - 0.22]) cut.boards.push(slab('plank', b.maxX, b.maxX + 0.025, 0.02, b.h - 0.05, z, z + 0.12));
      }
      continue;
    }
    const mat = b.kind === 'tiller' ? tillerMat : b.kind === 'tryworks' ? tryworksMat : propMat;
    const mesh = fromAabb(b, mat, onDeck ? DECK_Y : 0, TILE.timber);
    group.add(mesh);
  }

  // K1 (the critic fix round, "she must float"; re-cut in the follow-up): the quay's own plane ran on under her stern (the logic's quay
  // reaches z -2 and her transom stands at z 0), so her hull came straight down onto the paving. The plane is now cut back round her
  // berth (BERTH, above): open sea lies between her and the quay. Round the notch runs a timber kerb whose outer face drops past the
  // water (the quay's face), and her two rope fenders hang in the gap (pequod.js). Drawn only: no collider, no light. The warden cannot
  // reach the notch: the stern's own boxes hold his middle 0.4 m off them, which is on the paving everywhere (tests/shipround.test.js).
  { const K = 0.24; const y0 = SEA_Y - 0.55; const y1 = 0.05; // (the dock round: the faces go down past the new sea, 3.05 m below)
    for (const [x0, x1, z0, z1] of [[BERTH.x0 - K, BERTH.x1 + K, BERTH.z, BERTH.z + K], [BERTH.x0 - K, BERTH.x0, -2, BERTH.z], [BERTH.x1, BERTH.x1 + K, -2, BERTH.z]]) { // along the quay's edge before her transom, and down each side of the berth
      cut.timber.push(slab('timber', x0, x1, y0, 0, z0, z1)); // the quay's face, down past the water
      cut.bone.push(slab('bone', x0, x1, 0, y1, z0, z1)); // a pale kerb on it (the quay rails' own whalebone), so the edge is plain against the dark water
    }
    frontStats.berthOpen = 1; frontStats.berthX0 = BERTH.x0; frontStats.berthX1 = BERTH.x1; frontStats.berthZ = BERTH.z; }

  // art critique C8: a lit door, two windows, a sign and a poster on the tavern facade, and a
  // lantern post at the gangway foot - wayfinding for two stations with no figure built this pass.
  const windowMat = new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.2 });
  const signMat = new THREE.MeshStandardMaterial({ color: TAR_BROWN, roughness: 0.8 });
  // R6 item 4 (C2): double-sided - the three lay tickets below are flat planes with no rotation
  // (local normal +Z), so from the bar's front (the player stands at lower z, looking toward +z)
  // a single-sided material showed their backface and culled them to nothing.
  const posterMat = new THREE.MeshStandardMaterial({ color: PLATE_PAPER, roughness: 0.6, side: THREE.DoubleSide });
  const tavernFrontX = TAVERN_DOOR.rect.minX - 0.05;
  // The dock round (the owner, 2026-11-30: the door "should behave more like the castle doors, right now they don't look
  // solid like a door should"; "pair", "as i walk up", "small bounce"). The black card is gone. The doorway is 2.4 m wide
  // (the logic's walls are longer; they are drawn from its boxes) and hung with a PAIR of planked oak leaves, the castle's
  // own leaf (doorleaf.js leafParts): boards with a seam at each edge, three short iron strap hinges, each leaf in its own
  // hinge group. The swing is the sim's (logic/dock.js stepDoor, sim.waves.door.angle) and update() below turns the hinges
  // to it, so what is drawn is what stops the warden. The Aronnax bill is tacked to the north leaf's quay face (it hung in
  // the air in the doorway); the south leaf carries an iron thumb latch; on the desktop tier each leaf has a small glazed
  // light of four panes. Round the opening: a timber head board under the lintel, a pale stone threshold, and a casing
  // on the room's face. A constant wash of each surface's own colour (0.22, under the 0.34 cap, no time term) keeps the
  // planks readable in the frontage's shade, as the sailors' cloth is kept. No light is added.
  const leafMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85, metalness: 0 });
  leafMat.onBeforeCompile = (shader) => { shader.fragmentShader = shader.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * 0.22;'); };
  leafMat.customProgramCacheKey = () => 'inn-door-leaf';
  const innDoor = { hinges: [], tris: 0, angle: 0 };
  { const F = tavernLeafFrame(); const L = TAVERN_LEAF; const desktop = tier.name !== 'phone'; let seed = 40; // (the phone tier leaves off the pintles' knuckles and the bill's tacks)
    const lbox = (x, y, z, w, h, d, hex, _turn, vary) => tint(new THREE.BoxGeometry(w, h, d).translate(x, y, z), hex, vary, seed++);
    const OAK = 0x5a3d24; const IRON = 0x15120f; const QUAY = -1; // a leaf's quay face is its -z (it swings into the room, +z of its own frame)
    for (const side of [0, 1]) {
      // a warm oak, lighter than the castle's (an inn's door, not a keep's), on the castle's boards; strap hinges 0.7 m long from the hinge edge; no ring
      const parts = leafParts(F, { ...L, ring: null }, lbox, { strapLen: 0.7, ring: false, tone: { board: OAK, strap: IRON } });
      if (desktop) for (const yy of [0.35, L.h * 0.5, L.h - 0.35]) parts.push(lbox(0.02, yy, QUAY * 0.045, 0.07, 0.13, 0.06, IRON, 0, 0.1)); // the pintle's knuckle at each strap
      if (side === 0) { // the Aronnax bill, tacked flat to the leaf (D4)
        parts.push(lbox(0.62, 1.42, QUAY * (L.board / 2 + 0.006), 0.5, 0.7, 0.008, PLATE_PAPER, 0, 0.06));
        if (desktop) for (const [dx, dy] of [[-0.22, 0.32], [0.22, 0.32], [-0.22, -0.32], [0.22, -0.32]]) parts.push(lbox(0.62 + dx, 1.42 + dy, QUAY * (L.board / 2 + 0.012), 0.02, 0.02, 0.008, IRON, 0, 0)); // four tacks
      } else { // a Suffolk thumb latch by the meeting edge (D5): a back plate, a grip standing off it, a thumb piece
        const u = F.length - 0.13;
        parts.push(lbox(u, 1.05, QUAY * (L.board / 2 + 0.008), 0.045, 0.24, 0.012, IRON, 0, 0.1));
        parts.push(lbox(u, 1.03, QUAY * (L.board / 2 + 0.05), 0.022, 0.13, 0.022, IRON, 0, 0.1));
        for (const dy of [-0.065, 0.065]) parts.push(lbox(u, 1.03 + dy, QUAY * (L.board / 2 + 0.03), 0.022, 0.022, 0.05, IRON, 0, 0.1));
        parts.push(lbox(u, 1.13, QUAY * (L.board / 2 + 0.03), 0.04, 0.012, 0.05, IRON, 0, 0.1));
      }
      if (desktop) { // a small glazed light of four panes high in each leaf, on both faces (the room's lamp glow behind it is its colour, by the wash)
        for (const f of [-1, 1]) {
          parts.push(lbox(F.length / 2, 1.78, f * (L.board / 2 + 0.004), 0.44, 0.34, 0.006, 0x8a6a34, 0, 0.05));
          parts.push(lbox(F.length / 2, 1.78, f * (L.board / 2 + 0.01), 0.46, 0.022, 0.012, IRON, 0, 0), lbox(F.length / 2, 1.78, f * (L.board / 2 + 0.01), 0.022, 0.36, 0.012, IRON, 0, 0));
        }
      }
      let geo = mergeTinted(parts); for (const g of parts) g.dispose();
      if (side === 1) { geo = geo.scale(-1, 1, 1); if (geo.index) geo.index.array.reverse(); else { const q = geo.attributes; for (const k of Object.keys(q)) { const a = q[k].array; const n = q[k].itemSize; for (let i = 0; i + 3 * n <= a.length; i += 3 * n) for (let j = 0; j < n; j++) { const t = a[i + n + j]; a[i + n + j] = a[i + 2 * n + j]; a[i + 2 * n + j] = t; } } } geo.computeVertexNormals(); }
      const hinge = new THREE.Group(); hinge.name = `dock:inn-door-${side === 0 ? 'north' : 'south'}`;
      const m = new THREE.Mesh(geo, leafMat); m.name = 'dock:inn-door-leaf'; m.castShadow = true; m.receiveShadow = true; hinge.add(m);
      const pose = tavernLeafPose(side, 0); hinge.position.set(pose.hx, 0, pose.hz); hinge.rotation.y = pose.rotY;
      group.add(hinge); innDoor.hinges.push(hinge);
      innDoor.tris += (geo.index ? geo.index.count : geo.attributes.position.count) / 3;
    }
    // the frame (D2): the head board under the lintel, the threshold, and a casing on the room's face clear of the open leaves
    const r = TAVERN_DOOR.rect;
    cut.timber.push(chamfer('timber', -16.4, -16, L.h + 0.01, 2.3, r.minZ, r.maxZ, 0.015));
    cut.bone.push(chamfer('bone', -16.46, -15.9, 0, 0.035, r.minZ, r.maxZ, 0.012));
    for (const z of [r.minZ - 0.2, r.maxZ + 0.08]) cut.timber.push(chamfer('timber', -16.46, -16.4, 0, 2.36, z, z + 0.12, 0.012));
    cut.timber.push(chamfer('timber', -16.46, -16.4, 2.36, 2.48, r.minZ - 0.2, r.maxZ + 0.2, 0.012));
    frontStats.innDoorLeaves = 2; frontStats.innDoorWidth = r.maxZ - r.minZ; frontStats.innDoorTris = innDoor.tris; }
  // sea-3 wave 3 (the owner's W2a): the Spouter-Inn's fronts. Brick and timber join the cut draws below; the granite trim
  // and the slate roof (with the dark glass) are the two new draws; the one lit upper window shares the shipped window
  // material (constant, nothing writes it) and one draw with the two ground windows, which stay as they were.
  let fronts = null;
  try { fronts = innFrontParts(tier.name === 'phone'); } catch (err) { console.warn('the inn\'s fronts are not drawn:', err && err.message); }
  // The wave-3 fix round (the owner's call on wave 3's finding): the two lit ground windows sat inside the wall's
  // thickness and showed only from the room. Each is now one lit pane through the wall, from where it always stood
  // inside to GROUND_LIT_PROUD (0.05 m, under the 0.10 m limit below 2.2 m) proud of the quay face, in a plain timber
  // frame with a cross bar and a sill there, so the inn shows two lit windows to the quay. The shipped window material
  // at its shipped constant; no collider changes (the wall's own box is as it was) and no light is added.
  const wallQuayX = INN.x1; const litX0 = tavernFrontX - 0.04; const litX1 = wallQuayX + GROUND_LIT_PROUD;
  const litWindows = [-2.4, 2.4].map((dz) => new THREE.BoxGeometry(litX1 - litX0, 1.0, 0.8).translate((litX0 + litX1) / 2, 2.0, (TAVERN_DOOR.rect.minZ + TAVERN_DOOR.rect.maxZ) / 2 + dz));
  for (const dz of [-2.4, 2.4]) { const z = (TAVERN_DOOR.rect.minZ + TAVERN_DOOR.rect.maxZ) / 2 + dz; const fx0 = wallQuayX; const fx1 = wallQuayX + GROUND_LIT_FRAME;
    for (const zz of [z - 0.45, z + 0.4]) cut.timber.push(slab('timber', fx0, fx1, 1.45, 2.55, zz, zz + 0.05)); // the frame's sides
    for (const yy of [1.45, 2.5]) cut.timber.push(slab('timber', fx0, fx1, yy, yy + 0.05, z - 0.45, z + 0.45)); // head and foot
    cut.timber.push(slab('timber', fx0, fx1 - 0.01, 1.98, 2.02, z - 0.4, z + 0.4), slab('timber', fx0, fx1 - 0.01, 1.5, 2.5, z - 0.02, z + 0.02)); // the cross bar: four lights
    cut.timber.push(chamfer('timber', fx0, wallQuayX + 0.1, 1.39, 1.45, z - 0.5, z + 0.5, 0.012)); // the sill, 0.10 m proud
  }
  frontStats.groundLitWindowsQuay = 2; frontStats.groundLitProud = GROUND_LIT_PROUD; frontStats.groundLitFrameProud = 0.1;
  if (fronts) litWindows.push(...fronts.lit);
  // (the atmosphere round: the fronts' timber is its own draw now, so the inn's fine carving can give way to its far version; the brick stays with the dock's)
  if (fronts) { cut.brick.push(...fronts.brick); Object.assign(frontStats, fronts.stats); }
  const litMesh = new THREE.Mesh(mergeGeo(litWindows), windowMat); litMesh.name = 'dock:lit-windows'; group.add(litMesh);
  const graniteMat = M.bone.clone(); graniteMat.color = new THREE.Color(0xa9acaa); graniteMat.roughness = 0.95; // pale grey, matte: the one new tone
  const slateMat = M.steelPlate.clone(); slateMat.color = new THREE.Color(0x70757c); slateMat.metalness = 0; slateMat.roughness = 0.9; // lamp-black with a cool hatch
  group.add(box(new THREE.BoxGeometry(0.15, 0.6, 1.0), signMat, tavernFrontX - 0.3, 3.0, (TAVERN_DOOR.rect.minZ + TAVERN_DOOR.rect.maxZ) / 2));
  // (the dock round, D4: the poster no longer hangs in the doorway; it is tacked to the door's north leaf, above)
  // sea-3: the gangway-foot lamp post is now the 'spot' head's post (LAMP_HEADS). The tavern's door gets a brick
  // lintel over its opening and an ogee surround on the quay face (the bracket lantern hangs off the lintel).
  const DR = TAVERN_DOOR.rect;
  cut.brick.push(slab('brick', -16.4, -16, 2.3, 3.2, DR.minZ, DR.maxZ));
  cut.timber.push(moulding([[-16, 0, DR.minZ - 0.04], [-16, 2.34, DR.minZ - 0.04], [-16, 2.34, DR.maxZ + 0.04], [-16, 0, DR.maxZ + 0.04]], 'ogee', { out: [1, 0, 0], side: 'right', scale: 1.4 })); // (the dock round: round the 2.4 m opening, on the brick, so the surround, the transom and the leaves share one width)

  // sea-3 R27: the lantern heads. The harbour's in three draws and a halo draw; the ship's (on the hull and the deck,
  // x >= 3.5: they stay with the ship at cast-off, as the shipped lanterns did) in their own, fixed.
  const ironMat = new THREE.MeshStandardMaterial({ color: LAMP_BLACK, roughness: 0.55, metalness: 0.3 });
  const glassMat = new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.6, roughness: 0.4 });
  let haloTex = null;
  try { haloTex = haloTexture(); } catch (err) { console.warn('the lamp halos are not drawn:', err && err.message); }
  const haloMat = new THREE.PointsMaterial({ color: OIL_AMBER, map: haloTex, size: BAR.light.halo.size, sizeAttenuation: true, transparent: true, opacity: BAR.light.halo.opacity, blending: THREE.AdditiveBlending, depthWrite: false });
  const haloMeshes = [];
  for (const shipSide of [false, true]) {
    const heads = LAMP_HEADS.filter((h) => (h.at[0] >= 3.5) === shipSide);
    const parts = lampHeadParts(heads);
    const fixed = (m) => { if (shipSide) { m.userData.fixed = true; shipLocal.add(m); } m.userData.relief = true; reliefMeshes.push(m); group.add(m); return m; };
    if (parts.timber.length) fixed(new THREE.Mesh(mergeGeo(parts.timber), M.timber)).name = 'dock:lamp-posts';
    if (parts.iron.length) fixed(new THREE.Mesh(mergeGeo(parts.iron), ironMat)).name = 'dock:lamp-iron';
    if (parts.glass.length) fixed(new THREE.Mesh(mergeGeo(parts.glass), glassMat)).name = 'dock:lamp-glass';
    if (haloTex && parts.halos.length) {
      const hg = new THREE.BufferGeometry(); hg.setAttribute('position', new THREE.Float32BufferAttribute(parts.halos.flat(), 3));
      const pts = new THREE.Points(hg, haloMat); pts.name = 'dock:lamp-halos';
      hg.computeBoundingSphere(); hg.boundingSphere.radius += BAR.light.halo.size; // the atmosphere round: left out of the frame by its own sphere, which holds every halo's whole disc
      if (shipSide) { pts.userData.fixed = true; shipLocal.add(pts); }
      haloMeshes.push(pts); group.add(pts);
    }
  }

  // the cut geometry, one draw a material
  const cutMesh = (list, mat, name, relief = true) => {
    if (!list.length) return null;
    const m = new THREE.Mesh(mergeGeo(list), mat); m.name = name; m.receiveShadow = true;
    if (relief) { m.userData.relief = true; reliefMeshes.push(m); } else { m.userData.flat = true; flatMeshes.push(m); }
    group.add(m); return m;
  };
  const jointMat = new THREE.MeshBasicMaterial({ color: LAMP_BLACK });
  // The ship round: the forecastle and the poop are walked now, and from them the whole quay lies in view 28 m off and more,
  // or wholly under the eye's lower edge. The cut setts and their joints (half the quay's triangles) are one near version
  // with no far mesh: the flat cobble plane under them is what is left when they fade (the atmosphere round's dithered
  // cross-fade, one second, latched), and their own box, not a sphere, leaves them out of a frame that cannot hold them.
  const QUAY = ZONES.find((zn) => zn.id === 'quay').rects[0];
  const settTiles = [];
  const settLod = createLod([[QUAY.minX, QUAY.maxX, 0, 0.3, QUAY.minZ, QUAY.maxZ]]); // (post-merge: the whole quay's, for the probe; the tiles below fade each by its own)
  const settBand = ATMO.lod.setts[tier.name === 'phone' ? 'phone' : 'desktop'];
  // post-merge (the brief's item 2, the phone caps): the setts and their joints are cut into SETT_TILES tiles, one draw a
  // tile and material, each with its own fade from its own box (the same band, the same dithered one-second cross-fade to
  // the flat cobble plane): the setts give way tile by tile with the eye's distance, not all at once with the quay's
  // nearest edge, and the frustum leaves out the tiles a view cannot hold. From inside the inn, door open, only the tiles
  // seen through the doorway are drawn (settPortal).
  const jointTiles = cut.backing.length ? splitTiles(mergeGeo(cut.backing), QUAY, SETT_TILES) : [];
  const settGeoTiles = cut.setts.length ? splitTiles(mergeGeo(cut.setts), QUAY, SETT_TILES) : [];
  for (let k = 0; k < SETT_TILES[0] * SETT_TILES[1]; k++) {
    if (!jointTiles[k] && !settGeoTiles[k]) continue;
    const i = k % SETT_TILES[0]; const j = Math.floor(k / SETT_TILES[0]);
    const tx = (QUAY.maxX - QUAY.minX) / SETT_TILES[0]; const tz = (QUAY.maxZ - QUAY.minZ) / SETT_TILES[1];
    const lod = createLod([[QUAY.minX + i * tx, QUAY.minX + (i + 1) * tx, 0, 0.3, QUAY.minZ + j * tz, QUAY.minZ + (j + 1) * tz]]);
    const tile = { lod, meshes: [], box: null };
    for (const [geo, mat, name] of [[jointTiles[k], lodFade(jointMat.clone(), lod.fade, 'near'), 'dock:joints'], [settGeoTiles[k], lodFade(M.cobble.clone(), lod.fade, 'near'), 'dock:setts']]) {
      if (!geo) { mat.dispose(); continue; }
      const m = new THREE.Mesh(geo, mat); m.name = name; m.receiveShadow = true; m.userData.relief = true; reliefMeshes.push(m); group.add(m);
      geo.computeBoundingBox(); if (tile.box) tile.box.union(geo.boundingBox); else tile.box = geo.boundingBox.clone();
      lod.near(m); tile.meshes.push(m);
    }
    settTiles.push(tile);
  }
  cutMesh(cut.boards, M.plank, 'dock:boards');
  { const mark = buildChalkMark(THREE); if (mark) group.add(mark); } // quay-fixes R7: one quad, one texture, no solid (named with the boards: hidden with the land)
  cutMesh(cut.timber, M.timber, 'dock:timber-cut');
  cutMesh(cut.bone, M.bone, 'dock:bone-cut');
  cutMesh(cut.brick, M.brick, 'dock:brick', false);
  // The atmosphere round (sea3-atmosphere-design-note.md, item 5): the inn's carved fronts (timber, granite trim, slate
  // roof) are the near version; one painted draw of the big shapes is the far one. They cross-fade by a dither over the
  // band dockart.js lodBand gives (inside the fog), each pixel drawn by one of the two, so nothing pops. The lit windows
  // and the brick are in neither: they are drawn the same at every distance.
  const innLod = createLod([[INN.x0, INN.x1, 0, INN.ridgeY, INN.z0, INN.z1]]);
  const innNear = []; let innFar = null; let innFarTris = 0; let innNearTris = 0;
  if (fronts) {
    const innTimberMat = lodFade(M.timber.clone(), innLod.fade, 'near'); lodFade(graniteMat, innLod.fade, 'near'); lodFade(slateMat, innLod.fade, 'near');
    const innTimberGeo = fronts.timber;
    innNear.push(cutMesh(innTimberGeo, innTimberMat, 'dock:inn-timber'));
    innNear.push(cutMesh(fronts.granite, graniteMat, 'dock:inn-granite'), cutMesh(fronts.slate, slateMat, 'dock:inn-slate'));
    try {
      const farGeo = innFarParts(tier.name === 'phone', { timber: meanTone(M.timber, 0x30241a), granite: meanTone(graniteMat, 0x8c8f8d), slate: meanTone(slateMat, 0x2a2d30) });
      innFar = new THREE.Mesh(farGeo, lodFade(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9 }), innLod.fade, 'far')); innFar.name = 'dock:inn-far';
      group.add(innFar); innFarTris = (farGeo.index ? farGeo.index.count : farGeo.attributes.position.count) / 3;
    } catch (err) { console.warn('the inn\'s far version is not drawn:', err && err.message); }
    for (const m of innNear) if (m) innNearTris += (m.geometry.index ? m.geometry.index.count : m.geometry.attributes.position.count) / 3;
  }

  // sea-2 R14: tavern.js draws the inside (ceiling, bar, jaw arch, hearth, lamps, tickets, four sailors, smoke); inside its own guard,
  // with a plain ceiling standing in if it fails so the room still reads as an interior.
  const tavernRect = ZONES.find((z) => z.id === 'tavern').rects[0];
  const tavern = guarded('tavern', () => buildTavern(group, cfg, tier, { mats: M }));
  if (!tavern) {
    const ceiling = box(tilePlane(new THREE.PlaneGeometry(tavernRect.maxX - tavernRect.minX, tavernRect.maxZ - tavernRect.minZ), tavernRect.maxX - tavernRect.minX, tavernRect.maxZ - tavernRect.minZ, TILE.plank), M.plank, (tavernRect.minX + tavernRect.maxX) / 2, 3.2, (tavernRect.minZ + tavernRect.maxZ) / 2);
    ceiling.rotation.x = Math.PI / 2;
    group.add(ceiling);
  }

  // art critique C4: two landmarks at the coin's own bearings (cfg.glass.marks), so the sightline
  // puzzle has something to sight even without the telescope mask. The try-works (built above,
  // PLACES.tryworks) already stands at bearing 0 - the flame mark - unchanged.
  const marks = cfg.glass && cfg.glass.marks;
  const lighthouseMat = new THREE.MeshStandardMaterial({ color: PLATE_PAPER, roughness: 0.6 });
  const lighthouseTop = new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.5 });
  const churchMat = new THREE.MeshStandardMaterial({ color: TAR_BROWN, roughness: 0.8 });
  const vaneMat = new THREE.MeshStandardMaterial({ color: VERNE_BRASS, roughness: 0.5, metalness: 0.6 });
  if (marks) {
    // K4 (the critic fix round): behind the casks the two marks were flat-topped, untapered slabs and read as tower blocks. The
    // lighthouse tapers to 60 % of its foot at its head, carries a gallery ring, and over it a lantern room with a lit head (the
    // shipped emissive material: no light is added) under a dark cap. The other mark is the church whose weathercock the coin's
    // "cock" answers to (script.js: "cock on the weathervane"), so it is not made a ship's mast: it is a meeting-house steeple
    // now, a tower, a narrower belfry stage and a spire, with the brass cock on its point where the puzzle has always had it.
    landmark(group, PLACES.mast, marks.tower.az, 90, (x, z) => {
      const g = [new THREE.CylinderGeometry(0.96, 1.6, 16, 10, 1, true).translate(x, DECK_Y + 8, z), // the shaft: 1.6 m at the foot, 0.96 m at the head
        new THREE.CylinderGeometry(1.42, 1.3, 0.3, 8).translate(x, DECK_Y + 16.15, z)]; // the gallery
      const tower = new THREE.Mesh(mergeGeo(g), lighthouseMat); tower.name = 'dock:lighthouse'; group.add(tower);
      const lit = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.72, 1.3, 8, 1, true).translate(x, DECK_Y + 16.95, z), lighthouseTop); lit.name = 'dock:lighthouse-lantern'; group.add(lit); // the lantern room, lit
      const cap = new THREE.Mesh(new THREE.ConeGeometry(0.95, 0.9, 8).translate(x, DECK_Y + 18.05, z), churchMat); cap.name = 'dock:lighthouse-cap'; group.add(cap);
    });
    landmark(group, PLACES.mast, marks.cock.az, 80, (x, z) => {
      const spire = new THREE.ConeGeometry(1.15, 5.2, 4, 1, true); spire.rotateY(Math.PI / 4);
      const g = [new THREE.BoxGeometry(3, 9, 3).translate(x, DECK_Y + 4.5, z), new THREE.BoxGeometry(2.1, 2.2, 2.1).translate(x, DECK_Y + 10.1, z), spire.translate(x, DECK_Y + 13.8, z)]; // tower, belfry stage, spire
      const steeple = new THREE.Mesh(mergeGeo(g), churchMat); steeple.name = 'dock:steeple'; group.add(steeple);
      group.add(box(new THREE.BoxGeometry(0.8, 0.12, 0.12), vaneMat, x, DECK_Y + 16.5, z));
    });
  }

  // Water: sea.js is one plane (sea-2 R9) and replaces the three planes and the backdrop; it is added below, guarded.

  // sea-2 wave 1: the builders, each inside its own guard (a failed part is absent and warns once; the room still plays).
  const cast = guarded('cast', () => buildCast(group, { tier, mats: M, figureMat: eng.figureMaterial(), faceMat: eng.figureMaterial('face'), glossMat: eng.figureMaterial('gloss') })); // sea-3 R24: the tier it holds, and the figures' one hatched material
  const nautilus = guarded('creature', () => createNautilus(tier, group, { mats: M, light: slots[4].light })); // sea-3 log-nautilus: the pool's last seat (a fill in every zone, never the lamp the warden stands under) is the one re-seated to the creature's ports, and only as its dim glow comes up
  const iron = guarded('iron', () => createIron({ tier }));
  // The log's whaleboat (the follow-up, DP4a iii; dockmap.js LOG_BOAT): one of the ship's own boats (pequod.js whaleboat(), 40
  // triangles, in the same paint), afloat along the landing's west edge with her keel 0.18 m under the surface, made fast
  // head and stern to two of the landing's piles. It was in the rules and never drawn. One draw; her painters ride in it. (Guarded last, so no builder's probe index moves.)
  const logBoat = guarded('log boat', () => {
    const LB = LOG_BOAT; const keel = SEA_Y - 0.18; const tex = boatPaint();
    const mat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.85, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: BOAT_WASH , side: THREE.DoubleSide }); // (open: her inside is seen)
    // She lies open (the ship's boats on their davits are covered): the cover's ribbon, the builder's last 8 triangles, is
    // left off, and the eye looks down into her from the landing and the pier: four thwarts, the bottom boards, a pair of
    // oars along the thwarts, and the log itself, a pale book on the stern sheets. Every part takes a row of the boat's paint.
    let hull = whaleboat(); const COVER_TRIS = 8;
    if (hull.index) hull.setIndex(Array.from(hull.index.array).slice(0, hull.index.count - COVER_TRIS * 3));
    else { const cut = hull.attributes.position.count - COVER_TRIS * 3; const g2 = new THREE.BufferGeometry(); for (const k of Object.keys(hull.attributes)) { const at = hull.attributes[k]; g2.setAttribute(k, new THREE.BufferAttribute(at.array.slice(0, cut * at.itemSize), at.itemSize)); } hull.dispose(); hull = g2; }
    hull.translate(LB.x, keel, LB.z);
    const parts = [hull];
    const row = (g, v) => { const uv = g.attributes.uv; for (let k = 0; k < uv.count; k++) uv.setXY(k, 0.5, v); return g; };
    const halfAt = (t) => (BOAT.beam / 2) * (1 - Math.pow(Math.abs(t), 2.4)) + 0.02; const L2 = BOAT.len / 2;
    for (const t of [-0.56, -0.2, 0.16, 0.52]) { const h = halfAt(t) * 0.93; const z = LB.z + t * L2; parts.push(row(slab('timber', LB.x - h, LB.x + h, keel + 0.33, keel + 0.37, z - 0.11, z + 0.11), 0.94)); } // the thwarts, scrubbed pale
    parts.push(row(slab('timber', LB.x - 0.4, LB.x + 0.4, keel + 0.1, keel + 0.13, LB.z - L2 * 0.72, LB.z + L2 * 0.72), 0.865)); // the bottom boards, dark and wet
    for (const sx of [-0.2, 0.26]) parts.push(row(strand('timber', [LB.x + sx, keel + 0.4, LB.z - L2 * 0.62], [LB.x + sx + 0.05, keel + 0.4, LB.z + L2 * 0.5], 0.028, 5), 0.94)); // two oars, shipped along the thwarts
    // (sea-3 log-nautilus: the log itself is no longer merged into her: it is harpoonview.js createIron's own book, LOG_REST, which
    // lies on her after thwart until the line hauls it up and into the warden's hand, and is gone from her after)
    for (const s of [-1, 1]) { // a painter from each end's stem head up to the landing's edge
      const rope = strand('tarredRope', [LB.x, keel + BOAT.depth + 0.2, LB.z + s * (BOAT.len / 2 - 0.1)], [UR.minX + 0.05, LY + 0.02, LB.z + s * (BOAT.len / 2 + 0.6)], 0.02, 4);
      parts.push(row(rope, 0.03)); // the keel's tar row of the boat's paint: a dark, tarred line
    }
    const geo = mergeGeo(parts); for (const g of parts) g.dispose();
    const mesh = new THREE.Mesh(geo, mat); mesh.name = 'dock:log-boat'; group.add(mesh);
    return { mesh, tris: geo.index ? geo.index.count / 3 : geo.attributes.position.count / 3, probe: () => ({ logBoatX: LB.x, logBoatZ: LB.z, logBoatKeel: keel, logBoatOffLanding: UR.minX - (LB.x + BOAT.beam / 2) }), dispose() { geo.dispose(); mat.dispose(); tex.dispose(); } };
  });
  if (iron) { group.add(iron.group); if (iron.logGroup) group.add(iron.logGroup); } // (sea-3 log-nautilus) the log's own group: on the boat's thwart, on the line, in hand
  // The contest feedback round (the owner, 2026-11-30): Ned's own iron marks the live cask (harpoonview.js createNedIron).
  // Guarded last, so no builder's probe index moves.
  const nedIron = guarded('ned iron', () => createNedIron({ tier }));
  if (nedIron) group.add(nedIron.group);
  // The knot board round (the owner, 2026-11-30: "ther is no sign, clue or shopkeeper"): the chandler's knot board with its six
  // knots, his hanging sign and the chandler himself (chandlery.js). Guarded last, so no builder's probe index moves.
  const chandlery = guarded('chandlery', () => buildChandlery(group, tier));
  // The clippings round (the owner, 2026-11-30: "the newspaper clippings are not visible"): the four clippings E reads, the first on the
  // inn's quay face, the other three in the tavern's own group (clippings.js). Guarded last, so no builder's probe index moves.
  const clippings = guarded('clippings', () => buildClippings(group, tavern && tavern.group, tier));
  // dock-swim (the owner, 2026-11-30: fall in and swim to a ladder): the five ladders and the splash (dockladders.js). Guarded last, so no builder's probe index moves.
  const ladders = guarded('ladders', () => buildLadders(group));
  // The dock back-view round (the owner, 2026-11-30 21:40 PST): the yard he came from, seen south across the basin from behind her stern (dockvista.js). After the chandlery, so no builder's probe index moves.
  const backview = guarded('backview', () => buildDockVista(group, tier, { phone: tier.name === 'phone' }));

  // sea-3, the atmosphere round: the sky dome, the fog sheets and the ground fog, the gulls, and the clock the light
  // envelope and the fog's density ride (atmosphere.js). It makes no light; if it fails the plain fog-grey sky stands.
  let atmo = null;
  try { atmo = createAtmosphere(tier, group, { fogHex: fogColor }); builders.push({ setReducedFlash: (v) => atmo.setReducedFlash(v) }); fanFlash(atmo); }
  catch (err) { console.warn('the dock\'s sky and fog are not drawn:', err && err.message); atmo = null; }

  // art critique B8, B9: everything the harbour owns (the quay, the wharf street, the tavern, the
  // pier and its rails, the wayfinding lights, the water) is not yet attached directly to `group`
  // above for these three things - reparent them under one node so cast-off can slide the harbour
  // away from the still, level ship without moving the ship itself. Collected by object identity,
  // not rebuilt, so nothing above needs to know about this.
  const harbour = new THREE.Group();
  harbour.name = 'dock:harbour';
  group.add(harbour);
  for (const child of [...group.children]) {
    if (child === harbour || child.isLight || child.userData.fixed || shipLocal.has(child)) continue;
    if (child.position.z <= DECK.rect.minZ - 0.5 || (child.position.x < DECK.rect.minX - 0.5)) { harbour.add(child); }
  }
  // the inn's two versions, now that they stand where they will be drawn from (if the far one failed, the near one is simply always drawn)
  group.updateWorldMatrix(true, true);
  if (innFar) { for (const m of innNear) if (m) innLod.near(m); innLod.far(innFar); }
  const tierName = tier.name === 'phone' ? 'phone' : 'desktop';
  // every material the dock draws with takes the fog's slow variation in space (distance.js fogNoiseOn); the strength is zero until the atmosphere's clock runs
  let fogNoiseMats = 0;
  try { if (atmo) fogNoiseMats = fogNoiseUnder(group); } catch (err) { console.warn('the fog stays even:', err && err.message); }
  let innBand = lodBand('inn', tierName); let lastCamera = null; let lastDensity = (cfg.dawn && cfg.dawn.fog && cfg.dawn.fog.arrive) || 0.03;

  function apply(renderer) {
    group.visible = true;
    scene.fog = fog;
    scene.background = background;
    renderer.setClearColor(fogColor);
    renderer.shadowMap.enabled = true; // art critique C10: one shadow light (the gangway lantern, then the low sun)
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  function hide() { group.visible = false; harbour.position.set(0, 0, 0); if (nautilus) nautilus.hide(); slots[0].light.intensity = 0; innLod.reset(); settLod.reset(); for (const t of settTiles) t.lod.reset(); if (pequod && pequod.resetLod) pequod.resetLod(); if (atmo) atmo.hide(); }

  const CASTOFF_RAMP_S = 1.5; // eases 0 to CASTOFF_SPEED over this long, then holds
  const CASTOFF_SPEED = 0.6; // m/s, the design's own castOff.shipSpeed (dockconfig.js)

  // The fog thins and the sky lightens as dawn.js's clock advances (sim.waves.dawn, 0 to 1), read
  // through dawn.js's own skyOf(k, cfg) - the piecewise-linear fog density across all four
  // breakpoints (arrive/signedOn/nailed/castOff), not a cruder two-point blend - plus the low
  // sun's colour and strength easing toward cfg.dawn.firstSun.
  let lastMs = 0;
  function update(sim, _dt, _time, camera = null) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const dtS = lastMs ? Math.max(0, Math.min(0.1, (nowMs - lastMs) / 1000)) : 0;
    lastMs = nowMs;
    if (sim && sim.player) { lastZone = dockZoneAt(sim.player.x, sim.player.z, sim.player.y || 0) || lastZone; lastAt.set(sim.player.x, (sim.player.y || 0) + 1.6, sim.player.z); }
    if (sim && sim.waves && sim.waves.swim) lastZone = 'pier'; // dock-swim: in the water he is in the open harbour (the ship drawn, the landing's stand-in not), whatever he fell from
    if (ladders) ladders.update(sim, lastZone);
    reseat(lightKeyAt(lastZone || 'quay', sim && sim.player ? sim.player.x : 0, sim && sim.player ? sim.player.z : 0, sim && sim.player ? sim.player.y || 0 : 0, sim && sim.waves && sim.waves.cabinDoor ? sim.waves.cabinDoor.angle || 0 : 0)); // (DP2a) at the cabin's open doors, the room's light
    // the tavern is a closed room and the ship cannot be seen from inside it or from under the pier: each is drawn only where it can be seen
    if (tavern) tavern.group.visible = lastZone === 'tavern';
    if (pequod) pequod.group.visible = !(lastZone === 'tavern' || lastZone === 'underPier');
    // the dock round: the captain's cabin is drawn only from inside it, or through its open doors (so the open deck's views draw none of it)
    // ...and from inside it nothing of the town can be seen (its stern lights are panes of the sky's own colour, and through its open
    // doors the hull's side hides the quay and the pier), so the harbour's own meshes are not drawn while the warden is below:
    // the cabin's views then cost the room and the ship's deck, not the quay's setts behind the stern. Put back as he comes up.
    // In the inn with its door shut the same is true of the quay's setts (the room has no window a warden sees the paving through):
    // they were drawn behind the east wall whenever he faced it, which put that view over the zone's cap. The inn's own walls, floor and
    // lamps are in the dock's other draws and stay.
    { const d = sim && sim.waves && sim.waves.door; const mode = lastZone === 'cabin' ? 'all' : lastZone === 'tavern' && d && d.angle < 0.02 ? 'setts' : '';
      if (mode !== landHidden) { for (const [m, v] of landWas) m.visible = v; landHidden = mode; landWas = mode ? landMeshes(mode).map((m) => [m, m.visible]) : []; }
      for (const [m] of landWas) m.visible = false; }
    if (cabin) cabin.room.visible = lastZone === 'cabin' || (lastZone === 'deck' && !!(sim && sim.waves && sim.waves.cabinDoor && sim.waves.cabinDoor.angle > 0.02));
    hullStandIn.visible = lastZone === 'underPier'; // the dock round: her side, stood in for while she is not drawn
    if (backview) backview.update(sim, lastZone); // the dock back-view round: not drawn where it cannot be seen
    stepSeats(dtS);
    // the atmosphere round: one slow envelope moves the sky dome, the fog colour's value and the sky's fill together (dockart.js lightFactors).
    // The fill only ever falls from today's; the low sun, the five pool lights, the spot, every lamp head, halo and lit window are not touched.
    if (atmo) {
      try {
        const lf = atmo.update(sim, dtS, camera, { zone: lastZone, density: lastDensity * fogK });
        fog.color.setHex(fogColor).multiplyScalar(lf.fog); background.copy(fog.color);
        hemi.intensity = hemiFillAt(HEMI_I, fillK, lf.fill); // set from the shipped base every frame (stepSeats has just set the zone's own); never a product of the frame before
        // (DP2a) the cabin's window light breathes with the sky it comes from: the fog's own factor, which only ever falls and is halved under reduced flash by the atmosphere itself; at home the spot is a lamp and is not touched
        gangwayLantern.intensity = spotSlot.base * Math.PI * (1 + (lf.fog - 1) * spotSlot.w);
      } catch (err) { if (!warned) { warned = true; console.warn('the sky and fog stopped updating:', err && err.message); } }
    }
    // the atmosphere round: the inn's far swap and what the frustum leaves out, from the camera this frame is drawn with
    if (camera) { lastCamera = camera; innBand = lodBand('inn', tierName, lastDensity); if (innFar) innLod.update(camera, dtS, innBand, harbour.position); settLod.update(camera, dtS, settBand, harbour.position); for (const t of settTiles) t.lod.update(camera, dtS, settBand, harbour.position); }
    if (landHidden) for (const [m] of landWas) m.visible = false; // (the dock round: after the far versions have had their say: below in the cabin none of the land is drawn)
    else if (camera && lastZone === 'tavern') settPortal(camera); // post-merge: in the inn, door open, only the setts seen through the doorway
    if (!sim || !sim.waves || typeof sim.waves.dawn !== 'number') { try { if (pequod && camera) pequod.update(sim, dtS, { camera, density: lastDensity }); } catch { /* the title's fly-through has no sim: the ship still sorts its sections */ } return; }
    const { fogDensity, sky } = skyOf(sim.waves.dawn, cfg);
    lastDensity = fogDensity;
    fog.density = fogDensity * fogK; // sea-3 R27: the zone's factor, eased with the lights
    // art critique C5: fog and background used to lerp toward first-sun too, flooding the whole
    // sky amber before the coin's own beat and leaving nothing for it to catch. They now hold at
    // the one fog-grey value throughout (dawn.js's own doc comment); only the low key warms.
    low.color.setHex(sky.color);
    low.intensity = sky.strength * 0.5 * Math.PI;

    // art critique C10/B10: the one shadow light is the gangway lantern before signing on, the
    // low sun after - never both, and never neither while there is light to cast one from.
    const signedOn = sim.waves.stage >= 2;
    gangwayLantern.castShadow = !signedOn;
    low.castShadow = signedOn;

    // the dock round: the inn's door leaves stand where the sim has them (logic/dock.js stepDoor), shut when there is no run
    { const d = sim && sim.waves && sim.waves.door; innDoor.angle = d && Number.isFinite(d.angle) ? d.angle : 0;
      for (let i = 0; i < innDoor.hinges.length; i++) innDoor.hinges[i].rotation.y = tavernLeafPose(i, innDoor.angle).rotY; }
    // sea-2 R13/R14: the ship's sails, coin and the low sun's rise (through sunGainAt), and the tavern's heads and smoke.
    try { if (cabin) cabin.update(sim); if (pequod) pequod.update(sim, dtS, camera ? { camera, density: fogDensity } : null); if (tavern) tavern.update(sim, dtS); } catch (err) { if (!warned) { warned = true; console.warn('the ship or tavern stopped updating:', err && err.message); } }

    // sea-2 R12: nautilus.js poses the creature from the sim's scare clock and sets pool light 0 only through glowAt.
    let scareState = null;
    try { if (nautilus) scareState = nautilus.update(sim, dtS); } catch (err) { if (!warned) { warned = true; console.warn('the creature stopped updating:', err && err.message); } }

    // art critique B8, B9: the harbour slides away from the still, level ship through the
    // cast-off scene - the design's own 0.6 m/s (dockconfig.js castOff.shipSpeed), eased in over
    // 1.5 s, so "the wharf slides away" actually happens (it read as 0 m/s before this fix). Keyed
    // off the scene's own clock (sim.waves.scene.t), not a counter of this function's own: a held
    // or skipped scene still shows the right distance for its t.
    const scene_ = sim.waves.scene;
    if (scene_ && scene_.kind === 'castoff') {
      const t = scene_.t || 0;
      const dist = t < CASTOFF_RAMP_S
        ? (CASTOFF_SPEED / (2 * CASTOFF_RAMP_S)) * t * t
        : (CASTOFF_SPEED / (2 * CASTOFF_RAMP_S)) * CASTOFF_RAMP_S * CASTOFF_RAMP_S + CASTOFF_SPEED * (t - CASTOFF_RAMP_S);
      harbour.position.z = dist; // the owner, 2026-11-30: "the boat sails off in the wrong direction ... towards the bow". She lies bow-north (bow toward -z, stern at z 0), so the harbour slides +z past her and she makes way toward the bow (it slid -z: she backed out stern first)
    } else if (sim.waves.stage < 4) {
      harbour.position.z = 0; // a fresh run, or before cast-off starts: the harbour is home
    }
    const eyeY = ((sim.cfg && sim.cfg.player && sim.cfg.player.eyeHeight) || 1.65);
    try {
      if (sea) sea.update(sim, dtS, harbour.position.z, scareState);
      if (cast) cast.update(sim, dtS);
      if (iron && sim.player) iron.update(sim, { x: sim.player.x, y: (sim.player.y || 0) + eyeY - 0.3, z: sim.player.z }, dtS);
      if (nedIron) nedIron.update(sim);
      if (chandlery) chandlery.update(sim, dtS);
      if (clippings) clippings.update(sim, dtS, lastZone);
    } catch (err) { if (!warned) { warned = true; console.warn('a dock part stopped updating:', err && err.message); } }
  }
  // Security A1: the flag is held here and handed to every builder inside that builder's own guard,
  // right after it is made and again whenever it changes, so one throwing builder cannot drop the rest.
  function fanFlash(b) {
    try { if (b && typeof b.setReducedFlash === 'function') b.setReducedFlash(reducedFlash); } catch (err) {
      if (!warned) { warned = true; console.warn('a part did not take reduced flash:', err && err.message); }
    }
  }
  function guarded(name, make) {
    try {
      const b = make();
      if (b) { builders.push(b); fanFlash(b); }
      return b || null;
    } catch (err) { console.warn(`the dock's ${name} is not drawn:`, err && err.message); return null; }
  }
  function setReducedFlash(v) { reducedFlash = !!v; for (const b of builders) fanFlash(b); }

  // Security A5: plain numbers only, composed by copying. Light counts are a traversal of the group (Security A1).
  let lastZone = '';
  // the dock round: what stands on the land (the quay, the pier, the inn, their lamps), by name: everything of the dock's own but the sea, the sky and the fog
  let landHidden = ''; let landWas = [];
  const LAND_NAMES = /^dock:(joints|setts|boards|timber-cut|bone-cut|brick|inn-|lamp-|lit-windows|landing|helmet|hull-stand-in|chandler)/; // (the knot board round: the chandlery stands on the quay)
  const landMeshes = (mode) => { const out = []; const want = mode === 'setts' ? /^dock:(joints|setts)$/ : LAND_NAMES; for (const m of group.children) { if (m === (pequod && pequod.group)) continue; const walk = (o) => { if ((o.isMesh || o.isPoints) && want.test(o.name || '')) out.push(o); for (const c of o.children || []) walk(c); }; walk(m); } return out; };
  /**
   * post-merge (item 2): from inside the inn the quay is seen only through the doorway (TAVERN_DOOR, between its jambs at
   * the wall's room face x -16.4 and its quay face x -16) and inside the camera's own sideways view. A sett tile is drawn
   * only when its plan (x, z) overlaps that wedge of bearings from the eye, with SETT_PORTAL_PAD radians spare; the
   * test is in plan, so it can only keep too much, never hide a tile the doorway shows.
   */
  const _fw = new THREE.Vector3();
  function settPortal(camera) {
    const ex = camera.position.x - harbour.position.x; const ez = camera.position.z - harbour.position.z;
    if (ex > -16.4 - 0.05) return; // in the doorway itself (or outside): everything the frustum keeps
    const ang = (x, z) => Math.atan2(z - ez, x - ex); // bearings east of the eye: every tile and both jambs lie in (-pi/2, pi/2)
    const D = TAVERN_DOOR.rect;
    let lo = Math.max(ang(-16.4, D.minZ), ang(-16, D.minZ)); let hi = Math.min(ang(-16.4, D.maxZ), ang(-16, D.maxZ));
    camera.getWorldDirection(_fw); const fa = Math.atan2(_fw.z, _fw.x);
    const half = Math.atan(Math.tan(((camera.fov || 70) * Math.PI) / 360) * (camera.aspect || 1)) / Math.max(0.2, Math.hypot(_fw.x, _fw.z));
    lo = Math.max(lo, fa - half) - SETT_PORTAL_PAD; hi = Math.min(hi, fa + half) + SETT_PORTAL_PAD;
    for (const t of settTiles) {
      const b = t.box; const a = [ang(b.min.x, b.min.z), ang(b.min.x, b.max.z), ang(b.max.x, b.min.z), ang(b.max.x, b.max.z)];
      if (Math.max(...a) < lo || Math.min(...a) > hi || hi < lo) for (const m of t.meshes) m.visible = false;
    }
  }
  const lastAt = new THREE.Vector3(0, 1.6, 16);
  const sphere = new THREE.Sphere(); const cullFrustum = new THREE.Frustum(); const cullM = new THREE.Matrix4();
  /** The atmosphere round: how many of the dock's visible meshes the frustum leaves out of this frame by their own spheres (the ship's and the inn's sections are counted by their own boxes). */
  function culledCount() {
    if (!lastCamera) return 0;
    lastCamera.updateMatrixWorld();
    cullFrustum.setFromProjectionMatrix(cullM.multiplyMatrices(lastCamera.projectionMatrix, lastCamera.matrixWorldInverse));
    let n = 0;
    group.traverseVisible((o) => { if ((o.isMesh || o.isPoints) && o.frustumCulled && o.geometry && !o.userData.lod && !cullFrustum.intersectsObject(o)) n++; });
    return n;
  }
  /** sea-3: triangles drawn by the dock's visible meshes, and of those within 12 m of the eye, the share from flat slab/tilePlane meshes (R25). */
  function triCount() {
    let all = 0; let flat = 0; let relief = 0;
    group.traverseVisible((o) => {
      if (!o.isMesh || !o.geometry) return;
      const g = o.geometry; const n = ((g.index ? g.index.count : g.attributes.position.count) / 3) * (o.isInstancedMesh ? o.count : 1);
      all += n;
      if (!o.userData.flat && !o.userData.relief) return;
      if (!g.boundingSphere) g.computeBoundingSphere();
      sphere.copy(g.boundingSphere).applyMatrix4(o.matrixWorld);
      if (sphere.distanceToPoint(lastAt) > 12) return;
      if (o.userData.flat) flat += n; else { const f = Math.min(n, o.userData.flatTris || 0); flat += f; relief += n - f; } // a cut mesh may say how much of it is plain slab
    });
    return { all, flat, relief };
  }
  function probe() {
    let points = 0; let spots = 0; let casters = 0;
    group.traverse((o) => {
      if (!o.isLight || !(o.intensity > 0)) return;
      if (o.isPointLight) points++; else if (o.isSpotLight) spots++;
      if (o.castShadow) casters++;
    });
    let poolI = 0; for (const sl of slots) poolI += sl.light.intensity / Math.PI;
    const tc = triCount();
    const out = { cabinSpotI: gangwayLantern.intensity / Math.PI, cabinSpotX: gangwayLantern.position.x, cabinSpotY: gangwayLantern.position.y, cabinSpotZ: gangwayLantern.position.z, cabinSpotAimZ: gangwayLantern.target.position.z, cabinSpotAngle: gangwayLantern.angle, cabinSpotReach: gangwayLantern.distance, cabinSpotCasts: gangwayLantern.castShadow ? 1 : 0, cabinSpotSeated: spotSlot.to.breathe ? 1 : 0, innDoorAngle: innDoor.angle * 180 / Math.PI, poolI, points, spots, casters, mapsMs, tier: tier.name === 'phone' ? 1 : 0, zoneIndex: ['quay', 'pier', 'underPier', 'tavern', 'deck', 'cabin'].indexOf(lastZone),
      fogK, fillK, tris: tc.all, flatTris12: tc.flat, reliefTris12: tc.relief, flatShare12: tc.flat + tc.relief > 0 ? tc.flat / (tc.flat + tc.relief) : 0,
      heads: LAMP_HEADS.filter((h) => !h.same).length, halos: haloMeshes.reduce((n, m) => n + m.geometry.attributes.position.count, 0) };
    // security A6: every halo's opacity, as the frozen table set it (constant; no time term anywhere)
    // the atmosphere round: the inn's fade (0 its carved fronts, 1 the far version), the band now, the two versions' triangles, and what the frustum left out this frame
    { const q = innLod.probe(); const t = innLod.tris(); const culledMeshes = culledCount();
      { const sq = settLod.probe(); Object.assign(out, { lodSetts: sq.fades[0], lodSettsDist: sq.dist[0], lodSettsSwapStart: settBand[0], lodSettsSwapEnd: settBand[1], settsDrawn: settTiles.reduce((a, t) => a + t.lod.tris().near, 0), settTiles: settTiles.length }); }
      Object.assign(out, { lodInn: q.fades[0], lodInnDist: q.dist[0], lodInnSwapStart: innBand[0], lodInnSwapEnd: innBand[1], innFarTris, innNearTris, innNearDrawn: t.near, innFarDrawn: t.far, culledMeshes, innCulled: q.culled }); }
    if (atmo) { try { copyNumbers(out, '', atmo.probe()); out.fogNoiseMats = fogNoiseMats; out.hemiI = hemi.intensity / Math.PI; out.lampGlassI = glassMat.emissiveIntensity; out.litWindowI = windowMat.emissiveIntensity; } catch { /* a probe never breaks the room */ } }
    copyNumbers(out, '', frontStats); // sea-3 W2a: the inn fronts' windows and doors per face, ridge height, triangles and new draws
    haloMeshes.forEach((m, i) => { out[`haloOpacity${i}`] = m.material.opacity; out[`haloSize${i}`] = m.material.size; });
    for (const [i, b] of builders.entries()) if (b && typeof b.probe === 'function') { try { copyNumbers(out, `b${i}`, b.probe()); } catch { /* a probe never breaks the room */ } }
    // `culled`: everything the frustum left out this frame (whole meshes by their spheres, the ship's and the inn's sections by their boxes)
    { let shipCulled = 0; for (const k of Object.keys(out)) { if (/^b\d+_shipCulled$/.test(k)) shipCulled += out[k]; const m = /^b\d+_lod(Aft|Mid|Fore|SwapStart|SwapEnd)$/.exec(k); if (m) out[`lodShip${m[1]}`] = out[k]; }
      out.culled = out.culledMeshes + out.innCulled + shipCulled; }
    return out;
  }

  /** The pass's stills only: hold the light envelope or the fog's clock, or send a flight of gulls out (atmosphere.js pin). */
  function atmoPin(o) { return atmo ? atmo.pin(o) : false; }
  return { group, apply, hide, update, setReducedFlash, probe, atmoPin };
}
