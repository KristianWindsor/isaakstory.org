import * as THREE from 'three';
import { Figure, person } from './figures.js';
import { lerp, seeded, smooth } from './kit.js';
import { bounced } from './bounce.js';
import { air } from './materials.js';

// Trace routes out from the collision on open ground. A path ends next
// to a wall, so reversing it brings a neighbor out from that building.
function routes(life, x, z, random) {
  const paths = [], queue = [{ x, z, depth: 0 }], visited = new Set([0]), standing = new Set();
  const step = 4;
  for (const node of queue) {
    if (node.depth >= 26) continue;
    let edge = false;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const a = node.x + dx * step, b = node.z + dz * step;
      if (life.site.at(a, b, true)) { edge = true; continue; }
      const key = Math.round((a - x) / step) * 100 + Math.round((b - z) / step);
      if (visited.has(key)) continue;
      visited.add(key);
      queue.push({ x: a, z: b, depth: node.depth + 1, parent: node });
    }
    if (!edge || node.depth < 7 || paths.some(([p]) => Math.hypot(p.x - node.x, p.z - node.z) < 6)) continue;
    const end = Math.floor(random.range(2, 6)), path = [];
    for (let p = node; p.depth >= end; p = p.parent) path.push(p);
    // Routes often join on the same sidewalk. Give each onlooker a spot.
    while (path.length > 2 && standing.has(path.at(-1))) path.pop();
    standing.add(path.at(-1));
    paths.push(path);
  }
  return paths.slice(0, 26);
}

export class Neighbors extends THREE.Group {
  constructor(life, x, z) {
    super();
    const random = seeded('neighbors');
    const paths = routes(life, x, z, random);
    this.runners = [];
    for (let i = 0; i < 3; i++) {
      const group = paths.filter((_, k) => k % 3 === i);
      if (!group.length) continue;
      const m = new Figure();
      // Neighbors of 2026 come out in the clothes of 2026.
      if (life.dress) life.dress(m, { outfit: ['jeans', 'blouse', 'shorts'][i], alarmed: true });
      else person(m, 0, 0, 0, { woman: i === 1, hat: i !== 0, alarmed: true });
      const geometry = m.geometry();
      geometry.setAttribute('gait', new THREE.Float32BufferAttribute(m.gait, 3));
      const speed = new Float32Array(group.length * 2);
      geometry.setAttribute('stride', new THREE.InstancedBufferAttribute(speed, 2));
      const mesh = new THREE.InstancedMesh(geometry, life.material, group.length);
      mesh.frustumCulled = false;
      mesh.receiveShadow = true;
      group.forEach((path, j) => {
        for (const p of path) p.y ??= life.h(p.x, p.z);
        const delay = random.range(.1, .8);
        speed[j * 2] = random.range(10, 15);
        speed[j * 2 + 1] = random() * 6;
        this.runners.push({ mesh, path, index: j, delay, size: random.range(.91, 1.09),
          person: true, dx: 1, dz: 0, half: .6, width: .6 });
        mesh.setColorAt(j, new THREE.Color(random.pick([0x934f31, 0x514134, 0x2f4556, 0x777058, 0x624050, 0x31564c])));
      });
      this.add(mesh);
    }
    this.pose = new THREE.Object3D();
    life.fixtures.push(...this.runners);
    life.add(this);
  }

  update(t) {
    const pose = this.pose;
    for (const runner of this.runners) {
      if (runner.flying) continue;
      const { mesh, path, index, delay, size } = runner;
      const start = t - delay, retreat = t - 3.1 - delay * .42;
      const d = Math.min(path.length - 1, Math.max(0, start * 7.4)) * (1 - smooth(0, 1.4, retreat));
      const k = Math.min(Math.floor(d), path.length - 2), a = path[k], b = path[k + 1];
      const bounce = Math.abs(Math.sin(7 * start)) * .56 + 1.65 * Math.max(0, 1 - ((t - 2.31) / .22) ** 2);
      pose.position.set(lerp(a.x, b.x, d - k), lerp(a.y, b.y, d - k) + bounce, lerp(a.z, b.z, d - k));
      pose.rotation.y = Math.atan2(a.z - b.z, b.x - a.x) + (retreat > 0 ? Math.PI : 0);
      pose.rotation.x = Math.sin(start * 9) * .13;
      pose.scale.setScalar(size * smooth(0, .15, start) * (1 - smooth(1.22, 1.4, retreat)));
      pose.updateMatrix();
      mesh.setMatrixAt(index, pose.matrix);
      mesh.instanceMatrix.needsUpdate = true;
      runner.x = pose.scale.x > .8 ? pose.position.x : Infinity;
      runner.z = pose.position.z;
      runner.lift = bounce;
    }
  }
  dispose() {
    this.parent.fixtures = this.parent.fixtures.filter(q => !this.runners.includes(q));
    this.removeFromParent();
    for (const mesh of this.children) { mesh.geometry.dispose(); mesh.dispose(); }
  }
}

