// The maze's natural shapes, behind the maze wood's switch (window.__mazeWood), in every band: forest.js lays its
// walls and trees out exactly as always (the same generator, the same places, scales and tints), and with the switch
// on hands each zone's clipped hedge blocks, wild bushes and Victorian trees to naturalSet, which draws them as
// rounded hedge blocks, lumpy hawthorn and yew mounds, and oaks, beeches, hollies and hawthorns (logic/mazelod.js
// kindOf) instead of boxes, balls on sticks and cones. The bare trees, the boulders and everything else stay
// forest.js's. Band 1 (engine/mazewood.js) uses the same set under its own rich trees and leaf cards.
//
// Per piece: its own lean and lobe layout from where it stands (logic/mazelod.js seedAt), on top of forest.js's own
// scale, turn and tint; never Math.random. Per tier, three levels of detail (logic/mazelod.js MAZE_LOD) with
// hysteresis, rebucketed when the eye has moved half a metre. One instanced mesh per kind, level and layout; an
// empty one is hidden (no draw). The leaves sway in the walk's wind and wear its leaf texture (mazewood.js
// hedgeMaterial); no light is added. Shadows: the hedge blocks and the trees cast as forest.js's did (band 1's trees
// keep their shadow-only copies there), the bushes cast none, as before.

import * as THREE from 'three';
import { treeGeometry, bushGeometry, hedgeGeometry } from './naturalkit.js';
import { SPECIES, BUSHES, LODS, HEDGE } from '../logic/naturalform.js';
import { MAZE_LOD, KIND_SCALE, inView, VIEW_TURN, lodStep, seedAt, variantAt, leanAt, LEAN, VARIANTS, kindOf, KINDS, foreground } from '../logic/mazelod.js';
import { woodGreen } from '../logic/courtlook.js';
import { WIND } from './tunnelwood.js';
import { mazeBoxes } from '../logic/courtmap.js';

const _p = new THREE.Vector3(); const _s = new THREE.Vector3(); const _q = new THREE.Quaternion(); const _q2 = new THREE.Quaternion();
const _e = new THREE.Euler(); const _c = new THREE.Color(1, 1, 1);

const WILD = [BUSHES.hawthorn, BUSHES.yew];
const SEEDS = { clip: 11, wild: 23, oak: 37, beech: 41, holly: 53, hawthorn: 67 };

// A piece buried in a wall (no side of it looks onto a corridor: its neighbours hide it) stays at the far level.
const BOXES = mazeBoxes();
const walled = (x, z) => BOXES.some((b) => x > b.minX && x < b.maxX && z > b.minZ && z < b.maxZ);
function inFront(kind, x, z, reach) {
  if (kind !== 'clip' && kind !== 'wild') return true; // the trees stand over the hedges
  if (!walled(x, z)) return true;
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * Math.PI * 2;
    if (!walled(x + Math.cos(a) * (reach + 0.9), z + Math.sin(a) * (reach + 0.9))) return true;
  }
  return false;
}
const SHADOW_MAT = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // casts, draws nothing

// R27 (the corridors' lit against their shadowed, >= 1.6): the crowns stand mostly in the sun over the hedges' shade,
// so their greens are lifted (as band 1's rich crowns are: mazewood.js CROWN_TONE); the hedges and bushes keep theirs.
const CROWN_TONE = 1.5;
const BUSH_TONE = 1.15; // the wild bushes' fronts are the corridors' lit green deeper in, against pale bare bark in shade
const lift = (hex, k) => new THREE.Color(hex).multiplyScalar(k).getHex();

const GEO = new Map();
/** The geometry of a kind at a level and layout, its greens greyed to the zone's depth d (forest.js's C7). Cached. */
export function kindGeometry(kind, lod, v, d) {
  const key = `${kind}|${lod}|${v}|${d.toFixed(2)}`;
  if (GEO.has(key)) return GEO.get(key);
  const seed = SEEDS[kind] * 101 + v * 7919;
  let g;
  if (kind === 'clip') g = hedgeGeometry(lod, seed, { leaf: woodGreen(0x3d9444, d) });
  else if (kind === 'wild') g = bushGeometry(WILD[v % 2], lod, seed, { leaf: lift(woodGreen(WILD[v % 2].leaf, d), BUSH_TONE) });
  else g = treeGeometry(SPECIES[kind], lod, seed, { leaf: lift(woodGreen(SPECIES[kind].leaf, d), CROWN_TONE) });
  GEO.set(key, g);
  return g;
}

/** How far a piece reaches from its centre (metres), for its distance to the eye. */
const reachOf = (kind, q) => (kind === 'clip' ? 0.75 * q.sx : kind === 'wild' ? q.sx : SPECIES[kind].crown.rx * q.sx);

/**
 * naturalSet(parent, lists, opts): lists { clip: items, wild: items, vict: [items, items, items] } (forest.js's
 * { m, c }); opts { tier (a TIERS entry), d (the zone's greying), mat (the material), cast: { kind: bool },
 * name }. Returns { update(eye), hide(key, on), stats(), inventory(), keys }. keys: the item index of each vict
 * item by [k][i], so band 1 can hide a tall tree while its rich one is drawn.
 */
