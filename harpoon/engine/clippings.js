// The clippings round (the owner, 2026-11-30: "the newspaper clippings are not visible, the user shoudl have a visula clue
// there is something to read"). The four newspaper clippings E reads (dockmap.js CLIPPINGS), drawn where the logic has them,
// from engine/clipplan.js's plan:
//   - clipping1 pasted on the Spouter-Inn's quay face between the door and the north window, among two older bills (the
//     poster wall), held by one tack;
//   - clipping2 tucked into the frame of a small woodcut ship print on the tavern's north wall, over the two tables there;
//   - clipping3 lying on the bar's top at its west end, under the spike's lantern;
//   - clipping4 tacked to the bar's panelled front at its east end, east of the lay tickets.
// Each is a cutting of 1840s-60s newsprint on one canvas atlas: torn, yellowed paper with a bold masthead and its rules,
// columns of grey type, and on two of them a woodcut block (a ship, a whale). One corner of each stands lifted.
// The cue (CUE in clipplan.js): the paper is the palest thing near it (lit by the room's own lamps, plus a constant wash of its
// own colour, 0.2); within 12 m and unread (from where each is first seen) its wash rises and falls once every 1.8 s (a sine, to 0.34 at the top: 0.2 + 0.14), eased in
// and out over 0.5 s, held steady at its middle under reduced flash. Read, it turns on its tack (on the bar, where it lies)
// through 10 to 28 degrees and falls to 0.5 of its colour over 0.6 s, and its cue is off at once.
// Draws: two, one material (the quay's sheet with its bills and tacks; the tavern's three with the print and its frame, which
// stand in the tavern's own group, so they are drawn only from inside). No light is made.

import * as THREE from 'three';
import { CLIP_PLAN, BILLS, PRINT, CUE, ATLAS, tileUV, sheetMesh, faceOf, createCues, stepCues } from './clipplan.js';

const TILE_W = 256; const TILE_H = 384;
const WHITE = 7;

// ---- the atlas -------------------------------------------------------------------------------------------------------

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }

/** A torn sheet's outline in its tile: each edge walked in short steps, jittered in and out (more on the torn edges). */
function tornPath(ctx, x0, y0, x1, y1, r, torn) {
  const pts = []; const step = 6;
  const edge = (ax, ay, bx, by, amp) => { const n = Math.max(2, Math.round(Math.hypot(bx - ax, by - ay) / step)); const nx = -(by - ay); const ny = bx - ax; const l = Math.hypot(nx, ny);
    for (let i = 0; i < n; i++) { const t = i / n; const j = (r() - 0.5) * 2 * amp + (r() < 0.12 ? amp * 1.5 : 0); pts.push([ax + (bx - ax) * t + (nx / l) * j, ay + (by - ay) * t + (ny / l) * j]); } };
  edge(x0, y0, x1, y0, torn[0]); edge(x1, y0, x1, y1, torn[1]); edge(x1, y1, x0, y1, torn[2]); edge(x0, y1, x0, y0, torn[3]);
  ctx.beginPath(); pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y))); ctx.closePath();
}

/** Columns of grey type: each line a run of word-shapes, ragged at its end, an indent at each paragraph. */
function typeLines(ctx, x0, y0, x1, y1, r, { lead = 8.5, ink = 'rgba(70,62,52,0.78)', weight = 2.4 } = {}) {
  ctx.fillStyle = ink;
  for (let y = y0; y < y1 - lead * 0.5; y += lead) {
    const para = r() < 0.12; let x = x0 + (para ? 9 : 0); const end = r() < 0.15 ? x0 + (x1 - x0) * (0.4 + r() * 0.4) : x1;
    while (x < end - 4) { const w = Math.min(end - x, 4 + r() * 16); ctx.fillRect(x, y, w, weight); x += w + 2.5 + r() * 1.5; }
  }
}

