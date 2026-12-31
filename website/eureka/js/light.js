// Sunlight with two shadow maps side by side: a sharp one around the visitor and one for the whole town.
// Built on the sun-light support in three.js, with both regions chosen here instead of from the view depth.
import * as THREE from 'three';

const chunk = THREE.ShaderChunk.shadowmap_pars_fragment, from = chunk.indexOf('float getSunShadow('), to = chunk.indexOf('#endif', chunk.indexOf('return shadow;', chunk.indexOf('SUN_LIGHT_CASCADES - 1')));
THREE.ShaderChunk.shadowmap_pars_fragment = chunk.slice(0, from) + /* glsl */`
#ifdef USE_LIVE
uniform highp sampler2DShadow uLive; uniform mat4 uToLive; uniform float uLiveTexel;
// Whoever moves has a small shadow map to themselves, drawn afresh for every frame.
float liveShadow( vec3 p ) {
  vec4 q = uToLive * vec4( p, 1.0 );
  if ( q.w < 0.5 ) return 1.0;
  vec2 e = abs( q.xy * 2.0 - 1.0 ); float edge = max( e.x, e.y ), r = uLiveTexel * 0.8, z = q.z - 0.0002;
  if ( edge > 1.0 || z > 1.0 ) return 1.0;
  float s = texture( uLive, vec3( q.xy + vec2( r, r * 0.4 ), z ) ) + texture( uLive, vec3( q.xy + vec2( - r * 0.4, r ), z ) )
    + texture( uLive, vec3( q.xy - vec2( r, r * 0.4 ), z ) ) + texture( uLive, vec3( q.xy - vec2( - r * 0.4, r ), z ) );
  return mix( s * 0.25, 1.0, smoothstep( 0.85, 1.0, edge ) );
}
#endif
float stillShadow(
  #if defined( SHADOWMAP_TYPE_PCF )
    sampler2DShadow shadowMap,
  #else
    sampler2D shadowMap,
  #endif
  SunLightShadow s, int k ) {
  vec3 p = vSunShadowWorldPosition.xyz, n = vSunShadowWorldNormal;
  vec4 a = sunShadowMatrix[ 0 ] * vec4( p + n * sunShadowCascade[ 0 ].w, 1.0 ), b = sunShadowMatrix[ 1 ] * vec4( p + n * sunShadowCascade[ 1 ].w, 1.0 );
  vec2 ea = abs( vec2( a.x * 4.0 - 1.0, a.y * 2.0 - 1.0 ) ), eb = abs( vec2( b.x * 4.0 - 3.0, b.y * 2.0 - 1.0 ) );
  float ia = max( ea.x, ea.y ), ib = max( eb.x, eb.y ), wide = 1.0;
  if ( ib < 0.99 && ia > 0.8 ) wide = mix( getShadow( shadowMap, s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius * 0.8, b ), 1.0, smoothstep( 0.93, 0.99, ib ) );
  if ( ia > 0.97 ) return wide;
  float close = getShadow( shadowMap, s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius, a );
  return mix( close, wide, smoothstep( 0.82, 0.97, ia ) );
}
float getSunShadow(
  #if defined( SHADOWMAP_TYPE_PCF )
    sampler2DShadow shadowMap,
  #else
    sampler2D shadowMap,
  #endif
  SunLightShadow s, int k ) {
  float shadow = stillShadow( shadowMap, s, k );
  #ifdef USE_LIVE
    if ( shadow > 0.0 ) shadow = min( shadow, liveShadow( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * 0.05 ) );
  #endif
  return shadow;
}
` + chunk.slice(to);

const X = new THREE.Vector3(), Y = new THREE.Vector3(), P = new THREE.Vector3(), OFFSET = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