export function naturalSet(parent, lists, opts) {
  const lodT = MAZE_LOD[opts.tier.name] || MAZE_LOD.desktop;
  const group = new THREE.Group(); group.name = opts.name || 'mazenatural';
  parent.add(group);
  const items = [];
  const keys = [[], [], []];
  const add = (it, list, k) => {
    it.m.decompose(_p, _q, _s);
    const q = { x: _p.x, y: _p.y, z: _p.z, sx: _s.x, sy: _s.y, sz: _s.z };
    const kind = kindOf(list, k, q.sy);
    const lean = leanAt(q.x, q.z, kind === 'clip' ? LEAN.clip : kind === 'wild' ? LEAN.bush : LEAN.tree);
    _q2.setFromEuler(_e.set(lean[0], 0, lean[1], 'XYZ'));
    const m = new THREE.Matrix4().compose(_p, _q.clone().multiply(_q2), _s);
    const reach = reachOf(kind, q);
    items.push({ kind, x: q.x, z: q.z, reach, front: inFront(kind, q.x, q.z, reach), v: variantAt(q.x, q.z, VARIANTS, SEEDS[kind]), m, c: it.c ? it.c.clone() : new THREE.Color(1, 1, 1), lv: -1, show: -1, hidden: false, seed: seedAt(q.x, q.z) });
    return items.length - 1;
  };
  for (const it of lists.clip || []) add(it, 'clip', 0);
  for (const it of lists.wild || []) add(it, 'wild', 0);
  (lists.vict || []).forEach((l, k) => { for (const it of l) keys[k].push(add(it, 'vict', k)); });

  // one mesh per kind, level and layout (far: one layout), sized for every piece that can be in it
  const meshes = {};
  const byKind = {};
  for (const kind of KINDS) {
    const mine = items.filter((t) => t.kind === kind);
    byKind[kind] = mine;
    if (!mine.length) continue;
    meshes[kind] = LODS.map((lod, li) => {
      const nv = li === 2 ? 1 : VARIANTS;
      return Array.from({ length: nv }, (_, v) => {
        const cap = li === 2 ? mine.length : mine.filter((t) => t.v === v).length;
        if (!cap) return null;
        const im = new THREE.InstancedMesh(kindGeometry(kind, lod, v, opts.d), opts.mat, cap);
        im.name = `${group.name}:${kind}:${lod}${nv > 1 ? v : ''}`;
        im.count = 0; im.visible = false;
        im.castShadow = !!(opts.cast && opts.cast[kind]); im.receiveShadow = true;
        im.setColorAt(0, _c);
        group.add(im);
        return im;
      });
    });
    // a tree's shadow: a shadow-only copy of every tree of the kind as its far shape (static: the shadows hold
    // still while the levels change, and cost what forest.js's simple trees' shadows did)
    if (opts.proxy && opts.proxy[kind]) {
      const sm = new THREE.InstancedMesh(kindGeometry(kind, 'far', 0, opts.d), SHADOW_MAT, mine.length);
      sm.name = `${group.name}:${kind}:shadow`; sm.castShadow = true; sm.receiveShadow = false;
      mine.forEach((t, i) => sm.setMatrixAt(i, t.m));
      sm.computeBoundingSphere();
      group.add(sm);
    }
  }

  const dirty = new Set();
  function rewrite(kind) {
    const lv = meshes[kind];
    for (const row of lv) for (const im of row) if (im) im.count = 0;
    for (const t of byKind[kind]) {
      if (t.hidden || !(t.show >= 0)) continue;
      const im = lv[t.show][t.show === 2 ? 0 : t.v];
      im.setMatrixAt(im.count, t.m); im.setColorAt(im.count, t.c); im.count += 1;
    }
    for (const row of lv) {
      for (const im of row) {
        if (!im) continue;
        im.visible = im.count > 0;
        im.instanceMatrix.needsUpdate = true; if (im.instanceColor) im.instanceColor.needsUpdate = true;
        if (im.count) im.computeBoundingSphere();
      }
    }
  }
  const last = { x: NaN, z: NaN, fx: 0, fz: 0 };
  const perf = { updates: 0, rewrites: 0, maxMs: 0 };
  const lines = Object.fromEntries(KINDS.map((k) => [k, { near: lodT.near * KIND_SCALE[k], mid: lodT.mid * KIND_SCALE[k], hyst: lodT.hyst }]));
  let camera = null;
  const _f = new THREE.Vector3();
  /**
   * Once a frame while the zone is drawn: the levels, rebucketed when the eye has moved half a metre or the view
   * has turned VIEW_TURN radians. view: { fx, fz, half } (the camera's level forward and half-width), or null for
   * no view test (then every piece is in view).
   */
  function viewOf() {
    if (!camera) { let sc = group; while (sc.parent) sc = sc.parent; camera = sc.children.find((o) => o.isCamera) || null; }
    if (!camera || !camera.isPerspectiveCamera) return null;
    camera.getWorldDirection(_f);
    const l = Math.hypot(_f.x, _f.z);
    if (l < 0.5) return null; // looking steeply down: no view test
    const half = Math.atan(Math.tan((camera.fov * Math.PI) / 360) * camera.aspect);
    return { fx: _f.x / l, fz: _f.z / l, half };
  }
  function update(eye) {
    if (!eye) return;
    const view = viewOf();
    const turned = view ? view.fx * last.fx + view.fz * last.fz < Math.cos(VIEW_TURN) : last.fx !== 0;
    if (Math.hypot(eye.x - last.x, eye.z - last.z) < 0.5 && !turned && !dirty.size) return;
    const t0 = performance.now();
    last.x = eye.x; last.z = eye.z; last.fx = view ? view.fx : 0; last.fz = view ? view.fz : 0;
    for (const t of items) {
      const dx = t.x - eye.x; const dz = t.z - eye.z;
      const d = Math.max(0, Math.hypot(dx, dz) - t.reach);
      const seen = !view || inView(dx, dz, t.reach, view.fx, view.fz, view.half);
      const lv = t.front ? lodStep(t.lv, d, lines[t.kind]) : 2;
      const show = seen ? lv : 2;
      if (show !== t.show) { t.show = show; dirty.add(t.kind); }
      t.lv = lv;
    }
    for (const kind of dirty) rewrite(kind);
    perf.rewrites += dirty.size; perf.updates += 1;
    dirty.clear();
    perf.maxMs = Math.max(perf.maxMs, performance.now() - t0);
  }
  /** Hides (or shows again) the piece with this key (band 1: a tall tree while its rich tree stands there). */
  function hide(key, on) {
    const t = items[key];
    if (!t || t.hidden === on) return;
    t.hidden = on; dirty.add(t.kind);
  }
  function stats() {
    const out = { lod: lodT, perf: { ...perf, maxMs: +perf.maxMs.toFixed(2) }, kinds: {} };
    for (const kind of Object.keys(meshes)) {
      const k = { near: 0, mid: 0, far: 0, tris: 0, draws: 0 };
      meshes[kind].forEach((row, li) => row.forEach((im) => { if (!im) return; k[LODS[li]] += im.count; k.tris += im.count * im.geometry.userData.tris; k.draws += im.count ? 1 : 0; }));
      out.kinds[kind] = k;
    }
    return out;
  }
  /** Every piece by kind: how many, how many in the foreground (logic/mazelod.js foreground). */
  function inventory() {
    const out = {};
    for (const kind of KINDS) {
      const mine = byKind[kind] || [];
      out[kind] = { n: mine.length, foreground: mine.filter((t) => foreground(t.x, t.z)).length, front: mine.filter((t) => t.front).length };
    }
    return out;
  }
  return { group, update, hide, stats, inventory, keys, items };
}

