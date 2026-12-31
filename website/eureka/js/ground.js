// Terrain, streets and countryside. Streets, tracks and yards are painted into a mask from the town and
// survey data; the shader turns the mask into dirt, grass, ballast and snow.
import * as THREE from 'three';
import { live } from './light.js';
import { air, HAZE, LOOK, WATER } from './materials.js';
import { bounds, centroid, clamp, lerp, smooth, area } from './kit.js';
import { paintStrip, readStrip, SOUTH } from './cemetery-plan.js';
import { RAIL_FRAME, REACH, farLines, railStrip } from './railway.js';

// USGS 3DEP samples from the cemetery dossier, west to east. The 200-foot
// township grid misses both the knoll and the hollow between it and the road.
const hill = {
  x: -1373, z: 4175, s: 76.56,
  f: [
    [1853.4, 1851.1, 1848.9, 1849.7, 1850.3, 1852.2, 1862.3, 1860.9, 1860.2],
    [1848.4, 1849.0, 1849.6, 1851.0, 1852.3, 1854.7, 1862.1, 1860.6, 1861.5],
    [1851.2, 1854.9, 1858.5, 1859.3, 1855.6, 1855.9, 1863.1, 1863.0, 1868.5],
    [1862.7, 1864.9, 1865.7, 1862.0, 1858.8, 1859.3, 1864.1, 1864.0, 1866.6],
    [1856.9, 1863.1, 1863.2, 1860.1, 1858.5, 1858.8, 1864.9, 1861.2, 1861.1],
    [1858.5, 1859.5, 1860.7, 1860.7, 1862.5, 1866.6, 1866.2, 1864.9, 1863.5],
    [1866.5, 1866.6, 1864.2, 1862.2, 1863.2, 1863.7, 1864.7, 1864.7, 1867.3],
  ],
};

/** A smooth line through four heights, so that slopes have no creases. Everything in town asks for heights, many times a frame. */
const curve = (p0, p1, p2, p3, t) => p1 + 0.5 * t * (p2 - p0 + t * (2 * p0 - 5 * p1 + 4 * p2 - p3 + t * (3 * (p1 - p2) + p3 - p0)));

/** Ground heights from three nested grids: the town, its township and the country out to the horizon. */
export class Terrain {
  constructor(d) {
    const make = (g) => ({ x: g.x ?? -g.extent, z: g.z ?? -g.extent, s: g.step, f: g.feet });
    this.town = make(d.town); this.near = make(d.near); this.far = make(d.far);
  }
  sample({ x: west, z: north, s, f }, x, z) {
    const nx = f[0].length, nz = f.length, u = clamp((x - west) / s, 0, nx - 1.001), v = clamp((z - north) / s, 0, nz - 1.001), i = Math.floor(u), j = Math.floor(v), a = u - i;
    const before = Math.max(i - 1, 0), after = Math.min(i + 2, nx - 1), row = (q) => { const r = f[clamp(q, 0, nz - 1)]; return curve(r[before], r[i], r[i + 1], r[after], a); };
    return curve(row(j - 1), row(j), row(j + 1), row(j + 2), v - j);
  }
  /** Feet from a point to the edge of a grid; negative outside it. */
  edge(g, x, z) { return Math.min(x - g.x, g.x + (g.f[0].length - 1) * g.s - x, z - g.z, g.z + (g.f.length - 1) * g.s - z); }
  /** Past the edge of town */
  around(x, z) { const e = this.edge(this.near, x, z); return e >= 1100 ? this.sample(this.near, x, z) : e <= 0 ? this.sample(this.far, x, z) : lerp(this.sample(this.far, x, z), this.sample(this.near, x, z), smooth(0, 1100, e)); }
  height(x, z) {
    if (this.own) return this.own.height(x, z); // the ground of the survey now showing, if it has its own
    const e = this.edge(this.town, x, z), base = e >= 300 ? this.sample(this.town, x, z) : e <= 0 ? this.around(x, z) : lerp(this.around(x, z), this.sample(this.town, x, z), smooth(0, 300, e));
    const outside = Math.max(hill.x - x, x + 761, hill.z - z, z - 5014);
    if (outside >= 500) return base;
    // Rows are .0004° apart except between 45.7569 and 45.7566.
    const row = z <= 4613 ? (z - hill.z) / 145.86 : z < 4722 ? 3 + (z - 4613) / 109 : 4 + (z - 4722) / 145.86;
    return lerp(this.sample(hill, x, hill.z + row * hill.s) - 1889, base, smooth(0, 500, outside));
  }
}

