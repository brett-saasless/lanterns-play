// DOM HUD, overlays, banners, toasts and the settings form. Writes only what changed.

import { CONFIG } from '../logic/config.js';
import { hostilesLeft } from '../logic/sim.js';
import { specOf } from '../logic/weapon.js';
import { PLACES, CASTLE_PLACES, WALK_PLACE, NOTICES, DOCK_NOTICES, LABELS, DOCK_NOTICE_TEMPLATES, DOCK_FLASHES } from '../logic/script.js';
import { tallyOf } from '../logic/dock.js'; // quay-fixes R13: the tally plate
import { heldNotice } from '../logic/prompt.js'; // quay-fixes R16: the collar line
import { supperStare } from '../logic/hybrids.js'; // quay-fixes R3 (security A2): the snapshot's stare, as scalars
import { inTunnel } from '../logic/tunnelwalk.js';
import { COURT_CONFIG } from '../logic/courtconfig.js';
import { STAGES } from '../logic/keep.js';

const $ = (id) => document.getElementById(id);
/** Whether a speech plate is up (pages.js line(): #speech carries 'on' while someone speaks). */
export function speechUp() { const p = $('speech'); return !!(p && p.classList && p.classList.contains('on')); }
const HINTS = ['titlehint', 'pausehint', 'wonhint', 'losthint', 'cardhint'];

/**
 * Room copy, one table keyed by room: every label, prompt and card sentence that differs between
 * the yard, the cave and the Rose Court. The place names and card words of the court come from
 * logic/script.js by key; nothing of theirs is retyped here.
 */
const ROOM_COPY = {
  yard: {
    wave: 'Wave', ammo: 'Rivets', unit: 'rivets', dry: 'No rivets. Find a crate.', downed: 'Drones downed',
    reached: 'Surge reached', wonTitle: 'Yard secured', wonSub: 'All three surges held. The tide is turning.',
    lostSub: (st, n) => `The yard fell on surge ${st.waveReached} of ${n}.`,
    start: (ev) => ['Surge ' + ev.wave + ' of ' + ev.of, ev.wave === ev.of ? 'Last surge' : ''],
    cleared: ['Wave cleared. Restock.', 'Pads refilled'], quiet: 'Yard quiet',
  },
  cave: {
    wave: 'Chamber', ammo: 'Salt', unit: 'salt', dry: 'No salt. Find a cache.', downed: 'Creatures downed',
    reached: 'Chamber reached', wonTitle: 'Cave quiet', wonSub: 'The singing stopped.',
    lostSub: (st) => `The cave kept you in chamber ${st.waveReached}.`,
    start: (ev) => ['Chamber ' + ev.wave + ' of ' + ev.of, ev.wave === ev.of ? 'It has stopped singing.' : ''],
    cleared: ['Chamber cleared. The way opens.', ''], quiet: 'Cave quiet',
  },
  court: {
    wave: PLACES[0], ammo: 'Salt', unit: 'salt', dry: 'No salt. Find a cache.', downed: 'Figures downed',
    // The plate's label is read from sim.weapon.name every frame (R22); the halberd and the cup have no ammunition.
    // The castle's garlic (#9) is named by its approved notice word, 'Garlic'.
    // The castle's hand lantern shows its own label and a dash, as the garlic.
    ammoBy: { bore: 'Salt', crossbow: 'Stakes', halberd: LABELS.halberd, cup: LABELS.cup, garlic: NOTICES.garlic, lantern: LABELS.lantern, fist: 'Fist' },
    dryBy: { crossbow: '', halberd: '', cup: '', garlic: '', lantern: '', fist: '' }, drawing: 'Drawing',
    // The court's end card leads into the castle (main.js): there is no closing card, so no won words.
    reached: 'Place reached', wonTitle: '', wonSub: '',
    lostSub: (st, n, at) => `The warden wakes at ${PLACES[at] || PLACES[0]}.`,
    start: null, cleared: null, quiet: null,
  },
};
// The castle is the court's second half: the same plates and lines, its own place names. Its end
// is the after-the-dawn card and then the title, so it has no won words either.
ROOM_COPY.castle = {
  ...ROOM_COPY.court,
  wave: CASTLE_PLACES[0],
  lostSub: (st, n, at) => `The warden wakes at ${CASTLE_PLACES[at] || CASTLE_PLACES[0]}.`,
};
// sea-1-dock: no wave spawner either, so it inherits the court's null start/cleared/quiet - without
// this, ROOM_COPY[room] || ROOM_COPY.yard would fall back to the YARD's own banner text (found
// live via the smoke harness: "Surge 1 of undefined", ev.of read off a waves.count the dock has
// none of). REDUCED FIDELITY: no place-name plate wired yet (dockmap.js's own BANNER_OF/zoneAt),
// left for a fuller pass - render() below never reaches the court branch that would use one.
ROOM_COPY.dock = {
  ...ROOM_COPY.court, wave: 'Dock', wonTitle: '', wonSub: '',
  // art critique D1, D2, D3: the carbine is carried slung and cannot fire (Conflicts 2), and the
  // harpoon has no magazine either (dockconfig.js), so there is no ammunition word, no dry prompt
  // and no wave plate to show on the dock at all - render() below routes both weapons through the
  // noAmmo path and setRoom hides #wavebox outright.
  ammo: '', unit: '', dry: '',
};
/** Rooms that have a warden's log, a clue card, a prompt, a notice line and an item tray. */
export const hasLog = (room) => room === 'court' || room === 'castle';
const PLACE_NAMES = { court: PLACES, castle: CASTLE_PLACES };

