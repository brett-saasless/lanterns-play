// sea-2 R13 (02-design.md, Components, wave 3): the Pequod, drawn inside the colliders the logic already has
// (dockmap.js DECK, GANGWAY, dockEdges, dockProps). Hull and deck are one plank mesh, the gangway ramp is cut OUT of the
// hull and deck and drawn on the logic's own stair (dockart.js rampHeightAt), so the floor the warden walks is the floor
// he sees (the wave-2 finding: the interim hull box and deck plane covered the gangway). Timber is one mesh (bulwarks,
// mast and its step, three yards, bowsprit, ramp, binnacle's pedestal, lamp brackets); the rail cap is bone; the rigging
// (shrouds, ratlines, stays, yard lifts) is one tarred-rope mesh; three sails, each its own mesh so each can drop; the
// try-works (brick, two steel pots, a fire door) hides while the glass is up as it always has; the binnacle burns a steady
// arc-white (the one cold light above water) over brass, its compass and depth-gauge faces dock.js's two materials; the coin is brass on the mast and warms over the 0.6 s hold.
// Motion, all from the sim's clocks: each sail falls 1.5 s (smooth), starting at 1.0, 2.5 and 4.0 s of the 9 s cast-off;
// the coin warms over the glass's 0.6 s hold; the low sun's extra strength rises over the same hold, only through
// sunGainAt (reduced flash caps it at half). Nothing else moves: no flap, no sway. About 17 draws (8 more in the sun's
// shadow pass).

import * as THREE from 'three';
import { DECK, DECK_Y, GANGWAY, PLACES, dockProps } from '../logic/dockmap.js';
import { SAILS, sailDrop, coinHoldK, sunGainAt, SUN_RISE, COIN_GLOW, rampHeightAt } from './dockart.js';
import { TILE, mergeGeo, slab, strand, tilePlane } from './engraving.js';

const OIL_AMBER = 0xe8a040;
const ARC_WHITE = 0xcfe9ff;
const clamp01 = (v) => Math.max(0, Math.min(1, v));

const X0 = DECK.rect.minX; const X1 = DECK.rect.maxX; const Z0 = DECK.rect.minZ; const Z1 = DECK.rect.maxZ; // 4, 14, -30, 0
const GX0 = GANGWAY.rect.minX; const GX1 = GANGWAY.rect.maxX; const GZ0 = GANGWAY.rect.minZ; const GZ1 = GANGWAY.rect.maxZ; // 4, 6, -6, 0
const HULL_OUT = 0.4; // the collider's own plating, outside the deck's rect (dockEdges)
const BULWARK = 1.05; // metres above the deck
const MAST = PLACES.mast;

function box(kind, x0, x1, y0, y1, z0, z1) { return slab(kind, x0, x1, y0, y1, z0, z1); }

/** A side wall of the ramp: a prism along z whose top follows the ramp's own surface plus a handrail height. */
function rampWall(xMin, xMax) {
  const pts = [[GZ1, -0.6], [GZ0, -0.6], [GZ0, rampHeightAt(GZ0) + BULWARK + 0.05], [GZ1, rampHeightAt(GZ1) + BULWARK + 0.05]];
  const shape = new THREE.Shape(pts.map(([z, y]) => new THREE.Vector2(z, y)));
  const g = new THREE.ExtrudeGeometry(shape, { depth: xMax - xMin, bevelEnabled: false });
  g.rotateY(-Math.PI / 2); // local x -> world z, local z -> world -x
  g.translate(xMax, 0, 0);
  const uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / TILE.plank, uv.getY(i) / TILE.plank);
  return g;
}

