// audio.js — all sound is generated with WebAudio: engine hum tied to speed,
// countdown beeps, lap chime, finish jingle. No audio files, no network.

export function createAudio() {
  let ctx = null, engineOsc = null, engineGain = null, muted = false;
  function ensure() {
    if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return true; }
    try {
      ctx = new (window.AudioContext || window.webkitAudioContext)();
      engineOsc = ctx.createOscillator();
      engineGain = ctx.createGain();
      engineOsc.type = 'sawtooth';
      engineOsc.frequency.value = 55;
      engineGain.gain.value = 0;
      const filter = ctx.createBiquadFilter();
      filter.type = 'lowpass'; filter.frequency.value = 420;
      engineOsc.connect(filter); filter.connect(engineGain); engineGain.connect(ctx.destination);
      engineOsc.start();
      return true;
    } catch { return false; }
  }
  function beep(freq, dur, vol, delay = 0) {
    if (muted || !ensure()) return;
    const t = ctx.currentTime + delay;
    const o = ctx.createOscillator(), g = ctx.createGain();
    o.type = 'square'; o.frequency.value = freq;
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(ctx.destination);
    o.start(t); o.stop(t + dur + 0.02);
  }
  return {
    unlock() { ensure(); },
    setMuted(m) { muted = m; if (engineGain) engineGain.gain.value = 0; },
    isMuted() { return muted; },
    engine(speedKmh, racing) {
      if (!ctx || muted) return;
      const target = racing ? 0.035 + Math.min(0.05, speedKmh / 3000) : 0;
      engineGain.gain.setTargetAtTime(target, ctx.currentTime, 0.08);
      engineOsc.frequency.setTargetAtTime(50 + speedKmh * 0.9, ctx.currentTime, 0.08);
    },
    countBeep() { beep(440, 0.16, 0.12); },
    goBeep() { beep(880, 0.4, 0.14); },
    lapChime() { beep(660, 0.12, 0.1); beep(990, 0.18, 0.1, 0.1); },
    finishJingle() { [523, 659, 784, 1046].forEach((f, i) => beep(f, 0.22, 0.11, i * 0.14)); },
  };
}
