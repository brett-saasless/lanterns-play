// sea-2 R12 (02-design.md, carried design "The scare under the pier"): the creature, 3 draws (steel, brass, lens).
// A long back of overlapping steel plates (each plate's edge steps up over the next, so the line breaks like
// plate), a low pilot-house with two round port frames facing the warden, a lantern behind it with a ring, a thin
// seam down the spine. Brass sits on the port frames, the lantern ring and the spine seam only: no fins, teeth or
// ornament. Steel takes the steelPlate engraving (seams and rivets, no hatch). It is posed from `t` alone
// (t = surface time - sim.waves.scare.surfaceT) through dockart.js scarePose: rises 1.3 m in 0.3 s, rolls 20 deg
// over the middle 1.0 s, slides forward 1.2 m in all, sinks over the last 0.3 s. The light is the pool's first
// point light (handed in by dock.js) and is set only through glowAt; the lens follows the same envelope.
// Its long axis runs along the line from the warden to the burst, nose toward the warden. After the sim says
// played, the creature is hidden and the glow is 0; `state.T` keeps counting for the ring and spray (to 2.8 s).
//
// sea-3 wave 2 (docs/features/sea-3-hifi-art/02-design.md, "The creature"; R9, R26): still three meshes. The plates
// are real laps now: the tier row's count (21 on the desktop tier, 13 on the phone tier), each standing 30 mm proud of
// the next with its edge face turned down toward the cold light under the nose, and a second lap running lengthwise at the turn
// of the back, so they read as plates and not as rings. The desktop tier rivets every lap with two rows of geometry;
// the phone tier takes its rivets from the steelPlate map. The steel is this file's own clone at roughness 0.65 (no
// hard hotspot). The brass (port frames, lantern ring, spine seam only) is a metal at 0.35 with a brass-coloured
// emissive that follows the one envelope: glowAt('scare', t, reduced) times BAR.creature.brassCatch. Pose, glow and
// timing are untouched (scarePose, glowAt, SCARE): on the surface 1.6 s, rise 1.3 m in 0.3 s, roll 20 degrees over the
// middle 1.0 s, slide 1.2 m.

//
// sea-3 log-nautilus (the owner, 2026-11-30: "it shoud be impressive more so than the jumpscare ... an impressive view while
// the usere is faced that way and given time to wonder what it is"; docs/features/sea-3-nautilus-reveal/beat-sheet.md): the
// same three meshes, drawn at cfg.scare.length (22 m, 4.07 times the model: REVEAL, revealScale) and posed from the
// logic's reveal clock (sim.waves.scare.phase and phaseT) through dockart.js revealPose: under the water through the hint
// (the sea's shade shows it), rising bow first through the rise (3.0 m in 5 s), still on the swell through the hold with
// one dim glow behind its ports, settling back through the going. Its place and heading are the logic's (scare.x, z, nx,
// nz), fixed when the reveal begins: it never turns with the warden. The light is one of the pool's own, re-seated toward
// the ports only as the glow comes up (a cross-fade on the glow's own 1.5 s ease; no new light). After the going the
// creature is hidden and `state` keeps counting the foam's tail (cfg.scare.foam) for the sea.

import * as THREE from 'three';
import { BAR, dockTier, REVEAL, revealScale, revealPose, revealWater, revealGlow } from './dockart.js';
import { SEA_Y } from '../logic/dockmap.js';

const VERNE_BRASS = 0xb08a3c;
const ARC_WHITE = 0xcfe9ff;
const HALF_L = 2.7; const HALF_H = 0.62; const HALF_W = 0.85; // metres
const HIDDEN_Y = SEA_Y - 0.6; // the hull's centre when fully under: 0.6 m below the sea's surface (the dock round: it was 0.6 m below the stage's floor, which stood for the water under the pier)
const LAP = 0.03; // each plate stands this proud of the next at its fore edge (UI direction: a plate lap 30 mm)
const BACK_LAP = 0.02; // the lengthwise lap at the turn of the back
const BACK_TURN = 0.95; // radians from the top where the back's strake laps over the side's
const END = 0.985; // the plated length, as a share of the hull's (the last 1.5 percent is the cap at nose and tail)

