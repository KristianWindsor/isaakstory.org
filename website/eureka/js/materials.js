// The one material that covers buildings, vehicles and fences, and the haze shared with ground and sky.
import * as THREE from 'three';
import { live } from './light.js';
import { AROUND, bounced } from './bounce.js';
import { MIRROR } from './reflections.js';
import { PLAY } from './players.js';

/** Uniforms every surface shares. */
export const air = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.4, 0.6, 0.5) }, uHaze: { value: new THREE.Color() }, uHazeSun: { value: new THREE.Color() }, uDensity: { value: 0.00006 },
  uSnow: { value: 0 }, uNoise: { value: null }, uCloud: { value: 0 }, uPlan: { value: 0 }, // 1 while the town is drawn from above, see bounce.js
  uLeaves: { value: null }, uSunlight: { value: new THREE.Color() }, uSkyAll: { value: null }, uDrift: { value: new THREE.Vector2() }, uFine: { value: 1 }, // the color of the sunlight, the whole sky on a small picture, how far its clouds have drifted since (sky.js), and how much of the screen's height is drawn (darkroom.js)
};
export const HAZE = /* glsl */`
uniform vec3 uHaze, uHazeSun, uSun; uniform float uDensity;
vec3 haze( vec3 c, vec3 world ) {
  vec3 v = world - cameraPosition; float d = length( v ); v /= d;
  float f = 1.0 - exp( - pow( d * uDensity, 1.25 ) ), s = pow( max( dot( v, uSun ), 0.0 ), 7.0 );
  return mix( c, mix( uHaze, uHazeSun, s ), f );
}
`;

/** The shadows of clouds drifting over the land: how much of the sun gets through. */
export const CLOUDED = /* glsl */`
float clouded( vec2 w ) { return 1.0 - 0.5 * uCloud * smoothstep( 0.5, 0.7, texture2D( uNoise, w / 9000.0 + uTime * vec2( 0.0025, 0.0010 ) ).r ); }`;

/** Texture lookups for use inside an if, where a surface skips what a pixel doesn't show. There the graphics card can't
 *  tell how fast the coordinates change from pixel to pixel, so work out their slopes beforehand: across in xy, down in zw. */
export const LOOK = /* glsl */`
vec4 slopes( vec2 p ) { return vec4( dFdx( p ), dFdy( p ) ); }
vec4 look( sampler2D t, vec2 p, vec4 d ) { return textureGrad( t, p, d.xy, d.zw ); }
vec4 look( sampler2DArray t, float layer, vec2 p, vec4 d ) { return textureGrad( t, vec3( p, layer ), d.xy, d.zw ); }
`;

const MATTER = [ // roughness, metalness, relief, how well it holds snow
  [0.72, 0, 1, 0.2], [0.92, 0, 1.1, 0.4], [0.85, 0, 1, 0.3], [0.55, 0.12, 1, 0.1], [0.45, 0.35, 1, 0.6], [0.9, 0, 1, 0.2], [0.95, 0, 1.2, 0.4], [0.92, 0, 1, 0.3],
  [0.95, 0, 1.2, 1], [0.42, 0.45, 1, 0.9], [0.98, 0, 1, 1], [0.93, 0, 1, 0.75], [0.93, 0, 1, 0.3], [0.93, 0, 1.2, 0.8], [0.68, 0, 0, 0.35], [0.09, 0, 0, 0], [0.75, 0, 0, 0.1],
];
const LEAVES = [0.8, 0, 0, 0.5];

/**
 * How horses, wagons and people of the everyday town move. `gait` says what a vertex belongs to: 1 a limb (reach, hip
 * and side), 2 a wheel (its center), 3 a horse's neck, 4 its tail and 5 somebody's head (each with its pivot).
 * `stride` swings the limbs of whatever never stops. `stir` is set every frame instead (see bustle.js).
 */
