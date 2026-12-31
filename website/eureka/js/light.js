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
  vec2 e = abs( q.xy * 2.0 - 1.0 ); float edge = max( e.x, e.y ), r = uLiveTexel * 0.8, z = q.z - 0.0004;
  if ( edge > 1.0 || z > 1.0 ) return 1.0;
  float s = texture( uLive, vec3( q.xy + vec2( r, r * 0.4 ), z ) ) + texture( uLive, vec3( q.xy + vec2( - r * 0.4, r ), z ) )
    + texture( uLive, vec3( q.xy - vec2( r, r * 0.4 ), z ) ) + texture( uLive, vec3( q.xy - vec2( - r * 0.4, r ), z ) );
  return mix( s * 0.25, 1.0, smoothstep( 0.85, 1.0, edge ) );
}
#endif
// The sun is half a degree wide, so a shadow is sharp where it starts and blurs with the distance from whatever throws it.
// Four looks tell whether a place lies in the open or deep in the shade, and most do. The first is at the place itself, or
// a wire could slip between them. Only at the edges, three more ask how far off the roof or the pole is: they look again
// from nearer to the sun, where one of the four met it, and halve the range each time.
float softShadow( sampler2DShadow map, vec3 q, vec2 foot, float turn ) {
  vec2 r = foot * 0.55, at = q.xy; float c = cos( turn ), s = sin( turn ), sum = 0.0, least = 1.0; mat2 m = mat2( c, s, - s, c );
  const vec2 AT[ 4 ] = vec2[]( vec2( 0.0 ), vec2( 1.0, 0.1 ), vec2( - 0.6, 0.85 ), vec2( - 0.45, - 0.9 ) );
  for ( int i = 0; i < 4; i ++ ) { vec2 o = q.xy + m * AT[ i ] * r; float k = texture( map, vec3( o, q.z ) ); sum += k; if ( k < least ) { least = k; at = o; } }
  if ( sum < 0.01 || sum > 3.99 ) return sum * 0.25;
  float far = 13.0 + 1.3 * turn, leap = 2.65;
  for ( int i = 0; i < 3; i ++ ) { far *= texture( map, vec3( at, q.z - far / 8999.0 ) ) < 0.5 + 0.5 * least ? leap : 1.0 / leap; leap = sqrt( leap ); }
  r = max( foot * clamp( 0.012 + 0.0062 * far, 0.06, 0.42 ), vec2( 0.7 ) / vec2( textureSize( map, 0 ) ) ); sum = 0.0;
  for ( int i = 0; i < 8; i ++ ) { float a = float( i ) * 2.3999632 + turn, l = sqrt( ( float( i ) + 0.5 ) / 8.0 ); sum += texture( map, vec3( q.xy + vec2( cos( a ), sin( a ) ) * l * r, q.z ) ); }
  return sum * 0.125;
}
float stillShadow( sampler2DShadow shadowMap, SunLightShadow s, int k ) {
  vec3 p = vSunShadowWorldPosition.xyz, n = vSunShadowWorldNormal;
  vec3 a = ( sunShadowMatrix[ 0 ] * vec4( p + n * sunShadowCascade[ 0 ].w, 1.0 ) ).xyz;
  vec2 ea = abs( vec2( a.x * 4.0 - 1.0, a.y * 2.0 - 1.0 ) ); float ia = max( ea.x, ea.y ), wide = 1.0;
  if ( ia > 0.82 ) {
    vec3 b = ( sunShadowMatrix[ 1 ] * vec4( p + n * sunShadowCascade[ 1 ].w, 1.0 ) ).xyz; vec2 eb = abs( vec2( b.x * 4.0 - 3.0, b.y * 2.0 - 1.0 ) ); float ib = max( eb.x, eb.y );
    if ( ib < 0.99 ) wide = mix( getShadow( shadowMap, s.shadowMapSize, s.shadowIntensity, s.shadowBias, s.shadowRadius * 0.8, vec4( b, 1.0 ) ), 1.0, smoothstep( 0.93, 0.99, ib ) );
  }
  if ( ia > 0.97 ) return wide;
  // how much of the map one foot is
  vec2 foot = vec2( length( vec3( sunShadowMatrix[ 0 ][ 0 ].x, sunShadowMatrix[ 0 ][ 1 ].x, sunShadowMatrix[ 0 ][ 2 ].x ) ), length( vec3( sunShadowMatrix[ 0 ][ 0 ].y, sunShadowMatrix[ 0 ][ 1 ].y, sunShadowMatrix[ 0 ][ 2 ].y ) ) );
  a.z += s.shadowBias; return mix( softShadow( shadowMap, a, foot, interleavedGradientNoise( gl_FragCoord.xy ) * PI2 ), wide, smoothstep( 0.82, 0.97, ia ) );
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
    if ( shadow > 0.0 ) shadow = min( shadow, liveShadow( vSunShadowWorldPosition.xyz + vSunShadowWorldNormal * 0.09 ) );
  #endif
  return shadow;
}
` + chunk.slice(to);

const X = new THREE.Vector3(), Y = new THREE.Vector3(), P = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0);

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

/** The sun's two shadow maps, for shaders of our own, and how much of the sun they let through to a place. */
export const shadows = { uShadow: { value: null }, uCast: { value: null } };
export const SUNLIT = /* glsl */`
precision highp sampler2DShadow; uniform sampler2DShadow uShadow; uniform mat4 uCast[ 2 ];
float sunlit( vec3 p ) {
  vec3 a = ( uCast[ 0 ] * vec4( p, 1.0 ) ).xyz, b = ( uCast[ 1 ] * vec4( p, 1.0 ) ).xyz; vec2 e = abs( vec2( a.x * 4.0 - 1.0, a.y * 2.0 - 1.0 ) ), f = abs( vec2( b.x * 4.0 - 3.0, b.y * 2.0 - 1.0 ) );
  if ( max( e.x, e.y ) < 0.98 ) return texture( uShadow, a );
  return max( f.x, f.y ) < 0.98 ? texture( uShadow, b ) : 1.0;
}`;

export class Sun extends THREE.Light {
  constructor(size) { super(0xffffff, 3); this.isSunLight = true; this.type = 'SunLight'; this.castShadow = true; this.position.set(0.4, 0.6, 0.5); this.shadow = new TownShadow(size); this.shadow.radius = 1.6; this.shadow.bias = -0.00002; shadows.uCast.value = this.shadow.mats; Object.defineProperty(shadows.uShadow, 'value', { get: () => this.shadow.map?.depthTexture ?? null }); }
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

/** The shadows of the people and wagons that move, round the place the visitor looks at. */
export class LiveShadow {
  static LAYER = 1; // for what throws a shadow and isn't in the picture itself

  constructor(size) {
    this.size = size;
    this.map = new THREE.WebGLRenderTarget(size, size, { depthTexture: new THREE.DepthTexture(size, size) });
    Object.assign(this.map.depthTexture, { compareFunction: THREE.LessEqualCompare, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter });
    this.camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 800);
    this.camera.layers.enable(LiveShadow.LAYER);
    this.dark = new THREE.Scene();
  }

  /** `list` has meshes, and in `userData.dark` the material that each casts its shadow with. `y` is the height of the ground there. */
  draw(renderer, sun, { x, y, z, reach }, list) {
    const { camera, dark, map, size } = this, dir = P.copy(sun.position).normalize().clone(), half = Math.min(210, Math.max(75, reach * .62)), texel = 2 * half / size;
    X.crossVectors(UP, dir).normalize(); Y.crossVectors(dir, X);
    P.set(x, y, z);
    const u = Math.round(P.dot(X) / texel) * texel, v = Math.round(P.dot(Y) / texel) * texel;
    Object.assign(camera, { left: -half, right: half, top: half, bottom: -half });
    camera.position.copy(X).multiplyScalar(u).addScaledVector(Y, v).addScaledVector(dir, P.dot(dir) + 400);
    camera.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(X, Y, dir));
    camera.updateProjectionMatrix(); camera.updateMatrixWorld(true);
    live.uToLive.value.makeTranslation(.5, .5, .5).scale(X.setScalar(.5)).multiply(camera.projectionMatrix).multiply(camera.matrixWorldInverse);
    live.uLive.value = map.depthTexture; live.uLiveTexel.value = 1 / size;
    const own = list.map(mesh => mesh.material);
    list.forEach(mesh => { mesh.material = mesh.userData.dark; mesh.updateWorldMatrix(true, false); });
    dark.children = list;
    renderer.setRenderTarget(map); renderer.render(dark, camera); renderer.setRenderTarget(null);
    list.forEach((mesh, i) => { mesh.material = own[i]; });
    dark.children = [];
  }

  static off() { live.uToLive.value.multiplyScalar(0); }

  dispose() { LiveShadow.off(); live.uLive.value = null; this.map.depthTexture.dispose(); this.map.dispose(); }
}

const LATITUDE = 45.77 * Math.PI / 180;
/** How far north of the equator the sun stands on a date. */
const northing = (month, day) => -0.40928 * Math.cos((2 * Math.PI * ([0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334][month - 1] + day + 10)) / 365);

/** Direction to the sun at Eureka, 45.77 N, for a date and local solar time. x east, y up, z south. */
export function sunDirection(month, day, hour, lift = 0) {
  const dec = northing(month, day), h = ((hour - 12) * Math.PI) / 12;
  const y = Math.sin(LATITUDE) * Math.sin(dec) + Math.cos(LATITUDE) * Math.cos(dec) * Math.cos(h), x = -Math.cos(dec) * Math.sin(h), z = Math.sin(LATITUDE) * Math.cos(dec) * Math.cos(h) - Math.cos(LATITUDE) * Math.sin(dec);
  return new THREE.Vector3(x, y + lift, z).normalize();
}

/** The hour of the afternoon at which the sun has sunk to so many degrees above the horizon. */
export function sinking(month, day, degrees) {
  const dec = northing(month, day);
  return 12 + 12 / Math.PI * Math.acos((Math.sin(degrees * Math.PI / 180) - Math.sin(LATITUDE) * Math.sin(dec)) / (Math.cos(LATITUDE) * Math.cos(dec)));
}
