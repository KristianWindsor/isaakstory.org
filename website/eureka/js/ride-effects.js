import * as THREE from 'three';
import { clamp } from './kit.js';

// One batch of fading dust or powder kicked up by the rear tyres or hooves.
export class Trail extends THREE.Points {
  constructor(life, snow) {
    const n = 88, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('age', new THREE.BufferAttribute(new Float32Array(n).fill(2), 1));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { size: { value: 0 }, color: { value: new THREE.Color(snow ? 0xe6eff4 : 0xc89e6b) } },
      vertexShader: `
        attribute float age;
        uniform float size;
        varying float t;
        void main() {
          t = age;
          vec4 p = modelViewMatrix * vec4(position + vec3(age * 1.6, age * 2.7, 0.), 1.);
          gl_Position = projectionMatrix * p;
          gl_PointSize = clamp(size * (0.8 + age * 4.5) / max(1., -p.z), 1., 180.);
        }`,
      fragmentShader: `
        uniform vec3 color;
        varying float t;
        void main() {
          float d = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4(color, .37 * (1. - smoothstep(.1, 1., d)) * (1. - smoothstep(.1, 1., t)));
          #include <colorspace_fragment>
        }`,
    });
    super(g, material);
    this.frustumCulled = false;
    this.cursor = this.remaining = 0;
    life.add(this);
  }

  update(dt, m, life) {
    const { age, position } = this.geometry.attributes;
    const pace = Math.abs(m.speed);
    this.material.uniforms.size.value = innerHeight * Math.min(2, devicePixelRatio);
    for (let i = 0; i < age.count; i++) age.array[i] += dt * .86;
    this.remaining += dt * Math.min(76, Math.max(0, pace - 7) * .7 + Math.abs(m.side) * 3);
    const dx = -Math.sin(m.yaw), dz = -Math.cos(m.yaw);
    while (this.remaining >= 1) {
      const i = this.cursor++ % age.count;
      const u = (m.car ? -4.15 : -2) - this.remaining * Math.sign(m.speed) * .68;
      const v = (m.car ? 2.34 : .46) * (i % 2 ? -1 : 1) + Math.random() - .5;
      const x = m.x + dx * u - dz * v, z = m.z + dz * u + dx * v;
      position.setXYZ(i, x, life.h(x, z) + .45 + Math.random() * .55, z);
      age.array[i] = Math.random() * .12;
      this.remaining--;
    }
    position.needsUpdate = age.needsUpdate = true;
  }

  dispose() {
    this.removeFromParent();
    this.geometry.dispose();
    this.material.dispose();
  }
}

// Synthesise only while riding. Engine pulses follow RPM, and clops are
// fired by the same footfall clock as the animated legs.
export class RideSound {
  start(car) {
    if (this.ctx || this.muted || !globalThis.AudioContext) return;
    const ctx = this.ctx = new AudioContext();
    this.out = ctx.createGain();
    this.out.gain.value = .23;
    this.out.connect(ctx.destination);
    const noise = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    this.noise = noise;
    const data = noise.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = 2 * Math.random() - 1;
    const wind = ctx.createBufferSource(), filter = ctx.createBiquadFilter();
    wind.buffer = noise;
    wind.loop = true;
    filter.frequency.value = 950;
    this.wind = ctx.createGain();
    this.wind.gain.value = 0;
    wind.connect(filter).connect(this.wind).connect(this.out);
    wind.start();
    if (car) {
      this.motor = ctx.createOscillator();
      // Two firing pulses per revolution. A little asymmetry gives the idle a burble.
      const wave = ctx.createPeriodicWave(new Float32Array(13),
        Float32Array.of(0, .23, 1, .17, .64, .25, .37, .14, .21, .08, .15, .04, .09));
      this.motor.setPeriodicWave(wave);
      this.motor.frequency.value = 9;
      this.engine = ctx.createGain();
      this.engine.gain.value = 0;
      this.motor.connect(this.engine).connect(this.out);
      this.motor.start();
    }
    this.beat = 0;
    this.bump = this.lastHorn = -1;
  }

  pulse(a, b, duration, volume, delay = 0, type = 'sine', destination = this.out) {
    const ctx = this.ctx, osc = ctx.createOscillator(), gain = ctx.createGain();
    const t = ctx.currentTime + delay;
    osc.type = type;
    osc.frequency.setValueAtTime(a, t);
    osc.frequency.exponentialRampToValueAtTime(b, t + duration);
    gain.gain.setValueAtTime(0, t);
    gain.gain.linearRampToValueAtTime(volume, t + .008);
    gain.gain.exponentialRampToValueAtTime(.001, t + duration);
    osc.connect(gain).connect(destination);
    osc.start(t);
    osc.stop(t + duration);
  }

