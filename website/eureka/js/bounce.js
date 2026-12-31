// Light that reaches a place in a roundabout way: from the open sky between the roofs, and from sunlit ground and walls
// across the street. Following it takes far too long for every frame, but the town stands still, so the graphics card
// does it once, when a town is built. It draws the town from above, sends rays out over that relief from 6 heights above
// every few feet of ground, lets the light bounce twice, and keeps the result in two small blocks of color.
// From then on a surface needs only two lookups to know what light surrounds it.
import * as THREE from 'three';
import { bounds } from './kit.js';
import { ROUND } from './reflections.js';
import { Wash } from './wash.js';

const LAYERS = 6, ACROSS = 3, GLOW = 1.6;

const blank = (fill) => { const t = new THREE.Data3DTexture(new Uint8Array(fill), 1, 1, 1); t.minFilter = t.magFilter = THREE.LinearFilter; t.needsUpdate = true; return t; };
const level = new THREE.DataTexture(new Float32Array([0, 0, 0, 1]), 1, 1, THREE.RGBAFormat, THREE.FloatType); level.needsUpdate = true;

/** What a surface needs to know about the light round it. */
export const bounced = {
  uAround: { value: blank([120, 125, 135, 255]) }, uToward: { value: blank([128, 190, 128, 255]) }, uPlot: { value: new THREE.Vector4(-1e6, -1e6, 5e-7, 5e-7) }, uLand: { value: level },
  uHeaven: { value: new THREE.Vector3(0.5, 0.6, 0.8) }, uRoofs: { value: level }, // the light of the whole sky together, and the town from above: its colors, and how high it is
  uGain: { value: 1 }, // for the change from one light to another, see season.js
};

/** `above` is a height over the ground. `glow` is the light on a surface that faces n, as the color of an evenly lit sky.
 *  The blocks hold all of it together. What comes from the sky is blue and falls on what faces up. The rest has the color
 *  of the ground and the walls. */
export const AROUND = /* glsl */`
precision highp sampler3D; uniform sampler3D uAround, uToward; uniform vec4 uPlot; uniform vec3 uHeaven; uniform float uGain;
vec3 plot( vec3 p, float above ) { return vec3( ( p.xz - uPlot.xy ) * uPlot.zw, ( log2( 1.0 + max( above, 0.0 ) * 0.25 ) + 0.5 ) / ${LAYERS}.0 ); }
vec3 glow( vec3 at, vec3 n, out float open ) {
  const vec3 L = vec3( 0.2126, 0.7152, 0.0722 ); vec4 a = textureLod( uAround, at, 0.0 ), b = textureLod( uToward, at, 0.0 ); open = a.a;
  vec3 all = a.rgb * a.rgb * ${GLOW.toFixed(1)}, sky = min( uHeaven * open * 0.5, all * 0.96 ), rest = all - sky; rest = mix( vec3( dot( rest, L ) ), rest, 0.6 ); // paint and dust take some of the color out of it
  float full = dot( all, L ) * max( 0.08, 1.0 + 2.0 * dot( b.rgb * 2.0 - 1.0, n ) ), above = dot( sky, L ) * ( 1.0 + n.y );
  // light goes on bouncing after the second time, which adds about a third
  return 1.35 * uGain * ( sky * ( 1.0 + n.y ) * min( 1.0, full / max( above, 1e-4 ) ) + rest * max( full - above, 0.0 ) / max( dot( rest, L ), 1e-4 ) );
}`;

