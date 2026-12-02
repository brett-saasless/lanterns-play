// nautilus-solid (the owner, 2026-12-01: "the nautilis is solid and has colissions"): the Nautilus reveal's art numbers and
// her pose, moved here unchanged from engine/dockart.js (which re-exports them, so every import that named them keeps
// working), so that logic/dock.js stands her hull's collision boxes on the very pose nautilus.js draws her by: logic imports
// only logic. What each number means is told beside REVEAL in dockart.js (the beat sheet, fix-b's Verne spindle, r2's bow-
// first 26 degree rise). Pure: no three, window, document or random.

const _sm = (k) => { const t = Math.max(0, Math.min(1, k)); return t * t * (3 - 2 * t); };

export const REVEAL = Object.freeze({
  model: 22, halfH: 1.8, halfW: 1.8, hidden: 1.0, held: 2.3, pitchDeg: 26,
  tilt: Object.freeze({ hold: 0.35, under: 0.25 }),
  shadow: Object.freeze({ from: -9, to: -2 }), riseGlide: 1.2, sinkGlide: 1.0,
  bob: Object.freeze({ amp: 0.03, period: 6 }),
  glow: Object.freeze({ ease: 1.5, light: 0.55, reach: 12, lens: 1.4, ember: 0.18 }), // (fix-b: light 0.55, it was 1.1: the critic read the hold's glow as a beacon, and at 1.1 it lit her flank paler than the fog)
  // fix-b: the spindle's shape (nautilus.js builds it, sea.js draws its waterline from it): along its axis, metres, the nose +x
  spindle: Object.freeze({ stern: -11.0, mid0: -3.5, mid1: 2.5, bow: 8.6, ram: 11.0, taper: 0.35 }), // (r2: bow 8.6, was 9.4; taper 0.35, was 0.9) // the ends: r = R (1 - s)(1 + taper s), a long straight point
  ring: Object.freeze({ slick: 1.2, gap: 2.2, wake: 1.0, foam: 1.0 }),
});

/** The model's scale for the creature cfg.scare asks for (fix-b: the spindle is built at its 22 m, so 1). */
export function revealScale(S) { return ((S && S.length) || REVEAL.model) / REVEAL.model; }

/** (r2) The rise's pitch (radians, nose up) at fraction u of it: REVEAL.pitchDeg held through REVEAL.tilt.hold, then eased level by its end. */
export function revealRisePitch(u) {
  const p0 = (REVEAL.pitchDeg * Math.PI) / 180; const h = REVEAL.tilt.hold;
  return p0 * (1 - _sm((u - h) / (1 - h)));
}
/** (r2) Where the rise starts (the axis's middle over the sea, metres): deep enough that at the opening pitch the ram's point lies REVEAL.tilt.under under the sea. */
export function revealRiseFrom(S) {
  return -(REVEAL.spindle.ram * revealScale(S)) * Math.sin((REVEAL.pitchDeg * Math.PI) / 180) - REVEAL.tilt.under;
}

/**
 * The creature's pose at `t` seconds into `phase` (cfg.scare S): { shown, y (the body's middle over SEA_Y, metres), pitch
 * (radians, nose up), slide (metres along its nose), glow (0 to 1, the dim port glow) }. shown is false through the hint
 * (it is under the water; the shade shows it) and before and after.
 */
export function revealPose(phase, t, S) {
  const k = revealScale(S); const half = REVEAL.halfH * k;
  const yHidden = -REVEAL.hidden - half; const yHeld = REVEAL.held - half;
  if (phase === 'rise') { // (r2) bow first, tilted: see revealRisePitch and revealRiseFrom
    const e = _sm(t / S.rise); const y0 = revealRiseFrom(S);
    return { shown: true, y: y0 + (yHeld - y0) * e, pitch: revealRisePitch(t / S.rise), slide: -REVEAL.riseGlide * (1 - e), glow: 0, ember: REVEAL.glow.ember * e };
  }
  if (phase === 'hold') {
    const g = Math.min(_sm(t / REVEAL.glow.ease), _sm((S.hold - t) / REVEAL.glow.ease));
    return { shown: true, y: yHeld + REVEAL.bob.amp * Math.sin((2 * Math.PI * t) / REVEAL.bob.period), pitch: 0, slide: 0, glow: g, ember: REVEAL.glow.ember };
  }
  if (phase === 'sink') {
    const e = _sm(t / S.sink);
    return { shown: true, y: yHeld + (yHidden - yHeld) * e, pitch: 0, slide: REVEAL.sinkGlide * e, glow: 0, ember: REVEAL.glow.ember * (1 - e) };
  }
  return { shown: false, y: yHidden, pitch: 0, slide: phase === 'hint' ? REVEAL.shadow.from + (REVEAL.shadow.to - REVEAL.shadow.from) * _sm(t / S.hint) : 0, glow: 0, ember: 0 };
}
