// Painted sign boards. One canvas holds every board of a survey.
import * as THREE from 'three';

const STYLES = [
  { back: '#ece3cb', ink: '#3b2a1d' }, { back: '#2f3a33', ink: '#eadfc2' }, { back: '#e8dfc8', ink: '#7a2f22' }, { back: '#3a2b22', ink: '#e6d3a1' }, { back: '#dfd6bf', ink: '#2b3a4a' }, { back: '#6e2e24', ink: '#f0e4c6' },
];
const FIXED = {
  grain: { back: 'none', ink: '#fffae7', plain: true, cut: true, font: 'Arial, sans-serif' },
  painted: { back: '#efe4c9', ink: '#513727', plain: true, font: '"Arial Narrow", Arial, sans-serif' },
  script: { back: 'none', ink: '#493423', plain: true, cut: true, weight: 'normal', font: 'Georgia, serif' },
  metal: { back: '#cbc7b6', ink: '#8b8776', light: '#f3f0e2' }, white: { back: '#efeadb', ink: '#3a2f26' }, dark: { back: '#4b2a20', ink: '#f0e4c6' }, plow: { back: '#6c5a45', ink: '#f2ead6' }, awning: { back: '#6d736b', ink: '#f7f4ea', plain: true }, letters: { back: 'none', ink: '#f1ecdc', plain: true, cut: true }, stencil: { back: 'none', ink: '#1f1a16', plain: true, cut: true, font: '"Arial Narrow", "Helvetica Neue", Arial, sans-serif' } };

export class Signs {
  constructor(size = 2048) {
    this.canvas = document.createElement('canvas'); this.canvas.width = size; this.canvas.height = size; this.g = this.canvas.getContext('2d'); this.g.fillStyle = '#cfc6b2'; this.g.fillRect(0, 0, size, size);
    this.rows = []; this.y = 4; this.size = size; this.known = new Map();
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.flipY = false; this.texture.anisotropy = 8;
  }
  /** Room for a board: in the row it fits most closely, else in a new row. */
  place(wide, high) {
    let row = null;
    for (const r of this.rows) if (r.high >= high && r.x + wide + 8 <= this.size && (!row || r.high < row.high)) row = r;
    if ((!row || row.high > high * 1.3 + 6) && this.y + high + 8 <= this.size) { row = { x: 4, y: this.y, high }; this.rows.push(row); this.y += high + 8; }
    if (!row) return null;
    const spot = [row.x, row.y]; row.x += wide + 8; return spot;
  }
  draw(text, wide, high, style, sub) {
    const key = [text, wide, high, style.back, style.ink, style.font, style.weight, sub].join('|'); if (this.known.has(key)) return this.known.get(key);
    const g = this.g, spot = this.place(wide, high); if (!spot) return null;
    const [x, y] = spot;
    g.save(); g.beginPath(); g.rect(x - 2, y - 2, wide + 4, high + 4); g.clip(); if (style.cut) g.clearRect(x - 2, y - 2, wide + 4, high + 4); else { g.fillStyle = style.back; g.fillRect(x - 2, y - 2, wide + 4, high + 4); }
    if (!style.light && !style.plain) { g.strokeStyle = style.ink; g.globalAlpha = 0.7; g.lineWidth = Math.max(1, high * 0.035); g.strokeRect(x + high * 0.09, y + high * 0.09, wide - high * 0.18, high * 0.82); g.globalAlpha = 1; }
    const write = (t, cy, h) => {
      g.font = `${style.weight || 'bold'} ${Math.round(h)}px ${style.font || 'Georgia, "Times New Roman", serif'}`; g.textAlign = 'center'; g.textBaseline = 'middle'; const m = g.measureText(t).width, room = wide - high * (style.plain ? 0.06 : 0.5), k = Math.min(1.35, room / m);
      g.save(); g.translate(x + wide / 2, y + cy); g.scale(k, 1); if (style.light) { g.fillStyle = style.light; g.fillText(t, -1.2, -1.6); } g.fillStyle = style.ink; if (style.cut && !style.weight) { g.strokeStyle = style.ink; g.lineWidth = h * 0.05; g.strokeText(t, 0, 0); } g.fillText(t, 0, 0); g.restore();
    };
    if (sub) { write(text, high * 0.34, high * 0.42); write(sub, high * 0.72, high * 0.24); } else write(text, high * 0.53, high * (style.plain ? 0.9 : 0.62));
    // weathering
    if (!style.cut) for (let i = 0; i < wide * high * 0.004; i++) { g.fillStyle = `rgba(90,80,60,${Math.random() * 0.12})`; g.fillRect(x + Math.random() * wide, y + Math.random() * high, 1 + Math.random() * 5, 1); }
    g.restore(); const uv = [x / this.size, y / this.size, (x + wide) / this.size, (y + high) / this.size]; this.known.set(key, uv); return uv;
  }
  board(m, w, s0, s1, y0, y1, off, text, rnd, kind, sub) {
    const style = kind ? FIXED[kind] : STYLES[Math.floor((rnd ? rnd() : 0) * STYLES.length)], tall = y1 - y0; let uv = null;
    // A crowded survey fits its last boards in at a smaller scale.
    for (const px of [40, 28, 18]) {
      const high = Math.round(Math.min(px * 2.5, tall * px)), wide = Math.round(Math.min(px * 20, (s1 - s0) * (high / tall)));
      if ((uv = this.draw(text, wide, high, style, sub))) break;
    }
    if (!uv) { console.warn('No room left for the sign', text); return; }
    w.quad(m, s0, s1, y0, y1, off, 16, [1, 1, 1], 1, [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]].map((p) => [p[0] * 8, p[1] * 8]));
  }
}
