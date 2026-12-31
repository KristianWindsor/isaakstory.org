// The sky over each survey, worked out on the visitor's graphics card instead of downloaded: sunlight scattered in the
// air for the place, date and hour of the survey, and clouds that the light really passes through. All of it is drawn
// once, onto a picture that wraps round the whole horizon. The dome only shows that picture, and it lights the town.
import * as THREE from 'three';
import { air } from './materials.js';
import { ROUND } from './reflections.js';
import { Wash } from './wash.js';

// Kilometers. Rayleigh scattering by the air itself, Mie scattering by dust and haze, and the ozone layer.
const AIR = /* glsl */`
const vec3 BLUE = vec3( 5.802, 13.558, 33.1 ) * 1e-3, OZONE = vec3( 0.65, 1.881, 0.085 ) * 1e-3; uniform float uMurk;
vec3 dense( float h ) { return vec3( exp( - h / 8.0 ), exp( - h / 1.2 ), max( 0.0, 1.0 - abs( h - 25.0 ) / 15.0 ) ); }
float leave( vec3 o, vec3 d, float r ) { float b = dot( o, d ); return - b + sqrt( max( b * b - dot( o, o ) + r * r, 0.0 ) ); }
vec3 through( vec3 t ) { return exp( - ( BLUE * t.x + vec3( 4.44e-3 * uMurk ) * t.y + OZONE * t.z ) ); }
vec3 toSun( vec3 p, vec3 s ) { float l = leave( p, s, 6460.0 ) / 8.0; vec3 t = vec3( 0.0 ); for ( int i = 0; i < 8; i ++ ) { float f = ( float( i ) + 0.5 ) / 8.0; t += dense( length( p + s * f * f * l * 8.0 ) - 6360.0 ) * 2.0 * f * l; } return through( t ); }
float forward( float c, float g ) { return 0.0795775 * ( 1.0 - g * g ) / pow( 1.0 + g * g - 2.0 * g * c, 1.5 ); }`;

const SCATTER = /* glsl */`
${ROUND} ${AIR} uniform vec3 uSun; uniform float uFlood;
void main() {
  vec3 d = inSky( vUv ), o = vec3( 0.0, 6360.58, 0.0 ), t = vec3( 0.0 ), clear = vec3( 0.0 ), dusty = vec3( 0.0 ), again = vec3( 0.0 );
  float far = leave( o, d, 6460.0 ), c = dot( d, uSun );
  int steps = far > 0.0 ? 28 : 0; // no fixed number, see wash.js
  for ( int i = 0; i < steps; i ++ ) {
    float f = ( float( i ) + 0.5 ) / 28.0; vec3 p = o + d * f * f * far; float step_ = 2.0 * f / 28.0 * far; vec3 k = dense( length( p ) - 6360.0 ) * step_;
    vec3 seen = through( t + k * 0.5 ); t += k; vec3 lit = seen * toSun( p, uSun );
    clear += lit * k.x; dusty += lit * k.y;
    // light that has been scattered before comes from every side
    again += seen * ( BLUE * k.x + 3.996e-3 * uMurk * k.y ) * toSun( p, normalize( uSun + vec3( 0.0, 0.35, 0.0 ) ) );
  }
  ink = vec4( uFlood * ( clear * BLUE * 0.0596831 * ( 1.0 + c * c ) + dusty * 3.996e-3 * uMurk * forward( c, 0.76 ) + again * 0.052 ), 1.0 );
}`;