const GAIT = /* glsl */`
attribute vec4 gait, stir; attribute vec2 stride;
void swing( inout vec2 p, vec2 pivot, float a ) { float c = cos( a ), s = sin( a ); p -= pivot; p = pivot + vec2( p.x * c - p.y * s, p.x * s + p.y * c ); }
void tread( inout vec3 p, float time ) {
  float who = float( gl_InstanceID ) * 1.7 + gait.z * 2.3, now = smoothstep( 0.82, 1.0, sin( time * 0.31 + who * 1.9 ) ) * stir.w;
  if ( gait.w < 1.5 ) {
    float up = max( gait.y - p.y, 0.0 ), side = gait.z * 3.1416, turn = stir.y + side;
    p.x += ( sin( time * stride.x + stride.y + side ) * step( 0.01, stride.x ) + sin( turn ) * stir.x ) * gait.x * up * 0.36;
    if ( gait.x > 0.0 ) p.y += up / gait.y * 0.42 * ( stir.x * max( 0.0, cos( turn ) ) + ( gait.x > 0.9 && gait.z < 0.1 && p.x > 0.0 ? now * max( 0.0, sin( time * 5.0 ) ) : 0.0 ) );
  } else if ( gait.w < 2.5 ) swing( p.xy, gait.xy, - stir.z / gait.y );
  else if ( gait.w < 3.5 ) {
    float a = 0.07 * sin( time * 0.8 + who ) + 0.05 * sin( time * 1.9 + who * 2.0 ) - 0.3 * smoothstep( 0.35, 0.9, sin( time * 0.17 + who ) ) + 0.13 * now * sin( time * 6.0 );
    float far = smoothstep( 0.0, 2.2, length( p.xy - gait.xy ) );
    swing( p.xy, gait.xy, ( a * stir.w + 0.06 * stir.x * sin( stir.y * 2.0 ) ) * far ); p.z += 0.22 * far * stir.w * sin( time * 0.43 + who * 1.3 );
  } else if ( gait.w < 4.5 ) p.z += max( 0.0, gait.y - p.y ) * stir.w * ( 0.05 * sin( time * 1.1 + who ) + 0.34 * smoothstep( 0.3, 0.9, sin( time * 0.7 + who * 2.7 ) ) * sin( time * 5.5 + who ) );
  else swing( p.xz, gait.xz, 0.75 * stir.w * sin( time * 0.37 + who ) * sin( time * 0.23 + who * 2.0 ) );
}
`;

