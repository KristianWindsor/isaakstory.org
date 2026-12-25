// Painted sign boards. One canvas holds every board of a survey.
import * as THREE from 'three';

const STYLES = [
  { back: '#ece3cb', ink: '#3b2a1d' }, { back: '#2f3a33', ink: '#eadfc2' }, { back: '#e8dfc8', ink: '#7a2f22' }, { back: '#3a2b22', ink: '#e6d3a1' }, { back: '#dfd6bf', ink: '#2b3a4a' }, { back: '#6e2e24', ink: '#f0e4c6' },
];
const FIXED = { metal: { back: '#cbc7b6', ink: '#8b8776', light: '#f3f0e2' }, white: { back: '#efeadb', ink: '#3a2f26' }, dark: { back: '#4b2a20', ink: '#f0e4c6' }, plow: { back: '#6c5a45', ink: '#f2ead6' }, awning: { back: '#6d736b', ink: '#f7f4ea', plain: true } };

export class Signs {
  constructor(size = 2048) {
    this.canvas = document.createElement('canvas'); this.canvas.width = size; this.canvas.height = size; this.g = this.canvas.getContext('2d'); this.g.fillStyle = '#cfc6b2'; this.g.fillRect(0, 0, size, size);
    this.x = 4; this.y = 4; this.row = 0; this.size = size; this.known = new Map();
    this.texture = new THREE.CanvasTexture(this.canvas); this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.flipY = false; this.texture.anisotropy = 8;
  }
  draw(text, wide, high, style, sub) {
    const key = [text, wide, high, style.back, sub].join('|'); if (this.known.has(key)) return this.known.get(key);
    const g = this.g; if (this.x + wide + 8 > this.size) { this.x = 4; this.y += this.row + 8; this.row = 0; }
    if (this.y + high + 8 > this.size) return null;
    const x = this.x, y = this.y; this.x += wide + 8; this.row = Math.max(this.row, high);
    g.save(); g.beginPath(); g.rect(x - 2, y - 2, wide + 4, high + 4); g.clip(); g.fillStyle = style.back; g.fillRect(x - 2, y - 2, wide + 4, high + 4);
    if (!style.light && !style.plain) { g.strokeStyle = style.ink; g.globalAlpha = 0.7; g.lineWidth = Math.max(1, high * 0.035); g.strokeRect(x + high * 0.09, y + high * 0.09, wide - high * 0.18, high * 0.82); g.globalAlpha = 1; }
    const write = (t, cy, h) => {
      g.font = `bold ${Math.round(h)}px Georgia, "Times New Roman", serif`; g.textAlign = 'center'; g.textBaseline = 'middle'; const m = g.measureText(t).width, room = wide - high * (style.plain ? 0.06 : 0.5), k = Math.min(1.35, room / m);
      g.save(); g.translate(x + wide / 2, y + cy); g.scale(k, 1); if (style.light) { g.fillStyle = style.light; g.fillText(t, -1.2, -1.6); } g.fillStyle = style.ink; g.fillText(t, 0, 0); g.restore();
    };
    if (sub) { write(text, high * 0.34, high * 0.42); write(sub, high * 0.72, high * 0.24); } else write(text, high * 0.53, high * (style.plain ? 0.9 : 0.62));
    // weathering
    for (let i = 0; i < wide * high * 0.004; i++) { g.fillStyle = `rgba(90,80,60,${Math.random() * 0.12})`; g.fillRect(x + Math.random() * wide, y + Math.random() * high, 1 + Math.random() * 5, 1); }
    g.restore(); const uv = [x / this.size, y / this.size, (x + wide) / this.size, (y + high) / this.size]; this.known.set(key, uv); return uv;
  }
  board(m, w, s0, s1, y0, y1, off, text, rnd, kind, sub) {
    const style = kind ? FIXED[kind] : STYLES[Math.floor((rnd ? rnd() : 0) * STYLES.length)], px = 44, high = Math.round(Math.min(110, (y1 - y0) * px)), wide = Math.round(Math.min(900, (s1 - s0) * (high / (y1 - y0))));
    const uv = this.draw(text, wide, high, style, sub); if (!uv) return;
    w.quad(m, s0, s1, y0, y1, off, 16, [1, 1, 1], 1, [[uv[0], uv[3]], [uv[2], uv[3]], [uv[2], uv[1]], [uv[0], uv[1]]].map((p) => [p[0] * 8, p[1] * 8]));
  }
}
