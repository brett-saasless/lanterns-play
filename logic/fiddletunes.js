// The Spouter-Inn's fiddler (the tavern-fiddler round; the owner, 2026-11-30: "hwave an fiddler in the tavern playing somber
// sailing diddies quietly"): what he plays, how his bow follows it, and how loud it is where the warden stands. Pure data
// and arithmetic: no DOM, no audio, no randomness. engine/fiddle.js plays the score through one synthesized fiddle voice
// on the AudioContext clock; engine/fiddler.js draws his bow and fingers from the same score at the same song time.
//
// The tunes are traditional and in the public domain (19th-century sea songs, no known composer). Each note list is
// [midi, eighths]: a MIDI pitch (or null for a rest) and its length in eighth notes, transcribed from the traditional
// melody lines as printed in Frank Nordberg's free transcriptions for Musica Viva (abc.musicaviva.com:
// tunes/usa/shenandoah.abc, "Shenandoah, sea shanty, anon., USA"; tunes/england/spanish-ladies.abc, "Farewell Spanish
// Ladies, anon., England"). Played slow: an eighth is `beat` seconds.

import { TAVERN_FIDDLER, TAVERN_DOOR, zoneAt } from './dockmap.js';

const f = Object.freeze;

/** The fiddle's own range in first position, G3 (the open G string) to B5: every note must lie in it. */
export const FIDDLE_RANGE = f({ low: 55, high: 83 });
/** The four open strings, low to high (G3, D4, A4, E5). */
export const OPEN_STRINGS = f([55, 62, 69, 76]);

export const TUNES = f([
  f({
    id: 'shenandoah', name: 'Shenandoah', key: 'D major (sung plaintive)', beat: 0.46,
    provenance: 'traditional American river song and sea shanty, first printed in the 1860s-80s; public domain. Melody after F. Nordberg, Musica Viva (shenandoah.abc).',
    notes: f([
      [57, 2], [62, 1], [62, 1], [62, 3], [64, 1], [66, 1], [67, 1], // Oh Shen-an-do-ah
      [71, 1], [69, 3], [74, 1], [73, 1], [71, 3], [69, 1], [71, 1], [69, 1], // I long to hear you
      [66, 1], [69, 3], [69, 2], // a-way you
      [71, 1], [71, 1], [71, 3], [66, 1], [69, 1], [66, 1], [64, 1], [62, 3], [64, 2], // roll-ing ri-ver ... a-way
      [66, 3], [64, 1], [66, 1.5], [71, 0.5], [69, 6], // I'm bound a-way
      [62, 1.5], [64, 0.5], [66, 3], [64, 1], [64, 2], [62, 4], // 'cross the wide Mis-sou-ri
    ].map(f)),
  }),
  f({
    id: 'spanishLadies', name: 'Spanish Ladies', key: 'A minor', beat: 0.4,
    provenance: 'traditional Royal Navy song, known from the 1790s (Baring-Gould and others collected it in the 19th century); public domain. Melody after F. Nordberg, Musica Viva (spanish-ladies.abc).',
    notes: f([
      [64, 2], [69, 2], [69, 2], [68, 2], [69, 4], [69, 1.5], [71, 0.5], [72, 2], [71, 2], [69, 2], [68, 2], [64, 2], [64, 2],
      [69, 2], [69, 2], [68, 2], [69, 4], [69, 1.5], [71, 0.5], [72, 2], [71, 2], [69, 2], [71, 4], [71, 2],
      [72, 2], [71, 2], [69, 2], [74, 2], [72, 2], [71, 2], [76, 2], [69, 2], [71, 2], [68, 1], [66, 1], [64, 2], [76, 1.5], [74, 0.5],
      [72, 2], [71, 2], [69, 2], [68, 2], [64, 2], [64, 2], [64, 2], [69, 2], [68, 2], [69, 6],
    ].map(f)),
  }),
]);

/** The set he plays, looping: each tune by id, then `rest` seconds with the bow off the strings. */
export const FIDDLE_SET = f([f({ tune: 'shenandoah', rest: 7 }), f({ tune: 'spanishLadies', rest: 7 })]);

