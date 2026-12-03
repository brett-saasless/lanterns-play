import { PROMPTS, DOCK_PROMPTS, DOCK_KNOT_NAMES, DOCK_LAY_NAMES, DOCK_FLASHES } from './script.js';
import { KNOTS, LAY_TICKETS } from './dockmap.js';

export const TOUCH_PROMPTS = Object.freeze({ clock: Object.freeze({ set: 'Set time' }) });

/**
 * quay-fixes R19 (the owner's pick: "Name the aimed item in the prompt (\"Take: Bowline\")"): the shown name of the item a
 * focus carries, or null: a knot's from DOCK_KNOT_NAMES, a lay ticket's from DOCK_LAY_NAMES ("300th lay"). A focus with no
 * name reads as it always did.
 */
function itemName(focus) {
  if (focus.kind === 'knot') {
    const i = KNOTS.indexOf(focus.name);
    return i >= 0 ? DOCK_KNOT_NAMES[i] : null;
  }
  if (focus.kind === 'lay') {
    const i = LAY_TICKETS.indexOf(focus.key);
    return i >= 0 ? `${DOCK_LAY_NAMES[i]} lay` : null;
  }
  return null;
}

export function interactPrompt(focus, touch) {
  if (!focus) return '';
  const verb = focus.kind === 'bowl' && !focus.ready ? 'speak' : focus.verb;
  const word = (touch && TOUCH_PROMPTS[focus.kind]?.[verb]) || PROMPTS[verb] || DOCK_PROMPTS[verb];
  if (!word) return '';
  // The Rabbit's bowl with two choices (trail.js bowlChoices): E the first, Q the second; on touch each
  // has its own picture button and the line names both.
  const second = focus.kind === 'bowl' && focus.ready && Array.isArray(focus.choices) && focus.choices.length > 1 ? PROMPTS[focus.choices[1]] : null;
  if (second) return touch ? `${word}  ·  ${second}` : `E  ${word}    Q  ${second}`;
  const name = itemName(focus);
  const said = name ? `${word}: ${name}` : word;
  return touch ? said : `E  ${said}`;
}

/**
 * quay-fixes R16 (the owner's pick: "Show \"A / D turn the collar\" (on touch, the stick) while the glass is up"): the line
 * the HUD holds in the notice line while the dock's glass is up and the coin not yet nailed, else ''. The HUD shows it
 * whenever no timed notice is up, so a hint's 4 s flash may take the line and it then returns.
 */
export function heldNotice(sim, touch) {
  const w = sim && sim.waves;
  if (!w || !sim.cfg || sim.cfg.encounter !== 'dock' || !w.glass || !w.glass.up || w.glass.nailed) return '';
  return touch ? DOCK_FLASHES.collarTouch : DOCK_FLASHES.collar;
}
