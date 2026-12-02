// The touch overlay (layout C): builds the on-screen controls in `root` and drives controls.touch.
// Thin DOM glue only: the stick maths and which buttons show live in logic/touchmap.js.
import { visibleControls, stickFromPoint, swipedEnough, lookHintState, BOWL_BUTTONS } from '../logic/touchmap.js';
import { ICONS, USE_PICTURES } from './touchicons.js';

const HINT_FADE_MS = 400; // the hint's fade out after the first swipe (index.html .lookhint transition)

// [data-touch value, label]. The look zone comes first so every button sits above it.
const PARTS = [
  ['look', ''],
  ['stick', ''],
  ['fire', ''],
  ['jump', ''],
  ['e', ''],
  ['swap', ''], // the weapon cycle, the castle's hand lantern on it once taken
  ['pause', 'II'],
  ['log', ''],
  ['skip', 'SKIP'],
  ['carrot', ''], // the Rabbit's bowl: one picture button per choice, in E's row (logic/touchmap.js bowlButtons)
  ['garlic', ''],
  ['serve', ''],
];
const BOWL_VERB = Object.fromEntries(Object.entries(BOWL_BUTTONS).map(([verb, name]) => [name, verb]));
// The bowl's buttons: E's size and look, in E's row (#touch's own --ctx, --fire, --gap and safe-area sizes, index.html),
// the last shown in E's place and the others stepping left of it by --slot. Set here, so index.html (pinned) is untouched.
const BOWL_STYLE = 'right: calc(20px + var(--sar) + (var(--fire) - var(--ctx)) / 2 + var(--slot, 0) * (var(--ctx) + var(--gap)));'
  + ' bottom: calc(16px + var(--sab) + var(--fire) + 12px); width: var(--ctx); height: var(--ctx);'
  + ' border-style: dashed; border-color: #c9a25c; background: rgba(201, 162, 92, 0.2);';
const BOWL_PICTURE = 'width: 66%; height: 66%;';