class TownShadow extends THREE.LightShadow {
  constructor(size) {
    super(new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 9000));
    this.isSunLightShadow = true; this.mapSize.set(size, size); this.autoUpdate = false; this.needsUpdate = true;
    this._viewportCount = 2; this._frameExtents.set(2, 1); this._viewports = [new THREE.Vector4(0, 0, 1, 1), new THREE.Vector4(1, 0, 1, 1)];
    this.cams = [0, 1].map(() => new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 9000)); this.mats = [0, 1].map(() => new THREE.Matrix4()); this.cones = [0, 1].map(() => new THREE.Frustum());
    this._cascadeData = [new THREE.Vector4(-1e10, 1e10, 1e10, 0.3), new THREE.Vector4(-1e10, 1e10, 1e10, 1.5)];
    this.regions = [{ x: 0, z: 0, w: 500, d: 500, top: 80 }, { x: 0, z: 0, w: 2000, d: 1700, top: 75 }];
  }
  getCamera(i = 0) { return this.cams[i]; }
  getMatrix(i = 0) { return this.mats[i]; }
  getFrustum(i = 0) { return this.cones[i]; }
  updateMatrices(light) {
    const dir = P.copy(light.position).normalize().clone();
    X.crossVectors(UP, dir).normalize(); Y.crossVectors(dir, X);
    this.cams.forEach((cam, i) => {
      const r = this.regions[i]; let u0 = 1e9, u1 = -1e9, v0 = 1e9, v1 = -1e9;
      for (const x of [-r.w, r.w]) for (const z of [-r.d, r.d]) for (const y of [-30, r.top]) { P.set(r.x + x, y, r.z + z); const u = P.dot(X), v = P.dot(Y); u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
      const hu = (u1 - u0) / 2, hv = (v1 - v0) / 2, tu = (2 * hu) / this.mapSize.x, tv = (2 * hv) / this.mapSize.y; // snap to whole texels so edges stay still
      const cu = Math.round((u0 + hu) / tu) * tu, cv = Math.round((v0 + hv) / tv) * tv;
      cam.left = -hu; cam.right = hu; cam.top = hv; cam.bottom = -hv; cam.near = 1; cam.far = 9000;
      cam.position.copy(X).multiplyScalar(cu).addScaledVector(Y, cv).addScaledVector(dir, 4500);
      cam.matrixAutoUpdate = true; cam.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, dir)); cam.updateProjectionMatrix(); cam.updateMatrixWorld(true);
      this._cascadeData[i].w = Math.max(tu, tv) * 1.1 + 0.02;
      this._updateMatrix(cam, this.mats[i], this.cones[i], this._viewports[i]);
    });
  }
}

export class Sun extends THREE.Light {
  constructor(size) { super(0xffffff, 3); this.isSunLight = true; this.type = 'SunLight'; this.castShadow = true; this.position.set(0.4, 0.6, 0.5); this.shadow = new TownShadow(size); this.shadow.radius = 1.6; this.shadow.bias = -0.00002; }
  /** Fit the wide map to the town, given its edges in feet. */
  cover({ x0, x1, z0, z1 } = { x0: -2000, x1: 2000, z0: -1700, z1: 1700 }) {
    Object.assign(this.shadow.regions[1], { x: (x0 + x1) / 2, z: (z0 + z1) / 2, w: (x1 - x0) / 2, d: (z1 - z0) / 2 }); this.shadow.needsUpdate = true;
  }
  /** Keep the sharp map over what the visitor is looking at; redraw it only when that changes noticeably. */
  follow(x, z, reach) {
    const s = this.shadow, n = s.regions[0], step = Math.pow(1.4, Math.ceil(Math.log(Math.max(reach, 170)) / Math.log(1.4))), grid = step * 0.22, gx = Math.round(x / grid) * grid, gz = Math.round(z / grid) * grid;
    if (gx === n.x && gz === n.z && n.w === step) return false;
    n.x = gx; n.z = gz; n.w = n.d = step; s.needsUpdate = true; return true;
  }
}

/** What a surface needs to show the moving shadows. The matrix is empty while there are none. */
export const live = { uLive: { value: null }, uToLive: { value: new THREE.Matrix4().multiplyScalar(0) }, uLiveTexel: { value: 1 / 2048 } };

