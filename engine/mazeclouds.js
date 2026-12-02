// Low cloud over the deeper wood (the owner, 2026-12-01: "modify the fog effects from the quay to represent clouds
// in the sky as we get deeper into the maze ... after the rabbit gate and continue until the end of the level,
// gradually thickening"). The quay's fog technique (engine/atmosphere.js: soft cards whose body is two scrolled
// reads of one small baked tileable noise map, drifting with the wind, the fog's own colour, faded with distance)
// laid flat as a few layers of cloud over the hedges and the trees, 19 to 26 m up. How much cloud there is at a
// place is logic/sunshaft.js cloudCover (none short of the Rabbit's gate, full from the Bat's glade on) with the one
// break over the sun shaft (cloudGap, along the beam's own line at each layer's height); this shader does the same
// sums. Nothing below the layers can be hidden by them: every path, clue and gate stands under 6 m.
//
// Cost: one draw (every layer one mesh, one quad each: the cover and the break are worked out per pixel from the
// world position), no light, nothing cast. Three layers on the desktop tier, two on the phone's.
// Motion: the banks drift at 0.35 m/s (two reads, the second at half speed across the first), the cloud's body
// never moves faster than that; the break stays over the shaft.

import * as THREE from 'three';
import { makeRng } from '../logic/rng.js';
import { CLOUD, SHAFT } from '../logic/sunshaft.js';
import { SUN_LIGHT } from '../logic/courtlook.js';

const WIND = [0.6, -0.8]; // the banks' way: north-east, up the wood toward the castle

/** A tileable value-noise map, two octaves, grey: the quay fog's (atmosphere.js noiseCanvas), its own seed. */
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

const VS = `attribute float aLayer;
varying vec3 vP; varying float vLayer; varying float vDepth;
void main() {
  vP = position; vLayer = aLayer;
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vDepth = -mv.z;
  gl_Position = projectionMatrix * mv;
}`;

const FS = `uniform sampler2D uMap; uniform vec3 uColor; uniform vec3 uLit; uniform vec3 uPale; uniform float uTime; uniform vec2 uWind;
uniform float uStart; uniform float uFull; uniform vec2 uShaft; uniform vec2 uLean; uniform float uGapIn; uniform float uGapOut;
uniform float uShow; uniform float uDrift; uniform vec2 uSunH; uniform float uTop;
varying vec3 vP; varying float vLayer; varying float vDepth;
float smooth01(float k) { float t = clamp(k, 0.0, 1.0); return t * t * (3.0 - 2.0 * t); }
float body(vec2 q, float cover) {
  float a = texture2D(uMap, (q - uWind * uTime * uDrift) / 46.0).r;
  float b = texture2D(uMap, (q * 0.43 + uWind.yx * uTime * uDrift * 0.5) / 46.0 + 0.37).r;
  float n = a * 0.62 + b * 0.62;
  // banks: thin, separate wisps where the cover is light; big banks where it is full, still with sky between them
  return smoothstep(0.62 - 0.2 * cover, 0.92 - 0.08 * cover, n);
}
void main() {
  // logic/sunshaft.js: cloudCover(z) and cloudGap(x, z, y), the same sums
  float cover = smooth01((uStart - vP.z) / (uStart - uFull));
  vec2 c = uShaft + uLean * vP.y;
  float gap = 1.0 - smooth01((length(vP.xz - c) - uGapIn) / (uGapOut - uGapIn));
  float k = cover * (1.0 - gap) * uShow;
  bool top = vLayer > uTop - 0.5;
  // the break (the critic's 9): on the top layer the hole is the bright sky the sun shines from
  float hole = cover * gap * uShow;
  if (k < 0.003 && !(top && hole > 0.003)) discard;
  vec2 q = vP.xz + vec2(vLayer * 37.0, vLayer * -23.0);
  float bd = body(q, cover);
  // lit tops and dark bellies (bat-pass2, the critic's 8): a bank's side toward the sun is lit (its body thins toward
  // the sun there), its middle is a rain-dark belly; each layer's banks are darker than the paler sky between them
  float toward = body(q + uSunH * 3.0, cover);
  // (the critic's bug 2: at 2.2 this difference contoured the small noise map into ripple bands and a swirl; it is
  // a gentle lift now, the banks' thin edges carrying most of the lit side)
  float litSide = clamp((bd - toward) * 0.9, 0.0, 0.5) + 0.55 * smoothstep(0.05, 0.4, bd) * (1.0 - smoothstep(0.4, 0.8, bd));
  vec3 belly = uColor * mix(0.86, 0.5, bd * (0.45 + 0.55 * cover));
  vec3 col = mix(belly, uLit, clamp(litSide, 0.0, 1.0) * 0.6);
  float alpha = k * (0.08 + 0.9 * bd) * (0.62 + 0.1 * vLayer);
  // the silver lining: a bright rim on the cloud round the break
  float rim = (1.0 - smooth01((length(vP.xz - c) - uGapOut) / 2.5)) * (1.0 - gap);
  col = mix(col, uLit * 1.08, rim * 0.75);
  alpha = max(alpha, k * rim * 0.55);
  if (top) {
    // the sky above the cloud, seen between the banks: paler than the overcast, so the banks stand out against it
    float sky = (1.0 - bd) * cover * uShow * 0.42;
    col = mix(uPale, col, alpha / max(alpha + sky, 1e-3));
    alpha = alpha + sky * (1.0 - alpha);
    // and in the break, a bright, warm sky round the sun, soft at its edge
    float open = hole * (0.55 + 0.45 * gap);
    col = mix(col, vec3(0.97, 0.95, 0.9), open);
    alpha = max(alpha, open * 0.92);
  }
  alpha *= 1.0 - smoothstep(90.0, 160.0, vDepth); // melting into the sky's own grey far off
  if (alpha < 0.004) discard;
  col += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0; // dither: no banding in the soft gradients
  gl_FragColor = vec4(col, alpha);
  #include <colorspace_fragment>
}`;

