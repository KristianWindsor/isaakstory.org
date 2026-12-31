import * as THREE from 'three';
import { Terrain, Ground, paintMasks } from './ground.js';
import { skins, noiseTexture, air, TownMaterial, stateTexture } from './materials.js';
import { Sky } from './sky.js';
import { Sun } from './light.js';
import { Bounce } from './bounce.js';
import { Grass } from './grass.js';
import { leafSheet } from './foliage.js';
import { Darkroom } from './darkroom.js';
import { Town } from './town.js';
import { Site } from './buildings.js';
import { comparison } from './continuity.js';
import { centroid, clamp, lerp } from './kit.js';
import { Season } from './season.js';
import { Controls, startView } from './controls.js';
import { datedScenes } from './scenes.js';
import { Life } from './life.js';
import { $, Guide, dimensions, covered } from './guide.js';
import { Atlas } from './atlas.js';
import { Markers } from './markers.js';
import { Riding } from './riding.js';
import { Others } from './others.js';
import { Album, addPhotographers, pickPhoto } from './photographs.js';
import { Viewfinder, usualLens } from './viewfinder.js';
import { Tour } from './tour.js';
import { readAddress } from './address.js';
import { cemetery, directions } from './cemetery-plan.js';
import { rides } from './traffic.js';

async function load(name) {
  const r = await fetch(import.meta.resolve('/eureka/data/' + name + '.json'));
  if (!r.ok) throw new Error('Could not load ' + name + '.json (' + r.status + ')');
  return r.json();
}
const small = matchMedia('(max-width: 800px), (pointer: coarse)').matches;
let hintTimer;
function hint(text, duration = 5000) {
  clearTimeout(hintTimer);
  $('hint').textContent = text;
  $('hint').hidden = false;
  hintTimer = setTimeout(() => { $('hint').hidden = true; }, duration);
}