  call(car) {
    if (!this.ctx || this.ctx.currentTime - this.lastHorn < .56) return;
    this.lastHorn = this.ctx.currentTime;
    if (car) {
      for (const f of [282, 354]) {
        this.pulse(f * .78, f, .18, .32, 0, 'sawtooth');
        this.pulse(f, f * .58, .47, .42, .12, 'sawtooth');
      }
    } else {
      this.pulse(485, 1030, .34, .32, 0, 'triangle');
      for (let i = 0; i < 7; i++) this.pulse(935 - i * 63, 660 - i * 57, .19, .27 - .024 * i, .14 + i * .085, 'triangle');
    }
  }

  crash(car, short) {
    if (!this.ctx) return;
    this.pulse(car ? 165 : 95, 31, .54, 1.3, 0, 'triangle');
    if (short) return;
    const ctx = this.ctx;
    // Fade scheduled whistles and voices together when the driver skips
    // the landing, leaving the motor and user-operated horn alone.
    this.crowd = ctx.createGain();
    this.crowd.connect(this.out);
    if (car) {
      const blast = ctx.createBufferSource(), filter = ctx.createBiquadFilter(), gain = ctx.createGain();
      blast.buffer = this.noise;
      filter.frequency.setValueAtTime(2900, ctx.currentTime);
      filter.frequency.exponentialRampToValueAtTime(130, ctx.currentTime + .64);
      gain.gain.setValueAtTime(1.2, ctx.currentTime);
      gain.gain.exponentialRampToValueAtTime(.001, ctx.currentTime + .85);
      blast.connect(filter).connect(gain).connect(this.out);
      blast.start();
    } else this.call(false);
    this.pulse(155, 980, .87, .38, .14, 'sine', this.crowd);
    this.pulse(1050, 105, .94, .23, 1.12, 'sine', this.crowd);
    // Staggered, vowel-filtered yelps from the neighbors.
    for (let i = 0; i < 11; i++) {
      const voice = ctx.createOscillator(), throat = ctx.createBiquadFilter(), envelope = ctx.createGain();
      const t = ctx.currentTime + .34 + i * .22, f = 210 + (i * 137 % 280);
      voice.type = 'sawtooth';
      voice.frequency.setValueAtTime(f, t);
      voice.frequency.exponentialRampToValueAtTime(f * 1.62, t + .14);
      voice.frequency.exponentialRampToValueAtTime(f * .89, t + .62);
      throat.type = 'bandpass';
      throat.frequency.value = 820 + (i % 3) * 185;
      throat.Q.value = 2.6;
      envelope.gain.setValueAtTime(0, t);
      envelope.gain.linearRampToValueAtTime(.23, t + .095);
      envelope.gain.exponentialRampToValueAtTime(.001, t + .65);
      voice.connect(throat).connect(envelope).connect(this.crowd);
      voice.start(t);
      voice.stop(t + .68);
    }
  }

  land(i) {
    if (!this.ctx) return;
    this.pulse(120, 32, .35, .94 / (i + 1), 0, 'sine', this.crowd);
    this.pulse(92 + 75 * i, 427 + i * 150, .32, .4 / (i + 1), .034, 'triangle', this.crowd);
  }

  endCrash() {
    this.crowd?.gain.setTargetAtTime(0, this.ctx.currentTime, .012);
    this.crowd = undefined;
  }

  update(m, throttle) {
    if (!this.ctx) return;
    const t = this.ctx.currentTime;
    this.wind.gain.setTargetAtTime(clamp(Math.abs(m.speed) / 170, 0, .7), t, .08);
    if (m.car) {
      this.motor.frequency.setTargetAtTime(Math.max(7, m.revs / 60 + Math.sin(t * 19) * .33), t, .028);
      this.engine.gain.setTargetAtTime(throttle ? .56 : .24, t, .06);
    } else {
      for (const beat of m.gait.beats) {
        if (Math.floor(m.phase - beat) > Math.floor(this.beat - beat)) {
          this.pulse(144, 53, .12, .74);
          this.pulse(620, 285, .053, .31, .012, 'triangle');
        }
      }
      this.beat = m.phase;
    }
    if (m.impact > 8 && t - this.bump > .4) {
      this.pulse(125, 32, .27, .8, 0, 'triangle');
      this.bump = t;
    }
  }

  stop() {
    this.endCrash();
    this.ctx?.close();
    this.ctx = null;
    this.noise = null;
  }
}