/** How high the shadow of whatever stands toward the sun reaches at each place. Anything above that is in the sun. */
const SHADE = /* glsl */`
uniform sampler2D uPlan; uniform vec4 uPlot; uniform vec3 uSun; uniform vec2 uFeet;
void main() {
  vec2 way = normalize( uSun.xz ); float fall = uSun.y / length( uSun.xz ), high = -1e4, reach = min( 150.0 / fall, 700.0 );
  for ( int i = 0; i < 28; i ++ ) { float f = ( float( i ) + 0.5 ) / 28.0, s = 2.5 + f * f * reach, gap = 2.0 * f / 28.0 * reach; high = max( high, textureLod( uPlan, vUv + way * s * uPlot.zw, log2( max( 1.0, gap * 0.5 / uFeet.x ) ) ).a - s * fall ); }
  ink = vec4( high, 0.0, 0.0, 1.0 );
}`;

const TRACE = /* glsl */`
${ROUND} ${AROUND}
uniform sampler2D uPlan, uLand, uShade, uSolid, uSky; uniform vec3 uSun, uLight; uniform ivec2 uSize; uniform vec2 uFeet; uniform float uAgain; uniform int uWays;
const vec3 LUM = vec3( 0.2126, 0.7152, 0.0722 );
vec3 A, D; float open;
float flatPart( float x ) { return 0.5 * ( asin( x ) + x * sqrt( max( 0.0, 1.0 - x * x ) ) ); }
void gather( vec3 light, float a, float b, vec2 way ) { float h = flatPart( b ) - flatPart( a ); A += light * ( b - a ); D += dot( light, LUM ) * vec3( way.x * h, ( b * b - a * a ) * 0.5, way.y * h ); }
void main() {
  ivec2 at = ivec2( gl_FragCoord.xy ), cell = at % uSize; int k = at.x / uSize.x + ${ACROSS} * ( at.y / uSize.y );
  vec2 uv = ( vec2( cell ) + 0.5 ) / vec2( uSize ), scale = uPlot.zw; float land = textureLod( uLand, uv, 0.0 ).a, above = k == 0 ? 0.8 : 4.0 * ( exp2( float( k ) ) - 1.0 ), y = land + above;
  vec4 here = textureLod( uPlan, uv, 0.0 );
  around = vec4( 0.0 ); toward = vec4( 0.5, 0.5, 0.5, 0.0 );
  if ( textureLod( uSolid, uv, 0.0 ).r > 0.5 && y < here.a + 1.0 ) return; // inside a building
  A = D = vec3( 0.0 ); open = 0.0;
  float turn = ( float( ( ( cell.x & 3 ) * 5 + ( cell.y & 3 ) * 7 + k * 3 ) & 15 ) + 0.5 ) / 16.0, tip = float( ( cell.x * 3 + cell.y * 5 + k ) & 7 ) / 8.0;
  for ( int j = 0; j < uWays; j ++ ) {
    float phi = ( float( j ) + turn ) * 6.2831853 / float( uWays ); vec2 way = vec2( cos( phi ), sin( phi ) );
    float last = -1.0, lid = 1.0, s = 0.0, was = land; bool under = here.a > y + 0.5; vec3 far = here.rgb;
    int steps = uWays > 0 ? 12 : 0; // no fixed number, see wash.js
    for ( int i = 0; i < steps; i ++ ) {
      float from = s; s = 2.6 * pow( 1.56, float( i ) + tip * 0.8 ); vec2 q = uv + way * s * scale; vec4 r = textureLod( uPlan, q, log2( max( 1.0, s * 0.4 / uFeet.x ) ) ); far = r.rgb;
      if ( under ) { // below a porch or a tree: the sky begins where its edge ends
        if ( r.a > y + 0.5 && s < 45.0 ) continue;
        under = false; float up = max( here.a - 1.0 - y, 0.5 ); lid = up / length( vec2( up, mix( from, s, 0.5 ) ) );
      }
      float rise = r.a - y, e = rise / length( vec2( rise, s ) );
      if ( e > last ) {
        float hi = min( e, lid );
        if ( hi > last ) {
          vec3 n = normalize( vec3( - way.x * ( r.a - was ), s - from, - way.y * ( r.a - was ) ) ); float low = y + s * last / sqrt( max( 1.0 - last * last, 0.01 ) ), mid = mix( max( was, low ), r.a, 0.5 );
          float sunlit = smoothstep( -1.0, 1.5, mid - textureLod( uShade, uv + way * mix( from, s, n.y > 0.5 ? 1.0 : 0.5 ) * scale, 0.0 ).r );
          vec3 amb = uHeaven * ( 0.52 + 0.4 * n.y ); if ( uAgain > 0.5 ) { float o; vec2 g = uv + way * mix( from, s, 0.6 ) * scale; amb = glow( vec3( g, ( log2( 1.0 + max( mid - land, 0.0 ) * 0.25 ) + 0.5 ) / ${LAYERS}.0 ), n, o ); }
          gather( r.rgb * ( uLight * max( dot( n, uSun ), 0.0 ) * sunlit * 0.31831 + amb ), last, hi, way );
        }
        last = hi;
      }
      was = r.a; if ( last >= lid ) break;
    }
    vec3 ground = far * ( uLight * uSun.y * 0.31831 + uHeaven * 0.9 );
    if ( last < 0.0 ) { gather( ground, last, 0.0, way ); last = 0.0; }
    if ( lid > last ) {
      float m = mix( last, lid, 0.5 );
      for ( int i = 0; i < 2; i ++ ) { float a = i == 0 ? last : m, b = i == 0 ? m : lid, c = ( a + b ) * 0.5; gather( textureLod( uSky, onSky( vec3( way * sqrt( 1.0 - c * c ), c ).xzy ), 2.0 ).rgb, a, b, way ); }
      open += lid - last;
    }
    if ( lid < 1.0 ) gather( here.rgb * uHeaven * 0.3, max( lid, last ), 1.0, way );
  }
  A /= 2.0 * float( uWays ); D /= 2.0 * float( uWays ); D /= max( dot( A, LUM ), 1e-4 );
  around = vec4( sqrt( max( A, 0.0 ) / ${GLOW.toFixed(1)} ), open / float( uWays ) ); toward = vec4( D * 0.5 + 0.5, 1.0 );
}`;

