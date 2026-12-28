// A north-up mosaic of the original Sanborn sheets or USDA aerial photographs.
// Keep each inset separate. Some have a different orientation from the main plan.
import { Site } from './buildings.js';
import { inside, distanceToEdge } from './kit.js';
import { cemetery, traceRoads } from './cemetery-plan.js';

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

// The atlas shows the survey even when the 3D walls have been aligned.
const outline = part => part.traced || part.poly;
export const mapSite = survey => new Site(survey.buildings, outline);

export class Atlas {
  constructor(canvas) {
    this.g = canvas.getContext('2d');
  }

  load(survey) {
    if (this.survey === survey) return;
    this.survey = survey;
    this.site = mapSite(survey);
    this.cemetery = cemetery(survey.year);
    this.images = new Map();
    this.last = '';
    const notice = document.getElementById('map-note');
    this.townSource = notice.href;
    this.loaded = false;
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
      if (survey !== this.survey) return;
      this.loaded = results.every(r => r.status === 'fulfilled');
      notice.textContent = this.loaded ? legend : (survey.records ? 'The photograph could not load. Read about it.' : 'A sheet could not load. Open the original survey.');
      this.atZion = false;
      this.last = '';
    });
  }

  draw(controls, target, hover) {
    const { x, z } = controls.view, k = controls.mapScale(), g = this.g;
    const key = [x, z, k, controls.offsetX, controls.offsetY, innerWidth, innerHeight, target?.id, hover?.id].join();
    if (this.last === key) return;
    this.last = key;
    if (this.loaded && this.survey.records) {
      const atZion = sheetAt(this.survey, x, z) === 2;
      if (atZion !== this.atZion) {
        this.atZion = atZion;
        const notice = document.getElementById('map-note');
        notice.href = atZion ? this.images.get(2).src : this.townSource;
        notice.textContent = atZion ? 'Cemetery, August 8, 2022 · USDA' : 'Aerial photograph, July 14, 2025 · USDA';
      }
    }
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
    // A dashed route on the blank paper joins the two photographs. In the
    // Sanborn years explicitly distinguish the estimated acre from a tracing.
    if (this.cemetery) {
      g.save();
      const [a, b, width, depth] = this.cemetery.lawn;
      g.fillStyle = '#c5c8a7'; g.fillRect(a, b, width, depth);
      g.strokeStyle = '#805e3e'; g.lineCap = 'round'; g.setLineDash([12 / k, 8 / k]);
      traceRoads(g, this.cemetery.roads, w => { g.lineWidth = Math.max(2 / k, w * .36); g.stroke(); });
      if (!this.survey.records && k > .35) {
        g.setLineDash([]); g.lineWidth = 1 / k; g.strokeRect(a, b, width, depth);
        g.font = `${13 / k}px system-ui`; g.textAlign = 'center'; g.fillStyle = '#564834';
        g.fillText('Estimated site · 1 acre', a + width / 2, b + depth + 22 / k);
      }
      g.restore();
    }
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
        path(g, outline(p));
        g.fill();
        g.stroke();
      }
    }
  }
}