function patch(material, state) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, live, bounced, material.userData.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */`#include <common>
      attribute vec4 tint; attribute vec2 meta; uniform highp sampler2D uState;
      varying vec4 vTint; varying vec2 vSkin; varying vec3 vWorld; varying vec3 vUp; varying float vAbove, vClear; flat varying float vLayer; flat varying vec4 vState; uniform sampler2D uLand, uNoise; uniform vec4 uPlot; uniform float uTime, uCloud; ${CLOUDED}
      #ifdef USE_GAIT
        ${GAIT}
      #endif
      #ifdef USE_PLAYERS
        ${PLAY}
      #endif`)
      .replace('#include <beginnormal_vertex>', /* glsl */`#include <beginnormal_vertex>
      vec3 stood = position, facing = objectNormal;
      #ifdef USE_PLAYERS
        play( stood, facing ); objectNormal = facing;
      #endif`)
      .replace('#include <begin_vertex>', /* glsl */`vec3 transformed = stood;
      vState = texelFetch( uState, ivec2( int( meta.y + 0.5 ), 0 ), 0 ); transformed.y = mix( vState.w, transformed.y, vState.x );
      #ifdef USE_GAIT
        tread( transformed, uTime );
      #endif
      vTint = vec4( pow( tint.rgb, vec3( 2.2 ) ), tint.a ); vSkin = uv; vLayer = meta.x;`)
      .replace('#include <project_vertex>', /* glsl */`
      vec4 wp = vec4( transformed, 1.0 ); vec3 wn = facing;
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; wn = mat3( instanceMatrix ) * wn;
      #endif
      #ifdef USE_INSTANCING_COLOR
        if ( tint.a > 0.995 ) vTint.rgb *= instanceColor;
      #endif
      vWorld = ( modelMatrix * wp ).xyz; vUp = mat3( modelMatrix ) * wn;
      vAbove = vWorld.y - textureLod( uLand, ( vWorld.xz - uPlot.xy ) * uPlot.zw, 0.0 ).a; vClear = clouded( vWorld.xz );
      #include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uWalls, uRelief; uniform sampler2D uSigns, uLeaves; uniform vec4 uMatter[18]; uniform float uSnow, uTime, uPlan; uniform sampler2D uNoise;
      varying vec4 vTint; varying vec2 vSkin; varying vec3 vWorld; varying vec3 vUp; varying float vAbove, vClear; flat varying float vLayer; flat varying vec4 vState; float gSnow, gOpen; vec4 gRelief; int gLayer; ${HAZE} ${LOOK} ${AROUND} ${MIRROR}`)
      .replace('#include <map_fragment>', /* glsl */`
      if (vState.z < 0.0) discard;
      gLayer = int( vLayer + 0.5 ); vec4 ds = slopes( vSkin ), tex; gRelief = vec4( 0.5 );
      if ( gLayer > 15 ) { tex = gLayer == 16 ? look( uSigns, vSkin, ds ) : look( uLeaves, vSkin, ds ); if ( tex.a < 0.4 ) discard; tex.rgb /= tex.a; }
      else { tex = look( uWalls, vLayer, vSkin, ds ); gRelief = look( uRelief, vLayer, vSkin, ds ); }
      float grime = texture2D( uNoise, vWorld.xz * 0.011 + vWorld.y * 0.017 ).r;
      diffuseColor.rgb = tex.rgb * vTint.rgb * ( gLayer == 15 ? 1.0 : 0.86 + 0.28 * grime );
      gSnow = uSnow * uMatter[ gLayer ].w * smoothstep( 0.28, 0.62, normalize( vUp ).y + ( grime - 0.5 ) * 0.5 ) * smoothstep( 0.55, 0.8, vTint.a );
      diffuseColor.rgb = mix( diffuseColor.rgb, vec3( 0.86, 0.89, 0.95 ), gSnow );`)
      .replace('#include <color_fragment>', '')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( clamp( uMatter[ gLayer ].x + ( gRelief.b - 0.5 ) * 0.2, 0.05, 1.0 ), 0.8, gSnow );')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = uMatter[ gLayer ].y * ( 1.0 - gSnow );')
      .replace('#include <normal_fragment_maps>', /* glsl */`
      { vec3 q0 = dFdx( - vViewPosition ), q1 = dFdy( - vViewPosition ); vec2 s0 = dFdx( vSkin ), s1 = dFdy( vSkin );
        vec3 a = cross( q1, normal ), b = cross( normal, q0 ), T = a * s0.x + b * s1.x, B = a * s0.y + b * s1.y; float k = max( dot( T, T ), dot( B, B ) ); k = k == 0.0 ? 0.0 : inversesqrt( k );
        vec2 r = ( gRelief.rg * 2.0 - 1.0 ) * uMatter[ gLayer ].z * ( 1.0 - gSnow * 0.8 );
        if ( gLayer == 15 ) r = ( texture2D( uNoise, vWorld.xz * 0.05 + vWorld.y * 0.03 ).rg - 0.5 ) * 0.025;
        normal = normalize( T * ( r.x * k ) + B * ( r.y * k ) + normal * sqrt( max( 0.05, 1.0 - dot( r, r ) ) ) ); }`)
      .replace('#include <lights_fragment_maps>', /* glsl */`
      vec3 facing = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ), lamp = glow( plot( vWorld + facing * 4.0, vAbove + facing.y * 7.0 ), facing, gOpen );
      irradiance += PI * lamp;
      // what shines shows the sky, and a window the houses across the street as well
      if ( gLayer == 15 && uPlan < 0.5 ) radiance += windowpane( vWorld, facing, vAbove, step( 0.5, fract( vSkin.y * 2.0 ) ) ); else radiance += metalnessFactor > 0.05 ? sheen( vWorld, facing, lamp, gOpen, roughnessFactor ) : lamp;`)
      .replace('#include <aomap_fragment>', /* glsl */`
      reflectedLight.directDiffuse *= vClear; reflectedLight.directSpecular *= vClear; reflectedLight.indirectDiffuse *= mix( 1.0, vTint.a, 0.6 ); reflectedLight.indirectSpecular *= vTint.a * vTint.a;
      // Keep the gold highlight visible across town without washing out
      // the roof and dark glass when the camera comes down to the street.
      float glow = vState.y * mix( 0.11, 1.0, smoothstep( 260.0, 650.0, length( vViewPosition ) ) );
      totalEmissiveRadiance += vec3( 1.0, 0.62, 0.22 ) * glow * ( 0.16 + 0.35 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.0 ) );`)
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance; outgoingLight = mix( outgoingLight, vec3( dot( outgoingLight, vec3( 0.3, 0.55, 0.15 ) ) ) * vec3( 1.02, 1.0, 0.96 ), vState.z );')
      .replace('#include <tonemapping_fragment>', `float around = dot( totalDiffuse + totalSpecular, vec3( 0.3, 0.55, 0.15 ) ); around = clamp( dot( reflectedLight.indirectDiffuse + reflectedLight.indirectSpecular, vec3( 0.3, 0.55, 0.15 ) ) / max( around, 1e-4 ), 0.0, 1.0 );
        gl_FragColor.rgb = haze( gl_FragColor.rgb, vWorld );\n#include <tonemapping_fragment>\ngl_FragColor.a = 1.0 - 0.75 * around; if ( uPlan > 0.5 ) gl_FragColor = vec4( max( diffuseColor.rgb, 0.0 ), vWorld.y );`);
  };
  material.customProgramCacheKey = () => 'town';
  return material;
}