/** A woodcut block: a dark-framed picture of a ship under sail or a sounding whale, cut in black with hatched sea and sky. */
function woodcut(ctx, x0, y0, w, h, kind, r) {
  ctx.fillStyle = '#efe4c4'; ctx.fillRect(x0, y0, w, h);
  ctx.strokeStyle = '#211a14'; ctx.lineWidth = 2; ctx.strokeRect(x0 + 1, y0 + 1, w - 2, h - 2);
  ctx.save(); ctx.beginPath(); ctx.rect(x0 + 2, y0 + 2, w - 4, h - 4); ctx.clip();
  ctx.lineWidth = 1.1; ctx.strokeStyle = 'rgba(33,26,20,0.75)';
  const sea = y0 + h * 0.66;
  for (let y = y0 + 5; y < sea - 6; y += 5) { ctx.beginPath(); ctx.moveTo(x0, y); ctx.lineTo(x0 + w, y); ctx.stroke(); } // the sky, hatched
  for (let y = sea; y < y0 + h; y += 3.2) { ctx.beginPath(); for (let x = x0; x <= x0 + w; x += 6) ctx.lineTo(x, y + Math.sin(x * 0.35 + y) * 1.4); ctx.stroke(); } // the sea, in close waves
  ctx.fillStyle = '#1a140f';
  if (kind === 'ship') {
    const cx = x0 + w * 0.5; const base = sea + 2;
    ctx.beginPath(); ctx.moveTo(cx - w * 0.3, base - 8); ctx.lineTo(cx + w * 0.32, base - 8); ctx.lineTo(cx + w * 0.24, base + 2); ctx.lineTo(cx - w * 0.24, base + 2); ctx.closePath(); ctx.fill(); // the hull
    for (const [mx, mh] of [[-0.16, 0.5], [0.02, 0.58], [0.18, 0.46]]) { ctx.fillRect(cx + w * mx - 1, base - 8 - h * mh, 2, h * mh); // three masts
      for (let k = 0; k < 3; k++) { const sy = base - 10 - h * mh + k * h * mh * 0.3; const sw = w * (0.1 - k * 0.01) + w * 0.03 * k; ctx.fillStyle = k % 2 ? '#3a2f25' : '#e9dcbc'; ctx.fillRect(cx + w * mx - sw / 2, sy + 2, sw, h * mh * 0.24); ctx.strokeStyle = '#1a140f'; ctx.lineWidth = 1; ctx.strokeRect(cx + w * mx - sw / 2, sy + 2, sw, h * mh * 0.24); ctx.fillStyle = '#1a140f'; } }
  } else {
    const cx = x0 + w * 0.45; const cy = sea - 2; // a sperm whale sounding: the square head up, the flukes trailing
    ctx.beginPath(); ctx.moveTo(cx - w * 0.36, cy + 4); ctx.quadraticCurveTo(cx - w * 0.38, cy - h * 0.28, cx - w * 0.1, cy - h * 0.26); ctx.lineTo(cx + w * 0.2, cy - h * 0.12); ctx.quadraticCurveTo(cx + w * 0.3, cy - 2, cx + w * 0.36, cy + 2); ctx.lineTo(cx - w * 0.36, cy + 6); ctx.closePath(); ctx.fill();
    ctx.beginPath(); ctx.moveTo(cx + w * 0.34, cy + 2); ctx.lineTo(cx + w * 0.47, cy - h * 0.2); ctx.lineTo(cx + w * 0.42, cy - 2); ctx.lineTo(cx + w * 0.5, cy - h * 0.12); ctx.lineTo(cx + w * 0.38, cy + 4); ctx.fill(); // the flukes
    ctx.strokeStyle = '#1a140f'; ctx.lineWidth = 1.4; for (let k = 0; k < 4; k++) { ctx.beginPath(); ctx.moveTo(cx - w * 0.33 + k * 2, cy - h * 0.24); ctx.lineTo(cx - w * 0.36 + k * 6 - 8, cy - h * 0.42 - r() * 6); ctx.stroke(); } // the spout
    ctx.fillStyle = '#e9dcbc'; ctx.fillRect(cx - w * 0.27, cy - h * 0.17, 3, 3); // the eye
  }
  ctx.restore();
}

