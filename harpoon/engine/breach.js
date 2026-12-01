// sea-1-dock-art (docs/features/sea-1-dock-art/02-design.md, Components): the yard's east stack
// and its dressing, the tumble, the dust, the blast glow and the heap at rest - lifted out of
// world.js (R6, backlog A7 and "A1 polish") so that file shrinks, per the design's own Decisions.
// Security A1 (architect review, 2026-11-24): this module now carries its own flash (the blast
// glow, FLASH.breach in dockart.js) and must be in world.js's reduced-flash fan-out - see
// setReducedFlash below and world.js's own.

import * as THREE from 'three';
import { WAYOUT, wayOf, SPLIT_B } from '../logic/wayout.js';
import { glowAt, tumblePlan, dustOpacityAt, DUST_COLOR, dockTier } from './dockart.js';
import { buildYardVista } from './yardvista.js'; // the yard round: the harbour seen from the yard

const STRIKE = WAYOUT.breach.beat + WAYOUT.breach.flight; // 1.75 s: the blast itself
const TUMBLE_S = WAYOUT.breach.flight; // 1.15 s: pieces land by STRIKE + TUMBLE_S = 2.9 s (design)
const DUST_S = WAYOUT.breach.dust; // 3.0 s: the dust clears
const SEED = 20261124; // fixed: the same seed always cuts the same debris field

// Pieces thrown: the tier row's tumblePieces (dockart.js): 12 on desktop, 7 on the phone tier (sea-2 R4).
// Boards plus one cask per footprint; the landing plan is dockart.js tumblePlan (pure, seeded, tested).

const clamp01 = (v) => Math.max(0, Math.min(1, v));
const smooth = (k) => { const t = clamp01(k); return t * t * (3 - 2 * t); };

/**
 * `yard`: the group to add meshes to. `CONFIG`: the yard's config (CONFIG.boxes for the stack,
 * CONFIG.breachDebris for the two footprints, CONFIG.arena.half). `boxUV` (optional): the
 * shared UV-mapping helper world.js's own walls use, so the stack keeps one texture family with
 * the rest of the east wall.
 */