export class TownMaterial extends THREE.MeshStandardMaterial {
  /** `moves` is 'gait' for the everyday town on its feet and 'players' for the people of the photographs. */
  constructor(skins, state, signs = null, moves = null, matter = MATTER) {
    super({ fog: false }); this.defines.USE_LIVE = 1; if (moves) this.defines['USE_' + moves.toUpperCase()] = 1;
    this.userData.uniforms = { uWalls: { value: skins.color }, uRelief: { value: skins.relief }, uState: { value: state }, uSigns: { value: signs }, uMatter: { value: [...matter, LEAVES].map((m) => new THREE.Vector4(...m)) }, ...(moves === 'players' && { uPlayers: { value: null } }) };
    patch(this);
  }
}

/** What the moving shadows are drawn with. It bends a figure the same way. */
export function darkness(moves, uniforms) {
  const m = new THREE.MeshBasicMaterial({ colorWrite: false });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\n' + (moves === 'players' ? PLAY : ''))
      .replace('#include <begin_vertex>', moves === 'players' ? 'vec3 transformed = position, facing = normal; play( transformed, facing );' : '#include <begin_vertex>');
  };
  m.customProgramCacheKey = () => 'darkness-' + moves;
  return m;
}

/** Depth pass that follows the same rising and sinking of buildings. */
export function depthMaterial(state) {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => {
    s.uniforms.uState = { value: state };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 meta; uniform highp sampler2D uState;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 q = texelFetch( uState, ivec2( int( meta.y + 0.5 ), 0 ), 0 ); transformed.y = mix( q.w, transformed.y, q.x ); }');
  };
  m.customProgramCacheKey = () => 'town-depth';
  return m;
}

/** Depth pass for trees, whose leaves let the sun through between them. */
export function leafShadow() {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => {
    s.uniforms.uLeaves = air.uLeaves;
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 meta; varying vec3 vLeaf;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvLeaf = vec3( uv, meta.x );');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D uLeaves; varying vec3 vLeaf;').replace('#include <map_fragment>', 'if ( vLeaf.z > 16.5 && texture2D( uLeaves, vLeaf.xy ).a < 0.4 ) discard;');
  };
  m.customProgramCacheKey = () => 'leaf-depth';
  return m;
}

