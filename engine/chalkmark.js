// quay-fixes R7 (the owner's pick a: "Draw the mark (chalk line or cleat)"): Ned's contest mark, drawn on the pier's planks
// where the logic's own mark stands (dockmap.js PLACES.contestMark), 1 m short of the end rail. A hand-chalked line across the
// planks, 2.4 m long and about 6 cm wide, uneven and broken where boots have crossed it, with a chalked broad arrow at its
// middle pointing to sea (-z). One quad lying a few millimetres over the planks, one generated texture, no solid: nothing to
// trip on and nothing to stay the arm. Chalk white under the dock's own fog, like everything on the pier.

import { PLACES } from '../logic/dockmap.js';

/** The mark's plan, pure (tests/quayfixes.test.js): its middle, its size on the planks and its height over them. */
export const CHALK_MARK = Object.freeze({
  x: PLACES.contestMark.x, z: PLACES.contestMark.z, y: 0.012, // on the planks (their tops at 0, cupped a few mm)
  length: 2.4, // across the pier (x)
  depth: 0.6, // the quad's run along the pier (z): the line and the arrow
  line: 0.06, // the chalk line's width
  px: 1024, // the texture's width in pixels (2.4 m: about 427 px a metre)
});

/** A small seeded random (the same marks every load). */
function rng(seed) {
  let s = seed >>> 0;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/** Draws the chalk into a canvas 2d context `g` of w by h pixels (the line across the middle, the broad arrow pointing up: to sea). */
export function paintChalk(g, w, h) {
  const r = rng(1851);
  const perM = w / CHALK_MARK.length;
  const lineW = CHALK_MARK.line * perM;
  const mid = h * 0.62; // the line a little aft of the quad's middle, so the arrow has room toward the sea
  g.clearRect(0, 0, w, h);
  g.lineCap = 'round';
  // the line: short hand strokes, wavering, broken where boots crossed it
  let x = 10;
  while (x < w - 10) {
    const len = 40 + r() * 90;
    const end = Math.min(w - 10, x + len);
    if (r() > 0.12) { // a scuffed gap now and then
      g.strokeStyle = `rgba(236, 232, 220, ${0.62 + r() * 0.3})`;
      g.lineWidth = lineW * (0.75 + r() * 0.45);
      g.beginPath();
      g.moveTo(x, mid + (r() - 0.5) * lineW * 0.6);
      g.quadraticCurveTo((x + end) / 2, mid + (r() - 0.5) * lineW * 0.9, end, mid + (r() - 0.5) * lineW * 0.6);
      g.stroke();
    }
    x = end + 4 + r() * 22;
  }
  // the broad arrow: a shaft up from the line and two barbs, chalked
  const cx = w / 2; const top = h * 0.1; const barb = h * 0.3;
  g.strokeStyle = 'rgba(236, 232, 220, 0.85)';
  g.lineWidth = lineW * 0.8;
  for (const [x0, y0, x1, y1] of [[cx, mid - lineW, cx, top], [cx, top, cx - barb * 0.75, top + barb], [cx, top, cx + barb * 0.75, top + barb]]) {
    g.beginPath(); g.moveTo(x0 + (r() - 0.5) * 3, y0); g.lineTo(x1 + (r() - 0.5) * 3, y1 + (r() - 0.5) * 3); g.stroke();
  }
  // chalk dust: a speckle of skips along the strokes
  g.globalCompositeOperation = 'destination-out';
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(0, 0, 0, ${0.3 + r() * 0.6})`;
    g.fillRect(r() * w, mid - lineW + r() * lineW * 2, 1 + r() * 3, 1 + r() * 2);
  }
  for (let i = 0; i < 300; i++) {
    g.fillStyle = `rgba(0, 0, 0, ${0.3 + r() * 0.5})`;
    g.fillRect(cx - barb + r() * barb * 2, top + r() * (mid - top), 1 + r() * 2, 1 + r() * 2);
  }
  g.globalCompositeOperation = 'source-over';
}

/** The mark as one mesh (named 'dock:boards-chalkmark', so it is hidden with the land's own meshes), or null without a canvas. */
export function buildChalkMark(THREE) {
  if (typeof document === 'undefined') return null;
  const M = CHALK_MARK;
  const c = document.createElement('canvas');
  c.width = M.px; c.height = Math.round((M.px * M.depth) / M.length);
  const g = c.getContext('2d');
  if (!g) return null;
  paintChalk(g, c.width, c.height);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  const mat = new THREE.MeshStandardMaterial({
    map: tex, color: 0xd8d4c8, roughness: 1, metalness: 0, transparent: true, depthWrite: false,
    polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2,
  });
  const geo = new THREE.PlaneGeometry(M.length, M.depth);
  const mesh = new THREE.Mesh(geo, mat);
  mesh.rotation.x = -Math.PI / 2; // lying on the planks; the texture's up (the arrow) points to -z, the sea
  mesh.position.set(M.x, M.y, M.z);
  mesh.name = 'dock:boards-chalkmark';
  mesh.receiveShadow = true;
  mesh.renderOrder = 1;
  return mesh;
}