const MASTHEADS = ["WHALEMEN'S SHIPPING LIST", 'NEW-BEDFORD MERCURY', 'NANTUCKET INQUIRER', 'THE FRIEND.'];

/** One clipping's tile: yellowed and toned paper, foxing, a bold masthead between rules, a dateline, columns of type, perhaps a woodcut. */
function paintClipping(ctx, ox, oy, i, picture) {
  const r = rng(101 + i * 17); const W = TILE_W; const H = TILE_H; const m = 8;
  ctx.save(); ctx.translate(ox, oy);
  tornPath(ctx, m, m, W - m, H - m, r, [i % 2 ? 4 : 1.2, 4, i % 2 ? 1.2 : 4.5, 1.5]);
  ctx.save(); ctx.clip();
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.15, W / 2, H / 2, H * 0.62); g.addColorStop(0, '#f1e6c6'); g.addColorStop(0.75, '#e4d3a6'); g.addColorStop(1, '#c9b07a');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  for (let k = 0; k < 26; k++) { ctx.fillStyle = `rgba(150,105,50,${0.05 + r() * 0.12})`; ctx.beginPath(); ctx.arc(m + r() * (W - 2 * m), m + r() * (H - 2 * m), 1 + r() * 4, 0, Math.PI * 2); ctx.fill(); } // foxing
  const L = 18; const R = W - 18; let y = 22;
  ctx.fillStyle = '#17110c'; ctx.fillRect(L, y, R - L, 2); y += 5;
  ctx.font = 'bold 25px Georgia, "Times New Roman", serif'; ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  const t = MASTHEADS[i % MASTHEADS.length]; const tw = ctx.measureText(t).width; ctx.save(); ctx.translate(W / 2, y); ctx.scale(Math.min(1, (R - L) / tw), 1.25); ctx.fillText(t, 0, 0); ctx.restore();
  y += 36; ctx.fillRect(L, y, R - L, 2); ctx.fillRect(L, y + 4, R - L, 1); y += 8;
  typeLines(ctx, L, y, R, y + 6, r, { lead: 6, weight: 1.6 }); y += 12; // the dateline
  ctx.fillRect(L, y, R - L, 1); y += 6;
  if (picture) { woodcut(ctx, L + 6, y, R - L - 12, 96, picture, r); y += 104; }
  const mid = (L + R) / 2;
  ctx.fillStyle = '#17110c'; ctx.fillRect(L + 14, y, mid - L - 30, 5); ctx.fillRect(mid + 12, y, R - mid - 40, 5); y += 11; // a bold head over each column
  typeLines(ctx, L, y, mid - 4, H - 16, r); typeLines(ctx, mid + 4, y, R, H - 16, r);
  ctx.fillStyle = 'rgba(40,32,24,0.55)'; ctx.fillRect(mid - 0.5, y - 12, 1, H - y); // the column rule
  ctx.restore(); ctx.restore();
}

