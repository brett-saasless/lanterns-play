// The DOM for words in the Rose Court: story cards, the warden's log, Renfield's spoken line, the
// item tray, the pencil tick and the interact prompt text. Every word comes from logic/script.js
// by key; this file lays it out and never retypes it. It holds no game state: the sim is the
// source of truth and these are read from it each frame (the card and the open page aside).

import { CARDS, DOCK_CARDS, LINES, DOCK_LINES, ENTRIES, NAMES, DOCK_NAMES, READS, COPY } from '../logic/script.js';
import { interactPrompt } from '../logic/prompt.js';
import { COURT_CONFIG } from '../logic/courtconfig.js';
import { pagesOf } from '../logic/journal.js';
import { rightness } from '../logic/proofs.js';

const $ = (id) => document.getElementById(id);
// A node the page does not (yet) have: inert, so a missing element never throws mid-frame.
const inert = () => ({ classList: { add() {}, remove() {}, toggle() {} }, addEventListener() {}, textContent: '' });
const $$ = (id) => $(id) || inert();
export const SPEECH_COLS = 44; // the speech plate: up to four lines of this many characters
export const SPEECH_LINES = 4;
export const RIDDLE_LINES = 5; // the March Hare's riddle (LINES.hareRiddle) alone may use a fifth
const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

/** Greedy word wrap at cols, for checking that a line fits the plate (the browser wraps the real one). */
export function wrapLines(text, cols = SPEECH_COLS) {
  const out = [];
  let cur = '';
  for (const word of String(text).split(/\s+/).filter(Boolean)) {
    if (cur && cur.length + 1 + word.length > cols) { out.push(cur); cur = word; } else cur = cur ? `${cur} ${word}` : word;
  }
  if (cur) out.push(cur);
  return out;
}

