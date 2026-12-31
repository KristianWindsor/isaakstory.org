// Develops every frame, as a darkroom does a negative. The town is drawn once, as before, but onto a sheet of its own
// instead of the screen. From that sheet and its depths come the shade in the corners, the sunbeams in the dust, the
// glow round bright things, the blur of a flying camera and the colors of the finished picture.
import * as THREE from 'three';
import { air } from './materials.js';
import { shadows, SUNLIT } from './light.js';
import { Wash } from './wash.js';

/** The negative keeps light far brighter than white in eight bits, so that edges are smoothed as evenly as on the
 *  screen. Its alpha says how much of a surface's light comes from all around it: 1 for none, .25 for all of it. */
THREE.ShaderChunk.tonemapping_pars_fragment = THREE.ShaderChunk.tonemapping_pars_fragment.replace('vec3 CustomToneMapping( vec3 color ) { return color; }', /* glsl */`
vec3 CustomToneMapping( vec3 color ) { color = max( color, 0.0 ) * toneMappingExposure; return sqrt( color / ( 1.0 + max( color.r, max( color.g, color.b ) ) ) ); }`);
const PRINT = /* glsl */`
vec3 bright( vec3 c ) { c *= c; return c / max( 1.0 - max( c.r, max( c.g, c.b ) ), 0.004 ); }`;

/** Where a pixel lies: how far ahead of the lens, and the point itself in the camera's own directions. */
const DEPTH = /* glsl */`
uniform sampler2D uDepth; uniform vec4 uLens, uFar; // uLens: slopes of the frustum and its shift, uFar: the depth curve
float ahead( float z ) { return uFar.x / ( z * 2.0 - 1.0 + uFar.y ); }
vec3 place( vec2 uv, float d ) { return vec3( ( uv * 2.0 - 1.0 + uLens.zw ) * uLens.xy * d, - d ); }`;

/** Distances in two of eight bits each: finer near the lens, where it matters. */
const PACK = /* glsl */`
vec2 pack( float d ) { float k = clamp( log2( d + 1.0 ) / 17.0, 0.0, 1.0 ) * 255.0; return vec2( floor( k ) / 255.0, fract( k ) ); }
float level( vec2 s ) { return s.x * 255.0 + s.y; }
float unpack( vec2 s ) { return exp2( level( s ) / 15.0 ) - 1.0; }`;

/** The distances at half size, always the farther of the neighbors. Wires and rails that are thinner than a pixel drop out, because they'd only throw off the search for corners. */
const PARE = /* glsl */`
${DEPTH} ${PACK} uniform vec2 uTexel;
void main() {
  float far = 0.0; for ( int i = 0; i < 4; i ++ ) far = max( far, textureLod( uDepth, vUv + uTexel * ( vec2( i & 1, i >> 1 ) * 2.0 - 1.0 ), 0.0 ).r );
  ink = vec4( pack( ahead( far ) ), 0.0, 1.0 );
}`;