/**
 * Builds the cloud under `parent` (the wood's group). tier: deviceTier(). Returns { mesh, update(eyeZ, time, fogColor,
 * open) }: open is how much of the overcast is left (1, or #28's cloud as it parts past the Caterpillar's gate).
 */
export function buildClouds(parent, tier) {
  const phone = !!(tier && tier.name === 'phone');
  const layers = CLOUD.layers[phone ? 'phone' : 'desktop'];
  let map = null;
  try {
    map = new THREE.CanvasTexture(noiseCanvas(phone ? 64 : 128, 0xc10d));
    map.wrapS = map.wrapT = THREE.RepeatWrapping; map.minFilter = THREE.LinearFilter; map.magFilter = THREE.LinearFilter; map.generateMipmaps = false;
  } catch (err) { console.warn('the cloud\'s texture is not baked, the wood keeps its plain sky:', err && err.message); return null; }
  // each layer one quad: from just short of the Rabbit's gate (where the cover is 0) to past the level's end, and
  // well out over the belt of trees either side
  const x0 = -70; const x1 = 70; const zN = CLOUD.endZ - 60; const zS = CLOUD.startZ + 2;
  const pos = []; const lay = []; const idx = [];
  // bat-pass2: the highest layer first, so seen from below each lower layer's banks draw over the ones above (and over
  // the pale sky the top layer lays between them)
  layers.map((y, li) => [y, li]).reverse().forEach(([y, li]) => {
    const b = pos.length / 3;
    pos.push(x0, y, zS, x1, y, zS, x1, y, zN, x0, y, zN);
    lay.push(li, li, li, li);
    idx.push(b, b + 2, b + 1, b, b + 3, b + 2);
  });
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  geo.setAttribute('aLayer', new THREE.Float32BufferAttribute(lay, 1));
  geo.setIndex(idx);
  geo.computeBoundingSphere();
  const U = {
    uMap: { value: map }, uColor: { value: new THREE.Color(0x87919a) }, uLit: { value: new THREE.Color(0xf6eedc) },
    uTime: { value: 0 }, uWind: { value: new THREE.Vector2(...WIND) }, uDrift: { value: CLOUD.drift },
    uStart: { value: CLOUD.startZ }, uFull: { value: CLOUD.fullZ }, uShaft: { value: new THREE.Vector2(SHAFT.x, SHAFT.z) },
    uLean: { value: new THREE.Vector2(SHAFT.lean.x, SHAFT.lean.z) }, uGapIn: { value: CLOUD.gapIn }, uGapOut: { value: CLOUD.gapOut },
    uShow: { value: 0 }, uPale: { value: new THREE.Color(0xc4cdd2) }, uTop: { value: layers.length - 1 },
    uSunH: { value: new THREE.Vector2(SUN_LIGHT[0], SUN_LIGHT[2]).normalize() },
  };
  const mesh = new THREE.Mesh(geo, new THREE.ShaderMaterial({
    uniforms: U, vertexShader: VS, fragmentShader: FS, transparent: true, depthWrite: false, side: THREE.DoubleSide, fog: false, toneMapped: false,
  }));
  mesh.name = 'wood:clouds';
  mesh.renderOrder = 5;
  mesh.visible = false;
  parent.add(mesh);
  const tmp = new THREE.Color();

  function update(eyeZ, time, fogColor, open = 1) {
    // nothing this side of the Rabbit's gate; the layers fade in over the first 8 m past it, so nothing pops
    const show = Math.max(0, Math.min(1, (CLOUD.startZ - eyeZ) / 8)) * open;
    U.uShow.value = show;
    mesh.visible = show > 0.003;
    if (!mesh.visible) return;
    U.uTime.value = time;
    // the cloud is the fog's own grey (as the quay's sheets are the quay fog's), shaded darker in the shader where it is
    // thick; the sky above it a paler, cooler grey of the same (bat-pass2), the sunlit sides warm white
    if (fogColor) {
      U.uColor.value.copy(tmp.copy(fogColor));
      U.uPale.value.copy(fogColor).lerp(tmp.setRGB(0.93, 0.95, 0.97), 0.55);
    }
  }
  return { mesh, update, layers };
}
