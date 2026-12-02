// The maze wood prototype, band 1 only, behind the switch (window.__mazeWood) (logic/mazewood.js says what and why). forest.js
// builds band 1's lists exactly as always and, with the switch on, hands its tall trees and its hedge pieces
// to buildMazeWood before it makes zone 1's meshes; every other band, and band 1 with the switch off, is
// untouched (the wood's one generator has been run to the end by then).
//
// What is drawn (all in zone 1's group, so it shows and hides with the zone):
//   - the rich trees: the walk's own kit (tunnelwood.js kitFor: textures, fluted trunk, limb, leaf card,
//     blueprints and wind, the same programs the walk's view through the last gate uses), one tree per tall-tree
//     spot, its crown's leaves in the maze's greens and its bark in the maze's brown (instance colour over each
//     texture's mean, so the court's daylight lights them as it lit the maze's), limbs and cards that would hang
//     in a corridor under 5.2 m left off. Full within R of the eye (the radial window), otherwise its simple
//     maze tree, at the same place.
//   - the hedges: the same bushes and small trees in the same places (they fill the collision boxes), with the
//     walk's leaf atlas (a leaf-mass tile made from its bush spray) and its bark laid over them in world space,
//     and the walk's wind; leaf cards from the atlas on each face that looks onto a corridor, within R.
//   - shadows: the band's tall and small trees cast exactly the shadows they cast before (a shadow-only copy of
//     their simple trees); the rich trees and the cards cast none (as on the walk).
// Streaming: the zone is cut into 8 m chunks (the maze's cells, and as wide in the belt). The chunks within R
// of the eye are alive, nearest first, while the zone's caps on rich trees and leaf cards hold; a chunk's
// instances are expanded once, a chunk or more a frame inside the tier's time budget, and kept (the band's
// whole expansion is under 2 MB); when the alive set changes the meshes are rewritten from them.
// No light is added. The court's daylight rig lights all of it.

import * as THREE from 'three';
import { kitFor, TILE, WIND, LIFT, foliageCard } from './tunnelwood.js';
import { TUNNEL } from '../logic/tunnelwalk.js';
import { MAZE } from '../logic/courtmap.js';
import { woodGreen, SUN_LIGHT } from '../logic/courtlook.js';
import { naturalSet, kindGeometry } from './mazenatural.js'; // the natural shapes (the owner, 2026-12-01)
import {
  MAZE_WOOD, ZONE, fitTrunk, intrudes, chunkOf, radialWindow, walledAt, CHUNK_COLS, CHUNK_ROWS,
} from '../logic/mazewood.js';

const FLOOR = TUNNEL.floor; // the walk's materials sway from this height (WIND.uBase): the rich group stands it at the wood's 0
const TALL = 8.5; // a tree this tall or more is a tall tree (forest.js: 9 to 19 m; the wall's own small trees 3.2 to 4.8 m)
const VICT_GREENS = [0x57b04e, 0x3f9a45, 0x6ab650]; // mazetrees.js victorianTree's leaf, by kind
const STEM = 0x7a5a3c; // mazetrees.js: the Victorian tree's stem
const BARE = 0x9a968c; // mazetrees.js: the bare tree's bark
// The leaf and bark retune for the court's daylight (R27, the lit against the shadowed, measured on the stills):
// the rich crowns stand mostly in the sun, and their cards and bark at the maze's own tones read dimmer in it than
// the sunlit path round them, so they are lifted; the hedges' cards, mostly in the walls' shade, go a little down.
const HEDGE_LIFT = 1.0; // over the leaf mass's own mean
const CROWN_TONE = 1.25; // the rich trees' cards
const BARK_TONE = 1.3; // the rich trees' bark
const CARD_TONE = 0.85; // the hedges' cards

const _m = new THREE.Matrix4(); const _l = new THREE.Matrix4(); const _w = new THREE.Matrix4(); const _t = new THREE.Matrix4();
const _p = new THREE.Vector3(); const _s = new THREE.Vector3(); const _q = new THREE.Quaternion(); const _e = new THREE.Euler();
const _v = new THREE.Vector3(); const _u = new THREE.Vector3(0, 1, 0); const _c = new THREE.Color(); const _c2 = new THREE.Color();
const hash = (a, b) => { const v = Math.sin(a * 127.1 + b * 311.7) * 43758.5453; return v - Math.floor(v); };

