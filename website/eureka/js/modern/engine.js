// The sound of a car of 2026, made from recordings only: it starts, idles, pulls away, honks, skids and shuts off.
// Two loops play together, the idle and the engine under way, and follow the revs. Each loop is a stretch at a steady
// speed of the engine, held at one pitch, so that it never seems to rev up and down by itself. `rpm` is that speed,
// and `low` and `high` how far the pitch may go. docs/eureka.md says where every clip was cut.
export const VOICES = {
  // a gasoline V8 pickup, for the pickups, crossovers and vans
  pickup: { start: 'pickup-start', idle: ['pickup-idle', 700], drive: ['pickup-drive', 2300], off: 'pickup-off' },
  // a small four-cylinder catching, for the sedans; on the road they sound like any other gasoline car
  small: { start: 'prius-start', idle: ['prius-idle', 1100], drive: ['pickup-drive', 1800], off: 'pickup-off' },
  // the hidden supercar: a twin-turbo V8 behind the seats
  super: { start: 'mclaren-start', idle: ['mclaren-cruise', 3700], drive: ['mclaren-pull', 4050], off: null, loud: 1.25, low: .5, high: 1.9 },
};

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export class ModernEngine {
  /** `sound` is the RideSound that owns the audio context and keeps the decoded clips. */
  constructor(sound, voice = VOICES.pickup) {
    const ctx = this.ctx = sound.ctx;
    Object.assign(this, { sound, voice, out: sound.out, loud: voice.loud ?? 1 });
    for (const name of [voice.start, voice.idle[0], voice.drive[0], voice.off, 'horn', 'skid']) if (name) sound.load(name);
    this.gain = ctx.createGain(); this.gain.connect(this.out);
    const begin = ctx.currentTime;
    // The engine catches and settles, and only then do the loops take over.
    const started = voice.start ? sound.load(voice.start).then((buffer) => {
      if (!buffer || this.stopped || ctx.state === 'closed' || ctx.currentTime - begin > 1.5) return 0; // too late to crank: just run
      this.starter = this.shot(buffer, .55 * this.loud, this.gain);
      return Math.max(0, buffer.duration - .55);
    }) : Promise.resolve(0);
    started.then((after) => {
      this.from = ctx.currentTime + after; // both loops take over together, however late either arrives
      this.idle = this.loop(voice.idle[0]);
      this.drive = this.loop(voice.drive[0]);
      this.skid = this.loop('skid');
    });
  }

  /** Play a clip once on this car's own audio context, which may outlive the ride for a moment. */
  shot(buffer, level, to = this.out) {
    const { ctx } = this;
    if (ctx.state === 'closed') return null;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buffer; g.gain.value = level; s.connect(g).connect(to); s.start();
    return s;
  }

  /** A recording that loops between its margins (see the clips' notes), silent until `update` turns it up. */
  loop(name) {
    const { ctx, sound } = this, layer = { gain: ctx.createGain(), source: null };
    layer.gain.gain.value = 0; layer.gain.connect(this.gain);
    sound.load(name).then((buffer) => {
      if (!buffer || this.stopped || ctx.state === 'closed') return;
      const s = layer.source = ctx.createBufferSource();
      s.buffer = buffer; s.loop = true; s.loopStart = .1; s.loopEnd = buffer.duration - .1;
      layer.from = Math.max(ctx.currentTime, this.from);
      s.connect(layer.gain); s.start(layer.from, .1);
    });
    return layer;
  }

  update(m, throttle, t) {
    if (!this.idle) return;
    const v = Math.abs(m.speed), revs = Math.max(m.form.idle ?? 740, m.revs), [, idleRpm] = this.voice.idle, [, driveRpm] = this.voice.drive;
    const ease = (p, value, s = .08) => p.setTargetAtTime(value, t, s);
    const ready = (layer) => layer.source && t >= layer.from - .05;
    // Under way the engine pulls and the tires roll; standing, it idles.
    const under = clamp(v / 30 + (throttle ? .45 : 0), 0, 1), loud = this.loud;
    const { low = .9, high = 1.6 } = this.voice;
    if (ready(this.idle)) { ease(this.idle.source.playbackRate, clamp(revs / idleRpm, low, Math.min(1.45, high))); ease(this.idle.gain.gain, (.36 - .3 * under) * loud); }
    if (ready(this.drive)) { ease(this.drive.source.playbackRate, clamp(revs / driveRpm, Math.min(.62, low), high)); ease(this.drive.gain.gain, (throttle ? .4 : .26) * under * loud); }
    if (this.skid.source) ease(this.skid.gain.gain, m.lift ? 0 : clamp((Math.abs(m.side) - 8) * .022, 0, .3), .05);
  }

  horn() { this.sound.clips.get('horn')?.then((buffer) => { if (buffer && !this.stopped) this.shot(buffer, .42); }); }

  /** The visitor gets out: the engine dies down, and a pickup's shuts off with a shudder. Returns the seconds that takes. */
  stop() {
    const { ctx } = this, t = ctx.currentTime;
    this.stopped = true;
    this.gain.gain.setTargetAtTime(0, t, .09);
    this.starter?.stop(t + .3);
    const off = this.voice.off && this.sound.clips.get(this.voice.off);
    off?.then((buffer) => { if (buffer && ctx.state !== 'closed') this.shot(buffer, .5 * this.loud); });
    return off ? 2.5 : .6;
  }
}
