// The Spouter-Inn's murmur as a room of voices (the tavern-sound round; the owner, 2026-11-30: "reduce the murmur but
// also add richness to it by adding a couple of similar sounds at different octaves, some deeper and more clipped like
// words delivered instead of a constant whoosh. 8-10 more sound forms with different octaves, some with the clipping
// suggesting richness in a voice"). It was three band-passed noise voices swelling at speech rate: a steady hiss.
//
// Now nine voices, from a chesty 76 Hz to a light 310 Hz (two octaves), talking at four tables. Each voice is ONE
// sawtooth (the glottal buzz) into two or three band-passes set at a vowel's formants, then a syllable envelope; the
// three low voices also run through a soft clipper after the envelope (tanh: the gravel in a big man's voice, more as he
// leans on a stressed syllable). Speech is a plan: each table takes turns, one man speaking a phrase of 3 to 8 syllables
// of 80 to 250 ms, then a pause of 0.3 to 1.5 s before the next man (or the same one) at that table goes on; the four
// tables never wait on each other, so phrases overlap like a room, never in unison. Each syllable picks a vowel (the
// formants glide to it in about 20 ms), and the phrase's pitch falls as a sentence does, with one stressed syllable
// lifted. No consonants, no words: vowels in a rhythm, which is what talk is through a wall of other talk.
//
// Cost (security A4's shape: nothing made per syllable): every node is built once at start and only automated after.
// Nodes: 9 oscillators, 23 band-passes, 9 envelope gains, 3 clippers and their 3 level gains, 9 stereo panners, the
// bus's low-pass and its gain: 58 in all, the same at every moment (the peak is the count). Syllables are AudioParam
// automation on the context's clock, scheduled 0.8 s ahead. Outside the inn the bus is unhooked from the bed after the
// fade (8 s), so the browser stops pulling the voices at all; it is hooked back the moment the warden is inside.

import { makeRng } from '../logic/rng.js';

const f = Object.freeze;

/** Vowel formants (Hz, F1/F2/F3) of an adult man's voice (Peterson and Barney's averages, rounded). */
export const VOWELS = f({
  a: f([730, 1090, 2440]), ae: f([660, 1720, 2410]), e: f([530, 1840, 2480]), i: f([390, 1990, 2550]),
  o: f([570, 840, 2410]), u: f([440, 1020, 2240]), uh: f([520, 1190, 2390]), er: f([490, 1350, 1690]),
});
const VOWEL_KEYS = f(Object.keys(VOWELS));

/**
 * The nine voices. f0 is the speaking pitch (Hz); fs scales the formants (a smaller throat); nf is how many formants
 * (2 or 3); drive > 0 is the soft clipper's drive (the gravel), 0 for a clean voice; syl is the syllable length range
 * (s); level its share in the bus; pan where at the room's width it sits; table which conversation it is in.
 */
export const MURMUR_VOICES = f([
  f({ id: 'bosun', f0: 76, fs: 0.94, nf: 3, drive: 3.2, syl: f([0.13, 0.25]), level: 1.0, pan: -0.55, table: 0 }),
  f({ id: 'cooper', f0: 90, fs: 0.96, nf: 3, drive: 2.6, syl: f([0.12, 0.24]), level: 0.95, pan: 0.35, table: 1 }),
  f({ id: 'harpooneer', f0: 102, fs: 0.98, nf: 3, drive: 2.2, syl: f([0.11, 0.23]), level: 0.9, pan: 0.6, table: 2 }),
  f({ id: 'mate', f0: 118, fs: 1.0, nf: 3, drive: 0, syl: f([0.10, 0.22]), level: 0.8, pan: -0.3, table: 0 }),
  f({ id: 'carpenter', f0: 132, fs: 1.02, nf: 2, drive: 0, syl: f([0.10, 0.21]), level: 0.75, pan: 0.15, table: 1 }),
  f({ id: 'steward', f0: 148, fs: 1.05, nf: 2, drive: 0, syl: f([0.09, 0.20]), level: 0.7, pan: 0.45, table: 2 }),
  f({ id: 'greenhand', f0: 168, fs: 1.08, nf: 3, drive: 0, syl: f([0.09, 0.19]), level: 0.65, pan: -0.6, table: 3 }),
  f({ id: 'cabinboy', f0: 235, fs: 1.16, nf: 2, drive: 0, syl: f([0.08, 0.17]), level: 0.5, pan: -0.15, table: 0 }),
  f({ id: 'landlady', f0: 310, fs: 1.2, nf: 2, drive: 0, syl: f([0.08, 0.16]), level: 0.42, pan: -0.8, table: 3 }),
]);

