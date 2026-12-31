// Leaves for the trees of the older years: small twigs of them, painted once on a sheet and hung on the ends of the limbs.
import * as THREE from 'three';
import { clamp, lerp, seeded, shade } from './kit.js';

/** The layer of the town's material that is cut out of the sheet of leaves. */
const LEAF = 17;

/** Paint a twig with its leaves into a square of a sheet. The shaded leaves behind come first, the bright ones in front last. */
export function twig(g, x0, size, rnd, { leaves = 330, long = 0.035, color = [214, 222, 196] } = {}) {
  g.save(); g.beginPath(); g.rect(x0, 0, size, size); g.clip(); g.translate(x0 + size / 2, size / 2);
  for (let i = 0; i < leaves; i++) {
    const t = i / leaves, a = rnd() * 6.283, lobe = 0.80 + 0.20 * Math.sin(a * 5 + x0), d = Math.sqrt(rnd()) * lobe * size * 0.43, x = Math.cos(a) * d, y = Math.sin(a) * d;
    const tone = lerp(0.42, 1.12, t) * rnd.range(0.84, 1.12) * (1 - 0.22 * y / size), l = (k) => clamp(Math.round(tone * k), 0, 255), n = size * long * rnd.range(0.75, 1.25);
    g.save(); g.translate(x, y); g.rotate(a + rnd.range(-1.1, 1.1));
    g.fillStyle = `rgb(${color.map(l)})`; g.beginPath(); g.moveTo(-n, 0); g.quadraticCurveTo(-n * 0.1, -n * 0.72, n, 0); g.quadraticCurveTo(-n * 0.1, n * 0.72, -n, 0); g.fill();
    g.strokeStyle = `rgba(${color.map((c) => l(c * 0.7))},.7)`; g.lineWidth = size * 0.0035; g.beginPath(); g.moveTo(-n, 0); g.lineTo(n, 0); g.stroke(); g.restore();
  }
  g.restore();
}

/** Two twigs side by side. Between the leaves the sheet is clear. */
export function leafSheet(size = 256) {
  const c = document.createElement('canvas'), g = c.getContext('2d'), rnd = seeded('twigs'); c.width = size * 2; c.height = size;
  for (const x0 of [0, size]) twig(g, x0, size, rnd);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; t.anisotropy = 4; return t;
}

const unit = (v) => { const l = Math.hypot(...v) || 1; return v.map((c) => c / l); };

/**
 * A handful of twigs round the end of a limb. `crown` is the middle of the tree's crown and its half sizes: light falls
 * on a crown as on one body, so every leaf takes the direction that points outward there.
 */
export function twigs(m, [a, b, c], radius, color, rnd, { at: [x, y, z], wide, tall }) {
  const out = (p) => unit([(p[0] - x) / wide, (p[1] - y) / tall + 0.22, (p[2] - z) / wide]);
  const deep = clamp(Math.hypot((a - x) / wide, (b - y) / tall, (c - z) / wide), 0, 1), ao = lerp(0.42, 1, deep ** 1.5) * (b < y ? 0.88 : 1);
  for (let i = 0; i < 4; i++) {
    const p = [a + rnd.range(-0.5, 0.5) * radius, b + rnd.range(-0.4, 0.5) * radius, c + rnd.range(-0.5, 0.5) * radius], n = out(p), s = radius * rnd.range(1.15, 1.5);
    const face = unit([n[0] + rnd.range(-0.8, 0.8), n[1] + rnd.range(-0.7, 0.7), n[2] + rnd.range(-0.8, 0.8)]), side = unit([face[2], 0.001, -face[0]]), up = [face[1] * side[2] - face[2] * side[1], face[2] * side[0] - face[0] * side[2], face[0] * side[1] - face[1] * side[0]];
    const w = rnd() * 6.283, cs = Math.cos(w) * s, sn = Math.sin(w) * s, u = side.map((v, j) => v * cs + up[j] * sn), v = up.map((q, j) => q * cs - side[j] * sn), half = rnd() < 0.5 ? 0 : 0.5, tone = shade(color, rnd.range(0.88, 1.12));
    const put = ([k, l]) => { const q = p.map((o, j) => o + u[j] * k + v[j] * l), f = out(q); return m.v(q[0], q[1], q[2], f[0], f[1], f[2], half + (k + 1) / 4, (l + 1) / 2, LEAF, tone, ao); };
    const q = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(put); m.t(q[0], q[1], q[2]); m.t(q[0], q[2], q[3]); m.t(q[2], q[1], q[0]); m.t(q[3], q[2], q[0]);
  }
}