export function buildBreach(yard, CONFIG, { boxUV, tier = dockTier({ override: 'desktop' }) } = {}) {
  const stack = CONFIG.boxes.find((b) => b.kind === 'stack');
  const stackMat = new THREE.MeshStandardMaterial({ color: 0x6b2f22, roughness: 0.65, metalness: 0.35 });
  let stackMesh = null;
  if (stack) {
    const geo = boxUV ? boxUV(new THREE.BoxGeometry(stack.w, stack.h, stack.d), stack.w, stack.h, stack.d, 3) : new THREE.BoxGeometry(stack.w, stack.h, stack.d);
    stackMesh = new THREE.Mesh(geo, stackMat);
    stackMesh.position.set(stack.x, stack.h / 2, stack.z);
    yard.add(stackMesh);
  }

  // ---- the harbour seen through the gap and over the fences (the yard round: yardvista.js) --------
  // The owner, 2026-11-30: "from the yard, I can't tell I am looking at a dock". What stood here was a 14 x 10 m unlit plane
  // in fog grey 18 m past the stack, three box masts and three amber spheres: the flat grey rectangle in his screenshot. The
  // quay, the sea 10 ft down, the Pequod's far version, the rooflines, the lighthouse and the gulls replace it (no light added).
  const gapX = (stack && stack.x) || CONFIG.arena.half + 0.6;
  const vista = buildYardVista(yard, gapX, { phone: tier && tier.name === 'phone' });
  const gapLight = new THREE.PointLight(0xb8c4c8, 0.7 * Math.PI, 20, 2);
  gapLight.position.set(gapX + 3, 3, 0);
  yard.add(gapLight);

  // ---- the dust fade plane (lifted unchanged; WAYOUT.breach.dust replaces the old local copy) ---
  const fadeMat = new THREE.MeshBasicMaterial({ color: DUST_COLOR, transparent: true, opacity: 0 });
  const dustFade = new THREE.Mesh(new THREE.PlaneGeometry(7, 5.2), fadeMat);
  dustFade.rotation.y = -Math.PI / 2;
  dustFade.position.set(gapX + 0.3, 2.8, 0);
  yard.add(dustFade);

  // ---- the blast glow (R6, Security A1): FLASH.breach in dockart.js, through glowAt only -------
  const blastGlow = new THREE.PointLight(0xe8a040, 0, 10, 2); // oil amber (UI direction, The breach)
  blastGlow.position.set(gapX - 0.5, (stack && stack.h * 0.6) || 2, 0);
  yard.add(blastGlow);

  // ---- the tumble field and the heap at rest: one instanced box batch, one instanced cask batch
  // (Budget table, "The yard at the breach": tumbling pieces 2 instanced, heap 2 - the same two
  // batches serve both phases, animated while flying and held still once landed). "Highest at the
  // wall and falling toward the lane" (UI direction, The breach): each footprint's pieces step
  // down in height as they approach the lane's own z edge.
  const footprints = CONFIG.breachDebris || [];
  const plan = tumblePlan(tier.tumblePieces, footprints, SEED);
  const startOf = (p) => { const fp = footprints[p.fi]; return { startX: (stack && stack.x) || fp.x, startY: (stack && stack.h) || fp.h, startZ: (stack && stack.z) || fp.z }; };
  const boxPieces = plan.boxes.map((p) => ({ ...startOf(p), ...p })); // { startX, startY, startZ, land, scale, arcH, delay }
  const caskPieces = plan.kegs.map((p) => ({ ...startOf(p), ...p }));

  const boxGeo = new THREE.BoxGeometry(1, 1, 1);
  const boxMat = new THREE.MeshStandardMaterial({ color: 0x5a4330, roughness: 0.9 });
  const boxInstanced = new THREE.InstancedMesh(boxGeo, boxMat, Math.max(1, boxPieces.length));
  boxInstanced.count = boxPieces.length;
  // The yard round: an instanced batch takes its bounds once, from the first frame it is drawn, and these start hidden
  // 50 m under the yard at a thousandth of their size, so the tumble and the heap were culled from every view (the
  // stills from dadc701 show the gap bare). Their bounds are the stack's own footprint: never worth a test.
  boxInstanced.frustumCulled = false;
  yard.add(boxInstanced);

  const caskGeo = new THREE.CylinderGeometry(0.4, 0.4, 1, 10);
  const caskMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.85 });
  const caskInstanced = new THREE.InstancedMesh(caskGeo, caskMat, Math.max(1, caskPieces.length));
  caskInstanced.count = caskPieces.length;
  caskInstanced.frustumCulled = false;
  yard.add(caskInstanced);

  const o3 = new THREE.Object3D();
  /** bt: seconds since the strike, or < 0 (not yet struck: hidden) or >= TUMBLE_S (at rest). */
  function poseField(batch, instanced, bt) {
    for (let i = 0; i < batch.length; i++) {
      const p = batch[i];
      const k = bt < 0 ? 0 : clamp01((bt - p.delay) / Math.max(0.05, TUMBLE_S - p.delay));
      const ease = smooth(k);
      const x = p.startX + (p.land.x - p.startX) * ease;
      const z = p.startZ + (p.land.z - p.startZ) * ease;
      const arc = p.arcH * 4 * ease * (1 - ease); // a parabola: 0 at both ends, p.arcH at the middle
      const y = p.startY + (p.land.y - p.startY) * ease + arc;
      o3.position.set(x, bt < 0 ? -50 : Math.max(p.land.y * 0.5, y), z);
      o3.rotation.set(p.land.rotX * ease, p.land.rotY * ease, p.land.rotZ * ease);
      o3.scale.set(p.scale.x, p.scale.y, p.scale.z);
      o3.updateMatrix();
      instanced.setMatrixAt(i, o3.matrix);
    }
    instanced.instanceMatrix.needsUpdate = true;
  }

  function settleField(batch, instanced) {
    for (let i = 0; i < batch.length; i++) {
      const p = batch[i];
      o3.position.set(p.land.x, p.land.y, p.land.z);
      o3.rotation.set(p.land.rotX, p.land.rotY, p.land.rotZ);
      o3.scale.set(p.scale.x, p.scale.y, p.scale.z);
      o3.updateMatrix();
      instanced.setMatrixAt(i, o3.matrix);
    }
    instanced.instanceMatrix.needsUpdate = true;
  }

  function hideField(batch, instanced) {
    for (let i = 0; i < batch.length; i++) {
      o3.position.set(0, -50, 0);
      o3.scale.set(0.001, 0.001, 0.001);
      o3.updateMatrix();
      instanced.setMatrixAt(i, o3.matrix);
    }
    instanced.instanceMatrix.needsUpdate = true;
  }

  hideField(boxPieces, boxInstanced);
  hideField(caskPieces, caskInstanced);

  let reduced = false;
  let dustT = null; // seconds since the strike, or null while not fading
  let settled = false;

  function update(sim, dt) {
    vista.update(dt);
    if (!stackMesh) return;
    const w = sim && sim.waves;
    const wb = wayOf(w, 'breach'); // the breach alone (sim.waves.wayout) or the split's second way (wayoutB)
    const open = !!(wb && wb.open);
    stackMesh.visible = !open;
    const inBreachScene = !!(w && w.scene && (w.scene.kind === 'breach' || w.scene.kind === 'split'));
    const strikeT = inBreachScene && w.scene.kind === 'split' ? SPLIT_B : STRIKE; // yard-split: half B strikes at SPLIT_B
    const bt = inBreachScene ? (w.scene.t || 0) - strikeT : open ? Infinity : -Infinity;

    if (bt >= 0 && bt < TUMBLE_S) {
      poseField(boxPieces, boxInstanced, bt);
      poseField(caskPieces, caskInstanced, bt);
      settled = false;
    } else if (open) {
      if (!settled) { settleField(boxPieces, boxInstanced); settleField(caskPieces, caskInstanced); settled = true; }
    } else {
      hideField(boxPieces, boxInstanced);
      hideField(caskPieces, caskInstanced);
      settled = false;
    }

    if (open && inBreachScene && dustT === null) dustT = 0;
    if (!inBreachScene && !open) dustT = null; // a fresh run: start clear again
    if (dustT !== null) {
      dustT += Math.max(0, dt || 0);
      fadeMat.opacity = dustOpacityAt(dustT, reduced); // Security A2 / G6: the one curve, eased in when reduced
      if (dustT >= DUST_S) dustT = DUST_S;
    } else {
      fadeMat.opacity = 0;
    }

    // Security A1/A2/A3: the glow is read only through glowAt, never a literal.
    blastGlow.intensity = bt >= 0 && Number.isFinite(bt) ? glowAt('breach', bt, reduced) * Math.PI : 0;
  }

  return {
    update,
    vista,
    setReducedFlash(v) { reduced = !!v; },
  };
}
