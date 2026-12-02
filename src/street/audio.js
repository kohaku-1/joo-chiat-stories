// Tiny Web Audio sound kit: no audio files, everything is synthesised.
// Browsers only allow sound after a tap, so initAudio() is called from a button.

let ctx = null;
let master = null;
let noise = null;
let ambNodes = [];
let birdTimer = 0;

export function initAudio() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = 0.8;
    master.connect(ctx.destination);
    noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const d = noise.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  }
  if (ctx.state === 'suspended') ctx.resume();
  return true;
}

export const audioReady = () => Boolean(ctx) && ctx.state === 'running';

// Bamboo clapper "tok".
export function tok(vol = 0.5, pitch = 1) {
  if (!audioReady()) return;
  const t = ctx.currentTime;
  const o = ctx.createOscillator();
  o.type = 'triangle';
  o.frequency.setValueAtTime(880 * pitch, t);
  o.frequency.exponentialRampToValueAtTime(420 * pitch, t + 0.06);
  const g = ctx.createGain();
  g.gain.setValueAtTime(vol, t);
  g.gain.exponentialRampToValueAtTime(0.001, t + 0.09);
  o.connect(g).connect(master);
  o.start(t);
  o.stop(t + 0.1);
  const s = ctx.createBufferSource();
  s.buffer = noise;
  const bp = ctx.createBiquadFilter();
  bp.type = 'bandpass';
  bp.frequency.value = 2200 * pitch;
  bp.Q.value = 5;
  const g2 = ctx.createGain();
  g2.gain.setValueAtTime(vol * 0.5, t);
  g2.gain.exponentialRampToValueAtTime(0.001, t + 0.04);
  s.connect(bp).connect(g2).connect(master);
  s.start(t);
  s.stop(t + 0.05);
}

// A string of firecrackers.
export function crackle(count = 22) {
  if (!audioReady()) return;
  const t0 = ctx.currentTime;
  for (let i = 0; i < count; i++) {
    const t = t0 + Math.random() * 1.2;
    const s = ctx.createBufferSource();
    s.buffer = noise;
    const hp = ctx.createBiquadFilter();
    hp.type = 'highpass';
    hp.frequency.value = 700 + Math.random() * 900;
    const g = ctx.createGain();
    g.gain.setValueAtTime(0.25 + Math.random() * 0.35, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.05 + Math.random() * 0.04);
    s.connect(hp).connect(g).connect(master);
    s.start(t, Math.random() * 0.5);
    s.stop(t + 0.1);
  }
}

function chirp() {
  if (!audioReady()) return;
  const t = ctx.currentTime;
  for (let n = 0; n < 2; n++) {
    const o = ctx.createOscillator();
    const g = ctx.createGain();
    const st = t + n * 0.14;
    o.frequency.setValueAtTime(2600 + Math.random() * 600, st);
    o.frequency.exponentialRampToValueAtTime(3800 + Math.random() * 500, st + 0.06);
    o.frequency.exponentialRampToValueAtTime(3000, st + 0.11);
    g.gain.setValueAtTime(0.0001, st);
    g.gain.exponentialRampToValueAtTime(0.05, st + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, st + 0.12);
    o.connect(g).connect(master);
    o.start(st);
    o.stop(st + 0.13);
  }
}

export function setAmbience(kind) {
  ambNodes.forEach((n) => {
    try {
      n.stop();
    } catch {
      /* already stopped */
    }
  });
  ambNodes = [];
  clearInterval(birdTimer);
  if (!audioReady()) return;
  if (kind === 'traffic' || kind === 'town') {
    const s = ctx.createBufferSource();
    s.buffer = noise;
    s.loop = true;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = kind === 'traffic' ? 380 : 260;
    const g = ctx.createGain();
    g.gain.value = kind === 'traffic' ? 0.07 : 0.04;
    s.connect(lp).connect(g).connect(master);
    s.start();
    ambNodes.push(s);
  }
  if (kind === 'birds' || kind === 'town') {
    birdTimer = setInterval(() => {
      if (Math.random() < 0.6) chirp();
    }, 1400);
  }
}

export function stopAudio() {
  setAmbience('none');
  if (ctx && ctx.state === 'running') ctx.suspend();
}
