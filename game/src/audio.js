// Emberwood — every sound the game makes, synthesized in code.
//
// No audio files ship with the game: the chop, the pickup blip, the gloom
// growl, the fire's crackle, the rain and the dawn chime are all oscillators
// and filtered noise built by the Web Audio API at run time. The context is
// created on the first user gesture, and everything here is a no-op until then.

export function createAudio() {
  const api = {
    ctx: null,
    muted: false,
    padNodes: null,
    rainNodes: null,
    fireNodes: null,
  };

  function ensure() {
    if (api.ctx) return api.ctx;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return null;
    api.ctx = new AC();
    return api.ctx;
  }

  function tone(freq, dur, type, gain, slideTo) {
    const ctx = ensure();
    if (!ctx || api.muted) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const amp = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(slideTo, now + dur);
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    osc.connect(amp).connect(ctx.destination);
    osc.start(now);
    osc.stop(now + dur + 0.05);
  }

  function noiseBurst(dur, filterFreq, gain, type = 'bandpass') {
    const ctx = ensure();
    if (!ctx || api.muted) return;
    const now = ctx.currentTime;
    const len = Math.max(1, Math.floor(ctx.sampleRate * dur));
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    const filter = ctx.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = filterFreq;
    const amp = ctx.createGain();
    amp.gain.setValueAtTime(gain, now);
    amp.gain.exponentialRampToValueAtTime(0.0001, now + dur);
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start(now);
  }

  // A short wooden knock: the axe biting into a trunk.
  api.chop = () => {
    tone(140, 0.09, 'triangle', 0.25, 70);
    noiseBurst(0.06, 900, 0.18);
  };

  // A bright two-note blip: something went into the pack.
  api.pickup = () => {
    tone(660, 0.08, 'sine', 0.16);
    setTimeout(() => tone(880, 0.1, 'sine', 0.16), 60);
  };

  // A dull thunk: a wall or a torch went up.
  api.build = () => {
    tone(220, 0.12, 'triangle', 0.22, 140);
    noiseBurst(0.08, 500, 0.14);
  };

  // A low snarl, pitched down: a gloom took a swing.
  api.growl = () => tone(90, 0.35, 'sawtooth', 0.1, 55);

  // A soft thud and a falling tone: Ash got hurt.
  api.hurt = () => {
    tone(180, 0.18, 'sawtooth', 0.2, 90);
    noiseBurst(0.1, 300, 0.16);
  };

  // A warm major chime: the sun is up, the glooms are ash.
  api.dawn = () => {
    [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.5, 'sine', 0.14), i * 110));
  };

  // A single soft note: a berry eaten.
  api.eat = () => tone(520, 0.12, 'sine', 0.14, 700);

  // The campfire's crackle: a loop of filtered noise with random pops.
  api.startFire = () => {
    const ctx = ensure();
    if (!ctx || api.fireNodes) return;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const amp = ctx.createGain();
    amp.gain.value = 0.05;
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start();
    api.fireNodes = { src, amp };
  };

  api.stopFire = () => {
    if (!api.fireNodes) return;
    try {
      api.fireNodes.src.stop();
    } catch (e) {
      /* already stopped */
    }
    api.fireNodes = null;
  };

  // Rain: a loop of highpassed noise, quieter than the fire.
  api.startRain = () => {
    const ctx = ensure();
    if (!ctx || api.rainNodes) return;
    const len = ctx.sampleRate * 2;
    const buf = ctx.createBuffer(1, len, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'highpass';
    filter.frequency.value = 1400;
    const amp = ctx.createGain();
    amp.gain.value = 0.035;
    src.connect(filter).connect(amp).connect(ctx.destination);
    src.start();
    api.rainNodes = { src, amp };
  };

  api.stopRain = () => {
    if (!api.rainNodes) return;
    try {
      api.rainNodes.src.stop();
    } catch (e) {
      /* already stopped */
    }
    api.rainNodes = null;
  };

  // A slow ambient pad: two detuned sines a fifth apart, barely there.
  api.startPad = () => {
    const ctx = ensure();
    if (!ctx || api.padNodes) return;
    const amp = ctx.createGain();
    amp.gain.value = 0.028;
    amp.connect(ctx.destination);
    const oscs = [110, 164.8].map((f) => {
      const o = ctx.createOscillator();
      o.type = 'sine';
      o.frequency.value = f;
      o.connect(amp);
      o.start();
      return o;
    });
    api.padNodes = { oscs, amp };
  };

  // Call once on the first click or keypress: unlocks the context.
  api.unlock = () => {
    const ctx = ensure();
    if (ctx && ctx.state === 'suspended') ctx.resume();
  };

  return api;
}