const SHADE = /* glsl */`
${DEPTH} ${PACK} uniform sampler2D uPared;
uniform vec2 uTexel; uniform float uReach, uScale, uFloor; uniform mat4 uWorld; uniform vec3 uEye, uDust; // uDust: how thick it is, how high it reaches over the floor and how far to look
${SUNLIT}
void main() {
  ivec2 at = ivec2( gl_FragCoord.xy ); float z = textureLod( uDepth, vUv, 0.0 ).r, d = ahead( z );
  // a pattern of 4 by 4 pixels turns the search from pixel to pixel; the next step smooths exactly that away
  float turn = ( float( ( ( ( at.x + at.y ) & 3 ) << 2 ) + ( at.x & 3 ) ) + 0.5 ) / 16.0, stagger = ( float( ( at.y - at.x ) & 3 ) + 0.5 ) / 4.0;
  float open = 1.0;
  vec3 p = place( vUv, d );
  if ( z < 1.0 && d < 1600.0 ) {
    vec2 e = uTexel;
    float l = ahead( textureLod( uDepth, vUv - vec2( e.x, 0.0 ), 0.0 ).r ), r = ahead( textureLod( uDepth, vUv + vec2( e.x, 0.0 ), 0.0 ).r ), b = ahead( textureLod( uDepth, vUv - vec2( 0.0, e.y ), 0.0 ).r ), t = ahead( textureLod( uDepth, vUv + vec2( 0.0, e.y ), 0.0 ).r );
    vec3 dx = abs( l - d ) < abs( r - d ) ? p - place( vUv - vec2( e.x, 0.0 ), l ) : place( vUv + vec2( e.x, 0.0 ), r ) - p, dy = abs( b - d ) < abs( t - d ) ? p - place( vUv - vec2( 0.0, e.y ), b ) : place( vUv + vec2( 0.0, e.y ), t ) - p;
    vec3 n = normalize( cross( dx, dy ) ), v = normalize( - p );
    float reach = uReach * ( 1.0 + d / 500.0 ), wide = min( reach * uScale / d, 0.16 ); // as a fraction of the picture's height
    if ( wide > e.y * 1.3 ) {
      float sum = 0.0; vec2 round_ = vec2( e.x / e.y, 1.0 );
      for ( int s = 0; s < 2; s ++ ) {
        float a = ( float( s ) + turn ) * 1.5707963; vec2 way = vec2( cos( a ), sin( a ) );
        vec3 dir = vec3( way, 0.0 ), axis = normalize( cross( dir, v ) ), flatN = n - axis * dot( n, axis ); float len = length( flatN ) + 1e-4;
        float bend = sign( dot( flatN, dir - v * dot( dir, v ) ) ) * acos( clamp( dot( flatN, v ) / len, -1.0, 1.0 ) );
        vec2 high = vec2( -1.0 );
        for ( int i = 0; i < STEPS; i ++ ) {
          float f = ( float( i ) + stagger ) / float( STEPS ); f = f * f * wide + e.y * 1.1; vec2 o = way * round_ * f;
          vec2 q = vUv + o, w = vUv - o;
          vec3 h = place( q, unpack( textureLod( uPared, q, 0.0 ).rg ) ) - p, g = place( w, unpack( textureLod( uPared, w, 0.0 ).rg ) ) - p; float hl = length( h ), gl = length( g );
          // whatever is too far away to matter lets the light through
          high.x = max( high.x, mix( -1.0, dot( h, v ) / hl, clamp( 2.0 - 2.0 * hl / reach, 0.0, 1.0 ) ) );
          high.y = max( high.y, mix( -1.0, dot( g, v ) / gl, clamp( 2.0 - 2.0 * gl / reach, 0.0, 1.0 ) ) );
        }
        float h0 = bend + clamp( - acos( high.y ) - bend, -1.5707963, 1.5707963 ), h1 = bend + clamp( acos( high.x ) - bend, -1.5707963, 1.5707963 );
        sum += len * 0.25 * ( ( cos( bend ) + 2.0 * h0 * sin( bend ) - cos( 2.0 * h0 - bend ) ) + ( cos( bend ) + 2.0 * h1 * sin( bend ) - cos( 2.0 * h1 - bend ) ) );
      }
      open = mix( clamp( sum * 0.5, 0.0, 1.0 ), 1.0, smoothstep( 700.0, 1600.0, d ) );
    }
  }
  // sunbeams: how much of the air on the way there is in the sun
  float beam = 0.0;
  #if BEAMS > 0
  if ( uDust.x > 0.0 ) {
    vec3 far = mat3( uWorld ) * p; float whole = length( far ), run = min( whole, uDust.z ); vec3 dir = far / whole; float last = 0.0;
    for ( int i = 0; i < BEAMS; i ++ ) {
      float f = ( float( i ) + turn ) / float( BEAMS ), s = f * f * run, step_ = 2.0 * f / float( BEAMS ) * run; vec3 q = uEye + dir * s;
      beam += sunlit( q ) * exp( - max( q.y - uFloor, 0.0 ) / uDust.y ) * step_;
    }
    beam = 1.0 - exp( - beam * uDust.x );
  }
  #endif
  ink = vec4( open, pack( d ), beam );
}`;

