// sea-2 R9, R10 (02-design.md, Components, wave 1): the water and the three contest barrels.
// The water is ONE plane on one onBeforeCompile material (it replaces three planes and the backdrop): bottle
// green, no reflection, no texture. Swell: two crossing sines of 0.03 m (dockart.js SWELL; wavelengths 7 and
// 11 m, periods 3.1 and 4.3 s, so the crest moves at about 2.3 m/s). Desktop also moves the vertices; the
// phone tier is flat and takes the same swell as a shaded normal only, plus a ripple that scrolls at 0.05 m/s.
// Foam is plate paper at half strength in a line 0.12 m wide, sampled from a baked mask in world space (one
// channel for piles and the quay edge, which slide away with the harbour at cast-off; one for the hull, which
// stays on the ship). The three barrels: staved casks lying in profile to the mark, four pale hoops each, a foam ring, 4 draws.
// The dock round (the owner, 2026-11-30: "the surface of the sea should be about 10 feet below the dock"): the plane
// lies at the logic's SEA_Y (-3.05 m; it lay at -0.08). The casks ride on it (contest.js CASK_FLOAT), the scare's spray
// and its ring rise from it everywhere (the landing under the pier is planks now, 0.65 m over the water, not the water
// itself), and the foam lies at the feet of the pier's piles, the quay's faces and the hull's deeper waterline.

import * as THREE from 'three';
import { SWELL, SCARE, REVEAL, sprayCard, sprayAt } from './dockart.js';
import { barrelAt } from '../logic/contest.js';
import { NED_IRON } from '../logic/dock.js';
import { PLACES, DECK, UNDER_PIER, SEA_Y } from '../logic/dockmap.js';

const BOTTLE_GREEN = 0x0e2a26;
const PLATE_PAPER = 0xd9cfb8;
const WHALEBONE = 0xe6ddc6;
const FOAM = { x0: -40, x1: 40, z0: -64, z1: 4 }; // the mask's world rectangle
const TILT = (10 * Math.PI) / 180; // the head faces the mark and is tilted 10 degrees up so it takes the lantern
// the head's emissive lift: the first dial when fog costs the 4.5 to 1 contrast (the design's 0.15 left it at 3 to 1 in
// arrival fog). sea-3 R28: the walk down from 0.6 (0.45 tried with the staved cask and its chime) lost the 4.5 to 1 gate
// at 844x390 (3.73 to 1), so the lift holds at 0.6; the build report gives the table. Gate 4.5 on every size.
const HEAD_LIFT = 0.6;
// The critic fix round (K8): at a fresh arrival (the dawn clock at 0) the far cask's lit head read 2.9 to 3.4 to 1 against the
// water behind it; the 5.3 and more of the earlier rounds was read with the fog part thinned by a part of the pass run before
// it. Two things answer it, neither a triangle nor a light: the far cask's head and its two chimes are 15 % brighter
// (FAR_LIFT, on that cask alone: the near two read as they did), and the fog lies thinner on the water down the throwing
// line beyond the far cask (LANE: the water there keeps `clear` of its own dark colour; eased in over 8 m past the cask,
// out again by 57 m from the mark, and over 12 m to either side, so no edge shows).
const FAR_LIFT = 1.15;
const LANE = { x: -0.3, half: 5, soft: 12, z0: -50, z1: -58, z2: -72, z3: -90, clear: 0.45 };

function foamMask(size) {
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#000'; g.fillRect(0, 0, size, size);
  const px = (x) => ((x - FOAM.x0) / (FOAM.x1 - FOAM.x0)) * size;
  const pz = (z) => ((z - FOAM.z0) / (FOAM.z1 - FOAM.z0)) * size;
  const w = Math.max(1.2, (SWELL.foamWidth / (FOAM.x1 - FOAM.x0)) * size);
  g.lineWidth = w; g.lineCap = 'round';
  const line = (col, x0, z0, x1, z1) => { g.strokeStyle = col; g.beginPath(); g.moveTo(px(x0), pz(z0)); g.lineTo(px(x1), pz(z1)); g.stroke(); };
  // R: the pier's pile feet down both its sides, and the quay's faces (they slide away with the harbour). The dock round: the
  // pier's end is a landing 0.65 m over the water now, so no line lies under it; every pile dock.js stands has its own ring.
  for (let z = UNDER_PIER.rect.minZ + 1.5; z < UNDER_PIER.rect.maxZ - 1; z += 2.5) for (const x of [UNDER_PIER.rect.minX + 0.3, UNDER_PIER.rect.maxX - 0.3]) { g.fillStyle = '#f00'; g.beginPath(); g.arc(px(x), pz(z), Math.max(1.5, w * 1.6), 0, Math.PI * 2); g.fill(); }
  line('#f00', 16.2, -2, 16.2, 18); line('#f00', -16, -2.2, -3.2, -2.2); line('#f00', 3.2, -2.2, 4, -2.2); line('#f00', 14, -2.2, 16.2, -2.2);
  line('#f00', 4, -2.2, 4, 0.4); line('#f00', 14, -2.2, 14, 0.4); line('#f00', 4, 0.4, 14, 0.4); // round her berth
  // G: the hull's waterline (the Pequod's rectangle) - the line stays on the ship
  // (the dock round: at her deeper waterline her side stands 0.35 m inside the deck's rectangle, and forward of the forecastle's
  // break she tapers to her stem, so the line runs down each side and across her stern only)
  const r = DECK.rect; const IN = 0.35;
  g.globalCompositeOperation = 'lighter';
  line('#0f0', r.minX + IN, r.maxZ - IN, r.maxX - IN, r.maxZ - IN);
  line('#0f0', r.minX + IN, r.minZ, r.minX + IN, r.maxZ - IN); line('#0f0', r.maxX - IN, r.minZ, r.maxX - IN, r.maxZ - IN);
  return c;
}

