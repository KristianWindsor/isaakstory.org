// The ground of 2026: lawns, walks, gravel and fields colored from the aerial photograph, and streets of asphalt with curbs.
import * as THREE from 'three';
import { air, CLOUDED, HAZE, LOOK } from '../materials.js';
import { AROUND, bounced } from '../bounce.js';
import { WATER } from '../water.js';
import { bounds, clamp, smooth } from '../kit.js';
import { FRAME, FIELD, along } from './streets.js';
import { paintStrip, readStrip } from '../cemetery-plan.js';

const WIDE = 24000; // half the width of the country picture, in feet
const image = (name) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => no(new Error('Could not load ' + name)); i.src = '/eureka/textures/2026/' + name + '.webp'; });

/** Load the ground pictures. They were made from the federal photographs described in docs/eureka.md. */
export const pictures = async () => Object.fromEntries(await Promise.all(['cover', 'pavement', 'lawns', 'country', 'water'].map(async (n) => [n, await image(n)])));

/** Colors of the cover picture: hard ground in red, and loose ground in green besides. */
const GROUND = { concrete: '#f00', gravel: '#ff0', grass: '#000' };
/** Trace a plan polygon on a ground picture with k pixels to the foot. */
const outline = (g, poly, k) => { g.beginPath(); poly.forEach(([x, z], i) => g[i ? 'lineTo' : 'moveTo']((x - FRAME.x) * k, (z - FRAME.z) * k)); g.closePath(); };

const SHARED = /* glsl */`
  precision highp sampler2DArray; varying vec3 vWorld; uniform sampler2DArray uGround, uRelief; uniform vec3 uMean[8];
  uniform sampler2D uCover, uLawn, uPave, uShade, uCountry, uWet, uNoise; uniform vec4 uFrame; uniform float uCloud, uTime, uPlan; ${HAZE} ${LOOK} ${AROUND} ${CLOUDED} ${WATER}
  vec2 gBump; float gAo, gShade, gRough, gWater, gShore, gOpen; vec4 gSlope;
  vec3 skin( float layer, vec2 uv, vec4 d, float w ) { if ( w > 0.0 ) gBump += ( look( uRelief, layer, uv, d ).rg * 2.0 - 1.0 ) * w; return look( uGround, layer, uv, d ).rgb / uMean[ int( layer ) ]; }
  float edgeOf( vec4 c ) { return ( c.b * 255.0 - 128.0 ) / 5.0; }
  // How much of a pixel px feet wide is covered by a line of a given half width at distance s.
  float stripe( float s, float half_, float px ) { return clamp( ( s + half_ ) / px + 0.5, 0.0, 1.0 ) - clamp( ( s - half_ ) / px + 0.5, 0.0, 1.0 ); }
  vec3 concrete( vec2 w, vec4 dw, vec3 c, float far, float size ) {
    vec4 a = look( uNoise, w * 0.9, dw * 0.9 ), b = look( uNoise, w / 23.0, dw / 23.0 ); float near = 1.0 - smoothstep( 15.0, 130.0, far );
    vec2 q = abs( fract( w / size ) - 0.5 ) * size, px = max( abs( dw.xy ) + abs( dw.zw ), vec2( 0.012 ) );
    float joint = max( stripe( size * 0.5 - q.x, 0.035, px.x ), stripe( size * 0.5 - q.y, 0.035, px.y ) );
    vec2 slab = floor( w / size ); float tone = fract( sin( dot( slab, vec2( 12.9898, 78.233 ) ) ) * 43758.5453 );
    gRough = 0.9; gBump += ( a.rg - 0.5 ) * 0.10 * near;
    return c * ( 0.94 + 0.12 * tone * near ) * ( 0.88 + 0.24 * b.g ) * mix( 1.0, 0.86 + 0.28 * a.b, near ) * ( 1.0 - 0.42 * joint );
  }
  // Asphalt: pale stones in dark binder. Unless it is fresh, cracks run across and along the street, many of them sealed in tar.
  vec3 asphalt( vec2 w, vec3 c, float far, float fresh ) {
    // only the finest grain of the noise, so that no larger pattern repeats, and only where a pixel can show it
    vec2 q = w * 0.61, r = mat2( 0.8, 0.6, -0.6, 0.8 ) * w * 0.23; float lod = log2( max( length( fwidth( q ) ) * 256.0, 0.001 ) );
    vec4 fine = 0.5 + ( texture2D( uNoise, q ) - texture2D( uNoise, q, 2.5 ) ) * 3.6 * ( 1.0 - smoothstep( 0.0, 2.6, lod ) ), grit = 0.5 + ( texture2D( uNoise, r ) - texture2D( uNoise, r, 2.5 ) ) * 2.4 * ( 1.0 - smoothstep( 1.0, 3.6, lod ) );
    vec4 mid = texture2D( uNoise, w / 17.0 ), big = texture2D( uNoise, w / 170.0 ); float near = 1.0 - smoothstep( 14.0, 120.0, far );
    float stone = clamp( fine.r + ( grit.g - 0.5 ), 0.0, 1.0 );
    c *= ( 0.58 + 0.84 * stone ) * ( 0.88 + 0.24 * mid.g ) * ( 0.92 + 0.16 * big.b );
    vec2 bend = w + ( texture2D( uNoise, w / 73.0 ).rg - 0.5 ) * 8.0 + ( texture2D( uNoise, w / 11.0 ).ba - 0.5 ) * 1.3, px = max( fwidth( w ), vec2( 0.02 ) ) * 1.2;
    vec2 row = vec2( 37.0, 29.0 ), k = floor( bend / row ), s = abs( fract( bend / row ) - 0.5 ) * row; vec2 pick = fract( sin( k * vec2( 91.7, 47.3 ) + 3.0 ) * 4375.85 );
    vec2 on = smoothstep( vec2( 0.44, 0.52 ), vec2( 0.5, 0.58 ), vec2( texture2D( uNoise, w / 260.0 + pick.x ).r, texture2D( uNoise, w / 330.0 + pick.y ).g ) );
    float tar = max( stripe( s.x, 0.10 * ( 0.5 + mid.r ), px.x ) * on.x, stripe( s.y, 0.09 * ( 0.5 + mid.b ), px.y ) * on.y ) * ( 1.0 - fresh );
    // fine cracks that nobody has filled
    vec2 web = w + ( texture2D( uNoise, w / 31.0 ).gr - 0.5 ) * 5.0 + ( texture2D( uNoise, w / 5.0 ).ba - 0.5 ) * 0.5; vec2 t = abs( fract( web / vec2( 9.0, 11.0 ) ) - 0.5 ) * vec2( 9.0, 11.0 ); float worn = smoothstep( 0.55, 0.66, texture2D( uNoise, w / 95.0 + 0.6 ).b );
    float crack = max( stripe( t.x, 0.022, px.x ), stripe( t.y, 0.022, px.y ) ) * worn * near * ( 1.0 - fresh );
    gRough = mix( 0.93, 0.62, tar ); gBump += ( fine.rg - 0.5 ) * 0.34 * near * ( 1.0 - tar );
    return mix( c, vec3( 0.028, 0.028, 0.030 ), clamp( tar * 0.86 + crack * 0.62, 0.0, 0.9 ) );
  }
  vec3 plain( vec3 c, float keep ) { return mix( vec3( dot( c, vec3( 0.3, 0.55, 0.15 ) ) ), c, keep ); }
`;

