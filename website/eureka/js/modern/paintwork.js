// The pictures projected onto a car: windows, door gaps, grille, lights and badges, drawn in feet on four views of the body.
import * as THREE from 'three';
import { air, HAZE } from '../materials.js';

/** Surface finishes: ink color, how much of the car's own paint shows, roughness and metalness. RELIEF gives how far each stands out of the
 *  body, from 0 sunk to 1 raised, so that gaps are grooves, grilles have depth and lamps and trim stand proud. */
export const FINISH = {
  paint: ['#fff', 1, .34, .28], glass: ['#0b0e10', 0, .035, 0], tint: ['#050607', 0, .05, 0], black: ['#08090a', 0, .5, 0], trim: ['#1b1c1e', 0, .7, 0], rubber: ['#1c1c1d', 0, .9, 0],
  chrome: ['#cfd3d6', 0, .13, 1], satin: ['#9fa3a7', 0, .36, .7], rim: ['#8d9296', 0, .34, .55], face: ['#b4b8bb', 0, .36, .45], gap: ['#08090a', 0, .8, 0], disc: ['#55585b', 0, .42, 1], dark: ['#0a0a0b', 0, .75, 0],
  lamp: ['#dfe6ec', 0, .06, .25], drl: ['#fff3da', 0, .2, 0], amber: ['#ff9a1f', 0, .15, 0], red: ['#8f0b10', 0, .07, 0], redlit: ['#e0141a', 0, .12, 0], plate: ['#e9edf0', 0, .4, 0], white: ['#f4f5f5', 0, .35, 0], gray: ['#3a3d40', 0, .55, 0], cloth: ['#26282b', 0, .9, 0], bed: ['#1b1c1d', 0, .8, 0], skin: ['#c08a6c', 0, .62, 0], headliner: ['#8f8d88', 0, .92, 0],
};
const RELIEF = { paint: .5, glass: .47, tint: .42, black: .34, trim: .47, rubber: .4, chrome: .64, satin: .62, rim: .5, face: .5, gap: .16, disc: .5, dark: .3, lamp: .6, drl: .63, amber: .57, red: .55, redlit: .58, plate: .56, white: .55, gray: .46, cloth: .5, bed: .5, skin: .5, headliner: .5 };
const gray = (finish) => { const v = Math.round((RELIEF[finish] ?? .5) * 255); return `rgb(${v},${v},${v})`; };
const SWATCH = ['paint', 'tint', 'black', 'trim', 'rubber', 'chrome', 'satin', 'rim', 'face', 'disc', 'dark', 'amber', 'red', 'lamp', 'glass', 'gray', 'cloth', 'white', 'bed', 'skin', 'headliner'];