/** An older bill on the poster wall: weathered, a bold head in two sizes between rules, a ship cut on the sailing bill, then type. */
function paintBill(ctx, ox, oy, i) {
  const r = rng(301 + i); const W = TILE_W; const H = TILE_H; const m = 6;
  ctx.save(); ctx.translate(ox, oy);
  tornPath(ctx, m, m, W - m, H - m, r, [2, 2, 5, 2]); ctx.save(); ctx.clip();
  ctx.fillStyle = i ? '#b9b6a4' : '#c8b48a'; ctx.fillRect(0, 0, W, H); // faded: a buff bill and a blue-grey one, both darker than the clippings
  for (let k = 0; k < 40; k++) { ctx.fillStyle = `rgba(60,45,30,${0.04 + r() * 0.1})`; ctx.fillRect(r() * W, r() * H, 2 + r() * 20, 1 + r() * 3); } // weather streaks
  ctx.fillStyle = 'rgba(30,24,18,0.8)'; ctx.fillRect(16, 16, W - 32, 3); ctx.fillRect(16, H - 19, W - 32, 3);
  ctx.textAlign = 'center'; ctx.textBaseline = 'top';
  ctx.font = 'bold 40px Georgia, serif'; ctx.fillText(i ? 'NOTICE' : 'FOR SEA', W / 2, 30);
  ctx.font = 'bold 22px Georgia, serif'; ctx.fillText(i ? 'TO WHALEMEN' : 'THE FAST SHIP', W / 2, 78);
  if (!i) woodcut(ctx, 40, 112, W - 80, 90, 'ship', r);
  typeLines(ctx, 26, i ? 118 : 216, W - 26, H - 30, r, { lead: 10, weight: 3, ink: 'rgba(40,32,24,0.7)' });
  ctx.restore(); ctx.restore();
}

/** The ship print in its frame: a woodcut on a plain mount. */
function paintPrint(ctx, ox, oy) {
  const r = rng(77); ctx.save(); ctx.translate(ox, oy);
  ctx.fillStyle = '#ddd0ae'; ctx.fillRect(0, 0, TILE_W, TILE_H);
  woodcut(ctx, 22, 40, TILE_W - 44, TILE_H - 110, 'ship', r);
  typeLines(ctx, 60, TILE_H - 52, TILE_W - 60, TILE_H - 36, r, { lead: 7, weight: 2 });
  ctx.restore();
}

function paintAtlas(phone) {
  const c = document.createElement('canvas'); c.width = TILE_W * ATLAS.cols; c.height = TILE_H * ATLAS.rows;
  const ctx = c.getContext('2d'); ctx.clearRect(0, 0, c.width, c.height);
  const origin = (i) => [(i % ATLAS.cols) * TILE_W, Math.floor(i / ATLAS.cols) * TILE_H];
  CLIP_PLAN.forEach((p, i) => paintClipping(ctx, ...origin(p.tile), i, p.picture));
  paintBill(ctx, ...origin(4), 0); paintBill(ctx, ...origin(5), 1); paintPrint(ctx, ...origin(6));
  ctx.fillStyle = '#ffffff'; ctx.fillRect(...origin(WHITE), TILE_W, TILE_H);
  let out = c;
  if (phone) { const h = document.createElement('canvas'); h.width = c.width / 2; h.height = c.height / 2; h.getContext('2d').drawImage(c, 0, 0, h.width, h.height); out = h; }
  const tex = new THREE.CanvasTexture(out); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4; tex.flipY = true;
  return tex;
}

// ---- geometry ------------------------------------------------------------------------------------------------------

