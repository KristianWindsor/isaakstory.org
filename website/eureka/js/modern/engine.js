// The sound of a car of 2020, made from tones and noise: a quiet four-cylinder engine, tires on the road and a two-note horn.
export class ModernEngine {
  constructor(ctx, out) {
    this.ctx = ctx; this.out = out;
    const noise = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    const gain = (v, to) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g; };
    const filter = (type, f, q, to) => { const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
    const hiss = (to) => { const s = ctx.createBufferSource(); s.buffer = noise; s.loop = true; s.connect(to); s.start(0, Math.random()); return s; };
    this.motor = gain(0, out); this.muffler = filter('lowpass', 300, .8, this.motor);
    // two firings to a turn of the crank, with softer tones an octave below and above
    this.tones = [[1, 'triangle', .55], [.5, 'sine', .5], [2, 'sawtooth', .10], [3, 'sawtooth', .035]].map(([k, type, v]) => { const o = ctx.createOscillator(); o.type = type; o.frequency.value = 26 * k; o.connect(gain(v, this.muffler)); o.start(); return [o, k]; });
    this.breath = gain(0, out); this.intake = filter('bandpass', 220, .9, this.breath); hiss(this.intake);
    this.road = gain(0, out); this.rubber = filter('bandpass', 420, .5, this.road); hiss(this.rubber);
    this.skid = gain(0, out); hiss(filter('bandpass', 900, 5, this.skid));
  }
  update(m, throttle, t) {
    const v = Math.abs(m.speed), revs = Math.max(740, m.revs), ease = (p, value, s = .07) => p.setTargetAtTime(value, t, s);
    for (const [o, k] of this.tones) ease(o.frequency, revs / 30 * k);
    ease(this.muffler.frequency, 190 + revs * (throttle ? .17 : .08)); ease(this.motor.gain, throttle ? .30 : .13);
    ease(this.intake.frequency, 130 + revs * .09); ease(this.breath.gain, throttle ? .07 : .018);
    ease(this.rubber.frequency, 260 + v * 4.2); ease(this.road.gain, m.lift ? 0 : Math.min(.26, v * .0019)); ease(this.skid.gain, m.lift ? 0 : Math.max(0, Math.min(.16, (Math.abs(m.side) - 7) * .014)));
  }
  horn() {
    const { ctx, out } = this, t = ctx.currentTime, g = ctx.createGain(), f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; f.connect(g); g.connect(out);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(.16, t + .015); g.gain.setValueAtTime(.16, t + .42); g.gain.linearRampToValueAtTime(0, t + .47);
    for (const hz of [415, 519]) { const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = hz; o.connect(f); o.start(t); o.stop(t + .5); }
  }
}
