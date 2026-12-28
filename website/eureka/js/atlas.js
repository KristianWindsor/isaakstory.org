// A north-up mosaic of the original Sanborn sheets, or the aerial photograph of July 2025. The web copies are at 25%.
// Keep each inset separate. Some have a different orientation from the main plan.
import { inside, distanceToEdge } from './kit.js';

export function sheetAt(survey, x, z) {
  let nearest, distance = Infinity;
  for (const s of survey.sheets) {
    if (inside(s.area, x, z)) return s.sheet;
    const d = distanceToEdge(s.area, x, z);
    if (d < distance) { nearest = s.sheet; distance = d; }
  }
  return distance < 15 ? nearest : null;
}

function path(g, poly) {
  g.beginPath();
  for (const [x, z] of poly) g.lineTo(x, z);
  g.closePath();
}

export class Atlas {
  constructor(canvas) {
    this.g = canvas.getContext('2d');
  }

  load(survey) {
    if (this.survey === survey) return;
    this.survey = survey;
    this.images = new Map();
    this.last = '';
    const notice = document.getElementById('map-note');
    const legend = survey.records ? 'Aerial photograph, July 14, 2025 · USDA' : survey.year === 1921 ? 'Sheet 1 includes 1939 revisions' : 'Sanborn maps · Library of Congress';
    notice.textContent = survey.records ? 'Loading the photograph…' : 'Loading survey sheets…';
    const loads = [];
    for (const { sheet, image } of survey.sheets) {
      if (this.images.has(sheet)) continue;
      const img = new Image();
      this.images.set(sheet, img);
      img.src = '/eureka/archive/' + (image || survey.year + '-sheet-' + sheet + '.jpg');
      loads.push(img.decode().finally(() => { this.last = ''; }));
    }
    Promise.allSettled(loads).then(results => {
      if (survey === this.survey) notice.textContent = results.some(r => r.status === 'rejected')
        ? (survey.records ? 'The photograph could not load. Read about it.' : 'A sheet could not load. Open the original survey.') : legend;
    });
  }

  draw(controls, target, hover) {
    const { x, z } = controls.view, k = controls.mapScale(), g = this.g;
    const key = [x, z, k, controls.offsetX, controls.offsetY, innerWidth, innerHeight, target?.id, hover?.id].join();
    if (this.last === key) return;
    this.last = key;
    const ratio = Math.min(2, devicePixelRatio);
    const w = Math.round(innerWidth * ratio), h = Math.round(innerHeight * ratio);
    if (g.canvas.width !== w || g.canvas.height !== h) {
      g.canvas.width = w;
      g.canvas.height = h;
    }
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.clearRect(0, 0, w, h);
    g.translate(w / 2 + controls.offsetX * ratio, h / 2 + controls.offsetY * ratio);
    g.scale(k * ratio, k * ratio);
    g.translate(-x, -z);
    // Draw the first matching section last so the visible sheet agrees with sheetAt.
    for (let i = this.survey.sheets.length - 1; i >= 0; i--) {
      const s = this.survey.sheets[i], image = this.images.get(s.sheet);
      if (!image.complete || !image.naturalWidth) continue;
      g.save();
      path(g, s.area);
      g.clip();
      const [a, b, c, d, e, f] = s.px_to_ft;
      g.transform(a, d, b, e, c, f);
      g.scale(4, 4);
      if (s.turned === 90) {
        g.translate(image.naturalHeight, 0);
        g.rotate(Math.PI / 2);
      }
      g.drawImage(image, 0, 0);
      g.restore();
    }
    for (const b of [hover, target]) {
      if (!b) continue;
      g.lineWidth = 2 / k;
      g.strokeStyle = '#a53c1d';
      g.fillStyle = '#e79b373b';
      for (const p of b.parts) {
        path(g, p.traced || p.poly); // as this sheet draws it
        g.fill();
        g.stroke();
      }
    }
  }
}
