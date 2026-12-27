// HTML labels stay crisp at every zoom. Lay them out only when the view changes.
import * as THREE from 'three';
import { $, node, button, covered } from './guide.js';

const point = new THREE.Vector3();

export class Markers {
  constructor(guide) {
    this.guide = guide;
    this.controls = guide.controls;
    this.visible = true;
    $('labels').onclick = () => {
      this.visible = !this.visible;
      $('labels').setAttribute('aria-pressed', this.visible);
      this.last = '';
    };
  }

  build(selection) {
    const { list, townData, year, survey } = this.guide;
    this.last = '';
    this.pins = [];
    this.cameras = [];
    this.streets = [];
    const root = $('markers');
    root.replaceChildren();
    for (const t of list) {
      if (!t.present && t !== selection) continue;
      const { place, spot } = t;
      const el = button(t.pin, () => this.guide.select(t, true), 'pin ' + place.kind);
      el.dataset.place = place.id;
      // the pins written for 2026 say for themselves what is uncertain
      const settled = this.guide.measured && place.pins?.[year];
      if (place.certainty && place.certainty !== 'documented' && !settled && !t.pin.endsWith('?')) el.textContent += '?';
      if (selection === t) el.classList.add('selected');
      root.append(el);
      this.pins.push({ el, spot, target: t });
    }
    if (selection?.place) this.pins.sort((a, b) => Number(b.target === selection) - Number(a.target === selection));
    for (const v of this.guide.photos) {
      if (v.inside) continue;
      const el = button(null, () => this.guide.album.open(v), 'pin camera-pin');
      el.dataset.view = v.id;
      el.title = 'See photograph · ' + v.title;
      el.setAttribute('aria-label', el.title);
      el.append($('photos').querySelector('svg').cloneNode(true));
      root.append(el);
      this.cameras.push({ el, target: v, perch: survey.buildings.findIndex(b => b.id === v.stand_on) });
    }
    for (const road of townData.streets) {
      if (road.since > year) continue;
      const name = year < 1913 && road.older ? road.older : road.name;
      if (!name) continue;
      for (const line of road.lines) {
        const samples = [];
        for (let i = 1; i < line.length; i++) {
          const [x, z] = line[i - 1], dx = line[i][0] - x, dz = line[i][1] - z;
          const n = Math.ceil(Math.hypot(dx, dz) / 160);
          for (let j = 0; j < n; j++) {
            const a = x + dx * (j + .5) / n, b = z + dz * (j + .5) / n;
            if (covered(survey, a, b)) samples.push([a, b, this.controls.terrain.height(a, b) + 1, dx / n, dz / n]);
          }
        }
        if (!samples.length) continue;
        const el = node('span', name, 'street');
        root.append(el);
        this.streets.push({ el, samples });
      }
    }
    const items = [...this.pins, ...this.cameras, ...this.streets];
    for (const item of items) item.width = item.el.offsetWidth;
    for (const item of items) item.el.hidden = true; // until draw() finds each a place
  }

  project(x, z, y) {
    const c = this.controls;
    if (c.map) {
      const k = c.mapScale();
      return [innerWidth / 2 + c.offsetX + (x - c.view.x) * k, innerHeight / 2 + c.offsetY + (z - c.view.z) * k];
    }
    point.set(x, y, z).project(c.camera);
    if (Math.abs(point.z) > 1) return null;
    return [(point.x + 1) * innerWidth / 2, (1 - point.y) * innerHeight / 2];
  }

  draw(target) {
    const c = this.controls;
    const key = [innerWidth, innerHeight, c.offsetX, c.offsetY, c.map, c.view.dist, c.view.x, c.view.z,
      ...c.camera.position, c.heading, c.tip, this.guide.page].join();
    if (this.last === key) return;
    this.last = key;
    $('north').querySelector('svg').style.transform = 'rotate(' + (c.map ? 0 : c.heading) + 'rad)';
    const boxes = ['tools', 'camera', 'panel', 'caption', 'timeline', 'tour-invite', 'tour'].map(id => $(id).getBoundingClientRect());
    const fits = (x, y, w, h) => x > 7 && y > 78 && x + w < innerWidth - 7 && y + h < innerHeight - 10 &&
      boxes.every(q => x + w + 9 < q.left || x > q.right + 9 || y + h + 12 < q.top || y > q.bottom + 12);
    const place = (item, x, y, w, h, angle = 0) => {
      item.el.hidden = false;
      item.el.style.transform = 'translate(' + Math.round(x + (w - item.width) / 2) + 'px,' +
        Math.round(y + (h - (item.target ? 32 : 16)) / 2) + 'px) rotate(' + angle + 'rad)';
      boxes.push({ left: x, right: x + w, top: y, bottom: y + h + (item.target ? 14 : 0) });
    };
    let count = 0;
    const small = innerWidth < 700;
    for (const pin of this.pins) {
      pin.el.hidden = true;
      if (!this.visible || c.walking || (c.map && (pin.target.building || pin.target.water)) || count >= (small ? 3 : 5)) continue;
      if ((target || c.map || c.view.dist < 190) && pin.target !== target) continue;
      const a = pin.spot, pos = this.project(a.x, a.z, a.y + a.top);
      if (!pos) continue;
      const x = pos[0] - pin.width / 2, y = pos[1] - 48;
      if (fits(x, y, pin.width, 32)) { place(pin, x, y, pin.width, 32); count++; }
    }
    for (const pin of this.cameras) {
      pin.el.hidden = true;
      if (target || (!c.map && !this.visible)) continue;
      const [x, z, lens] = pin.target.position, h = c.terrain.height(x, z) + lens + 1.25;
      const pos = this.project(x, z, h);
      if (!pos || !fits(pos[0] - pin.width / 2, pos[1] - 48, pin.width, 32)) continue;
      if (!c.map) {
        const distance = c.camera.position.distanceTo(point.set(x, h, z));
        if (distance > (c.walking ? 125 : 1100)) continue;
        const wall = this.town.pick(c.rayAt(...pos));
        if (wall?.t < distance - 1 && wall.index !== pin.perch) continue;
      }
      place(pin, pos[0] - pin.width / 2, pos[1] - 48, pin.width, 32);
    }
    let roads = 0;
    const shown = new Set();
    for (const street of this.streets) {
      street.el.hidden = true;
      if (!this.visible || c.map || c.walking || c.view.dist > 1700 || roads >= (small ? 1 : 3)) continue;
      if (shown.has(street.el.textContent)) continue;
      let best, score = Infinity;
      for (const [x, z, h, dx, dz] of street.samples) {
        const pos = this.project(x, z, h), end = this.project(x + dx / 3, z + dz / 3, h);
        if (!pos || !end) continue;
        const [a, b] = pos, angle = Math.atan((end[1] - b) / (end[0] - a));
        if (Math.abs(angle) > 1.28 || Math.hypot(end[0] - a, end[1] - b) < 19) continue;
        const w = street.width * Math.cos(angle) + 12, height = street.width * Math.abs(Math.sin(angle)) + 16;
        const dist = Math.hypot(a - innerWidth / 2, b - innerHeight / 2);
        if (dist < score && fits(a - w / 2, b - height / 2, w, height)) {
          score = dist;
          best = [a - w / 2, b - height / 2, w, height, angle];
        }
      }
      if (best) {
        place(street, ...best);
        shown.add(street.el.textContent);
        roads++;
      }
    }
  }
}
