// The Spouter-Inn's fiddle (the tavern-fiddler round): one synthesized fiddle voice playing logic/fiddletunes.js's score,
// built once when the dock's bed starts (audio.js startDockBed) and only steered after that: update() writes parameters
// on the nodes that already exist and never creates one (security A4). No audio files, no convolver.
//
// The voice: a sawtooth (the bowed string's stick-slip wave) through a broad band-pass (the body), a peaking boost near
// 290 Hz (the air and wood resonance) and a low-pass at 2.8 kHz (a dark, old instrument), with a slow vibrato that only
// comes in 0.25 s after each note starts and swells over 0.4 s (long notes only), a 12 ms slide into each new pitch, a
// soft 60 ms attack, a small dip at each bow change, and a breath of band-passed noise (the bow's hair) that is strongest
// at the start of a stroke. Nodes: 2 oscillators, 1 noise source, 4 filters, 4 gains.
//
// Sync: the song's time is the AudioContext clock less the moment the voice started; it is written to `fiddleClock` each
// update so engine/fiddler.js bows the notes the listener hears (it keeps its own clock until the voice exists).

import { fiddleScore, noteHz, fiddleGain, FIDDLE_GAIN } from '../logic/fiddletunes.js';

/** The song time the voice is at (seconds), or null before it plays: read by engine/fiddler.js. */
export const fiddleClock = { t: null };

export const FIDDLE_VOICE = Object.freeze({
  attack: 0.06, release: 0.05, dip: 0.55, glide: 0.012, vibHz: 5.4, vibCents: 14, vibDelay: 0.25, vibRise: 0.4, vibMinDur: 0.7,
  body: Object.freeze({ bp: 900, bpQ: 0.5, peak: 290, peakDb: 6, peakQ: 1.4, lp: 2800 }),
  bowNoise: Object.freeze({ hz: 2500, q: 1.2, onset: 0.16, hold: 0.05 }),
  lookahead: 0.6,
});

/**
 * Builds the voice into `ctx` (an AudioContext or an OfflineAudioContext) with `noise` (a looping noise buffer) and
 * returns { level, schedule(fromT, toT, startAt), setLevel(g, at, tau) }. `level` is the gain node that carries the voice
 * out; connect it where it should play. Used by audio.js (live) and by the stills harness (an offline render to WAV).
 */