/** Even out the pattern that the search has left, but not across an edge. */
const SMOOTH = /* glsl */`
uniform sampler2D uShade; ${PACK}
void main() {
  vec4 here = textureLod( uShade, vUv, 0.0 ); float d = level( here.gb ), all = 0.0; vec2 sum = vec2( 0.0 ); ivec2 at = ivec2( gl_FragCoord.xy ), top = textureSize( uShade, 0 ) - 1;
  for ( int j = -2; j < 2; j ++ ) for ( int i = -2; i < 2; i ++ ) {
    vec4 s = texelFetch( uShade, clamp( at + ivec2( i, j ), ivec2( 0 ), top ), 0 ); float w = max( 0.02, 1.0 - abs( level( s.gb ) - d ) * 9.0 );
    sum += s.ra * w; all += w;
  }
  ink = vec4( sum.x / all, here.gb, sum.y / all );
}`;

const GLOW = /* glsl */`
uniform sampler2D uScene; uniform vec2 uTexel; ${PRINT}
void main() {
  vec3 sum = vec3( 0.0 );
  for ( int i = 0; i < 4; i ++ ) { vec3 c = bright( textureLod( uScene, vUv + uTexel * vec2( i & 1, i >> 1 ) * 2.0 - uTexel, 0.0 ).rgb ); sum += min( c, 80.0 ); }
  ink = vec4( sum * 0.25, 1.0 );
}`;