/**
 * The diagnostics snapshot behind window.__lanternyard.sim: a fresh object built field by field
 * from scalars, never a live sim or any array or object reachable from it (security A5). `draw`
 * is the renderer's last-frame counts as two numbers. Nothing here can be written back.
 */
export function snapshotOf(sim, draw) {
  const { player: p, stats: st, weapon: w, waves } = sim;
  // sea-1-dock: the dock's waves has no index/queue/phase (no wave spawner) - its own progress
  // field is `stage` (0 to 4), the same concept under the shipped rooms' own name.
  const index = typeof waves.index === 'number' ? waves.index : typeof waves.stage === 'number' ? waves.stage : null;
  return {
    time: sim.time,
    status: sim.status,
    stage: index,
    player: { x: p.x, y: p.y, z: p.z, yaw: p.yaw, pitch: p.pitch, health: p.health },
    stats: { ...st },
    weapon: { mag: w.mag, reserve: w.reserve, reloading: w.reloading },
    waves: { index, count: typeof waves.count === 'number' ? waves.count : STAGES, queued: Array.isArray(waves.queue) ? waves.queue.length : 0, phase: waves.phase },
    scene: !!waves.scene,
    enemies: sim.enemies.map((e) => ({ type: e.type, hp: e.hp })),
    draw: { calls: draw ? draw.calls : 0, triangles: draw ? draw.triangles : 0 },
    ...quaySnapshot(sim, draw),
  };
}

/**
 * quay-fixes R2, R3 (security A2): what the smoke reads of the quay and the Rabbit's supper, every field a scalar copied
 * here, nothing reachable from the sim: the dock's tally plate (tallyOf's plain object, copied), the notice line's key and
 * clock, the Rabbit's stare as { id, x, y, z }, and his supper's state with the screams the engine has counted (security A4:
 * draw.screams, counted in main.js beside draw.calls, never in the sim).
 */
function quaySnapshot(sim, draw) {
  const w = sim.waves || {};
  const t = sim.cfg && sim.cfg.encounter === 'dock' ? tallyOf(w) : null;
  const e = sim.cfg && sim.cfg.encounter === 'trail' ? supperStare(sim) : null;
  const r = sim.cfg && sim.cfg.encounter === 'trail' ? sim.enemies.find((x) => x.type === 'rabbit' && !x.dead) : null;
  const n = w.notice;
  return {
    tally: t ? { kind: t.kind, round: t.round == null ? null : t.round, of: t.of == null ? null : t.of, ned: t.ned, you: t.you } : null,
    notice: n && typeof n === 'object' ? { key: typeof n.key === 'string' ? n.key : null, left: Number(n.left) || 0 } : null,
    stare: e ? { id: e.id, x: e.x, y: e.y, z: e.z } : null,
    supper: { state: r ? String(r.state) : null, meal: r && typeof r.meal === 'string' ? r.meal : null, stareT: r && Number.isFinite(r.stareT) ? r.stareT : null, screams: draw && Number.isFinite(draw.screams) ? draw.screams : 0 },
  };
}

/**
 * R22, the rule for which tool the viewmodel draws, pure so a test can drive it. held is the name
 * from sim.weapon ('carbine' for anything without a model of its own), drawn the tool up now,
 * swapLeft the seconds of a swap still playing, swapTo the tool a swap is raising. Returns
 * {apply, swapTo}: apply is the tool to seat at once (never during a swap), swapTo the target the
 * swap should now aim at. sim.weapon always wins over what a `swap` event said.
 */
export function drawnTool(held, drawn, swapLeft, swapTo) {
  if (!held) return { apply: null, swapTo: swapTo || null };
  if (swapLeft > 0) return { apply: null, swapTo: held !== drawn ? held : null };
  return { apply: held !== drawn ? held : null, swapTo: null };
}

/**
 * Whether the viewmodel shows anything in hand, pure so a test can drive it. On the dock, sim.waves.kit is 'slung' from
 * arrival until signing on (dock.js seatTitle, stowCarbine): it names the carbine on the warden's back, not the hand. The
 * contest iron (stage 0) and Queequeg's own (stage 1) are both put in hand while the kit is still 'slung', so the slung
 * kit empties the hand only while the weapon in hand is that slung carbine (the owner, 2026-11-30: "when you gain the
 * harppo, it shoudl show in your hand like other weapons"). The glass up empties it whatever is held (R6 item 2).
 */
export function handShown(sim, weapon) {
  const w = sim && sim.waves;
  if (!w) return true;
  if (w.glass && w.glass.up) return false;
  if (w.kit === 'slung') return !!(weapon && (weapon.name === 'harpoon' || weapon.name === 'fist')); // (fist: the bare hands show, the owner, 2026-11-30)
  return true;
}

