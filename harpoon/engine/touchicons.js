// The touch buttons' pictures (owner: a flintlock pistol for swap, a book for the log, a leaping figure for jump,
// a firing pistol for FIRE, a person for health, a hand for E, a foot for E on the Knight's Walk, spectacles for E
// at anything to read and a speech bubble for E at anyone to speak to). Inline SVG drawn in currentColor, static and trusted: nothing
// here is built from user text. Each is a 24-high picture; touchui.js sets one as a button's innerHTML.

const PISTOL = '<g fill="currentColor" transform="translate(.8 -.6)">'
  + '<rect x="8.5" y="6.2" width="14.6" height="2.4" rx=".4"/><path d="M21.2 5.2h2.6v4.4h-2.6l.5-1.1v-2.2z"/>' // a long barrel, the muzzle flared
  + '<path d="M6.5 8.6h4.2v2.4H7z"/>' // the lock
  + '<path d="M8.6 8.6c-.4-1.6-1.6-2.2-2.4-3.2l1.8-1.6c.6.9 1.9 1.4 2.5 3.4l.4 1.4z"/><path d="M5 4.4l1.8-1.7 1.3 1.2-1.8 1.7z"/>' // the cock, bold, with its flint
  + '<path d="M10.5 8.6h6.5l.6 1.6h-6.2l-1.1 1.3c-.4 2.3-.9 4.7-2 6.3l-.5 1.1c-.6.9-2 1-2.9.3-.8-.7-.8-1.7-.4-2.6l1.9-6.3c.1-.6-.2-1-.8-1.4l1.4-1.2z"/>' // stock and curved butt
  + '<circle cx="5" cy="19.2" r="1.9"/>' // the ball pommel
  + '<path d="M10.6 11.5q2.4 3.2 5-.2" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round"/>' // trigger guard
  + '</g>';

const svg = (w, body) => `<svg viewBox="0 0 ${w} 24" aria-hidden="true" focusable="false">${body}</svg>`;

// A bare right footprint for the use button on the Knight's Walk (the leap): the sole, then five toes
// in an arc over it, the big toe on the inside (left).
const FOOT = '<g fill="currentColor">'
  + '<path d="M10.1 9.2c2.9-.9 5.6.3 6 3.2.3 2.3-.7 3.8-1 5.8-.3 2.4-1.7 4-3.8 4-2 0-3.4-1.5-3.5-3.7-.1-1.9.6-3.2.4-4.9-.2-2-.3-3.8 1.9-4.4z"/>'
  + '<ellipse cx="9.3" cy="5.4" rx="1.9" ry="2.3"/><circle cx="12.6" cy="4.3" r="1.35"/><circle cx="15.1" cy="5" r="1.2"/>'
  + '<circle cx="17.1" cy="6.5" r="1.05"/><circle cx="18.4" cy="8.6" r=".95"/></g>';

// Round period spectacles for the use button at anything to be read (logic/touchmap.js useIcon 'read'):
// two round lenses, an arched bridge and short temples angled out from the outer hinges, in the hand's
// 2-wide round-capped stroke, with a thin glint on each lens.
const GLASSES = '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">'
  + '<circle cx="6.2" cy="13" r="4.4"/><circle cx="17.8" cy="13" r="4.4"/>' // the lenses
  + '<path d="M10.5 12.2q1.5-2 3 0"/>' // the bridge
  + '<path d="M2.4 10.8L.9 9M21.6 10.8L23.1 9"/></g>' // the temples, short stubs out from the hinges
  + '<path d="M4 11.6q.9-1.3 2.4-1.4M15.6 11.6q.9-1.3 2.4-1.4" fill="none" stroke="currentColor" stroke-width="1.2" stroke-linecap="round" opacity=".6"/>'; // the glints