/** A MIDI pitch in Hz (A4 = 440). */
export function noteHz(midi) {
  return 440 * Math.pow(2, (midi - 69) / 12);
}

/**
 * The bow and the body (engine/fiddler.js): one bow stroke per note, the direction changing at each note. The bow moves
 * at no more than `bowSpeed` m/s, and no stroke is longer than `strokeMax` m, so a long note is a long slow stroke and a
 * short note a short one. The hair's contact runs between `bowMin` and `bowMax` m from the frog; a stroke that would run
 * past either end is cut short there (the next, the other way, has the whole hair). Between tunes the bow rests on its middle, off the strings. He sways `swayDeg`
 * either side over `swayPeriod` s (his fastest 2 pi swayDeg / swayPeriod = 2.3 deg/s); his fingers go down or up in
 * `fingerTime` s; his head is tilted `headRollDeg` toward the fiddle and bowed `headPitchDeg` over it.
 */
export const FIDDLER_MOTION = f({
  bowSpeed: 0.3, strokeMax: 0.5, bowMin: 0.1, bowMax: 0.62,
  swayDeg: 2, swayPeriod: 5.4, fingerTime: 0.06, headRollDeg: 13, headPitchDeg: 12, headYawDeg: 18,
});

/** The whole looping score: { notes: [{ t0, dur, midi, tune }], length } in seconds; rests are left out (the gaps between notes). */
export function fiddleScore() {
  const notes = []; let t = 0;
  for (const item of FIDDLE_SET) {
    const tune = TUNES.find((u) => u.id === item.tune);
    for (const [midi, eighths] of tune.notes) {
      const dur = eighths * tune.beat;
      if (midi != null) notes.push(f({ t0: t, dur, midi, tune: tune.id }));
      t += dur;
    }
    t += item.rest;
  }
  return f({ notes: f(notes), length: t });
}

/** Which string a pitch is played on (0 G to 3 E: the highest open string at or under it) and how many fingers are down (0 to 4). */
export function fingering(midi) {
  let s = 0;
  for (let i = 0; i < OPEN_STRINGS.length; i++) if (midi >= OPEN_STRINGS[i]) s = i;
  const st = midi - OPEN_STRINGS[s];
  const fingers = st <= 0 ? 0 : st <= 2 ? 1 : st <= 4 ? 2 : st <= 6 ? 3 : 4;
  return { string: s, fingers };
}

/** The bowing plan: for each note of the score its stroke { t0, t1, p0, p1 } (the hair's contact from the frog, metres). */
export function bowPlan(score = fiddleScore()) {
  const M = FIDDLER_MOTION; const out = [];
  let p = M.bowMin + 0.02; let dir = 1; let prevEnd = -Infinity;
  for (const n of score.notes) {
    if (n.t0 - prevEnd > 1.0) { p = M.bowMin + 0.02; dir = 1; } // after a rest he sets the bow at the frog and starts with a down bow
    const L = Math.min(M.strokeMax, M.bowSpeed * n.dur);
    const room = dir > 0 ? M.bowMax - p : p - M.bowMin; // a stroke that would run off the hair is cut short; only with no room left does he retake
    if (room < 0.03) dir = -dir;
    const to = Math.max(M.bowMin, Math.min(M.bowMax, p + dir * L));
    out.push(f({ t0: n.t0, t1: n.t0 + n.dur, p0: p, p1: to }));
    p = to; dir = -dir; prevEnd = n.t0 + n.dur;
  }
  return f(out);
}

/**
 * Where he is in the score at song time `t` (seconds, any value: the set loops): { playing, midi, string, fingers, bow
 * (the contact from the frog, m), dir (1 down, -1 up, 0 resting), index, into (s into the note) }.
 */