/** A growing mesh: position, readPos, normal, uv, colour, who (0 to 3 a clipping, 4 anything else), index. */
function builder() {
  const b = { pos: [], readPos: [], nor: [], uv: [], col: [], who: [], idx: [] };
  b.sheet = (p, who, su, sv, hex = 0xffffff) => { const s = sheetMesh(p, su, sv); const base = b.pos.length / 3; const c = new THREE.Color(hex);
    b.pos.push(...s.pos); b.readPos.push(...s.readPos); b.nor.push(...s.nor); b.uv.push(...s.uv);
    for (let i = 0; i < s.pos.length / 3; i++) { b.col.push(c.r, c.g, c.b); b.who.push(who); }
    for (const q of s.idx) b.idx.push(base + q); };
  /** A box from a centre `c` along the axes u, v, n (half sizes hu, hv, hn), plain colour (the atlas's white tile). */
  b.box = (c, u, v, n, hu, hv, hn, hex) => { const g = new THREE.BoxGeometry(2 * hu, 2 * hv, 2 * hn); const m = new THREE.Matrix4().makeBasis(new THREE.Vector3(...u), new THREE.Vector3(...v), new THREE.Vector3(...n)).setPosition(...c); g.applyMatrix4(m);
    const base = b.pos.length / 3; const P = g.attributes.position; const N = g.attributes.normal; const col = new THREE.Color(hex); const [u0, v0, u1, v1] = tileUV(WHITE);
    for (let i = 0; i < P.count; i++) { b.pos.push(P.getX(i), P.getY(i), P.getZ(i)); b.readPos.push(P.getX(i), P.getY(i), P.getZ(i)); b.nor.push(N.getX(i), N.getY(i), N.getZ(i)); b.uv.push((u0 + u1) / 2, (v0 + v1) / 2); b.col.push(col.r, col.g, col.b); b.who.push(4); }
    for (const q of g.index.array) b.idx.push(base + q); g.dispose(); };
  b.geometry = () => { const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3)); g.setAttribute('aReadPos', new THREE.Float32BufferAttribute(b.readPos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(b.nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
    g.setAttribute('color', new THREE.Float32BufferAttribute(b.col, 3)); g.setAttribute('aWho', new THREE.Float32BufferAttribute(b.who, 1));
    g.setIndex(b.idx); g.computeBoundingSphere(); return g; };
  return b;
}

const TACK = 0x2a241e; const FRAME = 0x7a5530; // a varnished maple moulding, lighter than the brick it hangs on
/** A tack's head on sheet p at its own (lu, lv). */
function tack(b, p, lu, lv) { const n = faceOf(p); const c = [0, 1, 2].map((k) => p.c[k] + p.u[k] * lu + p.v[k] * lv + n[k] * 0.004); b.box(c, p.u, p.v, n, 0.006, 0.006, 0.003, TACK); }

// ---- the build -----------------------------------------------------------------------------------------------------

/**
 * Builds the clippings: the quay's sheet into `parent` (the dock's group, which the harbour's node then takes), the tavern's
 * three into `room` (the tavern's own group, drawn only from inside; `parent` if there is none). Returns
 * { group, update(sim, dt, zone), probe(), setReducedFlash(v), dispose() }.
 */
export function buildClippings(parent, room, tier) {
  const phone = !!tier && tier.name === 'phone';
  const su = phone ? 4 : 6; const sv = phone ? 6 : 8;
  const group = new THREE.Group(); group.name = 'dock:clippings';
  const map = paintAtlas(phone);
  const U = { uCue: { value: [0, 0, 0, 0, 0] }, uRead: { value: [0, 0, 0, 0, 0] }, uPulse: { value: 0.5 }, uWash: { value: CUE.wash }, uAmp: { value: CUE.amp }, uDim: { value: CUE.dim } };
  const mat = new THREE.MeshStandardMaterial({ map, vertexColors: true, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.92, metalness: 0 });
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = 'attribute vec3 aReadPos;\nattribute float aWho;\nuniform float uCue[5];\nuniform float uRead[5];\nvarying float vCue;\nvarying float vRead;\n' + sh.vertexShader
      .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n  int cw = int(aWho + 0.5); vRead = uRead[cw]; vCue = uCue[cw];')
      .replace('#include <begin_vertex>', 'vec3 transformed = mix(position, aReadPos, vRead);');
    sh.fragmentShader = 'uniform float uPulse;\nuniform float uWash;\nuniform float uAmp;\nuniform float uDim;\nvarying float vCue;\nvarying float vRead;\n' + sh.fragmentShader
      .replace('#include <map_fragment>', '#include <map_fragment>\n  diffuseColor.rgb *= mix(1.0, uDim, vRead);')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n  totalEmissiveRadiance += diffuseColor.rgb * (uWash + uAmp * vCue * uPulse);');
  };
  mat.customProgramCacheKey = () => 'dock-clippings';

  const quay = builder(); const inn = builder();
  // the poster wall: two older bills, each on two tacks, then the clipping pasted over the lower bill's corner, on one tack
  for (const bl of BILLS) { const p = { c: bl.c, u: [0, 0, -1], v: [0, 1, 0], w: bl.w, h: bl.h, tile: bl.tile, corner: [-1, -1], lift: 0.012, pivot: [0, 0], turnDeg: 0 }; quay.sheet(p, 4, 3, 4, 0xa49c8c); for (const s of [-1, 1]) tack(quay, p, s * (bl.w / 2 - 0.03), bl.h / 2 - 0.03); }
  // the print on the north wall: its paper, then its frame's four rails
  { const P = PRINT; const p = { c: [P.c[0], P.c[1], P.c[2] + 0.005], u: [1, 0, 0], v: [0, 1, 0], w: P.w - 2 * P.rail, h: P.h - 2 * P.rail, tile: P.tile, corner: [1, 1], lift: 0, pivot: [0, 0], turnDeg: 0 }; inn.sheet(p, 4, 1, 1, 0xd0c6b0);
    const n = [0, 0, 1]; const z = P.c[2] + P.depth / 2;
    for (const s of [-1, 1]) { inn.box([P.c[0], P.c[1] + s * (P.h / 2 - P.rail / 2), z], [1, 0, 0], [0, 1, 0], n, P.w / 2, P.rail / 2, P.depth / 2, FRAME); inn.box([P.c[0] + s * (P.w / 2 - P.rail / 2), P.c[1], z], [1, 0, 0], [0, 1, 0], n, P.rail / 2, P.h / 2 - P.rail, P.depth / 2, FRAME); }
    inn.box([P.c[0], P.c[1] + P.h / 2 + 0.06, P.c[2] + 0.003], [1, 0, 0], [0, 1, 0], n, 0.004, 0.004, 0.004, TACK); // the nail it hangs on
  }
  CLIP_PLAN.forEach((p, i) => {
    const b = p.zone === 'quay' ? quay : inn;
    b.sheet(p, i, su, sv);
    if (p.mount === 'poster' || p.mount === 'barFront') tack(b, p, p.pivot[0], p.pivot[1]); // its one tack, where it turns when read
  });
  const quayMesh = new THREE.Mesh(quay.geometry(), mat); quayMesh.name = 'dock:clippings-quay'; quayMesh.castShadow = false; group.add(quayMesh);
  const innMesh = new THREE.Mesh(inn.geometry(), mat); innMesh.name = 'dock:clippings-tavern'; innMesh.castShadow = false;
  (room || group).add(innMesh);
  parent.add(group);

  const cues = createCues(); let reduced = false; let zoneNow = '';
  const tris = (m) => m.geometry.index.count / 3;
  function update(sim, dt, zone) {
    zoneNow = zone || zoneNow;
    quayMesh.visible = zoneNow === 'quay' || zoneNow === 'tavern'; // from the deck, the pier and below, nothing of it is drawn
    if (!room) innMesh.visible = zoneNow === 'tavern';
    stepCues(cues, sim, dt, reduced);
    for (let i = 0; i < 4; i++) { U.uCue.value[i] = cues.cue[i]; U.uRead.value[i] = cues.read[i]; }
    U.uPulse.value = cues.pulse;
  }
  function probe() {
    const out = { clipDraws: 2, clipTrisQuay: tris(quayMesh), clipTrisTavern: tris(innMesh), clipPulse: cues.pulse, clipPeriod: CUE.period, clipQuayShown: quayMesh.visible ? 1 : 0 };
    CLIP_PLAN.forEach((p, i) => { out[`clipCue${i + 1}`] = cues.cue[i]; out[`clipRead${i + 1}`] = cues.read[i]; out[`clipWash${i + 1}`] = CUE.wash + CUE.amp * cues.cue[i] * cues.pulse; });
    return out;
  }
  return {
    group, update, probe,
    setReducedFlash(v) { reduced = !!v; },
    dispose() { quayMesh.geometry.dispose(); innMesh.geometry.dispose(); mat.dispose(); map.dispose(); innMesh.removeFromParent(); group.removeFromParent(); },
  };
}