/** The ramp's walking surface: a slab on the logic's stair line, with a batten at every tread (16, as the logic has them). */
function rampGeometry() {
  const runZ = GZ1 - GZ0; // 6 m, the head at GZ0 (-6) and the foot at GZ1 (0)
  const ang = Math.atan2(rampHeightAt(GZ0) - rampHeightAt(GZ1), runZ); // positive rises toward -z
  const L = Math.hypot(runZ, rampHeightAt(GZ0) - rampHeightAt(GZ1)) + 0.2;
  const w = GX1 - GX0; const thick = 0.25;
  const midY = (rampHeightAt(GZ0) + rampHeightAt(GZ1)) / 2; const midZ = (GZ0 + GZ1) / 2;
  const base = box('timber', -w / 2, w / 2, -thick, 0, -L / 2, L / 2);
  base.rotateX(ang);
  base.translate((GX0 + GX1) / 2, midY, midZ);
  const list = [base];
  const treads = GANGWAY.treads;
  for (let i = 0; i < treads; i++) {
    const z = GZ1 - (i + 0.5) * (runZ / treads);
    const b = box('timber', -w / 2 + 0.05, w / 2 - 0.05, 0, 0.05, -0.05, 0.05);
    b.rotateX(ang);
    b.translate((GX0 + GX1) / 2, rampHeightAt(z), z);
    list.push(b);
  }
  return mergeGeo(list);
}

function plankGeometry() {
  const list = [
    // the hull: the collider's own outline (3.6..14.4 by -30.4..0), cut where the gangway's strip is
    box('plank', X0 - HULL_OUT, X1 + HULL_OUT, -0.6, DECK_Y - 0.02, Z0 - HULL_OUT, GZ0), // north of the ramp: the whole width
    box('plank', X0 - HULL_OUT, GX0, -0.6, DECK_Y - 0.02, GZ0, GZ1), // the ramp's west wall's body
    box('plank', GX1, X1 + HULL_OUT, -0.6, DECK_Y - 0.02, GZ0, GZ1), // east of the ramp: the stern deck's hull
    rampWall(X0 - HULL_OUT, GX0), rampWall(GX1, GX1 + HULL_OUT),
    // the deck: planks, the ramp's strip left open
    tilePlane(new THREE.PlaneGeometry(X1 - X0, GZ0 - Z0), X1 - X0, GZ0 - Z0, TILE.plank).rotateX(-Math.PI / 2).translate((X0 + X1) / 2, DECK_Y, (Z0 + GZ0) / 2),
    tilePlane(new THREE.PlaneGeometry(X1 - GX1, GZ1 - GZ0), X1 - GX1, GZ1 - GZ0, TILE.plank).rotateX(-Math.PI / 2).translate((GX1 + X1) / 2, DECK_Y, (GZ0 + GZ1) / 2),
  ];
  return mergeGeo(list);
}

