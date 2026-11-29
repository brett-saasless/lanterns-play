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
import { dockWalls, dockProps, PLACES, WATER, DECK, DECK_Y, UNDER_PIER, ZONES, TAVERN_DOOR, zoneAt } from '../logic/dockmap.js';
import { skyOf } from '../logic/dawn.js';
import { glowAt, copyNumbers, dockTier, reseatGainAt, RESEAT_S } from './dockart.js';
import { createEngraving, tileBox, tilePlane, TILE } from './engraving.js';
import { createSea } from './sea.js';
import { buildCast } from './dockcast.js';
import { createNautilus } from './nautilus.js';
import { createIron } from './harpoonview.js';
import { buildPequod } from './pequod.js';
import { buildTavern } from './tavern.js';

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

/** A lantern is a visible emissive head only (sea-2 R7): the five-light pool below owns every light, so no lantern adds one. */
function lantern(group, x, y, z, { radius = 0.1 } = {}) {
  const head = new THREE.Mesh(new THREE.SphereGeometry(radius, 8, 6), new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.6, roughness: 0.4 }));
  head.position.set(x, y, z);
  head.userData.fixed = true; // never reparented under the harbour (art critique B8): stays with its own spot
  group.add(head);
  return head;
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
  group.add(new THREE.HemisphereLight(0xcfd0c8, 0x14110f, 0.4 * Math.PI));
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
  gangwayLantern.position.set(PLACES.gangwayFoot.x, 3.4, PLACES.gangwayFoot.z);
  gangwayLantern.target.position.set(PLACES.gangwayFoot.x, 0, PLACES.gangwayFoot.z);
  gangwayLantern.castShadow = true;
  gangwayLantern.shadow.mapSize.set(tier.shadowMap, tier.shadowMap);
  group.add(gangwayLantern, gangwayLantern.target);
  lantern(group, PLACES.gangwayFoot.x, 3.4, PLACES.gangwayFoot.z);
  lantern(group, PLACES.tavernDoor.x, 2.8, PLACES.tavernDoor.z - 0.3);
  lantern(group, 0, 3.2, -18);
  lantern(group, PLACES.chandlerWindow.x, 2.6, PLACES.chandlerWindow.z);
  lantern(group, 0, 3.0, 10);
  const AMB = OIL_AMBER; const ARC = ARC_WHITE;
  // seats by zone: [x, y, z, intensity (times pi), range, colour]
  const SEATS = {
    quay: [[PLACES.tavernDoor.x, 2.8, PLACES.tavernDoor.z - 0.3, 1.4, 7, AMB], [0, 3.2, -18, 1.5, 9, AMB], [PLACES.chandlerWindow.x, 2.6, PLACES.chandlerWindow.z, 1.2, 6, AMB], [0, 3.0, 10, 1.3, 8, AMB], [6, 3.0, -2, 0.9, 7, AMB]],
    tavern: [[-24, 1.3, -1, 1.3, 6, AMB], [PLACES.layTicketSpike.x, 2.0, PLACES.layTicketSpike.z, 1.1, 6, AMB], [-18, 2.0, 5, 0.9, 5, AMB], [PLACES.tavernDoor.x, 2.8, PLACES.tavernDoor.z - 0.3, 1.0, 6, AMB], [-22, 2.4, -3, 0.8, 5, AMB]],
    underPier: [[-1, -0.8, -18, 0.6, 6, AMB], [0, -1.4, -8, 0.5, 6, AMB], [0, -1.4, -28, 0.5, 6, AMB], [-2, -1.0, -14, 0.4, 5, AMB], [2, -1.0, -22, 0.4, 5, AMB]],
    deck: [[PLACES.tryworks.x, DECK_Y + 1.3, PLACES.tryworks.z, 1.2, 12, AMB], [PLACES.tiller.x, DECK_Y + 1.1, PLACES.tiller.z, 0.5, 6, ARC], [PLACES.mast.x + 0.55, DECK_Y + 3, PLACES.mast.z, 1.0, 9, AMB], [6.2, 4.4, PLACES.gangwayHead.z, 1.0, 7, AMB], [13.45, DECK_Y + 1.5, -27, 0.8, 8, AMB]],
  };
  const slots = SEATS.quay.map((q) => {
    const light = new THREE.PointLight(q[5], q[3] * Math.PI, q[4], 2);
    light.position.set(q[0], q[1], q[2]);
    group.add(light);
    return { light, from: q.slice(), to: q.slice(), t: RESEAT_S };
  });
  let seatKey = 'quay';
  const lerpC = new THREE.Color(); const toC = new THREE.Color();
  function reseat(key) {
    const seats = SEATS[key === 'pier' ? 'quay' : key] || SEATS.quay;
    if (seatKey === key) return;
    seatKey = key;
    slots.forEach((sl, i) => {
      sl.from = [sl.light.position.x, sl.light.position.y, sl.light.position.z, sl.light.intensity / Math.PI, sl.light.distance, sl.light.color.getHex()];
      sl.to = seats[i]; sl.t = 0;
    });
  }
  function stepSeats(dt) {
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

  // Ground: one plane per zone rect (quay+pier merged, the tavern its own - ZONES, dockmap.js).
  for (const zn of ZONES) {
    for (const r of zn.rects) {
      const kind = zn.id === 'tavern' ? 'plank' : 'cobble';
      const m = box(tilePlane(new THREE.PlaneGeometry(r.maxX - r.minX, r.maxZ - r.minZ), r.maxX - r.minX, r.maxZ - r.minZ, TILE[kind]), M[kind], (r.minX + r.maxX) / 2, 0, (r.minZ + r.maxZ) / 2);
      m.rotation.x = -Math.PI / 2;
      m.receiveShadow = true;
      group.add(m);
    }
  }

  // The under-pier stage, a floor below (dockmap.js UNDER_PIER: floor -2.4, the pier's own
  // planking the top over it - the castle's pit-under-bridge trick, reduced to two flat planes).
  const stageMat = new THREE.MeshStandardMaterial({ color: BOTTLE_GREEN, roughness: 0.6 });
  const stage = box(new THREE.PlaneGeometry(UNDER_PIER.rect.maxX - UNDER_PIER.rect.minX, UNDER_PIER.rect.maxZ - UNDER_PIER.rect.minZ), stageMat, (UNDER_PIER.rect.minX + UNDER_PIER.rect.maxX) / 2, UNDER_PIER.floor, (UNDER_PIER.rect.minZ + UNDER_PIER.rect.maxZ) / 2);
  stage.rotation.x = -Math.PI / 2;
  group.add(stage); // the pier's own planking stands at UNDER_PIER.top (0): the quay/pier zone plane above already draws it

  // art critique B6: the quay/pier plane above is single-sided, so its underside showed fog-grey
  // sky through the stage - an explicit underside plane closes it, and pile rows frame the view.
  const underCeil = box(tilePlane(new THREE.PlaneGeometry(UNDER_PIER.rect.maxX - UNDER_PIER.rect.minX, UNDER_PIER.rect.maxZ - UNDER_PIER.rect.minZ), UNDER_PIER.rect.maxX - UNDER_PIER.rect.minX, UNDER_PIER.rect.maxZ - UNDER_PIER.rect.minZ, TILE.plank), M.plank, (UNDER_PIER.rect.minX + UNDER_PIER.rect.maxX) / 2, UNDER_PIER.top - 0.05, (UNDER_PIER.rect.minZ + UNDER_PIER.rect.maxZ) / 2);
  underCeil.rotation.x = Math.PI / 2; // facing down
  group.add(underCeil);
  const pileMat = M.timber;
  for (let z = UNDER_PIER.rect.minZ + 1.5; z < UNDER_PIER.rect.maxZ - 1; z += 2.5) {
    for (const x of [UNDER_PIER.rect.minX + 0.3, UNDER_PIER.rect.maxX - 0.3]) {
      const pile = box(new THREE.CylinderGeometry(0.18, 0.2, UNDER_PIER.top - UNDER_PIER.floor, 8), pileMat, x, (UNDER_PIER.top + UNDER_PIER.floor) / 2, z);
      group.add(pile);
    }
  }
  // R6 item 5: the piles (every 2.5 m) left gaps wide enough for the fog's own bright colour to
  // show through from any angle, and the corridor's two open ends showed it outright. Four flat,
  // unlit (fog-dark, not fog-coloured) backdrop planes just outside the stage's footprint close
  // every one of those gaps cheaply - no light cost, nothing moved, the piles untouched.
  const backdropMat = new THREE.MeshBasicMaterial({ color: 0x100b08, side: THREE.DoubleSide });
  const underH = UNDER_PIER.top - UNDER_PIER.floor;
  const underMidY = (UNDER_PIER.top + UNDER_PIER.floor) / 2;
  const underCenterX = (UNDER_PIER.rect.minX + UNDER_PIER.rect.maxX) / 2;
  const underCenterZ = (UNDER_PIER.rect.minZ + UNDER_PIER.rect.maxZ) / 2;
  const underW = UNDER_PIER.rect.maxX - UNDER_PIER.rect.minX;
  const underL = UNDER_PIER.rect.maxZ - UNDER_PIER.rect.minZ;
  for (const x of [UNDER_PIER.rect.minX - 0.15, UNDER_PIER.rect.maxX + 0.15]) {
    const side = box(new THREE.PlaneGeometry(underL, underH), backdropMat, x, underMidY, underCenterZ);
    side.rotation.y = Math.PI / 2;
    group.add(side);
  }
  for (const z of [UNDER_PIER.rect.minZ - 0.15, UNDER_PIER.rect.maxZ + 0.15]) group.add(box(new THREE.PlaneGeometry(underW, underH), backdropMat, underCenterX, underMidY, z));

  // the water is builder 0: world.js's dockProbe reads the far barrel as b0_ (sea.js), so it is guarded first
  const sea = guarded('water', () => createSea(tier, group));

  // sea-2 R13: pequod.js draws the ship (hull, deck, bulwarks, the gangway ramp on the logic's own stair, mast and yards,
  // rigging, sails, try-works, binnacle, coin). Inside its own guard: if it fails, the plain deck below stands in so the room still plays.
  // The binnacle's compass face and depth-gauge face are this file's two materials (P3, R19), handed to the ship that draws the binnacle.
  const compassFaceMat = new THREE.MeshStandardMaterial({ color: PLATE_PAPER, roughness: 0.5 });
  const gaugeFaceMat = new THREE.MeshStandardMaterial({ color: ARC_WHITE, emissive: ARC_WHITE, emissiveIntensity: 0.3, roughness: 0.4 });
  const pequod = guarded('ship', () => buildPequod(group, cfg, tier, { mats: M, sun: low, compassFaceMat, gaugeFaceMat }));
  const shipLocal = new Set();
  if (pequod) shipLocal.add(pequod.group);
  else {
    const dr = DECK.rect;
    const deckPlane = box(tilePlane(new THREE.PlaneGeometry(dr.maxX - dr.minX, dr.maxZ - dr.minZ), dr.maxX - dr.minX, dr.maxZ - dr.minZ, TILE.plank), M.plank, (dr.minX + dr.maxX) / 2, DECK_Y, (dr.minZ + dr.maxZ) / 2);
    deckPlane.rotation.x = -Math.PI / 2;
    group.add(deckPlane); shipLocal.add(deckPlane);
  }

  // Walls and props from dockmap.js's own boxes - one flat-coloured mesh per box, by kind.
  for (const b of dockWalls()) { const k = b.kind === 'rail' ? 'bone' : 'brick'; group.add(fromAabb(b, M[k], 0, TILE[k])); }
  // art critique C7: brass held back for the tiller (the binnacle's own part of the hybrid ledger)
  // alone, so it still reads as an intrusion there; everything else is a lifted tar brown.
  const propMat = M.timber;
  const tillerMat = new THREE.MeshStandardMaterial({ color: VERNE_BRASS, roughness: 0.5, metalness: 0.6 });
  // art critique C3: the try-works box itself carries the flame's own warmth (its light is fixed below).
  const tryworksMat = new THREE.MeshStandardMaterial({ color: TAR_BROWN, emissive: OIL_AMBER, emissiveIntensity: 0.9, roughness: 0.7 });
  for (const b of dockProps()) {
    if (pequod && (b.kind === 'tiller' || b.kind === 'tryworks' || b.kind === 'mastBase')) continue; // pequod.js draws these three
    const onDeck = b.x >= DECK.rect.minX && b.x <= DECK.rect.maxX && b.z >= DECK.rect.minZ && b.z <= DECK.rect.maxZ;
    const mat = b.kind === 'tiller' ? tillerMat : b.kind === 'tryworks' ? tryworksMat : propMat;
    const mesh = fromAabb(b, mat, onDeck ? DECK_Y : 0, TILE.timber);
    group.add(mesh);
  }

  // art critique C8: a lit door, two windows, a sign and a poster on the tavern facade, and a
  // lantern post at the gangway foot - wayfinding for two stations with no figure built this pass.
  const doorMat = new THREE.MeshStandardMaterial({ color: LAMP_BLACK, roughness: 0.8 });
  const windowMat = new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.2 });
  const signMat = new THREE.MeshStandardMaterial({ color: TAR_BROWN, roughness: 0.8 });
  // R6 item 4 (C2): double-sided - the three lay tickets below are flat planes with no rotation
  // (local normal +Z), so from the bar's front (the player stands at lower z, looking toward +z)
  // a single-sided material showed their backface and culled them to nothing.
  const posterMat = new THREE.MeshStandardMaterial({ color: PLATE_PAPER, roughness: 0.6, side: THREE.DoubleSide });
  const tavernFrontX = TAVERN_DOOR.rect.minX - 0.05;
  group.add(box(new THREE.BoxGeometry(0.1, 2.2, 1.2), doorMat, tavernFrontX, 1.1, (TAVERN_DOOR.rect.minZ + TAVERN_DOOR.rect.maxZ) / 2));
  for (const dz of [-2.4, 2.4]) group.add(box(new THREE.BoxGeometry(0.08, 1.0, 0.8), windowMat, tavernFrontX, 2.0, (TAVERN_DOOR.rect.minZ + TAVERN_DOOR.rect.maxZ) / 2 + dz));
  group.add(box(new THREE.BoxGeometry(0.15, 0.6, 1.0), signMat, tavernFrontX - 0.3, 3.0, (TAVERN_DOOR.rect.minZ + TAVERN_DOOR.rect.maxZ) / 2));
  group.add(box(new THREE.BoxGeometry(0.05, 0.9, 0.6), posterMat, tavernFrontX + 0.06, 1.4, PLACES.posterWall.z));
  const lampPostMat = new THREE.MeshStandardMaterial({ color: LAMP_BLACK, roughness: 0.8 });
  group.add(box(new THREE.BoxGeometry(0.12, 3.0, 0.12), lampPostMat, PLACES.gangwayFoot.x + 1.2, 1.5, PLACES.gangwayFoot.z + 0.6));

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
    landmark(group, PLACES.mast, marks.tower.az, 90, (x, z) => {
      group.add(box(new THREE.CylinderGeometry(1.2, 1.6, 16, 10), lighthouseMat, x, DECK_Y + 8, z));
      group.add(box(new THREE.ConeGeometry(1.4, 1.5, 10), lighthouseTop, x, DECK_Y + 16.75, z));
    });
    landmark(group, PLACES.mast, marks.cock.az, 80, (x, z) => {
      group.add(box(new THREE.BoxGeometry(3, 14, 3), churchMat, x, DECK_Y + 7, z));
      group.add(box(new THREE.BoxGeometry(0.8, 0.12, 0.12), vaneMat, x, DECK_Y + 14.8, z));
    });
  }

  // Water: sea.js is one plane (sea-2 R9) and replaces the three planes and the backdrop; it is added below, guarded.

  // sea-2 wave 1: the builders, each inside its own guard (a failed part is absent and warns once; the room still plays).
  const cast = guarded('cast', () => buildCast(group));
  const nautilus = guarded('creature', () => createNautilus(tier, group, { mats: M, light: slots[0].light }));
  const iron = guarded('iron', () => createIron());
  if (iron) group.add(iron.group);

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

  function apply(renderer) {
    group.visible = true;
    scene.fog = fog;
    scene.background = background;
    renderer.setClearColor(fogColor);
    renderer.shadowMap.enabled = true; // art critique C10: one shadow light (the gangway lantern, then the low sun)
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  }
  function hide() { group.visible = false; harbour.position.set(0, 0, 0); if (nautilus) nautilus.hide(); slots[0].light.intensity = 0; }

  const CASTOFF_RAMP_S = 1.5; // eases 0 to CASTOFF_SPEED over this long, then holds
  const CASTOFF_SPEED = 0.6; // m/s, the design's own castOff.shipSpeed (dockconfig.js)

  // The fog thins and the sky lightens as dawn.js's clock advances (sim.waves.dawn, 0 to 1), read
  // through dawn.js's own skyOf(k, cfg) - the piecewise-linear fog density across all four
  // breakpoints (arrive/signedOn/nailed/castOff), not a cruder two-point blend - plus the low
  // sun's colour and strength easing toward cfg.dawn.firstSun.
  let lastMs = 0;
  function update(sim) {
    const nowMs = typeof performance !== 'undefined' ? performance.now() : 0;
    const dtS = lastMs ? Math.max(0, Math.min(0.1, (nowMs - lastMs) / 1000)) : 0;
    lastMs = nowMs;
    if (sim && sim.player) lastZone = zoneAt(sim.player.x, sim.player.z) || lastZone;
    reseat(lastZone || 'quay');
    // the tavern is a closed room and the ship cannot be seen from inside it or from under the pier: each is drawn only where it can be seen
    if (tavern) tavern.group.visible = lastZone === 'tavern';
    if (pequod) pequod.group.visible = !(lastZone === 'tavern' || lastZone === 'underPier');
    stepSeats(dtS);
    if (!sim || !sim.waves || typeof sim.waves.dawn !== 'number') return;
    const { fogDensity, sky } = skyOf(sim.waves.dawn, cfg);
    fog.density = fogDensity;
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

    // sea-2 R13/R14: the ship's sails, coin and the low sun's rise (through sunGainAt), and the tavern's heads and smoke.
    try { if (pequod) pequod.update(sim, dtS); if (tavern) tavern.update(sim, dtS); } catch (err) { if (!warned) { warned = true; console.warn('the ship or tavern stopped updating:', err && err.message); } }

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
      harbour.position.z = -dist;
    } else if (sim.waves.stage < 4) {
      harbour.position.z = 0; // a fresh run, or before cast-off starts: the harbour is home
    }
    const eyeY = ((sim.cfg && sim.cfg.player && sim.cfg.player.eyeHeight) || 1.65);
    try {
      if (sea) sea.update(sim, dtS, harbour.position.z, scareState);
      if (cast) cast.update(sim, dtS);
      if (iron && sim.player) iron.update(sim, { x: sim.player.x, y: (sim.player.y || 0) + eyeY - 0.3, z: sim.player.z });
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
  function probe() {
    let points = 0; let spots = 0; let casters = 0;
    group.traverse((o) => {
      if (!o.isLight || !(o.intensity > 0)) return;
      if (o.isPointLight) points++; else if (o.isSpotLight) spots++;
      if (o.castShadow) casters++;
    });
    let poolI = 0; for (const sl of slots) poolI += sl.light.intensity / Math.PI;
    const out = { poolI, points, spots, casters, mapsMs, tier: tier.name === 'phone' ? 1 : 0, zoneIndex: ['quay', 'pier', 'underPier', 'tavern', 'deck'].indexOf(lastZone) };
    for (const [i, b] of builders.entries()) if (b && typeof b.probe === 'function') { try { copyNumbers(out, `b${i}`, b.probe()); } catch { /* a probe never breaks the room */ } }
    return out;
  }

  return { group, apply, hide, update, setReducedFlash, probe };
}