/** A block of billows that repeats on every side, one slice at a time: rounded heaps in red, finer ones in the rest. */
const PUFFS = /* glsl */`
uniform float uSlice;
vec3 hash( vec3 p ) { uvec3 q = uvec3( ivec3( p ) ) * uvec3( 1597334673U, 3812015801U, 2798796415U ); q = ( q.x ^ q.y ^ q.z ) * uvec3( 1597334673U, 3812015801U, 2798796415U ); return vec3( q ) / 4294967295.0; }
float heaps( vec3 p, float n ) { p *= n; vec3 i = floor( p ), f = p - i; float best = 9.0; for ( int z = -1; z < 2; z ++ ) for ( int y = -1; y < 2; y ++ ) for ( int x = -1; x < 2; x ++ ) { vec3 o = vec3( x, y, z ), r = o + hash( mod( i + o, n ) ) - f; best = min( best, dot( r, r ) ); } return 1.0 - sqrt( best ); }
float slope( vec3 i, vec3 f, vec3 o, float n ) { return dot( hash( mod( i + o, n ) + 7.0 ) * 2.0 - 1.0, f - o ); }
float drift( vec3 p, float n ) { p *= n; vec3 i = floor( p ), f = p - i, u = f * f * f * ( f * ( f * 6.0 - 15.0 ) + 10.0 );
  return mix( mix( mix( slope( i, f, vec3( 0, 0, 0 ), n ), slope( i, f, vec3( 1, 0, 0 ), n ), u.x ), mix( slope( i, f, vec3( 0, 1, 0 ), n ), slope( i, f, vec3( 1, 1, 0 ), n ), u.x ), u.y ), mix( mix( slope( i, f, vec3( 0, 0, 1 ), n ), slope( i, f, vec3( 1, 0, 1 ), n ), u.x ), mix( slope( i, f, vec3( 0, 1, 1 ), n ), slope( i, f, vec3( 1, 1, 1 ), n ), u.x ), u.y ), u.z ); }
void main() {
  vec3 p = vec3( vUv, uSlice ); float a = heaps( p, 4.0 ), b = heaps( p, 8.0 ), c = heaps( p, 16.0 ), d = heaps( p, 30.0 );
  float n = drift( p, 4.0 ) * 0.62 + drift( p, 8.0 ) * 0.31 + drift( p, 16.0 ) * 0.16; n = clamp( n * 0.9 + 0.5, 0.0, 1.0 );
  float w = a * 0.6 + b * 0.28 + c * 0.12;
  ink = vec4( clamp( w + n * ( 1.0 - w ) - 0.12, 0.0, 1.0 ), b * 0.62 + c * 0.26 + d * 0.12, c * 0.66 + d * 0.34, n );
}`;

