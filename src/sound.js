// Everything you hear is made here; there are no sound files.
const Sound = {
  ctx: null, sfx: true, music: false, timer: null,
  wake() { this.ctx ??= new (window.AudioContext || window.webkitAudioContext)(); if (this.ctx.state === 'suspended') this.ctx.resume(); return this.ctx; },
  tone(freq, at, len, { type = 'triangle', gain = 0.12, to = null, cutoff = 2400 } = {}) {
    const c = this.ctx, o = c.createOscillator(), g = c.createGain(), f = c.createBiquadFilter();
    o.type = type; o.frequency.setValueAtTime(freq, at); if (to) o.frequency.exponentialRampToValueAtTime(to, at + len);
    f.type = 'lowpass'; f.frequency.value = cutoff;
    g.gain.setValueAtTime(0.0001, at); g.gain.exponentialRampToValueAtTime(gain, at + 0.012); g.gain.exponentialRampToValueAtTime(0.0001, at + len);
    o.connect(f).connect(g).connect(c.destination); o.start(at); o.stop(at + len + 0.05);
  },
  noise(at, len, freq, gain, q = 1.5) {
    const c = this.ctx, n = Math.floor(c.sampleRate * len), b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 3;
    const s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain();
    s.buffer = b; f.type = 'bandpass'; f.frequency.value = freq; f.Q.value = q; g.gain.value = gain;
    s.connect(f).connect(g).connect(c.destination); s.start(at);
  },
  play(name) {
    if (!this.sfx) return;
    try {
      const t = this.wake().currentTime + 0.01;
      if (name === 'card') this.noise(t, 0.07, 1900, 0.25);
      if (name === 'bell') { this.tone(1320, t, 0.5, { type: 'sine', gain: 0.07 }); this.tone(2640, t, 0.3, { type: 'sine', gain: 0.03, cutoff: 6000 }); }
      if (name === 'ok') this.tone(620, t, 0.12, { gain: 0.07, to: 820 });
      if (name === 'bad') { this.tone(150, t, 0.28, { type: 'sawtooth', gain: 0.1, to: 90, cutoff: 700 }); }
      if (name === 'win') [[0, [220, 277, 330]], [0.16, [220, 277, 330]], [0.32, [262, 330, 392, 523]]].forEach(([d, ch]) => ch.forEach((f) => this.tone(f, t + d, d ? 0.5 : 0.13, { type: 'sawtooth', gain: 0.045, cutoff: 1900 })));
    } catch {}
  },
  // A walking bass, finger snaps and the odd vibraphone chord, in A minor, forever.
  setMusic(on) {
    this.music = on;
    clearInterval(this.timer);
    if (!on) return;
    const c = this.wake(), beat = 60 / 116;
    const walk = [[45, 48, 52, 50], [45, 52, 55, 56], [50, 53, 57, 56], [45, 48, 51, 52], [53, 57, 60, 57], [52, 50, 47, 44], [45, 43, 41, 40], [40, 44, 47, 44]];
    const chords = { 0: [60, 64, 67, 71], 2: [60, 65, 69], 4: [57, 60, 64, 67], 5: [56, 62, 65] };
    const hz = (m) => 440 * 2 ** ((m - 69) / 12);
    let next = c.currentTime + 0.1, n = 0;
    this.timer = setInterval(() => {
      while (next < c.currentTime + 0.4) {
        const bar = Math.floor(n / 4) % 8, b = n % 4;
        this.tone(hz(walk[bar][b]), next, beat * 0.85, { gain: 0.13, cutoff: 520 });
        if (b % 2) this.noise(next, 0.05, 2600, 0.16, 4);
        if (b === 1 && Math.random() < 0.35) this.tone(hz(walk[bar][b]), next + beat * 0.66, beat * 0.25, { gain: 0.07, cutoff: 520 });
        if (b === 1 && chords[bar]) chords[bar].forEach((m, i) => this.tone(hz(m), next + beat * 0.66 + i * 0.012, 1.1, { type: 'sine', gain: 0.022 }));
        next += beat; n++;
      }
    }, 120);
  },
};
