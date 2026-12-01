// The speech bubble over the werewolf's face in the cutaway film (docs/werewolf-run/design.md
// section 5). DOM, not a sprite: #hud is aria-hidden and hidden during a film, so this element is a
// sibling of it on <body>, made and styled from script (game/index.html is pinned). Its opacity is
// the film's own bubbleAt(scene.t), so a paused film holds it and a skip (scene null) removes it at
// once. No CSS transition, no controls, no focus.
import { bubbleAt, CUTAWAY } from '../logic/cutaway.js';

const clamp = (k, a, b) => Math.max(a, Math.min(b, k));
const EDGE = 8; // px kept clear of the screen's right edge
const CH = 0.5; // an average glyph's width as a fraction of the font size, for the box estimate

/**
 * Where the bubble sits at a W x H viewport, in px. The face point is the centre of the screen.
 * font: clamp(21, 0.056 H, 30), stepped down 1 px at a time to an 18 px floor, then the left edge
 * comes in (never under W/2 + 0.30 H), until the right edge fits in W - 8. maxRight is the estimated
 * right edge: left + the widest line + padding + outline.
 */
export function bubbleLayout(vw, vh) {
  const cols = CUTAWAY.bubble.cols;
  let widest = 0; let cur = 0; // the widest line of the greedy wrap at `cols` (the browser wraps the real one)
  for (const w of CUTAWAY.bubble.text.split(/\s+/)) {
    if (cur && cur + 1 + w.length > cols) { widest = Math.max(widest, cur); cur = w.length; } else cur = cur ? cur + 1 + w.length : w.length;
  }
  widest = Math.max(widest, cur);
  const boxW = (font) => widest * font * CH + 28 + 4; // padding 14 + 14, outline 2 + 2
  let font = clamp(0.056 * vh, 21, 30);
  let left = vw / 2 + 0.42 * vh;
  const room = vw - EDGE;
  while (left + boxW(font) > room && font > 18) font = Math.max(18, font - 1);
  if (left + boxW(font) > room) left = Math.max(vw / 2 + 0.30 * vh, room - boxW(font));
  const bottom = vh / 2 + 0.04 * vh;
  return {
    font, left, bottom, maxRight: left + boxW(font),
    tail: { tipX: vw / 2 + 0.36 * vh, tipY: vh / 2 + 0.17 * vh, baseX0: left + 10, baseX1: left + 10 + 0.07 * vh },
  };
}

const SVGNS = 'http://www.w3.org/2000/svg';

export function createFilmBubble(doc = document) {
  const el = doc.createElement('div');
  el.setAttribute('id', 'filmsay');
  el.setAttribute('role', 'status');
  el.setAttribute('aria-live', 'polite');
  const said = doc.createElement('span');
  said.className = 'said';
  said.textContent = '';
  el.appendChild(said);
  const svg = doc.createElementNS ? doc.createElementNS(SVGNS, 'svg') : doc.createElement('svg');
  svg.setAttribute('aria-hidden', 'true');
  const poly = doc.createElementNS ? doc.createElementNS(SVGNS, 'polygon') : doc.createElement('polygon');
  poly.setAttribute('fill', 'rgba(11, 26, 29, 0.86)');
  poly.setAttribute('stroke', 'var(--chalk)');
  poly.setAttribute('stroke-width', '2');
  poly.setAttribute('stroke-linejoin', 'round');
  svg.appendChild(poly);
  el.appendChild(svg);
  const s = el.style;
  s.position = 'fixed';
  s.zIndex = '45'; // above the canvas and #fade (auto), below #rotate (50) and #fatal (60)
  s.pointerEvents = 'none';
  s.display = 'none';
  s.opacity = '0';
  s.boxSizing = 'content-box'; // max-width is the text's own 14ch: the padding and outline sit outside it, so the line breaks as designed
  s.maxWidth = '14ch';
  s.padding = '10px 14px';
  s.borderRadius = '14px';
  s.border = '2px solid var(--chalk)';
  s.background = 'rgba(11, 26, 29, 0.86)';
  s.color = 'var(--chalk)';
  s.fontFamily = 'var(--hand)';
  s.fontStyle = 'italic';
  s.lineHeight = '1.3';
  svg.style.position = 'absolute';
  svg.style.overflow = 'visible';
  svg.style.pointerEvents = 'none';
  doc.body.appendChild(el);

  let shown = false;
  let key = '';

  function place(vw, vh) {
    const k = `${vw}x${vh}`;
    if (k === key) return;
    key = k;
    const L = bubbleLayout(vw, vh);
    s.fontSize = `${L.font}px`;
    s.left = `${L.left}px`;
    s.bottom = `${vh - L.bottom}px`;
    // the tail, in the svg's own space with its origin at the bubble's lower-left corner (the box's bottom edge is y 0)
    const x0 = L.tail.baseX0 - L.left; const x1 = L.tail.baseX1 - L.left;
    const tx = L.tail.tipX - L.left; const ty = L.tail.tipY - L.bottom;
    svg.style.left = '0px'; svg.style.top = '100%'; svg.style.width = '1px'; svg.style.height = '1px';
    poly.setAttribute('points', `${x0},-1 ${tx},${ty} ${x1},-1`);
  }

  return {
    el,
    update(scene, vw, vh) {
      const a = scene && scene.kind === 'cutaway' ? bubbleAt(scene.t) : 0;
      if (a > 0) {
        if (!shown) { shown = true; place(vw, vh); said.textContent = CUTAWAY.bubble.text; s.display = 'block'; }
        else place(vw, vh);
        s.opacity = String(a);
      } else if (shown || s.display !== 'none') {
        shown = false;
        said.textContent = '';
        s.opacity = '0';
        s.display = 'none';
      }
    },
  };
}