function timberGeometry() {
  const T = [];
  const top = DECK_Y + BULWARK;
  // bulwarks, on the collider's own outline: west (not along the ramp, whose wall is its own), east, bow, stern
  T.push(box('timber', X0 - HULL_OUT, X0 + 0.05, DECK_Y, top, Z0 - HULL_OUT, GZ0));
  T.push(box('timber', X1 - 0.05, X1 + HULL_OUT, DECK_Y, top, Z0 - HULL_OUT, Z1));
  T.push(box('timber', X0 - HULL_OUT, X1 + HULL_OUT, DECK_Y, top, Z0 - HULL_OUT, Z0 + 0.05));
  T.push(box('timber', GX1, X1 + HULL_OUT, DECK_Y, top, Z1 - 0.45, Z1));
  // the ramp
  T.push(rampGeometry());
  // the gangway head's lamp post, on the ramp's east wall
  T.push(box('timber', 6.17, 6.23, rampHeightAt(-5) + BULWARK, DECK_Y + 1.2, -5.03, -4.97));
  // the main mast, tapered, and its step (the collider's mastBase), a partner ring and a cap
  const mast = new THREE.CylinderGeometry(0.18, 0.3, 12, 10);
  const muv = mast.attributes.uv; for (let i = 0; i < muv.count; i++) muv.setXY(i, muv.getX(i) * 1.5, muv.getY(i) * (12 / TILE.timber));
  mast.translate(MAST.x, DECK_Y + 6, MAST.z); T.push(mast);
  const mb = dockProps().find((p) => p.kind === 'mastBase');
  T.push(box('timber', mb.minX, mb.maxX, DECK_Y, DECK_Y + mb.h, mb.minZ, mb.maxZ));
  T.push(box('timber', MAST.x - 0.4, MAST.x + 0.4, DECK_Y + mb.h, DECK_Y + mb.h + 0.12, MAST.z - 0.4, MAST.z + 0.4));
  T.push(box('timber', MAST.x - 0.24, MAST.x + 0.24, DECK_Y + 11.6, DECK_Y + 12.1, MAST.z - 0.24, MAST.z + 0.24));
  // three yards
  for (const [y, len] of YARDS) {
    const yard = new THREE.CylinderGeometry(0.07, 0.1, len, 8); yard.rotateZ(Math.PI / 2);
    const uv = yard.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.2, uv.getY(i) * (len / TILE.timber));
    yard.translate(MAST.x, DECK_Y + y, MAST.z - 0.34); T.push(yard);
  }
  // the bowsprit
  T.push(strand('timber', [MAST.x, DECK_Y + 0.9, Z0 - 0.2], [MAST.x, DECK_Y + 3.2, Z0 - 6.5], 0.15, 8));
  // lamp brackets: the mast's, and the bulwark's
  T.push(box('timber', MAST.x + 0.25, MAST.x + 0.55, DECK_Y + 3.35, DECK_Y + 3.4, MAST.z - 0.03, MAST.z + 0.03));
  T.push(box('timber', 13.42, 13.5, DECK_Y + 1.0, DECK_Y + 1.5, -27.04, -26.96));
  // the binnacle: a timber pedestal on the logic's own box (dockProps 'tiller'), brass above it
  const tb = dockProps().find((p) => p.kind === 'tiller');
  T.push(box('timber', tb.minX, tb.maxX, DECK_Y, DECK_Y + 0.78, tb.minZ, tb.maxZ));
  return mergeGeo(T);
}

// the yards: [height above the deck, length]; a sail hangs from each, and drops in order (SAILS.start)
const YARDS = Object.freeze([[5.4, 7.8], [8.4, 5.8], [10.9, 4.0]]);
const SAIL = Object.freeze([{ w: 7.4, h: 3.2 }, { w: 5.4, h: 2.6 }, { w: 3.6, h: 1.9 }]);

function boneGeometry() {
  const top = DECK_Y + BULWARK;
  return mergeGeo([
    box('bone', X0 - HULL_OUT - 0.04, X0 + 0.09, top, top + 0.1, Z0 - HULL_OUT - 0.04, GZ0),
    box('bone', X1 - 0.09, X1 + HULL_OUT + 0.04, top, top + 0.1, Z0 - HULL_OUT - 0.04, Z1),
    box('bone', X0 - HULL_OUT - 0.04, X1 + HULL_OUT + 0.04, top, top + 0.1, Z0 - HULL_OUT - 0.04, Z0 + 0.09),
    box('bone', GX1, X1 + HULL_OUT + 0.04, top, top + 0.1, Z1 - 0.49, Z1),
    // the ramp's own handrails, along the walls' slope
    ...[[X0 - HULL_OUT, GX0], [GX1, GX1 + HULL_OUT]].map(([a, b]) => {
      const ang = Math.atan2(rampHeightAt(GZ0) - rampHeightAt(GZ1), GZ1 - GZ0);
      const L = Math.hypot(GZ1 - GZ0, rampHeightAt(GZ0) - rampHeightAt(GZ1));
      const rail = box('bone', a - 0.02, b + 0.02, -0.05, 0.05, -L / 2, L / 2);
      rail.rotateX(ang);
      rail.translate(0, (rampHeightAt(GZ0) + rampHeightAt(GZ1)) / 2 + BULWARK + 0.07, (GZ0 + GZ1) / 2);
      return rail;
    }),
  ]);
}