const DEVELOP = /* glsl */`
${DEPTH} ${PRINT} ${PACK}
uniform sampler2D uScene, uShade, uGlow; uniform vec2 uTexel, uHalf; uniform vec3 uBeam, uSunAt; uniform mat4 uBefore, uWorld, uOwn; uniform float uShutter, uSeed, uSharp, uBloom, uTime; uniform vec4 uFinish; uniform vec3 uWhite; uniform sampler2D uNoise;
// The shade was worked out at half size. Take it from the neighbors that are as far away as this pixel.
vec4 shade( float d ) {
  vec2 q = vUv / uHalf - 0.5, f = fract( q ); ivec2 at = ivec2( floor( q ) ), top = textureSize( uShade, 0 ) - 1; float k = level( pack( d ) ), all = 0.0; vec2 sum = vec2( 0.0 );
  for ( int i = 0; i < 4; i ++ ) {
    ivec2 o = ivec2( i & 1, i >> 1 ); vec4 s = texelFetch( uShade, clamp( at + o, ivec2( 0 ), top ), 0 ); vec2 b = mix( 1.0 - f, f, vec2( o ) );
    float w = b.x * b.y * max( 0.004, 1.0 - abs( level( s.gb ) - k ) * 7.0 ); sum += s.ra * w; all += w;
  }
  return vec4( sum / all, 0.0, 0.0 );
}
// A film's response: deep but open shadows, a long shoulder, and color that gives way only in the brightest light.
vec3 film( vec3 c ) {
  const mat3 IN = mat3( 0.842479, 0.0423282, 0.0423756, 0.0784336, 0.878469, 0.0784336, 0.0792237, 0.0791661, 0.879143 ), OUT = mat3( 1.19688, -0.0528969, -0.0529716, -0.0980209, 1.15190, -0.0980435, -0.0990297, -0.0989612, 1.15107 );
  c = clamp( ( log2( max( IN * c, 1e-6 ) ) + 12.47393 ) / 16.5, 0.0, 1.0 );
  vec3 x2 = c * c, x4 = x2 * x2;
  c = 15.5 * x4 * x2 - 40.14 * x4 * c + 31.96 * x4 - 6.868 * x2 * c + 0.4298 * x2 + 0.1191 * c - 0.00232;
  float l = dot( c, vec3( 0.2126, 0.7152, 0.0722 ) );
  c = pow( max( c, 0.0 ), vec3( uFinish.x ) ) * 1.08; c = l + uFinish.y * ( c - l );
  return clamp( OUT * c, 0.0, 1.0 );
}
// The far shore, upside down on the water. The lake has already given back the sky, so look only for what stands before it.
vec3 shore( vec3 c, vec3 p ) {
  vec3 up = vec3( uWorld[ 0 ].y, uWorld[ 1 ].y, uWorld[ 2 ].y ), v = normalize( p ), at = ( uWorld * vec4( p, 1.0 ) ).xyz;
  vec2 wave = textureLod( uNoise, at.xz * vec2( 0.021, 0.037 ) + uTime * vec2( 0.021, 0.008 ), 0.0 ).rg - 0.5; float low = max( - dot( v, up ), 0.0 );
  vec3 n = normalize( up + ( transpose( mat3( uWorld ) ) * vec3( wave.x, 0.0, wave.y ) ) * 0.06 * low ), r = reflect( v, n ); r = normalize( r + up * max( 0.0, 0.004 - dot( r, up ) ) );
  float s = 6.0, was = 0.0, hit = 0.0; vec2 uv = vUv;
  int steps = low < 2.0 ? 20 : 0; // no fixed number, see wash.js
  for ( int i = 0; i < steps; i ++ ) {
    vec3 q = p + r * s; if ( q.z > -1.0 ) break; uv = ( q.xy / ( - q.z * uLens.xy ) - uLens.zw ) * 0.5 + 0.5; if ( max( abs( uv.x - 0.5 ), abs( uv.y - 0.5 ) ) > 0.5 ) break;
    float there = ahead( textureLod( uDepth, uv, 0.0 ).r ), over = - q.z - there; if ( over > 0.0 && over < s * 0.45 + 12.0 && there < 60000.0 && textureLod( uScene, uv, 0.0 ).a > 0.1 ) { hit = 1.0; break; }
    was = s; s *= 1.42;
  }
  if ( hit < 1.0 ) return c;
  for ( int i = 0; i < 5; i ++ ) { float m = ( was + s ) * 0.5; vec3 q = p + r * m; vec2 at_ = ( q.xy / ( - q.z * uLens.xy ) - uLens.zw ) * 0.5 + 0.5; if ( - q.z > ahead( textureLod( uDepth, at_, 0.0 ).r ) && textureLod( uScene, at_, 0.0 ).a > 0.1 ) { s = m; uv = at_; } else was = m; }
  // waves draw what they mirror out into streaks
  vec3 sum = vec3( 0.0 ); float all = 0.0; for ( int i = -2; i < 3; i ++ ) { vec4 t = textureLod( uScene, uv + vec2( 0.0, float( i ) * 0.0035 ), 0.0 ); float w = t.a > 0.1 ? 1.0 : 0.05; sum += bright( t.rgb ) * w; all += w; }
  vec2 e = smoothstep( 0.5, 0.42, abs( uv - 0.5 ) ); return mix( c, sum / all, ( 0.02 + 0.98 * pow( 1.0 - low, 5.0 ) ) * e.x * e.y * 0.85 );
}
void main() {
  float z = textureLod( uDepth, vUv, 0.0 ).r, d = ahead( z ); vec4 s = textureLod( uScene, vUv, 0.0 ); vec3 c = bright( s.rgb );
  float around = clamp( ( 1.0 - s.a ) / 0.75, 0.0, 1.0 ) * smoothstep( 0.02, 0.2, s.a ); // 0 stands for water
  if ( uSharp > 0.0 ) { // a slightly smaller negative, printed crisply
    vec3 a = textureLod( uScene, vUv + vec2( uTexel.x, 0.0 ), 0.0 ).rgb, b = textureLod( uScene, vUv - vec2( uTexel.x, 0.0 ), 0.0 ).rgb, e = textureLod( uScene, vUv + vec2( 0.0, uTexel.y ), 0.0 ).rgb, f = textureLod( uScene, vUv - vec2( 0.0, uTexel.y ), 0.0 ).rgb;
    vec3 lo = min( min( a, b ), min( e, f ) ), hi = max( max( a, b ), max( e, f ) ); c = bright( clamp( s.rgb + ( s.rgb * 4.0 - a - b - e - f ) * uSharp, min( lo, s.rgb ), max( hi, s.rgb ) ) );
  }
  if ( uShutter > 0.0 ) { // the camera moved while the shutter was open
    vec4 h = uBefore * vec4( vUv * 2.0 - 1.0, z * 2.0 - 1.0, 1.0 ); vec2 v = ( vUv - ( h.xy / h.w * 0.5 + 0.5 ) ) * uShutter; float l = length( v / uTexel );
    vec3 own = abs( ( uOwn * vec4( place( vUv, d ), 1.0 ) ).xyz ); // but a ride goes along with the camera, and so does its cabin
    if ( l > 1.0 && max( own.x, max( own.y, own.z ) ) > 1.0 ) {
      v *= min( 1.0, 48.0 / l ); float j = fract( 52.9829189 * fract( dot( gl_FragCoord.xy, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5; vec3 sum = c;
      for ( int i = 0; i < 7; i ++ ) sum += bright( textureLod( uScene, vUv + v * ( ( float( i ) + 0.5 + j ) / 7.0 - 0.5 ), 0.0 ).rgb );
      c = sum / 8.0;
    }
  }
  if ( s.a < 0.1 && z < 1.0 ) c = shore( c, place( vUv, d ) );
  vec4 q = shade( d );
  c *= 1.0 - around * ( 1.0 - q.x );
  c += uBeam * q.y * ( 0.012 + 0.988 * pow( max( dot( normalize( place( vUv, 1.0 ) ), uSunAt ), 0.0 ), 4.0 ) );
  if ( uBloom > 0.0 ) c = mix( c, textureLod( uGlow, vUv, 1.0 ).rgb * 0.3 + textureLod( uGlow, vUv, 2.6 ).rgb * 0.3 + textureLod( uGlow, vUv, 4.0 ).rgb * 0.4, uBloom );
  vec2 r = vUv - 0.5; c *= 1.0 - uFinish.z * smoothstep( 0.1, 0.62, dot( r, r ) * 1.3 );
  c = film( c * uWhite );
  float grain = fract( 52.9829189 * fract( dot( gl_FragCoord.xy + uSeed * 5.588238, vec2( 0.06711056, 0.00583715 ) ) ) ) - 0.5;
  ink = vec4( c + grain * uFinish.w, 1.0 );
}`;