// A speech bubble for the use button at anyone to be spoken to (logic/touchmap.js useIcon 'speech'): a rounded
// body with a short tail down at the lower left, outline only, in the hand's 2-wide round-capped stroke.
const SPEECH = '<path d="M6 4h12a3 3 0 0 1 3 3v6a3 3 0 0 1-3 3h-6.5L7 20v-4H6a3 3 0 0 1-3-3V7a3 3 0 0 1 3-3z" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>';

// The use button's pictures by the name logic/touchmap.js useIcon gives (touchui.js swaps E to one of them).
const HAND = '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" transform="translate(-.8 .4) rotate(-10 12 12)"><path d="M8.2 12V5.6a1.6 1.6 0 0 1 3.2 0V11"/><path d="M11.4 10.6V4.2a1.6 1.6 0 0 1 3.2 0v6.4"/><path d="M14.6 10.8V5.6a1.6 1.6 0 0 1 3.2 0V12"/><path d="M17.8 9.8a1.6 1.6 0 0 1 3.2 0V15c0 3.9-2.6 6.4-6.4 6.4h-1.3c-2 0-3.3-.8-4.5-2.2l-4.2-4.9a1.6 1.6 0 0 1 2.4-2.1L8.2 14V12"/></g>';

export const ICONS = Object.freeze({
  swap: svg(24, PISTOL),
  foot: svg(24, FOOT), // the use button's picture for the leap (logic/touchmap.js useIcon)
  fire: svg(32, `${PISTOL}<path d="M23.9 7.6l3-3.2.4 3 3.1-.9-2.2 2.4 2.2 2.4-3.1-.9-.4 3-3-3.2z" fill="currentColor"/>`),
  log: svg(24, '<g fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"><path d="M2 4.5c3.2-1.3 7-1.1 10 1.2 3-2.3 6.8-2.5 10-1.2v14.6c-3.2-1.3-7-1.1-10 1.2-3-2.3-6.8-2.5-10-1.2z"/><path d="M12 5.7v14.6"/></g>'),
  jump: svg(24, '<circle cx="12" cy="4" r="2.4" fill="currentColor"/><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M12 8.6v6"/><path d="M12 9.8L6.6 5.2M12 9.8l5.4-4.6"/><path d="M12 14.6L8 18.2l-1.6 3M12 14.6l4 3.6 1.6 3"/></g>'),
  e: svg(24, HAND), // the use button as built: a hand
  glasses: svg(24, GLASSES), // the use button's picture at anything to read (logic/touchmap.js useIcon)
  speech: svg(24, SPEECH), // the use button's picture at anyone to speak to (logic/touchmap.js useIcon)
  // the look zone's swiping-thumb hint (touchui.js): a hand pointing up, the fingertip on the glass (a touch ring)
  swipe: svg(24, '<circle cx="10" cy="3.4" r="2.6" fill="none" stroke="currentColor" stroke-width="1.2" opacity=".6"/><g fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M8.4 13.2V4.4a1.6 1.6 0 0 1 3.2 0v6.4"/><path d="M11.6 10.4a1.6 1.6 0 0 1 3.2 0v1"/><path d="M14.8 11a1.6 1.6 0 0 1 3.2 0v1"/><path d="M18 12a1.6 1.6 0 0 1 3.2 0v3c0 3.9-2.6 6.6-6.4 6.6h-1.3c-2 0-3.3-.8-4.5-2.2l-4.2-4.9a1.6 1.6 0 0 1 2.4-2.1l1.2 1.2"/></g>'),
  health: svg(24, '<g fill="currentColor"><circle cx="12" cy="6.2" r="3.6"/><path d="M4.8 20.5c0-4.2 3.2-7 7.2-7s7.2 2.8 7.2 7z"/></g>'),
});

// useIcon's name -> E's picture. A name not here is drawn as the hand (touchui.js).
export const USE_PICTURES = Object.freeze({ hand: ICONS.e, foot: ICONS.foot, glasses: ICONS.glasses, speech: ICONS.speech });