/**
 * The knot board fix round (KB3a, H3a; the owner: "Raise the plate above the health panel, hide the prompt while someone is
 * speaking, and make sure three lines fit on the smaller phone"; and keep it clear of the held harpoon's head), and N3 (a
 * lit look for the dock's Knot, Lay and Log tags, clearly different from the unlit one). index.html is held byte-identical
 * (security A7, tests/dockart.test.js), so these rules are added after its own by createHud, as one <style> (text only,
 * never markup from data; the page's CSP limits scripts, not styles). They win over index.html's by coming later.
 *
 * The speech plate, the one every speaker on every level uses, sits at the left over the health plate and the tray (Knot,
 * Lay, Log on the dock, the court's items; both end 132 px up), never wider than the left half less its margins, so the
 * crosshair and the harpoon's head, right of the middle, stay clear. In a short window it is set closer (16 px on 21), so
 * three lines fit over the health plate at 667 by 320. On touch it sits low between the stick and jump, under the crosshair
 * (its sides are #touch's own sizes, restated, since the plate is not inside #touch). hud.js holds the prompt line back
 * while it is up (render below).
 *
 * The proof tags, the warden's checklist (pages.js proofClass, through rightness()): won and right is crossed off, a filled
 * glass plate with a tick before the word and the word struck through, with a soft glow; taken but wrong is amber with a
 * cross before the word and no strike (wrong never looks done); not yet taken is the word dimmed in a dashed outline. They
 * stay 24 px tall, so the tray's top stays 132 px up; in a short window they are set closer, so the tray keeps to its old width (the
 * quay's R27 shade patch lies just right of it at 667 by 320).
 *
 * Fix round 2 (F1a, the owner: "Cap the plate's height on touch so long lines never cover the crosshair or the harpoon (scroll
 * or split them), hold pickup messages back while a plate shows, and give long lines more time on screen"). On a phone the
 * plate's words are capped at PLATE_TOUCH_LINES lines of 21 px (pages.js splits a longer line into pages, each shown its share
 * of the line's time), so its top stays below the crosshair's lower tick and the held harpoon's head. While a plate is up the
 * pickup toast and the notice line are hidden at once (no 0.3 s fade over the plate) and their clocks wait (tick below), and
 * the swiping thumb, drawn over the look zone where the plate's first line sits, is hidden.
 */
