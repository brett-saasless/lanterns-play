import { PROMPTS, DOCK_PROMPTS } from './script.js';

export const TOUCH_PROMPTS = Object.freeze({ clock: Object.freeze({ set: 'Set time' }) });

export function interactPrompt(focus, touch) {
  if (!focus) return '';
  const verb = focus.kind === 'bowl' && !focus.ready ? 'speak' : focus.verb;
  const word = (touch && TOUCH_PROMPTS[focus.kind]?.[verb]) || PROMPTS[verb] || DOCK_PROMPTS[verb];
  if (!word) return '';
  // The Rabbit's bowl with two choices (trail.js bowlChoices): E the first, Q the second; on touch each
  // has its own picture button and the line names both.
  const second = focus.kind === 'bowl' && focus.ready && Array.isArray(focus.choices) && focus.choices.length > 1 ? PROMPTS[focus.choices[1]] : null;
  if (second) return touch ? `${word}  ·  ${second}` : `E  ${word}    Q  ${second}`;
  return touch ? word : `E  ${word}`;
}
