// Procedural WebAudio: engine hum, skid hiss, countdown beeps, finish fanfare.
// Everything is synthesized — no audio files. All calls are guarded so the
// game runs fine where audio is unavailable (headless screenshots included).
export function createAudio() {
  return {
    ctx: null,
    master: null,
    engineOsc: null,
    engineOsc2: null,
    engineGain: null,
    skidSrc: null,
    skidGain: null,
    skidFilter: null,
    ready: false,
  };
}

export function ensureAudio(audio) {
  if (audio.ready) return;
  try {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    const ctx = new AC();
    const master = ctx.createGain();
    master.gain.value = 0.16;
    master.connect(ctx.destination);
    audio.ctx = ctx;
    audio.master = master;
    // Engine: two detuned saws through a lowpass.
    audio.engineOsc = ctx.createOscillator();
    audio.engineOsc.type = 'sawtooth';
    audio.engineOsc.frequency.value = 70;
    audio.engineOsc2 = ctx.createOscillator();
    audio.engineOsc2.type = 'square';
    audio.engineOsc2.frequency.value = 35;
    const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass';
    lp.frequency.value = 900;
    audio.engineGain = ctx.createGain();
    audio.engineGain.gain.value = 0;
    audio.engineOsc.connect(lp);
    audio.engineOsc2.connect(lp);
    lp.connect(audio.engineGain);
    audio.engineGain.connect(master);
    audio.engineOsc.start();
    audio.engineOsc2.start();
    // Skid: looped noise through a bandpass.
    const len = ctx.sampleRate;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    audio.skidSrc = ctx.createBufferSource();
    audio.skidSrc.buffer = buf;
    audio.skidSrc.loop = true;
    audio.skidFilter = ctx.createBiquadFilter();
    audio.skidFilter.type = 'bandpass';
    audio.skidFilter.frequency.value = 1100;
    audio.skidFilter.Q.value = 0.8;
    audio.skidGain = ctx.createGain();
    audio.skidGain.gain.value = 0;
    audio.skidSrc.connect(audio.skidFilter);
    audio.skidFilter.connect(audio.skidGain);
    audio.skidGain.connect(master);
    audio.skidSrc.start();
    audio.ready = true;
  } catch {
    audio.ready = false;
  }
}

export function setEngineSound(audio, speedKmh, throttle, racing) {
  if (!audio.ready) return;
  try {
    const t = audio.ctx.currentTime;
    const rpm = 55 + speedKmh * 1.05 + throttle * 18;
    audio.engineOsc.frequency.setTargetAtTime(rpm, t, 0.05);
    audio.engineOsc2.frequency.setTargetAtTime(rpm * 0.5 + 3, t, 0.05);
    audio.engineGain.gain.setTargetAtTime(racing ? 0.05 + throttle * 0.075 : 0.0, t, 0.08);
  } catch { /* audio is cosmetic */ }
}

export function setSkidSound(audio, on) {
  if (!audio.ready) return;
  try {
    audio.skidGain.gain.setTargetAtTime(on ? 0.11 : 0, audio.ctx.currentTime, 0.06);
  } catch { /* audio is cosmetic */ }
}

export function beep(audio, freq, dur = 0.14) {
  if (!audio.ready) return;
  try {
    const ctx = audio.ctx;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.value = freq;
    g.gain.setValueAtTime(0.5, ctx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + dur);
    osc.connect(g);
    g.connect(audio.master);
    osc.start();
    osc.stop(ctx.currentTime + dur + 0.02);
  } catch { /* audio is cosmetic */ }
}

export function fanfare(audio) {
  if (!audio.ready) return;
  const notes = [523, 659, 784, 1047, 784, 1047];
  notes.forEach((f, i) => {
    setTimeout(() => beep(audio, f, 0.22), i * 130);
  });
}
