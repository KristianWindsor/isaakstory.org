import * as THREE from 'three';
import { Figure, person, loft } from './figures.js';
import { LAYER, clamp, rgb } from './kit.js';
import { wallHeight } from './buildings.js';
import { $ } from './guide.js';
import { reachOf } from './scenes.js';
import { cameraFor } from './lens.js';
import { fill, introduce } from '../../history/links.js';

const radians = Math.PI / 180;

// Optical axis along +X. The dark cloth, bellows and brass lens identify
// the viewpoint. The operator and equipment are illustrative.
function fieldCamera(view) {
  const m = new Figure(), wood = rgb(0x96532d), leather = rgb(0x312622), brass = rgb(0xc38f49);
  const beam = (a, b, w, color) => m.beam(a, b, w, LAYER.paint, color);
  const box = (x, z, y, w, h, d, color) => m.prism([[x,z-d],[x+w,z-d],[x+w,z+d],[x,z+d]], y, y+h, LAYER.paint, color, { bottom: true });
  const ground = 5.23 - (view.position[2] - (view.stand || 0)); // the walk, roof or floor under the tripod
  person(m, -2.07, 0, 0, { hat: 1, focusing: true });
  for (let i = 0; i < m.n; i++) {
    const j = i * 4;
    if (m.col[j+3] === 255) m.col.set([65, 61, 59], j);
    const y = m.pos[i*3+1];
    m.pos[i*3] += Math.max(0, y - 3) * .21;
    if (ground > 0) m.pos[i*3+1] += ground * Math.max(0, 1 - y / 5);
  }
  if (view.boards !== undefined) {
    // Level planks above the slope, on posts that end in the roof. The roof
    // supplies the place, not the footing. Without a roof the posts reach the
    // ground, with a ladder up the back.
    const down = view.stand_on ? 9 : view.stand + .6;
    const turn = (view.boards - view.bearing) * radians, c = Math.cos(turn), s = Math.sin(turn);
    const at = (along, out) => [1.02 + along * c - out * s, along * s + out * c];
    for (const out of [-.55, .42, 1.39, 2.36]) {
      const end = .12 * Math.sin(out * 9);
      m.prism([at(-5.2 + end, out), at(1.7 + end, out), at(1.7 + end, out + .92), at(-5.2 + end, out + .92)], ground - .16, ground, LAYER.paint, rgb(out > 1 && out < 2 ? 0x8f7252 : 0x9a7b57), { bottom: true });
    }
    for (const along of [-4.6, -1.8, 1.1]) {
      const [x, z] = at(along, 3.1), [i, k] = at(along, -.4);
      beam([i, ground - .27, k], [x, ground - .27, z], .13, rgb(0x7b6046));
      for (const [u, v] of [[x, z], [i, k]]) beam([u, ground - .27, v], [u, ground - down, v], .19, rgb(0x7b6046));
    }
    if (!view.stand_on) {
      const rung = (out, up) => { const [x, z] = at(-5.3 - (1 - up) * 2.2, out); return [x, ground - down * (1 - up), z]; };
      for (const out of [.6, 2.1]) beam(rung(out, 0), rung(out, 1), .14, rgb(0x8f7252));
      for (let i = 1; i < 11; i++) beam(rung(.6, i / 11), rung(2.1, i / 11), .1, rgb(0x8f7252));
    }
  }
  if (ground < -.3) {
    // At the higher viewpoints the operator stands on a wooden box.
    box(-2.83, 0, ground, 1.58, -ground, 1.04, wood);
    for (const y of [ground, -.12]) box(-2.86, 0, y, 1.64, .12, 1.07, leather);
  }
  for (const [x, z] of [[1.5, 0], [-.74, -1.36], [-.74, 1.36]]) {
    beam([x, ground, z], [x * .24, 4.61, z * .24], .092, wood);
    for (const side of [-1, 1]) beam([x * .76, 1.42, z * .76], [x * .24 - z * .08 * side, 4.61, z * .24 + x * .08 * side], .057, wood);
  }
  const first = m.n;
  box(-.85, 0, 4.54, 1.42, .16, .56, wood);
  for (let i = 0; i < 7; i++) box(-.54 + .13 * i, 0, 4.78, .11, .98 - i*.03, .58 - i*.02, leather);
  for (const x of [-.76, .35]) box(x, 0, 4.67, .18, 1.18, .67, wood);
  loft(m, [[.53,5.23,0,.29],[.95,5.23,0,.22],[1,5.23,0,.26]], 14, LAYER.paint, brass);
  loft(m, [[1,5.23,0,.195],[1.02,5.23,0,.195]], 12, LAYER.paint, rgb(0x1e211f));
  // Pleated focusing cloth falls from the frame over the operator's head.
  const folds = [[-.69,5.92,.76],[-1.42,6.24,.68],[-2.06,6.08,.7],[-2.43,5.38,.79],[-2.54,4.58,.92]];
  const fabric = rgb(0x363239);
  const edge = ([x,y,w], k) => [x, y - .06 * (k % 2) - .075 * k*k, k * w / 4];
  for (let i = 1; i < folds.length; i++) for (let k = -4; k < 4; k++) {
    const a = folds[i-1], b = folds[i];
    const q = [edge(a,k), edge(b,k), edge(b,k+1), edge(a,k+1)];
    const uv = [[0,0], [0,.6], [.2,.6], [.2,0]];
    m.face(q, uv, LAYER.paint, fabric);
    m.face(q.reverse(), uv, LAYER.paint, fabric);
  }
  for (const x of [-.68, .42]) for (const s of [-1, 1]) {
    box(x, s * .68, 4.72, .11, .14, .025, brass);
    box(x, s * .68, 5.66, .11, .14, .025, brass);
  }
  // Hinge the camera at the lens, then put that lens at the origin.
  const c = Math.cos(view.pitch * radians), s = Math.sin(view.pitch * radians);
  for (let i = first; i < m.n; i++) {
    const x = m.pos[i*3] - 1.02, y = m.pos[i*3+1] - 5.23;
    m.pos[i*3] = 1.02 + c*x - s*y;
    m.pos[i*3+1] = 5.23 + s*x + c*y;
    const nx = m.nor[i*4], ny = m.nor[i*4+1];
    m.nor[i*4] = c*nx - s*ny;
    m.nor[i*4+1] = s*nx + c*ny;
  }
  return m.geometry().translate(-1.02, -ground, 0);
}

