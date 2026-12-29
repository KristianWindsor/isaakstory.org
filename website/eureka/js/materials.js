// The one material that covers buildings, vehicles and fences, and the haze shared with ground and sky.
import * as THREE from 'three';

/** Uniforms every surface shares. */
export const air = {
  uTime: { value: 0 }, uSun: { value: new THREE.Vector3(0.4, 0.6, 0.5) }, uHaze: { value: new THREE.Color() }, uHazeSun: { value: new THREE.Color() }, uDensity: { value: 0.00006 },
  uSnow: { value: 0 }, uNoise: { value: null }, uCloud: { value: 0 },
};
export const HAZE = /* glsl */`
uniform vec3 uHaze, uHazeSun, uSun; uniform float uDensity;
vec3 haze( vec3 c, vec3 world ) {
  vec3 v = world - cameraPosition; float d = length( v ); v /= d;
  float f = 1.0 - exp( - pow( d * uDensity, 1.25 ) ), s = pow( max( dot( v, uSun ), 0.0 ), 7.0 );
  return mix( c, mix( uHaze, uHazeSun, s ), f );
}
`;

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

function patch(material, state) {
  material.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, material.userData.uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', /* glsl */`#include <common>
      attribute vec4 tint; attribute vec2 meta; uniform highp sampler2D uState;
      varying vec4 vTint; varying vec2 vSkin; varying vec3 vWorld; varying vec3 vUp; flat varying float vLayer; flat varying vec4 vState;
      #ifdef USE_GAIT
        attribute vec3 gait; attribute vec2 stride; uniform float uTime;
      #endif`)
      .replace('#include <begin_vertex>', /* glsl */`#include <begin_vertex>
      vState = texelFetch( uState, ivec2( int( meta.y + 0.5 ), 0 ), 0 ); transformed.y = mix( vState.w, transformed.y, vState.x );
      #ifdef USE_GAIT
        transformed.x += sin( uTime * stride.x + stride.y + gait.z * 3.1416 ) * gait.x * max( gait.y - transformed.y, 0.0 ) * 0.36 * step( 0.01, stride.x );
      #endif
      vTint = vec4( pow( tint.rgb, vec3( 2.2 ) ), tint.a ); vSkin = uv; vLayer = meta.x;`)
      .replace('#include <project_vertex>', /* glsl */`
      vec4 wp = vec4( transformed, 1.0 ); vec3 wn = normal;
      #ifdef USE_INSTANCING
        wp = instanceMatrix * wp; wn = mat3( instanceMatrix ) * wn;
      #endif
      #ifdef USE_INSTANCING_COLOR
        if ( tint.a > 0.995 ) vTint.rgb *= instanceColor;
      #endif
      vWorld = ( modelMatrix * wp ).xyz; vUp = mat3( modelMatrix ) * wn;
      #include <project_vertex>`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
      precision highp sampler2DArray; uniform sampler2DArray uWalls, uRelief; uniform sampler2D uSigns; uniform vec4 uMatter[17]; uniform float uSnow, uTime; uniform sampler2D uNoise;
      varying vec4 vTint; varying vec2 vSkin; varying vec3 vWorld; varying vec3 vUp; flat varying float vLayer; flat varying vec4 vState; float gSnow; vec4 gRelief; int gLayer; ${HAZE}`)
      .replace('#include <map_fragment>', /* glsl */`
      if (vState.z < 0.0 || vState.z > fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))))) discard;
      gLayer = int( vLayer + 0.5 ); vec3 skin = vec3( vSkin, float( gLayer ) ); vec4 tex = texture( uWalls, skin ); gRelief = texture( uRelief, skin ); if ( gLayer == 16 ) { tex = texture2D( uSigns, vSkin ); if ( tex.a < 0.4 ) discard; tex.rgb /= tex.a; }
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
      .replace('#include <aomap_fragment>', /* glsl */`
      reflectedLight.indirectDiffuse *= vTint.a; reflectedLight.indirectSpecular *= vTint.a * vTint.a;
      // Keep the gold highlight visible across town without washing out
      // the roof and dark glass when the camera comes down to the street.
      float glow = vState.y * mix( 0.11, 1.0, smoothstep( 260.0, 650.0, length( vViewPosition ) ) );
      totalEmissiveRadiance += vec3( 1.0, 0.62, 0.22 ) * glow * ( 0.16 + 0.35 * pow( 1.0 - saturate( dot( normal, normalize( vViewPosition ) ) ), 2.0 ) );`)
      .replace('vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;', 'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance; outgoingLight = mix( outgoingLight, vec3( dot( outgoingLight, vec3( 0.3, 0.55, 0.15 ) ) ) * vec3( 1.02, 1.0, 0.96 ), vState.z );')
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = haze( gl_FragColor.rgb, vWorld );\n#include <tonemapping_fragment>');
  };
  material.customProgramCacheKey = () => 'town';
  return material;
}

export class TownMaterial extends THREE.MeshStandardMaterial {
  constructor(skins, state, signs = null, walks = false, matter = MATTER) {
    super({ fog: false }); if (walks) this.defines.USE_GAIT = 1;
    this.userData.uniforms = { uWalls: { value: skins.color }, uRelief: { value: skins.relief }, uState: { value: state }, uSigns: { value: signs }, uMatter: { value: matter.map((m) => new THREE.Vector4(...m)) } };
    patch(this);
  }
}

