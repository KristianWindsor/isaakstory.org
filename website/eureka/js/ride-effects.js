import * as THREE from 'three';
import { bounced } from './bounce.js';
import { air } from './materials.js';

// One batch of fading dust or powder kicked up by the rear tyres or hooves.
export class Trail extends THREE.Points {
  constructor(life, snow) {
    const n = 88, g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    g.setAttribute('age', new THREE.BufferAttribute(new Float32Array(n).fill(2), 1));
    const material = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false,
      uniforms: { size: { value: 0 }, fine: air.uFine, color: { value: new THREE.Color(snow ? 0xe6eff4 : 0xc89e6b) }, sun: air.uSunlight, sky: bounced.uHeaven },
      vertexShader: `
        attribute float age;
        uniform float size, fine;
        varying float t;
        void main() {
          t = age;
          vec4 p = modelViewMatrix * vec4(position + vec3(age * 1.6, age * 2.7, 0.), 1.);
          gl_Position = projectionMatrix * p;
          gl_PointSize = clamp(size * fine * (0.8 + age * 4.5) / max(1., -p.z), 1., 180.);
        }`,
      fragmentShader: `
        uniform vec3 color, sun, sky;
        varying float t;
        void main() {
          float d = length(gl_PointCoord - .5) * 2.;
          gl_FragColor = vec4(color * (sun * .1 + sky * 2.), .37 * (1. - smoothstep(.1, 1., d)) * (1. - smoothstep(.1, 1., t)));
          #include <tonemapping_fragment>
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
    const paved = life.paved?.(m.x, m.z); // tires raise no dust from asphalt or concrete
    this.remaining += paved ? 0 : dt * Math.min(76, Math.max(0, pace - 7) * .7 + Math.abs(m.side) * 3);
    const dx = -Math.sin(m.yaw), dz = -Math.cos(m.yaw);
    while (this.remaining >= 1) {
      const i = this.cursor++ % age.count;
      const u = (m.car ? -m.form.rear : -2) - this.remaining * Math.sign(m.speed) * .68;
      const v = (m.car ? m.form.track : .46) * (i % 2 ? -1 : 1) + Math.random() - .5;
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