export class Sheet {
  constructor(spec, size) {
    const [rear, front] = [spec.long[0] - .1, spec.long[1] + .1], H = spec.tall + .25, W = spec.across + .5;
    Object.assign(this, { size, rear, H, W, k: Math.min(size / (front - rear), size / (H * 2 + W)) });
    const make = () => { const c = document.createElement('canvas'); c.width = c.height = size; const g = c.getContext('2d'); g.lineJoin = g.lineCap = 'round'; return g; };
    this.ink = make(); this.stuff = make(); this.relief = make(); this.all = [this.ink, this.stuff, this.relief];
    this.reset(); this.cover(0, 0, size, size, 'paint');
    const cell = size / 32; SWATCH.forEach((name, i) => this.cover(size - (1 + i % 3) * cell, size - (1 + Math.floor(i / 3)) * cell, cell, cell, name));
  }
  /** Picture coordinate of a plain patch of one finish. */
  swatch(name) { const i = SWATCH.indexOf(name), c = 1 / 32; return [1 - (.5 + i % 3) * c, 1 - (.5 + Math.floor(i / 3)) * c]; }
  at = (view, [x, y, z]) => {
    const { k, rear, H, W, size } = this;
    const [px, py] = view === 'side' ? [(x - rear) * k, (H - y) * k] : view === 'top' ? [(x - rear) * k, (H + W / 2 + z) * k] : view === 'front' ? [(W / 2 - z) * k, (H + W + H - y) * k] : [(W * 1.5 + z) * k, (H + W + H - y) * k];
    return [px / size, py / size];
  };
  reset() { for (const g of this.all) g.setTransform(1, 0, 0, 1, 0, 0); }
  cover(x, y, w, h, finish) { const [c, paint, rough, metal] = FINISH[finish]; this.ink.fillStyle = c; this.stuff.fillStyle = `rgb(${paint * 255},${rough * 255},${metal * 255})`; this.relief.fillStyle = gray(finish); for (const g of this.all) g.fillRect(x, y, w, h); }
  /** Draw on one view from here on, in feet: side (x, y), top (x, z), front and rear (z, y). */
  view(name) {
    const { k, rear, H, W } = this; this.name = name;
    for (const g of this.all) {
      if (this.clipped) g.restore();
      g.save(); g.setTransform(1, 0, 0, 1, 0, 0); g.beginPath();
      if (name === 'side') { g.rect(0, 0, this.size, H * k); g.clip(); g.setTransform(k, 0, 0, -k, -rear * k, H * k); }
      if (name === 'top') { g.rect(0, H * k, this.size, W * k); g.clip(); g.setTransform(k, 0, 0, k, -rear * k, (H + W / 2) * k); }
      if (name === 'front') { g.rect(0, (H + W) * k, W * k, H * k); g.clip(); g.setTransform(-k, 0, 0, -k, W / 2 * k, (2 * H + W) * k); }
      if (name === 'rear') { g.rect(W * k, (H + W) * k, W * k, H * k); g.clip(); g.setTransform(k, 0, 0, -k, W * 1.5 * k, (2 * H + W) * k); }
    }
    this.clipped = true; return this;
  }
  use(finish, alpha = 1) { const [c, paint, rough, metal] = FINISH[finish] || [finish, 0, .5, 0]; for (const g of this.all) g.globalAlpha = alpha; this.ink.fillStyle = this.ink.strokeStyle = c; this.stuff.fillStyle = this.stuff.strokeStyle = `rgb(${paint * 255},${rough * 255},${metal * 255})`; this.relief.fillStyle = this.relief.strokeStyle = FINISH[finish] ? gray(finish) : gray('satin'); }
  /** A closed area. Corners are kept; with `soft` the outline runs smoothly through the points. */
  fill(pts, finish, { soft = 0, alpha = 1, both = false } = {}) { this.use(finish, alpha); for (const s of both ? [1, -1] : [1]) for (const g of this.all) { trace(g, pts.map(([a, b]) => (this.name === 'top' ? [a, b * s] : [a * s, b])), soft, true); g.fill(); } return this; }
  line(pts, width, finish, { soft = 0, alpha = 1, both = false, dash = [] } = {}) { this.use(finish, alpha); for (const s of both ? [1, -1] : [1]) for (const g of this.all) { g.lineWidth = width; g.setLineDash(dash); trace(g, pts.map(([a, b]) => (this.name === 'top' ? [a, b * s] : [a * s, b])), soft, false); g.stroke(); g.setLineDash([]); } return this; }
  oval([a, b], [rx, ry], finish, { alpha = 1, line = 0, turn = 0, both = false } = {}) { this.use(finish, alpha); for (const s of both ? [1, -1] : [1]) for (const g of this.all) { g.beginPath(); g.ellipse(this.name === 'top' ? a : a * s, this.name === 'top' ? b * s : b, rx, ry, turn * s, 0, 7); if (line) { g.lineWidth = line; g.stroke(); } else g.fill(); } return this; }
  text(words, [a, b], high, finish, { font = '700', wide = 1, face = 'Helvetica Neue, Arial, sans-serif' } = {}) {
    this.use(finish);
    for (const g of this.all) { g.save(); g.translate(a, b); g.scale((this.name === 'front' ? -1 : 1) * wide * high / 100, -high / 100); g.font = font + ' 136px ' + face; g.textAlign = 'center'; g.textBaseline = 'alphabetic'; g.fillText(words, 0, 50); g.restore(); }
    return this;
  }
  /** Cut away the body where a wheel turns. */
  cut([x, y], r, low) { const g = this.ink; g.globalAlpha = 1; g.globalCompositeOperation = 'destination-out'; g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); g.beginPath(); g.rect(x - r, low - 2, r * 2, y - low + 2); g.fill(); g.globalCompositeOperation = 'source-over'; return this; }
  textures(aniso) {
    this.reset();
    // soften the relief a little, so that its edges are bevels rather than steps
    const r = this.relief, copy = document.createElement('canvas'); copy.width = copy.height = this.size; const cg = copy.getContext('2d'); cg.drawImage(r.canvas, 0, 0);
    r.save(); r.globalAlpha = 1; r.filter = `blur(${this.size / 900}px)`; r.drawImage(copy, 0, 0); r.restore();
    return this.all.map((g, i) => { const t = new THREE.CanvasTexture(g.canvas); t.flipY = false; t.anisotropy = aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; }); // the shader takes the paint out of the blended edges before it converts the ink
  }
}
function trace(g, pts, soft, closed) {
  g.beginPath();
  const n = pts.length, P = (i) => pts[closed ? (i + n) % n : Math.min(n - 1, Math.max(0, i))];
  g.moveTo(...P(0));
  for (let i = 0; i < (closed ? n : n - 1); i++) { const [a, b, c, d] = [P(i - 1), P(i), P(i + 1), P(i + 2)], k = soft / 6; if (!soft) g.lineTo(...c); else g.bezierCurveTo(b[0] + (c[0] - a[0]) * k, b[1] + (c[1] - a[1]) * k, c[0] - (d[0] - b[0]) * k, c[1] - (d[1] - b[1]) * k, ...c); }
  if (closed) g.closePath();
}

