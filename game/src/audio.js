// Every sound is synthesized with WebAudio — no audio files to load.
// Short cues for gathering, crafting and eating; low growls and a dawn
// chime carry the day/night rhythm.

let ctx = null;
let master = null;
let crackleTimer = 0;

export function initAudio() {
  if (ctx) return;
  const AC = window.AudioContext || window.webkitAudioContext;
  if (!AC) return;
  ctx = new AC();
  master = ctx.createGain();
  master.gain.value = 0.5;
  master.connect(ctx.destination);
}

function tone(freq, dur, type = 'sine', gain = 0.2, slideTo = null, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(gain, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  osc.connect(g);
  g.connect(master);
  osc.start(t0);
  osc.stop(t0 + dur + 0.05);
}

function noiseBurst(dur, gain = 0.2, freq = 900, delay = 0) {
  if (!ctx) return;
  const t0 = ctx.currentTime + delay;
  const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
  const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buffer;
  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = gain;
  src.connect(filter);
  filter.connect(g);
  g.connect(master);
  src.start(t0);
}

export function playCue(name) {
  if (!ctx) return;
  switch (name) {
    case 'gather': tone(140, 0.09, 'triangle', 0.25, 90); break;
    case 'pickup': tone(620, 0.08, 'sine', 0.16, 880); break;
    case 'craft': noiseBurst(0.07, 0.3, 1400); tone(220, 0.1, 'square', 0.08, 180, 0.05); break;
    case 'eat': tone(300, 0.07, 'sine', 0.18, 210); tone(280, 0.07, 'sine', 0.15, 200, 0.09); break;
    case 'swing': noiseBurst(0.09, 0.12, 2400); break;
    case 'hit': tone(180, 0.1, 'sawtooth', 0.2, 90); break;
    case 'bite': noiseBurst(0.12, 0.35, 700); tone(110, 0.16, 'sawtooth', 0.22, 60); break;
    case 'growl': tone(72, 0.5, 'sawtooth', 0.16, 58); tone(96, 0.4, 'sawtooth', 0.08, 70, 0.06); break;
    case 'wolfFlee': tone(500, 0.3, 'sine', 0.12, 240); break;
    case 'denied': tone(160, 0.12, 'square', 0.1, 120); break;
    case 'dusk': tone(392, 0.4, 'sine', 0.12); tone(330, 0.5, 'sine', 0.1, null, 0.25); break;
    case 'night': tone(196, 0.7, 'sine', 0.14); tone(147, 0.9, 'sine', 0.12, null, 0.3); break;
    case 'dawn': tone(523, 0.3, 'sine', 0.12); tone(659, 0.3, 'sine', 0.12, null, 0.18); tone(784, 0.45, 'sine', 0.12, null, 0.36); break;
    case 'death': tone(220, 1.2, 'triangle', 0.2, 55); break;
  }
}

// A soft, irregular fire crackle while the player stands near a lit fire.
export function updateFireCrackle(nearFire, dt) {
  if (!ctx || !nearFire) return;
  crackleTimer -= dt;
  if (crackleTimer <= 0) {
    crackleTimer = 0.12 + Math.random() * 0.5;
    noiseBurst(0.03, 0.05 + Math.random() * 0.05, 1800 + Math.random() * 1600);
  }
}