/** One row of numbers per building: how far it has risen, glow, fade, ground level. */
export function stateTexture(count) {
  const data = new Float32Array((count + 1) * 4).fill(0);
  for (let i = 0; i <= count; i++) data[i * 4] = 1;
  const t = new THREE.DataTexture(data, count + 1, 1, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true; return t;
}

/** Run a function away from the page, so that it holds nothing up. In there it can't use anything from outside itself. */
const aside = (work, job) => new Promise((resolve, reject) => {
  const here = () => work(job).then(resolve, reject);
  try {
    const script = URL.createObjectURL(new Blob([`onmessage = async ({ data }) => {
      try { const made = await (${work})(data); postMessage({ made }, Object.values(made).flatMap((v) => v.buffer ?? [])); } catch (e) { postMessage({ error: e.message }); }
    }`], { type: 'text/javascript' })), worker = new Worker(script), done = () => { worker.terminate(); URL.revokeObjectURL(script); };
    worker.onmessage = ({ data }) => { done(); if (data.error) reject(new Error(data.error)); else resolve(data.made); };
    worker.onerror = () => { done(); here(); }; // a browser may block workers like this one
    worker.postMessage(job);
  } catch { here(); }
});

/** Cut a sheet of cols x rows tiles into layers, and build normals from the sheet of heights. */
async function cut({ sheets, cols, rows, size, strength }) {
  const W = cols * size, H = rows * size, n = cols * rows, wrap = size - 1;
  const [ca, cb] = await Promise.all(sheets.map(async (url) => {
    const r = await fetch(url);
    if (!r.ok) throw new Error('Could not load ' + url + ' (' + r.status + ')');
    const picture = await createImageBitmap(await r.blob()), g = new OffscreenCanvas(W, H).getContext('2d', { willReadFrequently: true });
    g.drawImage(picture, 0, 0, W, H); picture.close();
    return g.getImageData(0, 0, W, H).data;
  }));
  const color = new Uint8Array(size * size * 4 * n), relief = new Uint8Array(size * size * 4 * n), mean = new Float64Array(n * 3);
  const line = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, lut = Float32Array.from({ length: 256 }, (_, i) => line(i));
  for (let k = 0; k < n; k++) {
    const corner = (Math.floor(k / cols) * W + (k % cols)) * size; let red = 0, green = 0, blue = 0;
    for (let y = 0; y < size; y++) {
      const v = size - 1 - y, row = corner + v * W, up = corner + ((v - 1) & wrap) * W, down = corner + ((v + 1) & wrap) * W; // image rows run down, texture rows up
      for (let x = 0; x < size; x++) {
        const o = (k * size * size + y * size + x) * 4, i = (row + x) * 4;
        color[o] = ca[i]; color[o + 1] = ca[i + 1]; color[o + 2] = ca[i + 2]; color[o + 3] = 255; red += lut[ca[i]]; green += lut[ca[i + 1]]; blue += lut[ca[i + 2]];
        const dx = ((cb[(row + ((x - 1) & wrap)) * 4] - cb[(row + ((x + 1) & wrap)) * 4]) / 255) * strength, dy = ((cb[(down + x) * 4] - cb[(up + x) * 4]) / 255) * strength, l = 1 / Math.sqrt(dx * dx + dy * dy + 1);
        relief[o] = (dx * l * 0.5 + 0.5) * 255; relief[o + 1] = (dy * l * 0.5 + 0.5) * 255; relief[o + 2] = cb[i]; relief[o + 3] = 255;
      }
    }
    mean.set([red, green, blue].map((v) => v / (size * size)), k * 3);
  }
  return { color, relief, mean };
}

/** The surfaces of a town, as the layers of two array textures. A town can be built with them right away, but only be seen once `ready` says that their pictures are in. */
export function skins(base, cols, rows, size, anisotropy, strength = 2) {
  const n = cols * rows, mean = Array.from({ length: n }, () => new THREE.Vector3());
  const [color, relief] = [THREE.SRGBColorSpace, THREE.NoColorSpace].map((space) => { const t = new THREE.DataArrayTexture(null, size, size, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = anisotropy; t.colorSpace = space; return t; });
  const ready = aside(cut, { sheets: ['.webp', '-height.webp'].map((end) => import.meta.resolve(base + end)), cols, rows, size, strength }).then((made) => {
    color.image.data = made.color; relief.image.data = made.relief; color.needsUpdate = relief.needsUpdate = true;
    mean.forEach((v, i) => v.fromArray(made.mean, i * 3));
  });
  ready.catch(() => {}); // A failure is for whoever waits for the pictures, which may only be later.
  return { color, relief, mean, ready };
}

/** Tileable smooth noise: four independent channels. */
export function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4); let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let ch = 0; ch < 4; ch++) {
    const sum = new Float32Array(size * size); let total = 0;
    for (let o = 0; o < 5; o++) {
      const cells = 4 << o, g = Float32Array.from({ length: cells * cells }, rnd), amp = 1 / Math.pow(1.85, o); total += amp;
      // the cell of the grid that each row or column falls in, the next one, and how far it is between them
      const at = new Uint8Array(size), next = new Uint8Array(size), part = new Float64Array(size);
      for (let x = 0; x < size; x++) { const u = (x / size) * cells, i = Math.floor(u), t = u - i; at[x] = i; next[x] = (i + 1) % cells; part[x] = t * t * t * (t * (t * 6 - 15) + 10); }
      for (let y = 0; y < size; y++) {
        const j = at[y] * cells, j1 = next[y] * cells, b = part[y];
        for (let x = 0; x < size; x++) { const i = at[x], i1 = next[x], a = part[x]; sum[y * size + x] += amp * ((g[j + i] * (1 - a) + g[j + i1] * a) * (1 - b) + (g[j1 + i] * (1 - a) + g[j1 + i1] * a) * b); }
      }
    }
    let lo = 1e9, hi = -1e9; for (const v of sum) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < size * size; i++) data[i * 4 + ch] = ((sum[i] - lo) / (hi - lo)) * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
