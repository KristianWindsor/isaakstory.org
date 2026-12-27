// Signs of 2020: street names, stop signs and plain shop lettering, on the same canvas the painted boards of the older years use.
import { Signs } from '../signs.js';

const SANS = '"Helvetica Neue", Arial, sans-serif';

export class ModernSigns extends Signs {
  /** A picture drawn once and kept. `paint` draws in a box of the given pixels; what it leaves clear is cut away. */
  art(key, wide, high, paint) {
    if (this.known.has(key)) return this.known.get(key);
    const spot = this.place(wide, high), g = this.g;
    if (!spot) return null;
    g.save(); g.translate(...spot); g.beginPath(); g.rect(-2, -2, wide + 4, high + 4); g.clip(); g.clearRect(-2, -2, wide + 4, high + 4); g.textAlign = 'center'; g.textBaseline = 'middle'; paint(g, wide, high); g.restore();
    const uv = [spot[0] / this.size, spot[1] / this.size, (spot[0] + wide) / this.size, (spot[1] + high) / this.size];
    this.known.set(key, uv); return uv;
  }
  /** Words fitted into a box, in one or two lines. */
  words(g, text, x, y, wide, high, ink, { weight = 700, face = SANS } = {}) {
    g.font = `${weight} ${high}px ${face}`; const k = Math.min(1.12, wide / g.measureText(text).width);
    g.save(); g.translate(x, y); g.scale(k, 1); g.fillStyle = ink; g.fillText(text, 0, high * .04); g.restore();
  }
  corners([a, b, c, d]) { return [[a, d], [c, d], [c, b], [a, b]].map(([u, v]) => [u * 8, v * 8]); }
  /** Hang a drawn picture on a wall. */
  put(m, w, s0, s1, y0, y1, off, uv) { if (uv) w.quad(m, s0, s1, y0, y1, off, 16, [1, 1, 1], 1, this.corners(uv)); }
  /** Lettering or a panel for a shop. `back` is null for letters fixed straight to the wall. */
  panel(m, w, s0, s1, y0, y1, off, text, { back = null, ink = '#1d2430', edge = null, sub = null, face, weight } = {}) {
    const tall = y1 - y0; let uv = null;
    for (const px of [36, 26, 18]) { // a crowded canvas fits its last signs in at a smaller scale
      const wide = Math.round((s1 - s0) * Math.min(px, 1300 / (s1 - s0))), high = Math.round(wide * tall / (s1 - s0));
      uv = this.art([text, wide, high, back, ink, sub].join('|'), wide, high, (g, W, H) => {
        if (back) { g.fillStyle = back; g.fillRect(-2, -2, W + 4, H + 4); if (edge) { g.strokeStyle = edge; g.lineWidth = H * .05; g.strokeRect(H * .025, H * .025, W - H * .05, H * .95); } }
        if (sub) { this.words(g, text, W / 2, H * .38, W * .92, H * .5, ink, { face, weight }); this.words(g, sub, W / 2, H * .78, W * .86, H * .22, ink, { face, weight: 500 }); } else this.words(g, text, W / 2, H * .5, W * .92, H * (back ? .62 : .88), ink, { face, weight });
      });
      if (uv) break;
    }
    if (!uv) console.warn('No room left for the sign', text);
    this.put(m, w, s0, s1, y0, y1, off, uv);
  }
  street(name) {
    return this.art('street|' + name, 300, 64, (g, W, H) => { g.fillStyle = '#0c6b3f'; g.fillRect(-2, -2, W + 4, H + 4); g.strokeStyle = '#eef3ef'; g.lineWidth = 3; g.strokeRect(3, 3, W - 6, H - 6); this.words(g, name.replace(' Avenue', ' Ave').replace(' Street', ' St').replace(' Drive', ' Dr').replace('State Highway', 'Hwy'), W / 2, H / 2, W * .84, H * .66, '#f3f7f4', { weight: 600 }); });
  }
  stop(back = false) {
    return this.art(back ? 'stop-back' : 'stop', 128, 128, (g, W) => {
      const ring = (r, c) => { g.fillStyle = c; g.beginPath(); for (let i = 0; i < 8; i++) g.lineTo(W / 2 + Math.cos((i + .5) * Math.PI / 4) * r, W / 2 + Math.sin((i + .5) * Math.PI / 4) * r); g.fill(); };
      if (back) return ring(W * .54, '#a9adae');
      ring(W * .54, '#f4f4f1'); ring(W * .505, '#b5121b'); this.words(g, 'STOP', W / 2, W / 2, W * .78, W * .36, '#f6f6f3');
    });
  }
}
