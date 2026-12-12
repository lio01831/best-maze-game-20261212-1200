// Synthesized sound: no audio files, everything is oscillators and filtered
// noise shaped in code. The context starts on the first user gesture, as
// browsers require, and M mutes the whole mix.

let context = null;
let master = null;
let muted = false;
let ambientNodes = null;

export function ensureAudio() {
  if (context) {
    if (context.state === 'suspended') context.resume();
    return;
  }
  const AudioCtor = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtor) return;
  context = new AudioCtor();
  master = context.createGain();
  master.gain.value = muted ? 0 : 0.5;
  master.connect(context.destination);
  startAmbient();
}

export function toggleMute() {
  muted = !muted;
  if (master) master.gain.value = muted ? 0 : 0.5;
  return muted;
}

export function isMuted() {
  return muted;
}

function tone({ freq, endFreq, type = 'sine', seconds = 0.2, gain = 0.2, delay = 0 }) {
  if (!context) return;
  const start = context.currentTime + delay;
  const osc = context.createOscillator();
  const amp = context.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, start);
  if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, start + seconds);
  amp.gain.setValueAtTime(0, start);
  amp.gain.linearRampToValueAtTime(gain, start + 0.012);
  amp.gain.exponentialRampToValueAtTime(0.0001, start + seconds);
  osc.connect(amp).connect(master);
  osc.start(start);
  osc.stop(start + seconds + 0.05);
}

function noiseBurst({ seconds = 0.12, gain = 0.15, filterFreq = 900, delay = 0 }) {
  if (!context) return;
  const start = context.currentTime + delay;
  const length = Math.max(1, Math.floor(context.sampleRate * seconds));
  const buffer = context.createBuffer(1, length, context.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
  const source = context.createBufferSource();
  source.buffer = buffer;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = filterFreq;
  const amp = context.createGain();
  amp.gain.value = gain;
  source.connect(filter).connect(amp).connect(master);
  source.start(start);
}

function startAmbient() {
  // A low, slow-breathing drone under everything: two detuned sines through
  // a wandering lowpass, quiet enough to feel rather than hear.
  const oscA = context.createOscillator();
  const oscB = context.createOscillator();
  oscA.type = 'sine';
  oscB.type = 'triangle';
  oscA.frequency.value = 55;
  oscB.frequency.value = 82.4;
  const filter = context.createBiquadFilter();
  filter.type = 'lowpass';
  filter.frequency.value = 220;
  const amp = context.createGain();
  amp.gain.value = 0.035;
  const lfo = context.createOscillator();
  lfo.frequency.value = 0.07;
  const lfoGain = context.createGain();
  lfoGain.gain.value = 90;
  lfo.connect(lfoGain).connect(filter.frequency);
  oscA.connect(filter);
  oscB.connect(filter);
  filter.connect(amp).connect(master);
  oscA.start();
  oscB.start();
  lfo.start();
  ambientNodes = { oscA, oscB, lfo };
}

export function playFootstep(sprinting) {
  noiseBurst({ seconds: 0.07, gain: sprinting ? 0.10 : 0.06, filterFreq: sprinting ? 700 : 520 });
}

export function playBump(strength) {
  tone({ freq: 90, endFreq: 55, type: 'triangle', seconds: 0.14, gain: 0.10 + 0.14 * strength });
  noiseBurst({ seconds: 0.08, gain: 0.08 * strength, filterFreq: 400 });
}

export function playKeyPickup() {
  tone({ freq: 1320, type: 'triangle', seconds: 0.16, gain: 0.16 });
  tone({ freq: 1980, type: 'triangle', seconds: 0.22, gain: 0.12, delay: 0.07 });
}

export function playGateOpen() {
  noiseBurst({ seconds: 0.5, gain: 0.10, filterFreq: 300 });
  tone({ freq: 140, endFreq: 70, type: 'sawtooth', seconds: 0.45, gain: 0.05 });
  tone({ freq: 880, type: 'triangle', seconds: 0.3, gain: 0.10, delay: 0.32 });
}

export function playGateLocked() {
  tone({ freq: 220, type: 'square', seconds: 0.09, gain: 0.05 });
  tone({ freq: 185, type: 'square', seconds: 0.12, gain: 0.05, delay: 0.1 });
}

export function playFlaskPickup() {
  tone({ freq: 520, endFreq: 780, type: 'sine', seconds: 0.25, gain: 0.14 });
  noiseBurst({ seconds: 0.2, gain: 0.04, filterFreq: 2400, delay: 0.05 });
}

export function playChalkMark() {
  noiseBurst({ seconds: 0.09, gain: 0.07, filterFreq: 3200 });
}

export function playCompass() {
  tone({ freq: 1560, type: 'sine', seconds: 0.5, gain: 0.08 });
  tone({ freq: 2340, type: 'sine', seconds: 0.6, gain: 0.05, delay: 0.12 });
}

export function playClick() {
  tone({ freq: 740, type: 'triangle', seconds: 0.06, gain: 0.08 });
}

export function playWinFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5, 1318.5];
  notes.forEach((freq, i) => {
    tone({ freq, type: 'triangle', seconds: 0.55, gain: 0.16, delay: i * 0.11 });
  });
  tone({ freq: 261.63, type: 'sine', seconds: 1.1, gain: 0.12, delay: 0.1 });
  noiseBurst({ seconds: 0.7, gain: 0.03, filterFreq: 5200, delay: 0.3 });
}

export function playLevelStart() {
  tone({ freq: 392, type: 'triangle', seconds: 0.3, gain: 0.10 });
  tone({ freq: 587.33, type: 'triangle', seconds: 0.4, gain: 0.10, delay: 0.12 });
}