/** Depth pass that follows the same rising and sinking of buildings. */
export function depthMaterial(state) {
  const m = new THREE.MeshDepthMaterial();
  m.onBeforeCompile = (s) => {
    s.uniforms.uState = { value: state };
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nattribute vec2 meta; uniform highp sampler2D uState;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\n{ vec4 q = texelFetch( uState, ivec2( int( meta.y + 0.5 ), 0 ), 0 ); transformed.y = mix( q.w, transformed.y, q.z > 0.5 ? 0.0 : q.x ); }');
  };
  m.customProgramCacheKey = () => 'town-depth';
  return m;
}

/** One row of numbers per building: how far it has risen, glow, fade, ground level. A fade from 0 to 1 thins it out, shadow
 *  included, and -1 cuts it away but leaves the shadow. */
export function stateTexture(count) {
  const data = new Float32Array((count + 1) * 4).fill(0);
  for (let i = 0; i <= count; i++) data[i * 4] = 1;
  const t = new THREE.DataTexture(data, count + 1, 1, THREE.RGBAFormat, THREE.FloatType);
  t.needsUpdate = true; return t;
}

const image = (url) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not load ' + url)); i.src = url; });
function pixels(img, w, h) { const c = document.createElement('canvas'); c.width = w; c.height = h; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(img, 0, 0, w, h); return g.getImageData(0, 0, w, h).data; }

/** Cut an atlas of cols x rows tiles into the layers of an array texture; build normals from the height sheet. */
export async function skins(base, cols, rows, size, anisotropy, strength = 2) {
  const [a, b] = await Promise.all([image(base + '.webp'), image(base + '-height.webp')]), W = cols * size, H = rows * size, ca = pixels(a, W, H), cb = pixels(b, W, H), n = cols * rows;
  const color = new Uint8Array(size * size * 4 * n), relief = new Uint8Array(size * size * 4 * n), wrap = size - 1;
  const mean = [], line = (v) => { v /= 255; return v <= 0.04045 ? v / 12.92 : Math.pow((v + 0.055) / 1.055, 2.4); }, lut = Float32Array.from({ length: 256 }, (_, i) => line(i));
  for (let k = 0; k < n; k++) {
    const sum = [0, 0, 0], ox = (k % cols) * size, oy = Math.floor(k / cols) * size, h = (x, y) => cb[((oy + (y & wrap)) * W + ox + (x & wrap)) * 4];
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
      const v = size - 1 - y, o = (k * size * size + y * size + x) * 4, i = ((oy + v) * W + ox + x) * 4; // image rows run down, texture rows up
      color[o] = ca[i]; color[o + 1] = ca[i + 1]; color[o + 2] = ca[i + 2]; color[o + 3] = 255; sum[0] += lut[ca[i]]; sum[1] += lut[ca[i + 1]]; sum[2] += lut[ca[i + 2]];
      const dx = ((h(x - 1, v) - h(x + 1, v)) / 255) * strength, dy = ((h(x, v + 1) - h(x, v - 1)) / 255) * strength, l = 1 / Math.hypot(dx, dy, 1);
      relief[o] = (dx * l * 0.5 + 0.5) * 255; relief[o + 1] = (dy * l * 0.5 + 0.5) * 255; relief[o + 2] = cb[i]; relief[o + 3] = 255;
    }
    mean.push(new THREE.Vector3(...sum.map((v) => v / (size * size))));
  }
  const make = (d, srgb) => { const t = new THREE.DataArrayTexture(d, size, size, n); t.format = THREE.RGBAFormat; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.anisotropy = anisotropy; if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t; };
  return { color: make(color, true), relief: make(relief, false), mean };
}

/** Tileable smooth noise: four independent channels. */
export function noiseTexture(size = 256) {
  const data = new Uint8Array(size * size * 4); let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let ch = 0; ch < 4; ch++) {
    const sum = new Float32Array(size * size); let total = 0;
    for (let o = 0; o < 5; o++) {
      const cells = 4 << o, g = Float32Array.from({ length: cells * cells }, rnd), amp = 1 / Math.pow(1.85, o); total += amp;
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = (x / size) * cells, v = (y / size) * cells, i = Math.floor(u), j = Math.floor(v), s = (t) => t * t * t * (t * (t * 6 - 15) + 10), a = s(u - i), b = s(v - j), i1 = (i + 1) % cells, j1 = (j + 1) % cells;
        sum[y * size + x] += amp * ((g[j * cells + i] * (1 - a) + g[j * cells + i1] * a) * (1 - b) + (g[j1 * cells + i] * (1 - a) + g[j1 * cells + i1] * a) * b);
      }
    }
    let lo = 1e9, hi = -1e9; for (const v of sum) { lo = Math.min(lo, v); hi = Math.max(hi, v); }
    for (let i = 0; i < size * size; i++) data[i * 4 + ch] = ((sum[i] - lo) / (hi - lo)) * 255;
  }
  const t = new THREE.DataTexture(data, size, size, THREE.RGBAFormat); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.generateMipmaps = true; t.needsUpdate = true; return t;
}
