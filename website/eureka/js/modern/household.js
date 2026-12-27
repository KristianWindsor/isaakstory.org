// The woman on the porch on David Isaak's old lot, and her twelve cats. All of them are made up.
// They move, so they can't be in the town's still shadow map: a small shadow map of their own darkens the ground round the porch.
import * as THREE from 'three';
import { seeded } from '../kit.js';
import { COATS, cats } from './cat.js';
import { Cats } from './cats.js';
import { LAP, Rocker } from './rocker.js';

const FAR = 340, NEAR = 200, VIEW = new THREE.Frustum(), M = new THREE.Matrix4(), S = new THREE.Vector3(), O = new THREE.Vector3();

/** What a cat can't walk through on the ground: walls, trunks and poles, and the street. */
export function hurdles({ site, streets, fixtures }, q) {
  const near = fixtures.filter((f) => Math.abs(f.x - q.x0) < 80 && Math.abs(f.z - q.front) < 80), eaves = (x, z) => x > q.x0 - .2 && x < q.x1 + 1.6 && z > q.front && z < q.front + 2.4 || x > q.x1 + .1 && x < q.x1 + 2.4 && z > q.back - .5 && z < q.front + 2.4;
  return (x, z) => streets.edge(x, z) < 1.3 || near.some((f) => Math.hypot(f.x - x, f.z - z) < f.half + .55) || (!eaves(x, z) && [[0, 0], [.55, 0], [-.55, 0], [0, .55], [0, -.55]].some(([a, b]) => site.at(x + a, z + b, true)));
}

export class Household extends THREE.Group {
  constructor(life, index) {
    super(); const b = life.survey.buildings[index], q = b._porch, small = life.small, rnd = seeded('cats2020'), h = (x, z) => life.h(x, z);
    Object.assign(this, { life, index, yard: new THREE.Sphere(new THREE.Vector3(-312, q.y, 332), 50), light: new THREE.Vector3(), eye: new THREE.Vector3() });
    this.woman = new Rocker(life.plain, { small }); this.woman.stand(q.chair[0], q.y, q.chair[1], -Math.PI / 2);
    this.coats = cats(COATS, small); this.cats = new Cats({ porch: q, h, solid: hurdles(life, q), count: COATS.length, rnd, figures: this.coats, sizes: COATS.map((c) => c.size || 1) });
    this.coats.geometry.boundingSphere = this.yard; this.add(this.woman, this.coats, this.shade(q, h, small));
    for (let i = 0; i < 60; i++) this.live(1 / 30); // let them settle
  }
  live(dt, eye, ride) {
    const { woman } = this; if (eye) S.copy(eye).applyMatrix4(M.copy(woman.world).invert());
    woman.update(dt, this.cats.list.some((c) => c.on === 'lap' && !c.air), eye && [S.x, S.y, S.z]);
    this.cats.update(dt, { lap: M.copy(woman.rocking).multiply(O_LAP), eye, ride }); this.coats.map.needsUpdate = true; this.coats.geometry.attributes.look2.needsUpdate = true;
  }
  update(dt, high, eye) {
    const far = eye ? this.yard.center.distanceTo(eye) : 1e9, { ride } = this.life.fleet; this.visible = far < FAR && !this.life.site.displaced.has(this.index); if (!this.visible) return;
    this.floor.visible = far < NEAR; for (let left = Math.min(dt, .2); left > 0; left -= .05) this.live(Math.min(left, .05), high < 14 && !ride && far < 90 ? this.eye.copy(eye) : null, ride);
  }