/** Area covered by the painted masks, in feet. */
export const MASK = { x: -1920, z: -1720, w: 4096, d: 3584 };
const SECTION = { x: 1751, z: 862, mile: 5290 }; // section lines of the federal land survey (BLM); two of them are streets of the town

export function paintMasks(survey, town, scale, site) {
  const year = survey.year, cv = (s) => { const c = document.createElement('canvas'); c.width = MASK.w * s; c.height = MASK.d * s; const g = c.getContext('2d', { alpha: false, willReadFrequently: false }); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height); g.setTransform(s, 0, 0, s, -MASK.x * s, -MASK.z * s); g.lineJoin = g.lineCap = 'round'; g.globalCompositeOperation = 'lighter'; return [c, g]; };
  const [main, g] = cv(scale), [aux, h] = cv(scale / 2);
  const line = (q, pts, w, c) => { q.strokeStyle = c; q.lineWidth = w; q.beginPath(); pts.forEach(([x, z], i) => (i ? q.lineTo(x, z) : q.moveTo(x, z))); q.stroke(); };
  const fill = (q, poly, c) => { q.fillStyle = c; q.beginPath(); poly.forEach(([x, z], i) => (i ? q.lineTo(x, z) : q.moveTo(x, z))); q.closePath(); q.fill(); };
  // how busy a spot is: counts buildings close by, shops for more
  const busy = new Map(), cell = 60, key = (x, z) => Math.floor(x / cell) * 1000 + Math.floor(z / cell);
  for (const b of survey.buildings) { const [x, z] = centroid(b.parts[0].poly), w = b.kind === 'dwelling' || b.kind === 'shed' ? 0.5 : b.kind === 'stable' || b.kind === 'autohouse' ? 0.35 : 1.6; for (let i = -2; i <= 2; i++) for (let j = -2; j <= 2; j++) { const k = key(x + i * cell, z + j * cell); busy.set(k, (busy.get(k) || 0) + w / (1 + Math.abs(i) + Math.abs(j))); } }
  let seed = year; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  const road = (pts, width, base) => {
    for (let i = 0; i + 1 < pts.length; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], l = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(l / 24)), nx = -(bz - az) / l, nz = (bx - ax) / l;
      // Parallel wheel tracks. The green yard channel is free on the roadbed.
      const wander = [0, 1, 2].map(() => [rnd() * 6, 50 + rnd() * 90, (rnd() - 0.5) * 4]);
      for (let k = 0; k < n; k++) {
        const t0 = k / n, t1 = (k + 1) / n, p = [lerp(ax, bx, t0), lerp(az, bz, t0)], q = [lerp(ax, bx, t1), lerp(az, bz, t1)], u = clamp((busy.get(key((p[0] + q[0]) / 2, (p[1] + q[1]) / 2)) || 0) / 5 + base, 0, 1);
        const w = lerp(15, width * 0.84, u);
        line(g, [p, q], w, `rgb(${70 + 75 * u},0,0)`); line(g, [p, q], w * 0.62, `rgb(${52 + 60 * u},0,0)`);
        wander.forEach(([ph, len, off], r) => {
          const shift = t => (r - 1) * width * .16 + off + Math.sin(ph + t * l / len) * 2.4;
          for (const wheel of [-2.4, 2.4]) {
            const a = shift(t0) + wheel, b = shift(t1) + wheel;
            line(g, [[p[0] + nx * a, p[1] + nz * a], [q[0] + nx * b, q[1] + nz * b]], 1.45, 'rgb(44,132,0)');
          }
        });
      }
    }
  };
  for (const s of town.streets) if (s.since <= year) for (const l of s.lines) road(l, s.width, (s.worn || 0) * 0.35);
  for (const a of town.alleys) if ((a.since || 0) <= year) for (const l of a.lines || [a.line]) for (let i = 0; i + 1 < l.length; i++) { const p = l[i], q = l[i + 1], n = Math.max(1, Math.round(Math.hypot(q[0] - p[0], q[1] - p[1]) / 40)); for (let k = 0; k < n; k++) { const a0 = [lerp(p[0], q[0], k / n), lerp(p[1], q[1], k / n)], a1 = [lerp(p[0], q[0], (k + 1) / n), lerp(p[1], q[1], (k + 1) / n)], u = clamp((busy.get(key((a0[0] + a1[0]) / 2, (a0[1] + a1[1]) / 2)) || 0) / 3.4, 0, 1); if (u > 0.12) line(g, [a0, a1], 6 + 7 * u, `rgb(${50 + 80 * u},0,0)`); } }
  // open ground round the elevators and tracks, churned by grain wagons
  const main_ = survey.tracks.find((t) => t.name === 'main'), rail = (s, d) => [663 + 0.2698 * s + 0.9629 * d, 0.9629 * s - 0.2698 * d];
  for (const [w, c] of [[190, 40], [120, 45]]) line(g, [rail(-770, -105), rail(720, -105)], w, `rgb(${c},0,0)`);
  line(g, [rail(-760, 62), rail(620, 62)], 90, 'rgb(48,0,0)');
  for (const scene of town.scenes.filter((s) => s.years.includes(year))) {
    for (const [, x, z, bearing] of [...(scene.rigs || []), ...(scene.crowd || [])]) {
      const a = bearing * Math.PI / 180;
      line(g, [[x, z], [x + Math.sin(a) * 37, z - Math.cos(a) * 37]], 34, 'rgb(70,0,0)');
    }
  }
  for (const b of survey.buildings) {
    const poly = b.parts[0].poly, trade = !/dwelling|church|school|shed|autohouse/.test(b.kind);
    for (const p of b.parts) { line(g, [...p.poly, p.poly[0]], trade ? 30 : 34, trade ? 'rgb(58,0,0)' : 'rgb(0,72,0)'); line(g, [...p.poly, p.poly[0]], trade ? 12 : 13, trade ? 'rgb(40,0,0)' : 'rgb(16,66,0)'); }
    if (b.kind === 'dwelling' && b.faces) { const [x, z] = centroid(poly), q = bounds(poly), o = { n: [0, -1], s: [0, 1], e: [1, 0], w: [-1, 0] }[b.faces], d = Math.abs(o[0]) ? (q[2] - q[0]) / 2 : (q[3] - q[1]) / 2; line(g, [[x + o[0] * d, z + o[1] * d], [x + o[0] * (d + 34) + (rnd() - 0.5) * 8, z + o[1] * (d + 34) + (rnd() - 0.5) * 8]], 3.4, 'rgb(150,0,0)'); line(g, [[x - o[0] * d, z - o[1] * d], [x - o[0] * (d + 40) + (rnd() - 0.5) * 30, z - o[1] * (d + 40) + (rnd() - 0.5) * 30]], 2.8, 'rgb(95,0,0)'); }
    for (const p of b.parts) { fill(h, p.poly, 'rgb(150,0,0)'); line(h, [...p.poly, p.poly[0]], 5, 'rgb(75,0,0)'); line(h, [...p.poly, p.poly[0]], 13, 'rgb(38,0,0)'); line(h, [...p.poly, p.poly[0]], 26, 'rgb(20,0,0)'); }
  }
  for (const t of survey.tracks) { line(g, t.line, 17, 'rgb(0,0,120)'); line(g, t.line, 11, 'rgb(0,0,135)'); }
  for (const f of survey.features) { if (f.type === 'pile' || f.type === 'platform') { line(h, [...f.poly, f.poly[0]], 9, 'rgb(60,0,0)'); fill(h, f.poly, 'rgb(130,0,0)'); line(g, [...f.poly, f.poly[0]], 18, 'rgb(70,0,0)'); } if (f.type === 'well' || f.type === 'watertower') { line(g, [f.at, [f.at[0] + 0.1, f.at[1]]], 34, 'rgb(90,0,0)'); } if (f.type === 'fence' && /stock|pen/i.test(f.note || '')) fill(g, f.line, 'rgb(150,0,0)'); }
  if (town.park && town.park.since <= year) fill(h, town.park.poly, 'rgb(0,0,150)');
  h.globalCompositeOperation = 'lighter';
  for (const c of survey.coverage) fill(h, c, 'rgb(0,255,0)');
  const tex = (c) => { const t = new THREE.CanvasTexture(c); t.flipY = false; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; t.anisotropy = 8; return t; };
  return { main: tex(main), aux: tex(aux), zion: tex(paintStrip(year, scale)), lake: +(year >= town.lake.since), far: farLines(town.railway, year) };
}

