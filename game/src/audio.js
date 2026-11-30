// Sound effects, synthesized with the Web Audio API: no audio files, no network. Created
// lazily on the first user gesture, since browsers block audio before one. Every effect is a
// short oscillator or filtered-noise burst; the fire crackle is a looping noise buffer at low
// volume, and the rain is a softer looping patter while a night rains.

export function createAudio() {
  let ctx = null;
  let master = null;
  let crackle = null;
  let rainLoop = null;

  function ensure() {
    if (ctx !== null) return true;
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return false;
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = 0.35;
      master.connect(ctx.destination);
    } catch {
      return false;
    }
    return true;
  }

  function tone(freq, duration, type, volume, slideTo) {
    if (!ensure() || ctx.state === 'suspended') return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    if (slideTo !== undefined) osc.frequency.exponentialRampToValueAtTime(Math.max(1, slideTo), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(master);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  }

  function noise(duration, volume, filterFreq) {
    if (!ensure() || ctx.state === 'suspended') return;
    const now = ctx.currentTime;
    const length = Math.max(1, Math.floor(ctx.sampleRate * duration));
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = (Math.random() * 2 - 1) * (1 - i / length);
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = filterFreq;
    const gain = ctx.createGain();
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start(now);
  }

  /** A looping filtered-noise source; returns a handle with a stop() that fades it out. */
  function startLoop(filterType, filterFreq, volume) {
    if (!ensure()) return null;
    const length = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, length, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i += 1) data[i] = Math.random() * 2 - 1;
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = filterType;
    filter.frequency.value = filterFreq;
    filter.Q.value = 0.6;
    const gain = ctx.createGain();
    gain.gain.value = volume;
    source.connect(filter);
    filter.connect(gain);
    gain.connect(master);
    source.start();
    return {
      stop() {
        try {
          gain.gain.setValueAtTime(0.0001, ctx.currentTime);
          source.stop(ctx.currentTime + 0.2);
        } catch {
          // Already stopped.
        }
      },
    };
  }

  return {
    /** Call from any user gesture so later effects are allowed to play. */
    unlock() {
      if (ensure() && ctx.state === 'suspended') ctx.resume();
    },
    chop() {
      noise(0.09, 0.5, 900);
      tone(140, 0.08, 'triangle', 0.25, 70);
    },
    pickup() {
      tone(660, 0.09, 'sine', 0.3, 990);
    },
    hit() {
      noise(0.12, 0.5, 1400);
      tone(220, 0.1, 'square', 0.18, 110);
    },
    hurt() {
      tone(180, 0.25, 'sawtooth', 0.3, 60);
    },
    craft() {
      tone(520, 0.12, 'sine', 0.3);
      setTimeout(() => tone(780, 0.16, 'sine', 0.3), 90);
    },
    ignite() {
      noise(0.5, 0.4, 2400);
      tone(320, 0.3, 'sine', 0.2, 640);
    },
    eat() {
      tone(440, 0.08, 'sine', 0.25, 560);
      setTimeout(() => tone(560, 0.1, 'sine', 0.25, 700), 80);
    },
    die() {
      tone(320, 0.35, 'sawtooth', 0.25, 50);
      noise(0.25, 0.3, 500);
    },
    dawn() {
      tone(523, 0.4, 'sine', 0.22);
      setTimeout(() => tone(659, 0.4, 'sine', 0.22), 140);
      setTimeout(() => tone(784, 0.55, 'sine', 0.22), 280);
    },
    dusk() {
      tone(392, 0.35, 'triangle', 0.22, 196);
      setTimeout(() => tone(311, 0.45, 'triangle', 0.2, 155), 160);
    },
    over() {
      tone(220, 0.5, 'triangle', 0.3, 110);
      setTimeout(() => tone(165, 0.7, 'triangle', 0.28, 82), 300);
    },
    /** Start the campfire crackle loop (quiet filtered noise); stop it when no fire is lit. */
    crackleStart() {
      if (crackle !== null) return;
      crackle = startLoop('bandpass', 900, 0.05);
    },
    crackleStop() {
      if (crackle === null) return;
      crackle.stop();
      crackle = null;
    },
    /** Start the rain patter loop; stop it when the night dries up. */
    rainStart() {
      if (rainLoop !== null) return;
      rainLoop = startLoop('highpass', 1600, 0.035);
    },
    rainStop() {
      if (rainLoop === null) return;
      rainLoop.stop();
      rainLoop = null;
    },
  };
}