/** Joins geometries that carry position, normal and uv (sculpt.js merge drops uv). */
function concat(list) {
  const pos = []; const nor = []; const uv = []; const idx = []; let base = 0;
  for (const g0 of list) {
    const g = g0.index ? g0 : g0.toNonIndexed();
    const p = g.attributes.position; const n = g.attributes.normal; const u = g.attributes.uv;
    for (let i = 0; i < p.count; i++) {
      pos.push(p.getX(i), p.getY(i), p.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); uv.push(u ? u.getX(i) : 0, u ? u.getY(i) : 0);
    }
    if (g.index) for (let i = 0; i < g.index.count; i++) idx.push(g.index.getX(i) + base); else for (let i = 0; i < p.count; i++) idx.push(base + i);
    base += p.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
  out.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  out.setIndex(idx);
  return out;
}

/** Where a plate boundary falls: plate i runs from its fore edge (toward the nose, +x) aft; f is 0 at the fore edge (where it stands proud), 1 at the after edge. */
function plateAt(x, plates) {
  const w = (2 * HALF_L * END) / plates;
  const k = Math.max(0, Math.min(plates - 1e-6, (HALF_L * END - x) / w));
  const i = Math.floor(k);
  return { i, f: k - i, w };
}
/** Height of the plated back's top at x (the laps are in it, so the spine seam and the pilot-house sit on the steel). */
function topAt(x, plates) {
  const u = Math.max(-1, Math.min(1, x / HALF_L));
  return HALF_H * Math.sqrt(Math.max(0, 1 - u * u)) + BACK_LAP + LAP * (1 - plateAt(x, plates).f);
}
/** A point on the hull at x, `a` radians round from the top, `extra` metres proud; [x, y, z, u, v]. */
function hullPoint(x, a, extra) {
  const u = Math.max(-1, Math.min(1, x / HALF_L)); const k = Math.sqrt(Math.max(0, 1 - u * u));
  const y = (HALF_H * k + extra) * Math.cos(a); const z = (HALF_W * k + extra) * Math.sin(a);
  return [x, y, z, x / 1.0, a * 1.4];
}

/**
 * The plated hull: `plates` laps along the length, `round` points a ring. Each plate is its own band (so its edge is
 * crisp), with an edge face under its after edge down to the next plate, and a lengthwise step at the turn of the back.
 */
function hullGeometry(plates, round) {
  const pos = []; const uv = []; const idx = [];
  // one ring's angles, top first; the back's strake (|a| < BACK_TURN) stands BACK_LAP proud, with a doubled point at each turn for the step
  const ang = [];
  for (let k = 0; k <= round; k++) { const a = -Math.PI + (2 * Math.PI * k) / round; ang.push([a, Math.abs(a) < BACK_TURN ? BACK_LAP : 0]); }
  const ringAng = [];
  for (let k = 0; k < ang.length; k++) {
    ringAng.push(ang[k]);
    if (k + 1 < ang.length && ang[k][1] !== ang[k + 1][1]) { const t = ang[k + 1][0] > 0 ? BACK_TURN : -BACK_TURN; ringAng.push([t, ang[k][1]], [t + (ang[k][1] ? 0.03 : -0.03) * Math.sign(t), ang[k + 1][1]]); }
  }
  const ring = (x, extra) => ringAng.map(([a, back]) => hullPoint(x, a, extra + back));
  const want = new THREE.Vector3(); const ab = new THREE.Vector3(); const ac = new THREE.Vector3(); const nrm = new THREE.Vector3();
  /** A band of quads between two rings; `dir(cx, cy, cz, out)` says which way its faces should look. */
  const band = (A, B, dir) => {
    const base = pos.length / 3;
    for (const p of [...A, ...B]) { pos.push(p[0], p[1], p[2]); uv.push(p[3], p[4]); }
    const n = A.length;
    for (let k = 0; k + 1 < n; k++) {
      const a = base + k; const b = base + k + 1; const c = base + n + k; const d = base + n + k + 1;
      const P = (i) => new THREE.Vector3(pos[i * 3], pos[i * 3 + 1], pos[i * 3 + 2]);
      const pa = P(a); const pb = P(b); const pc = P(c);
      nrm.crossVectors(ab.subVectors(pb, pa), ac.subVectors(pc, pa));
      dir((pa.x + pb.x + pc.x) / 3, (pa.y + pb.y + pc.y) / 3, (pa.z + pb.z + pc.z) / 3, want);
      if (nrm.dot(want) >= 0) idx.push(a, b, c, b, d, c); else idx.push(a, c, b, b, c, d);
    }
  };
  const outward = (x, y, z, o) => o.set(0, y, z);
  const fore = (x, y, z, o) => o.set(1, y * 0.2, z * 0.2);
  const w = (2 * HALF_L * END) / plates; const x0 = HALF_L * END;
  const point = (x) => ringAng.map(([a]) => [x, 0, 0, x, a * 1.4]);
  band(point(HALF_L), ring(x0, LAP), (x, y, z, o) => o.set(1, y, z)); // the nose cap
  for (let i = 0; i < plates; i++) {
    const xf = x0 - i * w; const xa = xf - w;
    // Each plate laps over the one ahead of it: its fore edge stands LAP proud and overhangs a little, and that edge's face
    // looks toward the nose and down, where the cold light is, so every lap shows a lit edge (the design's "the light under
    // the nose catches every edge"; an edge turned aft would lie in its own plate's shade from that light).
    const A = ring(xf + (i ? 0.012 : 0), LAP); const B = ring(xa, 0);
    if (i) band(ring(xf, 0), A, fore); // the edge face, down to the plate ahead
    band(A, B, outward);
    if (i + 1 === plates) band(B, point(-HALF_L), (x, y, z, o) => o.set(-1, y, z)); // the tail's cap
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** Two rows of rivets along every lap, over the back and shoulders (the desktop tier; the phone tier's are in the map). */
function rivetGeometry(plates) {
  const list = []; const w = (2 * HALF_L * END) / plates; const x0 = HALF_L * END;
  const q = new THREE.Quaternion(); const up = new THREE.Vector3(0, 1, 0); const n = new THREE.Vector3();
  for (let i = 1; i < plates - 1; i++) {
    for (const back of [0.04, 0.1]) { // two rows a lap, just aft of its proud fore edge
      const x = x0 - i * w - back; const extra = LAP * (1 - back / w);
      for (let k = -4; k <= 4; k++) {
        const a = k * 0.36 + (back > 0.1 ? 0.18 : 0);
        const p = hullPoint(x, a, extra + (Math.abs(a) < BACK_TURN ? BACK_LAP : 0));
        const r = new THREE.SphereGeometry(0.014, 4, 2, 0, Math.PI * 2, 0, Math.PI / 2); // a domed head, four-sided at this size
        n.set(0, Math.cos(a) / HALF_H, Math.sin(a) / HALF_W).normalize();
        r.applyQuaternion(q.setFromUnitVectors(up, n)); r.translate(p[0], p[1], p[2]);
        const uv = r.attributes.uv; for (let j = 0; j < uv.count; j++) uv.setXY(j, 0.5, 0.25); // plain plate, between the map's seam and its rivet row
        list.push(r);
      }
    }
  }
  return list;
}

function steelGeometry(plates, round, rivets) {
  const list = [hullGeometry(plates, round)];
  if (rivets) list.push(...rivetGeometry(plates));
  const drum = new THREE.CylinderGeometry(0.5, 0.58, 0.34, 14); // the low pilot-house
  drum.translate(1.0, topAt(1.0, plates) + 0.1, 0);
  list.push(drum);
  const post = new THREE.CylinderGeometry(0.07, 0.09, 0.22, 8); // the lantern's post, behind it
  post.translate(-0.55, topAt(-0.55, plates) + 0.06, 0);
  list.push(post);
  return concat(list);
}

function brassGeometry(plates) {
  const list = [];
  const y0 = topAt(1.0, plates) + 0.1;
  for (const dz of [-0.22, 0.22]) { // two round port frames on the pilot-house's face toward the warden (+x, the nose)
    const t = new THREE.TorusGeometry(0.13, 0.03, 6, 16);
    t.rotateY(Math.PI / 2); t.translate(1.0 + 0.5, y0 + 0.02, dz); list.push(t);
  }
  const ring = new THREE.TorusGeometry(0.2, 0.035, 6, 18); // the lantern's ring
  ring.rotateX(Math.PI / 2); ring.translate(-0.55, topAt(-0.55, plates) + 0.24, 0);
  list.push(ring);
  const N = plates * 2; // the spine seam: a thin strip that follows the plated back, two pieces a plate
  for (let i = 0; i < N; i++) {
    const x = -HALF_L * 0.95 + ((i + 0.5) / N) * HALF_L * 1.9;
    const s = new THREE.BoxGeometry((HALF_L * 1.9 / N) * 1.04, 0.03, 0.05);
    s.translate(x, topAt(x, plates) + 0.012, 0); list.push(s);
  }
  return concat(list);
}

export function createNautilus(tier, parent, { mats = {}, light = null } = {}) {
  const T = tier && tier.plates ? tier : dockTier({ override: tier && tier.name === 'phone' ? 'phone' : 'desktop' });
  const plates = Math.max(BAR.creature.minPlates, T.plates); // the tier row's count (21 and 13), never under ten
  const round = T.name === 'phone' ? 18 : 30;
  const group = new THREE.Group(); group.name = 'dock:nautilus'; group.visible = false;
  const pivot = new THREE.Group(); group.add(pivot);
  const hull = new THREE.Group(); pivot.add(hull);
  const steelMat = mats.steelPlate ? mats.steelPlate.clone() : new THREE.MeshStandardMaterial({ color: 0x3a3f40, roughness: 0.5, metalness: 0.4 });
  steelMat.emissive = new THREE.Color(0x26323a); steelMat.emissiveIntensity = 0.3; // dark steel still reads its plates in the cold light's spill (a constant wash, as shipped)
  steelMat.roughness = 0.65; // sea-3: this file's own clone, raised from 0.5 so the cold light has no hard hotspot
  // sea-3 R26: a metal at 0.85 with nothing to reflect is nearly black, and what is left under a blue-white light is olive.
  // Brass is a metal at 0.35 here and catches once, as brass: its emissive is set in update() from the one envelope.
  const brassMat = new THREE.MeshStandardMaterial({ color: VERNE_BRASS, emissive: VERNE_BRASS, emissiveIntensity: 0, roughness: 0.45, metalness: 0.35 });
  const lensMat = new THREE.MeshStandardMaterial({ color: ARC_WHITE, emissive: ARC_WHITE, emissiveIntensity: 0, roughness: 0.3 });
  const steel = new THREE.Mesh(steelGeometry(plates, round, !!T.rivets), steelMat);
  const brass = new THREE.Mesh(brassGeometry(plates), brassMat);
  const lens = new THREE.Mesh(new THREE.SphereGeometry(0.15, 12, 8).scale(1, 0.7, 1).translate(-0.55, topAt(-0.55, plates) + 0.24, 0), lensMat);
  hull.add(steel, brass, lens);
  parent.add(group);

  let reduced = false; let live = false; let tail = 0;
  const state = { on: false, active: false, T: 0, phase: null, tail: 0, x: 0, z: 0, ax: 1, az: 0, nx: 1, nz: 0, hl: 0, hb: 0, backY: SEA_Y - 1, water: null, scale: 1 };
  const pr = { y: 0, roll: 0, slide: 0, glow: 0, pitch: 0 };

  function hide() { group.visible = false; state.on = false; state.active = false; state.water = null; brassMat.emissiveIntensity = revealGlow(0, reduced) * BAR.creature.brassCatch; lensMat.emissiveIntensity = 0; }
  for (const m of [steel, brass, lens]) m.frustumCulled = false;
  const tris = [steel, brass, lens].reduce((n, m) => n + m.geometry.index.count / 3, 0);
  // the harness's reads (R26): two lines along the back, a hand's breadth either side of the spine seam, and the port frames' rectangle, in world space
  const _v = new THREE.Vector3(); const _c = new THREE.Color(); const _arc = new THREE.Color(ARC_WHITE);
  const mark = (o, key, x, y, z) => { hull.updateWorldMatrix(true, false); _v.set(x, y, z); hull.localToWorld(_v); o[`${key}X`] = _v.x; o[`${key}Y`] = _v.y; o[`${key}Z`] = _v.z; };
  const PHASES = ['hint', 'rise', 'hold', 'sink'];
  function update(sim, dt) {
    const sc = sim && sim.waves && sim.waves.scare; const S = sim && sim.cfg && sim.cfg.scare;
    if (!sc || !sc.armed || !S || !S.length) { live = false; tail = 0; hide(); return state; }
    const phase = sc.phase;
    if (PHASES.includes(phase)) { live = true; tail = 0; }
    else if (phase === 'done' && live) { tail += Math.max(0, dt || 0); if (tail > (S.foam || 5)) live = false; }
    else live = false;
    if (!live) { hide(); return state; }
    const k = revealScale(S); const t = phase === 'done' ? 0 : sc.phaseT || 0;
    const pose = revealPose(phase, t, S);
    const nx = Number.isFinite(sc.nx) ? sc.nx : 1; const nz = Number.isFinite(sc.nz) ? sc.nz : 0;
    Object.assign(state, { on: true, active: pose.shown, T: t, phase, tail, x: sc.x, z: sc.z, ax: nx, az: nz, nx, nz, hl: S.length / 2, hb: S.beam / 2, scale: k,
      backY: SEA_Y + pose.y + REVEAL.halfH * k, water: revealWater(phase, t, S, tail), slide: pose.slide });
    group.visible = pose.shown;
    if (!pose.shown) { brassMat.emissiveIntensity = 0; lensMat.emissiveIntensity = 0; return state; }
    hull.scale.setScalar(k);
    pivot.rotation.y = Math.atan2(-nz, nx); // the model's nose (+x) along the logic's heading
    pivot.position.set(sc.x + nx * pose.slide, HIDDEN_Y + 0.6 + pose.y, sc.z + nz * pose.slide); // (HIDDEN_Y + 0.6 is the sea's surface)
    hull.rotation.set(0, 0, pose.pitch); // the bow lifts as it breaks the surface
    const g = revealGlow(pose.glow, reduced); // one dim glow behind the ports, never a flash
    lensMat.emissiveIntensity = REVEAL.glow.lens * pose.glow * (reduced ? 0.5 : 1);
    brassMat.emissiveIntensity = g * BAR.creature.brassCatch; // the brass catches only the dim glow
    if (light && pose.glow > 0) { // re-seated toward the ports as the glow comes up: the seat's own place and strength cross-fade into the glow's
      const w = pose.glow; hull.updateWorldMatrix(true, false);
      _v.set(1.0 + 0.5 + 0.55, topAt(1.0, plates) + 0.12, 0); hull.localToWorld(_v);
      light.position.lerp(_v, w);
      light.intensity = light.intensity * (1 - w) + g * Math.PI * w;
      light.distance = light.distance * (1 - w) + REVEAL.glow.reach * w;
      light.color.lerp(_c.copy(_arc), w);
    }
    pr.y = pivot.position.y; pr.seaY = SEA_Y; pr.seatX = sc.x; pr.seatZ = sc.z; pr.seatMoved = 0; pr.roll = 0; pr.pitch = pose.pitch; pr.slide = pose.slide; pr.glow = g;
    return state;
  }
  return {
    group, update, hide, state,
    setReducedFlash(v) { reduced = !!v; },
    probe: () => {
      const o = { T: state.T, on: state.on ? 1 : 0, shown: state.active ? 1 : 0, phase: state.phase, tail: state.tail, scale: state.scale, drawX: state.x, drawZ: state.z, y: pr.y, roll: pr.roll, pitch: pr.pitch, slide: pr.slide, glow: pr.glow, backY: state.backY, plates, tris, meshes: 3, brassCatch: brassMat.emissiveIntensity };
      for (const [side, sz] of [['L', -1], ['R', 1]]) {
        const a = 0.42 * sz; const at = (x) => hullPoint(x, a, BACK_LAP + LAP * (1 - plateAt(x, plates).f) + 0.01);
        const p0 = at(HALF_L * 0.8); const p1 = at(-HALF_L * 0.8);
        mark(o, `back${side}0`, p0[0], p0[1], p0[2]); mark(o, `back${side}1`, p1[0], p1[1], p1[2]);
      }
      const y0 = topAt(1.0, plates) + 0.12;
      mark(o, 'brass0', 1.52, y0 - 0.2, -0.4); mark(o, 'brass1', 1.52, y0 + 0.2, 0.4);
      return o;
    },
    dispose() { steel.geometry.dispose(); brass.geometry.dispose(); lens.geometry.dispose(); steelMat.dispose(); brassMat.dispose(); lensMat.dispose(); },
  };
}