export function addPhotographers(life, views) {
  const group = new THREE.Group();
  for (const view of views) {
    const v = cameraFor(view, life.survey.year);
    const [x, z] = v.position;
    const model = new THREE.Mesh(fieldCamera(v), life.plain);
    model.position.set(x, life.h(x, z) + (v.stand || 0), z);
    model.rotation.y = Math.PI / 2 - v.bearing * radians;
    model.receiveShadow = true;
    model.castShadow = true;
    model.userData = { view, hits: [new THREE.Box3().setFromObject(model, true).expandByScalar(.28)], far: reachOf(v), perch: life.survey.buildings.findIndex(b => b.id === v.stand_on) };
    if (!v.inside && !v.elevated && !v.stand_on) {
      const dx = Math.sin(v.bearing * radians), dz = -Math.cos(v.bearing * radians);
      if (v.boards === undefined) life.fixtures.push({ person: true, mesh: model, x: x - dx * 3, z: z - dz * 3, dx, dz, half: .7, width: .7, lift: v.stand || 0 });
      else { // the platform under the photographer: its planks and posts, and then its operator
        const a = Math.sin(v.boards * radians), b = -Math.cos(v.boards * radians), top = v.stand;
        life.fixtures.push({ mesh: model, x: x + dx * 1.02 - a * 1.75 - b * 1.37, z: z + dz * 1.02 - b * 1.75 + a * 1.37, dx: a, dz: b,
          half: 3.45, width: 1.92, tall: top + 5.9, mass: .3, boxes: [[0, top / 2, 0, 6.9, top, 3.84], [-2.27, top + 2.95, -1.37, 1.4, 5.9, 1.4]] });
      }
    }
    group.add(model);
  }
  life.photographers = group;
  life.add(group);
}