/** One shadow map for moving people, wagons and buildings. */
export class LiveShadow {
  static prepare(life, renderer, camera, sun, focus) {
    const { flying } = life.town;
    const close = life.casting && camera.position.y - life.h(camera.position.x, camera.position.z) <= 420;
    if (!focus || (!close && !flying.size)) { LiveShadow.off(); return; }
    const list = close ? life.casting.filter(mesh => mesh.visible && mesh.parent.visible) : [];
    if (!list.length && !flying.size) { LiveShadow.off(); return; }
    life.shadow ??= new LiveShadow(life.density < 1 ? 1024 : 2048);
    life.shadow.draw(renderer, sun, { ...focus, y: life.h(focus.x, focus.z) }, list, flying);
  }

  constructor(size) {
    this.size = size;
    this.map = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size) });
    Object.assign(this.map.depthTexture, { compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 800);
    this.dark = new THREE.Scene();
  }

  /** Fit nearby flights in the same pass. Measure in the sun's view so a
   *  high roof and its shadow on the ground stay together at a low sun. */
  draw(renderer, sun, { x, y, z, reach }, list, flying) {
    const { camera, dark, map, size } = this, dir = P.copy(sun.position).normalize().clone();
    let half = Math.min(210, Math.max(75, reach * .62)), depth = 400;
    X.crossVectors(UP, dir).normalize(); Y.crossVectors(dir, X);
    P.set(x, y, z);
    for (const house of flying) {
      if (!house.visible) continue;
      const offset = OFFSET.subVectors(house.position, P);
      const edge = Math.max(Math.abs(offset.dot(X)), Math.abs(offset.dot(Y))), radius = house.body.plan.radius;
      // A distant visitor's crash shouldn't blur the shadows on this street.
      if (edge - radius > Math.max(650, reach * 1.5)) continue;
      half = Math.max(half, (edge + radius) / .85); // beyond .85 the shadow fades
      depth = Math.max(depth, Math.abs(offset.dot(dir)) + radius + 2);
      // The main scene hasn't updated the parent transform yet this frame.
      house.updateWorldMatrix(true, true);
      list.push(...house.children);
    }
    if (!list.length) { LiveShadow.off(); return; }
    const texel = 2 * half / size;
    const u = Math.round(P.dot(X) / texel) * texel, v = Math.round(P.dot(Y) / texel) * texel;
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half, far: depth * 2 });
    camera.position.copy(X).multiplyScalar(u).addScaledVector(Y, v).addScaledVector(dir, P.dot(dir) + depth);
    camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, dir));
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    live.uToLive.value.makeTranslation(.5, .5, .5).scale(X.setScalar(.5)).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    live.uLive.value = map.depthTexture; live.uLiveTexel.value = 1 / size;
    const own = list.map(mesh => mesh.material);
    if (flying.size) this.solid ??= new THREE.MeshBasicMaterial({ side: THREE.DoubleSide, colorWrite: false });
    list.forEach(mesh => { mesh.material = mesh.userData.dark ?? this.solid; });
    dark.children = list;
    renderer.setRenderTarget(map); renderer.render(dark, camera); renderer.setRenderTarget(null);
    list.forEach((mesh, i) => { mesh.material = own[i]; });
    dark.children = [];
  }

  static off() { live.uToLive.value.multiplyScalar(0); }

  dispose() { LiveShadow.off(); live.uLive.value = null; this.solid?.dispose(); this.map.depthTexture.dispose(); this.map.dispose(); }
}

/** Direction to the sun at Eureka, 45.77 N, for a date and local solar time. x east, y up, z south. */
export function sunDirection(month, day, hour, lift = 0) {
  const n = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][month - 1] + day, dec = -0.40928 * Math.cos((2 * Math.PI * (n + 10)) / 365), lat = 45.77 * Math.PI / 180, h = ((hour - 12) * Math.PI) / 12;
  const y = Math.sin(lat) * Math.sin(dec) + Math.cos(lat) * Math.cos(dec) * Math.cos(h), x = -Math.cos(dec) * Math.sin(h), z = Math.sin(lat) * Math.cos(dec) * Math.cos(h) - Math.cos(lat) * Math.sin(dec);
  return new THREE.Vector3(x, y + lift, z).normalize();
}
