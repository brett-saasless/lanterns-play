// sea-3, the atmosphere round (sea3-atmosphere-design-note.md; the owner: "the plain sky is uncanny. add texture to
// the fog and the occasional seabird ... billowing morning fog with changing light, still dim light, but variable").
// Three draws and one clock:
//   - the sky: a dome that rides the eye, a slow low-contrast fog-bank pattern from one small baked noise map (two
//     scrolled reads; no per-pixel 3D noise), lighter toward a hidden sun and overhead, melting into the fog's own
//     colour at the horizon;
//   - the fog: the tier's fog sheets (8 desktop, 3 phone) as soft billowing cards that drift at 0.15 to 0.3 m/s, and a
//     low ground fog over the water and against the quay's edge in two or three layers (thickest at the waterline, gone
//     by about 2 m up), all one draw; the contest's throwing lane is left clear so the barrels read as they did;
//   - gulls: one to three life-size herring gulls, pale with dark wingtips, 12 to 20 m off and over the water only, one instanced draw, there only while a flight is in the air.
// The clock also drives the fog's density in space (distance.js fogNoiseOn) and the light envelope (dockart.js
// lightEnvelopeStep): update() returns the envelope's factors for dock.js to put on the fog colour and the sky fill.
// No light is made here and no lamp, halo or lit window is read or written. Every random number is seeded.

import * as THREE from 'three';
import { makeRng } from '../logic/rng.js';
import { ATMO, newLightEnvelope, lightEnvelopeStep, lightFactors, birdGap, birdFlight, birdAt, fogShareAt, overWater, SEA } from './dockart.js';

// The dock round: the sea lies at SEA_Y (3.05 m below the dock; it lay at -0.08). What stands on the water comes down with it:
// the ground fog's layers keep their heights over the surface, and a sheet out over the water keeps its head and has its foot on the sea.
const SEA_DROP = SEA.drop;
import { FOG_NOISE } from './distance.js';

const WIND = [0.8, 0.6]; // the way the fog drifts, x and z: in off the water, along the quay

/** A tileable value-noise map, two octaves, grey (the one baked map the sky and the fog cards both read). */
function noiseCanvas(size, seed) {
  const rng = makeRng(seed >>> 0);
  const c = document.createElement('canvas'); c.width = size; c.height = size;
  const g = c.getContext('2d'); const img = g.createImageData(size, size);
  const lattice = (n) => { const a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = rng(); return a; };
  const octaves = [[4, lattice(4), 0.6], [9, lattice(9), 0.4]];
  const sm = (t) => t * t * (3 - 2 * t);
  for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
    let v = 0;
    for (const [n, L, w] of octaves) {
      const fx = (x / size) * n; const fy = (y / size) * n; const x0 = Math.floor(fx); const y0 = Math.floor(fy); const tx = sm(fx - x0); const ty = sm(fy - y0);
      const at = (i, j) => L[((j + n) % n) * n + ((i + n) % n)];
      v += w * ((at(x0, y0) * (1 - tx) + at(x0 + 1, y0) * tx) * (1 - ty) + (at(x0, y0 + 1) * (1 - tx) + at(x0 + 1, y0 + 1) * tx) * ty);
    }
    const b = Math.max(0, Math.min(255, Math.round(v * 255))); const i = (y * size + x) * 4;
    img.data[i] = b; img.data[i + 1] = b; img.data[i + 2] = b; img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return c;
}