// The photographer and everyone posing open the same picture. Give the tripod
// a slightly larger hit area than its thin legs. Someone behind a wall must
// never steal that building's click. The building they stand on is no obstacle
// from within its outline, or from anywhere that sees over its eaves.
export function pickPhoto(life, town, ray) {
  const hit = new THREE.Vector3();
  let match, feet, best = Infinity;
  for (const { visible, userData } of [...life.photographers.children, ...life.staged.children]) {
    if (!visible) continue;
    for (const box of userData.hits) { // where they are just now
      if (!ray.intersectBox(box, hit)) continue;
      const d = ray.origin.distanceTo(hit);
      if (d < best && d < userData.far) { best = d; match = userData; feet = box.min.y; }
    }
  }
  if (!match) return;
  const wall = town.pick(ray);
  if (!wall || wall.t > best) return match.view;
  if (wall.index !== match.perch) return;
  const b = town.survey.buildings[wall.index];
  const eaves = b.spot.y + (wall.part === b.parts[0] && b.eaves || wallHeight(b, wall.part));
  if (!wall.t || Math.min(feet, ray.at(wall.t, hit).y) > eaves - 1) return match.view;
}

/**
 * The photograph over the town. Open one with `open(view)` and leave with
 * `close()`, or `close('walk')` to carry on from beside the tripod. The dialog
 * is on screen exactly while a photograph is, and fires `close` afterwards.
 */
export class Album {
  constructor({ views, sources, controls, finder, present, left }) {
    Object.assign(this, { views, sources, controls, finder, present, left });
    this.dialog = $('album');
    this.sequence = 0;
    this.split = 100;
    for (const v of views) $('views').add(new Option(v.title, v.id));
    $('views').onchange = e => this.open(views.find(v => v.id === e.target.value));
    $('next-photo').onclick = () => this.turn(1);
    $('previous-photo').onclick = () => this.turn(-1);
    $('exit-photo').onclick = () => this.close();
    $('go-photo').onclick = () => this.close('walk');
    $('about-photo').onclick = () => this.about($('photo-info').hidden);
    this.dialog.onclose = () => { if (!this.dialog.open) this.leave(); };
    $('mix').oninput = () => this.mix(+$('mix').value);
    $('show-photo').onclick = () => this.mix(100, true);
    $('split').onclick = () => this.mix(50, true);
    $('show-model').onclick = () => this.mix(0, true);
    this.keyboard();
    this.pointer();
    new ResizeObserver(() => finder.fit()).observe(finder.area);
  }

  close(how = '') {
    if (!this.dialog.open) return;
    this.dialog.close(how);
    this.leave();
  }

  /** Tidy up once. The dialog's own `close` event comes a moment later, perhaps with another photograph open. */
  leave() {
    if (!this.here) return;
    this.here = false;
    const { opener } = this, how = this.dialog.returnValue;
    this.sequence++;
    this.peek(false);
    this.mark();
    this.left(how);
    (how !== 'walk' && opener?.isConnected && opener !== document.body && !opener.hidden ? opener : $('view')).focus({ preventScroll: true });
  }

  turn(delta) {
    const n = this.views.length;
    this.open(this.views[(this.views.indexOf(this.view) + delta + n) % n]);
  }

  about(open) {
    $('photo-info').hidden = !open;
    $('about-photo').setAttribute('aria-expanded', open);
    if (open) $('photo-info').scrollTop = 0;
  }

