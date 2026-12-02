// Synthesis for the dock (docs/features/sea-1-dock/02-design.md, R11): a cue for each event the
// chapter adds. Called only from audio.js, which owns the gate (the kit contract is courtcues.js's:
// kit.tone, kit.burst, kit.beats, each at most a handful of nodes, no attack under 2 ms).
//
// sea-1-dock-art R8: the bed (water, rigging, gulls, the bell buoy, and in the tavern the murmur,
// fire, clock and sign), built once at unlock as keepcues.js's own bed is. Each layer's gain comes
// only from dockart.js's bedGains(zone, hush) - the same numbers tests/dockart.test.js checks -
// never a literal here. sea-2 R5: gulls, the bell buoy and the clock's tick are discrete events,
// scheduled by dockart.js's createBedClock on the AudioContext clock (Security A7: that clock
// freezes on pause, so nothing is owed on resume), one oscillator per event, each ended at once.

import { bedGains, createBedClock } from './dockart.js';
import { buildMurmur, MURMUR_TALK } from './murmur.js'; // the tavern-sound round: the murmur is a room of voices
import { clockBeat, tickPlace } from './clockplan.js'; // the tavern-sound round: the tick comes from the wall clock you can see

// sea-3 nautilus-now: the boil's strike times (seconds from its start), fixed so every boil is the same. The heavy splashes
// come every 0.3 to 0.75 s and quicken toward the end; the spray between them; the glugs every 0.1 to 0.22 s.
function boilTimes(seed, from, to, gap0, gap1, quicken) {
  let s = seed; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
  const out = []; let at = from;
  while (at < to) { out.push(Math.round(at * 1000) / 1000); const q = 1 - quicken * (at / to); at += (gap0 + (gap1 - gap0) * rnd()) * q; }
  return Object.freeze(out);
}
export const BOIL = Object.freeze({
  length: 8.0, // seconds of splashing (the logic's cfg.scare.hint)
  whump: boilTimes(11, 0, 7.6, 0.3, 0.75, 0.35),
  spray: boilTimes(29, 0.12, 7.8, 0.2, 0.5, 0.3),
  glug: boilTimes(47, 0.05, 7.9, 0.1, 0.22, 0.2),
  liftMax: 4, // the distance law's lift at most (attenuation 0.25, about 20 m)
});
/** The boil's lift: 1 over the distance law's gain at the spot (ev.d metres from the warden as it began), 1 to BOIL.liftMax. */
export function boilLiftOf(ev, attenuation) {
  const d = ev && Number.isFinite(ev.d) ? ev.d : 0;
  const a = typeof attenuation === 'function' ? attenuation(d) : 1;
  return Math.min(BOIL.liftMax, Math.max(1, a > 0 ? 1 / a : 1));
}