export const PLATE_TOUCH_LINES = 3; // fix round 2 (F1a): the most lines the plate shows on a phone (pages.js splits a longer line into pages)
export const PLATE_CSS = `
#speech { left: 24px; bottom: 140px; transform: none; max-width: min(44ch, calc(50vw - 48px)); }
@media (max-height: 480px) {
  html:not(.touch) #speech { padding: 6px 14px; }
  html:not(.touch) #speech .said { font-size: 16px; line-height: 21px; }
  html:not(.touch) #speech .who { font-size: 10px; margin-bottom: 2px; }
  html.touch #speech { left: calc(24px + var(--sal) + clamp(110px, 38vh, 170px) + 8px); right: calc(20px + var(--sar) + clamp(110px, 40vh, 180px) + 14px + clamp(56px, 18vh, 80px) + 8px); bottom: calc(8px + var(--sab)); max-width: none; transform: none; }
  html.touch #speech .said { display: block; max-height: ${PLATE_TOUCH_LINES * 21}px; overflow: hidden; }
}
#hud:has(#speech.on) #toast, #hud:has(#speech.on) #notice-line { opacity: 0; transition: none; }
body:has(#speech.on) #touch > .lookhint { opacity: 0; transition: none; }
@media (max-height: 400px) {
  #tray:has(.proof) { padding: 4px 6px; gap: 3px; }
  #tray .slot.proof { font-size: 14px; padding: 0 4px; height: 22px; line-height: 20px; }
}
@media (max-height: 350px) {
  html.touch #speech { right: calc(20px + var(--sar) + 110px + 14px + clamp(56px, 18vh, 80px) + 8px); }
}
#tray .slot.proof { width: auto; height: 24px; padding: 0 7px; border-radius: 3px; line-height: 22px; box-sizing: border-box; }
#tray .slot.proof.ghost { background: transparent; color: var(--chalk); opacity: 0.45; border: 1px dashed var(--chalk); }
#tray .slot.proof.done { background: var(--glass); color: var(--bilge); opacity: 1; border: 1px solid var(--glass); font-weight: 700; box-shadow: 0 0 8px rgba(127, 214, 194, 0.6); text-decoration: line-through; text-decoration-thickness: 2px; }
#tray .slot.proof.done::before { content: "\\2713\\00a0"; display: inline-block; text-decoration: none; }
#tray .slot.proof.wrong { background: var(--amber); color: var(--bilge); opacity: 1; border: 1px solid var(--amber); font-weight: 700; box-shadow: 0 0 8px rgba(255, 179, 71, 0.55); text-decoration: none; }
#tray .slot.proof.wrong::before { content: "\\2717\\00a0"; display: inline-block; }
/* castle-fixes R6, R8 (G1a): on desktop the words are measured in their own serif, 44 of its characters, so the Hare's
   riddle stands on five lines; the plate stays inside the left half. Injected styles: they apply only while the page CSP
   keeps allowing inline <style> (no default-src or style-src in index.html); the castle pass reads .said's max-width. */
html:not(.touch) #speech { max-width: calc(50vw - 48px); }
html:not(.touch) #speech .said { display: block; max-width: 44ch; }
/* castle-fixes R7 (G1's fallback): on a phone at 667 by 320 the plate (96 px, its foot 8 px up) reaches 3 px over the
   prompt's place, so while a plate is up that place moves above it. The prompt is held empty under a plate (render below),
   so a player sees no change; injected, like the rules above. */
@media (max-height: 480px) {
  html.touch #hud:has(#speech.on) #prompt { top: auto; bottom: calc(112px + var(--sab)); }
}
/* quay-fixes R9, R5 (the owner's pick a; Conflicts 1: index.html is pinned, so the rules come here). Injected styles: they
   apply only while the page CSP keeps allowing inline <style> (no default-src or style-src in index.html); the dock pass
   measures the Deploy buttons' rectangle inside 844 by 390 with touch off, which is the proof they apply. At a short height
   without touch the title takes touch's two-column layout, Deploy buttons first: the name, words, controls and settings on
   the left, "Deploy to" and the room buttons at the top of the right column, the card no taller than the screen. */
@media (max-height: 480px) {
  html:not(.touch) #title .card { width: min(860px, calc(100vw - 16px)); max-height: calc(100% - 16px); box-sizing: border-box; overflow-y: auto; padding: 14px 24px;
    display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); column-gap: 24px; align-content: start; }
  html:not(.touch) #title h1 { grid-column: 1; grid-row: 1; font-size: 40px; margin: 0 0 8px; }
  html:not(.touch) #title .sub { grid-column: 1; grid-row: 2; font-size: 15px; margin: 0 0 8px; }
  html:not(.touch) #title .controls { grid-column: 1; grid-row: 3; font-size: 12px; gap: 0 16px; margin: 0 0 8px; }
  html:not(.touch) #title .controls dt { font-size: 11px; padding-top: 0; }
  html:not(.touch) #title .settings { grid-column: 1; grid-row: 4; gap: 4px 16px; margin: 0; }
  html:not(.touch) #title .deploylabel { grid-column: 2; grid-row: 1; align-self: start; margin: 4px 0 0; }
  html:not(.touch) #title .btns { grid-column: 2; grid-row: 1 / span 4; align-self: start; margin-top: 26px; display: grid; grid-template-columns: 1fr 1fr; gap: 8px; align-content: start; }
  html:not(.touch) #title .btns button { width: 100%; font-size: 14px; letter-spacing: 0.1em; padding: 0 16px; min-height: 40px; }
  html:not(.touch) #title .hint { grid-column: 1 / -1; grid-row: 5; font-size: 13px; margin: 6px 0 0; }
}
@media (max-height: 350px) {
  html:not(.touch) #title .btns { gap: 4px; }
  html:not(.touch) #title .btns button { min-height: 32px; }
}
/* quay-fixes R13: the contest's tally plate, in the wave plate's place (the dock hides the wave plate), one line, chalk on
   the ground with the two scores in glass; the lasting end line is the same plate with its left rule in amber. On touch it
   sits 8 px in inside the safe area, the health plate under it. Injected, like the rules above. */
#tally { position: absolute; top: 24px; left: 24px; display: none; white-space: nowrap; font-size: 16px; letter-spacing: 0.08em; color: var(--chalk); }
#tally.on { display: block; }
#tally.end { border-left-color: var(--amber); }
#tally .v { color: var(--glass); }
@media (max-height: 480px) {
  html.touch #tally { top: calc(8px + var(--sat)); left: calc(8px + var(--sal)); font-size: 12px; padding: 4px 10px; }
}
/* quay-fixes R19 (the owner's pick a): on a short screen without touch the speech plate moves to the top band, right of
   the tally plate's place, so the speaker's head (at the crosshair's height) stays clear. Injected, like the rules above. */
@media (max-height: 480px) {
  html:not(.touch) #speech { top: 8px; bottom: auto; left: 268px; max-width: min(44ch, calc(100vw - 268px - 8px)); }
}
/* quay-fixes R11: a plain hint written to the log pulses the touch log button: two beats of its own border, chalk to glass, over 4 s. */
@keyframes quaylogpulse { 0%, 100% { border-color: var(--chalk); } 50% { border-color: var(--glass); } }
#touch [data-touch=log].pulse { animation: quaylogpulse 2s ease-in-out 2; }
`;

/** Whether the page is in touch mode (the html element's class, as index.html's rules read it). */
function isTouch() {
  try { return !!(typeof document !== 'undefined' && document.documentElement && document.documentElement.classList.contains('touch')); } catch { return false; }
}

/** quay-fixes R13: the tally plate, made once in #hud (a stub DOM with no createElement or appendChild gets a dummy, as el.notice). */
function makeTally(hud) {
  const dummy = { classList: { add() {}, remove() {}, contains() { return false; } }, textContent: '' };
  try {
    const existing = typeof document !== 'undefined' && document.getElementById ? document.getElementById('tally') : null;
    if (existing) return existing;
    if (!hud || typeof document === 'undefined' || !document.createElement) return dummy;
    const node = document.createElement('div');
    if (!node || !node.classList) return dummy;
    node.id = 'tally'; node.className = 'plate label';
    if (node.setAttribute) node.setAttribute('aria-live', 'polite');
    hud.appendChild(node);
    return node;
  } catch { return dummy; }
}

/** Adds PLATE_CSS to the page once (a page with no head, as in the tests' stub, is left alone). */
export function installPlateStyle(doc = typeof document !== 'undefined' ? document : null) {
  try {
    if (!doc || !doc.head || doc.getElementById('plate-style')) return false;
    const st = doc.createElement('style'); st.id = 'plate-style'; st.textContent = PLATE_CSS; doc.head.appendChild(st);
    return true;
  } catch { return false; }
}