  /** Show the photograph up to a percentage of its width, and the town past it. */
  mix(percent, slide = false) {
    percent = Math.round(clamp(percent, 0, 100));
    this.split = percent;
    $('plate').classList.toggle('slide', slide);
    $('plate').classList.toggle('bare', !percent);
    $('plate').style.setProperty('--split', percent + '%');
    $('mix').value = percent;
    $('mix').setAttribute('aria-valuetext', percent + (this.view?.plan ? '% plan' : '% photograph'));
    $('plate-tip').hidden = true;
    for (const [key, value] of [['show-photo', 100], ['split', 50], ['show-model', 0]]) {
      $(key).setAttribute('aria-pressed', key === 'split' ? percent > 0 && percent < 100 : value === percent);
    }
  }

  /**
   * Ring part of the photograph, or clear the ring. The place is [left, top,
   * width, height] in fractions of the whole scan. A `loupe`, [left, top,
   * width], enlarges it over a clear part of the picture.
   */
  mark(ring, loupe) {
    for (const el of $('plate').querySelectorAll('.ring')) el.remove();
    if (!ring) return;
    const [x, y, w, h] = this.view.print || [0, 0, 1, 1], percent = n => n * 100 + '%';
    const add = ([left, top, width, height], style) => {
      const el = document.createElement('div');
      el.className = style;
      Object.assign(el.style, { left: percent((left - x) / w), top: percent((top - y) / h), width: percent(width / w), height: percent(height / h) });
      $('plate').append(el);
      return el;
    };
    add(ring, 'ring');
    if (!loupe) return;
    const [left, top, width, height] = ring, img = document.createElement('img');
    img.src = this.view.src;
    img.alt = '';
    Object.assign(img.style, { width: percent(1 / width), height: percent(1 / height), left: percent(-left / width), top: percent(-top / height) });
    add([...loupe, loupe[2] * height / width], 'ring loupe').append(img);
  }

  /** How much of the print shows the photograph just now, from the left, in percent. */
  get showing() {
    return $('plate').classList.contains('peek') ? 100 - 100 * Math.round(this.split / 100) : this.split;
  }

  /** While held, show whichever of the photograph and the town is hidden. */
  peek(on) {
    clearTimeout(this.holding);
    if (on && !this.ready) return;
    $('plate').classList.toggle('peek', on);
    if (on) $('plate-tip').hidden = true;
  }