/** The lake painted once: water in red, wet shore in green. */
function paintLake(lake) {
  const [x0, z0, x1, z1] = bounds(lake.shore), pad = 60, box = [x0 - pad, z0 - pad, x1 - x0 + 2 * pad, z1 - z0 + 2 * pad], c = document.createElement('canvas'), g = c.getContext('2d', { alpha: false });
  c.width = c.height = 1024; g.fillStyle = '#000'; g.fillRect(0, 0, 1024, 1024); g.setTransform(1024 / box[2], 0, 0, 1024 / box[3], -box[0] * 1024 / box[2], -box[1] * 1024 / box[3]); g.lineJoin = 'round';
  const trace = (list) => { g.beginPath(); for (const p of list) { p.forEach(([x, z], i) => (i ? g.lineTo(x, z) : g.moveTo(x, z))); g.closePath(); } }, rings = [lake.shore, ...lake.islands];
  g.globalCompositeOperation = 'lighter'; trace(rings); g.fillStyle = 'rgb(255,0,0)'; g.fill('evenodd'); for (const w of [70, 40, 18]) { g.lineWidth = w; g.strokeStyle = 'rgb(0,60,0)'; g.stroke(); }
  const t = new THREE.CanvasTexture(c); t.flipY = false; t.anisotropy = 8; return { box, t };
}