// lookSwiped: the player has swiped to look before (main.js keeps it with the settings); hooks.lookSwiped() records the first swipe.
export function createTouchUi({ root, controls, hooks, lookSwiped = false }) {
  const touch = controls.touch;
  const html = document.documentElement;
  const els = {};
  const held = new Map(); // pointerId -> { el, x, y, release }
  const downOnOverlay = new Set(); // pointers that went down on a control and have not lifted yet
  let releasedAt = -Infinity; // when a finger that went down on a control last lifted (main.js's ghost-click guard)

  for (const [name, label] of PARTS) {
    const el = document.createElement('div');
    el.dataset.touch = name;
    if (label) el.textContent = label;
    if (ICONS[name]) { el.innerHTML = ICONS[name]; el.ariaLabel = name; } // a picture, not a word
    if (Object.hasOwn(BOWL_VERB, name)) {
      el.style.cssText = BOWL_STYLE;
      if (el.firstChild && el.firstChild.style) el.firstChild.style.cssText = BOWL_PICTURE;
    }
    if (name === 'stick') el.appendChild(document.createElement('i'));
    root.appendChild(el);
    els[name] = el;
  }
  // The swiping thumb over the look zone (logic/touchmap.js lookHintState): drawn, not touched (pointer-events: none).
  let swiped = !!lookSwiped; // once swiped, never shown again (main.js remembers it across sessions)
  let hint = null;
  let hintSeconds = 0; // seconds of play this game with the hint able to show
  if (!swiped) {
    hint = document.createElement('div');
    hint.className = 'lookhint';
    hint.setAttribute('aria-hidden', 'true');
    hint.innerHTML = `<i>${ICONS.swipe}</i>`;
    hint.hidden = true;
    els.look.after(hint); // over the look zone, under every button
  }
  let lookTravel = 0; // path length of the look-zone drag under way, px
  function markSwiped() {
    swiped = true;
    if (hooks.lookSwiped) hooks.lookSwiped();
    if (!hint) return;
    const h = hint;
    hint = null;
    h.classList.add('gone');
    setTimeout(() => h.remove(), HINT_FADE_MS + 50);
  }

  const knob = els.stick.firstChild;
  let eIcon = 'hand'; // the picture E carries now (ICONS.e, the hand, as built)
  els.e.dataset.icon = eIcon;
  let knobBy = null; // the pointer that owns the stick role: only it moves or recentres the knob

  function stickAt(id, e) {
    const r = els.stick.getBoundingClientRect();
    const radius = r.width / 2;
    const p = stickFromPoint(e.clientX, e.clientY, r.left + radius, r.top + r.height / 2, radius);
    touch.setStick(id, p.x, p.y); // touchinput keeps the stick role for its first finger
    if (knobBy !== null && knobBy !== id) return; // a second finger on the stick does not move the knob
    knobBy = id;
    const travel = radius - knob.offsetWidth / 2;
    knob.style.transform = `translate(${p.x * travel}px, ${p.y * travel}px)`;
  }

  // One control's pointer handling: down captures, move reports, up/cancel/lost capture release.
  function bind(el, { down, move, up }) {
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      const id = e.pointerId;
      if (held.has(id)) return;
      downOnOverlay.add(id);
      try { el.setPointerCapture(id); } catch { /* capture is best effort */ }
      held.set(id, { el, x: e.clientX, y: e.clientY, release: up });
      el.classList.add('on');
      if (down) down(id, e);
    });
    el.addEventListener('pointermove', (e) => {
      const h = held.get(e.pointerId);
      if (!h || h.el !== el) return;
      const dx = e.clientX - h.x;
      const dy = e.clientY - h.y;
      h.x = e.clientX;
      h.y = e.clientY;
      if (move) move(e.pointerId, dx, dy, e);
    });
    const end = (e) => release(e.pointerId, el);
    el.addEventListener('pointerup', end);
    el.addEventListener('pointercancel', end);
    el.addEventListener('lostpointercapture', end);
  }

  function release(id, el) {
    const h = held.get(id);
    if (!h || (el && h.el !== el)) return;
    held.delete(id);
    touch.cancel(id);
    if (h.release) h.release(id);
    if (![...held.values()].some((o) => o.el === h.el)) h.el.classList.remove('on');
  }

  const releaseAllOn = (el) => { for (const [id, h] of [...held]) if (h.el === el) release(id, el); };

  bind(els.stick, {
    down: stickAt,
    move: (id, dx, dy, e) => stickAt(id, e),
    up: (id) => { if (id !== knobBy) return; knobBy = null; knob.style.transform = ''; },
  });
  bind(els.fire, {
    down: (id) => touch.fireStart(id),
    move: (id, dx, dy) => touch.fireMove(id, dx, dy),
  });
  bind(els.look, {
    down: () => { lookTravel = 0; },
    move: (id, dx, dy) => {
      touch.lookMove(id, dx, dy);
      if (swiped) return;
      lookTravel += Math.hypot(dx, dy);
      if (swipedEnough(lookTravel)) markSwiped();
    },
  });
  bind(els.jump, { down: () => touch.press('jump') });
  bind(els.swap, { down: () => touch.press('swap') });
  bind(els.skip, { down: () => touch.press('skip') });
  bind(els.e, {
    down: () => { touch.press('interact'); hooks.holdE(true); },
    up: () => hooks.holdE(false),
  });
  for (const name of Object.keys(BOWL_VERB)) bind(els[name], { down: () => touch.press('interact', BOWL_VERB[name]) });
  bind(els.pause, { down: () => hooks.pause() });
  bind(els.log, { down: () => hooks.toggleLog() });

  // Touch mode: seeded from the primary pointer, then follows whichever pointer went down last.
  function setMode(on, report) {
    const changed = controls.setTouchMode(on);
    html.classList.toggle('touch', on);
    if (changed && report) hooks.modeChanged(on);
  }
  let coarse = false;
  try { coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches; } catch { coarse = false; }
  if (coarse) setMode(true, false);

  const onPointerDown = (e) => {
    downOnOverlay.delete(e.pointerId); // a new press (capture runs first): a control's own handler adds it back
    if (e.pointerType === 'touch') setMode(true, true);
    else if (e.pointerType === 'mouse') setMode(false, true);
  };
  const onContextMenu = (e) => {
    if (!html.classList.contains('touch')) return;
    const t = e.target;
    if (root.contains(t) || (t && t.tagName === 'CANVAS')) e.preventDefault();
  };
  // The lift is timed on the document: a control that hid as its press opened a card (pause, E) has
  // already let go of the finger, and the finger may lift anywhere.
  const onLift = (e) => { if (downOnOverlay.delete(e.pointerId)) releasedAt = performance.now(); };
  // iOS Safari ignores user-scalable=no: a pinch on a card would zoom the page, with no way back in play.
  const onGesture = (e) => { if (html.classList.contains('touch')) e.preventDefault(); };
  document.addEventListener('pointerdown', onPointerDown, true);
  document.addEventListener('contextmenu', onContextMenu, true);
  document.addEventListener('pointerup', onLift, true);
  document.addEventListener('pointercancel', onLift, true);
  document.addEventListener('gesturestart', onGesture, { capture: true, passive: false });

  function setContext(ctx) {
    root.dataset.state = ctx.state;
    const vis = visibleControls(ctx);
    const show = { ...vis, stick: vis.fire, look: vis.fire }; // the stick and look zone go with play
    for (const name of Object.keys(els)) {
      const off = !show[name];
      if (off && !els[name].hidden) releaseAllOn(els[name]); // a control that hides lets go of its finger
      els[name].hidden = off;
    }
    // The bowl's buttons fill E's row from E's own slot leftwards, the last shown in E's place (index.html --slot).
    const bowl = Object.keys(BOWL_VERB).filter((n) => show[n]);
    bowl.forEach((n, i) => els[n].style.setProperty('--slot', String(bowl.length - 1 - i)));
    // E's picture: whichever logic/touchmap.js useIcon names (a hand; a foot for the Knight's Walk leap; spectacles at
    // anything to read; a speech bubble at anyone to speak to), drawn from touchicons.js USE_PICTURES, a name it lacks as the hand; swapped only on a change
    const icon = Object.hasOwn(USE_PICTURES, ctx.useIcon) ? ctx.useIcon : 'hand';
    if (icon !== eIcon) {
      eIcon = icon;
      els.e.innerHTML = USE_PICTURES[icon];
      els.e.dataset.icon = icon;
    }
    // the hint: counts and shows only in play on touch with no cut scene (ctx.dt: this frame's seconds)
    if (hint) {
      const playing = show.look && !ctx.scene && html.classList.contains('touch');
      if (playing) hintSeconds += Math.max(0, ctx.dt || 0);
      const { visible, phase } = lookHintState({ playing, swiped, playSeconds: hintSeconds });
      if (phase === 'expired') hint.classList.add('gone'); // fades out; back at the next new game
      else if (hint.hidden === visible) hint.hidden = !visible;
    }
  }

  // A new game (a room from the title, Restart, Play again): the hint, unless swiped, starts over.
  function newGame() {
    hintSeconds = 0;
    if (!hint) return;
    hint.classList.remove('gone');
    hint.hidden = true; // shown again by setContext once play begins
  }

  function destroy() {
    document.removeEventListener('pointerdown', onPointerDown, true);
    document.removeEventListener('contextmenu', onContextMenu, true);
    document.removeEventListener('pointerup', onLift, true);
    document.removeEventListener('pointercancel', onLift, true);
    document.removeEventListener('gesturestart', onGesture, { capture: true });
    for (const id of [...held.keys()]) release(id);
    for (const el of Object.values(els)) el.remove();
    if (hint) hint.remove();
  }

  return { setContext, newGame, destroy, releasedAt: () => releasedAt };
}