  /** A sheet just above the porch and the ground that shows only their shadows. */
  shade(q, h, small) {
    const pos = [], idx = [], sheet = (x0, x1, z0, z1, step, y) => { const nx = Math.ceil((x1 - x0) / step), nz = Math.ceil((z1 - z0) / step), o = pos.length / 3; for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const x = x0 + (x1 - x0) * i / nx, z = z0 + (z1 - z0) * j / nz; pos.push(x, y(x, z) + .02, z); } for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = o + j * (nx + 1) + i, c = a + nx + 1; idx.push(a, c, a + 1, a + 1, c, c + 1); } };
    sheet(q.x0, q.x1 + .12, q.back, q.front + .12, 2, () => q.y); sheet(q.steps[0], q.steps[1], q.front + .12, q.front + q.tread + .1, 1.2, () => q.step);
    sheet(-347, q.x1 + .12, q.front + q.tread + .1, 359.4, 1, h); sheet(q.x1 + .12, -277, 302, 359.4, 1, h); sheet(-347, -326, 302, q.front + q.tread + .1, 1, h);
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const size = small ? 1024 : 2048, map = this.map = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size), minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
    const spots = this.spots = Array.from({ length: COATS.length + 1 }, () => new THREE.Vector4()), sizes = this.sizes = spots.map(() => new THREE.Vector4()), u = { uTheirs: { value: map.depthTexture }, uToSun: { value: this.toSun = new THREE.Matrix4() }, uSpots: { value: spots }, uSizes: { value: sizes }, uTexel: { value: 1 / size } };
    const m = new THREE.ShadowMaterial({ color: 0x05070c, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 });
    m.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vAt;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvAt = position;');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vAt; uniform sampler2D uTheirs; uniform mat4 uToSun; uniform vec4 uSpots[ ${spots.length} ], uSizes[ ${spots.length} ]; uniform float uTexel;`)
        .replace(/gl_FragColor = vec4\( color, opacity \* \( 1\.0 - getShadowMask\(\) \) \);/, `
        vec3 at = ( uToSun * vec4( vAt, 1.0 ) ).xyz; float hid = 0.0, near = 1.0;
        for ( int i = -1; i <= 1; i ++ ) for ( int j = -1; j <= 1; j ++ ) hid += step( texture2D( uTheirs, at.xy + vec2( i, j ) * uTexel * 1.3 ).r, at.z - 0.0012 ) / 9.0;
        // and the soft dark patch under a body
        for ( int i = 0; i < ${spots.length}; i ++ ) { vec2 d = vAt.xz - uSpots[ i ].xz; vec4 z = uSizes[ i ]; d = vec2( d.x * z.x - d.y * z.y, d.x * z.y + d.y * z.x ) / z.zw; float up = max( 0.0, uSpots[ i ].y - vAt.y ); near *= 1.0 - uSpots[ i ].w * exp( - dot( d, d ) * 2.2 ) * smoothstep( 1.1, 0.0, up ) * step( - 0.4, uSpots[ i ].y - vAt.y ); }
        gl_FragColor = vec4( color, 1.0 - near * ( 1.0 - 0.62 * hid * getShadowMask() ) );`);
    };
    const mesh = this.floor = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 1; this.camera = new THREE.OrthographicCamera(-46, 46, 40, -40, 1, 240); this.dark = new THREE.Scene(); return mesh;
  }
  /** Draw their shadow map, before the picture itself. */
  prepare(renderer, view, sun) {
    if (!this.visible || !this.floor.visible || !VIEW.setFromProjectionMatrix(this.toSun.multiplyMatrices(view.projectionMatrix, view.matrixWorldInverse)).intersectsSphere(this.yard)) return;
    const { camera, map } = this;
    this.light.copy(sun.position).normalize(); O.copy(this.yard.center); camera.position.copy(O).addScaledVector(this.light, 120); camera.up.set(0, 1, 0); camera.lookAt(O); camera.updateMatrixWorld(true); this.toSun.makeTranslation(.5, .5, .5).scale(S.setScalar(.5)).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    this.cats.list.forEach((c, i) => { const low = Math.min(1, .9 - c.p.py) * (c.on || c.air ? 0 : 1); this.spots[i].set(c.x - Math.cos(c.yaw) * .05, c.y + .05, c.z + Math.sin(c.yaw) * .05, .34 + .3 * Math.max(0, low)); if (c.on || c.air) this.spots[i].w = 0; this.sizes[i].set(Math.cos(c.yaw), Math.sin(c.yaw), .62 * c.size, .3 * c.size); });
    const { chair, y } = this.cats.porch; this.spots.at(-1).set(chair[0], y + .1, chair[1], .5); this.sizes.at(-1).set(1, 0, 1.15, 1.6);
    const { woman, coats } = this, chairDark = (this.wood ??= new THREE.MeshBasicMaterial({ colorWrite: false })), was = [woman.body.material, coats.material, woman.chair.material], list = [woman.body, coats, woman.chair];
    list.forEach((m, i) => { m.material = [woman.body.dark, coats.dark, chairDark][i]; }); this.dark.children = list; renderer.setRenderTarget(map); renderer.render(this.dark, camera); renderer.setRenderTarget(null); list.forEach((m, i) => { m.material = was[i]; }); this.dark.children = [];
  }
  dispose() { this.woman.dispose(); this.coats.dispose(); this.floor.geometry.dispose(); this.floor.material.dispose(); this.map.depthTexture.dispose(); this.map.dispose(); this.wood?.dispose(); }
}
const O_LAP = new THREE.Matrix4().makeTranslation(...LAP);
