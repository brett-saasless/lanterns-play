// The Bat's sun shaft (the owner, 2026-12-01: "the ray of light comes from a gap in the clouds shining thru a gap in
// the trees"): a beam of dusty sunlight falling at the sun's bearing through a gap in the crowns over the Bat's glade,
// the bright pool it lays on the ground there, a glare in the sky where the sun shows through the cloud's break, and
// the dust drifting in the beam. Every place and size is logic/sunshaft.js's (the pool is the logic's light exactly).
//
// Cost: two draws and no light. The beam (one sheared cone since bat-pass2, soft at their edges by how square-on the eye sees
// them), its pool (an additive disc: the "light" on the ground is drawn, not lit) and the sky's glare are one mesh
// and one shader; the motes are one Points draw. The crowns round the gap are parts the forest bakes into its flat,
// shadowless batch (no draw of their own).
// Motion: the beam's dust streaks drift along it at about 0.15 m/s and its brightness breathes by 6 percent over
// about 11 s; the motes (bat-pass2: the critic's 5, they read as frozen) sink at 0.08 to 0.16 m/s, sway 0.25 m each way
// over 5 to 8 s (at most about 0.3 m/s across) and catch the light every 4 to 6 s.

import * as THREE from 'three';
import { makeRng } from '../logic/rng.js';
import { SHAFT, beamAt, beamRing, canopyTrees } from '../logic/sunshaft.js';
import * as S from './sculpt.js';
import { G, part, limb } from './court.js';
import { woodGreen, SUN_LIGHT } from '../logic/courtlook.js';

const SIDES = 20;
const RINGS = 8;
const GLARE_Y = 70; // the sun's glare, far up the beam's line, seen through the cloud's break
const GLARE_R = 22; // bat-pass2: wider and softer (a glow in the break, not a white disc)

/** The beam (two cones: a soft outer and a brighter core), the pool and the glare as one geometry. */
function beamGeometry(poolR) {
  const pos = []; const kind = []; const across = []; const along = []; const idx = [];
  const cone = (scale, k) => {
    const base = pos.length / 3;
    for (let j = 0; j <= RINGS; j++) {
      const y = (SHAFT.top * j) / RINGS;
      const ring = beamRing(y, poolR);
      for (let i = 0; i <= SIDES; i++) {
        const a = (i / SIDES) * Math.PI * 2;
        pos.push(ring.x - SHAFT.x + Math.cos(a) * ring.r * scale, y, ring.z - SHAFT.z + Math.sin(a) * ring.r * scale);
        kind.push(k); across.push(i / SIDES); along.push(y);
      }
    }
    for (let j = 0; j < RINGS; j++) for (let i = 0; i < SIDES; i++) {
      const a = base + j * (SIDES + 1) + i; const b = a + SIDES + 1;
      idx.push(a, b, a + 1, a + 1, b, b + 1);
    }
  };
  cone(1, 0); // bat-pass2: one cone, not a soft outer and a bright core (the critic's 2: the two stacked burned its middle near-white)
  const disc = (cx, cy, cz, r, k, n) => {
    const base = pos.length / 3;
    pos.push(cx, cy, cz); kind.push(k); across.push(0); along.push(0);
    for (let i = 0; i <= n; i++) {
      const a = (i / n) * Math.PI * 2;
      pos.push(cx + Math.cos(a) * r, cy, cz + Math.sin(a) * r); kind.push(k); across.push(1); along.push(0);
    }
    for (let i = 0; i < n; i++) idx.push(base, base + 1 + i, base + 2 + i);
  };
  disc(0, 0.035, 0, poolR * 1.12, 1, 32); // the pool, a little past the light's edge so its falloff ends there
  const g = beamAt(GLARE_Y);
  disc(g.x - SHAFT.x, GLARE_Y, g.z - SHAFT.z, GLARE_R, 2, 20);
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  geo.setAttribute('aAcross', new THREE.Float32BufferAttribute(across, 1));
  geo.setAttribute('aAlong', new THREE.Float32BufferAttribute(along, 1));
  geo.setIndex(idx);
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  return geo;
}