const M = new THREE.Matrix4(), ROOM = new THREE.Vector3(1.12, 1, .8);
const RIDE = new THREE.Matrix4().makeScale(11, 5, 4.5).setPosition(0, 5.5, 0), NOWHERE = new THREE.Matrix4().makeScale(0, 0, 0).setPosition(2, 0, 0); // a box that any ride fits in, without the ground below it
const SCALES = [1, .85, .72, .6]; // how much of the screen's width and height to draw, the finest first

/** Watches how long the frames take. Below about 45 a second it asks for fewer pixels, and again for more once there is
 *  time to spare. Where even two steps down don't help, because the browser holds its frames back or the time goes
 *  elsewhere, it takes them back and leaves the picture alone. */
export class Pace {
  constructor() { this.times = []; this.level = this.easy = this.clock = this.wait = 0; this.pause = 30000; this.trial = null; this.done = false; }
  /** Milliseconds since the last frame. Returns how far to go down in SCALES. */
  tick(ms) {
    if (this.done || ms > 1500) return this.level; // or the page was hidden, or a town was being built
    this.clock += ms; this.times.push(ms); if (this.times.length < 40) return this.level;
    const took = this.times.sort((a, b) => a - b)[20], { level, trial } = this, last = SCALES.length - 1; this.times = []; this.trial = null;
    if (trial?.from < level && took > trial.was * .9) {
      if (level < Math.min(trial.from + 2, last)) { this.trial = trial; return ++this.level; }
      this.done = true; return this.level = trial.from;
    }
    if (trial?.from > level && took > 22) { this.wait = this.clock + (this.pause *= 2); return this.level = trial.from; } // that was too much after all
    if (took > 22 && level < last) { this.trial = { from: level, was: took }; this.level++; this.easy = 0; }
    else if (took < 17.5 && level && this.clock > this.wait && ++this.easy > 12) { this.trial = { from: level, was: took }; this.level--; this.easy = 0; }
    return this.level;
  }
}