export function createDockCues(kit) {
  const tone = (...a) => kit.tone(...a);
  const burst = (...a) => kit.burst(...a);
  const beats = (...a) => kit.beats(...a);
  const boilLift = (ev) => boilLiftOf(ev, kit.attenuation);

  const cues = {
    signedOn(t) {
      tone('triangle', 440, 440, t, 0.1, 0.3);
      tone('triangle', 660, 660, t + 0.1, 0.16, 0.3);
    },
    kitStowed(t) {
      burst('lowpass', 400, 1, t, 0.08, 0.25);
    },
    contestRound(t) { // (contest-ned) Ned's throw: it sounds as his iron leaves his hand (it was a tick as the round opened, before he moved)
      tone('square', 300, 300, t, 0.06, 0.2);
      burst('bandpass', 700, 1.6, t, 0.12, 0.4, 300); // the iron's rush, as the warden's own (harpoonThrow)
    },
    proof(t, ev) {
      tone('sine', 660, 660, t, 0.1, 0.3);
      tone('sine', 880, 880, t + 0.08, 0.14, 0.3);
      // the tavern-fiddler round: a lay ticket pulled off the spike flutters (the clipping's paper, twice, as it lifts)
      if (ev && ev.proof === 'lay') { burst('highpass', 2200, 1, t, 0.03, 0.22); burst('bandpass', 3200, 0.9, t + 0.06, 0.05, 0.16); }
    },
    clipping(t) {
      burst('highpass', 2200, 1, t, 0.03, 0.25);
    },
    monsterKnown(t) {
      tone('sine', 120, 60, t, 0.4, 0.3);
    },
    glassUp(t) {
      burst('bandpass', 1200, 1.2, t, 0.1, 0.2);
    },
    nailed(t) {
      tone('triangle', 523, 523, t, 0.12, 0.4);
      tone('triangle', 784, 784, t + 0.12, 0.22, 0.4);
    },
    harpoonThrow(t) { // (sea-3 fix round, H2a) the press starts the draw-back; the iron's rush is at the release, 0.3 s on (dockconfig.js HARPOON.releaseAt)
      burst('bandpass', 700, 1.6, t + 0.3, 0.1, 0.4, 300);
    },
    harpoonStick(t) {
      tone('triangle', 180, 90, t, 0.1, 0.4);
      burst('bandpass', 1400, 2, t, 0.04, 0.3);
    },
    // The contest feedback round (the owner, 2026-11-30: no hit read as a hit; CF3a): a contest iron's landing, the warden's
    // throw and Ned's alike. In a cask a solid wooden thunk: the low knock of a full cask's belly and the iron's bite into
    // the stave. In the sea a splash: a falling wash of noise and its spray; on the planks (`on: 'ground'`) the iron's stick.
    barrelHit(t, ev) {
      if (ev && ev.split) { cues.caskSplit(t); return; }
      tone('sine', 150, 72, t, 0.22, 0.6, 0.002); // the cask's belly
      burst('lowpass', 520, 1.4, t, 0.08, 0.55); // the knock
      tone('triangle', 420, 260, t, 0.05, 0.3, 0.002); // the iron's bite
    },
    // (contest-ned) the warden's iron in a cask Ned's already stands in: the cask splits along its staves. Heavier than the
    // thunk: a lower belly knock, the dry crack of oak tearing along a seam (two snaps 40 ms apart), then the halves' wash.
    caskSplit(t) {
      tone('sine', 110, 48, t, 0.3, 0.7, 0.002); // the belly, lower and longer
      burst('bandpass', 1800, 1.1, t, 0.05, 0.6); // the crack
      burst('bandpass', 1300, 1.3, t + 0.04, 0.07, 0.5); // ...and the seam's second give
      burst('lowpass', 420, 1.2, t, 0.14, 0.55); // the knock
      burst('lowpass', 1200, 0.7, t + 0.18, 0.4, 0.4, 240); // the halves falling apart into the sea
    },
    barrelMiss(t, ev) {
      if (ev && ev.on === 'ground') { cues.harpoonStick(t); return; }
      if (ev && ev.on === 'solid') return; // (post-merge) the iron stood in a wall or a post: its own harpoonStick event already sounds the stick
      burst('lowpass', 1400, 0.7, t, 0.38, 0.5, 260); // the wash, falling
      burst('highpass', 2600, 0.8, t + 0.03, 0.22, 0.22); // the spray
    },
    // nautilus-solid (the owner, 2026-12-01: "the harboon should clang off of it"): iron on riveted steel plate. It replaces
    // harpoonRing (a 1600 to 1200 Hz sine glide over a 2.6 kHz noise band, 0.3 s), which only the old 'monster' hit sounded and
    // which read as a ping or a zing, not a strike; so the clang is its own cue: a hard click of
    // contact, then a struck plate's inharmonic modes (1 : 2.68 : 5.2, so no pitched note), the low one ringing longest, and
    // the hull's dull boom under them. A later touch as the iron falls off her (`again`) is a light click and a short tink.
    harpoonClang(t, ev) {
      if (ev && ev.again) {
        burst('highpass', 3200, 1.2, t, 0.03, 0.15);
        tone('triangle', 1250, 1180, t, 0.12, 0.16, 0.002);
        return;
      }
      burst('highpass', 3600, 1.0, t, 0.025, 0.5); // the strike: iron on plate
      tone('triangle', 520, 505, t, 0.9, 0.42, 0.002); // the plate's lowest mode, the long ring
      tone('sine', 1393, 1380, t, 0.55, 0.3, 0.002); // its second (2.68 times)
      tone('sine', 2704, 2690, t, 0.3, 0.2, 0.002); // its third (5.2 times)
      tone('sine', 82, 64, t, 0.35, 0.35, 0.004); // the hull's deep boom behind it
    },
    harpoonHaul(t) {
      burst('lowpass', 250, 0.9, t, 0.2, 0.25);
    },
    // The Spouter-Inn's door (the dock round, D6), on the court gate's recipe (courtcues.js gateOpen: a latch lifts, old hinges
    // groan, it comes to rest). The sim sends the catalogue's own gate events for its two edges (logic/dock.js stepDoor):
    // gateOpen as the leaves leave their stop, gateSeal as they reach it. Here each gets a door's weight, not a garden gate's.
    gateOpen(t) {
      burst('bandpass', 1300, 5, t, 0.03, 0.32, null, 0.002); // the thumb latch lifts
      tone('sawtooth', 84, 128, t + 0.08, 0.9, 0.2, 0.15); // the strap hinges, over most of the 1.4 s swing
      tone('sine', 70, 46, t + 1.3, 0.25, 0.4, 0.006); // the leaves come to rest against the wall
    },
    gateSeal(t) {
      burst('bandpass', 1500, 5, t, 0.03, 0.3, null, 0.002); // the latch drops
      tone('sine', 62, 38, t + 0.01, 0.2, 0.5, 0.006); // a heavier, shorter thud at the stop
      burst('lowpass', 220, 0.8, t + 0.01, 0.12, 0.22);
    },
    dunk(t) {
      burst('lowpass', 300, 0.7, t, 0.3, 0.6);
      tone('sine', 150, 60, t, 0.25, 0.5);
    },
    // sea-3 log-nautilus: the Nautilus is a reveal, not a jump scare (it was `scare`, a 0.6 s low thump). Nothing sharp:
    // every attack here is a second or more. nautilusStir: a groan through the piles' timber and a long swell washing
    // under them (the invitation, and the hint's start). nautilusRise: a swell that builds over the whole 5 s rise, a sub
    // groan climbing under it, the iron's own long creak, and the water sheeting off its back.
    nautilusStir(t) {
      tone('sawtooth', 54, 41, t, 2.6, 0.1, 0.9); // the piles groan
      burst('lowpass', 260, 0.7, t, 4.2, 0.3, 140, 1.4); // a long swell runs under the landing
    },
    nautilusRise(t) {
      burst('lowpass', 170, 0.8, t, 5.6, 0.42, 420, 3.6); // the swell builds under the rise
      tone('sine', 33, 45, t, 5.6, 0.36, 3.2); // a sub groan, climbing
      tone('sawtooth', 47, 37, t + 1.6, 3.4, 0.07, 1.8); // the hull's long iron creak
      burst('highpass', 1700, 0.5, t + 1.2, 4.6, 0.11, 800, 1.6); // water sheeting off its back
    },
    // sea-3 nautilus-now (the owner: "loud splashing sounds to get teh users attention"): the boil, 8 s at the spot (placed
    // there by audio.js, so it pans as he turns). Heavy splashes (a low whump and its wash, a hiss of spray), a fast
    // bubbling glug, a churning swell that keeps coming, and the old groan low under it. It starts at once with a big
    // splash and thickens toward the rise. Lifted by the distance law at the spot (ev.d, boilLiftOf) so it reaches him at
    // the catalogue's level (1.0) wherever she lies; master volume and mute act on it as on every voice.
    nautilusBoil(t, ev) {
      const k = boilLift(ev);
      beats('lowpass', 520, 0.9, t, BOIL.whump, 0.42, 1.2 * k, 0.006); // the heavy splashes: a low whump
      beats('bandpass', 1500, 0.6, t + 0.03, BOIL.whump, 0.55, 0.7 * k, 0.01); // each one's wash
      beats('highpass', 3200, 0.7, t, BOIL.spray, 0.24, 0.3 * k, 0.004); // spray falling back
      beats('bandpass', 260, 5, t, BOIL.glug, 0.08, 0.7 * k, 0.004); // the bubbling: big bubbles bursting
      for (let i = 0; i < 6; i++) burst('lowpass', 300 + 40 * i, 0.9, t + 1.35 * i, 1.9, 0.75 * k, 700 + 60 * i, 0.6); // the churn, swell on swell
      tone('sawtooth', 48, 36, t, 7.6, 0.1 * k, 2.0); // the piles' old groan, low under it
    },
    castOff(t) {
      burst('lowpass', 350, 0.8, t, 0.5, 0.3);
      tone('sine', 55, 55, t, 0.5, 0.3);
    },
    contestWon(t) {
      tone('triangle', 392, 392, t, 0.1, 0.35);
      tone('triangle', 523, 523, t + 0.1, 0.12, 0.35);
      tone('triangle', 659, 659, t + 0.22, 0.2, 0.35);
    },
  };

  // ---- the bed --------------------------------------------------------------------------------

  let bedClock = null;
  let layers = null; // { water, rigging, gulls, bellBuoy, murmur, fireSign, clock }: one gain each
  let murmur = null; // the tavern-sound round: murmur.js's nine voices (their bus is layers.murmur)
  let tickPan = null; let tickNear = null; // the clock's tick, placed at the wall clock (clockplan.js tickPlace)
  let outsideSince = null; // context time the warden last left the inn (the murmur is unhooked 8 s after)
  let ticks = 0;
  let murmurDest = null;
  let placed = { gain: -1, pan: -9 };
  let zone = 'quay';
  let hush = 0;

  /** Builds the running layers into `dest` (a GainNode). Does nothing a second time. */
  function start(dest) {
    const ctx = kit.ctx;
    if (!ctx || !kit.noise || !dest || layers) return;
    const gain = (v, to) => {
      const g = ctx.createGain();
      g.gain.value = v;
      g.connect(to);
      return g;
    };
    const filter = (type, hz, q, to) => {
      const f = ctx.createBiquadFilter();
      f.type = type;
      f.frequency.value = hz;
      if (q) f.Q.value = q;
      f.connect(to);
      return f;
    };
    const noiseInto = (to) => {
      const src = ctx.createBufferSource();
      src.buffer = kit.noise;
      src.loop = true;
      src.connect(to);
      src.start();
      return src;
    };
    const lfo = (hz, depth, to, phase = 0) => {
      const o = ctx.createOscillator();
      o.frequency.value = hz;
      const g = ctx.createGain();
      g.gain.value = depth;
      o.connect(g).connect(to);
      o.start();
      if (phase) { try { o.detune.value = phase; } catch { /* cosmetic only */ } }
      return o;
    };

    const made = {};
    murmurDest = dest;

    // Water: low-passed noise, a slow swell on its own gain (never fully off: a harbour is never silent either).
    made.water = gain(0, dest);
    const waterLp = filter('lowpass', 500, 0.6, made.water);
    noiseInto(waterLp);
    lfo(0.07, 0.15, made.water.gain);

    // Rigging: two slow creaks at uneven periods (bandpassed noise, each its own slow LFO) plus a soft block knock (a third, faster one).
    made.rigging = gain(0, dest);
    const rigA = filter('bandpass', 180, 2, made.rigging);
    const rigAGain = gain(0, rigA);
    noiseInto(rigAGain);
    lfo(0.045, 0.5, rigAGain.gain);
    const rigB = filter('bandpass', 260, 3, made.rigging);
    const rigBGain = gain(0, rigB);
    noiseInto(rigBGain);
    lfo(0.067, 0.4, rigBGain.gain, 17);
    const knock = filter('bandpass', 900, 4, made.rigging);
    const knockGain = gain(0, knock);
    noiseInto(knockGain);
    lfo(0.031, 0.18, knockGain.gain, 31);

    // Gulls, the bell buoy and the clock's tick are events (fireEvent below); each layer is just its gain node.
    made.gulls = gain(0, dest);
    made.bellBuoy = gain(0, dest);

    // Murmur (the tavern-sound round): nine voices at four tables, words delivered in phrases, not a steady hiss (murmur.js).
    // It was three band-passed noise voices swelling at speech rate. Its bus is the murmur layer's gain, so bedGains and the hush act as before.
    murmur = buildMurmur(ctx);
    made.murmur = murmur.bus;

    // Fire and sign: crackle bursts; the sign's creak through the wall. (The clock's tick has its own layer now, below.)
    made.fireSign = gain(0, dest);
    const fireLp = filter('lowpass', 1800, 0.7, made.fireSign);
    const fireGain = gain(0, fireLp);
    noiseInto(fireGain);
    lfo(2.2, 0.35, fireGain.gain, 7);
    const sign = filter('bandpass', 220, 3, made.fireSign);
    const signGain = gain(0, sign);
    noiseInto(signGain);
    lfo(0.09, 0.2, signGain.gain, 29);

    // The clock (the tavern-sound round): its own gain (it shared the fire's), then a near-far gain and a pan at the wall clock.
    if (ctx.createStereoPanner) { tickPan = ctx.createStereoPanner(); tickPan.connect(dest); }
    tickNear = gain(1, tickPan || dest);
    made.clock = gain(0, tickNear);

    layers = made;
    bedClock = createBedClock(20261126);
    apply();
  }

  function apply() {
    if (!layers || !kit.ctx) return;
    const t = kit.ctx.currentTime;
    const g = bedGains(zone, hush);
    for (const k of Object.keys(g)) if (layers[k]) layers[k].gain.setTargetAtTime(g[k], t, k === 'murmur' ? 2.0 : 0.3);
    if (murmur && zone === 'tavern') { murmur.hook(murmurDest); outsideSince = null; }
  }

  /** One event as one short voice into its layer's gain: a gull call falling by a fifth, a struck bell partial, a clock tick. */
  function fireEvent(ev) {
    const ctx = kit.ctx;
    const dest = layers && layers[ev.layer];
    if (!ctx || !dest) return;
    const t = Math.max(ev.at, ctx.currentTime) + 0.003;
    const osc = ctx.createOscillator();
    const env = ctx.createGain();
    osc.connect(env).connect(dest);
    env.gain.setValueAtTime(0, t);
    if (ev.layer === 'gulls') { // 0.6 s, falling about a fifth: 1400 to 1120 Hz
      osc.type = 'sine';
      osc.frequency.setValueAtTime(1400, t);
      osc.frequency.linearRampToValueAtTime(1120, t + ev.length);
      env.gain.linearRampToValueAtTime(0.6, t + 0.05);
      env.gain.exponentialRampToValueAtTime(0.001, t + ev.length);
    } else if (ev.layer === 'bellBuoy') { // one struck partial near 520 Hz, a 1.8 s tail
      osc.type = 'sine';
      osc.frequency.setValueAtTime(520, t);
      env.gain.linearRampToValueAtTime(1, t + 0.004);
      env.gain.exponentialRampToValueAtTime(0.001, t + ev.length);
    } else { // the clock: a 12 ms tick, and a tock a tone lower on the other side of the swing (the tavern-sound round)
      osc.type = 'square';
      osc.frequency.setValueAtTime(ev.n % 2 ? 900 : 1000, t);
      env.gain.linearRampToValueAtTime(0.5, t + 0.002);
      env.gain.linearRampToValueAtTime(0, t + ev.length);
    }
    osc.start(t);
    osc.stop(t + ev.length + 0.05);
    osc.onended = () => { try { osc.disconnect(); env.disconnect(); } catch { /* already gone */ } };
  }

  /**
   * Called from audio.js's update with the AudioContext clock and the listener (x, z, yaw); starts the events now due
   * (muted or paused: none is scheduled), writes the murmur's syllables ahead, and places the tick at the wall clock.
   */
  function update(now, at) {
    if (!layers || !bedClock) return;
    const g = bedGains(zone, hush);
    for (const ev of bedClock.update(now)) {
      if (ev.layer === 'clock') { ev.n = ticks++; clockBeat.at = Math.max(ev.at, now) + 0.003; clockBeat.n = ev.n; } // every tick counts, heard or not: the pendulum's side
      if (g[ev.layer] > 0) fireEvent(ev);
    }
    clockBeat.now = now;
    if (at && tickNear && kit.ctx) {
      const p = tickPlace(at);
      if (Math.abs(p.gain - placed.gain) > 0.01 || Math.abs(p.pan - placed.pan) > 0.01) { // written only when it moves (no automation piling up a frame at a time)
        tickNear.gain.setTargetAtTime(p.gain, now, 0.1);
        if (tickPan) tickPan.pan.setTargetAtTime(p.pan, now, 0.05);
        placed = p;
      }
    }
    if (murmur) {
      if (zone === 'tavern') { murmur.schedule(now); outsideSince = null; }
      else if (murmur.hooked()) { // out of the inn: once the 2 s fade is long done, the voices are let go of entirely
        if (outsideSince === null) outsideSince = now;
        else if (now - outsideSince > MURMUR_TALK.unhookAfter) murmur.unhook();
      }
    }
  }

  /** 'quay'|'pier'|'underPier'|'deck'|'tavern' (R8). */
  function setZone(id) {
    if (id === zone) return;
    zone = id;
    apply();
  }

  /** 0 (full murmur) to 1 (hushed) - R7's sim.waves.hush, passed straight through. */
  function setHush(k) {
    const v = Number.isFinite(k) ? k : 0;
    if (Math.abs(v - hush) < 0.002) return;
    hush = v;
    apply();
  }

  return { cues, bed: { start, setZone, setHush, update, probe: () => ({ ...(murmur ? murmur.stats() : {}), ticks }) } };
}