/** The Hatter's clipped hedge (forest.js: box blocks in zone 2's baked solid): the same blocks, rounded. */
export function roundHedgeParts(parts, hex) {
  return parts.map((g, i) => {
    g.computeBoundingBox();
    const b = g.boundingBox;
    const n = hedgeGeometry('near', 900 + i * 7, { leaf: hex });
    const out = new THREE.BufferGeometry();
    for (const a of ['position', 'normal', 'color']) out.setAttribute(a, n.attributes[a].clone());
    out.setIndex(n.index.clone());
    const sx = (b.max.x - b.min.x) / HEDGE.w; const sy = (b.max.y - b.min.y) / HEDGE.h; const sz = (b.max.z - b.min.z) / HEDGE.d;
    out.scale(sx, sy, sz).translate((b.min.x + b.max.x) / 2, b.min.y, (b.min.z + b.max.z) / 2);
    g.dispose();
    return out;
  });
}

/**
 * Every band but the first (zones 2 to 5: bands 2 to 4 and the approach): takes each zone's clip, wild and vict
 * lists (emptied here, so forest.js makes no meshes of its own for them) and draws them as natural sets in the zone's
 * group (so each shows and hides with its zone). zd(zone): the zone's greying. Returns { update(eye), stats(), inventory(), sets }.
 */
export function buildNaturalBands(zones, { tier, mat, zd }) {
  const sets = zones.map((zn) => {
    const lists = { clip: zn.clip, wild: zn.wild, vict: zn.vict };
    zn.clip = []; zn.wild = []; zn.vict = [[], [], []];
    return { zn, set: naturalSet(zn.group, lists, { tier, d: zd(zn), mat, cast: { clip: true }, proxy: { oak: true, beech: true, holly: true, hawthorn: true }, name: `mazenatural${zn.index}` }) };
  });
  return {
    sets,
    update(eye, time) {
      WIND.uTime.value = time; // the wood's wind clock (band 1's update sets it too)
      for (const { zn, set } of sets) if (zn.group.visible) set.update(eye);
    },
    stats() { const o = {}; for (const { zn, set } of sets) if (zn.group.visible) o[zn.index] = set.stats(); return o; },
    inventory() { const o = {}; for (const { zn, set } of sets) o[zn.index] = set.inventory(); return o; },
  };
}