/** The fog sheets' and the ground fog's quads as plain data: every card's corners, its drift and its strength. Seeded. */
export function fogCards(tier) {
  const rng = makeRng(4107);
  const phone = tier && tier.name === 'phone';
  const S = ATMO.sheets; const cards = [];
  // the sheets: [x, z, yaw, width, height, foot]; out over the water west of the pier, either side of the contest's sightline past the pier's end (never on it, wherever the wind has carried them), beyond the ship, and thin ones on the wharf street
  const seats = phone
    ? [[-20, -22, 0.5, 26, 6, 0.2], [22, -56, 1.5, 30, 7, 0.2], [-9, 15, 1.2, 14, 4.5, 0.4]]
    : [[-20, -22, 0.5, 26, 6, 0.2], [-30, -44, -0.3, 30, 7, 0.2], [-14, -9, 0.9, 18, 5, 0.3], [22, -56, 1.5, 30, 7, 0.2], [-34, -72, -0.2, 34, 8, 0.2], [27, -20, 1.4, 26, 6.5, 0.2], [-9, 15, 1.2, 14, 4.5, 0.4], [9, 13, 1.9, 12, 4, 0.4]];
  for (const [x, z, yaw, w, h, y0] of seats.slice(0, tier && tier.fogSheets ? tier.fogSheets : seats.length)) {
    const tx = Math.cos(yaw); const tz = Math.sin(yaw); const speed = S.speedMin + (S.speedMax - S.speedMin) * rng();
    const drop = overWater(x, z) ? SEA_DROP : 0; // over the water the sheet's foot stands on the sea; on the wharf street it stands where it did
    const corner = (u, v) => [x + tx * (u - 0.5) * w, y0 + drop + v * (h - drop), z + tz * (u - 0.5) * w];
    cards.push({ kind: 'sheet', p: [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)], n: [[0, 0], [w, 0], [w, h], [0, h]].map(([a, b]) => [a + x * 3, b + z * 3]),
      drift: [WIND[0] * speed, WIND[1] * speed, S.span, rng()], alpha: S.alpha * (0.8 + 0.4 * rng()), margin: [0.3, 0.34], speed });
  }
  // the ground fog: flat layers over the water either side of the pier and the ship, and far out past the contest's barrels; the throwing lane is left clear
  const rects = [[-46, -3.6, -84, -6.8], [-16.2, -3.6, -6.8, -1.8], [-46, -28.8, -6.8, 22], [14.9, 46, -84, -2.6], [16.2, 46, -2.6, 22], [5.5, 14.9, -84, -58]]; // round the inn's block, never through it; // nothing lies on the line from the mark out through the casks (x -3.6 to 5.5), at any distance: R28 reads the water there
  const ys = ATMO.ground.layers[phone ? 'phone' : 'desktop'];
  ys.forEach((y, li) => {
    for (const [x0, x1, z0, z1] of rects) {
      const gy = y + SEA_DROP; // every one of these lies over water: the same height over the surface as before
      cards.push({ kind: 'ground', p: [[x0, gy, z1], [x1, gy, z1], [x1, gy, z0], [x0, gy, z0]], n: [[x0, z1], [x1, z1], [x1, z0], [x0, z0]].map(([a, b]) => [a + li * 7.3, b - li * 4.1]),
        drift: [0, 0, 0, 0], alpha: ATMO.ground.alpha[Math.min(li, ATMO.ground.alpha.length - 1)] * (phone && li === 0 ? 1.15 : 1), margin: [3.2 / (x1 - x0), 3.2 / (z1 - z0)], speed: ATMO.ground.speed });
    }
  });
  return cards;
}