/**
 * lookKey (optional): the settings key the Look speed slider drives now ('sensitivity' for the
 * mouse, 'touchSensitivity' in touch mode); the slider writes and shows that one.
 */
export function createHud(settings, onSettingsChange, lookKey = () => 'sensitivity') {
  installPlateStyle();
  const el = {
    hud: $('hud'), wavenum: $('wavenum'), hostiles: $('hostiles'), wavelab: $('wavelab'), hostlab: $('hostlab'), ammolab: $('ammolab'), mute: $('mutebox'),
    hbar: $('hbar'), hnum: $('hnum'), mag: $('mag'), reserve: $('reserve'), pips: $('pips'),
    crosshair: $('crosshair'), hitmark: $('hitmark'), prompt: $('prompt'), banner: $('banner'), toast: $('toast'), wavebox: $('wavebox'),
    notice: $('notice-line') || { classList: { add() {}, remove() {} }, textContent: '' }, // the notice line (R10)
    dmg: $('dmg'), lowhp: $('lowhp'), dirarc: $('dirarc'), fade: $('fade'),
  };
  // quay-fixes R13 (Conflicts 1: index.html is pinned): the tally plate is made here, text set with textContent only (A5)
  el.tally = makeTally(el.hud);
  const screens = { title: $('title'), paused: $('paused'), won: $('won'), lost: $('lost') };
  const hostBox = el.hostiles.parentElement; // the hostile count's label, hidden in the court

  for (let i = 0; i < 10; i++) el.hbar.appendChild(document.createElement('i'));
  const last = {};
  const segs = [...el.hbar.children];
  let pips = [];
  let room = 'yard';
  let copy = ROOM_COPY.yard;

  function buildPips(n) {
    el.pips.replaceChildren();
    for (let i = 0; i < n; i++) el.pips.appendChild(document.createElement('i'));
    pips = [...el.pips.children];
  }

  /** Room copy and pip count; call after every resetSim. Clears the cached readouts. */
  function setRoom(cfg) {
    room = cfg.room;
    copy = ROOM_COPY[room] || ROOM_COPY.yard;
    const spawnerless = hasLog(room) || room === 'dock'; // sea-1-dock: no wave spawner either
    el.wavelab.textContent = copy.wave;
    el.hostlab.textContent = 'Hostiles';
    el.ammolab.textContent = copy.ammo;
    el.wavenum.style.display = spawnerless ? 'none' : ''; // the place plate never shows a count
    hostBox.style.display = spawnerless ? 'none' : '';
    // art critique D3: the wave plate (built for "Surge N of M") has nothing of its own to say on
    // the dock - the place banner already names the location - and it read exactly like a
    // tappable title button sitting over live gameplay. Hidden outright, not relabelled.
    if (el.wavebox) el.wavebox.style.display = room === 'dock' ? 'none' : '';
    buildPips(cfg.weapon.magazine);
    for (const k of Object.keys(last)) delete last[k];
  }

  // Settings form, rendered into the title and pause cards and kept in sync.
  const forms = [...document.querySelectorAll('[data-settings]')];
  forms.forEach((f, i) => {
    f.innerHTML = `
      <label class="label" for="sens${i}">Look speed</label>
      <input type="range" id="sens${i}" data-k="sensitivity" min="0.2" max="3" step="0.05">
      <label class="label" for="rf${i}">Reduced flash</label>
      <input type="checkbox" id="rf${i}" data-k="reducedFlash">
      <label class="label" for="mu${i}">Mute (M)</label>
      <input type="checkbox" id="mu${i}" data-k="muted">`;
    f.addEventListener('input', (e) => {
      const k = e.target.dataset.k === 'sensitivity' ? lookKey() : e.target.dataset.k;
      if (!k) return;
      const v = e.target.type === 'checkbox' ? e.target.checked : Number(e.target.value);
      onSettingsChange({ [k]: v });
    });
    // Keep keyboard focus off the form so Enter and Space reach the game.
    f.addEventListener('change', (e) => e.target.blur());
  });
  function syncSettings(s) {
    for (const f of forms) {
      f.querySelector('[data-k=sensitivity]').value = s[lookKey()];
      f.querySelector('[data-k=reducedFlash]').checked = s.reducedFlash;
      f.querySelector('[data-k=muted]').checked = s.muted;
    }
    el.mute.classList.toggle('on', s.muted);
    el.dmg.classList.toggle('reduced', s.reducedFlash);
  }
  syncSettings(settings);
  setRoom(CONFIG);

  const set = (key, node, text) => {
    if (last[key] !== text) { last[key] = text; node.textContent = text; }
  };
  let noticeOn = false; // kept outside `last`, which setRoom clears
  let heldOn = false; // quay-fixes R16: the collar line is on the notice line
  const timers = { hit: 0, fire: 0, dmg: 0, dmgPeak: 0, arc: 0, toast: 0, banner: 0, notice: 0 };

  /** interactText (optional): the interact prompt from pages.prompt(sim); it wins the prompt line. */
  function render(sim, dt, interactText = '') {
    const pl = sim.player;
    const w = sim.weapon;
    const court = hasLog(room);
    const spec = specOf(sim.cfg, w);
    if (court) {
      const names = PLACE_NAMES[room];
      const onWalk = room === 'castle' && inTunnel(pl.x, pl.z); // the walk from the Caterpillar's gate has its own name
      set('place', el.wavelab, onWalk ? WALK_PLACE : names[Math.min(sim.waves.index, names.length - 1)]);
      set('ammolab', el.ammolab, copy.ammoBy[w.name] || copy.ammo);
    } else if (room === 'dock') {
      // sea-1-dock: no wave count to show (REDUCED FIDELITY: no place-name plate wired yet
      // either, dockmap.js's own BANNER_OF/zoneAt, left for a fuller pass).
    } else {
      set('wave', el.wavenum, `${sim.waves.index + 1}/${sim.waves.count}`);
      set('ammolab', el.ammolab, spec.fist ? 'Fist' : copy.ammo); // the bare hands (config.js FIST): the plate names them
    }
    const boss = room === 'cave' && sim.waves.index === sim.waves.count - 1 && sim.waves.bossId != null
      ? sim.enemies.find((e) => e.id === sim.waves.bossId && !e.dead) : null;
    if (court || room === 'dock') {
      // no hostile count in this room: the plate names the place (sea-1-dock: no spawner either -
      // hostilesLeft assumes one, waves.js; found live via the smoke harness)
    } else if (boss) {
      set('hostlab', el.hostlab, 'Cantor');
      set('hostiles', el.hostiles, `${Math.max(1, Math.ceil((100 * boss.hp) / sim.cfg.cantor.hp))}%`);
    } else {
      set('hostlab', el.hostlab, 'Hostiles');
      set('hostiles', el.hostiles, String(hostilesLeft(sim)));
    }
    const hp = Math.ceil(pl.health);
    if (last.hp !== hp) {
      last.hp = hp;
      el.hnum.textContent = String(hp);
      const lit = Math.ceil(hp / 10);
      segs.forEach((s, i) => s.classList.toggle('off', i >= lit));
      el.hbar.classList.toggle('low', hp < 30);
      el.lowhp.classList.toggle('on', hp > 0 && hp < 30);
    }
    // R22: the label, the count and the pips are all read from sim.weapon here, every frame.
    // The halberd, the garlic and the lantern show a dash and no pips; the cup shows one pip, lit when full (waves.items.cup).
    // art critique D1: neither of the dock's two weapons has a magazine (the carbine is slung and
    // will not fire; the harpoon is thrown and hauled back, not reloaded) - both go through the
    // same no-ammunition path the court's melee weapons use, so there is never a numeric 0/0 to
    // misread as "out of ammo, go find some".
    const dock = room === 'dock';
    const noAmmo = (court && !!(spec.melee || spec.splash || spec.ward || spec.lamp)) || dock || !!spec.fist; // (the bare hands, every room: a dash)
    const isCup = noAmmo && !dock && w.name === 'cup';
    const cupFull = isCup && !!sim.waves.items && sim.waves.items.cup === 'full';
    const dockLabel = dock ? (spec.slung ? 'Slung' : w.name.charAt(0).toUpperCase() + w.name.slice(1)) : null;
    set('mag', el.mag, dock ? dockLabel : noAmmo ? (isCup ? '' : '\u2013') : String(w.mag));
    const emptyNow = noAmmo ? false : w.mag === 0;
    if (last.empty !== emptyNow) { last.empty = emptyNow; el.mag.classList.toggle('empty', emptyNow); }
    const total = isCup ? 1 : noAmmo ? 0 : spec.magazine;
    const lit = isCup ? (cupFull ? 1 : 0) : w.mag;
    const pipSig = `${total}:${lit}`;
    if (last.pips !== pipSig) {
      last.pips = pipSig;
      el.pips.style.display = total ? '' : 'none';
      if (total) {
        if (pips.length !== total) buildPips(total);
        pips.forEach((p, i) => p.classList.toggle('off', i >= lit));
      }
    }
    // Stakes: the count is fresh ones, with the worn ones beside it (they are loaded first).
    const worn = noAmmo ? 0 : w.worn || 0;
    const wornNow = !noAmmo && !!w.loadedWorn && w.mag > 0;
    if (last.worn !== wornNow) { last.worn = wornNow; el.mag.classList.toggle('worn', wornNow); }
    set('reserve', el.reserve, noAmmo ? '' : worn > 0 ? `/ ${w.reserve - worn} +${worn} worn` : `/ ${w.reserve}`);

    let prompt = '';
    if (noAmmo) prompt = ''; // art critique D2: no dry/empty prompt on the dock - neither weapon ever reloads
    else if (w.reloading) prompt = 'reload';
    else if (w.mag === 0 && w.reserve === 0) prompt = court ? (copy.dryBy[w.name] ?? copy.dry) : copy.dry;
    else if (w.mag === 0 && !spec.draw) prompt = 'Press R to reload';
    // the knot board fix round (KB3a, H3a; the owner: "hide the prompt while someone is speaking"): the prompt line waits under the plate, and comes back when it goes
    if (speechUp()) {
      set('prompt', el.prompt, '');
    } else if (interactText) {
      set('prompt', el.prompt, interactText);
    } else if (prompt === 'reload') {
      if (last.prompt !== 'reload') {
        last.prompt = 'reload';
        el.prompt.innerHTML = `${court && w.name === 'crossbow' ? copy.drawing : 'Reloading'}<span class="prog"></span>`;
      }
      const k = 1 - w.reloadLeft / spec.reloadTime;
      el.prompt.firstElementChild.style.width = `${Math.round(k * 100)}%`;
    } else {
      set('prompt', el.prompt, prompt);
    }

    // Timed effects
    timers.hit = Math.max(0, timers.hit - dt);
    if (timers.hit === 0) el.hitmark.classList.remove('on');
    timers.fire = Math.max(0, timers.fire - dt);
    el.crosshair.classList.toggle('fire', timers.fire > 0);
    timers.dmg = Math.max(0, timers.dmg - dt);
    el.dmg.style.opacity = timers.dmg > 0 ? String((timers.dmg / 0.15) * timers.dmgPeak) : '0';
    timers.arc = Math.max(0, timers.arc - dt);
    el.dirarc.style.opacity = String(Math.min(1, timers.arc / 0.4));
    if (timers.arc > 0 && last.arcFrom) {
      const a = Math.atan2(-(last.arcFrom.x - pl.x), -(last.arcFrom.z - pl.z));
      const rel = a - pl.yaw;
      el.dirarc.style.transform = `rotate(${(-rel * 180) / Math.PI}deg)`;
    }
    // Fix round 2 (F1a): a pickup's toast waits under a plate as the notice line does, and is shown its whole time after.
    if (!speechUp()) timers.toast = Math.max(0, timers.toast - dt);
    if (timers.toast === 0) el.toast.classList.remove('on');
    timers.banner = Math.max(0, timers.banner - dt);
    if (timers.banner === 0) el.banner.classList.remove('on');
    // The contest feedback round: while a speech plate is up the notice line is not shown (index.html: it would overlap the
    // plate), so its time waits too - Ned's challenge and "Fair throw" stand about 8 s, and the first throw's score, sent
    // under them, had run out unseen before they went. It is shown its whole time once the plate has gone.
    if (!speechUp()) timers.notice = Math.max(0, timers.notice - dt);
    if (timers.notice === 0 && noticeOn) { noticeOn = false; el.notice.classList.remove('on'); }
    // quay-fixes R16: the collar line holds the notice line while the glass is up, whenever no timed notice is up (a hint's
    // 4 s flash may take it; it then returns)
    const held = room === 'dock' ? heldNotice(sim, isTouch()) : '';
    if (!noticeOn && held) {
      if (!heldOn || el.notice.textContent !== held) el.notice.textContent = held;
      el.notice.classList.add('on'); heldOn = true;
    } else if (heldOn && (!held || noticeOn)) {
      heldOn = false;
      if (!noticeOn) el.notice.classList.remove('on');
    }
    renderTally(room === 'dock' ? tallyOf(sim.waves) : null);
  }

  /** quay-fixes R13: the tally plate from tallyOf, text only; rebuilt only when what it says changes. */
  function renderTally(t) {
    const sig = t ? `${t.kind}:${t.round}:${t.ned}:${t.you}` : '';
    if (last.tally === sig) return;
    last.tally = sig;
    const node = el.tally;
    if (!t) { node.classList.remove('on'); node.classList.remove('end'); return; }
    if (t.kind === 'end') {
      const line = DOCK_NOTICE_TEMPLATES.contestEnd(t.ned, t.you);
      if (node.replaceChildren) node.replaceChildren(line); else node.textContent = line; // a text node: never markup
      node.classList.add('end');
    } else {
      // "Round 2 of 3: Ned 1, You 0" (DOCK_NOTICE_TEMPLATES.tally), the two scores in glass
      const text = DOCK_NOTICE_TEMPLATES.tally(t.round, t.of, '\u0000', '\u0001');
      const [a, rest] = text.split('\u0000'); const [b, c] = rest.split('\u0001');
      const v = (n) => { const s = document.createElement('span'); s.className = 'v'; s.textContent = String(n); return s; };
      if (node.replaceChildren) node.replaceChildren(a, v(t.ned), b, v(t.you), c); else node.textContent = DOCK_NOTICE_TEMPLATES.tally(t.round, t.of, t.ned, t.you);
      node.classList.remove('end');
    }
    node.classList.add('on');
  }

  /**
   * The notice line (R10): one line of plain words under the prompt for COURT_CONFIG.noticeTime
   * seconds of play. The newest wins: a second call replaces the first and restarts the clock.
   * The words are set as text only (security A5), whatever they contain.
   */
  function notice(text) {
    if (typeof text !== 'string' || !text) return;
    el.notice.textContent = text;
    el.notice.classList.add('on');
    noticeOn = true;
    timers.notice = COURT_CONFIG.noticeTime;
  }

  function banner(text, sub, seconds) {
    el.banner.innerHTML = '';
    el.banner.append(text);
    if (sub) {
      const s = document.createElement('small');
      s.textContent = sub;
      el.banner.append(s);
    }
    el.banner.classList.add('on');
    timers.banner = seconds;
  }

  function toast(text, kind) {
    el.toast.textContent = text;
    el.toast.className = `label on ${kind}`;
    timers.toast = 1.2;
  }

  function onEvent(ev, sim, reducedFlash) {
    switch (ev.type) {
      case 'shot': timers.fire = 0.08; break;
      case 'hit':
        el.hitmark.classList.toggle('kill', ev.kill);
        el.hitmark.classList.add('on');
        timers.hit = 0.12;
        break;
      case 'hurt':
        timers.dmg = 0.15;
        timers.dmgPeak = reducedFlash ? 0.6 : 1;
        if (!ev.fall) { // a fall (the yard's crates) has no direction to show
          timers.arc = 0.9;
          last.arcFrom = { x: ev.fromX, z: ev.fromZ };
        }
        break;
      case 'pickup':
        toast(ev.kind === 'ammo' ? `+${ev.amount} ${copy.unit}` : `+${ev.amount} patched`, ev.kind);
        break;
      case 'waveStart':
        if (copy.start) {
          const [text, sub] = copy.start(ev);
          banner(text, sub, 2);
        }
        break;
      // A notice is a key (NOTICES, or the dock's own DOCK_NOTICES, kept apart for tests/ui.test.js's walk: script.js) or, with
      // no key, the words themselves (the dock's DOCK_NOTICE_TEMPLATES: the contest's score, a knot's or a ticket's name, the
      // clippings). The contest feedback round (the owner, 2026-11-30): only NOTICES keys were shown, so every dock notice - the
      // score among them - was dropped. Set as text only, whatever it holds (security A5, notice()).
      case 'notice': {
        const has = (t) => typeof ev.key === 'string' && Object.prototype.hasOwnProperty.call(t, ev.key);
        if (has(NOTICES)) notice(NOTICES[ev.key]);
        else if (has(DOCK_NOTICES)) notice(DOCK_NOTICES[ev.key]);
        else if (ev.key == null && typeof ev.text === 'string') notice(ev.text);
        break;
      }
      // A place name and nothing else, save a castle stage with a line under it (the Knight's
      // Walk's goal), which stays up long enough to read.
      case 'checkpoint': banner(ev.name, ev.sub || '', ev.sub ? 4.5 : 2.5); break;
      case 'waveCleared':
        if (copy.cleared) banner(copy.cleared[0], copy.cleared[1], room === 'yard' ? CONFIG.breather : 2.5);
        break;
      case 'allClear': if (copy.quiet) banner(copy.quiet, '', 1.2); break;
      case 'died': el.fade.classList.add('on'); break;
      // quay-fixes R11: a plain dock hint written to the log: the notice line says so for its 4 s (on touch, naming the log button)
      case 'logNew': notice(isTouch() ? DOCK_FLASHES.logNewTouch : DOCK_FLASHES.logNew); break;
      default:
    }
  }

  function fmtTime(s) {
    const m = Math.floor(s / 60);
    return `${m}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  }

  function statsHtml(st, extra, c) {
    const acc = st.shots ? Math.round((st.hits / st.shots) * 100) : 0;
    const rows = hasLog(room)
      ? [...extra, ['Time', fmtTime(st.time)], ['Shots', st.shots], ['Damage taken', st.damageTaken]]
      : [
        ...extra,
        ['Time', fmtTime(st.time)],
        [c.downed, st.kills],
        ['Shots', st.shots],
        ['Accuracy', `${acc}%`],
        ['Damage taken', st.damageTaken],
      ];
    return rows.map(([k, v]) => `<dt class="label">${k}</dt><dd>${v}</dd>`).join('');
  }

  /**
   * Shows one overlay by state name. 'card' and 'log' belong to pages.js (it shows its own
   * leaves); here they only dim the HUD over the frozen view, as the pause card does.
   */
  function showScreen(name, sim) {
    for (const [k, node] of Object.entries(screens)) node.classList.toggle('on', k === name);
    const inPlay = name === 'playing' || name === 'paused' || name === 'card' || name === 'log';
    el.hud.classList.toggle('on', inPlay);
    el.hud.classList.toggle('dim', name !== 'playing' && inPlay);
    el.lowhp.style.display = inPlay ? '' : 'none';
    el.dirarc.style.display = inPlay ? '' : 'none';
    const c = ROOM_COPY[sim.cfg.room] || ROOM_COPY.yard;
    const court = hasLog(sim.cfg.room);
    document.body.classList.toggle('court', court);
    if (name === 'won') {
      $('wontitle').textContent = c.wonTitle;
      $('wonsub').textContent = c.wonSub;
      $('wonstats').innerHTML = statsHtml(sim.stats, [], c);
      $('again').style.display = court ? 'none' : ''; // a log room has no won card of its own
    }
    if (name === 'lost') {
      const at = court && sim.waves.checkpoint ? sim.waves.checkpoint.index : 0;
      $('lostsub').textContent = c.lostSub(sim.stats, sim.waves.count, at);
      $('loststats').innerHTML = statsHtml(sim.stats, court ? [] : [[c.reached, `${sim.stats.waveReached} / ${sim.waves.count}`]], c);
    }
    if (name !== 'lost') el.fade.classList.remove('on');
    for (const h of HINTS) $(h).textContent = '';
  }

  function hint(text) {
    for (const h of HINTS) $(h).textContent = text;
  }

  function reset() {
    for (const k of Object.keys(timers)) timers[k] = 0;
    for (const k of Object.keys(last)) delete last[k];
    el.banner.classList.remove('on');
    el.toast.classList.remove('on');
    el.notice.classList.remove('on');
    el.notice.textContent = '';
    noticeOn = false;
    heldOn = false;
    el.tally.classList.remove('on');
    el.hitmark.classList.remove('on');
    el.fade.classList.remove('on');
    el.dmg.style.opacity = '0';
    el.dirarc.style.opacity = '0';
  }

  return { render, notice, onEvent, showScreen, hint, reset, setRoom, syncSettings };
}