function ropeGeometry(phone) {
  const R = [];
  const topY = DECK_Y + 11.4;
  // shrouds: four a side from the masthead to the bulwarks, and ratlines across them
  for (const side of [-1, 1]) {
    const rx = side < 0 ? X0 + 0.3 : X1 - 0.3;
    const zs = [-1.8, -0.6, 0.6, 1.8].map((o) => MAST.z + o);
    zs.forEach((z, i) => R.push(strand('tarredRope', [MAST.x + side * 0.1, topY, MAST.z + (i - 1.5) * 0.08], [rx, DECK_Y + BULWARK + 0.1, z], 0.022)));
    if (!phone) {
      for (let k = 1; k <= 5; k++) {
        const f = k / 6.4; // up the shroud from the rail
        const at = (i) => { const a = [rx, DECK_Y + BULWARK + 0.1, zs[i]]; const b = [MAST.x + side * 0.1, topY, MAST.z + (i - 1.5) * 0.08]; return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f]; };
        R.push(strand('tarredRope', at(0), at(3), 0.014, 4));
      }
    }
  }
  // stays fore and aft, and the bowsprit's own
  R.push(strand('tarredRope', [MAST.x, topY, MAST.z], [MAST.x, DECK_Y + 3.2, Z0 - 6.4], 0.03));
  R.push(strand('tarredRope', [MAST.x, topY, MAST.z], [MAST.x, DECK_Y + BULWARK + 0.1, Z0 + 0.4], 0.03));
  R.push(strand('tarredRope', [MAST.x, topY, MAST.z], [MAST.x, DECK_Y + BULWARK + 0.1, Z1 - 0.4], 0.03));
  // lifts: masthead to each yard's ends
  for (const [y, len] of YARDS) for (const s of [-1, 1]) R.push(strand('tarredRope', [MAST.x, DECK_Y + Math.min(11.5, y + 1.5), MAST.z], [MAST.x + s * len / 2, DECK_Y + y, MAST.z - 0.34], 0.016, 4));
  return mergeGeo(R);
}

function sailGeometry(i) {
  const { w, h } = SAIL[i];
  const g = new THREE.PlaneGeometry(w, h, 8, 6);
  const p = g.attributes.position; const uv = g.attributes.uv;
  for (let k = 0; k < p.count; k++) {
    const u = p.getX(k) / w + 0.5; const v = 0.5 - p.getY(k) / h; // v 0 at the yard, 1 at the foot
    p.setZ(k, 0.32 * Math.sin(Math.PI * u) * Math.sin(Math.PI * Math.min(1, v * 0.9 + 0.1)) * (h / 3.2)); // belly toward +z, the way she is going
    p.setY(k, p.getY(k) - h / 2); // top edge on the yard
    uv.setXY(k, uv.getX(k) * (w / TILE.canvas), uv.getY(k) * (h / TILE.canvas));
  }
  g.computeVertexNormals();
  return g;
}

/**
 * Builds the ship under `parent`. `mats` are engraving.js's shared materials; `sun` is dock.js's low sun (the one light
 * this file touches, and only through sunGainAt). Returns { group, update, probe, setReducedFlash, dispose }.
 */