const BEAM_VS = `attribute float aKind; attribute float aAcross; attribute float aAlong;
uniform vec2 uLean;
varying float vKind; varying float vR; varying float vY; varying float vFace; varying float vAcross; varying vec2 vXZ; varying float vDepth;
void main() {
  vKind = aKind; vY = aAlong; vAcross = aAcross;
  vR = aAcross; vXZ = position.xz;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  // how square-on the eye sees the cone's wall here: the beam is thick where it is seen through its middle
  vec3 axis = normalize(vec3(uLean.x, 1.0, uLean.y));
  vec3 radial = position - axis * dot(position, axis);
  vec3 n = normalize(normalMatrix * normalize(radial + vec3(1e-4)));
  vFace = abs(dot(n, normalize(-mv.xyz)));
  gl_Position = projectionMatrix * mv;
}`;

const BEAM_FS = `uniform vec3 uColor; uniform float uStrength; uniform float uTime; uniform float uTop; uniform float uCanopy;
varying float vKind; varying float vR; varying float vY; varying float vFace; varying float vAcross; varying vec2 vXZ; varying float vDepth;
float h1(float x) { return fract(sin(x * 127.1) * 43758.5453); }
float n1(float x) { float i = floor(x); float f = fract(x); f = f * f * (3.0 - 2.0 * f); return mix(h1(i), h1(i + 1.0), f); }
void main() {
  float a;
  vec3 col = uColor;
  if (vKind < 0.5) {
    // the beam: soft at its silhouette, fading in off the ground and out above the crowns; dusty streaks along it.
    // bat-pass2 (the critic's 2 and 10): one cone at a low alpha, so even seen through its middle against the sky it
    // adds about a quarter of white, never burning; the streaks carry more of it, so the light reads as dust in sun
    float edge = pow(vFace, 1.5);
    float up = smoothstep(0.0, 1.6, vY) * (1.0 - smoothstep(uCanopy - 0.5, uTop, vY));
    float ang = vAcross * 20.0;
    float streak = 0.45 + 0.55 * n1(ang * 1.7 + 3.0) * (0.55 + 0.45 * n1(vY * 0.9 - uTime * 0.15 + ang));
    float breathe = 1.0 + 0.06 * sin(uTime * 0.57);
    // the critic's bug 1: from inside the beam every pixel looked through its own wall and the view washed out;
    // the wall fades out near the eye, so standing in the light the glade stays clear and the pool shows
    float near = smoothstep(1.0, 4.5, vDepth);
    a = 0.062 * edge * up * streak * breathe * near;
  } else if (vKind < 1.5) {
    // the pool (bat-pass2, the critic's 11: faint from the glade's mouth, its edge unclear): an even warm wash with a
    // soft but definite rim at the light's edge (r = 1.0 is shaftRadius), leaf-shaped flecks where the canopy breaks it,
    // and the only gold in the shaft (the beam itself is a paler sunlight)
    float r = vR * 1.12;
    float fleck = n1(vXZ.x * 3.1 + n1(vXZ.y * 2.7) * 5.0) * n1(vXZ.y * 3.3 - n1(vXZ.x * 2.9) * 4.0);
    float dapple = 0.82 + 0.3 * smoothstep(0.18, 0.42, fleck);
    a = 0.2 * (1.0 - smoothstep(0.9, 1.02, r)) * (0.8 + 0.2 * (1.0 - r * r)) * dapple;
    col = mix(uColor, vec3(1.0, 0.88, 0.62), 0.45);
  } else {
    // the glare where the sun is through the break
    // a soft glow, not a disc: it fades from its middle all the way to its rim (bat-pass2)
    float g = 1.0 - clamp(vR, 0.0, 1.0);
    a = 0.3 * g * g * g + 0.08 * g;
    col = vec3(1.0, 0.97, 0.9);
  }
  // dither (the critic's bug 3: rings of banding round the glare)
  float dz = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  gl_FragColor = vec4(max(col * a * uStrength + dz, 0.0), 1.0);
  #include <colorspace_fragment>
}`;

