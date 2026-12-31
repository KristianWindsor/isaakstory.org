/** What a person hit by a ride cries out: the clip, its level and how often. */
const SCREAMS = [['wilhelm', .52, .5], ['funny-1', .72, .25], ['funny-2', .5, .25]];

// Decode only the recordings needed for this ride. Keep the buffers across
// mounts, but never let a late download start playing after mute or exit.
export class RideSound {
  clips = new Map();

  load(name) {
    if (!this.clips.has(name)) {
      const ctx = this.ctx;
      const clip = fetch('/eureka/audio/' + name + '.mp3')
        .then(r => r.ok ? r.arrayBuffer() : Promise.reject())
        .then(data => ctx.decodeAudioData(data))
        .catch(() => { this.clips.delete(name); });
      this.clips.set(name, clip);
    }
    return this.clips.get(name);
  }

  start(car) {
    if (this.ctx || this.muted || !globalThis.AudioContext) return;
    const ctx = this.ctx = new AudioContext();
    // Several roofs can hit the ground at once.
    this.out = ctx.createDynamicsCompressor();
    this.out.threshold.value = -9;
    this.out.knee.value = 5;
    // Lower the whole mix by 6 dB without changing how the compressor responds.
    const master = ctx.createGain();
    master.gain.value = .5;
    this.out.connect(master).connect(ctx.destination);
    this.effects = ctx.createGain();
    this.effects.connect(this.out);
    this.lastCall = this.bump = this.lastLanding = -Infinity;
    this.beat = this.hoof = 0;

    this.modern = car?.engine && new car.engine(this, car.voice); // a car of 2026 brings its own recordings
    if (!this.modern) this.load(car ? 'model-t' : 'gallop').then(buffer => {
      if (!buffer || this.ctx !== ctx) return;
      const loop = this.loop = ctx.createBufferSource();
      loop.buffer = buffer;
      loop.loop = true;
      if (car) {
        // Play the crank once. The running engine is crossfaded at both
        // splice points, with a little extra audio past the second one.
        loop.loopStart = .93;
        loop.loopEnd = 5.045;
      }
      this.volume = ctx.createGain();
      this.volume.gain.value = 0;
      loop.connect(this.volume).connect(this.out);
      loop.start();
    });
    for (const name of [...SCREAMS.map((s) => s[0]), 'collapse', ...(this.modern ? ['crash'] : car ? ['crash', 'klaxon'] : ['hoof', 'whinny'])]) this.load(name);
  }

  async play(name, level, destination = this.effects, offset = 0, duration) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const buffer = await this.clips.get(name);
    if (!buffer || this.ctx !== ctx || ctx.currentTime - t > .5) return;
    const source = ctx.createBufferSource(), gain = ctx.createGain();
    source.buffer = buffer;
    gain.gain.value = level;
    if (duration) gain.gain.setTargetAtTime(0, ctx.currentTime + duration * .72, duration * .055);
    source.connect(gain).connect(destination);
    source.start(0, offset, duration);
  }

  call(car) {
    if (!this.ctx || this.ctx.currentTime - this.lastCall < 1.5) return;
    this.lastCall = this.ctx.currentTime;
    if (this.modern) this.modern.horn();
    else this.play(car ? 'klaxon' : 'whinny', car ? .32 : .44, this.out);
  }

  /** Somebody is hit: half the time the Wilhelm scream, otherwise one of two shorter yelps. */
  scream() {
    let pick = Math.random();
    const [name, level] = SCREAMS.find(([, , share]) => (pick -= share) < 0) ?? SCREAMS[0];
    this.play(name, level);
  }

  crash(car, short) {
    if (car) this.play('crash', .28);
    this.play('collapse', .57, this.effects, 0, short ? 1.35 : undefined);
  }

  land(i, share = 1) {
    if (!this.ctx || this.ctx.currentTime - this.lastLanding < .28) return;
    this.lastLanding = this.ctx.currentTime;
    this.play('collapse', .38 / (i + 1) * share, this.effects, i ? 0 : 1.47, .93);
  }

  /** Somebody else's crash or landing, so many feet away. */
  far(what, feet) {
    const share = 1 / (1 + (feet / 170) ** 2);
    if (share < .04) return;
    if (what === 'crash') this.play('collapse', .5 * share);
    else this.land(1, share);
  }

  endCrash() {
    if (!this.ctx) return;
    this.effects.gain.setTargetAtTime(0, this.ctx.currentTime, .012);
    this.effects = this.ctx.createGain();
    this.effects.connect(this.out);
  }

  update(m, throttle) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime, speed = Math.abs(m.speed);
    if (this.modern) this.modern.update(m, throttle, t);
    else if (m.car) {
      const rpm = Math.max(390, m.revs);
      this.loop?.playbackRate.setTargetAtTime(.69 + rpm / 4900, t, .055);
      this.volume?.gain.setTargetAtTime(throttle ? .4 : .19, t, .06);
    } else {
      const galloping = m.gait.name === 'Gallop' && !m.lift;
      // The recording has about 2.45 strides per second. Match the rate
      // of the animated legs without pitching a walk down several octaves.
      this.loop?.playbackRate.setTargetAtTime(Math.min(2.65, speed / m.gait.length) / 2.45, t, .05);
      this.volume?.gain.setTargetAtTime(galloping ? .96 : 0, t, .025);
      if (!galloping && !m.lift && speed > 0) {
        // The file holds four different 200 ms hoof strikes. At a trot
        // two hooves land together, so play just one accent per pair.
        for (const beat of new Set(m.gait.beats)) {
          if (Math.floor(m.phase - beat) > Math.floor(this.beat - beat)) {
            this.play('hoof', .34 + speed / 140, this.out, this.hoof++ % 4 * .2, .2);
          }
        }
      }
      this.beat = m.phase;
    }
    if (m.impact > 8 && t - this.bump > .4) {
      if (m.wall) this.crash(m.car, true);
      else this.play(m.car ? 'crash' : 'collapse', .24, this.effects, 0, .45);
      this.bump = t;
    }
  }

  /** `gently` lets a car of 2026 shut off before the sound goes. */
  stop(gently = false) {
    if (this.closing) { clearTimeout(this.closing.timer); this.closing.ctx.close().catch(() => {}); this.closing = null; } // muting silences a car still shutting off
    const ctx = this.ctx, wait = gently && this.modern ? this.modern.stop() : 0;
    if (wait) this.closing = { ctx, timer: setTimeout(() => { this.closing = null; ctx.close().catch(() => {}); }, wait * 1000) };
    else ctx?.close().catch(() => {});
    this.ctx = this.loop = this.volume = this.out = this.effects = this.modern = null;
  }
}
