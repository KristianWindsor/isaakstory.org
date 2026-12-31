// How each survey month looks: light, sky, land and weather. The evidence for each is in data/surveys.json.
// The hour keeps the fronts in the sun and `fill` grays the sky's reflected light, so that white paint stays white from year to year.
import * as THREE from 'three';
import { air } from './materials.js';
import { sunDirection } from './light.js';
import { lerp } from './kit.js';

const LOOKS = {
  1893: { sun: [11, 10, 14.3], lift: 0.05, light: 0xffd6a5, power: 5.05, ambient: 1.26, exposure: 0.86, haze: 0xd5d6d6, hazeSun: 0xffca8c, top: 0x305580, mid: 0x789ec1, glow: 0xffbd78, lit: 0xffe6c6, shade: 0x7c899f, cover: 0.46, wisps: 0.5, density: 0.000032, snow: 0, green: 0, crop: 0, cloud: 0.5, sod: [0xa88e62, 0x7f6c49], straw: 0xbd9f68, soil: 0x5b4a3a, dirt: 0x9c866b, bounce: 0x716450, wind: 1.2, fill: { lit: 0xe1e8f3, glow: 0xf3dbbd } },
  1898: { sun: [10, 15, 15.1], lift: 0, light: 0xffdcad, power: 4.9, ambient: 1.28, exposure: 0.86, haze: 0xd2d8df, hazeSun: 0xffd298, top: 0x2f5f9a, mid: 0x86abc6, glow: 0xffd9a0, lit: 0xfffaf0, shade: 0x9aa6b4, cover: 0.38, wisps: 0.45, density: 0.000026, snow: 0, green: 0, crop: 0, cloud: 0.35, sod: [0xbfa164, 0x97824e], straw: 0xd2b571, soil: 0x6a5642, dirt: 0xa89173, bounce: 0x8a7550, wind: 1 },
  1904: { sun: [2, 15, 14.4], lift: 0, light: 0xffead1, power: 3.8, ambient: 1.28, exposure: 0.74, haze: 0xd6dade, hazeSun: 0xf6e2cb, top: 0x6f8cab, mid: 0xaebfcc, glow: 0xffdcb4, lit: 0xf7f4ef, shade: 0xa9b1ba, cover: 0.44, wisps: 0.55, density: 0.00005, snow: 1, green: 0, crop: 0, cloud: 0.3, sod: [0xa38c64, 0x7f7050], straw: 0xb9a070, soil: 0x5b4a3a, dirt: 0x8a7862, bounce: 0xb9bcc0, wind: 1.5 },
  1913: { sun: [12, 10, 13.6], lift: 0.05, light: 0xffd29a, power: 4.85, ambient: 1.4, exposure: 0.86, haze: 0xc6ccd0, hazeSun: 0xf2d7b2, top: 0x486f9b, mid: 0x9cb4c4, glow: 0xffd09a, lit: 0xf6f0e8, shade: 0x959ea8, cover: 0.36, wisps: 0.62, density: 0.000034, snow: 0, green: 0, crop: 0, cloud: 0.35, sod: [0xa38c66, 0x7b6b4d], straw: 0xb79b6a, soil: 0x5f4d3c, dirt: 0x97836a, bounce: 0x7a684c, wind: 1.1 },
  1921: { sun: [6, 15, 15.6], lift: 0, light: 0xfff0d2, power: 4.25, ambient: 1.18, exposure: 0.84, haze: 0xc6d6de, hazeSun: 0xf4e6c4, top: 0x2b64a8, mid: 0x7fb0d2, glow: 0xffe6b4, lit: 0xffffff, shade: 0x9fb0c2, cover: 0.47, wisps: 0.25, density: 0.000028, snow: 0, green: 0.78, crop: 0.85, cloud: 0.7, sod: [0x929858, 0x596836], straw: 0xb5b06a, soil: 0x6b5643, dirt: 0xb09a7b, bounce: 0x7d7a5c, wind: 0.9, fill: { top: 0x7f93a6, mid: 0xb4c2cb } },
  2026: { sun: [7, 19, 15.6], lift: 0, light: 0xfff1dc, power: 4.3, ambient: 1.33, exposure: 0.84, haze: 0xc3d5e2, hazeSun: 0xf1e8d2, top: 0x255fae, mid: 0x78add6, glow: 0xffecc8, lit: 0xffffff, shade: 0xa3b4c6, cover: 0.42, wisps: 0.35, density: 0.000022, snow: 0, green: 0.85, crop: 0.9, cloud: 0.55, sod: [0x8f9a5e, 0x66743f], straw: 0xb5b06a, soil: 0x6b5643, dirt: 0xb09a7b, bounce: 0x82827a, wind: 0.8 },
};
const A = new THREE.Color(), B = new THREE.Color(), V = new THREE.Vector3();