/** The rhythm of talk (seconds): syllables, the dips between them, phrases, and the pauses between turns. */
export const MURMUR_TALK = f({
  syl: f([0.08, 0.25]), dip: f([0.025, 0.09]), phrase: f([3, 8]), gap: f([0.3, 1.5]),
  declination: f([1.07, 0.9]), stressLift: 1.12, wobble: 0.04, finalLong: 1.25,
  attackTau: 0.006, releaseTau: 0.014, glideTau: 0.02, pitchTau: 0.03,
  formantQ: f([7, 9, 11]), busLowpass: 2600, clipPre: 6, clipPost: 0.12, lookahead: 0.8, unhookAfter: 8,
});
export const MURMUR_TABLES = 4;

/** The octave a frequency sits in (C-based: octave 2 is 65 to 131 Hz, 3 is 131 to 262, 4 is 262 to 523). */
export const octaveOf = (hz) => Math.floor(Math.log2(hz / 16.352));

/**
 * The talk as a stream of phrases: next(table) returns the next phrase at that table, { voice, at, end, syllables:
 * [{ at, dur, vowel, peak, pitch }] }, `at` in the stream's seconds. Each table's turns follow one another with a gap of
 * MURMUR_TALK.gap between them; the tables start staggered over the first two seconds. Seeded: the same seed, the same talk.
 */
export function createMurmurStream(seed = 20261130) {
  const rng = makeRng(seed >>> 0);
  const T = MURMUR_TALK;
  const range = (r) => r[0] + (r[1] - r[0]) * rng();
  const atTable = Array.from({ length: MURMUR_TABLES }, (_, t) => MURMUR_VOICES.map((v, i) => (v.table === t ? i : -1)).filter((i) => i >= 0));
  const cursor = atTable.map((_, t) => 0.15 + t * 0.45 + rng() * 0.3);
  const last = atTable.map(() => -1);
  function next(t) {
    const who = atTable[t];
    // a turn: mostly another man at the table answers, now and then the same man goes on
    let vi = who[Math.floor(rng() * who.length)];
    if (vi === last[t] && who.length > 1 && rng() < 0.7) vi = who[(who.indexOf(vi) + 1 + Math.floor(rng() * (who.length - 1))) % who.length];
    last[t] = vi;
    const v = MURMUR_VOICES[vi];
    const n = T.phrase[0] + Math.floor(rng() * (T.phrase[1] - T.phrase[0] + 1));
    const stress = Math.floor(rng() * (n - 1)); // never the last: a phrase ends falling
    const syllables = [];
    let at = cursor[t]; let vowel = null;
    for (let k = 0; k < n; k++) {
      let dur = range(v.syl);
      if (k === n - 1) dur = Math.min(T.syl[1], dur * T.finalLong); // the last syllable is drawn out a little
      do { vowel = VOWEL_KEYS[Math.floor(rng() * VOWEL_KEYS.length)]; } while (syllables.length && vowel === syllables[syllables.length - 1].vowel);
      const fall = T.declination[0] + (T.declination[1] - T.declination[0]) * (n > 1 ? k / (n - 1) : 0);
      const pitch = v.f0 * fall * (k === stress ? T.stressLift : 1) * (1 + (rng() * 2 - 1) * T.wobble);
      const peak = k === stress ? 1 : 0.6 + 0.25 * rng();
      syllables.push(f({ at, dur, vowel, peak, pitch }));
      at += dur + (k < n - 1 ? range(T.dip) : 0);
    }
    const phrase = f({ voice: vi, table: t, at: cursor[t], end: at, syllables: f(syllables) });
    cursor[t] = at + range(T.gap);
    return phrase;
  }
  /** The time the next phrase at table t would start. */
  const nextAt = (t) => cursor[t];
  /** Moves every table's cursor up to `to` at least (the talk resumes as the warden comes in, not from the past). */
  function rebase(to) { for (let t = 0; t < cursor.length; t++) if (cursor[t] < to) cursor[t] = to + rng() * 0.6; }
  return { next, nextAt, rebase };
}