export function buildFiddleVoice(ctx, noise) {
  const V = FIDDLE_VOICE; const B = V.body;
  const osc = ctx.createOscillator(); osc.type = 'sawtooth'; osc.frequency.value = noteHz(62);
  const vib = ctx.createOscillator(); vib.type = 'sine'; vib.frequency.value = V.vibHz;
  const vibDepth = ctx.createGain(); vibDepth.gain.value = 0;
  vib.connect(vibDepth).connect(osc.frequency);
  const bp = ctx.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = B.bp; bp.Q.value = B.bpQ;
  const pk = ctx.createBiquadFilter(); pk.type = 'peaking'; pk.frequency.value = B.peak; pk.gain.value = B.peakDb; pk.Q.value = B.peakQ;
  const lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = B.lp; lp.Q.value = 0.7;
  const env = ctx.createGain(); env.gain.value = 0;
  const level = ctx.createGain(); level.gain.value = 0;
  osc.connect(bp); bp.connect(pk); pk.connect(lp); lp.connect(env); env.connect(level);
  let hiss = null; let src = null;
  if (noise) {
    const nb = ctx.createBiquadFilter(); nb.type = 'bandpass'; nb.frequency.value = V.bowNoise.hz; nb.Q.value = V.bowNoise.q;
    hiss = ctx.createGain(); hiss.gain.value = 0;
    src = ctx.createBufferSource(); src.buffer = noise; src.loop = true;
    src.connect(nb); nb.connect(hiss); hiss.connect(env);
  }
  osc.start(); vib.start(); if (src) src.start();

  const score = fiddleScore(); const L = score.length;
  let nextK = 0; // the next note to schedule, counted across loops: note k is score.notes[k % n] in loop floor(k / n)

  /** One note on the context's clock: its pitch, its bow envelope, its vibrato and its hair noise. */
  function note(n, at) {
    const hz = noteHz(n.midi); const end = at + n.dur;
    osc.frequency.setTargetAtTime(hz, at, V.glide);
    env.gain.setTargetAtTime(1, at, V.attack / 3); // the soft attack (about 95 % in `attack`)
    if (n.dur > 1.2) { env.gain.setTargetAtTime(0.86, at + 0.4, 0.5); env.gain.setTargetAtTime(1, at + n.dur * 0.6, 0.4); } // a long bow sags and swells a little
    env.gain.setTargetAtTime(V.dip, end - V.release, V.release / 3); // the bow change
    vibDepth.gain.setValueAtTime(0, at);
    if (n.dur >= V.vibMinDur) vibDepth.gain.setTargetAtTime(hz * (Math.pow(2, V.vibCents / 1200) - 1), at + V.vibDelay, V.vibRise / 3);
    if (hiss) { hiss.gain.setTargetAtTime(V.bowNoise.onset, at, 0.01); hiss.gain.setTargetAtTime(V.bowNoise.hold, at + 0.08, 0.06); }
    return end;
  }

  /** Schedules every note whose start falls before song time `toT`, for a voice that started at context time `startAt`. Rests close the bow. */
  function schedule(toT, startAt) {
    const n = score.notes.length;
    for (;;) {
      const loop = Math.floor(nextK / n); const nn = score.notes[nextK % n];
      const songT = loop * L + nn.t0;
      if (songT > toT) break;
      const at = startAt + songT;
      if (at >= ctx.currentTime - 0.05) {
        const end = note(nn, Math.max(at, ctx.currentTime));
        const next = score.notes[(nextK + 1) % n]; const nextT = (nextK + 1) % n === 0 ? (loop + 1) * L + next.t0 : loop * L + next.t0;
        if (startAt + nextT - end > 0.3) { env.gain.setTargetAtTime(0, end, 0.08); if (hiss) hiss.gain.setTargetAtTime(0, end, 0.05); vibDepth.gain.setTargetAtTime(0, end, 0.1); } // a rest: the bow lifts
      }
      nextK++;
    }
  }

  function setLevel(g, at, tau) { level.gain.setTargetAtTime(g, at, tau); }
  function stop(at) { try { osc.stop(at); vib.stop(at); if (src) src.stop(at); } catch { /* already stopped */ } }
  return { level, schedule, setLevel, stop, score };
}

/**
 * The live fiddle for audio.js: built into `dest` (the dock's bed gain, so the room's gate, the master volume and mute
 * all apply) when the bed starts; update(now, at, hush) each frame with the listener's place.
 */
export function createFiddle(kit) {
  let voice = null; let startAt = 0; let lastG = -1; let lastHush = 0;
  function start(dest) {
    const ctx = kit.ctx;
    if (!ctx || !dest || voice) return;
    voice = buildFiddleVoice(ctx, kit.noise);
    voice.level.connect(dest);
    startAt = ctx.currentTime + 0.5;
  }
  function update(now, at, hush) {
    if (!voice) return;
    const songT = now - startAt;
    fiddleClock.t = songT;
    voice.schedule(songT + FIDDLE_VOICE.lookahead, startAt);
    const g = at ? fiddleGain(at.x, at.z, hush) : 0;
    if (Math.abs(g - lastG) > 1e-4) {
      // the hush's own pace (the murmur's 2 s) when the hush moves, else the bed's 0.3 s walk through the door
      const tau = Math.abs((hush || 0) - lastHush) > 0.01 ? 2.0 : 0.3;
      voice.setLevel(g, now, tau); lastG = g;
    }
    lastHush = hush || 0;
  }
  return { start, update, probe: () => ({ fiddleLevel: lastG < 0 ? 0 : lastG, fiddleSongT: fiddleClock.t, fiddleMax: FIDDLE_GAIN.level }) };
}