/** Clouds as they look from town: their light in rgb, and in alpha how much of the sky shows through. */
const CLOUDS = /* glsl */`
precision highp sampler3D; ${ROUND} ${AIR}
uniform sampler3D uPuffs; uniform sampler2D uNoise, uAir; uniform vec3 uSun, uLand; uniform float uFlood, uCover, uWisps, uWhen, uFat; uniform vec2 uWind;
const float LOW = 1.35;
float shell( vec3 d, float h ) { float b = 6360.58 * d.y; return sqrt( b * b + 12721.16 * h + h * h ) - b; }
float up( vec3 p ) { return length( p + vec3( 0.0, 6360.58, 0.0 ) ) - 6360.58; }
// how much cloud there is at a place: flat below, heaped above, and eaten away at the edges
float cloud( vec3 p, bool fine ) {
  float h = ( up( p ) - LOW ) / uFat; if ( h < 0.0 || h > 1.0 ) return 0.0;
  vec2 q = p.xz + uWind * uWhen; vec4 w = textureLod( uNoise, q / 23.0, 0.0 ), v = textureLod( uNoise, q / 7.9 + 0.37, 0.0 );
  float much = clamp( ( w.r * 0.62 + v.g * 0.38 - ( 1.0 - uCover ) ) * 3.6, 0.0, 1.0 ); if ( much <= 0.0 ) return 0.0;
  float tall = 0.22 + 0.78 * much * ( 0.55 + 0.45 * w.b );
  float shape = smoothstep( 0.0, 0.06, h ) * ( 1.0 - smoothstep( tall * 0.45, tall, h ) ); if ( shape <= 0.0 ) return 0.0;
  vec3 r = vec3( q.x, p.y * 1.15, q.y ); float heap = textureLod( uPuffs, r / 2.9, 0.0 ).r;
  float d = clamp( ( heap * shape - ( 1.0 - much * 0.86 ) ) / max( much * 0.86, 0.05 ), 0.0, 1.0 ); if ( d <= 0.0 ) return 0.0;
  if ( fine ) { vec4 e = textureLod( uPuffs, r / 0.83 + 0.21, 0.0 ); float worn = mix( e.g, 1.0 - e.g, clamp( h * 5.0, 0.0, 1.0 ) ) * 0.7 + 0.3 * ( 1.0 - textureLod( uPuffs, r / 0.31, 0.0 ).b ); d = clamp( ( d - worn * 0.30 ) / 0.70, 0.0, 1.0 ); }
  return d * ( 0.45 + 0.55 * h );
}
void main() {
  vec3 d = inSky( vUv ); float c = dot( d, uSun ); vec3 sum = vec3( 0.0 ); float clear = 1.0, near = shell( d, LOW ), far = shell( d, LOW + uFat );
  vec3 zenith = texture( uAir, vec2( 0.0, 0.85 ) ).rgb, rim = texture( uAir, vec2( atan( d.z, d.x ) * 0.15915494, 0.12 ) ).rgb;
  // thin ice clouds far above. They are as much faster as they are higher, so that both seem to go by together.
  vec3 e = d * shell( d, 9.2 ); vec2 q = mat2( 0.87, 0.5, -0.5, 0.87 ) * ( e.xz + uWind * uWhen * 5.4 );
  float veil = texture( uNoise, q * vec2( 0.012, 0.045 ) ).g * 0.55 + texture( uNoise, q * vec2( 0.031, 0.13 ) + texture( uNoise, q * 0.02 ).rb * 0.10 ).a * 0.33 + texture( uNoise, q * vec2( 0.09, 0.40 ) ).r * 0.12, patch_ = texture( uNoise, q * 0.0067 + 0.4 ).b;
  veil = smoothstep( 0.44, 0.86, veil + ( patch_ - 0.5 ) * 0.5 ) * uWisps * smoothstep( 0.02, 0.16, d.y );
  vec3 high = uFlood * toSun( vec3( 0.0, 6369.0, 0.0 ), uSun ); vec3 ice = high * ( forward( c, 0.62 ) * 0.62 + 0.052 ) + zenith * 0.5;
  // the heaps
  if ( d.y > 0.004 && uCover > 0.0 ) {
    float span = min( far - near, 9.0 + near * 0.35 ), pace = span / float( MARCH ), jit = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ), at = 0.0, all = 0.0;
    vec3 sunlight = uFlood * toSun( vec3( 0.0, 6362.2, 0.0 ), uSun );
    int steps = span > 0.0 ? MARCH : 0; // no fixed number, see wash.js
    for ( int i = 0; i < steps; i ++ ) {
      float t = near + ( float( i ) + jit ) * pace; vec3 p = d * t; float k = cloud( p, true ); if ( k <= 0.0 ) continue;
      float shade = 0.0, s = 0.0; for ( int j = 0; j < 5; j ++ ) { float l = 0.035 * exp2( float( j ) ); s += l; shade += cloud( p + uSun * s, j < 2 ) * l; } shade *= 34.0;
      // sunlight that has bounced about in the droplets gets farther, and has forgotten where it came from
      float beam = exp( - shade ) * ( forward( c, 0.8 ) * 0.7 + forward( c, -0.2 ) * 0.5 ) + exp( - shade * 0.3 ) * ( forward( c, 0.4 ) * 0.7 + 0.045 ) + exp( - shade * 0.08 ) * 0.052;
      float h = clamp( ( up( p ) - LOW ) / uFat, 0.0, 1.0 ); vec3 around = mix( uLand * 0.55 + rim * 0.35, zenith * 0.75 + rim * 0.45, 0.25 + 0.75 * h );
      float stop = 1.0 - exp( - k * 34.0 * pace ); vec3 l = sunlight * beam * ( 1.0 - 0.45 * exp( - k * 7.0 ) ) + around * ( 0.55 + 0.45 * h );
      sum += clear * stop * l; at += clear * stop * t; all += clear * stop; clear *= 1.0 - stop; if ( clear < 0.012 ) break;
    }
    if ( all > 0.0 ) { float keep = exp( - at / all / 34.0 ) * smoothstep( 0.004, 0.05, d.y ); sum *= keep; clear = 1.0 - ( 1.0 - clear ) * keep; }
  }
  ink = vec4( sum + clear * veil * 0.62 * ice, clear * ( 1.0 - veil * 0.62 ) );
}`;