export class Season {
  constructor(renderer, scene, sky, sun, ground) { Object.assign(this, { renderer, scene, sky, sun, ground }); this.maps = new Map(); this.wind = 1; }
  /** Blend between two survey months; t from 0 to 1. */
  set(from, to, t) {
    const a = LOOKS[from], b = LOOKS[to], n = (k) => lerp(a[k], b[k], t), c = (target, k) => target.copy(A.set(a[k])).lerp(B.set(b[k]), t), s = this.sky.uniforms, g = this.ground.u;
    V.copy(sunDirection(...a.sun, a.lift)).lerp(sunDirection(...b.sun, b.lift), t).normalize();
    if (V.distanceTo(this.sun.position) > 1e-4) { this.sun.position.copy(V); this.sun.shadow.needsUpdate = true; } air.uSun.value.copy(V);
    c(this.sun.color, 'light'); this.sun.intensity = n('power'); this.renderer.toneMappingExposure = n('exposure');
    c(air.uHaze.value, 'haze'); c(air.uHazeSun.value, 'hazeSun'); air.uDensity.value = this.density = n('density'); air.uSnow.value = n('snow'); air.uCloud.value = n('cloud');
    c(s.uTop.value, 'top'); c(s.uMid.value, 'mid'); c(s.uGlow.value, 'glow'); c(s.uLit.value, 'lit'); c(s.uShade.value, 'shade'); s.uCover.value = n('cover'); s.uWisps.value = n('wisps');
    g.uGreen.value = n('green'); g.uCrop.value = n('crop'); c(g.uStraw.value, 'straw'); c(g.uSoil.value, 'soil'); c(g.uDirt.value, 'dirt');
    g.uGrassA.value.copy(A.set(a.sod[0])).lerp(B.set(b.sod[0]), t); g.uGrassB.value.copy(A.set(a.sod[1])).lerp(B.set(b.sod[1]), t); this.wind = n('wind'); this.green = n('green'); this.snow = n('snow');
    this.light(t < 0.5 ? from : to, n('ambient') * (from === to ? 1 : 1 - 0.25 * Math.sin(Math.PI * t)));
  }
  /** Reflected and ambient light, computed once per month from its own sky. */
  light(year, amount) { const map = this.maps.get(year); if (map) { this.scene.environment = map.texture; this.scene.environmentIntensity = amount; } }
  prepare(year) {
    if (this.maps.has(year)) return;
    // Freeze the clouds for the cached reflection. A visit via another
    // survey should give the same light as a direct link to this one.
    const s = this.sky.uniforms, l = LOOKS[year], keep = {};
    const colors = { uTop: 'top', uMid: 'mid', uGlow: 'glow', uLit: 'lit', uShade: 'shade', uHaze: 'haze', uHazeSun: 'hazeSun' };
    for (const [k, v] of Object.entries(colors)) {
      keep[k] = s[k].value.clone();
      s[k].value.set(l.fill?.[v] ?? l[v]);
    }
    const sun = s.uSun.value.clone(), cover = s.uCover.value, wisps = s.uWisps.value, time = s.uTime.value;
    s.uSun.value.copy(sunDirection(...l.sun, l.lift));
    s.uCover.value = l.cover; s.uWisps.value = l.wisps; s.uTime.value = 0;
    try {
      this.maps.set(year, this.sky.environment(this.renderer, l.bounce));
    } finally {
      for (const k in keep) s[k].value.copy(keep[k]);
      s.uSun.value.copy(sun); s.uCover.value = cover; s.uWisps.value = wisps; s.uTime.value = time;
    }
  }
}