export class Darkroom {
  constructor(renderer, { small = false } = {}) {
    this.renderer = renderer; this.ride = null; // the visitor's own, if there is one
    this.level = 0; this.pace = new Pace(); this.size = new THREE.Vector2(); this.before = new THREE.Matrix4(); this.finish = new THREE.Vector4(1.5, 1.15, .3, 1.6 / 255);
    this.dust = this.shutter = this.frame = this.ground = 0; this.white = new THREE.Vector3(1, 1, 1);
    renderer.toneMapping = THREE.CustomToneMapping;
    const depth = { uDepth: { value: null }, uLens: { value: new THREE.Vector4() }, uFar: { value: new THREE.Vector4() } };
    this.depth = depth;
    this.paring = new Wash(PARE, { ...depth, uTexel: { value: new THREE.Vector2() } });
    this.shading = new Wash(SHADE, { ...depth, uPared: { value: null }, uTexel: { value: new THREE.Vector2() }, uReach: { value: 7 }, uScale: { value: 1 }, uWorld: { value: new THREE.Matrix4() }, uEye: { value: new THREE.Vector3() }, uFloor: { value: 0 }, uDust: { value: new THREE.Vector3() }, ...shadows }, { defines: { STEPS: 3, BEAMS: small ? 6 : 9 } });
    this.smoothing = new Wash(SMOOTH, { uShade: { value: null } });
    this.glowing = new Wash(GLOW, { uScene: { value: null }, uTexel: { value: new THREE.Vector2() } });
    this.developing = new Wash(DEVELOP, { ...depth, uScene: { value: null }, uShade: { value: null }, uGlow: { value: null }, uTexel: { value: new THREE.Vector2() }, uHalf: { value: new THREE.Vector2() }, uBeam: { value: new THREE.Vector3() }, uSunAt: { value: new THREE.Vector3() }, uBefore: { value: new THREE.Matrix4() }, uOwn: { value: new THREE.Matrix4() }, uWorld: this.shading.uniforms.uWorld, uTime: air.uTime, uNoise: air.uNoise, uShutter: { value: 0 }, uSeed: { value: 0 }, uSharp: { value: 0 }, uBloom: { value: .06 }, uFinish: { value: this.finish }, uWhite: { value: new THREE.Vector3() } });
    this.steps = [this.paring, this.shading, this.smoothing, this.glowing, this.developing]; for (const s of this.steps) s.prepare(renderer);
  }

  /** Sheets of the size that the screen has now. */
  cut() {
    const { renderer, size } = this; renderer.getDrawingBufferSize(size);
    const scale = SCALES[this.level], w = Math.max(1, Math.round(size.x * scale)), h = Math.max(1, Math.round(size.y * scale));
    if (this.negative?.width === w && this.negative.height === h) return;
    this.release(); this.developing.uniforms.uSharp.value = scale < 1 ? .22 : 0; air.uFine.value = scale;
    const plain = { depthBuffer: false, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter };
    this.negative = new THREE.WebGLRenderTarget(w, h, { samples: Math.min(4, renderer.capabilities.maxSamples), depthTexture: new THREE.DepthTexture(w, h), storeMultisampledColorBuffer: false, storeMultisampledDepthBuffer: false });
    this.negative.isXRRenderTarget = true; // three.js develops nothing on its own sheets, unless they stand for a screen
    this.negative.texture.colorSpace = THREE.LinearSRGBColorSpace;
    const least = Math.sqrt(Math.min(.25, 620000 / (w * h))), a = Math.ceil(w * least), b = Math.ceil(h * least);
    this.pared = new THREE.WebGLRenderTarget(a, b, plain); this.rough = new THREE.WebGLRenderTarget(a, b, plain); this.even = new THREE.WebGLRenderTarget(a, b, plain);
    this.glow = new THREE.WebGLRenderTarget(Math.max(1, w >> 2), Math.max(1, h >> 2), { depthBuffer: false, type: THREE.HalfFloatType, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter });
  }