/** Air and clouds together, small, for light and reflections. The lower half is the land. */
const WHOLE = /* glsl */`
${ROUND} uniform sampler2D uAir, uClouds; uniform float uPlain;
void main() { vec4 c = textureLod( uClouds, vUv, 1.5 ); vec3 sky = textureLod( uAir, vUv, 0.0 ).rgb * c.a + c.rgb; ink = vec4( uPlain > 0.5 ? sqrt( sky / ( 1.0 + sky ) ) : sky, 1.0 ); }`;

const canvas = (w, h, mips = false) => {
  const t = new THREE.WebGLRenderTarget(w, h, { type: THREE.HalfFloatType, depthBuffer: false, generateMipmaps: mips, minFilter: mips ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter, magFilter: THREE.LinearFilter });
  t.texture.wrapS = THREE.RepeatWrapping; return t;
};

/** How much sunlight reaches the ground in each color, by the same reckoning as the shader's. */
export function daylight(sun, murk) {
  const o = 6360.58, b = o * sun.y, l = -b + Math.sqrt(b * b - o * o + 6460 * 6460), t = [0, 0, 0], n = 64;
  for (let i = 0; i < n; i++) { const f = (i + .5) / n, s = f * f * l, h = Math.hypot(sun.x * s, o + sun.y * s, sun.z * s) - 6360, k = 2 * f * l / n; t[0] += Math.exp(-h / 8) * k; t[1] += Math.exp(-h / 1.2) * k; t[2] += Math.max(0, 1 - Math.abs(h - 25) / 15) * k; }
  return [[5.802, .65], [13.558, 1.881], [33.1, .085]].map(([blue, ozone]) => Math.exp(-(blue * t[0] + 4.44 * murk * t[1] + ozone * t[2]) * 1e-3));
}

const WIND = new THREE.Vector2(.0068, .0027); // kilometers a second
const HIGH = 1.7; // the height at which to watch the clouds go by

