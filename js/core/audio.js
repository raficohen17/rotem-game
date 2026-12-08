/**
 * Procedural Web Audio foley — zero audio files, zero network calls.
 *
 * Soft wooden taps, gentle sizzles, liquid glugs, crunches and a magical harp
 * on code unlock. No background music loop, a prominent persistent Mute button,
 * and automatic suspend whenever the app goes to the background.
 */

export const MUTED_KEY = 'rotem.muted';

export const CUES = [
  'tap', 'drop', 'switch', 'pour', 'munch',
  'sizzle', 'ovenDing', 'shower', 'purr', 'cheer', 'unlockHarp',
];

/**
 * @param {{getItem(k: string): string|null, setItem(k: string, v: string): void}} [backend]
 * @param {Function|null} [AudioCtor] injected for tests; defaults to browser AudioContext
 */
export function createAudio(backend = null, AudioCtor = defaultAudioCtor()) {
  let muted = loadMuted(backend);
  let ctx = null;
  let noiseBuf = null;

  function ensureContext() {
    if (muted || !AudioCtor) return null;
    if (!ctx) {
      try {
        ctx = new AudioCtor();
      } catch {
        return null;
      }
    }
    return ctx;
  }

  function ensureNoise(ac) {
    if (noiseBuf) return noiseBuf;
    const len = Math.max(1, Math.floor(ac.sampleRate * 0.35));
    const buf = ac.createBuffer(1, len, ac.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < len; i += 1) data[i] = Math.random() * 2 - 1;
    noiseBuf = buf;
    return buf;
  }

  function jitter(base) {
    return base * (0.94 + Math.random() * 0.12);
  }

  function tone(ac, type, freqStart, freqEnd, start, dur, vol) {
    const osc = ac.createOscillator();
    const gain = ac.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freqStart, start);
    if (freqEnd !== freqStart) {
      osc.frequency.exponentialRampToValueAtTime(Math.max(20, freqEnd), start + dur);
    }
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + Math.min(0.012, dur * 0.25));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    osc.connect(gain);
    gain.connect(ac.destination);
    osc.start(start);
    osc.stop(start + dur + 0.02);
  }

  function noise(ac, freq, q, start, dur, vol) {
    const src = ac.createBufferSource();
    src.buffer = ensureNoise(ac);
    const filter = ac.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.setValueAtTime(freq, start);
    filter.Q.setValueAtTime(q, start);
    const gain = ac.createGain();
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.linearRampToValueAtTime(vol, start + Math.min(0.02, dur * 0.3));
    gain.gain.exponentialRampToValueAtTime(0.0001, start + dur);
    src.connect(filter);
    filter.connect(gain);
    gain.connect(ac.destination);
    src.start(start);
    src.stop(start + dur + 0.02);
  }

  const synth = {
    tap(ac, t) {
      tone(ac, 'triangle', jitter(440), jitter(540), t, 0.065, 0.09);
    },
    drop(ac, t) {
      tone(ac, 'sine', jitter(185), jitter(96), t, 0.095, 0.14);
      tone(ac, 'triangle', jitter(320), jitter(210), t, 0.045, 0.05);
    },
    switch(ac, t) {
      tone(ac, 'triangle', jitter(660), jitter(460), t, 0.05, 0.09);
    },
    pour(ac, t) {
      tone(ac, 'sine', jitter(320), jitter(470), t, 0.075, 0.08);
      tone(ac, 'sine', jitter(420), jitter(610), t + 0.07, 0.085, 0.08);
    },
    munch(ac, t) {
      noise(ac, jitter(1400), 1.6, t, 0.075, 0.11);
      tone(ac, 'sine', jitter(210), jitter(130), t + 0.02, 0.06, 0.07);
    },
    sizzle(ac, t) {
      noise(ac, jitter(3200), 1.1, t, 0.22, 0.055);
    },
    ovenDing(ac, t) {
      tone(ac, 'sine', 880, 880, t, 0.36, 0.1);
      tone(ac, 'sine', 1760, 1760, t + 0.015, 0.28, 0.045);
    },
    shower(ac, t) {
      noise(ac, jitter(2200), 0.8, t, 0.24, 0.06);
    },
    purr(ac, t) {
      tone(ac, 'triangle', jitter(145), jitter(165), t, 0.13, 0.07);
      tone(ac, 'triangle', jitter(160), jitter(135), t + 0.13, 0.15, 0.06);
    },
    cheer(ac, t) {
      [523.25, 659.25, 783.99, 1046.5].forEach((f, i) => {
        tone(ac, 'triangle', f, f, t + i * 0.065, 0.18, 0.085);
      });
    },
    unlockHarp(ac, t) {
      [523.25, 659.25, 783.99, 987.77, 1174.66, 1567.98].forEach((f, i) => {
        tone(ac, 'sine', f, f, t + i * 0.058, 0.26, 0.09);
      });
    },
  };

  return {
    isMuted: () => muted,

    setMuted(next) {
      muted = Boolean(next);
      saveMuted(backend, muted);
      if (muted && ctx?.state === 'running') {
        try { ctx.suspend(); } catch { /* ignore */ }
      }
      return muted;
    },

    toggleMute() {
      const next = this.setMuted(!muted);
      if (!next) {
        this.resume();
        this.play('tap');
      }
      return next;
    },

    /** Safe mobile unlock: call inside a pointerdown handler. */
    resume() {
      const ac = ensureContext();
      if (ac?.state === 'suspended') {
        try { ac.resume(); } catch { /* ignore */ }
      }
    },

    /** Auto-suspend when the phone locks or the tab goes to the background. */
    suspend() {
      if (ctx?.state === 'running') {
        try { ctx.suspend(); } catch { /* ignore */ }
      }
    },

    play(cue) {
      if (muted || !(cue in synth)) return false;
      const ac = ensureContext();
      if (!ac) return false;
      try {
        if (ac.state === 'suspended') ac.resume();
        synth[cue](ac, ac.currentTime);
        return true;
      } catch {
        return false;
      }
    },
  };
}

function defaultAudioCtor() {
  if (typeof globalThis === 'undefined') return null;
  return globalThis.AudioContext ?? globalThis.webkitAudioContext ?? null;
}

function loadMuted(backend) {
  try {
    return backend?.getItem?.(MUTED_KEY) === '1';
  } catch {
    return false;
  }
}

function saveMuted(backend, muted) {
  try {
    backend?.setItem?.(MUTED_KEY, muted ? '1' : '0');
  } catch {
    /* ignore */
  }
}