/** A lit surface whose color is worked out from its place on the plan. A `sheer` one lets the ground under it show through. */
function surface(name, uniforms, color, { head = '', vertex = '', sheer = false } = {}) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, fog: false });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, bounced, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;' + (vertex ? vertex.split('//main')[0] : '')).replace('#include <project_vertex>', 'vWorld = transformed;' + (vertex.split('//main')[1] || '') + '\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\n' + SHARED + head)
      .replace('#include <map_fragment>', `gBump = vec2( 0.0 ); gAo = 1.0; gRough = 1.0; gWater = gShore = 0.0; vec2 w = vWorld.xz; gSlope = slopes( w ); float far = uPlan > 0.5 ? 300.0 : length( vWorld - cameraPosition ); vec3 col; ${color}\ngShade = clouded( w ); diffuseColor.rgb = col;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gRough;')
      .replace('#include <normal_fragment_maps>', 'normal = normalize( normal + ( viewMatrix * vec4( gBump.x, 0.0, gBump.y, 0.0 ) ).xyz * 0.75 );')
      .replace('#include <lights_fragment_maps>', 'vec3 facing = normalize( ( vec4( normal, 0.0 ) * viewMatrix ).xyz ), lamp = glow( plot( vWorld, 1.0 ), facing, gOpen ); irradiance += PI * lamp; radiance += lamp;')
      .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= mix( 1.0, gAo, 0.35 ); reflectedLight.indirectSpecular *= 0.6; reflectedLight.directDiffuse *= gShade; reflectedLight.directSpecular *= gShade;')
      .replace('#include <tonemapping_fragment>', /* glsl */`
      float around = clamp( dot( reflectedLight.indirectDiffuse, vec3( 0.3, 0.55, 0.15 ) ) / max( dot( totalDiffuse, vec3( 0.3, 0.55, 0.15 ) ), 1e-4 ), 0.0, 1.0 );
      if ( gWater > 0.0 ) gl_FragColor.rgb = mix( gl_FragColor.rgb, water( vWorld, gSlope, gl_FragColor.rgb, gShore, reflectedLight.directDiffuse, far, gShade ), gWater );
      gl_FragColor.rgb = haze( gl_FragColor.rgb, vWorld );
      #include <tonemapping_fragment>
      ${sheer ? 'if ( uPlan > 0.5 ) discard;' : 'gl_FragColor.a = mix( 1.0 - 0.75 * around, 0.0, gWater ); if ( uPlan > 0.5 ) gl_FragColor = vec4( max( diffuseColor.rgb, 0.0 ), vWorld.y );'}`);
  };
  m.customProgramCacheKey = () => 'modern-' + name;
  return m;
}

const texture = (img, srgb, aniso) => {
  const t = new THREE.Texture(img);
  t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = aniso;
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.needsUpdate = true; return t;
};

export class ModernGround extends THREE.Group {
  constructor(survey, streets, skins, pics, { small = false } = {}) {
    super();
    Object.assign(this, { survey, streets });
    const aniso = small ? 4 : 8;
    this.textures = [this.cover(pics.cover, aniso), texture(this.patched(pics.lawns, 'grass'), true, aniso), texture(this.patched(pics.pavement), true, aniso), this.shade(survey), texture(pics.country, true, aniso), texture(pics.water, false, 2)];
    const [cover, lawn, pave, shade, country, wet] = this.textures, ways = roads(survey);
    this.u = {
      uGround: { value: skins.color }, uRelief: { value: skins.relief }, uMean: { value: skins.mean }, uCover: { value: cover }, uLawn: { value: lawn }, uPave: { value: pave }, uShade: { value: shade }, uCountry: { value: country }, uWet: { value: wet },
      uFrame: { value: new THREE.Vector4(FRAME.x, FRAME.z, FRAME.w, FRAME.d) }, uRoads: { value: ways.map((r) => r.line) }, uFresh: { value: ways.map((r) => r.fresh) },
    };
    const zion = texture(paintStrip(survey.year, small ? .5 : 1), false, aniso);
    this.textures.push(zion);
    this.u.uZion = { value: zion };
    const land = this.land(); this.add(land, this.paving(small ? 12 : 8), this.curbs(small ? 11 : 6), this.marks()); if (streets.lots.length) this.add(this.raised(land.material, small ? 2.5 : 1.5));
  }

  /** A ground picture recolored where the survey says that it is out of date. The tones of the photograph still show through. */
  patched(img, only = null) {
    const list = (this.survey.patches || []).filter((p) => p.color && (p.ground === 'grass') === (only === 'grass')); if (!list.length) return img;
    const c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false }); c.width = img.naturalWidth; c.height = img.naturalHeight; g.drawImage(img, 0, 0); g.globalAlpha = .82;
    for (const p of list) { outline(g, p.poly, c.width / FRAME.w); g.fillStyle = p.color; g.fill(); }
    return c;
  }
  /** Raised lots, on a mesh fine enough for their banks. */
  raised(material, size) {
    const { streets } = this, pos = [], nor = [], idx = [];
    for (const { box: [x0, z0, x1, z1], sides } of streets.lots) {
      // a side without a bank drops at a wall, so the mesh has a line on either side of the drop
      const lines = (a, b, k) => [...Array.from({ length: Math.ceil((b - a) / size) + 1 }, (_, i) => a + i * size), ...sides.filter((s) => !s[4] && Math.abs(s[2 + k]) > .999).flatMap((s) => [s[k], s[k] + .06 * s[2 + k]])].sort((p, q) => p - q);
      const xs = lines(x0, x1, 0), zs = lines(z0, z1, 1), nx = xs.length, nz = zs.length, id = new Int32Array(nx * nz).fill(-1), X = (i) => xs[i], Z = (j) => zs[j], up = (i, j) => streets.rise(X(i), Z(j)) > .004;
      const v = (i, j) => { const k = j * nx + i; if (id[k] < 0) { const x = X(i), z = Z(j), e = .5, a = streets.base(x - e, z) - streets.base(x + e, z), b = streets.base(x, z - e) - streets.base(x, z + e), l = Math.hypot(a, 1, b); id[k] = pos.length / 3; pos.push(x, streets.base(x, z), z); nor.push(a / l, 1 / l, b / l); } return id[k]; };
      for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) if (up(i, j) || up(i + 1, j) || up(i, j + 1) || up(i + 1, j + 1)) { const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); idx.push(a, c, b, b, c, d); }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const mesh = new THREE.Mesh(g, material); mesh.receiveShadow = true; return mesh;
  }

  /** The cover picture with two more channels: distance to the asphalt, and the ramps behind cut curbs. */
  cover(img, aniso) {
    const { w, h, d, a } = this.streets, c = document.createElement('canvas'), g = c.getContext('2d', { willReadFrequently: true });
    c.width = w; c.height = h; g.drawImage(img, 0, 0, w, h);
    for (const p of this.survey.patches || []) { outline(g, p.poly, w / FRAME.w); g.fillStyle = GROUND[p.ground]; g.fill(); }
    const data = new Uint8Array(g.getImageData(0, 0, w, h).data.buffer);
    for (let k = 0, o = 0; k < w * h; k++, o += 4) { data[o + 2] = clamp(Math.round(d[k] / 64 * 5 + 128), 0, 255); data[o + 3] = a[k]; }
    const t = new THREE.DataTexture(data, w, h); t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.magFilter = THREE.LinearFilter; t.anisotropy = aniso; t.needsUpdate = true; return t;
  }
  /** Shade beside walls in red, lakes in green, bare earth under trees in blue. */
  shade(survey) {
    const c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false }), k = 1 / 4; c.width = FRAME.w * k; c.height = FRAME.d * k;
    g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.setTransform(k, 0, 0, k, -FRAME.x * k, -FRAME.z * k); g.lineJoin = 'round'; g.globalCompositeOperation = 'lighter';
    const path = (poly) => { g.beginPath(); poly.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); };
    for (const w of survey.water) { path(w.poly); g.fillStyle = '#0f0'; g.fill(); }
    for (const b of survey.buildings) for (const p of b.parts) { path(p.poly); g.fillStyle = 'rgb(140,0,0)'; g.fill(); for (const [w, s] of [[5, 70], [13, 34], [26, 18]]) { g.lineWidth = w; g.strokeStyle = `rgb(${s},0,0)`; g.stroke(); } }
    for (const [x, z, , r] of survey.trees) for (const [q, s] of [[.95, 45], [.6, 70]]) { g.beginPath(); g.arc(x, z, r * q, 0, 7); g.fillStyle = `rgb(0,0,${s})`; g.fill(); }
    const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 4; return t;
  }

  /** Everything but the asphalt streets, out to the horizon. */
  land() {
    const { streets } = this, run = (a, b) => { const v = []; for (let i = 0; i < Math.round((b - a) / streets.step) + 1; i++) v.push(a + i * streets.step); let s = streets.step, lo = a, hi = b; while (hi < 62000) { s *= 1.17; hi += s; v.push(hi); } s = streets.step; while (lo > -62000) { s *= 1.17; lo -= s; v.unshift(lo); } return v; };
    const xs = run(FIELD.x0, FIELD.x1), zs = run(FIELD.z0, FIELD.z1), nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), idx = new Uint32Array((nx - 1) * (nz - 1) * 6), H = (x, z) => streets.terrain.height(x, z);
    let k = 0;
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++, k += 3) {
      const x = xs[i], z = zs[j], e = Math.max(12, Math.max(Math.abs(x), Math.abs(z)) * .012), a = (H(x - e, z) - H(x + e, z)) / (2 * e), b = (H(x, z - e) - H(x, z + e)) / (2 * e), l = Math.hypot(a, 1, b), far = Math.hypot(x, z);
      pos[k] = x; pos[k + 1] = H(x, z) - (far > 20000 ? ((far - 20000) / 5280) ** 2 * .67 : 0); pos[k + 2] = z; nor[k] = a / l; nor[k + 1] = 1 / l; nor[k + 2] = b / l;
    }
    k = 0; for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i; idx[k++] = a; idx[k++] = a + nx; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = a + nx; idx[k++] = a + nx + 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); g.setIndex(new THREE.BufferAttribute(idx, 1));
    const many = this.u.uRoads.value.length, m = surface('land' + many, this.u, /* glsl */`
      vec2 mk = ( w - uFrame.xy ) / uFrame.zw; vec2 rim = min( mk, 1.0 - mk ) * uFrame.zw; float inTown = smoothstep( 4.0, 60.0, min( rim.x, rim.y ) );
      vec4 cover = texture2D( uCover, mk ), shade = texture2D( uShade, mk ) * inTown; float d = edgeOf( cover );
      if ( min( rim.x, rim.y ) > 2.0 && ( d < 0.25 || ( cover.a > 0.5 && d < 4.8 ) ) ) discard;
      vec4 n1 = texture2D( uNoise, w / 2300.0 ), n2 = texture2D( uNoise, w / 310.0 ), n3 = texture2D( uNoise, w / 37.0 );
      vec2 wk = ( w + ${WIDE}.0 ) / ${2 * WIDE}.0, edge = min( wk, 1.0 - wk ); float mapped = smoothstep( 0.0, 0.06, min( edge.x, edge.y ) );
      vec3 field = mix( vec3( 0.105, 0.125, 0.062 ) * ( 0.7 + 0.6 * n1.r ), texture2D( uCountry, wk ).rgb, mapped );
      vec3 turf = mix( field, texture2D( uLawn, mk ).rgb, inTown );
      ${readStrip}
      vec3 lawn = mix( vec3( .105, .125, .044 ), vec3( .215, .191, .089 ), n2.r );
      turf = mix( turf, lawn * ( .94 + .12 * n3.b ), zion.b );
      float lush = smoothstep( -0.02, 0.10, ( turf.g - turf.r ) / ( turf.g + turf.r ) ), close = 1.0 - smoothstep( 700.0, 2600.0, far ), near = 1.0 - smoothstep( 10.0, 85.0, far );
      vec2 ta = w / 17.0, tb = mat2( 0.8, 0.6, -0.6, 0.8 ) * w / 41.0; float tm = smoothstep( 0.35, 0.65, n2.b ), bumpy = 1.0 - smoothstep( 60.0, 900.0, far ), seen = step( 0.0001, bumpy );
      vec4 dw = slopes( w ), da = dw / 17.0, db = slopes( tb );
      float px = clamp( fwidth( w.x ) + fwidth( w.y ), 0.0, 3.0 ), slack = 0.10 + px * 0.12, wob = ( n3.r - 0.5 ) * 0.10; float hard = smoothstep( 0.5 - slack, 0.5 + slack, cover.r + wob * 0.5 ) * inTown, loose = smoothstep( 0.38, 0.62, cover.g + ( n3.b - 0.5 ) * 0.25 );
      // the picture gives the tone, the turf texture the blades
      turf = plain( turf, 1.16 ) * vec3( 1.36, 1.36, 1.10 );
      // Look a texture up only where it shows, because this shader is much of the work of a frame.
      if ( hard < 1.0 && close > 0.0 ) {
        vec3 blades = mix( skin( 1.0, ta, da, 0.55 * ( 1.0 - lush ) * seen ), skin( 7.0, ta, da, 0.8 * lush * seen ), 0.35 + 0.65 * lush );
        if ( tm > 0.0 ) blades *= mix( vec3( 1.0 ), skin( 7.0, tb, db, 0.0 ), tm * 0.6 );
        turf *= mix( vec3( 1.0 ), blades, close * 0.85 );
        if ( near > 0.0 ) turf *= mix( vec3( 1.0 ), skin( 7.0, tb * 7.3 + 0.37, db * 7.3, near * 0.5 ), near * 0.8 );
      }
      turf *= 0.9 + 0.2 * n3.g;
      turf = mix( turf, vec3( 0.115, 0.092, 0.066 ) * ( 0.7 + 0.6 * n3.r ), shade.b * 0.75 * inTown );
      // walks, drives and lots
      // grass grows over the edges of the concrete
      col = turf * ( 1.0 - 0.32 * smoothstep( 0.08, 0.42, cover.r ) * ( 1.0 - loose ) * near );
      float wheel = smoothstep( .28, .85, zion.r + ( n3.r - .5 ) * .29 );
      vec2 was = gBump; gBump = vec2( 0.0 ); gRough = 1.0; vec3 grit = vec3( 1.0 ); vec4 dp = dw / uFrame.zwzw;
      if ( hard > 0.0 || wheel > 0.0 || inTown < 1.0 ) grit = skin( 0.0, w / 6.5, dw / 6.5, 0.5 * seen ) * 0.5 + skin( 0.0, tb * 5.1, db * 5.1, 0.3 * seen ) * 0.5;
      if ( hard > 0.0 ) {
        vec3 photo = look( uPave, mk, dp ).rgb;
        vec3 walk = concrete( w, dw, plain( photo, 0.42 ) * vec3( 1.17, 1.16, 1.14 ), far, 5.0 );
        vec3 gravel = plain( photo, 0.72 ) * mix( vec3( 1.0 ), grit, 0.35 + 0.5 * near ) * ( 0.84 + 0.3 * n3.a ) * 0.93;
        col = mix( col, mix( walk, gravel, loose ), hard ); gRough = mix( 1.0, mix( gRough, 1.0, loose ), hard );
      }
      gBump = mix( was, gBump, hard );
      vec3 track = vec3( .48, .37, .255 ) * mix( vec3( 1.0 ), grit, .4 + .44 * near );
      col = mix( col, track * ( .81 + .36 * n3.a - .18 * zion.g ), wheel );
      // highways beyond the town
      if ( inTown < 1.0 ) for ( int i = 0; i < ${many}; i++ ) {
        vec4 r = uRoads[ i ]; vec2 v = r.zw - r.xy; float l = length( v ); if ( l < 1.0 ) continue; v /= l; float s = dot( w - r.xy, v ), o = dot( w - r.xy, vec2( - v.y, v.x ) ), pw = max( fwidth( o ), 0.03 ), on = step( -0.5, s ) * step( s, l + 0.5 ) * ( 1.0 - inTown ); if ( on * step( abs( o ), 21.0 ) == 0.0 ) continue;
        float lane = ( 1.0 - smoothstep( 12.6, 12.9 + pw, abs( o ) ) ); vec3 tar = asphalt( w, mix( vec3( 0.20 ), vec3( 0.095, 0.095, 0.08 ), uFresh[ i ] ), far, uFresh[ i ] ); float rt = gRough;
        float mark = stripe( abs( abs( o ) - 11.0 ), 0.17, pw ), mid = stripe( abs( o ), 0.17, pw ) * step( fract( s / 40.0 ), 0.25 );
        tar = mix( mix( tar, vec3( 0.62 ), mark * 0.75 ), vec3( 0.62, 0.40, 0.055 ), mid * 0.8 );
        col = mix( mix( col, vec3( 0.24, 0.215, 0.18 ) * grit, on * 0.7 * ( 1.0 - smoothstep( 14.0, 17.0, abs( o ) + ( n3.r - 0.5 ) * 4.0 ) ) ), tar, on * lane ); gRough = mix( 1.0, rt, on * lane );
      }
      float wet = texture2D( uWet, wk ).r; gWater = max( smoothstep( 0.42, 0.58, shade.g ), smoothstep( 0.45, 0.6, wet + ( n3.r - 0.5 ) * 0.12 ) * ( 1.0 - inTown ) );
      gShore = 1.0 - smoothstep( 0.55, 0.95, max( shade.g, wet * step( inTown, 0.999 ) ) ); col = mix( col, vec3( 0.105, 0.09, 0.06 ) * ( 0.7 + 0.5 * n3.g ), gWater ); gBump *= ( 1.0 - gWater ) * bumpy; gRough = mix( gRough, 1.0, gWater );
      gAo = 1.0 - 0.62 * clamp( shade.r * 1.25, 0.0, 1.0 ) - 0.25 * shade.b; col *= 0.66 + 0.34 * gAo;`, {
      head: `uniform vec4 uRoads[ ${many} ]; uniform float uFresh[ ${many} ]; uniform sampler2D uZion;`,
    });
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.frustumCulled = false; mesh.renderOrder = 1; return mesh; // after the town, as in ../ground.js
  }

  /** The asphalt itself: a finer mesh that dips to the gutters. */
  paving(size) {
    const { streets } = this, nx = Math.ceil(FRAME.w / size), nz = Math.ceil(FRAME.d / size), id = new Int32Array((nx + 1) * (nz + 1)).fill(-1), pos = [], nor = [], idx = [], X = (i) => FRAME.x + i * size, Z = (j) => FRAME.z + j * size;
    const beside = new Uint8Array((nx + 1) * (nz + 1)); for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) beside[j * (nx + 1) + i] = streets.edge(X(i), Z(j)) < size * 1.05 ? 1 : 0;
    const v = (i, j) => { const k = j * (nx + 1) + i; if (id[k] < 0) { const x = X(i), z = Z(j), e = 3, H = (a, b) => streets.terrain.height(a, b) + streets.lift(a, b), a = (H(x - e, z) - H(x + e, z)) / (2 * e), b = (H(x, z - e) - H(x, z + e)) / (2 * e), l = Math.hypot(a, 1, b), d = streets.edge(x, z); id[k] = pos.length / 3; pos.push(x, streets.base(x, z) + (d < 0 ? streets.lift(x, z) : -.42 * streets.curbed(x, z) - .01), z); if (d < 0) nor.push(a / l, 1 / l, b / l); else nor.push(0, 1, 0); } return id[k]; };
    for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const k = j * (nx + 1) + i; if (beside[k] || beside[k + 1] || beside[k + nx + 1] || beside[k + nx + 2]) { const a = v(i, j), b = v(i + 1, j), c = v(i, j + 1), d = v(i + 1, j + 1); idx.push(a, c, b, b, c, d); } }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(idx);
    const m = surface('paving', this.u, /* glsl */`
      vec2 mk = ( w - uFrame.xy ) / uFrame.zw, st = 2.0 / uFrame.zw; float d = edgeOf( texture2D( uCover, mk ) ); if ( d > 0.4 ) discard;
      vec2 g = vec2( edgeOf( texture2D( uCover, mk + vec2( st.x, 0.0 ) ) ) - edgeOf( texture2D( uCover, mk - vec2( st.x, 0.0 ) ) ), edgeOf( texture2D( uCover, mk + vec2( 0.0, st.y ) ) ) - edgeOf( texture2D( uCover, mk - vec2( 0.0, st.y ) ) ) );
      vec3 photo = texture2D( uPave, mk ).rgb; vec4 shade = texture2D( uShade, mk );
      col = asphalt( w, plain( photo, 0.8 ) * vec3( 0.75, 0.70, 0.605 ), far, vFresh );
      if ( vCurb > 0.5 && far < 1500.0 ) { // the concrete gutter
        float s = abs( g.x ) > abs( g.y ) ? w.y : w.x, px = max( fwidth( s ), 0.012 ), pw = max( fwidth( d ), 0.02 ), pan = smoothstep( -1.55 - pw, -1.55, d ); vec4 n = texture2D( uNoise, w / 3.1 ); float r = gRough;
        vec3 mix_ = concrete( w, slopes( w ), plain( photo, 0.4 ) * 1.02, far, 400.0 ) * ( 1.0 - 0.45 * stripe( 5.0 - abs( fract( s / 10.0 ) - 0.5 ) * 10.0, 0.03, px ) ) * ( 0.72 + 0.28 * smoothstep( 0.0, -1.0, d ) ) * ( 0.85 + 0.3 * n.g );
        col = mix( col, mix_, pan ); gRough = mix( r, 0.92, pan ); col *= 1.0 - 0.35 * stripe( abs( d + 1.58 ), 0.05, pw );
      }
      gAo = 1.0 - 0.45 * clamp( shade.r, 0.0, 1.0 ) - 0.22 * shade.b; gBump *= 1.0 - smoothstep( 40.0, 400.0, far );`, { head: 'varying float vCurb, vFresh;', vertex: 'attribute float curb, fresh; varying float vCurb, vFresh;//main vCurb = curb; vFresh = fresh;' });
    const curb = new Float32Array(pos.length / 3), fresh = new Float32Array(curb.length), on = (list, x, z) => list.some((s) => near(s, x, z) < s.width / 2 + 1), renewed = streets.list.filter((s) => s.renewed), old = streets.list.filter((s) => s.highway && !s.renewed);
    for (let i = 0; i < curb.length; i++) { const x = pos[i * 3], z = pos[i * 3 + 2]; curb[i] = streets.curbed(x, z); fresh[i] = on(renewed, x, z) && !on(old, x, z) ? 1 : 0; }
    g.setAttribute('curb', new THREE.BufferAttribute(curb, 1)); g.setAttribute('fresh', new THREE.BufferAttribute(fresh, 1));
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 1; return mesh;
  }

  /** Curbs along the outline of the streets, lowered at driveways, with a ramp behind each cut. */
  curbs(gap) {
    const { streets } = this, pos = [], nor = [], run = [], idx = [], strip = (rows, up) => { // rows: points across, one list for each step along
      const n = rows[0].length, first = pos.length / 3; for (const row of rows) for (const [x, y, z, s, nx, ny, nz] of row) { pos.push(x, y, z); nor.push(nx, ny, nz); run.push(s, up); }
      for (let i = 0; i + 1 < rows.length; i++) for (let j = 0; j + 1 < n; j++) { const a = first + i * n + j, b = a + n; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    };
    for (const line of streets.edges) {
      // steps along the outline, closer together where the curb goes down
      const pts = []; let s = 0;
      for (let i = 0; i + 1 < line.length; i++) { const [ax, az] = line[i], [bx, bz] = line[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.ceil(l / 1.5)); for (let k = 0; k < n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n; pts.push({ x, z, s: s + l * k / n, low: streets.lowered(x, z), keep: k === 0 }); } s += l; }
      const end = line.at(-1); pts.push({ x: end[0], z: end[1], s, low: streets.lowered(...end), keep: true });
      const used = []; let last = -1e9; pts.forEach((p, i) => { const a = pts[i - 1], b = pts[i + 1]; if (p.keep || p.s - last > gap || (a && Math.abs(a.low - p.low) > .01) || (b && Math.abs(b.low - p.low) > .01)) { used.push(p); last = p.s; } });
      // outward normals: the pavement lies on the right of the line
      used.forEach((p, i) => { const a = used[Math.max(0, i - 1)], b = used[Math.min(used.length - 1, i + 1)], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; p.nx = (b.z - a.z) / l; p.nz = -(b.x - a.x) / l; });
      if (line[0][0] === end[0] && line[0][1] === end[1] && used.length > 2) { const a = used.at(-2), b = used[1], l = Math.hypot(b.x - a.x, b.z - a.z) || 1; for (const p of [used[0], used.at(-1)]) { p.nx = (b.z - a.z) / l; p.nz = -(b.x - a.x) / l; } }
      let rows = [], ramp = []; const flush = () => { if (rows.length > 1) strip(rows, 1); rows = []; };
      const slope = () => { if (ramp.length > 1) strip(ramp, 0); ramp = []; };
      for (const [i, p] of used.entries()) {
        const { x, z, nx, nz, s: at, low } = p, base = streets.base(x, z), road = base - .47, out = (o) => [x + nx * o, z + nz * o];
        if (streets.curbed(x + nx * .5, z + nz * .5) < .03) { flush(); slope(); continue; }
        const top = base + .025 - low * .37, [ax, az] = out(.06), [bx, bz] = out(.5), back = streets.base(bx, bz) + .025 - low * .36;
        rows.push([[x, road, z, at, -nx, .1, -nz], [ax, top - .04, az, at, -nx * .8, .6, -nz * .8], [ax + nx * .05, top, az + nz * .05, at, -nx * .15, .98, -nz * .15], [bx, back, bz, at, 0, 1, 0]]);
        if (Math.max(low, used[i - 1]?.low || 0, used[i + 1]?.low || 0) > 0) { let deep = 5.6; while (deep < 11 && streets.edge(...out(deep)) < 5.3) deep += .4; // as far as the lawn is cut away
          const [cx, cz] = out(deep / 2), [ex, ez] = out(deep), flat = streets.base(ex, ez); ramp.push([[bx, back, bz, at, 0, 1, 0], [cx, (back + flat) / 2 + .01, cz, at, 0, 1, 0], [ex, flat + .012, ez, at, 0, 1, 0]]); } else slope();
      }
      flush(); slope();
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('run', new THREE.Float32BufferAttribute(run, 2)); g.setIndex(idx);
    const m = surface('curbs', this.u, /* glsl */`
      vec2 mk = ( w - uFrame.xy ) / uFrame.zw; vec3 photo = texture2D( uPave, mk ).rgb; float loose = texture2D( uCover, mk ).g, px = max( fwidth( vRun.x ), 0.012 ); vec4 n = texture2D( uNoise, w / 2.7 + vWorld.y ), big = texture2D( uNoise, w / 31.0 );
      vec3 stone = plain( photo, 0.42 ) * 1.15; vec4 dw = slopes( w ); col = concrete( w, dw, stone, far, 400.0 ) * ( 1.0 - 0.45 * stripe( 5.0 - abs( fract( vRun.x / 10.0 ) - 0.5 ) * 10.0, 0.03, px ) ) * ( 0.8 + 0.3 * n.g ) * ( 0.86 + 0.28 * big.r );
      if ( vRun.y < 0.5 ) { vec3 dust = plain( photo, 0.7 ) * skin( 0.0, w / 6.5, dw / 6.5, 0.4 ); col = mix( concrete( w, dw, stone, far, 5.0 ), dust, smoothstep( 0.4, 0.6, loose ) ); }
      // from far off a curb is thinner than a pixel, so let it take the tone of the street
      col = mix( col, plain( photo, 0.5 ) * 0.8, smoothstep( 250.0, 900.0, far ) ); vec4 dim = texture2D( uShade, mk ); gAo = 1.0 - 0.62 * clamp( dim.r * 1.25, 0.0, 1.0 ) - 0.25 * dim.b; col *= 0.66 + 0.34 * gAo;`, { head: 'varying vec2 vRun;', vertex: 'attribute vec2 run; varying vec2 vRun;//main vRun = run;' });
    m.side = THREE.DoubleSide; const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; this.curbMesh = mesh; return mesh;
  }

  /** Painted lines: the ones measured in the photograph, and the center and edge lines of the highways. */
  marks() {
    const { streets, survey } = this, pos = [], uv = [], col = [], idx = [], PAINT = { yellow: [.80, .56, .10], white: [.80, .80, .77] };
    const line = (a, b, width, color, dash = 0, gap = 0) => {
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]), u = (b[0] - a[0]) / l, v = (b[1] - a[1]) / l;
      for (let from = 0; from < l; from += dash ? dash + gap : l) {
        const to = Math.min(l, dash ? from + dash : l), n = Math.max(1, Math.ceil((to - from) / 6)), first = pos.length / 3;
        for (let i = 0; i <= n; i++) for (const s of [-1, 1]) { const t = from + (to - from) * i / n, x = a[0] + u * t - v * width / 2 * s, z = a[1] + v * t + u * width / 2 * s; pos.push(x, streets.height(x, z) + .022, z); uv.push(s, width / 2); col.push(...PAINT[color]); }
        for (let i = 0; i < n; i++) { const q = first + i * 2; idx.push(q, q + 1, q + 2, q + 2, q + 1, q + 3); }
      }
    };
    for (const m of survey.marks) for (const [a, b, c, d] of m.lines) line([a, b], [c, d], m.width, m.color);
    const crossings = survey.streets.filter((s) => s.surface === 'asphalt' || s.width > 24);
    for (const s of survey.streets.filter((q) => q.highway)) {
      const total = s.line.reduce((n, p, i) => (i ? n + Math.hypot(p[0] - s.line[i - 1][0], p[1] - s.line[i - 1][1]) : 0), 0), wide = s.width > 40, solid = wide || s.center === 'solid', side = wide ? 11.3 : 11, clear = (x, z) => x > FRAME.x + 8 && x < FRAME.x + FRAME.w - 8 && z > FRAME.z + 8 && z < FRAME.z + FRAME.d - 8 && !crossings.some((o) => o !== s && o.name !== s.name && near(o, x, z) < o.width / 2 + 14);
      for (const [off, color] of [...(solid ? [[-.32, 'yellow'], [.32, 'yellow']] : [[0, 'yellow']]), [-side, 'white'], [side, 'white']]) for (let t = 0, dash = !off; t < total; t += dash ? 40 : 10) {
        const end = Math.min(total, t + 10), p = along(s.line, t, off), q = along(s.line, end, off), c = along(s.line, (t + end) / 2);
        if (clear(c[0], c[1])) line(p, q, .33, color);
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('across', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('paint', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
    g.setAttribute('normal', new THREE.Float32BufferAttribute(pos.map((v, i) => (i % 3 === 1 ? 1 : 0)), 3));
    const m = surface('marks', this.u, /* glsl */`
      vec4 a = texture2D( uNoise, w * 0.7 ), b = texture2D( uNoise, w / 13.0 ), c = texture2D( uNoise, w * 2.9 ); float worn = smoothstep( 0.30, 0.52, a.r * 0.5 + b.g * 0.34 + c.b * 0.22 );
      col = vPaint * ( 0.8 + 0.3 * a.g ); gRough = 0.75; float px = fwidth( vAcross.x ); diffuseColor.a = ( 0.34 + 0.5 * worn ) * ( 1.0 - smoothstep( 1.0 - px, 1.0, abs( vAcross.x ) ) * 0.6 ) * clamp( 2.4 / max( px, 0.001 ) * 0.5, 0.25, 1.0 ) * ( 1.0 - smoothstep( 1300.0, 3200.0, far ) );`, { head: 'varying vec2 vAcross; varying vec3 vPaint;', vertex: 'attribute vec2 across; attribute vec3 paint; varying vec2 vAcross; varying vec3 vPaint;//main vAcross = across; vPaint = paint;', sheer: true });
    Object.assign(m, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, side: THREE.DoubleSide });
    const mesh = new THREE.Mesh(g, m); mesh.receiveShadow = true; mesh.renderOrder = 1; return mesh;
  }

  dispose() { for (const m of this.children) { m.geometry.dispose(); m.material.dispose(); } for (const t of this.textures) t.dispose(); }
}

const near = (s, x, z) => { let d = 1e9; for (let i = 0; i + 1 < s.line.length; i++) { const [ax, az] = s.line[i], [bx, bz] = s.line[i + 1], vx = bx - ax, vz = bz - az, t = clamp(((x - ax) * vx + (z - az) * vz) / (vx * vx + vz * vz || 1), 0, 1); d = Math.min(d, Math.hypot(x - ax - vx * t, z - az - vz * t)); } return d; };
/** The highways beyond the ground picture, and straight on from where the survey's lines stop. */
function roads(survey) {
  const far = 30000, out = [], ways = survey.streets.filter((s) => s.highway), outside = ([x, z]) => Math.min(x - FRAME.x, FRAME.x + FRAME.w - x, z - FRAME.z, FRAME.z + FRAME.d - z) < 60;
  for (const s of ways) for (let i = 1; i < s.line.length; i++) {
    let a = s.line[i - 1], b = s.line[i]; if (!outside(a) && !outside(b)) continue;
    const u = b[0] - a[0], v = b[1] - a[1], l = Math.hypot(u, v), open = (p) => ways.every((o) => o === s || near(o, ...p) > 60);
    if (i === 1 && open(a)) a = [a[0] - u / l * far, a[1] - v / l * far];
    if (i === s.line.length - 1 && open(b)) b = [b[0] + u / l * far, b[1] + v / l * far];
    out.push({ line: new THREE.Vector4(...a, ...b), fresh: s.renewed ? 1 : 0 });
  }
  return out;
}