/** Clear-coated paint, glass, chrome and rubber in one material. The instance color shows only where the sheet says paint.
 *  With `hood`, only what the driver sees is drawn: the body ahead of that point, and the door mirrors. `inside` is for a cabin, seen from both sides. */
export function bodyMaterial([ink, stuff, relief], { hood = null, mirrors = 0, inside = false } = {}) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 1, metalness: 1, clearcoat: 1, clearcoatRoughness: .035, fog: false, side: THREE.DoubleSide, envMapIntensity: 1, bumpMap: relief ?? null, bumpScale: 14 });
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, air, { uInk: { value: ink }, uStuff: { value: stuff } });
    s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vPict; varying vec3 vWorld, vPart;').replace('#include <project_vertex>', 'vPict = uv; vPart = transformed; vec4 at = vec4( transformed, 1.0 );\n#ifdef USE_INSTANCING\n at = instanceMatrix * at;\n#endif\nvWorld = ( modelMatrix * at ).xyz;\n#include <project_vertex>');
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vPict; varying vec3 vWorld, vPart; uniform sampler2D uInk, uStuff;' + HAZE)
      .replace('#include <map_fragment>', (hood === null ? '' : `if ( vPart.x < ${hood.toFixed(2)} && ( abs( vPart.z ) < ${mirrors.toFixed(2)} || vPart.x < 1.5 || vPart.y < 2.9 ) ) discard; `) + 'vec4 ink = texture2D( uInk, vPict ); if ( ink.a < 0.5 ) discard; vec3 stuff = texture2D( uStuff, vPict ).rgb; vec3 paint = vec3( 1.0 );\n#ifdef USE_COLOR\n paint = vColor.rgb;\n#endif\ndiffuseColor.rgb = paint * stuff.r + pow( max( ink.rgb - stuff.r, 0.0 ), vec3( 2.2 ) );' + (inside ? '' : ' if ( ! gl_FrontFacing ) { diffuseColor.rgb = vec3( 0.006 ); stuff = vec3( 0.0, 1.0, 0.0 ); }'))
      .replace('#include <color_fragment>', '').replace('#include <roughnessmap_fragment>', 'float roughnessFactor = max( stuff.g, 0.03 );').replace('#include <metalnessmap_fragment>', 'float metalnessFactor = stuff.b;')
      .replace('#include <lights_physical_fragment>', '#include <lights_physical_fragment>\nmaterial.clearcoat *= 1.0 - smoothstep( 0.30, 0.62, stuff.g );')
      .replace('#include <tonemapping_fragment>', 'gl_FragColor.rgb = haze( gl_FragColor.rgb, vWorld );\n#include <tonemapping_fragment>');
  };
  m.customProgramCacheKey = () => ['modern-car', hood, mirrors, inside].join();
  return m;
}