async function start() {
  // The pictures of the walls and the ground take longest to arrive. Ask for them first, and build the town meanwhile.
  const canvas = $('view'), drawable = canvas.getContext('webgl2', { antialias: false, powerPreference: 'high-performance' });
  const surface = (name, rows, strength) => drawable && skins('/eureka/textures/' + name + (small ? '-small' : ''), 4, rows, small ? 256 : 512, small ? 4 : 8, strength);
  const walls = surface('walls', 4, 2.2), soil = surface('ground', 2, 1.25);
  const [index, townData, terrainData, looks, continuity, { places }, { sources }, { views }, { scenes }, stops] = await Promise.all(
    ['surveys', 'town', 'terrain', 'looks', 'continuity', 'places', 'sources', 'views', 'scenes', 'tour'].map(load));
  townData.looks = looks.buildings;
  townData.continuity = continuity.buildings;
  townData.scenes = datedScenes(scenes, views);
  const atlas = new Atlas($('atlas'));
  const camera = new THREE.PerspectiveCamera(45, 1, 1, 90000);
  const terrain = new Terrain(terrainData), controls = new Controls(camera, canvas, terrain);
  const address = readAddress(location.hash);
  controls.view = startView(address.id ? null : +address.year || index.start);
  controls.goal = { ...controls.view };
  const scene = new THREE.Scene();
  let renderer, darkroom, ground, grass, season, sun, bounce, transition, shown, target, hover, came;
  let request = 0, links = 0;
  let evening = false; // whether the visitor has let the sun go down
  const moment = year => evening ? year + ' evening' : year;

  const guide = new Guide({ places, sources, controls, townData, select, go, walk, map, chooseYear, close, clearSelection, churchRide });
  const markers = new Markers(guide);
  const riding = new Riding(controls, townData.streets, () => { sun.shadow.needsUpdate = true; });
  const others = new Others(() => { sun.shadow.needsUpdate = true; }, (...news) => riding.notice(...news));
  const finder = new Viewfinder({
    scene, camera, controls, terrain, crossings: stops.crossings, punctual: (photo, seconds) => shown?.life.punctual?.(photo, seconds) ?? true, atlas: $('atlas'), still: $('still'), area: $('plate-area'), plate: $('plate'),
    overlay: (...frame) => album.overlay(...frame),
    returned: usual,
  });
  const album = new Album({
    views, sources, controls, finder,
    // Bring in a survey the photograph belongs to: the one asked for, or the present one, if it does.
    async present(view, asked) {
      $('experience').inert = true; // first, so that closing a panel can't take the focus back
      riding.leave();
      controls.stop();
      riding.stopFollowing();
      close();
      clearHover();
      $('hint').hidden = true;
      came ??= shown.year; // the survey to compare with on leaving
      links++; // a place link still loading has been overtaken
      const year = [asked, shown.year].find(y => view.years.includes(y)) || view.years[0];
      // The photographers worked by day.
      if (evening && year === shown.year) {
        finder.hold();
        sunset(false, true);
      }
      try {
        // Dissolve from the old town to the new one, however long it takes to build.
        await show(year, () => {
          dusk(false);
          finder.hold();
        });
      } catch (error) {
        mark(shown.year);
        $('status').hidden = true;
        throw error;
      }
      if (album.dialog.open && album.view === view && shown.year === year) {
        history.replaceState(null, '', location.pathname + location.search + '#' + year + '/photo/' + view.id);
      }
      return year;
    },
    // Stand beside the tripod after walking away, or return to the place from
    // before. Until the next photograph is ready, the last one's tripod counts.
    left(how) {
      const { view } = finder, walked = view && how === 'walk', moved = shown.year !== came;
      request++; // Cancel a pending survey if the visitor closed the album during loading.
      mark(shown.year);
      $('status').hidden = true;
      $('experience').inert = false;
      if (walked) {
        finder.hold();
        if (controls.map) map(false);
        if (view.inside || view.elevated) approach(view);
        else finder.beside(view, shown.life);
      }
      finder.leave();
      permalink();
      came = null;
      if (moved) hint('You’re now in ' + guide.info.label + '. The photograph belongs with this survey.');
      else if (walked) hint(view.inside ? 'You’re outside the front of the store.' : view.elevated ? 'The photographer is up on the roof. Tap to look again.'
        : 'You’re beside the photographer. Tap the ground or use the arrows to walk.');
    },
  });
  // Arrive near a photographer, as if by the street, for a visitor with no place in town yet.
  function approach(view) {
    const scene = townData.scenes.find(s => s.view === view.id && s.years.includes(shown.year));
    finder.behind(view, { compact: compact(), people: scene?.people });
  }
  guide.album = album;
  $('photos').onclick = () => {
    const preferred = target?.place?.id || 'store';
    // A year without photographs of its own opens one from another year.
    const choice = guide.photos.length ? guide.photos : views;
    album.open(choice.find(v => v.place === preferred) || choice[0]);
  };

  const compact = () => innerWidth <= 700 && !(innerHeight <= 600 && innerWidth > innerHeight);

  // Keep the subject centred in the visible part of the view, including on phones.
  const aside = { x: 0, y: 0 };
  function frame() {
    const box = $($('tour').hidden ? 'panel' : 'tour').getBoundingClientRect();
    aside.x = box.width && !compact() ? Math.round(box.right / 2) : 0;
    aside.y = box.height && compact() ? Math.round((box.top + 65 - innerHeight) / 2) : 0;
    // The close views aim just above grade. Leave room above them for the
    // roof and the tour invitation when the card occupies the lower screen.
    if (compact() && box.height && $('tour').hidden && target?.building?.spot?.view && !controls.map) {
      aside.y += Math.round(Math.max(0, box.top - 65) * .24);
    }
  }
  // The view slides over when a card comes or goes.
  function slide(ease) {
    const step = (a, b) => Math.abs(b - a) < .5 ? b : lerp(a, b, ease);
    controls.offsetX = step(controls.offsetX, aside.x);
    controls.offsetY = step(controls.offsetY, aside.y);
    if (!finder.active) camera.setViewOffset(innerWidth, innerHeight, -controls.offsetX, -controls.offsetY, innerWidth, innerHeight);
    markers.last = '';
  }
  function usual() {
    camera.fov = usualLens();
    slide(0);
  }
  function resize() {
    renderer?.setSize(innerWidth, innerHeight, false);
    frame();
    slide(1);
    usual();
    finder.resize();
  }
  addEventListener('resize', resize);
  const cards = new ResizeObserver(() => {
    document.body.style.setProperty('--tour', $('tour').offsetHeight + 'px'); // room for it below a photograph on a phone
    frame();
  });
  cards.observe($('panel'));
  cards.observe($('tour'));

  // Share a survey and a place or building, never a visitor's free-text search.
  function permalink() {
    const id = target?.place?.id || target?.building?.id;
    const hash = id ? '#' + shown.year + '/' + id : shown.year === index.start ? '' : '#' + shown.year;
    if (location.hash !== hash) history.replaceState(null, '', location.pathname + location.search + hash);
  }
  async function visitLink() {
    const link = ++links;
    riding.leave();
    const { year, id, photo } = readAddress(location.hash);
    const view = id === 'photo' && views.find(v => v.id === photo);
    if (view) {
      if (!shown) {
        // Start near the photographer and step up to the lens from there.
        await show(view.years.includes(+year) ? +year : view.years[0]);
        if (renderer) {
          approach(view);
          controls.update(0);
        }
      }
      album.open(view, +year); // The town keeps going while the photograph loads.
      return;
    }
    album.close();
    close();
    await show(index.surveys.some(s => s.year === +year) ? +year : index.start);
    if (link !== links) return; // another link came first
    const building = guide.survey.buildings.find(b => b.id === id);
    const match = guide.list.find(t => t.place.id === id) || building && guide.forBuilding(building);
    if (match) select(match, true);
  }

  function highlight(which, next) {
    const before = which === 'hover' ? hover : target;
    if (before === next) return;
    if (which === 'hover') hover = next;
    else target = next;
    if (!renderer || !shown) return;
    for (const t of [before, next]) {
      if (!t?.building) continue;
      const i = shown.town.survey.buildings.indexOf(t.building);
      if (i !== -1) shown.town.set(i, 'glow', t === target ? .54 : t === hover ? .85 : 0);
    }
  }
  function clearHover() {
    highlight('hover', null);
    canvas.classList.remove('point');
    $('tooltip').hidden = true;
  }
  function clearSelection() {
    clearHover();
    if (target) {
      highlight('target', null);
      markers.build(null);
      permalink();
    }
  }
  function close() {
    if (guide.page) guide.open(null);
  }
  function map(enabled) {
    if (!renderer && !enabled) return;
    clearHover();
    controls.setMap(enabled);
    $('atlas').hidden = !enabled;
    $('coverage').hidden = enabled || !!shown?.modern;
    $('map-note').hidden = !enabled;
    $('map').setAttribute('aria-pressed', enabled);
    $('map').querySelector('span').textContent = enabled ? '3D' : 'Map';
    $('north').hidden = enabled;
    $('sunset').hidden = enabled;
    $('walk').hidden = enabled;
    $('hint').hidden = true;
    if (enabled) atlas.load(guide.survey);
    $('labels').hidden = enabled;
    if (target && guide.page === 'place') {
      guide.show(target);
      go(target);
    }
    markers.last = '';
  }
  function go(t) {
    const { x, z, top, view } = t.spot;
    const size = t.building ? Math.max(...dimensions(t.building._main || t.building.parts[0]), top) : 110;
    const yaw = t.spot.yaw ?? { s: .48, w: -1.4, n: Math.PI - .45, e: 1.16 }[t.building?.faces] ?? -.84;
    const factor = compact() ? 1.55 : 1;
    if (view && !controls.map) { const { stand, mapSize, ...from } = view; controls.fly({ ...from, dist: from.dist * factor }, 1.1); return; }
    const dist = controls.map ? (view?.mapSize || Math.max(225, size * 3)) : Math.max(125, size * 2.4, t.spot.yaw == null ? 0 : top * 3.15);
    controls.fly({ x, z, dist: dist * factor, pitch: .51, yaw }, 1.1);
  }
  function select(t, focus, keepView = false) {
    clearHover();
    highlight('target', t);
    guide.show(t);
    frame();
    markers.build(t);
    permalink();
    if (keepView) return;
    if (focus || (!controls.walking && (controls.view.dist > 470 || (t.spot.view && !controls.map)))) go(t);
    else if (!controls.walking) {
      controls.fly({ x: t.spot.x, z: t.spot.z }, .6);
    }
  }
  function churchRide() {
    const life = shown.life;
    if (!life?.churchCar) return;
    const car = rides(life).find(r => r.actor === life.churchCar);
    if (!car) return;
    return () => {
      close();
      if (controls.map) map(false);
      controls.stand(car.x, car.z - 14, Math.PI);
      controls.update(0);
      riding.enter(life, car, directions);
    };
  }
  function walk(t, stand = t?.spot.view?.stand) {
    if (!renderer) return;
    if (controls.map) map(false);
    close();
    if (controls.walking && !t) { controls.rise(); return; }
    if (!t) { controls.land(); return; }
    const { x, z, top } = t.spot;
    if (stand) { const [a, b, yaw, look] = stand; controls.walkTo(a, b, yaw, 1.3, look); return; }
    const angle = t.spot.yaw ?? { s: 0, n: Math.PI, e: Math.PI / 2, w: -Math.PI / 2 }[t.building?.faces] ?? (t.water ? .95 : -.8);
    const dist = Math.max(54, top * 1.75);
    // Seek a clear sight line outside the front, avoiding adjacent buildings.
    let view;
    const approaches = t.spot.yaw == null ? [.45, -.35, 0] : [0, .45, -.35];
    for (const extra of [...approaches, .85, -.85, 1.57, -1.57, Math.PI]) {
      const yaw = angle + extra, dx = Math.sin(yaw), dz = Math.cos(yaw);
      let step = 0;
      let blocked = false;
      while (step < 170 && !controls.free(x + dx * step, z + dz * step, 4)) {
        const occupied = controls.site.at(x + dx * step, z + dz * step);
        if (occupied && guide.survey.buildings[occupied.index] !== t.building) {
          blocked = true;
          break;
        }
        step += 4;
      }
      if (blocked || step >= 170) continue;
      const start = step;
      while (step < start + dist && controls.free(x + dx * (step + 4), z + dz * (step + 4), 4)) step += 4;
      if (step - start > 20) { view = [x + dx * step, z + dz * step, yaw]; break; }
    }
    const [a, b, yaw] = view || [...controls.clear(x, z), angle];
    controls.walkTo(a, b, yaw, 1.3, clamp(Math.atan2(top * .38 - 5.6, Math.hypot(x - a, z - b)), 0, .27));
  }

  // A tower or reservoir is a surveyed feature, separate from the building list.
  const box = new THREE.Box3(), hit = new THREE.Vector3();
  function pick(x, y, touch = false) {
    const water = guide.list.find(t => t.water);
    const locate = (u, v) => {
      if (controls.map) {
        const pt = controls.ground(u, v);
        if (water && Math.hypot(pt.x - water.spot.x, pt.z - water.spot.z) <= water.radius) return 'water';
        return atlas.site.at(pt.x, pt.z, true)?.index;
      }
      const ray = controls.rayAt(u, v), b = shown.town.pick(ray);
      if (water) {
        const { spot: s, radius: r } = water;
        box.min.set(s.x - r, s.y, s.z - r);
        box.max.set(s.x + r, s.y + s.top, s.z + r);
        if (ray.intersectBox(box, hit) && (!b || ray.origin.distanceTo(hit) < b.t)) return 'water';
      }
      return b?.index;
    };
    let i = locate(x, y);
    if (touch && i === undefined && !controls.walking) {
      for (const [dx, dy] of [[0, 6], [6, 0], [-6, 0], [0, -6]]) {
        i = locate(x + dx, y + dy);
        if (i !== undefined) break;
      }
    }
    if (i === 'water') return water;
    if (i !== undefined) return guide.forBuilding(guide.survey.buildings[i]);
    if (!controls.walking && shown.cemetery) {
      const p = controls.ground(x, y), [a, b, w, d] = shown.cemetery.lawn;
      if (p && p.x >= a && p.x <= a + w && p.z >= b && p.z <= b + d) return guide.list.find(t => t.place.id === 'cemetery');
    }
    return null;
  }
  controls.addEventListener('tap', ({ detail: { x, y, type } }) => {
    if (!shown || controls.riding) return;
    const photo = !controls.map && pickPhoto(shown.life, shown.town, controls.rayAt(x, y));
    if (photo) { album.open(photo); return; }
    if (controls.walking && !guide.page && riding.approach(shown.life, shown.town, x, y)) return;
    const t = pick(x, y, type === 'touch');
    if (t) { select(t, false); return; }
    const pt = controls.ground(x, y);
    if (guide.page) close();
    else if (pt && controls.walking) controls.stroll(pt.x, pt.z);
    else if (pt && !covered(guide.survey, pt.x, pt.z)) hint(guide.measured ? 'Outside the city limits. Buildings out here may be missing.' : 'Outside the survey. Buildings here are unknown.');
  });
  controls.addEventListener('hover', ({ detail: { x, y } }) => {
    if (!shown || controls.flight || controls.riding) return;
    const photo = !controls.map && pickPhoto(shown.life, shown.town, controls.rayAt(x, y));
    const t = photo ? { pin: 'See photograph · ' + photo.title } : pick(x, y);
    if (!t) { clearHover(); return; }
    if (!hover || hover.building !== t.building) highlight('hover', t);
    canvas.classList.add('point');
    const tip = $('tooltip');
    tip.textContent = t.pin || [t.building.name || t.building.use, t.building.address].filter(Boolean).join(' · ');
    tip.hidden = false;
    tip.style.left = Math.max(4, Math.min(x + 12, innerWidth - tip.offsetWidth - 8)) + 'px';
    tip.style.top = Math.max(4, y - tip.offsetHeight - 12) + 'px';
  });
  controls.addEventListener('touch', clearHover);
  canvas.addEventListener('pointerleave', clearHover);
  controls.addEventListener('moved', () => { if (hover) clearHover(); });
  controls.addEventListener('mode', ({ detail: { walking } }) => {
    const walk = $('walk');
    walk.querySelector('span').textContent = walking ? 'Rise' : 'Walk';
    walk.title = walking ? 'Return to the air' : 'Walk here';
    walk.setAttribute('aria-label', walk.title);
    if (walking) hint('Drag to look around. Tap the ground or use the arrows to walk.');
    else $('hint').hidden = true;
  });
  $('home').onclick = () => {
    close();
    controls.fly(controls.map ? { x: 0, z: 0, dist: Math.max(3450, 3700 * innerHeight / innerWidth) } : startView(shown.year));
  };
  $('north').onclick = () => {
    if (controls.walking) controls.walkTo(controls.view.x, controls.view.z, 0, .65);
    else controls.fly({ yaw: 0 }, .75);
  };
  $('walk').onclick = () => walk(guide.page === 'place' ? target : null);
  $('map').onclick = () => map(!controls.map);
  $('sunset').onclick = () => sunset(!evening);
  for (const [id, factor] of [['closer', .64], ['farther', 1.55]]) {
    $(id).onclick = () => {
      controls.stop();
      if (!controls.walking) controls.zoom(factor);
      else if (factor > 1) controls.rise();
      else controls.advance = 25;
    };
  }

  for (const info of index.surveys) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.year = info.year;
    b.textContent = info.year;
    b.title = info.label;
    b.onclick = () => chooseYear(info.year);
    $('years').append(b);
  }
  function mark(year) {
    for (const b of $('years').children) b.setAttribute('aria-pressed', String(+b.dataset.year === year));
  }
  function chooseYear(year) {
    show(year).catch(error => {
      console.error(error);
      mark(shown?.year);
      $('status').hidden = true;
      hint('Could not load ' + year + '. Choose the year again to retry.');
    });
  }

  /** The parts of a modern survey, loaded only for a visitor who asks for one. */
  async function prepareModern(survey) {
    const { Modern } = await import('./modern/index.js');
    return Modern.load(survey, { townData, far: terrainData.far, skins: soil, small });
  }

  /** Have the graphics card prepare its programs while the town is still being built. A stand-in for each kind of thing in
   *  town will do. It also keeps the program when one year's town makes way for the next. */
  function rehearse(now) {
    season.set(now, now, 1);
    const shape = new THREE.PlaneGeometry(), state = stateTexture(0), cast = new THREE.Group();
    for (const moves of [null, 'gait', 'players']) {
      const material = new TownMaterial(walls, state, null, moves);
      const model = moves === 'gait' ? new THREE.InstancedMesh(shape, material, 1) : new THREE.Mesh(shape, material);
      if (moves === 'gait') model.setColorAt(0, new THREE.Color());
      cast.add(model);
    }
    scene.add(cast);
    darkroom.rehearse(scene, camera);
    scene.remove(cast);
  }

  /** Have the graphics card follow the light through the town that now stands. */
  function follow({ town, life, modern }, { page, mean, sun: from, light }) {
    const seen = new Map([...scene.children, ...life.children].map(q => [q, q.visible])), land = modern?.ground || ground;
    life.planted?.update?.(camera.position); // 2026 draws its trees by how near they are
    bounce.trace({
      scene, survey: town.survey, page, mean, sun: from, light: light.toArray(), plan: air.uPlan,
      only(what) { for (const [q, shown] of seen) q.visible = what ? q === land || q === sun || what === 'all' && (q === town || q === life || q === life.planted) : shown; },
    });
    if (modern) return;
    for (const q of seen.keys()) q.visible = q === ground || q === sun;
    ground.photograph(renderer, scene, small);
    for (const [q, shown] of seen) q.visible = shown;
  }

  function dusk(on) {
    evening = on;
    $('sunset').setAttribute('aria-pressed', on);
  }
  /** Let the sun go down over the town, or bring the afternoon back. Everything that shows the light has to be worked out
   *  anew. `now` leaves out the few seconds in which the shadows grow. */
  function sunset(on, now = controls.still) {
    if (evening === on || !renderer || !shown) return;
    dusk(on);
    const from = shown.moment, to = shown.moment = moment(shown.year);
    follow(shown, season.prepare(to, from));
    if (!now) {
      // Someone who changes their mind halfway sees the shadows turn back from where they are.
      const back = transition?.from === to && transition.to === from ? transition.seconds - transition.elapsed : 0;
      transition = { from, to, elapsed: back, seconds: 2.4 };
    } else {
      transition = null;
      season.set(to, to, 1);
      if (!controls.still && !finder.held) fade();
    }
  }
  /** A phone may take the graphics card away from a page in the background. Once the page has it back, everything that was
   *  worked out there is gone. */
  function restore() {
    if (!shown) return;
    transition = null;
    season.forget();
    follow(shown, season.prepare(shown.moment));
    season.set(shown.moment, shown.moment, 1);
    sun.shadow.needsUpdate = true;
  }
  /** Soften a change that comes all at once. */
  function fade() {
    const el = controls.map ? $('atlas') : canvas;
    el.animate([{ opacity: .45 }, { opacity: 1 }], { duration: 380, easing: 'ease-out' });
  }

  /** Change the survey. `ready` runs once it has loaded, just before the town changes. */
  async function show(year, ready) {
    const token = ++request;
    mark(year);
    if (shown?.year === year) { $('status').hidden = true; return; }
    $('status').hidden = false;
    let survey;
    try {
      survey = await load(year);
    } catch (error) {
      if (token !== request) return;
      throw error;
    }
    // The tour's camera comes to rest before the town changes.
    await finder.rest(() => token === request);
    if (token !== request) return;
    // A modern survey brings its own ground, streets, builder and traffic.
    let modern = null;
    try {
      if (survey.terrain && renderer) modern = await prepareModern(survey);
    } catch (error) {
      if (token !== request) return;
      throw error;
    }
    if (token !== request) { modern?.dispose(); return; }
    const previous = shown, place = modern?.place || townData, yard = cemetery(year);
    ready?.();
    const photos = views.filter(v => v.years.includes(year)), now = moment(year);
    let town, life, masks;
    if (renderer) {
      riding.reset();
      others.leave();
      terrain.own = modern?.streets;
      season.prepare(now, previous?.moment);
      if (!previous) rehearse(now);
      town = new Town(survey, place, terrain, walls, modern?.trades);
      masks = modern ? null : paintMasks(survey, townData, small ? .5 : 1);
      // The graphics card can take these in while people and wagons find their places.
      if (masks) for (const sheet of [masks.main, masks.aux, masks.zion]) renderer.initTexture(sheet);
      life = new (modern?.Life || Life)(survey, place, terrain, town, walls, { density: small ? .5 : 1, photos });
      addPhotographers(life, photos);
      scene.add(town, life);
      if (modern) scene.add(modern.ground);
      darkroom.rehearse(scene, camera); // Before the old town goes, or its programs would go with it.
      if (previous) {
        scene.remove(previous.town, previous.life);
        previous.town.dispose();
        previous.life.dispose();
        previous.masks?.main.dispose();
        previous.masks?.aux.dispose();
        previous.masks?.zion.dispose();
        if (previous.modern) { scene.remove(previous.modern.ground); previous.modern.dispose(); }
      }
      ground.visible = !modern;
      if (!modern) ground.show(masks);
      riding.streets = place.streets.concat(yard?.roads || []);
      sun.cover(modern?.edges);
      $('coverage').hidden = controls.map || !!modern; // only the old years have hatched ground
      transition = previous && !controls.still && !controls.map && !finder.held ? { from: previous.moment, to: now, elapsed: 0, seconds: .65 } : null;
      season.set(now, now, 1);
      others.visit(year, life);
      if (!previous) await Promise.all([walls.ready, soil.ready]); // Nobody can ask for another year yet.
      follow({ town, life, modern }, season.known.get(now));
      sun.shadow.needsUpdate = true;
    } else {
      for (const b of survey.buildings) {
        const [x, z] = centroid(b.parts[0].poly);
        b.spot = { x, z, y: 0, top: 0, view: comparison(b, year, place.looks)?.view };
      }
      town = { site: new Site(survey.buildings), survey };
    }
    controls.fence(modern?.edges);
    controls.site = town.site;
    if (controls.walking) {
      controls.stop();
      const [x, z] = controls.clear(controls.view.x, controls.view.z);
      Object.assign(controls.view, { x, z });
      Object.assign(controls.goal, { x, z });
    }
    clearHover();
    const old = target;
    target = null;
    shown = { year, moment: now, town, life, masks, modern, cemetery: yard };
    finder.town = town;
    guide.photos = photos;
    guide.townData = place;
    markers.town = town;
    guide.update(survey, index.surveys.find(s => s.year === year));
    if (controls.map) atlas.load(survey);
    $('hint').hidden = true;
    if (guide.page === 'place') {
      const same = old.place ? guide.list.find(t => t.place === old.place) : guide.counterpart(old.building, previous.year);
      if (same) {
        // A shared viewpoint marks two renderings of the same site. Keep
        // the visitor’s own pan, zoom and bearing, including on the map.
        const comparing = old.spot.view && old.spot.view === same.spot.view;
        select(same, old.building?.id !== same.building?.id || !old.present, comparing);
      } else {
        close();
        hint('Same view, new survey. Select a building to see its record.');
      }
    } else if (guide.page) guide[guide.page]();
    markers.build(target);
    permalink();
    $('status').hidden = true;
    if (previous && !controls.still && !finder.held) fade();
  }

  if (drawable) {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    darkroom = new Darkroom(renderer, { small });
    air.uNoise.value = noiseTexture();
    air.uLeaves.value = leafSheet(small ? 128 : 256);
    ground = new Ground(terrain, soil, townData.lake, townData.railway);
    const sky = new Sky(renderer, { small });
    bounce = new Bounce(renderer, { small });
    sun = new Sun(small ? 2048 : 4096);
    grass = new Grass(ground, terrain, { small });
    scene.add(sky, ground, grass, sun);
    season = new Season(renderer, scene, sky, sun, ground, darkroom);
    Object.assign(finder, { renderer, sun, darkroom });
    canvas.addEventListener('webglcontextrestored', restore); // three.js has started over by then, because it listens first
  } else {
    document.body.classList.add('map-only');
    controls.setMap(true);
  }
  resize();
  controls.place();
  await visitLink();
  addEventListener('hashchange', () => visitLink().catch(() => hint('Could not load this survey.')));
  $('experience').inert = album.dialog.open;
  if (!renderer) {
    map(true);
    hint('3D needs WebGL 2. You can still explore the historical maps.', 12000);
  } else if (!target && !album.dialog.open) {
    hint(small ? 'Tap a building to explore. Pinch to zoom.' : 'Choose a building to explore. Drag to move, scroll to zoom, right-drag to turn.', 7500);
  }

  const tour = new Tour({
    tour: stops, sources, controls, album, finder, compact,
    beside: photo => finder.beside(photo, shown.life),
    year: () => shown.year,
    label: year => index.surveys.find(s => s.year === year).label,
    // The last frame stays up while the town changes behind it, until the tour moves on.
    show: year => show(year, () => finder.hold()).catch(error => {
      mark(shown.year);
      $('status').hidden = true;
      throw error;
    }),
    fetch: year => { load(year).catch(() => {}); },
    clear() {
      sunset(false, true);
      riding.leave();
      if (controls.map) map(false);
      close();
    },
    busy: () => guide.page || controls.map || controls.riding,
  });

  let last = performance.now();
  function draw(now) {
    const passed = now - last, dt = clamp(passed / 1000, 0, .1);
    last = now;
    // The visitor's own controls keep working while the camera is handed back.
    if (!album.dialog.open) riding.update(dt, shown.life, guide.page);
    // Nobody breaks the town while a visitor compares it with a photograph or takes the tour.
    others.update(dt, now, riding, controls.still, controls.still || tour.open || finder.active || finder.held || album.dialog.open);
    // Once nobody moves any more, each page puts back what its visitor has knocked over, and so the whole town is reset.
    if (riding.crash?.begun && others.quiet(now)) riding.endCrash();
    // On the way to a stop, wait for the camera to set off and make it one move.
    const waiting = tour.moving && !finder.active;
    if (!waiting && (controls.offsetX !== aside.x || controls.offsetY !== aside.y)) slide(controls.still ? 1 : 1 - Math.exp(-dt * 8));
    finder.update(dt);
    tour.update();
    if (controls.map && !finder.active) {
      atlas.draw(controls, target?.building, hover?.building);
    } else {
      if (transition) {
        transition.elapsed += dt;
        const t = Math.min(transition.elapsed / transition.seconds, 1);
        season.set(transition.from, transition.to, t);
        if (t === 1) transition = null;
      }
      const elapsed = controls.still ? 0 : dt, floor = terrain.height(camera.position.x, camera.position.z), high = camera.position.y - floor;
      if (!transition) {
        season.blow(shown.moment, elapsed);
        darkroom.level = darkroom.pace.tick(passed); // while the light changes, every frame takes longer
      }
      darkroom.ground = floor;
      darkroom.ride = riding.model;
      // A camera on its way leaves the shutter open for a ninetieth of a second. A visitor who only looks round gets no blur.
      darkroom.shutter = elapsed && (controls.flight || controls.riding || finder.move) ? Math.min(.6, 1 / 90 / dt) : 0;
      air.uTime.value += elapsed;
      shown.life.update(elapsed, high, camera.position, finder.due, riding.motion);
      finder.stage(shown.life);
      ground.u.uAlt.value = high;
      grass.update(camera.position, shown.modern ? Infinity : high);
      const f = finder.focus();
      sun.follow(f.x, f.z, f.reach);
      shown.life.prepare?.(renderer, camera, sun, f);
      finder.paint();
    }
    if (!controls.riding && !finder.view) markers.draw(target);
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);
  // While the visitor looks around, fetch the other old surveys, so that a change of year has only to build the town. 2026 is ten times as big.
  if (!navigator.connection?.saveData) setTimeout(() => { for (const { year } of index.surveys) if (year < 2026) load(year).catch(() => {}); }, 2500);
  globalThis.eureka = { controls, renderer, show, album, finder, tour, riding, others, get shown() { return shown; } };
}

start().catch(error => {
  console.error(error);
  $('status').hidden = false;
  $('status').textContent = 'The town could not be loaded. Please reload the page.';
});