export class Sky extends THREE.Mesh {
  constructor(renderer, { small = false } = {}) {
    const uniforms = { ...air, uAirA: { value: null }, uAirB: { value: null }, uCloudA: { value: null }, uCloudB: { value: null }, uMix: { value: 0 }, uDriftA: air.uDrift, uDriftB: { value: new THREE.Vector2() }, uDisc: { value: new THREE.Vector3() } };
    super(new THREE.SphereGeometry(1, 48, 32), new THREE.ShaderMaterial({
      uniforms, side: THREE.BackSide, depthWrite: false, depthTest: true, fog: false,
      vertexShader: 'varying vec3 vDir; void main() { vDir = position; vec4 p = projectionMatrix * mat4( mat3( viewMatrix ) ) * vec4( position * 100.0, 1.0 ); gl_Position = p.xyww; }',
      fragmentShader: /* glsl */`
      varying vec3 vDir; uniform vec3 uHaze, uHazeSun, uSun, uDisc; uniform sampler2D uAirA, uAirB, uCloudA, uCloudB, uNoise; uniform float uMix; uniform vec2 uDriftA, uDriftB; ${ROUND}
      // the clouds have drifted since they were painted; look where they were
      vec4 clouds( sampler2D t, vec3 d, vec2 drift, vec2 wisp ) { vec3 q = normalize( vec3( d.xz + drift * d.y, d.y ).xzy ); return textureLod( t, onSky( q ) + wisp, 0.0 ); }
      void main() {
        vec3 d = normalize( vDir ); vec2 at = onSky( d ); float s = max( dot( d, uSun ), 0.0 );
        vec3 rim = mix( uHaze, uHazeSun, pow( max( dot( normalize( vec3( d.x, 0.0, d.z ) ), uSun ), 0.0 ), 7.0 ) );
        vec3 c = mix( textureLod( uAirA, at, 0.0 ).rgb, textureLod( uAirB, at, 0.0 ).rgb, uMix );
        c = mix( rim, c, smoothstep( 0.0, 0.07, d.y ) );
        c += uDisc * smoothstep( 0.99995, 0.999985, s );
        vec2 p = d.xz / ( max( d.y, 0.0 ) + 0.12 ), wisp = ( texture2D( uNoise, p * 0.9 ).rg + texture2D( uNoise, p * 2.7 ).ba * 0.5 - 0.75 ) * 0.0035;
        if ( d.y > 0.0 ) {
          vec4 k = mix( clouds( uCloudA, d, uDriftA, wisp ), clouds( uCloudB, d, uDriftB, wisp ), uMix ); c = c * k.a + k.rgb;
        }
        gl_FragColor = vec4( c, 1.0 );
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
    }));
    this.frustumCulled = false; this.renderOrder = 5; this.uniforms = uniforms;
    const w = small ? 1024 : 2048;
    this.puffs = null;
    this.pages = [0, 1].map(() => ({ air: canvas(256, 64), clouds: canvas(w, w / 4, true), whole: canvas(small ? 256 : 512, small ? 64 : 128, true), when: 0 }));
    const shared = { uSun: { value: new THREE.Vector3() }, uMurk: { value: 1 }, uFlood: { value: 6 } };
    this.scatter = new Wash(SCATTER, shared);
    this.heap = new Wash(PUFFS, { uSlice: { value: 0 } });
    this.cloud = new Wash(CLOUDS, { ...shared, uPuffs: { value: null }, uNoise: air.uNoise, uAir: { value: null }, uLand: { value: new THREE.Color() }, uCover: { value: .4 }, uWisps: { value: .4 }, uFat: { value: 1.1 }, uWhen: { value: 0 }, uWind: { value: WIND } }, { defines: { MARCH: small ? 28 : 44 } });
    this.sum = new Wash(WHOLE, { uAir: { value: null }, uClouds: { value: null }, uPlain: { value: 0 } });
    this.steps = [this.scatter, this.heap, this.cloud, this.sum]; for (const s of this.steps) s.prepare(renderer);
  }

  /** Paint the sky of a survey. `look` has the sun, the haze in the air, the clouds and the color of the land. `when` is
   *  how many seconds the wind has blown. The last argument is for painting only one of so many upright strips of clouds. */
  paint(renderer, page, look, sun, when = 0, [strip, strips] = [0, 1]) {
    const { scatter, heap, cloud, sum } = this, was = renderer.getRenderTarget(), u = cloud.uniforms, { clouds } = page;
    if (!this.puffs) {
      this.puffs = new THREE.WebGL3DRenderTarget(64, 64, 64, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter, wrapS: THREE.RepeatWrapping, wrapT: THREE.RepeatWrapping });
      this.puffs.texture.wrapR = THREE.RepeatWrapping; u.uPuffs.value = this.puffs.texture;
      for (let i = 0; i < 64; i++) { heap.uniforms.uSlice.value = (i + .5) / 64; heap.run(renderer, this.puffs, i); }
    }
    u.uSun.value.copy(sun); u.uMurk.value = look.murk; u.uFlood.value = look.flood;
    if (!strip) scatter.run(renderer, page.air);
    u.uAir.value = page.air.texture; u.uLand.value.set(look.bounce); u.uCover.value = look.cover; u.uWisps.value = look.wisps; u.uFat.value = look.fat; u.uWhen.value = page.when = when;
    const from = Math.floor(clouds.width * strip / strips), to = Math.floor(clouds.width * (strip + 1) / strips), last = strip === strips - 1;
    clouds.scissorTest = strips > 1; clouds.scissor.set(from, 0, to - from, clouds.height); clouds.texture.generateMipmaps = last; cloud.run(renderer, clouds);
    if (last) { this.sheet(page, false); sum.run(renderer, page.whole); }
    renderer.setRenderTarget(was);
  }

  /** Lay air and clouds of a page together. `plain` keeps them in the eight bits that the page's script can read. */
  sheet(page, plain) { const u = this.sum.uniforms; u.uAir.value = page.air.texture; u.uClouds.value = page.clouds.texture; u.uPlain.value = +plain; }

  /** The colors of a painted sky, all round and from the horizon up, as a small table. */
  read(renderer, page) {
    const w = 32, h = 8, out = new Uint8Array(w * h * 4), was = renderer.getRenderTarget(); this.table ??= new THREE.WebGLRenderTarget(w, h, { depthBuffer: false });
    this.sheet(page, true); this.sum.run(renderer, this.table); renderer.readRenderTargetPixels(this.table, 0, 0, w, h, out); renderer.setRenderTarget(was);
    const back = (v) => { v = (v / 255) ** 2; return v / Math.max(1 - v, .004); };
    return { w, h, at: (i, j) => { const k = (j * w + ((i % w) + w) % w) * 4; return [back(out[k]), back(out[k + 1]), back(out[k + 2])]; } };
  }

  /** The same sky for whatever three.js lights by itself, such as the cars of 2026, with the land below it. */
  environment(renderer, page, land) {
    const scene = new THREE.Scene(), dome = new THREE.Mesh(this.geometry, this.material), u = this.uniforms, keep = Object.fromEntries(Object.keys(u).map((k) => [k, u[k].value])), disc = u.uDisc.value.clone();
    const floor = new THREE.Mesh(new THREE.CircleGeometry(90, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: land })); floor.position.y = -6;
    scene.add(dome, floor); this.show(page); u.uDisc.value.set(0, 0, 0);
    this.blur ??= new THREE.PMREMGenerator(renderer); const map = this.blur.fromScene(scene, 0.02, 0.1, 200); floor.geometry.dispose(); floor.material.dispose();
    for (const k of ['uAirA', 'uAirB', 'uCloudA', 'uCloudB', 'uMix']) u[k].value = keep[k]; u.uDisc.value.copy(disc); return map;
  }

  /** Show a page, or two that change over. `now` says how long the wind has blown, and so how far the clouds have come since they were painted. */
  show(a, b = a, mix = 0, now = null) {
    this.shown = mix < 0.5 ? a : b; air.uSkyAll.value = this.shown.whole.texture; const u = this.uniforms;
    u.uDriftA.value.copy(WIND).multiplyScalar(((now ?? a.when) - a.when) / HIGH); u.uDriftB.value.copy(WIND).multiplyScalar(((now ?? b.when) - b.when) / HIGH); u.uAirA.value = a.air.texture; u.uAirB.value = b.air.texture; u.uCloudA.value = a.clouds.texture; u.uCloudB.value = b.clouds.texture; u.uMix.value = mix;
  }

  /** The billows have to be made anew as well. */
  forget() { this.puffs?.dispose(); this.puffs = null; this.blur?.dispose(); this.blur = null; }

  dispose() { this.puffs?.dispose(); this.blur?.dispose(); for (const p of this.pages) { p.air.dispose(); p.clouds.dispose(); p.whole.dispose(); } this.table?.dispose(); for (const s of this.steps) s.dispose(); }
}
