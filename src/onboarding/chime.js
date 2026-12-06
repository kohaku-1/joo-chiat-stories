// A short, soft welcome chime, synthesised with Web Audio (no audio file).
// Call it only from inside a tap/click handler: browsers allow audio to start there,
// so there is no autoplay warning. It is the only sound in the app (the Lens is silent).
//
// Three bell-like notes (G5, C6, E6) rolled 80 ms apart, quiet, finished in ~0.8 s.

const NOTES = [
  [783.99, 0],
  [1046.5, 0.08],
  [1318.51, 0.16],
];

export function playChime() {
  if (typeof window === 'undefined') return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  let ctx;
  try {
    ctx = new AC();
  } catch {
    return;
  }
  ctx.resume?.().catch(() => {});

  const t0 = ctx.currentTime + 0.02;
  const master = ctx.createGain();
  master.gain.value = 0.11; // quiet: a confirmation, not a fanfare
  const soften = ctx.createBiquadFilter();
  soften.type = 'lowpass';
  soften.frequency.value = 4200;
  master.connect(soften).connect(ctx.destination);

  for (const [freq, at] of NOTES) {
    const start = t0 + at;
    // Fundamental plus a faint octave partial that fades sooner: a small glass bell.
    for (const [mult, peak, decay] of [
      [1, 0.5, 0.6],
      [2.01, 0.12, 0.28],
    ]) {
      const osc = ctx.createOscillator();
      osc.type = 'sine';
      osc.frequency.value = freq * mult;
      const env = ctx.createGain();
      env.gain.setValueAtTime(0.0001, start);
      env.gain.exponentialRampToValueAtTime(peak, start + 0.012);
      env.gain.exponentialRampToValueAtTime(0.0001, start + decay);
      osc.connect(env).connect(master);
      osc.start(start);
      osc.stop(start + decay + 0.05);
    }
  }
  window.setTimeout(() => ctx.close?.().catch(() => {}), 1200);
}
