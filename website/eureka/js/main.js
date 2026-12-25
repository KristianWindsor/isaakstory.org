// Entry point for /eureka/: loads the data, stands up one survey at a time and runs the frame loop.
import * as THREE from 'three';
import { Terrain, Ground, paintMasks } from './ground.js';
import { skins, noiseTexture, air } from './materials.js';
import { Sky } from './sky.js';
import { Sun } from './light.js';
import { Town } from './town.js';
import { Season } from './season.js';
import { Controls } from './controls.js';
import { Life } from './life.js';

const $ = (id) => document.getElementById(id);
const load = async (name) => {
  const r = await fetch(`/eureka/data/${name}.json`);
  if (!r.ok) throw new Error(`Could not load ${name}.json (${r.status})`);
  return r.json();
};
const small = matchMedia('(max-width: 800px), (pointer: coarse)').matches; // phones get lighter textures and shadows

async function start() {
  const [index, townData, terrainData, looks, walls, soil] = await Promise.all([
    load('surveys'), load('town'), load('terrain'), load('looks'),
    skins('/eureka/textures/walls', 4, 4, small ? 256 : 512, small ? 4 : 8, 2.2),
    skins('/eureka/textures/ground', 4, 2, small ? 256 : 512, small ? 4 : 8, 2.2),
  ]);
  townData.looks = looks.buildings;
  air.uNoise.value = noiseTexture();

  const renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(devicePixelRatio, small ? 1.5 : 2));
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  const scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(45, 1, 1, 90000);
  const terrain = new Terrain(terrainData), ground = new Ground(terrain, soil), sky = new Sky(), sun = new Sun(small ? 2048 : 4096);
  scene.add(sky, ground, sun);
  const season = new Season(renderer, scene, sky, sun, ground), controls = new Controls(camera, renderer.domElement, terrain);
  controls.view = { x: 0, z: 0, dist: 760, yaw: -0.75, pitch: 0.42 };
  controls.goal = { ...controls.view };

  const resize = () => {
    renderer.setSize(innerWidth, innerHeight, false);
    camera.aspect = innerWidth / innerHeight;
    camera.fov = innerWidth < innerHeight ? 58 : 45;
    camera.updateProjectionMatrix();
  };
  addEventListener('resize', resize);
  resize();

  let shown = null, wanted = null;
  async function show(year) {
    wanted = year;
    for (const b of $('years').children) b.setAttribute('aria-pressed', String(+b.dataset.year === year));
    const survey = await load(year);
    if (wanted !== year) return; // another year was chosen while this one loaded
    if (shown) {
      scene.remove(shown.town, shown.life);
      shown.town.dispose();
      shown.life.dispose();
      shown.masks.main.dispose();
      shown.masks.aux.dispose();
    }
    const town = new Town(survey, townData, terrain, walls), masks = paintMasks(survey, townData, small ? 0.5 : 1);
    const life = new Life(survey, townData, terrain, town, walls, { density: small ? 0.5 : 1 });
    scene.add(town, life);
    ground.show(masks);
    controls.site = town.site;
    season.prepare(year);
    season.set(year, year, 1);
    sun.shadow.needsUpdate = true;
    shown = { year, town, life, masks };
    $('label').textContent = index.surveys.find((s) => s.year === year).label;
  }
  for (const s of index.surveys) {
    const b = document.createElement('button');
    b.type = 'button';
    b.dataset.year = s.year;
    b.textContent = s.year;
    b.addEventListener('click', () => show(s.year).catch(fail));
    $('years').append(b);
  }
  await show(index.start);
  $('status').hidden = true;

  let last = performance.now();
  renderer.setAnimationLoop((now) => {
    const dt = Math.min((now - last) / 1000, 0.1);
    last = now;
    air.uTime.value += dt;
    controls.update(dt);
    if (shown) shown.life.update(dt, controls.high);
    ground.u.uAlt.value = controls.high;
    const f = controls.focus();
    sun.follow(f.x, f.z, f.reach);
    renderer.render(scene, camera);
  });
  window.eureka = { controls, renderer, show, get shown() { return shown; } }; // for tests and the console
}

function fail(error) {
  console.error(error);
  $('status').hidden = false;
  $('status').textContent = document.createElement('canvas').getContext('webgl2') ? 'The town could not be loaded. Please reload the page.' : 'This page needs a browser with WebGL 2.';
}
start().catch(fail);
