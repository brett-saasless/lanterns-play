// Touch controls' pure maths: stick to move, finger travel to look, auto-reload and which buttons show.

export const STICK_DEAD = 0.12;
export const SPRINT_AT = 0.92;
export const TOUCH_LOOK_GAIN = 1.6;

// x right, y down, each in [-1, 1]. Forward is moveZ = -y. The dead zone is rescaled so
// the magnitude runs 0..1 across (STICK_DEAD, 1].
export function stickToMove(x, y) {
  const raw = Math.hypot(x, y);
  const m = Math.min(raw, 1);
  if (m < STICK_DEAD) return { moveX: 0, moveZ: 0, sprint: false };
  const scale = (m - STICK_DEAD) / (1 - STICK_DEAD) / raw;
  return { moveX: x * scale, moveZ: -y * scale, sprint: m >= SPRINT_AT };
}

export function lookPixels(dx, dy) {
  return { dx: dx * TOUCH_LOOK_GAIN, dy: dy * TOUCH_LOOK_GAIN };
}

export function needsAutoReload(w) {
  return w.mag === 0 && w.reserve > 0 && !w.reloading;
}

// ctx.film: a cut scene that is a film (the werewolf cutaway): nothing is played under it, so only
// SKIP stays on the screen (the stick and the look zone go with fire, so they hide too).
export function visibleControls(ctx) {
  const on = ctx.state === 'PLAYING' && !ctx.film;
  const bowl = on && ctx.hasUsePrompt && Array.isArray(ctx.bowl) ? ctx.bowl : [];
  return {
    fire: on,
    jump: on,
    e: on && !!ctx.hasUsePrompt && bowl.length === 0, // at the Rabbit's bowl its own picture buttons stand in for E
    carrot: bowl.includes('carrot'),
    garlic: bowl.includes('garlic'),
    serve: bowl.includes('serve'),
    swap: on && ctx.weaponCount > 1, // the castle's hand lantern is on this cycle once taken (no button of its own)
    pause: on,
    log: on && !!ctx.inLogRoom,
    skip: ctx.state === 'PLAYING' && !!ctx.sceneSkippable,
  };
}

// The Rabbit's bowl on touch (the owner, 2026-12-01: "on touch have a carrot icon and a garlic icon ... show a plate
// or serving set icon to serve the bowl"): one picture button per choice trail.js bowlChoices offers now, in a
// fixed left-to-right order (carrot, garlic, serve), each pressing E with its verb named. [] for any other focus
// (and for a bowl with nothing to do, whose prompt is the plain E's).
export const BOWL_BUTTONS = Object.freeze({ addCarrot: 'carrot', addGarlic: 'garlic', serve: 'serve' });
const BOWL_ORDER = ['carrot', 'garlic', 'serve'];

export function bowlButtons(focus) {
  if (!focus || focus.kind !== 'bowl' || !focus.ready || !Array.isArray(focus.choices)) return [];
  const names = focus.choices.filter((v) => Object.hasOwn(BOWL_BUTTONS, v)).map((v) => BOWL_BUTTONS[v]);
  return BOWL_ORDER.filter((n) => names.includes(n));
}

// The picture on the touch use button (E) for what E would act on (a focus from trail.js / keep.js
// / dock.js focusOf, or null), by its verb: a foot for the Knight's Walk leap, spectacles for anything to
// read (the owner, 2026-11-30: "the hand icon needs to change from a hand to eyglasses when you need to read
// something") - every focus whose E reads: the court's notes, cup note, hat card and menu, the castle's pike tags,
// garlic scratch, board plate and curtain note, the dock's clippings - a speech bubble for anyone to speak to (the owner, 2026-11-30: "when speaking to a character the
// button should change from a hand icon to a speech icon") - every talking focus is the verb 'speak': the court's
// Renfield, White Rabbit, hunter and plot gardeners, the castle's March Hare, the dock's Elijah, Ned, Peleg and the
// Chandler - and a hand for everything else. The
// prompt's words are not changed by it. The button itself shows only with a prompt (visibleControls e).
export const USE_ICONS = Object.freeze({ leap: 'foot', read: 'glasses', speak: 'speech' });

export function useIcon(focus) {
  const verb = focus && focus.verb;
  return (typeof verb === 'string' && Object.prototype.hasOwnProperty.call(USE_ICONS, verb) && USE_ICONS[verb]) || 'hand';
}

// Touch only: a click at `now` is the lifted finger's, not a tap, within `ms` of a card opening
// (`openedAt`) or of a finger leaving an on-screen control (`releasedAt`). WebKit aims that click
// where the finger lifts, which by then can be a card's button or backdrop.
export function isGhostClick(now, openedAt, releasedAt, ms) {
  return now - openedAt < ms || now - releasedAt < ms;
}

// The swiping-thumb hint over the look zone (the owner, 2026-11-19: "I like the thumb that swipes. It only shows
// once after the user does the swiping, it doesn't need to appear again"). A drag in the look zone whose path
// is LOOK_SWIPE_PX or longer is a real look-swipe: the hint goes for good (remembered across sessions).
// Unswiped, it gives up after LOOK_HINT_GIVE_UP_S seconds of play in one game and comes back at the next new game.
export const LOOK_SWIPE_PX = 24;
export const LOOK_HINT_GIVE_UP_S = 30;

export function swipedEnough(travelPx) {
  return Number.isFinite(travelPx) && travelPx >= LOOK_SWIPE_PX;
}

// playing: PLAYING with the touch overlay up and no cut scene; playSeconds: such seconds this game.
// phase: 'done' (swiped, never again), 'expired' (this game's time is up), 'held' (not playing now), 'showing'.
export function lookHintState({ playing, swiped, playSeconds }) {
  if (swiped) return { visible: false, phase: 'done' };
  if (!(playSeconds < LOOK_HINT_GIVE_UP_S)) return { visible: false, phase: 'expired' }; // NaN counts as expired
  if (!playing) return { visible: false, phase: 'held' };
  return { visible: true, phase: 'showing' };
}

// A thumb at (px, py) on a fixed stick centred at (cx, cy): its offset over the radius,
// clamped to the unit circle. x right, y down (the input stickToMove takes).
export function stickFromPoint(px, py, cx, cy, radius) {
  if (!(radius > 0)) return { x: 0, y: 0 };
  let x = (px - cx) / radius;
  let y = (py - cy) / radius;
  const m = Math.hypot(x, y);
  if (m > 1) { x /= m; y /= m; }
  return { x: x + 0, y: y + 0 }; // + 0 turns -0 into 0
}