export function buildPequod(parent, cfg, tier, { mats = {}, sun = null, compassFaceMat = null, gaugeFaceMat = null } = {}) {
  const phone = !!(tier && tier.name === 'phone');
  const flat = (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.85 });
  const M = (k, c) => mats[k] || flat(c);
  const group = new THREE.Group(); group.name = 'dock:pequod';
  const own = [];
  const add = (geo, mat, { cast = false, recv = false, name = '' } = {}) => {
    const m = new THREE.Mesh(geo, mat); m.castShadow = cast; m.receiveShadow = recv; m.name = name; m.frustumCulled = false; group.add(m); own.push(geo); return m;
  };
  add(plankGeometry(), M('plank', 0x5a4330), { recv: true, name: 'pequod:hull' });
  add(timberGeometry(), M('timber', 0x3b2a1e), { cast: true, recv: true, name: 'pequod:timber' });
  add(boneGeometry(), M('bone', 0xe6ddc6), { name: 'pequod:rail' });
  add(ropeGeometry(phone), M('tarredRope', 0x2a2018), { name: 'pequod:rigging' });

  // the three sails, furled on their yards until cast-off
  const sailMat = (mats.canvas ? mats.canvas.clone() : flat(0xd9cfb8)); sailMat.side = THREE.DoubleSide;
  const sails = SAIL.map((s, i) => {
    const m = add(sailGeometry(i), sailMat, { cast: true, name: `pequod:sail${i}` });
    m.position.set(MAST.x, DECK_Y + YARDS[i][0] - 0.06, MAST.z - 0.34 - 0.04); m.scale.y = SAILS.furled;
    return m;
  });

  // the try-works: brick on the logic's own box, two pots, a lit fire door (hidden while the glass is up)
  const tw = dockProps().find((p) => p.kind === 'tryworks');
  const tryworks = new THREE.Group(); tryworks.name = 'pequod:tryworks'; group.add(tryworks);
  const brickMat = M('brick', 0x5a3a2e).clone();
  if (brickMat.map) { brickMat.emissiveMap = brickMat.map; }
  brickMat.emissive = new THREE.Color(OIL_AMBER); brickMat.emissiveIntensity = 0.5; // the flame's warmth in the brick; the map keeps the cut lines dark
  const twBody = new THREE.Mesh(mergeGeo([box('brick', tw.minX, tw.maxX, DECK_Y, DECK_Y + tw.h, tw.minZ, tw.maxZ), box('brick', tw.minX + 0.5, tw.maxX - 0.5, DECK_Y + tw.h, DECK_Y + tw.h + 0.7, tw.minZ + 0.3, tw.maxZ - 0.3)]), brickMat);
  const pots = [tw.minX + 0.5, tw.maxX - 0.5].map((x) => { const g = new THREE.CylinderGeometry(0.46, 0.4, 0.4, 14); g.translate(x, DECK_Y + tw.h + 0.2, (tw.minZ + tw.maxZ) / 2); return g; });
  const twPots = new THREE.Mesh(mergeGeo(pots), M('steelPlate', 0x3a3f40));
  const fireMat = new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.6, roughness: 0.5 });
  const twFire = new THREE.Mesh(mergeGeo([box('timber', tw.x - 0.45, tw.x + 0.45, DECK_Y + 0.15, DECK_Y + 0.6, tw.maxZ - 0.02, tw.maxZ + 0.03)]), fireMat);
  for (const m of [twBody, twPots, twFire]) { m.frustumCulled = false; tryworks.add(m); own.push(m.geometry); }

  // the binnacle: brass over the pedestal, the compass set into its top, the depth gauge forward, a steady arc-white lamp
  const tb = dockProps().find((p) => p.kind === 'tiller');
  const topY = DECK_Y + tb.h;
  const brass = [box('brass', tb.minX - 0.04, tb.maxX + 0.04, DECK_Y + 0.78, topY, tb.minZ - 0.04, tb.maxZ + 0.04)];
  const rim = new THREE.CylinderGeometry(0.28, 0.28, 0.04, 16); rim.translate(tb.x - 0.35, topY + 0.02, tb.z); brass.push(rim);
  const hood = new THREE.CylinderGeometry(0.12, 0.2, 0.14, 12); hood.translate(tb.x + 0.45, topY + 0.07, tb.z); brass.push(hood);
  const gRim = new THREE.CylinderGeometry(0.14, 0.14, 0.05, 12); gRim.rotateX(Math.PI / 2); gRim.translate(tb.x, topY - 0.35, tb.maxZ + 0.045); brass.push(gRim);
  add(mergeGeo(brass), M('brass', 0xb08a3c), { cast: true, name: 'pequod:binnacle' });
  const face = new THREE.CylinderGeometry(0.24, 0.24, 0.02, 16); face.translate(tb.x - 0.35, topY + 0.05, tb.z);
  add(face, compassFaceMat || M('newsprint', 0xd9cfb8), { name: 'pequod:compass' });
  const arcMat = new THREE.MeshStandardMaterial({ color: ARC_WHITE, emissive: ARC_WHITE, emissiveIntensity: 1.3, roughness: 0.4 }); // steady: nothing writes this
  const lamp = new THREE.SphereGeometry(0.1, 10, 8); lamp.translate(tb.x + 0.45, topY + 0.26, tb.z);
  add(lamp, arcMat, { name: 'pequod:binnacle-lamp' });
  const gauge = new THREE.CylinderGeometry(0.1, 0.1, 0.02, 12); gauge.rotateX(Math.PI / 2); gauge.translate(tb.x, topY - 0.35, tb.maxZ + 0.07);
  add(gauge, gaugeFaceMat || arcMat, { name: 'pequod:depth-gauge' });

  // the amber lamp heads: at the gangway head, the mast, the bulwark (each is a pool seat in dock.js; they cost no light)
  const lampGeo = [[6.2, 4.4, -5], [MAST.x + 0.55, DECK_Y + 3.0, MAST.z], [13.45, DECK_Y + 1.5, -27]].map(([x, y, z]) => { const g = new THREE.SphereGeometry(0.1, 8, 6); g.translate(x, y, z); return g; });
  add(mergeGeo(lampGeo), new THREE.MeshStandardMaterial({ color: OIL_AMBER, emissive: OIL_AMBER, emissiveIntensity: 1.6, roughness: 0.4 }), { name: 'pequod:lamps' });

  // the coin, brass nailed to the mast's face to the stern, warming over the glass's hold
  const coinMat = (mats.brass ? mats.brass.clone() : new THREE.MeshStandardMaterial({ color: 0xb08a3c, metalness: 0.6, roughness: 0.4 }));
  coinMat.emissive = new THREE.Color(OIL_AMBER); coinMat.emissiveIntensity = 0;
  const coinGeo = new THREE.CylinderGeometry(0.1, 0.1, 0.03, 18); coinGeo.rotateX(Math.PI / 2); coinGeo.translate(MAST.x, DECK_Y + 1.7, MAST.z + 0.29);
  add(coinGeo, coinMat, { name: 'pequod:coin' });
  parent.add(group);

  let reduced = false; let coinK = 0; let sunGain = 0;
  const drops = [0, 0, 0];
  function update(sim) {
    const w = sim && sim.waves;
    if (!w) return;
    // the sails: from the scene's own clock (a held or skipped scene shows the right drop for its t); after cast-off they hang; before, they are furled
    const sc = w.scene && w.scene.kind === 'castoff' ? w.scene : null;
    const t = sc ? sc.t : (w.stage >= 4 ? 1e9 : -1);
    for (let i = 0; i < sails.length; i++) {
      drops[i] = sailDrop(i, t);
      sails[i].scale.y = SAILS.furled + (1 - SAILS.furled) * drops[i];
    }
    // the coin and the low sun, over the glass's hold; the telescope hides the try-works as it always did
    const need = (sim.cfg && sim.cfg.glass && sim.cfg.glass.hold) || 0.6;
    coinK = coinHoldK(w.glass, need);
    sunGain = sunGainAt(coinK, reduced);
    coinMat.emissiveIntensity = COIN_GLOW * sunGainAt(coinK, false);
    if (sun) { sun.intensity = sun.intensity * (1 + SUN_RISE * sunGainAt(coinK, reduced)); }
    tryworks.visible = !(w.glass && w.glass.up);
  }
  return {
    group, update,
    setReducedFlash(v) { reduced = !!v; },
    probe: () => ({ sail0: drops[0], sail1: drops[1], sail2: drops[2], coinK, sunGain }),
    dispose() { for (const g of own) g.dispose(); sailMat.dispose(); coinMat.dispose(); arcMat.dispose(); fireMat.dispose(); brickMat.dispose(); },
  };
}