/** The mark a page of a longer line ends on, so the reader knows more follows. */
export const PAGE_MORE = ' \u2026';
const SENTENCE_END = /[.?!;:]['"\u2019\u201d]?$/;
const CLAUSE_END = /[,\u2014]['"\u2019\u201d]?$/;

/**
 * Fix round 2 (F1a): splits a spoken line into pages that each fit the plate. fits(text) says whether a candidate page fits
 * (in the page, the plate's own layout; in tests, a stand-in). Greedy by words; a full page ends at its last sentence end when
 * that keeps at least 40% of its words (else at its last comma that keeps half), and every page but the last carries
 * PAGE_MORE. A word too long for a page alone gets a page of its own. Always at least one page; a line that fits is one page, unchanged.
 */
export function pageText(text, fits) {
  const words = String(text).split(/\s+/).filter(Boolean);
  if (!words.length) return [''];
  if (fits(words.join(' '))) return [words.join(' ')];
  const pages = [];
  let i = 0;
  while (i < words.length) {
    let n = 1;
    while (i + n < words.length && fits(words.slice(i, i + n + 1).join(' ') + PAGE_MORE)) n++;
    if (i + n >= words.length) { pages.push(words.slice(i).join(' ')); break; }
    // the rest might fit on this page without the more-mark
    if (fits(words.slice(i).join(' '))) { pages.push(words.slice(i).join(' ')); break; }
    const lastEnd = (re, least) => { for (let k = n; k >= Math.max(1, Math.ceil(n * least)); k--) if (re.test(words[i + k - 1])) return k; return 0; };
    const cut = lastEnd(SENTENCE_END, 0.4) || lastEnd(CLAUSE_END, 0.5) || n;
    pages.push(words.slice(i, i + cut).join(' ') + PAGE_MORE);
    i += cut;
  }
  return pages;
}

/** Which page shows when `frac` (0 to 1) of the line's time has run: each page has a share of the time by its words, plus two (a page turned is a moment's look). */
export function pageAt(pages, frac) {
  const lens = pages.map((p) => String(p).split(/\s+/).filter((w) => w && w !== '\u2026').length + 2);
  const total = lens.reduce((a, b) => a + b, 0);
  let acc = 0;
  for (let i = 0; i < pages.length; i++) { acc += lens[i]; if (frac < acc / total) return i; }
  return pages.length - 1;
}

const TICK_MS = 2000; // a new log entry is marked by the tick for this long
const LOG_NEW_MS = 4000; // quay-fixes R11: a plain dock hint written to the log lights the log's tag this long (the notice's 4 s)
const GHOST_MS = 2500; // the two empty outlines after E on the bowl with nothing to put in

// Which story card's found document sits beside which log entry (its log half).
const DOCS = Object.freeze([['fromCave', 'arrive'], ['toForest', 'arch'], ['toCastle', 'end'], ['dawn', 'dawn']]);

// Item icons: single-colour line drawings, drawn in markup. Static strings, never data.
const SVG = (inner, cls = '') => `<svg viewBox="0 0 24 24" class="${cls}" aria-hidden="true">${inner}</svg>`;
const ICON = {
  garlic: SVG('<path d="M12 3c1 3 5 5 5 10a5 5 0 0 1-10 0c0-5 4-7 5-10z"/><path d="M12 18v-9"/>'),
  carrot: SVG('<path d="M5 6c5-2 13 6 13 13-7 0-13-8-13-13z"/><path d="M5 6L3 3M5 6L2 6M5 6L3 9"/>'),
  cupEmpty: SVG('<path d="M5 5h14l-2 15H7z"/>'),
  cupFull: SVG('<path class="full" d="M6 11h12l-1 9H7z"/><path d="M5 5h14l-2 15H7z"/>'),
  stake: SVG('<path d="M12 2l3 5v15h-6V7z"/>'),
  ticket: SVG('<path d="M3 7h18v4a2 2 0 0 0 0 4v4H3v-4a2 2 0 0 0 0-4z"/><path d="M14 7v12" stroke-dasharray="2 2"/>'),
  lantern: SVG('<circle cx="12" cy="3.4" r="1.9"/><path d="M8 8.4L12 5.4l4 3z"/><path d="M7.6 8.6h8.8v10.2H7.6z"/><path d="M6.6 20.6h10.8"/><path d="M12 11c1.3 1.5 1.7 2.7 1.7 3.6a1.7 1.7 0 0 1-3.4 0c0-.9.4-2.1 1.7-3.6z"/>'), // the castle's hand lantern
};

/** Every line the speech plate can show and every speaker it can name: the court's and castle's, and the dock's (script.js keeps the two apart; no key is in both). */
export const SPOKEN = Object.freeze({ lines: Object.freeze({ ...LINES, ...DOCK_LINES }), names: Object.freeze({ ...NAMES, ...DOCK_NAMES }) });

/**
 * opts (all optional, for tests): words (lines, names, reads, entries) and now(), the clock in ms.
 * Every word reaches the page by textContent (security A5): never markup, whatever it contains.
 */
export function createPages(opts = {}) {
  // the dock's lines and speakers are on the one plate too (the owner, 2026-11-30: "on the quay, none of the characters speak when i press the E button":
  // journal.speak set waves.line to a DOCK_LINES key, and this table held LINES alone, so line() found no words and showed nothing)
  const words = { lines: SPOKEN.lines, names: SPOKEN.names, reads: READS, entries: ENTRIES, ...(opts.words || {}) };
  const el = {
    clue: $$('clue-card'), clueBody: $$('clue-body'), logged: $$('clue-logged'),
    card: $('card'), cardlog: $('cardlog'), carddoc: $('carddoc'),
    logbook: $('logbook'), logdoc: $('logdoc'), logentries: $('logentries'), logpage: $('logpage'),
    speech: $('speech'), who: $('speechwho'), said: $('speechsaid'),
    tray: $('tray'), tick: $('tick'),
  };
  let onDone = null; // the open story card's callback
  let spread = 0; // the log page showing
  let spreads = 1;
  let lineKey = null;
  let lineObj = null; // the line on the plate (sim.waves.line, the same object while it counts down)
  let lineStart = 0; // its time left when it was first shown: the page shows by the share of this that has run
  let linePages = null; // its pages (pageText), or null before they are laid out
  let lineWidth = ''; // the window size they were laid out at (a turned phone lays them out again)
  let pageShown = -1;
  let traySig = '';
  let tickUntil = 0;
  let ghostUntil = 0;

  let clueOpen = false;
  let loggedUntil = 0;
  const now = opts.now || (() => (typeof performance !== 'undefined' ? performance.now() : 0));

  // ---- the clue card ----------------------------------------------------------------------

  /**
   * A parchment clue card (R13) for a `read` key: the found words (READS) or else the log entry
   * of that key. The game stays paused while it is up; a click calls onDone, and main.js binds
   * Enter, E and Space the same way. close() (or the click) then shows "added to your log" for
   * COURT_CONFIG.loggedTime. Returns false for a key with no words.
   */
  function clue(key, done) {
    const text = has(words.reads, key) ? words.reads[key] : has(words.entries, key) ? words.entries[key].text : null;
    if (typeof text !== 'string') return false;
    onDone = typeof done === 'function' ? done : null;
    el.clueBody.textContent = text;
    el.logged.classList.remove('on');
    loggedUntil = 0;
    el.clue.classList.add('on');
    clueOpen = true;
    return true;
  }

  el.clue.addEventListener('click', () => { if (onDone) onDone(); });

  // ---- story cards ------------------------------------------------------------------------

  function fillDoc(node, doc, base) {
    node.className = doc ? `${base} doc ${doc.kind}` : base;
    node.textContent = doc ? doc.text : '';
  }

  /**
   * Shows a story card by key ('arrive', 'arch' or 'end'): the log entry on the left, the found
   * document on the right. Returns false for a key with no card. onDone() runs when the player
   * turns it away (a click on it; main.js binds Enter, E and Space); the card stays up until
   * close() is called, so the caller can keep it when it cannot resume play yet.
   */
  function card(key, done) {
    // sea-1-dock: the arrival and closing cards (dockArrive, dockClose) are DOCK_CARDS' own table,
    // additive beside the shipped CARDS (the same split script.js keeps throughout, Conflicts 1-style).
    const c = Object.prototype.hasOwnProperty.call(CARDS, key) ? CARDS[key]
      : Object.prototype.hasOwnProperty.call(DOCK_CARDS, key) ? DOCK_CARDS[key] : null;
    if (!c || !c.document) return false;
    onDone = typeof done === 'function' ? done : null;
    el.cardlog.textContent = c.log;
    fillDoc(el.carddoc, c.document, 'leaf');
    el.card.classList.add('on');
    return true;
  }

  el.card.addEventListener('click', () => { if (onDone) onDone(); });

  // ---- the log ----------------------------------------------------------------------------

  function renderLog(sim) {
    const held = sim.waves.log;
    const pages = pagesOf(held);
    spreads = Math.max(1, pages.length);
    spread = Math.max(0, Math.min(spread, spreads - 1));
    const keys = pages[spread] || [];
    // Left leaf: the chapter's documents whose log half is on this page.
    const docKey = DOCS.find(([entry]) => keys.includes(entry));
    fillDoc(el.logdoc, docKey ? CARDS[docKey[1]].document : null, 'leaf');
    // Right leaf: the entries in the order found. Every entry is set the same way.
    el.logentries.replaceChildren();
    for (const k of keys) {
      const p = document.createElement('p');
      const no = document.createElement('span');
      no.className = 'no';
      no.textContent = String(held.indexOf(k) + 1).padStart(2, '0');
      p.append(no, ENTRIES[k].text);
      el.logentries.append(p);
    }
    el.logpage.textContent = `${spread + 1} / ${spreads}`;
  }

  /** Opens (true) or closes (false) the log. Opens on the newest page. */
  function log(sim, open) {
    if (open) {
      spread = Number.MAX_SAFE_INTEGER; // clamped to the last page by renderLog
      renderLog(sim);
      el.logbook.classList.add('on');
    } else {
      el.logbook.classList.remove('on');
    }
  }

  /** Turns the open log by dir (+1 or -1). Returns true when the page changed. */
  function turn(sim, dir) {
    if (!el.logbook.classList.contains('on')) return false;
    const to = Math.max(0, Math.min(spreads - 1, spread + dir));
    if (to === spread) return false;
    spread = to;
    renderLog(sim);
    return true;
  }

  /** Hides the card and the log (the callback is dropped). */
  function close() {
    onDone = null;
    if (clueOpen) {
      clueOpen = false;
      el.clue.classList.remove('on');
      el.logged.textContent = COPY.logged;
      el.logged.classList.add('on');
      loggedUntil = now() + COURT_CONFIG.loggedTime * 1000;
      tickUntil = loggedUntil; // the pencil tick lights beside it
    }
    el.card.classList.remove('on');
    el.logbook.classList.remove('on');
  }

  // ---- the spoken line --------------------------------------------------------------------

  /** Renfield's current line (sim.waves.line), bottom centre; nothing when there is none. */
  function line(sim) {
    const l = sim.waves && sim.waves.line;
    const key = l && has(words.lines, l.key) ? l.key : null;
    if (key === lineKey && (!key || l === lineObj)) { if (key) page(l); return; }
    lineKey = key;
    lineObj = key ? l : null;
    linePages = null; lineWidth = ''; pageShown = -1;
    if (!key) {
      el.speech.classList.remove('on');
      return;
    }
    lineStart = Number.isFinite(l.left) && l.left > 0 ? l.left : 0;
    const name = has(words.names, l.who) ? words.names[l.who] : '';
    el.who.textContent = name; // a speaker with no name entry shows the line alone
    if (el.who.style) el.who.style.display = name ? '' : 'none';
    el.said.textContent = words.lines[key].text;
    el.speech.classList.add('on');
    page(l);
  }

  /**
   * Fix round 2 (F1a): on a phone the plate's words are capped (hud.js PLATE_CSS, PLATE_TOUCH_LINES), so a longer line is
   * split into pages that fit (pageText, measured on the plate itself) and each is shown for its share of the line's time.
   * Where the plate is not capped (or there is no layout, as in the tests' stub) the whole line fits and nothing changes.
   * Set as text only (security A5).
   */
  function page(l) {
    const said = el.said;
    const width = `${globalThis.innerWidth}x${globalThis.innerHeight}`; // the window's size: a turned phone lays the pages out again (no layout read each frame)
    if (!linePages || width !== lineWidth) {
      lineWidth = width;
      const text = words.lines[lineKey].text;
      const fits = (t) => { said.textContent = t; return !(said.scrollHeight > said.clientHeight + 1); };
      linePages = fits(text) ? [text] : pageText(text, fits);
      pageShown = -1;
    }
    const frac = lineStart > 0 && Number.isFinite(l.left) ? Math.min(1, Math.max(0, 1 - l.left / lineStart)) : 0;
    const i = linePages.length > 1 ? pageAt(linePages, frac) : 0;
    if (i !== pageShown || said.textContent !== linePages[i]) { pageShown = i; said.textContent = linePages[i]; }
  }

  // ---- the item tray and the tick ---------------------------------------------------------

  function slots(items, ghost) {
    const out = [];
    if (items.garlic > 0) out.push({ id: 'garlic', icon: ICON.garlic, n: items.garlic });
    else if (ghost) out.push({ id: 'garlic', icon: ICON.garlic, ghost: true });
    if (items.carrot > 0) out.push({ id: 'carrot', icon: ICON.carrot, n: items.carrot });
    else if (ghost) out.push({ id: 'carrot', icon: ICON.carrot, ghost: true });
    if (items.cup === 'empty') out.push({ id: 'cupEmpty', icon: ICON.cupEmpty });
    else if (items.cup === 'full') out.push({ id: 'cupFull', icon: ICON.cupFull });
    if (items.stakes > 0) out.push({ id: 'stake', icon: ICON.stake, n: items.stakes });
    if (items.ticket) out.push({ id: 'ticket', icon: ICON.ticket });
    if (items.lantern === true) out.push({ id: 'lantern', icon: ICON.lantern }); // the castle's (no ticket there, so it fits the four)
    return out.slice(0, 4);
  }

  const PROOF_LABEL = { knot: 'Knot', lay: 'Lay', log: 'Log' };
  /**
   * The knot board fix round (N3; the owner: a stronger lit look for the Log tag, "clearly different from its unlit look", and
   * the same for Knot and Lay; and, 14:35 PST: "after harpooing it the log was not crossed off in the HUD"). The tray is the
   * warden's checklist, read through rightness() (logic/proofs.js): a proof won and right is crossed off ('proof done': a
   * filled glass plate, a tick before the word, the word struck through); one taken but wrong is 'proof wrong' (amber, a
   * cross before the word, never struck through, so wrong never looks done); one not yet taken is 'proof ghost' (the word
   * dimmed in a dashed outline). The looks are hud.js PLATE_CSS's; this only names them.
   */
  const proofClass = (s) => (s.done ? 'slot proof done' : s.wrong ? 'slot proof wrong' : 'slot proof ghost');

  /**
   * P4: the dock's three proof plates (R6, the design's Layout section) - Knot, Lay and Log,
   * each empty, held, or held-and-wrong - read straight from sim.waves.proofs (not from the
   * 'proof' events dock.js pushes, so a restore or the first render shows the right state with
   * no event to replay).
   */
  function proofSlots(sim) {
    const p = sim.waves && sim.waves.proofs;
    if (!p) return [];
    const r = rightness(p, sim.cfg);
    return [
      { id: 'knot', held: p.knot != null, wrong: r.knot === false, done: r.knot === true },
      { id: 'lay', held: p.lay != null, wrong: r.lay === false, done: r.lay === true },
      { id: 'log', held: p.log === true, wrong: false, done: r.log === true },
    ];
  }

  /** The item tray above the health plate: absent (not empty) until something is found. Also runs the tick.
   *  On the dock (sim.waves has proofs, not items) it shows the three proof plates instead - see proofSlots. */
  function tray(sim) {
    const t = now();
    const onDock = sim.cfg && sim.cfg.room === 'dock';
    const items = sim.waves && sim.waves.items;
    const list = onDock ? proofSlots(sim) : items ? slots(items, t < ghostUntil) : [];
    const sig = list.map((s) => `${s.id}${s.n || ''}${s.ghost ? 'g' : ''}${s.held ? 'h' : ''}${s.wrong ? 'w' : ''}${s.done ? 'd' : ''}`).join('|');
    if (sig !== traySig) {
      traySig = sig;
      el.tray.replaceChildren();
      for (const s of list) {
        const slot = document.createElement('span');
        if (onDock) {
          slot.className = proofClass(s);
          slot.textContent = PROOF_LABEL[s.id];
          slot.style.textDecoration = s.done ? 'line-through' : 'none'; // crossed off when won and right (the rest of the look is hud.js PLATE_CSS)
        } else {
          slot.className = s.ghost ? 'slot ghost' : 'slot';
          slot.innerHTML = s.icon; // a static string from ICON above
          if (s.n > 1) {
            const b = document.createElement('b');
            b.textContent = String(s.n);
            slot.append(b);
          }
        }
        el.tray.append(slot);
      }
      el.tray.classList.toggle('on', list.length > 0);
    }
    el.tick.classList.toggle('on', t < tickUntil);
    if (loggedUntil && t >= loggedUntil) { loggedUntil = 0; el.logged.classList.remove('on'); }
  }

  /** The interact prompt for what E would act on: "E  Turn", or just the words with the hand button; '' for none. */
  function prompt(sim, touch = false) {
    return interactPrompt(sim.waves && sim.waves.focus, touch);
  }

  /** The events pages.js reacts to: a new entry (the tick) and a refused bowl (two outlines). */
  function onEvent(ev) {
    if (ev.type === 'logEntry') tickUntil = now() + TICK_MS;
    else if (ev.type === 'logNew') { // quay-fixes R11 (Conflicts 5): the warden's-log tag and its pencil tick light for the notice's 4 s
      el.logged.textContent = COPY.logged;
      el.logged.classList.add('on');
      loggedUntil = now() + LOG_NEW_MS;
      tickUntil = loggedUntil;
    }
    else if (ev.type === 'itemUse' && ev.refused) ghostUntil = now() + GHOST_MS;
  }

  /** Back to nothing shown (a new run, back to title). */
  function reset() {
    clueOpen = false; // a new run shows no "added to your log"
    loggedUntil = 0;
    el.clue.classList.remove('on');
    el.logged.classList.remove('on');
    close();
    lineKey = null;
    lineObj = null;
    linePages = null;
    traySig = '';
    tickUntil = 0;
    ghostUntil = 0;
    spread = 0;
    el.speech.classList.remove('on');
    el.tray.replaceChildren();
    el.tray.classList.remove('on');
    el.tick.classList.remove('on');
  }

  return { card, clue, log, turn, close, line, tray, prompt, onEvent, reset };
}