  keyboard() {
    const steps = { arrowleft: -5, arrowright: 5 };
    this.dialog.addEventListener('keydown', e => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const key = e.key.toLowerCase();
      if (key === 'escape') {
        e.preventDefault();
        if ($('photo-info').hidden) this.close();
        else {
          this.about(false);
          $('about-photo').focus();
        }
      } else if (e.target.closest('select, #photo-info')) return;
      else if (steps[key] && e.target !== $('mix')) {
        e.preventDefault();
        if (this.ready) this.mix(this.split + steps[key]);
      } else if (key === ' ' && !e.target.closest('button, a')) {
        e.preventDefault();
        if (!e.repeat) this.peek(true);
      } else if (this.finder.renderer && (/^[wasdqe]$/.test(key) || /^arrow(up|down)$/.test(key) && e.target !== $('mix'))) {
        // The same keys that walk the streets step away from the tripod. One
        // still held from walking up to the photographer does not.
        e.preventDefault();
        if (e.repeat) return;
        this.close('walk');
        this.controls.keys.add(key);
      }
    });
    addEventListener('keyup', e => { if (e.key === ' ') this.peek(false); });
    addEventListener('blur', () => this.peek(false));
  }

  pointer() {
    const plate = $('plate'), { dialog } = this;
    let press;
    const at = e => (e.clientX - plate.getBoundingClientRect().left) / plate.clientWidth * 100;
    plate.onpointerdown = e => {
      if (!this.ready || press || e.button) return;
      press = { id: e.pointerId, x: e.clientX };
      plate.setPointerCapture(e.pointerId);
      if (this.split > 0 && this.split < 100) {
        press.sliding = true;
        this.mix(at(e), true);
      } else this.holding = setTimeout(() => { press.held = true; this.peek(true); }, 170);
    };
    plate.onpointermove = e => {
      if (e.pointerId !== press?.id || press.held) return;
      if (!press.sliding && Math.abs(e.clientX - press.x) < 6) return;
      clearTimeout(this.holding);
      this.mix(at(e), !press.sliding);
      press.sliding = true;
    };
    plate.onpointerup = plate.onpointercancel = plate.onlostpointercapture = e => {
      if (e.pointerId !== press?.id) return;
      press = null;
      this.peek(false);
    };
    plate.oncontextmenu = e => e.preventDefault();
    // The tap that opened a photograph can still click whatever has appeared under the finger.
    let pressed;
    dialog.addEventListener('pointerdown', () => { pressed = this.opened; }, true);
    dialog.addEventListener('click', e => {
      if (!e.detail || pressed === this.opened || performance.now() - this.opened > 500) return;
      e.preventDefault();
      e.stopPropagation();
    }, true);
    // Drag the town beside the photograph to step away and look around, or tap
    // it to step away. A double-click on the photographer is no such tap.
    let away;
    const around = e => e.target === dialog || e.target === this.finder.area;
    dialog.onpointerdown = e => { if (around(e) && !e.button) away = { id: e.pointerId, x: e.clientX, y: e.clientY, tap: this.ready }; };
    dialog.onpointermove = e => {
      if (e.pointerId !== away?.id || Math.hypot(e.clientX - away.x, e.clientY - away.y) < 8) return;
      away = null;
      if (!this.finder.renderer) return;
      this.close('walk');
      this.controls.down(e);
      this.controls.touches.get(e.pointerId).moved = 99; // already a drag, never a tap
    };
    dialog.onpointercancel = () => { away = null; };
    dialog.onpointerup = e => {
      const tapped = e.pointerId === away?.id && away.tap && around(e);
      away = null;
      if (tapped) this.close('walk');
    };
  }

  /** Show a photograph, in the survey of `year` if it belongs there. */
  async open(view, year) {
    if (!this.dialog.open) this.leave(); // closed by other means just now
    const token = ++this.sequence, { finder, dialog } = this;
    const current = () => token === this.sequence && dialog.open;
    const img = $('original'), plate = $('plate'), status = $('plate-status'), source = this.sources[view.source];
    this.controls.keys.clear();
    this.controls.stop();
    if (finder.view) finder.hold(); // the last photograph stays until the next view is ready
    this.print?.close();
    this.print = null;
    this.view = view;
    this.ready = false;
    this.peek(false);
    this.mark();
    plate.hidden = true;
    plate.classList.remove('developed');
    $('comparison').inert = true;
    // A plan looks down from above. Start on the street and let the visitor pull the plan across it.
    const kind = view.plan ? 'plan' : 'photograph';
    $('show-photo').textContent = view.plan ? 'Plan' : 'Photo';
    $('about-photo').textContent = 'About this ' + kind;
    $('photo-info').setAttribute('aria-label', 'About this ' + kind);
    $('full-size').textContent = 'Full ' + kind + ' ↗';
    $('mix').setAttribute('aria-label', 'Amount of historical ' + kind + ' shown');
    this.mix(view.plan && finder.renderer ? 0 : 100);
    dialog.returnValue = '';
    if (!dialog.open) {
      this.opener = document.activeElement;
      this.opened = performance.now();
      this.here = true;
      this.about(false);
      dialog.show();
      dialog.focus({ preventScroll: true });
    }
    $('views').value = view.id;
    $('photo-title').textContent = view.title;
    $('plate-count').textContent = (this.views.indexOf(view) + 1) + ' of ' + this.views.length;
    // Keep the stop open when a reader follows either link in the photograph notes.
    const tab = !$('tour').hidden;
    fill($('photo-caption'), view.text, { tab });
    introduce($('photo-article'), [view.place, ...view.years.map(y => y + '/' + view.building)], { tab });
    $('credit').textContent = view.credit;
    $('credit').href = source.url || 'https://github.com/KristianWindsor/isaakstory.org/blob/main/' + source.repo;
    $('full-size').href = img.src = view.src;
    img.alt = view.alt;
    const bearing = ['north','northeast','east','southeast','south','southwest','west','northwest'][Math.round(view.bearing / 45) % 8];
    $('position').textContent = view.match + ' · Looking ' + bearing + ' · Estimated viewpoint';
    $('photo-date').textContent = view.date;
    $('go-photo').textContent = view.inside ? 'Step outside' : view.elevated ? 'Find the photographer' : 'Walk from here';
    $('photo-info').scrollTop = 0;
    status.textContent = '';
    const [x, y, w, h] = view.print || [0, 0, 1, 1];
    Object.assign(img.style, { width: 100 / w + '%', height: 100 / h + '%', left: -100 * x / w + '%', top: -100 * y / h + '%' });
    const loaded = img.decode().then(() => true, () => false);
    try {
      year = await this.present(view, year);
      if (!current()) return;
      const model = !!finder.renderer;
      $('photo-date').textContent = view.date + (model ? ' · ' + year + ' model · Estimated viewpoint' : '');
      $('comparison').hidden = $('go-photo').hidden = $('mix').hidden = $('divider').hidden = !model;
      if (!await finder.look(view) || !current()) return;
      plate.hidden = false;
      const slow = setTimeout(() => { if (current()) status.textContent = 'Opening ' + kind + '…'; }, 350);
      const good = await loaded;
      clearTimeout(slow);
      if (!current()) return;
      if (!good) {
        status.textContent = 'The ' + kind + ' could not load. Try About this ' + kind + ' for the full scan, or choose another.';
        return;
      }
      status.textContent = '';
      plate.offsetWidth; // start the fade from an empty frame
      plate.classList.add('developed');
      $('comparison').inert = false;
      this.ready = true;
      if (model) this.copy(view, token);
      if (model && !view.plan && !this.taught) setTimeout(() => {
        if (!current() || !this.ready || this.split !== 100) return;
        this.taught = true;
        $('plate-tip').hidden = false;
        setTimeout(() => { $('plate-tip').hidden = true; }, 6000);
      }, 1900);
    } catch (error) {
      console.error(error);
      if (!current()) return;
      finder.release();
      status.textContent = 'This view could not load. Choose it again to retry, or choose another view.';
    }
  }

  /** Decode a small copy of the print for dissolves. Drawing a scan of 20 megapixels would hold up the move. */
  async copy({ src, size: [width, height], print: [x, y, w, h] = [0, 0, 1, 1] }, token) {
    try {
      const blob = await (await fetch(src, { cache: 'force-cache' })).blob(), across = Math.min(1600, Math.round(width * w));
      const print = await createImageBitmap(blob, x * width, y * height, w * width, h * height,
        { resizeWidth: across, resizeHeight: Math.round(across * h * height / (w * width)), resizeQuality: 'high' });
      if (token === this.sequence) this.print = print;
      else print.close();
    } catch {
      // Without a copy the photograph gives way to the town at once.
    }
  }

  /** Paint the photograph into a frame of the town, as it shows on the screen. */
  overlay(g, scale, rect) {
    const { print } = this, peeking = $('plate').classList.contains('peek'), part = this.showing / 100;
    if (!print || !part || $('plate').hidden) return;
    g.save();
    g.globalAlpha = peeking ? 1 : +getComputedStyle($('exposure')).opacity;
    g.drawImage(print, 0, 0, print.width * part, print.height, rect.left * scale, rect.top * scale, rect.width * part * scale, rect.height * scale);
    g.restore();
  }
}