/** Even out the rays, and let the light a little way into the walls, so that a lookup beside a wall never finds the dark inside it. */
const EVEN = /* glsl */`
uniform sampler2D uA, uB; uniform ivec2 uSize; uniform int uLayer;
void main() {
  ivec2 at = ivec2( gl_FragCoord.xy ), cell = at % uSize; int k = uLayer < 0 ? at.x / uSize.x + ${ACROSS} * ( at.y / uSize.y ) : uLayer; ivec2 base = ivec2( k % ${ACROSS}, k / ${ACROSS} ) * uSize;
  vec4 a = vec4( 0.0 ), b = vec4( 0.0 ); float all = 0.0; bool mine = texelFetch( uB, base + cell, 0 ).a > 0.0;
  for ( int j = -1; j < 2; j ++ ) for ( int i = -1; i < 2; i ++ ) {
    ivec2 q = base + clamp( cell + ivec2( i, j ), ivec2( 0 ), uSize - 1 ); vec4 t = texelFetch( uB, q, 0 ); if ( t.a <= 0.0 ) continue;
    float w = mine ? ( i == 0 ? 2.0 : 1.0 ) * ( j == 0 ? 2.0 : 1.0 ) : 1.0; a += texelFetch( uA, q, 0 ) * w; b += t * w; all += w;
  }
  if ( all == 0.0 && k + 1 < ${LAYERS} ) { ivec2 q = ivec2( ( k + 1 ) % ${ACROSS}, ( k + 1 ) / ${ACROSS} ) * uSize + cell; a = texelFetch( uA, q, 0 ); b = texelFetch( uB, q, 0 ); all = b.a > 0.0 ? 1.0 : 0.0; } // under a roof, what lies above it
  if ( all > 0.0 ) { a /= all; b /= all; }
  OUT
}`;