/** The dust in the beam: Points in the beam's own frame (y up its height, x and z across it). */
function moteGeometry(count, poolR) {
  const rng = makeRng(0x5aaf);
  const pos = new Float32Array(count * 3); const seed = new Float32Array(count * 4);
  for (let i = 0; i < count; i++) {
    const y = 0.25 + rng() * (SHAFT.canopy - 1.5);
    const ring = beamRing(y, poolR);
    const a = rng() * Math.PI * 2; const r = Math.sqrt(rng()) * ring.r * 0.8;
    pos.set([Math.cos(a) * r, y, Math.sin(a) * r], i * 3);
    seed.set([rng() * 100, 0.08 + rng() * 0.08, 5 + rng() * 3, 4 + rng() * 2], i * 4); // phase, sink m/s, sway period s, glint period s (bat-pass2: visibly drifting)
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  g.setAttribute('aSeed', new THREE.BufferAttribute(seed, 4));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, SHAFT.canopy / 2, 0), SHAFT.canopy);
  return g;
}

const MOTE_VS = `attribute vec4 aSeed;
uniform float uTime; uniform vec2 uLean; uniform float uSpan; uniform float uPx;
varying float vA;
void main() {
  vec3 p = position;
  float t = uTime + aSeed.x * 10.0;
  p.y = 0.25 + mod(p.y - 0.25 - uTime * aSeed.y, uSpan); // sinking, round again from the top of the run
  float w = 6.2832 / aSeed.z;
  p.x += 0.25 * sin(t * w); p.z += 0.25 * cos(t * w * 0.83);
  p.xz += uLean * p.y; // into the beam's slope
  float glint = 0.35 + 0.65 * pow(0.5 + 0.5 * sin(t * 6.2832 / aSeed.w), 6.0);
  float ends = smoothstep(0.25, 1.0, p.y) * (1.0 - smoothstep(uSpan - 1.0, uSpan + 0.25, p.y));
  vA = glint * ends;
  vec4 mv = modelViewMatrix * vec4(p, 1.0);
  gl_PointSize = clamp(uPx * 0.03 / max(-mv.z, 0.1), 1.0, 5.0);
  gl_Position = projectionMatrix * mv;
}`;
const MOTE_FS = `uniform vec3 uColor; uniform float uStrength;
varying float vA;
void main() {
  vec2 d = gl_PointCoord - 0.5;
  float a = vA * (1.0 - smoothstep(0.2, 0.5, length(d)));
  gl_FragColor = vec4(uColor * a * 0.7 * uStrength, 1.0);
  #include <colorspace_fragment>
}`;

/**
 * The trees round the canopy gap, as parts for the forest's flat batch (bat-pass2; the critic's 7: "black ink blobs on
 * tall bare poles, not English trees"): logic/sunshaft.js canopyTrees, six broad crowns of oak, beech and elm, each a
 * bole forking into limbs that run up into its leafy lobes, the crowns leaning in over the glade and ringing the gap.
 * The batch is lit by the court's daylight but seen mostly from below, where only the dark floor tone of the sky fill
 * reaches, so the leaf's vertex colour carries the light the eye expects (the maze-trees prototype's way: the instance
 * colour over the texture's mean): the sun side bright and warm, the bellies a mid green rather than black, the faces
 * turned to the gap warmed by the shaft's own light. The boles carry a cheap period touch: grey-green lichen on their
 * north faces, out of the sun. `d` is the greying at the glade.
 */