function cardGeometry(cards) {
  const pos = []; const uv = []; const drift = []; const alpha = []; const nn = []; const mar = []; const kind = []; const idx = [];
  cards.forEach((c, k) => {
    const UV = [[0, 0], [1, 0], [1, 1], [0, 1]];
    for (let i = 0; i < 4; i++) { pos.push(...c.p[i]); uv.push(...UV[i]); drift.push(...c.drift); alpha.push(c.alpha); nn.push(...c.n[i]); mar.push(...c.margin); kind.push(c.kind === 'ground' ? 0 : 1); }
    idx.push(k * 4, k * 4 + 1, k * 4 + 2, k * 4, k * 4 + 2, k * 4 + 3);
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('aDrift', new THREE.Float32BufferAttribute(drift, 4)); g.setAttribute('aAlpha', new THREE.Float32BufferAttribute(alpha, 1));
  g.setAttribute('aN', new THREE.Float32BufferAttribute(nn, 2)); g.setAttribute('aM', new THREE.Float32BufferAttribute(mar, 2)); g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setIndex(idx);
  return g;
}

/**
 * A herring gull at life size, 26 triangles: 1.4 m across the wings and 0.6 m from bill to tail. A spindle body, a
 * head and bill, a short tail, and a cranked wing each side: an arm of two quads out to the wrist, which stands
 * forward of the shoulder, then a hand of one quad swept back to a pointed tip. `aW` is how far out along its wing a
 * vertex is (signed; 0 on the body): the shader lifts the arm by the wing's angle and drops the hand from the wrist,
 * so the wing is an M from ahead and from the side. `aTone` is 0 where the bird is pale and 1 at its dark wingtip.
 */
function gullGeometry() {
  const pos = []; const aw = []; const tone = []; const idx = [];
  const v = (x, y, z, w = 0, k = 0) => { pos.push(x, y, z); aw.push(w); tone.push(k); return pos.length / 3 - 1; };
  const nose = v(0, 0.005, 0.2); const tail = v(0, 0, -0.17); const ring = [v(0.06, 0, 0.03), v(0, 0.06, 0.03), v(-0.06, 0, 0.03), v(0, -0.055, 0.03)];
  for (let i = 0; i < 4; i++) { idx.push(nose, ring[i], ring[(i + 1) % 4]); idx.push(tail, ring[(i + 1) % 4], ring[i]); }
  const beak = v(0, -0.005, 0.3, 0, 0.5); idx.push(beak, v(0.028, 0.02, 0.19), v(-0.028, 0.02, 0.19)); idx.push(beak, v(0, -0.028, 0.19), v(0.028, 0.02, 0.19)); idx.push(beak, v(-0.028, 0.02, 0.19), v(0, -0.028, 0.19));
  idx.push(v(0, 0.008, -0.13), v(0.065, 0, -0.3), v(-0.065, 0, -0.3)); // a short, square tail
  for (const s of [-1, 1]) {
    // [x out from the centre line, leading edge z, trailing edge z, tone]: shoulder, elbow, wrist (forward), mid-hand (swept back)
    const row = [[0.04, 0.09, -0.07, 0], [0.2, 0.115, -0.06, 0], [0.36, 0.13, -0.03, 0], [0.56, 0.05, -0.07, 0.25]].map(([x, zf, zb, k]) => [v(s * x, 0.02, zf, s * (x - 0.04), k), v(s * x, 0.02, zb, s * (x - 0.04), k)]);
    for (let i = 0; i + 1 < row.length; i++) idx.push(row[i][0], row[i + 1][0], row[i + 1][1], row[i][0], row[i + 1][1], row[i][1]);
    idx.push(v(s * 0.56, 0.02, 0.05, s * 0.52, 1), v(s * 0.7, 0.02, -0.09, s * 0.66, 1), v(s * 0.56, 0.02, -0.07, s * 0.52, 1)); // the dark wingtip
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('aW', new THREE.Float32BufferAttribute(aw, 1)); g.setAttribute('aTone', new THREE.Float32BufferAttribute(tone, 1));
  g.setIndex(idx);
  return g;
}

/**
 * Builds the atmosphere under `parent`. Returns { group, update(sim, dt, camera, env), light, probe, setReducedFlash,
 * pin, hide, dispose }. update's `env` is { zone, density, fogColor }: the zone the warden is in (the sky and the fog
 * are not drawn indoors or under the pier), the fog's density now, and the fog's colour as the envelope left it.
 */
export function createAtmosphere(tier, parent, { fogHex = 0x8a908c } = {}) {
  const phone = !!(tier && tier.name === 'phone');
  const group = new THREE.Group(); group.name = 'dock:atmosphere'; group.userData.fixed = true; // it rides the eye and the ship, never the harbour
  const base = new THREE.Color(fogHex);
  const U = { uMap: { value: null }, uColor: { value: base.clone() }, uSky: { value: 1 }, uFogV: { value: 1 }, uTime: { value: 0 }, uDensity: { value: ATMO.lod.fogRef },
    uSun: { value: new THREE.Vector2(Math.sin(ATMO.sky.sunAzDeg * Math.PI / 180), -Math.cos(ATMO.sky.sunAzDeg * Math.PI / 180)) }, uWind: { value: new THREE.Vector2(WIND[0], WIND[1]) } };
  let map = null;
  try {
    map = new THREE.CanvasTexture(noiseCanvas(phone ? 64 : 128, 7741));
    map.wrapS = THREE.RepeatWrapping; map.wrapT = THREE.RepeatWrapping; map.minFilter = THREE.LinearFilter; map.magFilter = THREE.LinearFilter; map.generateMipmaps = false;
    U.uMap.value = map;
  } catch (err) { console.warn('the fog\'s texture is not baked, the sky stays plain:', err && err.message); }

  // ---- the sky ---------------------------------------------------------------------------------------------------
  let dome = null; let skyMat = null;
  if (map) {
    skyMat = new THREE.ShaderMaterial({
      uniforms: U, side: THREE.BackSide, depthTest: false, depthWrite: false, fog: false, toneMapped: false,
      vertexShader: 'varying vec3 vDir;\nvoid main() { vDir = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; uniform float uSky; uniform float uFogV; uniform float uTime; uniform vec2 uSun;
varying vec3 vDir;
#include <common>
void main() {
  vec3 d = normalize(vDir);
  vec2 uv = d.xz / (max(d.y, 0.0) + 0.32);
  float t = uTime * ${ATMO.sky.drift.toFixed(4)};
  float n = texture2D(uMap, uv * 0.36 + vec2(t, t * 0.6)).r * 0.62 + texture2D(uMap, uv * 0.83 - vec2(t * 1.7, t * 0.4)).r * 0.38;
  float sun = dot(normalize(d.xz + vec2(1e-5)), uSun) * 0.5 + 0.5;
  vec3 sky = uColor * uSky * (1.0 + ${ATMO.sky.contrast.toFixed(3)} * (n - 0.5) * 1.6) * (1.0 + ${ATMO.sky.sunLift.toFixed(3)} * (sun - 0.5) * (1.0 - 0.5 * d.y)) * (1.0 + 0.05 * d.y);
  vec3 col = mix(uColor * uFogV, sky, smoothstep(0.02, 0.36, d.y)); // the horizon is the fog's own colour
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}`,
    });
    dome = new THREE.Mesh(new THREE.SphereGeometry(ATMO.sky.radius, phone ? 12 : 16, phone ? 6 : 8), skyMat);
    dome.name = 'dock:sky'; dome.renderOrder = -1000; dome.frustumCulled = false; // the eye is always inside it
    group.add(dome);
  }

  // ---- the fog sheets and the ground fog: one draw -----------------------------------------------------------------
  let fogMesh = null; let fogMat = null; const cards = fogCards(tier);
  if (map) {
    fogMat = new THREE.ShaderMaterial({
      uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
      vertexShader: `attribute vec4 aDrift; attribute float aAlpha; attribute vec2 aN; attribute vec2 aM; attribute float aKind;
uniform float uTime;
varying vec2 vUv; varying vec2 vN; varying vec2 vM; varying float vA; varying float vDepth; varying float vKind;
void main() {
  vec3 p = position; float edge = 1.0;
  if (aDrift.z > 0.0) { // a sheet rides the wind across its span and comes round again, fading out at each end
    float sp = length(aDrift.xy); float trav = fract(uTime * sp / aDrift.z + aDrift.w);
    p.xz += (aDrift.xy / max(sp, 1e-5)) * (trav - 0.5) * aDrift.z; edge = sin(3.14159265 * trav);
  }
  vA = aAlpha * edge; vUv = uv; vN = aN; vM = aM; vKind = aKind;
  vec4 mv = viewMatrix * vec4(p, 1.0); vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`,
      fragmentShader: `uniform sampler2D uMap; uniform vec3 uColor; uniform float uFogV; uniform float uTime; uniform vec2 uWind;
varying vec2 vUv; varying vec2 vN; varying vec2 vM; varying float vA; varying float vDepth; varying float vKind;
#include <common>
void main() {
  float sp = mix(${ATMO.ground.speed.toFixed(3)}, 0.06, vKind); // the ground fog's own drift; a sheet's billow turns slowly inside it as it rides
  float a = texture2D(uMap, (vN - uWind * uTime * sp) / 19.0).r;
  float b = texture2D(uMap, (vN * 0.41 + uWind.yx * uTime * sp * 0.5) / 19.0 + 0.37).r;
  float body = smoothstep(0.3, 0.78, a * 0.62 + b * 0.62);
  float mask = smoothstep(0.0, vM.x, vUv.x) * smoothstep(0.0, vM.x, 1.0 - vUv.x) * smoothstep(0.0, vM.y, vUv.y) * smoothstep(0.0, vM.y, 1.0 - vUv.y);
  float alpha = vA * mask * (0.25 + 0.75 * body) * smoothstep(1.5, 6.0, vDepth) * (1.0 - smoothstep(70.0, 120.0, vDepth));
  if (alpha < 0.004) discard;
  gl_FragColor = vec4(uColor * uFogV, alpha);
  #include <colorspace_fragment>
}`,
    });
    fogMesh = new THREE.Mesh(cardGeometry(cards), fogMat);
    fogMesh.name = 'dock:fog-cards'; fogMesh.renderOrder = 4; fogMesh.frustumCulled = false; // the sheets ride the wind in the shader: one box for the lot would be the whole harbour
    group.add(fogMesh);
  }

  // ---- the gulls: one instanced draw, there only while a flight is in the air ----------------------------------------
  const B = ATMO.birds;
  const birdGeo = gullGeometry();
  const birdAttr = new THREE.InstancedBufferAttribute(new Float32Array(B.max * 2), 2); birdAttr.setUsage(THREE.DynamicDrawUsage);
  birdGeo.setAttribute('aBird', birdAttr);
  const birdMat = new THREE.ShaderMaterial({
    uniforms: U, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
    vertexShader: `attribute float aW; attribute float aTone; attribute vec2 aBird;
varying float vA; varying float vDepth; varying float vTone; varying float vTop;
void main() {
  vec3 p = position; float w = abs(aW);
  if (w > 0.0) { float s = sign(aW); float inner = min(w, 0.32); float outer = max(w - 0.32, 0.0); float a = aBird.x; float b = a * 0.9 - 0.45; // the hand hangs from the wrist: in a glide the arm is 0.3 up and the hand 0.18 down
    p.x = s * (0.04 + cos(a) * inner + cos(b) * outer); p.y += sin(a) * inner + sin(b) * outer; }
  vec4 mv = modelViewMatrix * instanceMatrix * vec4(p, 1.0);
  vA = aBird.y; vDepth = -mv.z; vTone = aTone;
  vec3 upV = normalize((modelViewMatrix * instanceMatrix * vec4(0.0, 1.0, 0.0, 0.0)).xyz); vTop = dot(upV, normalize(-mv.xyz)); // above 0: the eye sees the bird's back
  gl_Position = projectionMatrix * mv;
}`,
    fragmentShader: `uniform vec3 uColor; uniform float uFogV; uniform float uDensity;
varying float vA; varying float vDepth; varying float vTone; varying float vTop;
#include <common>
void main() {
  float f = 1.0 - exp(-uDensity * uDensity * vDepth * vDepth);
  vec3 body = mix(vec3(${B.pale.map((v) => v.toFixed(4)).join(', ')}), vec3(${B.mantle.map((v) => v.toFixed(4)).join(', ')}), smoothstep(-0.1, 0.2, vTop)); // white from below, the grey mantle from above
  vec3 own = mix(body * uFogV, vec3(${B.tip.map((v) => v.toFixed(4)).join(', ')}), smoothstep(0.15, 0.85, vTone)); // pale grey-white, dark at the wingtip; it takes no light (the fog's own slow brightness is all that moves it)
  gl_FragColor = vec4(mix(own, uColor * uFogV, f * ${B.fogSink.toFixed(3)}), vA);
  #include <colorspace_fragment>
}`,
  });
  const birds = new THREE.InstancedMesh(birdGeo, birdMat, B.max);
  birds.name = 'dock:gulls'; birds.castShadow = false; birds.receiveShadow = false; birds.visible = false; birds.count = 0; birds.renderOrder = 3;
  birds.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1);
  group.add(birds);
  parent.add(group);

  const rng = makeRng(90210);
  const env = newLightEnvelope();
  let reduced = false; let clock = 0; let pinE = null; let pinT = null; let askRange = null; let showCards = true; let noiseAmp = ATMO.fogNoise.amp;
  let flight = null; let flightT = 0; let nextIn = birdGap(rng); let scareK = 1; let flights = 0; let inAir = 0; let lastSpeed = 0;
  const m4 = new THREE.Matrix4(); const q = new THREE.Quaternion(); const e = new THREE.Euler(0, 0, 0, 'YXZ'); const v3 = new THREE.Vector3(); const one = new THREE.Vector3(1, 1, 1); // the gull's own geometry is life size: 1.4 m across
  let light = lightFactors(0, env.amp);

  function update(sim, dt, camera, { zone = 'quay', density = ATMO.lod.fogRef } = {}) {
    const d = Math.max(0, Math.min(0.1, dt || 0));
    clock = pinT == null ? clock + d : pinT;
    lightEnvelopeStep(env, d, reduced);
    const value = pinE == null ? env.value : Math.max(-1, Math.min(1, pinE)) * env.amp;
    light = lightFactors(value, env.amp);
    U.uTime.value = clock; U.uSky.value = light.sky; U.uFogV.value = light.fog; U.uDensity.value = density;
    FOG_NOISE.uAtmoT.value = clock; FOG_NOISE.uAtmoAmp.value = noiseAmp;
    const outdoors = zone !== 'tavern' && zone !== 'underPier';
    if (dome) { dome.visible = outdoors; if (camera) dome.position.copy(camera.position); }
    if (fogMesh) fogMesh.visible = outdoors && showCards;
    // the gulls: never on the creature's screen time (none sets out, and a flight in the air fades out inside the fog)
    const sc = sim && sim.waves && sim.waves.scare; const scare = !!(sc && (sc.surfaceT > 0 || (sc.armed && !sc.played && sc.stirred))); // sea-3 log-nautilus: the gulls go quiet and lift away at the first stir (the invitation, or the reveal's hint) and come back once it has gone
    scareK = Math.max(0, Math.min(1, scareK + (scare ? -1 : 1) * d / B.scareFadeS));
    if (!flight) {
      if (!scare) nextIn -= d;
      if (nextIn <= 0 && !scare && camera) { flight = birdFlight(rng, { x: camera.position.x, z: camera.position.z }, askRange); askRange = null; flightT = 0; if (flight) { flights++; lastSpeed = flight.speed; } else nextIn = 5; } // no crossing fits over water from here: look again in five seconds
    }
    inAir = 0;
    if (flight) {
      flightT += d;
      if (flightT >= flight.dur || (scare && scareK <= 0)) { flight = null; nextIn = birdGap(rng); }
      else {
        let cx = 0; let cy = 0; let cz = 0;
        for (let i = 0; i < flight.n; i++) {
          const b = birdAt(flight, i, flightT);
          // banked into its turn (the inside wing down), easing a little as it goes
          e.set(0, b.yaw, b.roll * (1 + 0.2 * Math.sin(0.4 * flightT + i))); q.setFromEuler(e);
          m4.compose(v3.set(b.x, b.y, b.z), q, one); birds.setMatrixAt(i, m4);
          birdAttr.setXY(i, b.wing, b.alpha * scareK);
          cx += b.x / flight.n; cy += b.y / flight.n; cz += b.z / flight.n;
        }
        inAir = flight.n; birds.count = flight.n; birds.instanceMatrix.needsUpdate = true; birdAttr.needsUpdate = true;
        birds.boundingSphere.center.set(cx, cy, cz); birds.boundingSphere.radius = 8;
      }
    }
    birds.visible = outdoors && inAir > 0;
    return light;
  }

  return {
    group, update,
    get light() { return light; },
    setReducedFlash(v) { reduced = !!v; },
    /** For the pass's stills only: hold the envelope at e (-1 dimmest to 1 brightest; null lets it run), hold the fog's clock at t seconds (null lets it run), or send a flight out now. */
    pin({ env: pe, t, bird, cards, noise } = {}) {
      if (cards !== undefined) showCards = !!cards; // (the pass reads a bar with and without the fog cards, to say what each costs)
      if (noise !== undefined) noiseAmp = noise === null ? ATMO.fogNoise.amp : Math.max(0, Math.min(ATMO.fogNoise.amp, Number(noise)));
      if (pe !== undefined) pinE = pe === null ? null : Number(pe);
      if (t !== undefined) pinT = t === null ? null : Number(t);
      if (bird) { flight = null; nextIn = 0; askRange = Number.isFinite(bird) && bird > 1 ? bird : null; }
      return true;
    },
    hide() { FOG_NOISE.uAtmoAmp.value = 0; },
    probe: () => ({ skyDome: dome ? 1 : 0, fogNoiseAmp: ATMO.fogNoise.amp, lightEnvelope: pinE == null ? env.value : Math.max(-1, Math.min(1, pinE)) * env.amp, lightEnvelopePeriod: reduced ? Math.max(env.period, ATMO.light.reducedPeriodMin) : env.period, lightEnvelopeAmp: env.amp,
      lightSky: light.sky, lightFog: light.fog, lightFill: light.fill, birds: inAir, birdsNextS: flight ? 0 : Math.max(0, nextIn), birdFlights: flights, birdSpeed: lastSpeed, birdT: flight ? flightT : 0, birdNearT: flight ? flight.tNear : 0, birdRange: flight ? flight.range : 0, birdSpan: B.span, birdX: inAir ? birds.boundingSphere.center.x : 0, birdY: inAir ? birds.boundingSphere.center.y : 0, birdZ: inAir ? birds.boundingSphere.center.z : 0, birdDur: flight ? flight.dur : 0,
      birdShare: flight ? fogShareAt(flight.range, U.uDensity.value) : 0, fogSheetCount: cards.filter((c) => c.kind === 'sheet').length, groundFogLayers: ATMO.ground.layers[phone ? 'phone' : 'desktop'].length,
      fogSheetSpeedMin: Math.min(...cards.filter((c) => c.kind === 'sheet').map((c) => c.speed)), fogSheetSpeedMax: Math.max(...cards.filter((c) => c.kind === 'sheet').map((c) => c.speed)), atmoClock: clock,
      atmoTris: (dome && dome.visible ? dome.geometry.index.count / 3 : 0) + (fogMesh && fogMesh.visible ? cards.length * 2 : 0) + inAir * (birdGeo.index.count / 3), gullTris: birdGeo.index.count / 3 }),
    dispose() { if (map) map.dispose(); if (skyMat) skyMat.dispose(); if (fogMat) fogMat.dispose(); birdMat.dispose(); birdGeo.dispose(); if (dome) dome.geometry.dispose(); if (fogMesh) fogMesh.geometry.dispose(); },
  };
}