export function createSea(tier, parent) {
  const desktop = !!tier.waterVertexMotion;
  const SIZE = 800;
  const seg = desktop ? 128 : 1; // sea-3: 128 on desktop (a 6 m step under a 3 cm swell reads the same as 256's 3 m, at a quarter of the triangles)
  const geo = new THREE.PlaneGeometry(SIZE, SIZE, seg, seg);
  geo.rotateX(-Math.PI / 2);
  const uniforms = {
    uTime: { value: 0 }, uHarbourZ: { value: 0 }, uFoam: { value: null }, uVertex: { value: desktop ? 1 : 0 }, uRing: { value: new THREE.Vector4(0, 0, 0, 0) },
    // sea-3 log-nautilus: the reveal on the water (revealWater): A the body's middle and nose, B its half length's straight run, half beam, shade, bulge; C rings (radius out from its outline, strength, spacing) and foam
    uRevA: { value: new THREE.Vector4(0, 0, 1, 0) }, uRevB: { value: new THREE.Vector4(0, 0, 0, 0) }, uRevC: { value: new THREE.Vector4(0, 0, 0, 0) },
    // sea-3 fix-b: the spindle's waterline (wlLine): A its middle (with its slide), its axis's height over the sea, the tangent of its pitch; B the line's strength, its scale
    uWlA: { value: new THREE.Vector4(0, 0, -9, 0) }, uWlB: { value: new THREE.Vector4(0, 1, 0, 0) },
  };
  const SP = REVEAL.spindle; const SR = REVEAL.halfH;
  let mask = null;
  try {
    const tex = new THREE.CanvasTexture(foamMask(desktop ? 2048 : 1024)); // sea-3: cut at twice sea-2's resolution, so the line holds its edge
    tex.minFilter = THREE.LinearFilter; tex.generateMipmaps = false;
    tex.flipY = false; // the dock round: the mask is drawn with z down the canvas and read the same way. Flipped (the engine's default) every line lay mirrored about z -30: the hull's line stood off her bow in open water, which the new look down from the pier's end showed
    uniforms.uFoam.value = tex; mask = tex;
  } catch (err) { console.warn('the foam line is not baked:', err && err.message); }
  const mat = new THREE.MeshStandardMaterial({ color: BOTTLE_GREEN, roughness: 0.2, metalness: 0.05 });
  const [A, B] = SWELL.waves;
  const rad = (d) => (d * Math.PI) / 180;
  const wave = (w, k) => `vec2(${Math.sin(rad(w.dirDeg)).toFixed(4)}, ${Math.cos(rad(w.dirDeg)).toFixed(4)}) * ${((2 * Math.PI) / w.len).toFixed(5)} * ${k}`;
  const swellFn = `
    uniform float uTime; uniform float uHarbourZ; uniform float uVertex; uniform sampler2D uFoam; uniform vec4 uRing;
    uniform vec4 uRevA; uniform vec4 uRevB; uniform vec4 uRevC; uniform vec4 uWlA; uniform vec4 uWlB;
    // sea-3 fix-b: metres from the spindle's waterline (where its hull meets this plane), or 99 where it does not reach it:
    // its radius at u along it (dockart.js REVEAL.spindle, nautilus.js spindleR), its axis's height there (pitch and all)
    float wlLine(vec2 p) {
      vec2 d = p - uWlA.xy; float u = dot(d, uRevA.zw) / uWlB.y; float v = abs(dot(d, vec2(-uRevA.w, uRevA.z))) / uWlB.y;
      float s = u > ${SP.mid1.toFixed(2)} ? (u - (${SP.mid1.toFixed(2)})) / ${(SP.bow - SP.mid1).toFixed(2)} : u < ${SP.mid0.toFixed(2)} ? (${SP.mid0.toFixed(2)} - u) / ${(SP.mid0 - SP.stern).toFixed(2)} : 0.0;
      if (s >= 1.0) return 99.0;
      float r = ${SR.toFixed(2)} * (1.0 - s) * (1.0 + ${SP.taper.toFixed(2)} * s);
      float h = uWlA.z / uWlB.y + u * uWlA.w; float w2 = r * r - h * h;
      return w2 > 0.0 ? (v - sqrt(w2)) * uWlB.y : 99.0;
    }
    // sea-3 log-nautilus: metres outside the creature's outline on the water (a long stadium: its straight run, its beam's round ends); negative within
    float revCap(vec2 p) {
      vec2 d = p - uRevA.xy; float u = dot(d, uRevA.zw); float v = dot(d, vec2(-uRevA.w, uRevA.z));
      return length(vec2(max(abs(u) - uRevB.x, 0.0), v)) - uRevB.y;
    }
    // height and its slope in x, z from the two crossing sines (amplitude SWELL.amp each)
    vec3 swellAt(vec2 p) {
      vec2 ka = ${wave(A, '1.0')}; vec2 kb = ${wave(B, '1.0')};
      float pa = dot(ka, p) - ${((2 * Math.PI) / A.period).toFixed(5)} * uTime;
      float pb = dot(kb, p) - ${((2 * Math.PI) / B.period).toFixed(5)} * uTime;
      float h = ${SWELL.amp} * (sin(pa) + sin(pb));
      vec2 d = ${SWELL.amp} * (cos(pa) * ka + cos(pb) * kb);
      // the ripple: a finer pair that scrolls at ${SWELL.ripple} m/s
      vec2 q = p + vec2(1.0, 0.6) * ${SWELL.ripple} * uTime;
      d += 0.004 * vec2(cos(q.x * 3.1 + q.y * 1.7), cos(q.y * 2.6 - q.x * 1.3)) * 3.0;
      return vec3(h, d);
    }`;
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, uniforms);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>\n varying vec2 vWP;\n${swellFn}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vec4 wp4 = modelMatrix * vec4(transformed, 1.0); vWP = wp4.xz;
        transformed.y += uVertex * swellAt(wp4.xz).x;
        // sea-3 log-nautilus: the water bulges over the body as it comes up (the desktop tier's moving plane; the phone tier's is flat)
        transformed.y += uVertex * uRevB.w * 0.35 * (1.0 - smoothstep(-3.0, 3.0, revCap(wp4.xz)));`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>\n varying vec2 vWP;\n${swellFn}`)
      .replace('#include <color_fragment>', `#include <color_fragment>
        vec2 lp = vWP - vec2(0.0, uHarbourZ);
        vec2 fr = vec2((lp.x - (${FOAM.x0.toFixed(1)})) / ${(FOAM.x1 - FOAM.x0).toFixed(1)}, (lp.y - (${FOAM.z0.toFixed(1)})) / ${(FOAM.z1 - FOAM.z0).toFixed(1)});
        vec2 fg = vec2((vWP.x - (${FOAM.x0.toFixed(1)})) / ${(FOAM.x1 - FOAM.x0).toFixed(1)}, (vWP.y - (${FOAM.z0.toFixed(1)})) / ${(FOAM.z1 - FOAM.z0).toFixed(1)});
        float inR = step(0.0, fr.x) * step(fr.x, 1.0) * step(0.0, fr.y) * step(fr.y, 1.0);
        float inG = step(0.0, fg.x) * step(fg.x, 1.0) * step(0.0, fg.y) * step(fg.y, 1.0);
        float foam = max(texture2D(uFoam, fr).r * inR, texture2D(uFoam, fg).g * inG);
        // the scare's wake ring: one ring in the water's own surface (centre, radius, strength), half strength like all foam
        float rd = abs(distance(vWP, uRing.xy) - uRing.z);
        foam = max(foam, uRing.w * (1.0 - smoothstep(0.08, 0.3, rd)) * step(0.001, uRing.w));
        // sea-3 log-nautilus: the reveal's slick rings and wake (up to three, out from its outline) and its pale foam slick
        float revD = revCap(vWP);
        if (uRevC.y > 0.0) for (int i = 0; i < 3; i++) { float rr = uRevC.x - float(i) * uRevC.z; if (rr > 0.0 && (i == 0 || uRevC.z > 0.0)) foam = max(foam, uRevC.y * (1.0 - 0.3 * float(i)) * (1.0 - smoothstep(0.12, 0.5, abs(revD - rr)))); }
        // (fix-b: the slick's breakup was sin(x) * sin(z), a checkerboard seen from the landing; now two warped waves summed, so it streaks and has no grid)
        float wa = dot(vWP, vec2(0.83, 0.31)) * 1.9 + 1.4 * sin(dot(vWP, vec2(-0.27, 0.71)) * 1.3 + uTime * 0.35) + uTime * 0.6;
        float wb = dot(vWP, vec2(-0.41, 0.77)) * 1.3 + 1.1 * sin(dot(vWP, vec2(0.66, 0.18)) * 1.7 - uTime * 0.25) - uTime * 0.4;
        foam = max(foam, uRevC.w * (1.0 - smoothstep(-1.5, 3.0, revD)) * (0.6 + 0.24 * sin(wa) + 0.16 * sin(wb)));
        // (fix-b) a soft foam line where the water meets the hull: the waterline reads smooth however the plane cuts her facets
        float wl = wlLine(vWP);
        foam = max(foam, uWlB.x * (1.0 - smoothstep(0.05, 0.55, abs(wl + 0.1))) * (0.75 + 0.25 * sin(wa)));
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.008, 0.022, 0.024), 0.8 * uRevB.z * (1.0 - smoothstep(-3.0, 3.0, revD))); // the long shadow beneath: the water darkens over the body
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${new THREE.Color(PLATE_PAPER).toArray().map((v) => v.toFixed(3)).join(',')}), 0.5 * foam);
        // the last ${SWELL.fadeLast} m of the plane lighten toward fog grey so no edge shows (plane: x +-400, z -600 to 200)
        vec2 ee = min(vWP - vec2(-400.0, -600.0), vec2(400.0, 200.0) - vWP);
        diffuseColor.rgb = mix(diffuseColor.rgb, vec3(${new THREE.Color(0x8a908c).toArray().map((v) => v.toFixed(3)).join(',')}), 1.0 - smoothstep(0.0, ${SWELL.fadeLast.toFixed(1)}, min(ee.x, ee.y)));`)
      .replace('#include <fog_fragment>', `vec3 seaUnfogged = gl_FragColor.rgb;
        #include <fog_fragment>
        // K8: the fog lies thinner on the water down the throwing line beyond the far cask (LANE)
        float seaLane = (1.0 - smoothstep(${LANE.half.toFixed(1)}, ${(LANE.half + LANE.soft).toFixed(1)}, abs(vWP.x - (${LANE.x.toFixed(2)})))) * smoothstep(${(-LANE.z0).toFixed(1)}, ${(-LANE.z1).toFixed(1)}, -vWP.y) * (1.0 - smoothstep(${(-LANE.z2).toFixed(1)}, ${(-LANE.z3).toFixed(1)}, -vWP.y));
        gl_FragColor.rgb = mix(gl_FragColor.rgb, seaUnfogged, ${LANE.clear.toFixed(2)} * seaLane);`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>
        vec3 sw = swellAt(vWP);
        sw.yz *= 1.0 - 0.85 * uRevB.z * (1.0 - smoothstep(-3.0, 3.0, revCap(vWP))); // the slick: the swell lies flat over it
        // sea-3: the flat phone plane takes a stronger slope so its swell still shades (no mark is added, only shape)
        float slopeK = mix(11.0, 6.0, uVertex);
        normal = normalize(mat3(viewMatrix) * normalize(vec3(-sw.y * slopeK, 1.0, -sw.z * slopeK)));`);
  };
  const water = new THREE.Mesh(geo, mat);
  water.name = 'dock:sea';
  water.position.set(0, SEA_Y, -200);
  water.frustumCulled = false;
  parent.add(water);

  // ---- the three barrels (R10): 4 draws ----------------------------------------------------------
  // The wave-3 fix round (the owner: "the barrels just look like circles, draw wooden barrels with barrel rings and
  // slats in profile"): the casks lie on their sides across the throwing line, so from the mark the warden sees the
  // bilged body, its staves and its hoops, not a round head. The near cask lies almost broadside and the middle one
  // quarters the other way; the far one quarters 35 degrees, so the lit head R28's contrast read stands on still
  // faces the mark as an oval at one end. Each stave has its own tone and darkens to its seams; four pale hoops (a
  // quarter hoop and a chime hoop at each end) stand 14 mm proud as flat bands, and a pale chime rims each head.
  // Where a cask floats, how it bobs and drifts and what a throw hits are the logic's (barrelAt): none of it changes.
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7a5c3e, roughness: 0.9, vertexColors: true });
  const headMat = new THREE.MeshStandardMaterial({ color: WHALEBONE, emissive: WHALEBONE, emissiveIntensity: HEAD_LIFT, roughness: 0.7, fog: false }); // fog: false so the lit head keeps its value at 16 m, as a lantern-lit face would
  const hoopMat = new THREE.MeshStandardMaterial({ color: WHALEBONE, emissive: WHALEBONE, emissiveIntensity: 1, roughness: 0.7 });
  // K8: each instance's own share of the lift (iLift). Heads: 1 on the near two casks (the shipped 0.6), FAR_LIFT on the far one.
  // Hoops: 0 everywhere (no lift, as shipped) but the far cask's two chimes, which take the head's extra 15 % of 0.6.
  const lifted = (m, key) => { m.onBeforeCompile = (sh) => {
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute float iLift;\nvarying float vLift;').replace('#include <begin_vertex>', '#include <begin_vertex>\n  vLift = iLift;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vLift;').replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vLift;');
  }; m.customProgramCacheKey = () => key; };
  lifted(headMat, 'cask-head-lift'); lifted(hoopMat, 'cask-hoop-lift');
  const ringMat = new THREE.MeshBasicMaterial({ color: PLATE_PAPER, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  const R = 0.33; const H = 0.9;
  // sea-3 R9: a staved cask, not a tube: a bilged lathe of 16 staves with a groove at each seam, its ends set in a
  // pale chime (the staves' ends standing proud round the head), the head recessed 12 mm inside it.
  const STAVES = 16;
  const bilgeR = (f) => R * (0.9 + 0.1 * Math.sin(Math.PI * f)); // the cask's radius at fraction f of its length
  const bilge = []; for (let i = 0; i <= 8; i++) { const f = i / 8; const yy = -H / 2 + H * f; bilge.push(new THREE.Vector2(bilgeR(f), yy)); }
  let caskGeo = new THREE.LatheGeometry(bilge, STAVES * 2);
  { const p = caskGeo.attributes.position; const ring = STAVES * 2 + 1;
    for (let i = 0; i < p.count; i++) { if ((i % ring) % 2 === 0) { p.setX(i, p.getX(i) * 0.982); p.setZ(i, p.getZ(i) * 0.982); } }
    caskGeo.computeVertexNormals();
    // slats: each stave its own tone (a fixed table, no random number), falling to near black at the seam on either side of it
    const TONE = [1.0, 0.72, 0.9, 0.62, 1.1, 0.8, 0.68, 0.96, 0.74, 1.06, 0.6, 0.88, 1.0, 0.7, 0.92, 0.78];
    const flat = caskGeo.toNonIndexed(); caskGeo.dispose(); caskGeo = flat;
    const q = flat.attributes.position; const col = new Float32Array(q.count * 3);
    for (let tri = 0; tri < q.count; tri += 3) {
      let ang = 0; for (let k = 0; k < 3; k++) ang += Math.atan2(q.getX(tri + k), q.getZ(tri + k)) / 3; // (never straddles the lathe's own seam: a triangle's corners differ by one column)
      const a3 = [0, 1, 2].map((k) => Math.atan2(q.getX(tri + k), q.getZ(tri + k)));
      if (Math.max(...a3) - Math.min(...a3) > Math.PI) ang = a3.map((v) => (v < 0 ? v + 2 * Math.PI : v)).reduce((m, v) => m + v / 3, 0);
      const stave = ((Math.floor(((ang + 2 * Math.PI) % (2 * Math.PI)) / (2 * Math.PI / STAVES)) % STAVES) + STAVES) % STAVES;
      for (let k = 0; k < 3; k++) { const rr = Math.hypot(q.getX(tri + k), q.getZ(tri + k)); const y = q.getY(tri + k); const seam = rr < bilgeR((y + H / 2) / H) * 0.995; const v = TONE[stave] * (seam ? 0.22 : 1); col[(tri + k) * 3] = v; col[(tri + k) * 3 + 1] = v; col[(tri + k) * 3 + 2] = v; }
    }
    flat.setAttribute('color', new THREE.BufferAttribute(col, 3)); }
  const HOOP_W = 0.075; const HOOP_PROUD = 0.014;
  // where the hoops go round, from the cask's middle (metres along its axis): a quarter hoop and a chime hoop at each end
  const HOOP_AT = [-0.37, -0.2, 0.2, 0.37];
  // how each cask lies: its quartering off broadside (radians; 0 is square across the throwing line) and the lift of its head end
  const LIE = [{ q: (12 * Math.PI) / 180, tilt: (4 * Math.PI) / 180 }, { q: (-25 * Math.PI) / 180, tilt: (5 * Math.PI) / 180 }, { q: (35 * Math.PI) / 180, tilt: TILT }];
  const body = new THREE.InstancedMesh(caskGeo, woodMat, 3);
  const heads = new THREE.InstancedMesh(new THREE.CircleGeometry(R * 0.9, 16).rotateX(-Math.PI / 2).translate(0, H / 2 - 0.012, 0), headMat, 6);
  const hoops = new THREE.InstancedMesh(new THREE.CylinderGeometry(1, 1, HOOP_W, 20, 1, true), hoopMat, 18);
  const rings = new THREE.InstancedMesh(new THREE.RingGeometry(0.5, 0.66, 20).rotateX(-Math.PI / 2), ringMat, 3);
  heads.geometry.setAttribute('iLift', new THREE.InstancedBufferAttribute(new Float32Array([1, 1, 1, 1, FAR_LIFT, FAR_LIFT]), 1));
  hoops.geometry.setAttribute('iLift', new THREE.InstancedBufferAttribute(new Float32Array(Array.from({ length: 18 }, (_, k) => (k === 16 || k === 17 ? HEAD_LIFT * (FAR_LIFT - 1) : 0))), 1));
  // The dock round: the casks are left out of the frame when they are not in it (they were always drawn: 2,472 triangles in every
  // view of the dock, the deck's among them). Their instances move, so the sphere is given, not measured: it holds all three
  // casks wherever they bob and drift, and their foam rings.
  const caskSphere = new THREE.Sphere(new THREE.Vector3(PLACES.contestMark.x, SEA_Y + 0.2, PLACES.contestMark.z - 12), 6.5);
  for (const m of [body, heads, hoops, rings]) { m.frustumCulled = true; m.boundingSphere = caskSphere; m.name = 'dock:barrels'; parent.add(m); }
  const o = new THREE.Object3D(); const part = new THREE.Object3D(); const mtx = new THREE.Matrix4();
  o.rotation.order = 'YXZ';
  const cfgOf = (cfg) => cfg;
  let t = 0;
  let farHead = { x: 0, y: 0, z: 0 };
  // The contest feedback round (the owner, 2026-11-30): a struck cask jolts - it dips and rocks back over about half a
  // second (JOLT: metres of dip at the start, the ring's rate and how fast it dies). Seen only; the hit test is the logic's.
  const JOLT = { dip: 0.05, hz: 3.2, decay: 6 };
  const jolt = [-1, -1, -1]; // seconds since each cask was struck, or -1
  function poseBarrels(cfg, at) {
    for (let i = 0; i < 3; i++) {
      // the logic's own bob and drift (0.08 m every 2.4 s, 0, 0.3 and 0.6 m each way over 6 s), at the logic's own clock: the
      // contest feedback round - these were posed at this file's own clock, which runs on the title, through pauses and
      // before the run, so a drifting cask was drawn up to its whole drift (1.2 m on the far cask) from where the hit test held it
      const b = barrelAt(i, at, cfg);
      const lie = LIE[i]; const yaw = Math.sign(lie.q || 1) * (Math.PI / 2 - Math.abs(lie.q));
      const jt = jolt[i]; const dip = jt >= 0 ? JOLT.dip * Math.exp(-JOLT.decay * jt) * Math.cos(2 * Math.PI * JOLT.hz * jt) : 0;
      o.position.set(b.x, 0.14 + b.y - dip, b.z);
      o.rotation.set(Math.PI / 2 - lie.tilt, yaw, 0); // on its side: the axis level but for the tilt, turned off the throwing line; the head end is the one nearer the mark
      o.scale.set(1, 1, 1); o.updateMatrixWorld(true);
      body.setMatrixAt(i, o.matrixWorld); heads.setMatrixAt(i * 2, o.matrixWorld);
      part.rotation.set(Math.PI, 0, 0); part.position.set(0, 0, 0); part.scale.set(1, 1, 1); part.updateMatrix(); // the other head, at the far end
      heads.setMatrixAt(i * 2 + 1, mtx.multiplyMatrices(o.matrixWorld, part.matrix));
      part.rotation.set(0, 0, 0);
      for (const [j, dy] of HOOP_AT.entries()) {
        const r = bilgeR((dy + H / 2) / H) + HOOP_PROUD;
        part.position.set(0, dy, 0); part.scale.set(r, 1, r); part.updateMatrix();
        hoops.setMatrixAt(i * 6 + j, mtx.multiplyMatrices(o.matrixWorld, part.matrix));
      }
      // the chimes: a slim pale band round each head's rim
      for (const [j, s] of [-1, 1].entries()) {
        part.position.set(0, s * (H / 2 - 0.012), 0); part.scale.set(R * 0.914, 0.32, R * 0.914); part.updateMatrix();
        hoops.setMatrixAt(i * 6 + 4 + j, mtx.multiplyMatrices(o.matrixWorld, part.matrix));
      }
      part.scale.set(1, 1, 1);
      part.position.set(0, 0, 0);
      if (i === 2) { // the far barrel's head centre, for the contrast read
        const ax = new THREE.Vector3(0, H / 2, 0);
        ax.applyMatrix4(o.matrixWorld); farHead = { x: ax.x, y: ax.y, z: ax.z };
      }
      o.position.set(b.x, SEA_Y + 0.005, b.z); o.rotation.set(0, 0, 0); o.scale.set(1 + 0.06 * Math.sin(t * 2.2 + i), 1, 1 + 0.06 * Math.sin(t * 2.2 + i)); o.updateMatrix();
      rings.setMatrixAt(i, o.matrix);
    }
    for (const m of [body, heads, hoops, rings]) m.instanceMatrix.needsUpdate = true;
  }
  // ---- spray and splash cards, and the wake ring on the stage (R12) -----------------------------------
  // One instanced mesh of plate-paper cards at half strength: the first `nBurst` (24 desktop, 10 phone) are the
  // scare's spray, the rest one splash at a time (a barrel hit throws a taller jet; a landing in water, a short one).
  // Each card stands in the air and falls (g 4.5 m/s^2, up speeds 1.6 to 3.0 m/s) and shrinks away as it lands.
  const nBurst = tier.sprayCards || 10; const nSplash = desktop ? 8 : 4;
  const cardMat = new THREE.MeshBasicMaterial({ color: PLATE_PAPER, transparent: true, opacity: 0.5, depthWrite: false, side: THREE.DoubleSide });
  // sea-3 wave 2 (R9): each card is cut to a droplet, a round belly under a drawn-out point, not an ellipse. It is the
  // same height (1.2 of the card's size) and narrower, so it covers less of the screen than the ellipse did. The burst's
  // timing, counts and half strength are unchanged.
  const drop = (() => {
    const N = desktop ? 14 : 10; const pos = [0, -0.12, 0]; const idx = [];
    for (let k = 0; k < N; k++) { const a = (k / N) * Math.PI * 2; pos.push(0.4 * Math.sin(a) * Math.sin(a / 2), 0.6 * Math.cos(a), 0); idx.push(0, 1 + k, 1 + ((k + 1) % N)); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    return g;
  })();
  const cards = new THREE.InstancedMesh(drop, cardMat, nBurst + nSplash);
  cards.frustumCulled = false; cards.name = 'dock:spray'; parent.add(cards);
  const plans = Array.from({ length: nBurst + nSplash }, (_, i) => sprayCard(i));
  const zero = new THREE.Matrix4().makeScale(0, 0, 0);
  for (let i = 0; i < nBurst + nSplash; i++) cards.setMatrixAt(i, zero);
  // the wake ring where the burst is inside the stage (its floor is the visible water there; the shader ring shows in the open harbour)
  const SEG = 96; const wakeGeo = new THREE.BufferGeometry();
  const wakePos = new Float32Array(SEG * 6 * 3); wakeGeo.setAttribute('position', new THREE.BufferAttribute(wakePos, 3));
  const wakeMat = new THREE.MeshBasicMaterial({ color: PLATE_PAPER, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide });
  const wakeMesh = new THREE.Mesh(wakeGeo, wakeMat); wakeMesh.frustumCulled = false; wakeMesh.visible = false; wakeMesh.name = 'dock:wake'; parent.add(wakeMesh);
  const inStage = () => false; // the dock round: the landing under the pier is planking over the water, so the ring is the sea's own everywhere (the shader's) and none is drawn on the landing
  function drawRing(cx, cz, r, a) {
    const y = UNDER_PIER.floor + 0.03; const w = SCARE.ringWidth * 0.5;
    let live = 0;
    for (let i = 0; i < SEG; i++) {
      const a0 = (i / SEG) * Math.PI * 2; const a1 = ((i + 1) / SEG) * Math.PI * 2;
      const q = [[r - w, a0], [r + w, a0], [r + w, a1], [r - w, a0], [r + w, a1], [r - w, a1]].map(([rr, aa]) => [cx + Math.sin(aa) * rr, cz + Math.cos(aa) * rr]);
      const ok = q.every(([x, z]) => inStage(x, z));
      if (ok) live++;
      for (let k = 0; k < 6; k++) { const o = (i * 6 + k) * 3; wakePos[o] = ok ? q[k][0] : cx; wakePos[o + 1] = y; wakePos[o + 2] = ok ? q[k][1] : cz; }
    }
    wakeGeo.attributes.position.needsUpdate = true;
    wakeMat.opacity = a * 0.5; wakeMesh.visible = live > 0 && a > 0;
  }
  let splash = null; let lastStand = null; let splashT = 0; let lastNed = null;
  const so = new THREE.Object3D();
  let cfgRef = null;
  function update(sim, dt, harbourZ, scare) {
    t += Math.max(0, dt || 0);
    uniforms.uTime.value = t;
    uniforms.uHarbourZ.value = harbourZ || 0;
    if (sim && sim.cfg) cfgRef = sim.cfg;
    for (let i = 0; i < 3; i++) if (jolt[i] >= 0) { jolt[i] += Math.max(0, dt || 0); if (jolt[i] > 1) jolt[i] = -1; }
    if (cfgRef) poseBarrels(cfgOf(cfgRef), sim && sim.waves && Number.isFinite(sim.time) ? sim.time : t);
    const pl = sim && sim.player; const px = pl ? pl.x : 0; const pz = pl ? pl.z : 0;
    // sea-3 log-nautilus: the reveal on the water (nautilus.js state, dockart.js revealWater), and the first nBurst cards: bubbles
    // through the hint and the going, water sheeting off its flanks through the rise and the hold's first seconds
    const on = scare && scare.on && scare.water; const W = on ? scare.water : null;
    uniforms.uRing.value.set(0, 0, 0, 0);
    if (on) {
      const cx = scare.x + scare.nx * (W.slide || 0); const cz = scare.z + scare.nz * (W.slide || 0);
      uniforms.uRevA.value.set(cx, cz, scare.nx, scare.nz);
      uniforms.uRevB.value.set(Math.max(0, scare.hl - scare.hb), scare.hb, W.shade, W.bulge);
      uniforms.uRevC.value.set(W.ringR, W.ringA, W.ringGap, W.foam);
      const shown = scare.active && Number.isFinite(scare.axisY); const sl = scare.slide || 0;
      uniforms.uWlA.value.set(scare.x + scare.nx * sl, scare.z + scare.nz * sl, shown ? scare.axisY - SEA_Y : -99, Math.tan(scare.pitch || 0));
      uniforms.uWlB.value.set(shown ? 0.85 : 0, scare.scale || 1, 0, 0);
    } else { uniforms.uRevB.value.set(0, 0, 0, 0); uniforms.uRevC.value.set(0, 0, 0, 0); uniforms.uWlB.value.set(0, 1, 0, 0); }
    wakeMesh.visible = false;
    const sx = -(on ? scare.nz : 0); const sz = on ? scare.nx : 0; // across the body
    const baseY = SEA_Y; const big = on ? 0.5 + 0.5 * (scare.scale || 1) : 1; // the cards are drawn to the creature's scale
    for (let i = 0; i < nBurst; i++) {
      const c = plans[i]; let shown = false;
      if (on) {
        const T = scare.T || 0; const ph = scare.phase; const per = 0.7 + 0.5 * ((c.born / 0.45) % 1); const age = (T + c.born * 3.1) % per; const f = age / per;
        const cx = scare.x + scare.nx * ((ph === 'hint' ? W.slide : scare.slide) || 0); const cz = scare.z + scare.nz * ((ph === 'hint' ? W.slide : scare.slide) || 0);
        if (ph === 'hint' || ph === 'sink' || (ph === 'done' && scare.tail < 1.5)) { // bubbles breaking the surface over it
          const u = c.u * scare.hl * 0.8; const v = c.lat * scare.hb * (ph === 'hint' ? 1.0 : 2.0);
          const x = cx + scare.nx * u + sx * v; const z = cz + scare.nz * u + sz * v; const k = Math.sin(Math.PI * f) * (ph === 'hint' ? W.shade : 1);
          so.position.set(x, baseY + 0.05 + 0.22 * Math.sin(Math.PI * f), z); so.scale.setScalar(c.size * big * (ph === 'hint' ? 0.55 : 0.8) * k); shown = k > 0.02;
          so.rotation.set(0, Math.atan2(px - x, pz - z), 0);
        } else if (ph === 'rise' || (ph === 'hold' && T < 3)) { // water sheeting off its flanks and back as it lifts, falling to the sea
          const fade = ph === 'hold' ? Math.max(0, 1 - T / 3) : Math.min(1, T / 0.8);
          const u = c.u * scare.hl * 0.92; const side = i % 2 ? 1 : -1; const v = side * scare.hb * (0.75 + 0.2 * Math.abs(c.lat));
          const top = Math.max(baseY + 0.2, scare.backY - 0.35 * scare.scale); const drop = 0.5 * 9 * (age * 1.1) * (age * 1.1);
          const y = top - drop; const x = cx + scare.nx * u + sx * (v + side * 0.6 * age); const z = cz + scare.nz * u + sz * (v + side * 0.6 * age);
          if (y > baseY) { so.position.set(x, y, z); so.scale.setScalar(c.size * big * 1.2 * fade * Math.min(1, (y - baseY) / 0.3 + 0.2)); so.rotation.set(0, Math.atan2(px - x, pz - z), 0); shown = fade > 0.02; }
        }
      }
      if (!shown) { cards.setMatrixAt(i, zero); continue; }
      so.updateMatrix(); cards.setMatrixAt(i, so.matrix);
    }
    // splashes: a new standing iron in water (or on a barrel) starts one
    const h = sim && sim.waves && sim.waves.harpoon; const st = h && h.stands;
    if (st && st !== lastStand && !h.haul && (st.target === 'ground' || st.target === 'barrel' || st.target === 'boat') && st.y < SEA_Y + 0.6) {
      splash = { x: st.x, z: st.z, y: Math.max(SEA_Y, st.y), jet: st.target === 'barrel' ? 1.5 : 1 }; splashT = 0;
      if (st.target === 'barrel' && st.index >= 0 && st.index < 3) jolt[st.index] = 0;
    }
    if (st !== lastStand) lastStand = st || null;
    // (the contest feedback round) Ned's throw lands as the warden's does: a jet and a jolt in the cask, or a splash in the sea
    const ned = sim && sim.waves && sim.waves.nedIron;
    if (ned && ned !== lastNed && cfgRef && ned.round >= 0 && ned.round < 3) {
      const b = barrelAt(ned.round, sim.time || 0, cfgRef); const o = ned.hit ? NED_IRON.hit : NED_IRON.miss;
      splash = { x: b.x + o.dx, z: b.z + o.dz, y: SEA_Y, jet: ned.hit ? 1.5 : 1 }; splashT = 0;
      if (ned.hit) jolt[ned.round] = 0;
    }
    lastNed = ned || null;
    if (splash) splashT += Math.max(0, dt || 0);
    for (let j = 0; j < nSplash; j++) {
      const c = plans[nBurst + j]; const age = splashT; const q = splash ? sprayAt({ ...c, born: c.born * 0.2, vy: c.vy * 0.55 * splash.jet }, age, 0.4) : null;
      if (!q) { cards.setMatrixAt(nBurst + j, zero); continue; }
      const x = splash.x + c.u * 0.25 + c.vlat * 0.3 * age; const z = splash.z + c.lat * 0.25;
      so.position.set(x, splash.y + 0.4 + q.dy, z); so.rotation.set(0, Math.atan2(px - x, pz - z), 0); so.scale.setScalar(c.size * 0.7 * q.k); so.updateMatrix();
      cards.setMatrixAt(nBurst + j, so.matrix);
    }
    if (splash && splashT > 1.6) splash = null;
    cards.instanceMatrix.needsUpdate = true;
  }

  return {
    group: water, update,
    setReducedFlash() { /* the swell is slow and has no flash */ },
    setHarbour(dz) { uniforms.uHarbourZ.value = dz; },
    probe: () => ({ seaY: water.position.y, farX: farHead.x, farY: farHead.y, farZ: farHead.z, headR: R, markZ: PLACES.contestMark.z, swellT: t,
      // the fix round: how the casks lie (degrees off broadside), and the hoops' and staves' sizes for the pass's width read
      caskQuarter0: LIE[0].q * 180 / Math.PI, caskQuarter1: LIE[1].q * 180 / Math.PI, caskQuarter2: LIE[2].q * 180 / Math.PI, caskHoops: HOOP_AT.length, caskHoopW: HOOP_W, caskStaveW: (2 * Math.PI * R) / STAVES, caskSeamW: (2 * Math.PI * R) / STAVES / 2, caskFarLift: FAR_LIFT, caskLaneClear: LANE.clear }),
    dispose() { cards.geometry.dispose(); cardMat.dispose(); wakeGeo.dispose(); wakeMat.dispose(); geo.dispose(); mat.dispose(); if (mask) mask.dispose(); for (const m of [body, heads, hoops, rings]) { m.geometry.dispose(); m.material.dispose(); } },
  };
}