// A burst of flame and soot from the engine, or a cloud of dirt and
// straw at the horse's feet. Emit separate dust rings at actual contacts.
export class Burst extends THREE.Mesh {
  constructor(life, x, y, z, car, ring = false) {
    const random = seeded('blast'), g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1,-1,0, 1,-1,0, 1,1,0, -1,1,0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const velocity = [], params = [];
    for (let i = 0; i < (ring ? 40 : 94); i++) {
      const spark = !ring && i < 45, a = random() * Math.PI * 2;
      const radius = ring ? 25 : spark ? 42 : 17;
      const v = radius * random.range(.25, 1);
      velocity.push(Math.cos(a) * v, ring ? 3 : spark ? random.range(12, 44) : random.range(4, 21), Math.sin(a) * v);
      params.push(random() * .18, spark ? 1 : random.range(.85, 1.58),
        spark ? .37 : random.range(3.2, 6.4), car && !ring ? 1 : 0);
    }
    g.instanceCount = params.length / 4;
    g.setAttribute('velocity', new THREE.InstancedBufferAttribute(new Float32Array(velocity), 3));
    g.setAttribute('params', new THREE.InstancedBufferAttribute(new Float32Array(params), 4));
    const material = new THREE.ShaderMaterial({
      uniforms: { clock: { value: 0 }, noiseMap: air.uNoise, sun: air.uSunlight, sky: bounced.uHeaven },
      transparent: true, depthWrite: false,
      vertexShader: `
        attribute vec3 velocity;
        attribute vec4 params;
        uniform float clock;
        varying vec2 uv0;
        varying float age, hot, spark, seed;
        void main() {
          float elapsed = clock - params.x;
          age = elapsed / params.y;
          hot = params.w;
          seed = velocity.x;
          spark = step(params.z, .5);
          float t = clamp(elapsed, 0., params.y);
          vec3 at = velocity * t;
          at.y -= spark * 22. * t * t;
          vec4 p = modelViewMatrix * vec4(at, 1.);
          float radius = params.z * mix(1. + t, 1., spark);
          p.xy += position.xy * radius * vec2(1., 1. + .6 * spark);
          uv0 = position.xy;
          gl_Position = projectionMatrix * p;
        }`,
      fragmentShader: `
        uniform sampler2D noiseMap;
        uniform vec3 sun, sky;
        varying vec2 uv0;
        varying float age, hot, spark, seed;
        void main() {
          if (age < 0. || age >= 1.) discard;
          float n = texture2D(noiseMap, uv0 * .21 + seed + age * .28).g;
          float d = length(uv0) + (n - .5) * .59;
          float alpha = (1. - smoothstep(.28, 1., d)) * (1. - smoothstep(.3, 1., age));
          vec3 fire = mix(vec3(1., .78, .16), vec3(1., .12, .01), smoothstep(.1, .85, d + age - spark));
          vec3 smoke = mix(vec3(.033), vec3(.24), n);
          vec3 c = mix(fire, smoke, smoothstep(.19, .53, age + d * .16 - spark));
          vec3 dust = mix(vec3(.35,.21,.09), vec3(.86,.72,.48), n);
          gl_FragColor = vec4(mix(dust * (sun * .09 + sky * 1.7), c * 1.6, hot), alpha * mix(.42, .92, max(hot, spark)));
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    super(g, material);
    this.position.set(x, y + (car ? 3 : 1.3), z);
    this.frustumCulled = false;
    this.renderOrder = 9;
    life.add(this);
  }
  update(t) { this.material.uniforms.clock.value = t; }
  dispose() { this.removeFromParent(); this.material.dispose(); this.geometry.dispose(); }
}