export class Bounce {
  constructor(renderer, { small = false } = {}) {
    this.renderer = renderer; this.small = small; this.eye = new THREE.OrthographicCamera(-1, 1, 1, -1, 1, 1200);
    const own = { uPlot: { value: new THREE.Vector4() } };
    this.shade = new Wash(SHADE, { ...own, uPlan: { value: null }, uSun: { value: new THREE.Vector3() }, uFeet: { value: new THREE.Vector2() } });
    this.rays = new Wash(TRACE, { ...own, uPlan: { value: null }, uLand: { value: null }, uShade: { value: null }, uSolid: { value: null }, uSky: { value: null }, uSun: { value: new THREE.Vector3() }, uLight: { value: new THREE.Vector3() }, uHeaven: { value: new THREE.Vector3() }, uSize: { value: new THREE.Vector2() }, uFeet: { value: new THREE.Vector2() }, uAgain: { value: 0 }, uWays: { value: 8 }, uGain: { value: 1 }, uAround: { value: null }, uToward: { value: null } },
      { out: 'layout( location = 0 ) out vec4 around; layout( location = 1 ) out vec4 toward;' });
    const even = (out, code) => new Wash(EVEN.replace('OUT', code), { uA: { value: null }, uB: { value: null }, uSize: { value: new THREE.Vector2() }, uLayer: { value: -1 } }, { out });
    this.both = even('layout( location = 0 ) out vec4 around; layout( location = 1 ) out vec4 toward;', 'around = a; toward = vec4( b.rgb, all > 0.0 ? 1.0 : 0.0 );');
    this.first = even('out vec4 ink;', 'ink = a;'); this.second = even('out vec4 ink;', 'ink = b;');
    this.steps = [this.shade, this.rays, this.both, this.first, this.second]; for (const s of this.steps) s.prepare(renderer);
  }

  /** Room for a town of this size. */
  measure({ x0, x1, z0, z1 }) {
    const w = x1 - x0, d = z1 - z0, cell = Math.max(this.small ? 12 : 8, Math.sqrt(w * d / (this.small ? 90000 : 200000))), a = Math.ceil(w / cell), b = Math.ceil(d / cell), fine = this.small ? 896 : 1792, pa = Math.round(fine * Math.min(1, w / d)), pb = Math.round(fine * Math.min(1, d / w));
    this.plot = new THREE.Vector4(x0, z1, 1 / w, -1 / d); // north is up, as the camera above sees it
    this.feet = new THREE.Vector2(w / pa, d / pb);
    if (this.size?.x === a && this.size.y === b && this.plan.width === pa) return;
    this.release(); this.size = new THREE.Vector2(a, b);
    const half = { type: THREE.HalfFloatType, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter };
    this.plan = new THREE.WebGLRenderTarget(pa, pb, { ...half, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter }); this.land = new THREE.WebGLRenderTarget(pa >> 2, pb >> 2, half);
    for (const t of [this.plan, this.land]) { t.isXRRenderTarget = true; t.texture.colorSpace = THREE.LinearSRGBColorSpace; } // so that the town's own shaders draw them, see darkroom.js
    this.dark = new THREE.WebGLRenderTarget(pa >> 1, pb >> 1, { ...half, format: THREE.RedFormat, depthBuffer: false });
    this.rough = [0, 1].map(() => new THREE.WebGLRenderTarget(a * ACROSS, b * Math.ceil(LAYERS / ACROSS), { depthBuffer: false, count: 2, type: THREE.HalfFloatType, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter }));
    this.blocks = [0, 1].map(() => new THREE.WebGL3DRenderTarget(a, b, LAYERS, { depthBuffer: false, minFilter: THREE.LinearFilter, magFilter: THREE.LinearFilter }));
  }