export function canopyParts(d, poolR = 2.5) {
  const parts = [];
  const hole = beamAt(SHAFT.canopy);
  const sun = new THREE.Vector3(...SUN_LIGHT).normalize();
  const LEAF = [woodGreen(0x56853a, d), woodGreen(0x6a9440, d), woodGreen(0x4d7a3e, d)]; // oak, beech, elm
  const WARM = new THREE.Color(0xd8d48a); // sunlit leaf, toward yellow-green
  const bark = 0x5a4b3e;
  const LICHEN = new THREE.Color(0x8a9670);
  const c = new THREE.Color(); const base = new THREE.Color(); const n = new THREE.Vector3(); const toGap = new THREE.Vector3();
  canopyTrees(poolR).forEach((t, ti) => {
    base.set(LEAF[t.kind]);
    t.lobes.forEach(([x, y, z, r, flat], i) => {
      const g = part(G.ico(1, 1), null, { at: [x, y, z], scale: [r, r * flat, r * (0.85 + 0.3 * ((i * 7 + ti) % 5) / 4)], rot: [0, i * 1.3 + ti, 0], lump: 0.26, freq: 1.6, seed: ti * 11 + i });
      const p = g.attributes.position; const nn = g.attributes.normal;
      const col = new Float32Array(p.count * 3);
      const shade = 0.9 + 0.2 * (((ti * 5 + i * 3) % 7) / 6); // lobe to lobe
      for (let k = 0; k < p.count; k++) {
        n.set(nn.getX(k), nn.getY(k), nn.getZ(k)).normalize();
        const lit = Math.max(0, n.dot(sun));
        toGap.set(hole.x - p.getX(k), 0, hole.z - p.getZ(k)).normalize();
        const inward = Math.max(0, n.x * toGap.x + n.z * toGap.z);
        const below = Math.max(0, -n.y);
        // the sun side brighter and warmer; the belly lifted to a deep mid green; the inner faces warmed by the shaft
        c.copy(base).multiplyScalar(shade * (1 + 0.55 * lit + 1.1 * below + 0.45 * inward * (y > SHAFT.canopy - 3 ? 1 : 0.4)));
        c.lerp(WARM, 0.32 * lit + 0.22 * inward * (1 - below * 0.5));
        const v = 1 + 0.16 * S.noise(p.getX(k) * 2.1, p.getY(k) * 2.1, p.getZ(k) * 2.1, ti); // leafy mottle
        col[k * 3] = c.r * v; col[k * 3 + 1] = c.g * v; col[k * 3 + 2] = c.b * v;
      }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3));
      parts.push(g);
    });
    t.limbs.forEach(([a, b, r0, r1], li) => {
      const g = part(limb(a, b, r0, r1, li === 0 ? 7 : 5), bark, { vary: 0.2, seed: ti * 13 + li });
      const nn = g.attributes.normal; const col = g.attributes.color;
      for (let k = 0; k < col.count; k++) {
        const north = Math.max(0, -nn.getZ(k)); // lichen on the faces turned from the sun (north is -z)
        c.setRGB(col.getX(k), col.getY(k), col.getZ(k)).lerp(LICHEN, 0.55 * north * north);
        col.setXYZ(k, c.r, c.g, c.b);
      }
      parts.push(g);
    });
  });
  return parts;
}

/**
 * Builds the shaft under `parent` (the Bat's zone). poolR: COURT_CONFIG.bat.shaftRadius. tier: deviceTier().
 * Returns { update(time, grey, open, px) }: grey the light's greying (rig.grey), open how much sun the sky lets
 * through (1 under the wood's overcast), px the drawing buffer's height in pixels times the projection's focal
 * scale (for the motes' size).
 */
export function buildShaft(parent, poolR, tier) {
  const phone = !!(tier && tier.name === 'phone');
  const group = new THREE.Group();
  group.name = 'wood:sunshaft';
  group.position.set(SHAFT.x, 0, SHAFT.z);
  parent.add(group);
  const U = {
    uColor: { value: new THREE.Color(0xfff0d8) } /* bat-pass2: pale warm sunlight (was 0xffe2a0, the critic's 10: too gold) */, uStrength: { value: 1 }, uTime: { value: 0 },
    uTop: { value: SHAFT.top }, uCanopy: { value: SHAFT.canopy }, uLean: { value: new THREE.Vector2(SHAFT.lean.x, SHAFT.lean.z) },
    uSpan: { value: SHAFT.canopy - 1.25 }, uPx: { value: 900 },
  };
  const add = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, fog: false, toneMapped: false };
  const beam = new THREE.Mesh(beamGeometry(poolR), new THREE.ShaderMaterial({ uniforms: U, vertexShader: BEAM_VS, fragmentShader: BEAM_FS, side: THREE.DoubleSide, ...add }));
  beam.name = 'wood:sunshaft-beam';
  beam.renderOrder = 6;
  group.add(beam);
  const motes = new THREE.Points(moteGeometry(phone ? 70 : 140, poolR), new THREE.ShaderMaterial({ uniforms: U, vertexShader: MOTE_VS, fragmentShader: MOTE_FS, ...add }));
  motes.name = 'wood:sunshaft-motes';
  motes.renderOrder = 7;
  group.add(motes);

  function update(time, grey, open = 1, px = 900) {
    U.uTime.value = time;
    // stronger as the wood greys round it (the overcast makes the break count), and gone if the sky has no sun to give
    U.uStrength.value = (0.6 + 0.35 * grey) * open;
    U.uPx.value = px;
    group.visible = open > 0.01;
  }
  return { group, beam, motes, update };
}