function grid() {
  // 25 feet over the town, then wider and wider out to the horizon. Where the rails run on past the town, out to c
  // and d, the spacing stops growing at 100 feet. The ground nearest the town keeps its old vertices either way.
  const run = (a, b, step, [c, d]) => { const v = []; for (let x = a; x <= b + 0.1; x += step) v.push(x); let s = step, lo = a, hi = b; while (hi < 62000) { s = hi < d ? Math.min(s * 1.17, 100) : s * 1.17; hi += s; v.push(hi); } s = step; while (lo > -62000) { s = lo > c ? Math.min(s * 1.17, 100) : s * 1.17; lo -= s; v.unshift(lo); } return v; };
  return [run(-1900, 2100, 25, [-1900, 2900]), run(-1700, SOUTH, 25, [REACH.z0 - 200, REACH.z1 + 200])];
}

export class Ground extends THREE.Mesh {
  constructor(terrain, skins, lake, railway) {
    const [xs, zs] = grid(), nx = xs.length, nz = zs.length, pos = new Float32Array(nx * nz * 3), nor = new Float32Array(nx * nz * 3), idx = new Uint32Array((nx - 1) * (nz - 1) * 6), H = (x, z) => terrain.height(x, z);
    let k = 0; for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++, k += 3) { const x = xs[i], z = zs[j], e = Math.max(12, Math.max(Math.abs(x), Math.abs(z)) * 0.012), y = H(x, z), a = (H(x - e, z) - H(x + e, z)) / (2 * e), b = (H(x, z - e) - H(x, z + e)) / (2 * e), l = Math.hypot(a, 1, b); const far = Math.hypot(x, z), drop = far > 20000 ? -Math.pow((far - 20000) / 5280, 2) * 0.67 : 0; pos[k] = x; pos[k + 1] = y + drop; pos[k + 2] = z; nor[k] = a / l; nor[k + 1] = 1 / l; nor[k + 2] = b / l; }
    k = 0; for (let j = 0; j + 1 < nz; j++) for (let i = 0; i + 1 < nx; i++) { const a = j * nx + i; idx[k++] = a; idx[k++] = a + nx; idx[k++] = a + 1; idx[k++] = a + 1; idx[k++] = a + nx; idx[k++] = a + nx + 1; }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setIndex(new THREE.BufferAttribute(idx, 1));
    const blank = new THREE.DataTexture(new Uint8Array([0, 0, 0, 255]), 1, 1); blank.needsUpdate = true;
    const strip = railStrip(railway), u = {
      uLake: { value: null }, uLakeBox: { value: new THREE.Vector4(0, 0, 1, 1) }, uLakeFull: { value: 0 }, uZion: { value: blank },
      uRail: { value: strip?.texture || blank }, uRailBox: { value: new THREE.Vector4(...(strip?.box || [0, 0, 1, 1])) }, uFar: { value: new THREE.Vector2() },
      uGround: { value: skins.color }, uMean: { value: skins.mean }, uRelief: { value: skins.relief }, uMainA: { value: blank }, uMainB: { value: blank }, uAuxA: { value: blank }, uAuxB: { value: blank }, uBlend: { value: 0 },
      uFrame: { value: new THREE.Vector4(MASK.x, MASK.z, MASK.w, MASK.d) }, uSection: { value: new THREE.Vector3(SECTION.x, SECTION.z, SECTION.mile) },
      uGrassA: { value: new THREE.Color(0xbfa164) }, uGrassB: { value: new THREE.Color(0x97824e) }, uStraw: { value: new THREE.Color(0xd2b571) }, uSoil: { value: new THREE.Color(0x6a5642) }, uDirt: { value: new THREE.Color(0xa89173) }, uGreen: { value: 0 }, uCrop: { value: 0 }, uVeil: { value: 1 }, uAlt: { value: 500 },
    };
    const mat = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, fog: false });
    mat.defines.USE_LIVE = 1;
    mat.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, air, live, u);
      s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWorld;').replace('#include <project_vertex>', 'vWorld = transformed;\n#include <project_vertex>');
      s.fragmentShader = s.fragmentShader.replace('#include <common>', /* glsl */`#include <common>
        precision highp sampler2DArray; varying vec3 vWorld; uniform sampler2DArray uGround, uRelief; uniform vec3 uMean[8]; uniform sampler2D uMainA, uMainB, uAuxA, uAuxB, uNoise; uniform vec4 uFrame, uLakeBox; uniform float uLakeFull; uniform sampler2D uLake; uniform vec3 uSection, uGrassA, uGrassB, uStraw, uSoil, uDirt; uniform float uBlend, uGreen, uCrop, uSnow, uCloud, uTime, uVeil, uAlt; ${HAZE} ${LOOK} ${WATER}
        uniform sampler2D uZion, uRail; uniform vec4 uRailBox; uniform vec2 uFar; ${RAIL_FRAME}
        float gAo; vec2 gBump; float gShade; float gWater; float gRow;
        // ballast on the railway beyond the town: d feet from the centre, f feet to a pixel
        float railBed( float d, float f ) { d = abs( d ); return 0.53 * clamp( ( 5.5 - d ) / f + 0.5, 0.0, 1.0 ) * min( 1.0, 11.0 / f ) + 0.47 * clamp( ( 8.5 - d ) / f + 0.5, 0.0, 1.0 ) * min( 1.0, 17.0 / f ); }
        float hash( vec2 p ) { vec3 q = fract( vec3( p.xyx ) * 0.1031 ); q += dot( q, q.yzx + 33.33 ); return fract( ( q.x + q.y ) * q.z ); }
        float gFar, gBumpy;
        // Most of the ground is one or two materials. Look each one up only where it shows, because this shader is most of the work of a frame.
        vec3 pick( float layer, vec2 a, vec4 da, vec2 b, vec4 db, float m, inout vec2 bump, float w ) {
          vec3 mean = uMean[ int( layer ) ], c = mean;
          if ( gFar >= 1.0 ) return vec3( 1.0 );
          if ( m < 1.0 ) c = look( uGround, layer, a, da ).rgb;
          if ( m > 0.0 ) c = mix( c, look( uGround, layer, b, db ).rgb, m );
          if ( gBumpy > 0.0 ) bump += ( look( uRelief, layer, a, da ).rg * 2.0 - 1.0 ) * w;
          return mix( c, mean, gFar ) / mean;
        }`)
        .replace('#include <map_fragment>', /* glsl */`
        vec2 w = vWorld.xz, mk = ( w - uFrame.xy ) / uFrame.zw; float far = length( vWorld - cameraPosition ), inMask = step( 0.0, min( min( mk.x, mk.y ), min( 1.0 - mk.x, 1.0 - mk.y ) ) );
        vec4 mask = texture2D( uMainA, mk ), aux = texture2D( uAuxA, mk );
        if ( uBlend > 0.0 ) { mask = mix( mask, texture2D( uMainB, mk ), uBlend ); aux = mix( aux, texture2D( uAuxB, mk ), uBlend ); }
        mask *= inMask; aux *= inMask;
        ${readStrip}
        mask.rg = max( mask.rg, zion.rg );
        aux.b = max( aux.b, zion.b );
        // The railway past the town, south and (from 1902) north, and the strip of railway land beside it. Its
        // texture has no mipmaps, so it can be read only where the line runs; a foot across the line is a foot
        // of ground, so the ground's own footprint tells how wide a pixel is.
        vec2 rf = ( railFrame( w ) - uRailBox.xy ) / uRailBox.zw; float foot = max( length( fwidth( w ) ), 0.05 ); gRow = 0.0;
        if ( uFar.x + uFar.y > 0.0 && rf.x > 0.0 && rf.y > 0.0 && rf.x < 1.0 && rf.y < 1.0 ) {
          vec4 r4 = textureLod( uRail, rf, 0.0 );
          float dS = ( r4.r * 255.0 - 128.0 ) * 0.5, dN = ( r4.b * 255.0 - 128.0 ) * 0.5, kS = smoothstep( 0.85, 1.0, r4.g ) * uFar.x, kN = smoothstep( 0.85, 1.0, r4.a ) * uFar.y;
          mask.b = max( mask.b, max( kS * railBed( dS, foot ), kN * railBed( dN, foot ) ) );
          gRow = max( kS * ( 1.0 - smoothstep( 44.0, 52.0, abs( dS ) ) ), kN * ( 1.0 - smoothstep( 44.0, 52.0, abs( dN ) ) ) );
        }
        vec4 n1 = texture2D( uNoise, w / 2300.0 ), n2 = texture2D( uNoise, w / 310.0 ), n3 = texture2D( uNoise, w / 37.0 );
        gFar = smoothstep( 500.0, 2600.0, far ); gBumpy = 1.0 - smoothstep( 60.0, 900.0, far ); vec2 ta = w / 24.0, tb = mat2( 0.8, 0.6, -0.6, 0.8 ) * w / 57.0; float tm = smoothstep( 0.35, 0.65, n2.b ); vec4 da = slopes( ta ), db = slopes( tb );
        gBump = vec2( 0.0 );
        // open country: sod, stubble and plowed land in the quarter-sections of the federal survey
        vec2 sc = ( w - uSection.xy ) / uSection.z, q = sc * 4.0, cell = floor( q ), f = fract( q ); vec2 quarter = floor( sc * 2.0 );
        float outside = smoothstep( 120.0, 420.0, max( max( -1750.0 - w.x, w.x - 1790.0 ), max( -1560.0 - w.y, w.y - 1640.0 ) ) );
        float strip = hash( quarter + 3.1 ) < 0.5 ? cell.x * 7.0 + floor( f.x * 2.0 ) : cell.y * 13.0 + floor( f.y * 2.0 );
        float pickField = hash( quarter * 1.7 + strip * 0.31 + 9.7 ), tilled = step( 0.42, hash( quarter + 17.0 ) ) * outside; vec2 school = step( abs( sc - vec2( 0.5, -0.5 ) ), vec2( 0.5 ) ); tilled *= 1.0 - school.x * school.y;
        vec2 e = min( f, 1.0 - f ) * uSection.z / 4.0; tilled *= smoothstep( 16.0, 30.0, min( e.x, e.y ) + ( n3.g - 0.5 ) * 9.0 );
        tilled *= ( 1.0 - zion.b ) * ( 1.0 - gRow );
        float isPlow = step( 0.66, pickField ), isStubble = step( pickField, 0.66 ) * step( 0.16, pickField );
        vec2 toLine = abs( fract( sc + 0.5 ) - 0.5 ) * uSection.z; float lane = min( toLine.x, toLine.y );
        float track = outside * ( 1.0 - smoothstep( 7.0, 13.0, lane + ( n2.g - 0.5 ) * 7.0 ) ) * 0.62 * smoothstep( 1.5, 4.0, lane + 1.4 );
        float dirt = max( track, smoothstep( 0.2, 0.62, mask.r + ( n3.r - 0.5 ) * 0.36 + ( n2.r - 0.5 ) * 0.16 ) ), yard = smoothstep( 0.12, 0.5, mask.g + ( n3.g - 0.5 ) * 0.3 ) * ( 1.0 - dirt ), cinder = smoothstep( 0.32, 0.72, mask.b + ( n3.b - 0.5 ) * 0.34 );
        // snow lies thinner where traffic wore it down, and hides everything where it's deep
        float cover = uSnow * smoothstep( 0.05, 0.5, 1.15 - dirt * 0.62 - cinder * 0.5 - yard * 0.12 - isPlow * tilled * 0.35 + ( n3.r - 0.5 ) * 1.0 + ( n2.a - 0.5 ) * 0.5 - aux.r * 0.5 );
        vec2 warp = 0.095 * ( n3.gb - 0.5 ); vec4 bend = slopes( warp ); vec3 col = vec3( 0.0 );
        // Eureka Lake, once it was made: open water, or ice under the winter's snow
        vec2 lk = ( w - uLakeBox.xy ) / uLakeBox.zw; vec4 lake = vec4( 0.0 );
        if ( uLakeFull > 0.0 ) lake = texture2D( uLake, lk ) * step( 0.0, min( min( lk.x, lk.y ), min( 1.0 - lk.x, 1.0 - lk.y ) ) );
        gWater = smoothstep( 0.42, 0.58, lake.r + ( n3.r - 0.5 ) * 0.1 );
        if ( cover < 1.0 && gWater < 1.0 ) {
          // grass
          float dry = clamp( 0.5 + ( n1.r - 0.5 ) * 0.9 + ( n2.g - 0.5 ) * 0.8 + ( n3.a - 0.5 ) * 0.35, 0.0, 1.0 );
          vec3 sod = mix( uGrassA, uGrassB, dry ) * ( 0.78 + 0.44 * n1.a );
          // Don't sample grass under a solid dirt road.
          if ( dirt < 1.0 && uGreen < 1.0 ) col += pick( 1.0, ta, da, tb, db, tm, gBump, 1.0 - uGreen ) * ( 1.0 - uGreen );
          if ( dirt < 1.0 && uGreen > 0.0 ) col += pick( 7.0, ta, da, tb, db, tm, gBump, uGreen ) * uGreen;
          gBump *= 1.0 - dirt;
          col *= sod;
          if ( tilled > 0.0 ) {
            bool turned = hash( quarter + 3.1 ) < 0.5; vec2 rows = turned ? ta.yx : ta; vec4 dr = turned ? da.yxwz : da;
            float layer = 5.0 + isPlow; vec3 mean = uMean[ int( layer ) ], land = mix( look( uGround, layer, rows, dr ).rgb, mean, gFar ) / mean * mix( mix( uStraw, uGrassA, uCrop * 0.7 ), uSoil, isPlow );
            col = mix( col, land * ( 0.86 + 0.28 * hash( quarter + strip ) ) * ( 0.88 + 0.24 * n2.a ), tilled * max( isPlow, isStubble ) );
          }
          if ( yard > 0.0 ) col = mix( col, pick( 2.0, ta, da, tb, db, tm, gBump, yard ) * mix( sod, uDirt, 0.45 ), yard * 0.8 );
          if ( dirt > 0.0 ) {
            vec3 grit = pick( 0.0, ta + warp, da + bend, tb * 1.4 - warp, db * 1.4 - bend, tm, gBump, dirt * 1.3 );
            vec3 earth = mix( vec3(1.0), grit, 0.72 ) * uDirt * vec3(1.08, 1.03, 0.97);
            float ruts = mask.g * ( 1.0 - smoothstep( 180.0, 760.0, far ) );
            earth *= ( 0.65 + 0.46 * n2.b + 0.19 * n3.a ) * ( 1.0 - 0.78 * ruts * (0.35 + n3.r * 0.65) );
            col = mix( col, earth, dirt );
          }
          if ( cinder > 0.0 ) col = mix( col, pick( 3.0, ta, da, tb, db, 0.3, gBump, cinder ) * vec3( 0.17, 0.145, 0.12 ), cinder );
          col = mix( col, col * vec3( 0.86, 1.02, 0.8 ), aux.b );
          // finer grain close to the eye
          float near = 1.0 - smoothstep( 12.0, 90.0, far );
          if ( near > 0.0 ) {
            float k = dirt > 0.5 ? 0.0 : cinder > 0.5 ? 3.0 : uGreen > 0.5 ? 7.0 : yard > 0.5 ? 2.0 : 1.0;
            vec2 g = tb * 9.7 + 0.37 + warp; vec4 dg = db * 9.7 + bend;
            col *= mix( vec3( 1.0 ), look( uGround, k, g, dg ).rgb / uMean[ int( k ) ], near * (0.72 - 0.19 * dirt) );
            gBump += ( look( uRelief, k, g, dg ).rg * 2.0 - 1.0 ) * near * ( 0.4 + 0.54 * dirt );
          }
        }
        col = mix( col, uSoil * ( 0.7 + 0.5 * n3.g ), lake.g * 0.75 * ( 1.0 - gWater ) );
        // snow
        vec2 sb = vec2( 0.0 ); vec3 white = uSnow > 0.0 ? mix( vec3( 1.0 ), pick( 4.0, ta, da, tb, db, tm, sb, 1.0 ), 0.8 ) * vec3( 0.84, 0.88, 0.95 ) : vec3( 0.0 ); col = mix( col, white, cover ); gBump = mix( gBump, sb, cover );
        vec3 ice = mix( vec3( 0.34, 0.41, 0.46 ), white, smoothstep( 0.38, 0.66, n2.r * 0.6 + n3.g * 0.4 ) );
        vec3 water = mix( vec3( 0.018, 0.058, 0.066 ), vec3( 0.105, 0.13, 0.083 ), lake.g );
        col = mix( col, mix( water, ice, uSnow ), gWater ); gBump *= 1.0 - gWater; gWater *= 1.0 - uSnow;
        // land outside the survey: hatched like a blank on the map, fading into open country
        float known = aux.g, plat = 1.0 - smoothstep( 0.0, 520.0, max( max( -1500.0 - w.x, w.x - 1700.0 ), max( -1320.0 - w.y, w.y - 1400.0 ) ) ), blank = ( 1.0 - smoothstep( 0.35, 0.65, known ) ) * plat * uVeil;
        // Use screen spacing so the marks stay legible without shimmering on the horizon.
        float stripe = mod( gl_FragCoord.x - gl_FragCoord.y, 12.0 );
        float hatch = 1.0 - smoothstep( 0.45, 1.55, abs( stripe - 6.0 ) );
        vec3 paper = dot( col, vec3( 0.34, 0.5, 0.16 ) ) * vec3( 1.05, 1.0, 0.9 );
        float veil = blank * ( 1.0 - lake.r ) * ( 0.45 + 0.55 * smoothstep( 10.0, 220.0, uAlt ) );
        col = mix( col, mix( col, paper + vec3( 0.06 ), 0.42 ) * ( 1.0 - 0.29 * hatch ), veil );
        gShade = 1.0 - 0.58 * uCloud * smoothstep( 0.38, 0.69, texture2D( uNoise, w / 6200.0 + vec2( uTime * 0.0011, uTime * 0.0004 ) ).r );
        gAo = 1.0 - 0.72 * clamp( aux.r * 1.25, 0.0, 1.0 ); gBump *= gBumpy;
        diffuseColor.rgb = col * ( 0.6 + 0.4 * gAo );`)
        .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix( 1.0, 0.14, gWater );')
        .replace('#include <normal_fragment_maps>', 'normal = lakeNormal( normalize( normal + ( viewMatrix * vec4( gBump.x, 0.0, -gBump.y, 0.0 ) ).xyz * 0.75 ), w, n2.ba + n3.rg * 0.7, gWater );')
        .replace('#include <aomap_fragment>', 'reflectedLight.indirectDiffuse *= gAo; reflectedLight.indirectSpecular *= gAo * mix( 0.5, 1.0, gWater ); reflectedLight.directDiffuse *= gShade; reflectedLight.directSpecular *= gShade;')
        .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = haze( gl_FragColor.rgb, vWorld );\n#include <tonemapping_fragment>');
    };
    mat.customProgramCacheKey = () => 'ground';
    super(geo, mat); this.receiveShadow = true; this.frustumCulled = false; this.u = u; this.lake = lake;
    this.renderOrder = 1; // After the town, because it takes the most work. Where a building hides it, the graphics card can skip it.
  }
  /** Show one survey's streets and yards, or fade between two. */
  show(a, b = a, blend = 0) {
    const u = this.u;
    // Wait to paint and upload the shore until a survey shows the lake.
    if (a.lake && !u.uLake.value) {
      const shore = paintLake(this.lake);
      u.uLake.value = shore.t;
      u.uLakeBox.value.set(...shore.box);
    }
    u.uMainA.value = a.main; u.uAuxA.value = a.aux; u.uMainB.value = b.main; u.uAuxB.value = b.aux;
    u.uBlend.value = blend; u.uZion.value = a.zion; u.uLakeFull.value = a.lake; u.uFar.value.set(...a.far.map(Number));
  }
}