/** A seeded generator (mulberry32). */
function rng(seed) {
  let s = seed | 0;
  return () => {
    s = (s + 0x6d2b79f5) | 0;
    let t = Math.imul(s ^ (s >>> 15), s | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---- the hedge's surface: a leaf-mass tile made from the atlas's bush spray, and the walk's bark ---------
const SURFACES = new Map();
function surfaces(kit) {
  if (SURFACES.has(kit)) return SURFACES.get(kit);
  const atlas = kit.mats.leaf.map.image;
  const n = 256;
  const cv = document.createElement('canvas');
  cv.width = cv.height = n;
  const g = cv.getContext('2d');
  const sh = kit.far.atlas.shrub;
  g.fillStyle = `rgb(${Math.round(sh[0] * 140)},${Math.round(sh[1] * 140)},${Math.round(sh[2] * 140)})`; // the shade between the sprays
  g.fillRect(0, 0, n, n);
  const r = rng(0x4ed9e);
  for (let i = 0; i < 26; i++) {
    const x = r() * n; const y = r() * n; const s = n * (0.42 + r() * 0.3); const a = r() * Math.PI * 2;
    const tile = i % 5 === 4 ? TILE.oak : TILE.shrub;
    for (const ox of [-n, 0, n]) for (const oy of [-n, 0, n]) { // tiling: each spray drawn wrapped
      g.save(); g.translate(x + ox, y + oy); g.rotate(a);
      g.drawImage(atlas, tile[0] * 512, (0.5 - tile[1]) * 512, 256, 256, -s / 2, -s / 2, s, s);
      g.restore();
    }
  }
  const d = g.getImageData(0, 0, n, n).data;
  const mean = [0, 0, 0];
  for (let i = 0; i < d.length; i += 4) { mean[0] += d[i]; mean[1] += d[i + 1]; mean[2] += d[i + 2]; }
  for (let k = 0; k < 3; k++) mean[k] /= (d.length / 4) * 255;
  const leaf = new THREE.CanvasTexture(cv);
  leaf.wrapS = leaf.wrapT = THREE.RepeatWrapping;
  leaf.colorSpace = THREE.NoColorSpace; // sampled raw, as the walk's own textures are (tunnelwood.js SAMPLE_SPACE)
  leaf.anisotropy = 4;
  const bark = new THREE.CanvasTexture(kit.textures[0].image);
  bark.wrapS = bark.wrapT = THREE.RepeatWrapping;
  bark.colorSpace = THREE.NoColorSpace;
  const out = { leaf, bark, leafMean: mean, barkMean: kit.far.bark };
  SURFACES.set(kit, out);
  return out;
}

/**
 * The hedge's material: the maze's matte, with the leaf mass (aBark 0) or the bark (aBark 1) laid over its
 * vertex colour in world space (one sample of the face's main axis), each divided by its mean so the hedge
 * keeps its colour, and the walk's broad gust (its clock and strength, WIND) on everything above 0.3 of a
 * piece's own height (the stems and the bare wood stand still).
 */
const MATS = new Map();
export function hedgeMaterial(kit) {
  if (MATS.has(kit)) return MATS.get(kit);
  const S = surfaces(kit);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, metalness: 0 });
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = WIND.uTime;
    sh.uniforms.uWind = WIND.uWind;
    sh.uniforms.uLeafTex = { value: S.leaf };
    sh.uniforms.uBarkTex = { value: S.bark };
    sh.uniforms.uLeafGain = { value: new THREE.Vector3(...S.leafMean.map((v) => HEDGE_LIFT / Math.max(0.05, v))) };
    sh.uniforms.uBarkGain = { value: new THREE.Vector3(...S.barkMean.map((v) => 1 / Math.max(0.05, v))) };
    sh.uniforms.uSunWay = { value: new THREE.Vector3(...SUN_LIGHT) };
    sh.vertexShader = `uniform float uTime;\nuniform float uWind;\nattribute float aBark;\nvarying vec3 vTriP;\nvarying vec3 vTriN;\nvarying float vBark;\n${sh.vertexShader}`
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        mat4 triM = modelMatrix * instanceMatrix;
        vTriP = (triM * vec4(position, 1.0)).xyz;
        vTriN = normalize(mat3(triM) * objectNormal);
        vBark = aBark;
        vec4 hw = triM * vec4(0.0, 0.0, 0.0, 1.0);
        float hph = hw.x * 0.18 + hw.z * 0.14;
        float hg = sin(uTime * 0.85 + hph) * 0.65 + sin(uTime * 1.9 + hph * 1.7) * 0.35;
        float hk = max(0.0, position.y - 0.3) * (1.0 - aBark);
        transformed.x += hg * 0.22 * hk * uWind;
        transformed.z += cos(uTime * 0.78 + hph) * 0.18 * hk * uWind;`);
    sh.fragmentShader = `uniform sampler2D uLeafTex;\nuniform sampler2D uBarkTex;\nuniform vec3 uLeafGain;\nuniform vec3 uBarkGain;\nuniform vec3 uSunWay;\nvarying vec3 vTriP;\nvarying vec3 vTriN;\nvarying float vBark;\n${sh.fragmentShader}`
      .replace('#include <map_fragment>', `
        vec3 tn = abs(vTriN);
        vec2 tuv = tn.y > max(tn.x, tn.z) ? vTriP.xz : (tn.x > tn.z ? vTriP.zy : vTriP.xy);
        vec3 tl = texture2D(uLeafTex, tuv * 0.8).rgb * uLeafGain;
        vec3 tb = texture2D(uBarkTex, tuv * vec2(0.9, 0.45)).rgb * uBarkGain;
        diffuseColor.rgb *= mix(tl, tb, vBark);
        // a leaf mass is darker on its side away from the sun, where the leaves shade each other (the natural shapes'
        // soft normals; R27: the lit against the shadowed)
        diffuseColor.rgb *= mix(0.62 + 0.55 * max(0.0, dot(normalize(vTriN), uSunWay)), 1.0, vBark);`);
  };
  m.customProgramCacheKey = () => 'maze-hedge';
  MATS.set(kit, m);
  return m;
}

/** A geometry with its aBark: the first `stemN` vertices bark (all of them with stemN Infinity). */
function withBark(geo, stemN) {
  const g = geo.clone();
  const n = g.attributes.position.count;
  const a = new Float32Array(n);
  for (let i = 0; i < Math.min(n, stemN); i++) a[i] = 1;
  g.setAttribute('aBark', new THREE.BufferAttribute(a, 1));
  return g;
}

/**
 * buildMazeWood(zone, { tier, geo }): takes zone 1's tall trees and hedge pieces (forest.js's lists, emptied
 * here, so forest.js makes no meshes of its own for them) and draws them as the prototype. geo: forest.js's
 * shared geometries at the zone's depth: { clip, wild, vict: [3], haunt: [3] }. tier: a TIERS entry.
 * Returns { update(eye, time), stats(), group }.
 */
export function buildMazeWood(zone, { tier, geo, d = 0 }) {
  const mw = MAZE_WOOD.tiers[tier.name] || MAZE_WOOD.tiers.desktop;
  const kit = kitFor(tier);
  const group = new THREE.Group(); group.name = 'mazewood';
  zone.group.add(group);
  const rich = new THREE.Group(); rich.name = 'mazewood:rich';
  rich.position.y = -FLOOR; // the walk's wind measures height from its floor
  group.add(rich);

  // ---- what forest.js laid down -----------------------------------------------------------------------
  const take = { clip: zone.clip, wild: zone.wild, vict: zone.vict, haunt: zone.haunt };
  zone.clip = []; zone.wild = []; zone.vict = [[], [], []]; zone.haunt = [[], [], []];
  const parse = (it) => {
    it.m.decompose(_p, _q, _s);
    _e.setFromQuaternion(_q, 'YXZ');
    return { x: _p.x, y: _p.y, z: _p.z, rot: _e.y, sx: _s.x, sy: _s.y, sz: _s.z };
  };

  // ---- the rich trees: one per tall-tree spot ---------------------------------------------------------
  const tp = kit.geo.trunk.attributes.position;
  let unitReach = 0;
  for (let i = 0; i < tp.count; i++) unitReach = Math.max(unitReach, Math.hypot(tp.getX(i), tp.getZ(i)));
  if (unitReach > MAZE_WOOD.trunkBase) console.warn(`mazewood: the walk's trunk reaches ${unitReach.toFixed(2)}, past ${MAZE_WOOD.trunkBase}`);
  const trees = []; // { x, z, rot, sy, sxz, thin, species, bare, bp, list, kind, m, c, chunk, tone, cards }
  const keepSimple = { vict: [[], [], []], haunt: [[], [], []] }; // the small ones (and any tall one that cannot stand)
  const fits = { wall: 0, belt: 0, simple: 0, minThin: 1, moved: 0 };
  for (const list of ['vict', 'haunt']) {
    take[list].forEach((items, kind) => {
      for (const it of items) {
        const q = parse(it);
        if (q.sy < TALL) { keepSimple[list][kind].push(it); continue; }
        const bare = list === 'haunt';
        const species = bare ? (kind === 0 ? 'oak' : 'maple') : (kind === 1 ? 'maple' : 'oak');
        const tone = hash(q.x, q.z);
        const bps = kit.bp[species];
        const bp = bps[Math.floor(tone * 997) % bps.length];
        const sy = q.sy / bp.ext.h;
        const sxz = sy * (q.sx / q.sy);
        const tr = Math.hypot(bp.trunks[0], bp.trunks[1], bp.trunks[2]); // the trunk's radius in its blueprint
        const reach = unitReach * tr * sxz;
        const jx = MAZE.x0 + Math.round((q.x - MAZE.x0) / MAZE.cell) * MAZE.cell;
        const jz = MAZE.z0 - Math.round((MAZE.z0 - q.z) / MAZE.cell) * MAZE.cell;
        const fit = fitTrunk(q.x, q.z, reach, jx, jz);
        if (!fit) { fits.simple += 1; keepSimple[list][kind].push(it); continue; }
        fits[fit.where] += 1; fits.minThin = Math.min(fits.minThin, fit.thin);
        if (fit.x !== q.x || fit.z !== q.z) fits.moved += 1;
        const m = it.m.clone();
        m.elements[12] = fit.x; m.elements[14] = fit.z; // its simple tree stands where its rich one does
        trees.push({ x: fit.x, z: fit.z, rot: q.rot, sy, sxz, thin: fit.thin, species, bare, bp, list, kind, m, c: it.c, tone, chunk: chunkOf(fit.x, fit.z), cards: bare ? 0 : bp.leaves.length / 16 });
      }
    });
  }

  // ---- the hedge pieces and their cards' places (counted now, laid when their chunk is first alive) ------
  const hedges = []; // { kind: 'clip' | 'wild' | 'vict', it, q, chunk, faces: [[nx, nz]], top, crown }
  const faceOpen = (x, z, nx, nz, out) => !walledAt(x + nx * out, z + nz * out);
  for (const it of take.clip) {
    const q = parse(it);
    const c = Math.cos(q.rot); const s = Math.sin(q.rot);
    const faces = [];
    for (const [lx, lz, h] of [[1, 0, 0.65 * q.sx], [-1, 0, 0.65 * q.sx], [0, 1, 0.65 * q.sz], [0, -1, 0.65 * q.sz]]) {
      const nx = lx * c + lz * s; const nz = -lx * s + lz * c;
      if (faceOpen(q.x, q.z, nx, nz, h + 0.9)) faces.push([nx, nz, h]);
    }
    hedges.push({ kind: 'clip', it, q, chunk: chunkOf(q.x, q.z), faces, top: faces.length > 0 });
  }
  for (const it of take.wild) {
    const q = parse(it);
    const faces = [];
    for (let k = 0; k < 4; k++) {
      const a = q.rot + (k * Math.PI) / 2; const nx = Math.cos(a); const nz = Math.sin(a);
      if (faceOpen(q.x, q.z, nx, nz, q.sx + 0.9)) faces.push([nx, nz, 0.8 * q.sx]);
    }
    hedges.push({ kind: 'wild', it, q, chunk: chunkOf(q.x, q.z), faces, top: faces.length > 0 });
  }
  keepSimple.vict.forEach((items, kind) => {
    for (const it of items) {
      const q = parse(it);
      if (q.sy >= TALL) continue; // (a tall one that could not stand rich keeps its plain crown)
      hedges.push({ kind: 'vict', vk: kind, it, q, chunk: chunkOf(q.x, q.z), faces: [], top: true, crown: true });
    }
  });
  const cardsOf = (h) => (h.crown ? 1 + mw.hedgeCards : h.faces.length * mw.hedgeCards + (h.top ? 1 : 0));

  // per chunk: its trees, its hedges and what they count
  const NCH = CHUNK_COLS * CHUNK_ROWS;
  const chunks = Array.from({ length: NCH }, () => ({ trees: [], hedges: [], ready: false, data: null }));
  const counts = Array.from({ length: NCH }, () => ({ trees: 0, cards: 0 }));
  trees.forEach((t, i) => { chunks[t.chunk].trees.push(i); counts[t.chunk].trees += 1; counts[t.chunk].cards += t.cards; });
  for (const h of hedges) { chunks[h.chunk].hedges.push(h); counts[h.chunk].cards += cardsOf(h); }

  // ---- materials and meshes -----------------------------------------------------------------------------
  const hedgeMat = hedgeMaterial(kit);
  const shadowMat = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // casts, draws nothing
  const zoneSphere = new THREE.Sphere(new THREE.Vector3(0, 6, (ZONE.minZ + ZONE.maxZ) / 2), 90);
  function mesh(parent, g, mat, cap, name, cast) {
    const im = new THREE.InstancedMesh(g, mat, Math.max(1, cap));
    im.name = name; im.count = 0; im.castShadow = cast; im.receiveShadow = !cast || mat !== shadowMat;
    im.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    im.setColorAt(0, _c.setRGB(1, 1, 1));
    im.instanceColor.setUsage(THREE.DynamicDrawUsage);
    im.boundingSphere = zoneSphere.clone();
    parent.add(im);
    return im;
  }
  // the hedge pieces, as forest.js laid them (static), and the tall trees' simple trees (far) after them
  const statics = [];
  const addStatic = (g, items, name, extra = 0) => {
    const im = mesh(group, g, hedgeMat, items.length + extra, name, false);
    items.forEach((it, i) => { im.setMatrixAt(i, it.m); im.setColorAt(i, it.c || _c.setRGB(1, 1, 1)); });
    im.count = items.length; im.userData.base = items.length;
    statics.push(im);
    return im;
  };
  // the hedge blocks, the bushes and the Victorian trees (small, and the tall ones while their rich tree is not
  // drawn) as the natural shapes (engine/mazenatural.js), with their levels of detail; the bare trees as before
  const treeKey = new Int32Array(trees.length).fill(-1);
  const victLists = [0, 1, 2].map((k) => {
    const small = keepSimple.vict[k];
    const tall = [];
    trees.forEach((t, ti) => { if (t.list === 'vict' && t.kind === k) tall.push(ti); });
    return { small, tall };
  });
  const nat = naturalSet(group, { clip: take.clip, wild: take.wild, vict: victLists.map((v) => [...v.small, ...v.tall.map((ti) => trees[ti])]) }, {
    tier, d, mat: hedgeMat, cast: { clip: true, wild: false, oak: false, beech: false, holly: false, hawthorn: false }, name: 'mazewood:natural',
  });
  victLists.forEach((v, k) => v.tall.forEach((ti, j) => { treeKey[ti] = nat.keys[k][v.small.length + j]; }));
  const SHADOW_KIND = ['oak', 'holly', 'beech']; // the shadows the Victorian trees cast before, from the natural far tree of their kind
  const farOf = { vict: [null, null, null], haunt: [] };
  for (const list of ['vict', 'haunt']) {
    for (let k = 0; k < 3; k++) {
      const small = keepSimple[list][k];
      const tall = trees.filter((t) => t.list === list && t.kind === k).length;
      if (!small.length && !tall) { farOf[list][k] = null; continue; }
      if (list === 'haunt') farOf[list][k] = addStatic(withBark(geo.haunt[k], Infinity), small, `mazewood:${list}${k}`, tall);
      // the shadows they cast before: every one of this kind, small and tall, simple, shadow only
      const all = [...small, ...trees.filter((t) => t.list === list && t.kind === k)];
      if (list === 'vict' || k < 2) {
        const sg = list === 'vict' ? kindGeometry(SHADOW_KIND[k], 'far', 0, d) : geo[list][k];
        const sm = mesh(group, sg, shadowMat, all.length, `mazewood:shadow:${list}${k}`, true);
        all.forEach((it, i) => sm.setMatrixAt(i, it.m));
        sm.count = all.length;
        sm.computeBoundingSphere();
      }
    }
  }
  for (const im of statics) im.computeBoundingSphere();

  // the rich kinds: the walk's materials, their own geometry copies (the per-instance sway and atlas tile)
  const maxOf = (k) => Math.max(1, ...['oak', 'maple'].flatMap((sp) => kit.bp[sp].map((v) => v[k].length / 16)));
  const KINDS = [
    { name: 'trunk', g: kit.geo.trunk, mat: kit.mats.wood, cap: mw.richCap * maxOf('trunks'), tile: false },
    { name: 'branch', g: kit.geo.branch, mat: kit.mats.wood, cap: mw.richCap * maxOf('branches'), tile: false },
    { name: 'leaf', g: kit.geo.card, mat: kit.mats.leaf, cap: Math.min(mw.cardCap, mw.richCap * maxOf('leaves')), tile: true },
    { name: 'hedgeleaf', g: foliageCard(1), mat: kit.mats.leaf, cap: mw.cardCap, tile: true },
  ];
  const TRUNK = 0; const BRANCH = 1; const LEAF = 2; const HLEAF = 3;
  const richMeshes = KINDS.map((k) => {
    const g = k.g.clone();
    g.setAttribute('aSway', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, k.cap)), 1));
    if (k.tile) g.setAttribute('aTile', new THREE.InstancedBufferAttribute(new Float32Array(Math.max(1, k.cap) * 2), 2));
    return mesh(rich, g, k.mat, k.cap, `mazewood:${k.name}`, false);
  });

  // ---- a chunk's expansion ---------------------------------------------------------------------------
  // per kind: { m: number[] (16 each), c: number[] (3 each), a: number[] (sway, tileU, tileV) }
  const newData = () => KINDS.map(() => ({ m: [], c: [], a: [], n: 0 }));
  const push = (d, k, mat, col, sway, tile) => {
    const b = d[k]; for (let i = 0; i < 16; i++) b.m.push(mat.elements[i]);
    b.c.push(col.r, col.g, col.b); b.a.push(sway, tile ? tile[0] : 0, tile ? tile[1] : 0); b.n += 1;
  };
  const F = kit.far;
  const barkK = [STEM, BARE].map((hex) => new THREE.Color(hex)).map((c) => [c.r / Math.max(0.05, F.bark[0]), c.g / Math.max(0.05, F.bark[1]), c.b / Math.max(0.05, F.bark[2])]);
  const reachOf = (e) => Math.max(Math.hypot(e[0], e[1], e[2]), Math.hypot(e[8], e[9], e[10]));
  function treeInto(d, t, ti) {
    const r = rng(0x7a11 + ti * 7919);
    _m.compose(_p.set(t.x, FLOOR - 0.1, t.z), _q.setFromEuler(_e.set(0, t.rot, 0)), _s.set(t.sxz, t.sy, t.sxz));
    const hv = hash(t.tone, 3.1); const bk = barkK[t.bare ? 1 : 0];
    const sway = t.bare ? 0.8 : 1;
    const bc = _c2.setRGB(bk[0], bk[1], bk[2]).multiplyScalar((0.85 + 0.3 * hv) * BARK_TONE);
    for (const [arr, k] of [[t.bp.trunks, TRUNK], [t.bp.branches, BRANCH]]) {
      for (let i = 0; i < arr.length / 16; i++) {
        _l.fromArray(arr, i * 16);
        _w.multiplyMatrices(_m, _l);
        if (k === TRUNK) _w.multiply(_t.makeScale(t.thin, 1, t.thin)); // (thinned to stand inside its wall)
        else {
          const e = _w.elements; const rr = reachOf(e) * 0.9;
          const tx = e[12] + e[4] * 0.94; const ty = e[13] + e[5] * 0.94; const tz = e[14] + e[6] * 0.94;
          if (intrudes(e[12], e[13] - FLOOR, e[14], rr) || intrudes(tx, ty - FLOOR, tz, rr) || intrudes((e[12] + tx) / 2, (e[13] + ty) / 2 - FLOOR, (e[14] + tz) / 2, rr)) continue;
        }
        push(d, k, _w, bc, sway, null);
      }
    }
    if (t.bare) return;
    const leafHex = woodGreen(VICT_GREENS[t.kind], 0);
    const at = F.atlas[t.species] || F.atlas.oak;
    for (let i = 0; i < t.bp.leaves.length / 16; i++) {
      const j1 = r(); const j2 = r();
      _l.fromArray(t.bp.leaves, i * 16);
      _w.multiplyMatrices(_m, _l);
      const e = _w.elements;
      if (intrudes(e[12], e[13] - FLOOR, e[14], reachOf(e) * 0.95)) continue;
      _c.setHex(leafHex).offsetHSL((j1 - 0.5) * 0.04, 0, (j2 - 0.5) * 0.08).multiplyScalar((0.92 + 0.16 * hv) * CROWN_TONE);
      _c.setRGB(_c.r / Math.max(0.05, at[0]), _c.g / Math.max(0.05, at[1]), _c.b / Math.max(0.05, at[2]));
      push(d, LEAF, _w, _c, sway, TILE[t.species]);
    }
  }
  const HEDGE_GREEN = { clip: 0x3d9444, wild: 0x5f8a52 };
  const shrubMean = F.atlas.shrub;
  function cardAt(d, x, y, z, nx, ny, nz, size, col, r) {
    _v.set(nx, ny, nz).normalize();
    _q.setFromUnitVectors(_u, _v);
    _t.makeRotationY(r() * Math.PI * 2);
    _w.compose(_p.set(x - _v.x * 0.2 * size, y - _v.y * 0.2 * size + FLOOR, z - _v.z * 0.2 * size), _q, _s.set(size, size, size)).multiply(_t);
    push(d, HLEAF, _w, col, 0.45, TILE.shrub);
  }
  function hedgeInto(d, h, hi) {
    const r = rng(0x5eed + hi * 131 + h.chunk * 7);
    const q = h.q;
    const base = h.kind === 'vict' ? woodGreen(VICT_GREENS[h.vk], 0) : woodGreen(HEDGE_GREEN[h.kind], 0);
    const tint = h.it.c || _c2.setRGB(1, 1, 1);
    const col = () => {
      _c.setHex(base).offsetHSL((r() - 0.5) * 0.03, 0, (r() - 0.5) * 0.08).multiplyScalar(CARD_TONE);
      return _c.setRGB(_c.r * tint.r / Math.max(0.05, shrubMean[0]), _c.g * tint.g / Math.max(0.05, shrubMean[1]), _c.b * tint.b / Math.max(0.05, shrubMean[2]));
    };
    const big = tier.name === 'phone' ? 1.25 : 1; // fewer cards on the phone, each a little larger (the walk's own trade)
    if (h.crown) { // the small tree's ball or cone of leaf: cards round it and one on its crown
      const cy = q.sy * 0.66; const cr = 0.27 * q.sx;
      for (let k = 0; k < mw.hedgeCards; k++) {
        const a = r() * Math.PI * 2;
        cardAt(d, q.x + Math.cos(a) * cr, cy, q.z + Math.sin(a) * cr, Math.cos(a), 0.6, Math.sin(a), (0.75 + r() * 0.3) * big, col(), r);
      }
      cardAt(d, q.x, q.sy * 0.85, q.z, 0, 1, 0, (0.7 + r() * 0.3) * big, col(), r);
      return;
    }
    const topY = h.kind === 'clip' ? 1.6 * q.sy : 1.35 * q.sy;
    for (const [nx, nz, out] of h.faces) {
      const tx = -nz; const tz = nx;
      for (let k = 0; k < mw.hedgeCards; k++) {
        const u = (mw.hedgeCards === 1 ? 0 : (k / (mw.hedgeCards - 1) - 0.5) * 0.7) + (r() - 0.5) * 0.2;
        const y = topY * (0.35 + r() * 0.4);
        cardAt(d, q.x + nx * out + tx * u, y, q.z + nz * out + tz * u, nx, 0.55, nz, (0.7 + r() * 0.3) * big, col(), r);
      }
    }
    if (h.top) cardAt(d, q.x, topY - 0.1, q.z, (r() - 0.5) * 0.4, 1, (r() - 0.5) * 0.4, (0.65 + r() * 0.3) * big, col(), r);
  }
  const perf = { expands: 0, expandMs: 0, maxExpandMs: 0, commits: 0, maxCommitMs: 0, lastCommitMs: 0 };
  function expand(ci) {
    const t0 = performance.now();
    const ch = chunks[ci]; const d = newData();
    for (const ti of ch.trees) treeInto(d, trees[ti], ti);
    ch.hedges.forEach((h, hi) => hedgeInto(d, h, hi));
    ch.data = d.map((b) => ({ m: new Float32Array(b.m), c: new Float32Array(b.c), a: new Float32Array(b.a), n: b.n }));
    ch.ready = true;
    const ms = performance.now() - t0;
    perf.expands += 1; perf.expandMs += ms; perf.maxExpandMs = Math.max(perf.maxExpandMs, ms);
  }

  // ---- the window and the commit ---------------------------------------------------------------------
  let alive = new Set(); // the chunks drawn now
  let want = []; // the chunks the window wants, nearest first
  const isFull = new Uint8Array(trees.length);
  function commit() {
    const t0 = performance.now();
    const show = want.filter((ci) => chunks[ci].ready);
    alive = new Set(show);
    isFull.fill(0);
    for (const ci of show) for (const ti of chunks[ci].trees) isFull[ti] = 1;
    KINDS.forEach((k, ki) => {
      const im = richMeshes[ki];
      const M = im.instanceMatrix.array; const C = im.instanceColor.array;
      const sw = im.geometry.attributes.aSway.array; const tl = k.tile ? im.geometry.attributes.aTile.array : null;
      let o = 0;
      for (const ci of show) {
        const b = chunks[ci].data[ki];
        const n = Math.min(b.n, im.instanceMatrix.count - o);
        M.set(b.m.subarray(0, n * 16), o * 16); C.set(b.c.subarray(0, n * 3), o * 3);
        for (let i = 0; i < n; i++) { sw[o + i] = b.a[i * 3]; if (tl) { tl[(o + i) * 2] = b.a[i * 3 + 1]; tl[(o + i) * 2 + 1] = b.a[i * 3 + 2]; } }
        o += n;
      }
      im.count = o; im.visible = o > 0;
      im.instanceMatrix.clearUpdateRanges(); im.instanceMatrix.addUpdateRange(0, Math.max(16, o * 16)); im.instanceMatrix.needsUpdate = true;
      im.instanceColor.clearUpdateRanges(); im.instanceColor.addUpdateRange(0, Math.max(3, o * 3)); im.instanceColor.needsUpdate = true;
      const ga = im.geometry.attributes;
      ga.aSway.clearUpdateRanges(); ga.aSway.addUpdateRange(0, Math.max(1, o)); ga.aSway.needsUpdate = true;
      if (tl) { ga.aTile.clearUpdateRanges(); ga.aTile.addUpdateRange(0, Math.max(2, o * 2)); ga.aTile.needsUpdate = true; }
    });
    // the far ones: every tall tree not full, its natural tree (vict) or its simple bare tree after the kind's small ones
    trees.forEach((t, ti) => { if (treeKey[ti] >= 0) nat.hide(treeKey[ti], !!isFull[ti]); });
    for (const list of ['haunt']) {
      for (let k = 0; k < 3; k++) {
        const im = farOf[list][k];
        if (!im) continue;
        let o = im.userData.base;
        trees.forEach((t, ti) => {
          if (t.list !== list || t.kind !== k || isFull[ti]) return;
          im.setMatrixAt(o, t.m); im.setColorAt(o, t.c || _c.setRGB(1, 1, 1)); o += 1;
        });
        im.count = o;
        im.instanceMatrix.needsUpdate = true; im.instanceColor.needsUpdate = true;
      }
    }
    const ms = performance.now() - t0;
    perf.commits += 1; perf.lastCommitMs = ms; perf.maxCommitMs = Math.max(perf.maxCommitMs, ms);
  }
  const last = { x: NaN, z: NaN };
  let win = { list: [], trees: 0, cards: 0 };
  /** Once a frame while zone 1 is drawn: the wind's clock, the window, a chunk or more of expansion, the commit. */
  function update(eye, time) {
    WIND.uTime.value = time;
    LIFT.ground.value.setRGB(0, 0, 0); LIFT.bark.value.setRGB(0, 0, 0); // (the road's land lift: none in the wood)
    if (!eye) return;
    const jump = !(Math.hypot(eye.x - last.x, eye.z - last.z) < 8);
    if (jump || Math.hypot(eye.x - last.x, eye.z - last.z) > 0.5) {
      last.x = eye.x; last.z = eye.z;
      win = radialWindow(eye.x, eye.z, mw, counts, alive);
      want = win.list;
    }
    let grew = false;
    const deadline = performance.now() + mw.budgetMs;
    for (const ci of want) {
      if (chunks[ci].ready) continue;
      expand(ci); grew = true;
      if (!jump && performance.now() > deadline) break; // (a jump, a seat: all at once, as the walk does under a card)
    }
    const ready = want.filter((ci) => chunks[ci].ready);
    const same = ready.length === alive.size && ready.every((ci) => alive.has(ci));
    if (grew || !same) commit();
    nat.update(eye); // the natural shapes' levels of detail
  }

  function stats() {
    const n = (ki) => richMeshes[ki].count;
    return {
      tier: tier.name, R: mw.R, richCap: mw.richCap, cardCap: mw.cardCap, hedgeCards: mw.hedgeCards,
      rich: trees.length, full: isFull.reduce((a, v) => a + v, 0), fits, unitReach: +unitReach.toFixed(3),
      alive: alive.size, want: want.length, windowCards: win.cards,
      instances: { trunk: n(TRUNK), branch: n(BRANCH), treeCards: n(LEAF), hedgeCards: n(HLEAF) },
      natural: nat.stats(), hedges: hedges.length, perf: { ...perf, expandMs: +perf.expandMs.toFixed(1), maxExpandMs: +perf.maxExpandMs.toFixed(2), maxCommitMs: +perf.maxCommitMs.toFixed(2), lastCommitMs: +perf.lastCommitMs.toFixed(2) },
    };
  }
  /** The placements (tests and the harness): each rich tree's trunk and the hedge pieces' places. */
  function report() {
    return {
      trees: trees.map((t) => ({ x: t.x, z: t.z, h: t.sy * t.bp.ext.h, reach: unitReach * Math.hypot(t.bp.trunks[0], t.bp.trunks[1], t.bp.trunks[2]) * t.sxz * t.thin, bare: t.bare })),
      clip: take.clip.length, wild: take.wild.length, small: keepSimple.vict.flat().length + keepSimple.haunt.flat().length,
    };
  }
  return { group, update, stats, report, natural: nat };
}
