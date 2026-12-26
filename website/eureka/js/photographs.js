import * as THREE from 'three';
import { Figure, person, loft } from './figures.js';
import { LAYER, rgb } from './kit.js';
import { wallHeight } from './buildings.js';
import { $ } from './guide.js';
import { reachOf } from './scenes.js';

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
    // Level planks along the slope, propped on the side away from the ridge.
    // The roof supplies the place, not the footing.
    const turn = (view.boards - view.bearing) * radians, c = Math.cos(turn), s = Math.sin(turn);
    const at = (along, out) => [1.02 + along * c - out * s, along * s + out * c];
    for (const out of [-.55, .42, 1.39, 2.36]) {
      const end = .12 * Math.sin(out * 9);
      m.prism([at(-5.2 + end, out), at(1.7 + end, out), at(1.7 + end, out + .92), at(-5.2 + end, out + .92)], ground - .16, ground, LAYER.paint, rgb(out > 1 && out < 2 ? 0x8f7252 : 0x9a7b57), { bottom: true });
    }
    for (const along of [-4.6, -1.8, 1.1]) {
      const [x, z] = at(along, 3.1), [i, k] = at(along, -.4);
      beam([i, ground - .27, k], [x, ground - .27, z], .13, rgb(0x7b6046));
      beam([x, ground - .27, z], [x, ground - 2.5, z], .13, rgb(0x7b6046));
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
  for (const v of views) {
    const [x, z] = v.position;
    const model = new THREE.Mesh(fieldCamera(v), life.plain);
    model.position.set(x, life.h(x, z) + (v.stand || 0), z);
    model.rotation.y = Math.PI / 2 - v.bearing * radians;
    model.receiveShadow = true;
    model.castShadow = true;
    model.userData = { view: v, hits: [new THREE.Box3().setFromObject(model, true).expandByScalar(.28)], far: reachOf(v), perch: life.survey.buildings.findIndex(b => b.id === v.stand_on) };
    if (!v.inside && !v.elevated && !v.stand_on) {
      const dx = Math.sin(v.bearing * radians), dz = -Math.cos(v.bearing * radians);
      life.fixtures.push({ person: true, mesh: model, x: x - dx * 3, z: z - dz * 3, dx, dz, half: .7, width: .7, lift: v.stand || 0 });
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
    for (const box of userData.hits) {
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

export class Album {
  constructor({ views, sources, controls, present, render, visit, restore }) {
    Object.assign(this, { views, sources, controls, present, render, visit, restore });
    this.dialog = $('album');
    this.sequence = 0;
    for (const v of views) $('views').add(new Option(v.title, v.id));
    $('views').onchange = e => this.open(views.find(v => v.id === e.target.value));
    $('next-photo').onclick = () => this.turn(1);
    $('previous-photo').onclick = () => this.turn(-1);
    $('exit-photo').onclick = () => this.dialog.close();
    $('go-photo').onclick = () => this.dialog.close('visit');
    this.dialog.onclose = () => {
      this.sequence++;
      restore();
      if (this.dialog.returnValue === 'visit') visit(this.view);
    };
    this.dialog.addEventListener('keydown', e => {
      if (e.target.matches('input,select')) return;
      if (e.key === 'ArrowRight' || e.key === 'ArrowLeft') this.turn(e.key === 'ArrowRight' ? 1 : -1);
    });
    $('mix').oninput = () => this.mix(+$('mix').value);
    $('show-photo').onclick = () => this.mix(100);
    $('split').onclick = () => this.mix(50);
    $('show-model').onclick = () => this.mix(0);
    new ResizeObserver(() => this.fit()).observe(this.dialog.querySelector('.plate-area'));
  }

  turn(delta) {
    const n = this.views.length;
    this.open(this.views[(this.views.indexOf(this.view) + delta + n) % n]);
  }

  fit() {
    if (!this.dialog.open || !this.ratio) return;
    const plate = $('plate'), area = plate.parentElement;
    const width = Math.min(area.clientWidth, area.clientHeight * this.ratio);
    plate.style.width = width + 'px';
    plate.style.height = width / this.ratio + 'px';
  }

  mix(percent) {
    $('plate').style.setProperty('--split', percent + '%');
    $('mix').value = percent;
    $('mix').setAttribute('aria-valuetext', percent + '% photograph');
    $('divider').hidden = percent === 0 || percent === 100;
    for (const [key, value] of [['show-photo', 100], ['split', 50], ['show-model', 0]]) {
      $(key).setAttribute('aria-pressed', key === 'split' ? percent > 0 && percent < 100 : value === percent);
    }
  }

  async open(view) {
    const token = ++this.sequence;
    this.view = view;
    const img = $('original'), status = $('plate-status'), source = this.sources[view.source];
    this.controls.keys.clear();
    this.controls.stop();
    this.dialog.returnValue = '';
    if (!this.dialog.open) this.dialog.showModal();
    $('views').value = view.id;
    $('photo-title').textContent = view.title;
    $('plate-count').textContent = 'Photograph ' + (this.views.indexOf(view) + 1) + ' of ' + this.views.length;
    $('photo-caption').textContent = view.text;
    $('credit').textContent = view.credit;
    $('credit').href = source.url || 'https://github.com/KristianWindsor/isaakstory.org/blob/main/' + source.repo;
    $('full-size').href = img.src = view.src;
    img.alt = view.alt;
    $('plate').hidden = $('comparison').hidden = $('go-photo').hidden = true;
    $('photo-date').textContent = view.date;
    $('position').textContent = view.match;
    this.dialog.querySelector('.album-body').scrollTop = 0;
    status.textContent = 'Opening photograph…';
    try {
      const [year] = await Promise.all([this.present(view), img.decode()]);
      if (token !== this.sequence || !this.dialog.open) return;
      const [x, y, w, h] = view.print || [0, 0, 1, 1];
      const width = img.naturalWidth, height = img.naturalHeight;
      this.ratio = width * w / (height * h);
      this.dialog.style.setProperty('--ratio', this.ratio);
      Object.assign(img.style, { width: 100 / w + '%', height: 100 / h + '%', left: -100 * x / w + '%', top: -100 * y / h + '%' });
      $('plate').hidden = false;
      this.fit();
      const bearing = ['north','northeast','east','southeast','south','southwest','west','northwest'][Math.round(view.bearing / 45) % 8];
      $('position').textContent = view.match + ' · Looking ' + bearing + ' · Estimated viewpoint';
      const model = this.render(view, width, height);
      $('photo-date').textContent = view.date + (model ? ' · ' + year + ' model' : '');
      $('comparison').hidden = $('mix').hidden = $('go-photo').hidden = !model;
      $('go-photo').textContent = view.inside ? 'Explore this area' : view.elevated ? 'Find the photographer' : 'Walk to the photographer';
      this.mix(model ? 50 : 100);
      status.textContent = '';
    } catch {
      if (token === this.sequence) status.textContent = 'This comparison could not load. Try the full photograph or choose another view.';
    }
  }
}

// Render from a separate camera so changing photographs never moves the
// visitor. Optical shift accounts for the position of the print on a mount.
export function photograph(renderer, scene, life, sun, view, width, height) {
  if (!renderer) return false;
  const [x, z, above] = view.position, [u, v, w, h] = view.print || [0, 0, 1, 1];
  const camera = new THREE.PerspectiveCamera(view.fov, width / height, view.near ?? .15, 90000);
  camera.position.set(x, life.h(x, z) + above, z);
  camera.rotation.set(view.pitch * radians, -view.bearing * radians, (view.roll || 0) * radians, 'YXZ');
  camera.setViewOffset(width, height, width * (u + .5 - (view.center ?? .5)), height * (v + .5 - view.shift), width * w, height * h);
  const plate = $('reconstruction'), size = renderer.getSize(new THREE.Vector2());
  const exposure = renderer.toneMappingExposure;
  const scale = Math.min(1.8, 1900 / Math.max(width * w, height * h));
  plate.width = Math.round(width * w * scale);
  plate.height = Math.round(height * h * scale);
  // Show this picture's group, even when the visitor is too high up to see it.
  // Leave out the photographers, passing traffic and other pictures' groups.
  const before = new Map(), show = (q, on) => { before.set(q, q.visible); q.visible = on; };
  show(life.photographers, false);
  show(life.moving, false);
  for (const q of life.people) show(q, true);
  for (const q of life.staged.children) show(q, q.userData.view.id === view.id && !life.site.displaced.has(q.userData.perch));
  try {
    if (view.inside) renderer.toneMappingExposure = exposure * 2.25;
    sun.follow(x, z, 500);
    sun.shadow.needsUpdate = true;
    const ratio = renderer.getPixelRatio();
    renderer.setSize(plate.width / ratio, plate.height / ratio, false);
    renderer.render(scene, camera);
    plate.getContext('2d').drawImage(renderer.domElement, 0, 0, plate.width, plate.height);
    return true;
  } finally {
    renderer.toneMappingExposure = exposure;
    renderer.setSize(size.x, size.y, false);
    for (const [q, on] of before) q.visible = on;
    sun.shadow.needsUpdate = true;
  }
}