/** Every phrase that starts before `seconds`, table by table, sorted by start: the talk as a pure plan (tests, offline renders). */
export function murmurPlan(seconds = 20, seed = 20261130) {
  const s = createMurmurStream(seed);
  const out = [];
  for (let t = 0; t < MURMUR_TABLES; t++) while (s.nextAt(t) < seconds) out.push(s.next(t));
  return out.sort((a, b) => a.at - b.at);
}

/** The node count buildMurmur makes (one per oscillator, formant, envelope, clipper, level, panner, plus the bus's two). */
export function murmurNodeCount() {
  let n = 2;
  for (const v of MURMUR_VOICES) n += 1 + v.nf + 1 + (v.drive > 0 ? 2 : 0) + 1;
  return n;
}

function clipCurve(drive) {
  const N = 1024; const c = new Float32Array(N); const k = Math.tanh(drive);
  for (let i = 0; i < N; i++) { const x = (i / (N - 1)) * 2 - 1; c[i] = Math.tanh(drive * x) / k; }
  return c;
}

/**
 * Builds the nine voices into `ctx` and returns { bus, schedule(now), hook(dest), unhook(), stats() }. `bus` is the
 * murmur's own gain (bedGains' murmur is written to it by dockcues.js). schedule(now) writes the syllables due before
 * now + lookahead onto the nodes already made. Used live (dockcues.js) and offline (the stills harness).
 */
export function buildMurmur(ctx, { seed = 20261130 } = {}) {
  const T = MURMUR_TALK;
  const bus = ctx.createGain(); bus.gain.value = 0;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = T.busLowpass; lp.Q.value = 0.5;
  lp.connect(bus);
  const voices = MURMUR_VOICES.map((v) => {
    const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = v.f0;
    const env = ctx.createGain(); env.gain.value = 0;
    const bps = [];
    for (let i = 0; i < v.nf; i++) {
      const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = VOWELS.uh[i] * v.fs; bp.Q.value = T.formantQ[i];
      osc.connect(bp); bp.connect(env); bps.push(bp);
    }
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null;
    const out = pan || lp; if (pan) { pan.pan.value = v.pan; pan.connect(lp); }
    let level = null;
    if (v.drive > 0) {
      const sh = ctx.createWaveShaper(); sh.curve = clipCurve(v.drive); sh.oversample = 'none';
      level = ctx.createGain(); level.gain.value = v.level * T.clipPost; // the clipper's output is near full scale: brought back to the clean voices' size
      env.connect(sh); sh.connect(level); level.connect(out);
    } else env.connect(out);
    osc.start();
    return { v, osc, env, bps, gainOf: (peak) => (v.drive > 0 ? peak * T.clipPre : peak * v.level) }; // the low voices are driven into the clipper
  });

  const stream = createMurmurStream(seed);
  let scheduled = 0;
  function syllable(vo, s) {
    const { v, osc, env, bps } = vo; const t = s.at; const end = s.at + s.dur;
    const F = VOWELS[s.vowel];
    for (let i = 0; i < bps.length; i++) bps[i].frequency.setTargetAtTime(F[i] * v.fs, Math.max(0, t - 0.01), T.glideTau);
    osc.frequency.setTargetAtTime(s.pitch, t, T.pitchTau);
    env.gain.setTargetAtTime(vo.gainOf(s.peak), t, T.attackTau); // a clipped onset, like a consonant's
    env.gain.setTargetAtTime(0, end - 3 * T.releaseTau, T.releaseTau); // and cut off at its end: a word, not a swell
    scheduled++;
  }
  function schedule(now) {
    if (!Number.isFinite(now)) return;
    stream.rebase(now);
    for (let t = 0; t < MURMUR_TABLES; t++) {
      while (stream.nextAt(t) < now + T.lookahead) {
        const p = stream.next(t);
        for (const s of p.syllables) syllable(voices[p.voice], s);
      }
    }
  }
  let hookedTo = null;
  function hook(dest) { if (hookedTo === dest) return; if (hookedTo) unhook(); bus.connect(dest); hookedTo = dest; }
  function unhook() { if (!hookedTo) return; try { bus.disconnect(); } catch { /* already */ } hookedTo = null; }
  return { bus, schedule, hook, unhook, hooked: () => !!hookedTo, stats: () => ({ murmurNodes: murmurNodeCount(), murmurSyllables: scheduled, murmurHooked: !!hookedTo }) };
}