  /** Have the graphics card prepare its programs for a scene. They depend on the sheet that they will draw on. */
  rehearse(scene, camera) { this.cut(); this.renderer.setRenderTarget(this.negative); this.renderer.compile(scene, camera); this.renderer.setRenderTarget(null); }

  /** Draw a scene to the screen. Indoors everything is closer together, and lit by the blue sky through the windows, which eyes get used to. */
  develop(scene, camera, sun, inside = false) {
    const { renderer, depth, paring, shading, smoothing, glowing, developing } = this; this.cut();
    const { negative, pared, rough, even, glow } = this, P = camera.projectionMatrix.elements;
    renderer.setRenderTarget(negative); renderer.render(scene, camera);
    depth.uDepth.value = negative.depthTexture;
    depth.uLens.value.set(1 / P[0], 1 / P[5], P[8], P[9]);
    // eye space distance d gives z = ( - P10 d + P14 ) / d, so d = P14 / ( z + P10 )
    depth.uFar.value.set(P[14], P[10], 0, 0);
    paring.uniforms.uTexel.value.set(1 / negative.width, 1 / negative.height); paring.run(renderer, pared);
    const s = shading.uniforms, high = camera.position.y - this.ground;
    s.uPared.value = pared.texture; s.uReach.value = inside ? 2 : 7; s.uTexel.value.set(1 / rough.width, 1 / rough.height); s.uScale.value = P[5] / 2; s.uWorld.value.copy(camera.matrixWorld); s.uEye.value.copy(camera.position); s.uFloor.value = this.ground;
    s.uDust.value.set(high < 260 ? this.dust * (1 - Math.max(0, high - 90) / 170) : 0, 26, 420);
    shading.run(renderer, rough);
    smoothing.uniforms.uShade.value = rough.texture; smoothing.run(renderer, even);
    glowing.uniforms.uScene.value = negative.texture; glowing.uniforms.uTexel.value.set(1 / negative.width, 1 / negative.height); glowing.run(renderer, glow);
    const u = developing.uniforms; u.uScene.value = negative.texture; u.uShade.value = even.texture; u.uGlow.value = glow.texture; u.uTexel.value.set(1 / negative.width, 1 / negative.height); u.uHalf.value.set(1 / even.width, 1 / even.height);
    u.uSunAt.value.copy(sun.position).normalize().transformDirection(camera.matrixWorldInverse); u.uBeam.value.set(sun.color.r, sun.color.g, sun.color.b).multiplyScalar(sun.intensity * renderer.toneMappingExposure * .3);
    M.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    if (this.ride) u.uOwn.value.multiplyMatrices(this.ride.matrixWorld, RIDE).invert().multiply(camera.matrixWorld); else u.uOwn.value.copy(NOWHERE);
    u.uShutter.value = this.shutter; u.uBefore.value.copy(M).invert().premultiply(this.before); this.before.copy(M);
    u.uSeed.value = this.frame = (this.frame + 1) % 64;
    u.uWhite.value.copy(this.white); if (inside) u.uWhite.value.multiply(ROOM);
    developing.run(renderer, null);
  }

  release() { for (const t of [this.negative, this.pared, this.rough, this.even, this.glow]) { t?.depthTexture?.dispose(); t?.dispose(); } }
  dispose() { this.release(); for (const s of this.steps) s.dispose(); }
}