  /** Where the walls stand, from the plans. Porches and canopies are open below. */
  walls(survey) {
    const c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false }), { x, y, z, w } = this.plot; c.width = this.plan.width; c.height = this.plan.height;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.fillStyle = '#fff';
    for (const b of survey.buildings) for (const p of b.parts) { if (p.porch || p.open) continue; g.beginPath(); p.poly.forEach(([px, pz], i) => g[i ? 'lineTo' : 'moveTo']((px - x) * z * c.width, (pz - y) * w * c.height)); g.closePath(); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = false; t.minFilter = THREE.LinearFilter; return t;
  }

  /**
   * Follow the light through a town. `only` shows nothing in the scene but the town or but its ground while it is drawn from above.
   */
  trace({ scene, survey, only, plan, page, mean, sun, light }) {
    const { renderer, eye, shade, rays } = this, [x0, z0, x1, z1] = bounds(survey.buildings.flatMap((b) => b.parts.flatMap((p) => p.poly))), edge = 130;
    this.measure({ x0: x0 - edge, z0: z0 - edge, x1: x1 + edge, z1: z1 + edge });
    const { x, y: south, z: iw, w: id } = this.plot, w = 1 / iw, d = -1 / id, was = renderer.getRenderTarget(), solid = this.walls(survey);
    Object.assign(eye, { left: -w / 2, right: w / 2, top: d / 2, bottom: -d / 2 }); eye.position.set(x + w / 2, 700, south - d / 2); eye.up.set(0, 0, -1); eye.lookAt(x + w / 2, 0, south - d / 2); eye.updateProjectionMatrix(); eye.updateMatrixWorld();
    plan.value = 1; bounced.uLand.value = bounced.uRoofs.value = level;
    try { only('ground'); renderer.setRenderTarget(this.land); renderer.clear(); renderer.render(scene, eye); only('all'); renderer.setRenderTarget(this.plan); renderer.clear(); renderer.render(scene, eye); } finally { plan.value = 0; only(null); }
    for (const u of [shade.uniforms, rays.uniforms]) { u.uPlot.value.copy(this.plot); u.uPlan.value = this.plan.texture; u.uSun.value.copy(sun); u.uFeet.value.copy(this.feet); }
    shade.run(renderer, this.dark);
    const u = rays.uniforms;
    u.uHeaven.value.copy(mean); u.uLight.value.set(...light); u.uLand.value = this.land.texture; u.uShade.value = this.dark.texture; u.uSolid.value = solid; u.uSky.value = page.whole.texture; u.uSize.value.copy(this.size);
    for (let again = 0; again < 2; again++) {
      u.uAgain.value = again; u.uWays.value = this.small ? 5 + 2 * again : 6 + 4 * again; u.uAround.value = again ? this.blocks[0].texture : bounced.uAround.value; u.uToward.value = again ? this.blocks[1].texture : bounced.uToward.value;
      rays.run(renderer, this.rough[0]);
      const [p, q] = this.rough, set = (pass, from, layer) => { const v = pass.uniforms; v.uA.value = from.textures[0]; v.uB.value = from.textures[1]; v.uSize.value.copy(this.size); v.uLayer.value = layer; };
      set(this.both, p, -1); this.both.run(renderer, q);
      if (again) { u.uAround.value = u.uToward.value = null; }
      for (let k = 0; k < LAYERS; k++) { set(this.first, q, k); this.first.run(renderer, this.blocks[0], k); set(this.second, q, k); this.second.run(renderer, this.blocks[1], k); }
    }
    solid.dispose(); renderer.setRenderTarget(was);
    bounced.uAround.value = this.blocks[0].texture; bounced.uToward.value = this.blocks[1].texture; bounced.uPlot.value.copy(this.plot); bounced.uLand.value = this.land.texture; bounced.uHeaven.value.copy(u.uHeaven.value); bounced.uRoofs.value = this.plan.texture;
  }

  release() { for (const t of [this.plan, this.land, this.dark, ...(this.rough || []), ...(this.blocks || [])]) t?.dispose(); }
  dispose() { this.release(); for (const s of this.steps) s.dispose(); }
}