export function fiddleAt(t, score = fiddleScore(), plan = bowPlan(score)) {
  const M = FIDDLER_MOTION; const L = score.length;
  const u = (((Number.isFinite(t) ? t : 0) % L) + L) % L;
  let lo = 0; let hi = score.notes.length - 1; let i = -1;
  while (lo <= hi) { const m = (lo + hi) >> 1; if (score.notes[m].t0 <= u) { i = m; lo = m + 1; } else hi = m - 1; }
  const n = i >= 0 ? score.notes[i] : null;
  if (!n || u >= n.t0 + n.dur) { // between notes (a rest between tunes): the bow eases to its middle
    // the bow drifts, off the strings, from where the last note left it to where the next begins, over the rest (no jump)
    const nx = (i + 1) % score.notes.length; const last = i >= 0 ? plan[i].p1 : plan[plan.length - 1].p1;
    const from = i >= 0 ? n.t0 + n.dur : plan[plan.length - 1].t1 - L; const to = score.notes[nx].t0 + (nx === 0 ? L : 0);
    const k = Math.max(0, Math.min(1, (u - from) / Math.max(0.1, to - from))); const e = k * k * (3 - 2 * k);
    return { playing: false, midi: null, string: 1, fingers: 0, bow: last + (plan[nx].p0 - last) * e, dir: 0, index: i, into: 0 };
  }
  const s = plan[i]; const k = (u - n.t0) / n.dur;
  const fg = fingering(n.midi);
  return { playing: true, midi: n.midi, string: fg.string, fingers: fg.fingers, bow: s.p0 + (s.p1 - s.p0) * k, dir: Math.sign(s.p1 - s.p0) || 1, index: i, into: u - n.t0 };
}

/**
 * How loud the fiddle is for a listener at (x, z), 0 to `level` (the voice's peak gain into the dock bed). Inside the inn
 * it falls from full at `near` m from him to `farShare` of full at `far` m and beyond (the room's far corner is 12 m off).
 * Outside, only what comes through the doorway: `leak` of full at the doorway's mouth, falling to nothing `outReach` m
 * from it (the quay before the door; the pier's root is 16 m off). The hush (the warden at the bar's spike, the room
 * quieting) brings it down to `hushShare` of itself: he plays on, softer, as the men turn to look.
 * The tavern-sound round (the owner, 2026-11-30: "raise the volume of the fiddle"): his peak is raised from 0.04 to 0.1
 * (+8 dB) and the far room keeps more of him (farShare 0.35 to 0.6), so he is heard over the murmur from every seat. The
 * door stays quiet: inside the inn, within `doorReach` m of the doorway's inner mouth, he falls to `doorShare` at the
 * mouth itself (new), and the leak outside is cut (0.3 to 0.12), so at the door and on the quay he is where he was.
 */
export const FIDDLE_GAIN = f({ level: 0.1, near: 1.5, far: 11, farShare: 0.6, leak: 0.12, outReach: 6, hushShare: 0.5, doorShare: 0.36, doorReach: 3 });

export function fiddleGain(x, z, hush = 0) {
  const G = FIDDLE_GAIN;
  if (!Number.isFinite(x) || !Number.isFinite(z)) return 0;
  const h = Math.max(0, Math.min(1, Number.isFinite(hush) ? hush : 0));
  const duck = 1 - (1 - G.hushShare) * h;
  if (zoneAt(x, z) === 'tavern') {
    const d = Math.hypot(x - TAVERN_FIDDLER.x, z - TAVERN_FIDDLER.z);
    const k = Math.max(0, Math.min(1, (d - G.near) / (G.far - G.near)));
    const r0 = TAVERN_DOOR.rect; const dz0 = Math.max(0, Math.abs(z - (r0.minZ + r0.maxZ) / 2) - (r0.maxZ - r0.minZ) / 2);
    const inDoor = Math.min(1, Math.hypot(Math.max(0, r0.minX - x), dz0) / G.doorReach); // 0 at the doorway's inner mouth, 1 doorReach m in
    const door = G.doorShare + (1 - G.doorShare) * inDoor * inDoor * (3 - 2 * inDoor);
    return G.level * (1 - (1 - G.farShare) * k) * door * duck;
  }
  const r = TAVERN_DOOR.rect; const mx = r.maxX; const mz = (r.minZ + r.maxZ) / 2;
  const dz = Math.max(0, Math.abs(z - mz) - (r.maxZ - r.minZ) / 2); const dd = Math.hypot(Math.max(0, x - mx), dz);
  if (x < mx - 0.01) return 0; // behind the inn's walls, not before its door
  const k = Math.max(0, 1 - dd / G.outReach);
  return G.level * G.leak * k * k * duck;
}
