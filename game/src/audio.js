// All sound is synthesised with WebAudio: a puttering engine whose pitch
// follows the throttle, a bright chime for a threaded ring, a thud for a
// scrape, and a little whistle as a parcel falls. No audio files at all.

export function createAudio() {
  let ctx = null;
  let master = null;
  let engineOsc = null;
  let engineGain = null;
  let engineFilter = null;
  let muted = false;

  function ensure() {
    if (ctx) {
      if (ctx.state === 'suspended') ctx.resume();
      return true;
    }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return false;
    ctx = new AC();
    master = ctx.createGain();
    master.gain.value = muted ? 0 : 0.55;
    master.connect(ctx.destination);
    return true;
  }

  function startEngine() {
    if (!ensure() || engineOsc) return;
    engineOsc = ctx.createOscillator();
    engineOsc.type = 'sawtooth';
    engineOsc.frequency.value = 62;
    const sub = ctx.createOscillator();
    sub.type = 'square';
    sub.frequency.value = 31;
    engineFilter = ctx.createBiquadFilter();
    engineFilter.type = 'lowpass';
    engineFilter.frequency.value = 420;
    engineGain = ctx.createGain();
    engineGain.gain.value = 0;
    engineOsc.connect(engineFilter);
    sub.connect(engineFilter);
    engineFilter.connect(engineGain);
    engineGain.connect(master);
    engineOsc.start();
    sub.start();
    engineOsc._sub = sub;
  }

  // Called every frame while flying; speedRatio is 0..1 across the envelope.
  function updateEngine(speedRatio, flying) {
    if (!ctx || !engineOsc) return;
    const t = ctx.currentTime;
    const freq = 54 + speedRatio * 58;
    engineOsc.frequency.setTargetAtTime(freq, t, 0.08);
    engineOsc._sub.frequency.setTargetAtTime(freq / 2, t, 0.08);
    engineFilter.frequency.setTargetAtTime(340 + speedRatio * 620, t, 0.1);
    engineGain.gain.setTargetAtTime(flying ? 0.05 + speedRatio * 0.045 : 0, t, 0.15);
  }

  function tone(freq, dur, type, vol, slideTo) {
    if (!ensure()) return;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    gain.gain.setValueAtTime(vol, t);
    gain.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(gain);
    gain.connect(master);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  function noiseBurst(dur, vol, cutoff) {
    if (!ensure()) return;
    const len = Math.floor(ctx.sampleRate * dur);
    const buffer = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / len);
    const src = ctx.createBufferSource();
    src.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = cutoff;
    const gain = ctx.createGain();
    gain.gain.value = vol;
    src.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    src.start();
  }

  return {
    unlock() {
      ensure();
    },
    startEngine,
    updateEngine,
    ringChime(combo) {
      const base = 660 + Math.min(combo, 8) * 55;
      tone(base, 0.34, 'sine', 0.22);
      tone(base * 1.5, 0.42, 'sine', 0.16);
      tone(base * 2, 0.5, 'triangle', 0.1);
    },
    missBuzz() {
      tone(196, 0.32, 'square', 0.07, 147);
    },
    scrape() {
      noiseBurst(0.4, 0.5, 900);
      tone(82, 0.4, 'sawtooth', 0.2, 49);
    },
    dropWhistle() {
      tone(1180, 0.7, 'sine', 0.06, 420);
    },
    dropHit() {
      tone(523, 0.3, 'triangle', 0.2);
      tone(784, 0.45, 'triangle', 0.18);
      tone(1046, 0.6, 'sine', 0.14);
    },
    click() {
      tone(880, 0.08, 'triangle', 0.12);
    },
    fanfare() {
      [523, 659, 784, 1046].forEach((f, i) => {
        setTimeout(() => tone(f, 0.55, 'triangle', 0.18), i * 130);
      });
    },
    setMuted(value) {
      muted = value;
      if (master) master.gain.value = muted ? 0 : 0.55;
    },
    get muted() {
      return muted;
    },
  };
}
