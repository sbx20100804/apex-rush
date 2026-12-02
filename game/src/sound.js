// APEX RUSH — synthesized sound. No audio files: every beep, hum and skid
// is built from oscillators and noise in WebAudio, so the game ships zero
// sound assets and still sounds like a race. M mutes; the engine note rises
// with speed, and a filtered noise burst plays while the tyres slide.

export function makeSound() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineGain: null,
    noise: null,
    noiseGain: null,
    muted: false,
    started: false,
  };
}

/** Create the audio graph on first user gesture (browsers require it). */
export function ensureSound(sound) {
  if (sound.started) return;
  try {
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    const ctx = new Ctx();
    const master = ctx.createGain();
    master.gain.value = sound.muted ? 0 : 0.5;
    master.connect(ctx.destination);
    // Engine: two detuned sawtooth oscillators through a low-pass filter.
    const engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 60;
    const engineOsc2 = ctx.createOscillator();
    engineOsc2.type = 'square';
    engineOsc2.frequency.value = 30;
    const engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 900;
    const engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    engineOsc2.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    engineOsc2.start();
    // Skid: looped white noise through a band-pass filter.
    const buffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i += 1) data[i] = Math.random() * 2 - 1;
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    noise.loop = true;
    const noiseFilter = ctx.createBiquadFilter();
    noiseFilter.type = 'bandpass';
    noiseFilter.frequency.value = 1400;
    noiseFilter.Q.value = 0.8;
    const noiseGain = ctx.createGain();
    noiseGain.gain.value = 0;
    noise.connect(noiseFilter);
    noiseFilter.connect(noiseGain);
    noiseGain.connect(master);
    noise.start();
    sound.ctx = ctx;
    sound.master = master;
    sound.engineOsc = engineOsc;
    sound.engineOsc2 = engineOsc2;
    sound.engineGain = engineGain;
    sound.noiseGain = noiseGain;
    sound.started = true;
  } catch {
    // No audio device, or the browser refused: the game plays on silently.
  }
}

/** Engine pitch and skid volume follow the player's car each frame. */
export function updateEngine(sound, speedKmh, drifting, racing) {
  if (!sound.started || !sound.ctx) return;
  const t = sound.ctx.currentTime;
  const rpm = 55 + (speedKmh / 250) * 165;
  sound.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
  sound.engineOsc2.frequency.setTargetAtTime(rpm * 0.5 + 3, t, 0.05);
  const vol = racing ? 0.05 + (speedKmh / 250) * 0.075 : 0;
  sound.engineGain.gain.setTargetAtTime(vol, t, 0.08);
  sound.noiseGain.gain.setTargetAtTime(drifting ? 0.09 : 0, t, 0.06);
}

/** Short beep: the countdown lights and the GO signal. */
export function beep(sound, freq, seconds, when = 0) {
  if (!sound.started || !sound.ctx || sound.muted) return;
  const ctx = sound.ctx;
  const t = ctx.currentTime + when;
  const osc = ctx.createOscillator();
  osc.type = 'sine';
  osc.frequency.value = freq;
  const gain = ctx.createGain();
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(0.25, t + 0.02);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain);
  gain.connect(sound.master);
  osc.start(t);
  osc.stop(t + seconds + 0.05);
}

/** Two-note chime when a lap is completed. */
export function lapChime(sound) {
  beep(sound, 660, 0.12);
  beep(sound, 990, 0.22, 0.12);
}

/** Little fanfare arpeggio at the finish. */
export function finishFanfare(sound) {
  [523, 659, 784, 1047].forEach((freq, i) => beep(sound, freq, 0.28, i * 0.13));
}

/** Mute or unmute everything. */
export function setMuted(sound, muted) {
  sound.muted = muted;
  if (sound.master && sound.ctx) {
    sound.master.gain.setTargetAtTime(muted ? 0 : 0.5, sound.ctx.currentTime, 0.03);
  }
}
