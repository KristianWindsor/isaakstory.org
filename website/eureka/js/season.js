// How each survey month looks: light, sky, land and weather. The evidence for each is in data/surveys.json.
// The date and the hour decide where the sun stands. The sky, the color of the sunlight and the light in the shade all
// follow from that and from the haze and clouds given here (sky.js). The hour keeps the fronts in the sun.
import * as THREE from 'three';
import { air } from './materials.js';
import { bounced } from './bounce.js';
import { sinking, sunDirection } from './light.js';
import { daylight } from './sky.js';
import { lerp, smooth } from './kit.js';

// sun: month, day, hour and how much higher it stands than it did. murk: dust and moisture in the air. cover, wisps and fat: heaps of cloud, veils of ice, and how tall the heaps grow, in kilometers.
const LOOKS = {
  1893: { sun: [11, 10, 14.3], lift: 0.05, murk: 1.7, cover: 0.53, wisps: 0.6, fat: 0.9, exposure: 2.3, density: 0.000032, dust: 0.9, snow: 0, green: 0, crop: 0, cloud: 0.5, sod: [0xa88e62, 0x7f6c49], straw: 0xbd9f68, soil: 0x5b4a3a, dirt: 0x9c866b, bounce: 0x7d6a4c, wind: 1.2 },
  1898: { sun: [10, 15, 15.1], lift: 0, murk: 1.35, cover: 0.51, wisps: 0.5, fat: 1.1, exposure: 2.18, density: 0.000026, dust: 1, snow: 0, green: 0, crop: 0, cloud: 0.35, sod: [0xbfa164, 0x97824e], straw: 0xd2b571, soil: 0x6a5642, dirt: 0xa89173, bounce: 0x8a7550, wind: 1 },
  1904: { sun: [2, 15, 14.4], lift: 0, murk: 1.1, cover: 0.5, wisps: 0.75, fat: 0.7, exposure: 1.45, density: 0.00005, dust: 0.35, snow: 1, green: 0, crop: 0, cloud: 0.3, sod: [0xa38c64, 0x7f7050], straw: 0xb9a070, soil: 0x5b4a3a, dirt: 0x8a7862, bounce: 0xb9bcc0, wind: 1.5 },
  1913: { sun: [12, 10, 13.6], lift: 0.05, murk: 1.5, cover: 0.5, wisps: 0.7, fat: 0.8, exposure: 2.35, density: 0.000034, dust: 0.7, snow: 0, green: 0, crop: 0, cloud: 0.35, sod: [0xa38c66, 0x7b6b4d], straw: 0xb79b6a, soil: 0x5f4d3c, dirt: 0x97836a, bounce: 0x7a684c, wind: 1.1 },
  1921: { sun: [6, 15, 14.4], lift: 0, murk: 1, cover: 0.56, wisps: 0.3, fat: 1.5, exposure: 1.45, density: 0.000028, dust: 0.6, snow: 0, green: 0.78, crop: 0.85, cloud: 0.7, sod: [0x7f8450, 0x5c683c], straw: 0xb5b06a, soil: 0x6b5643, dirt: 0xb09a7b, bounce: 0x7d7a5c, wind: 0.9 },
  2026: { sun: [7, 19, 15.6], lift: 0, murk: 0.9, cover: 0.54, wisps: 0.4, fat: 1.4, exposure: 1.85, density: 0.000022, dust: 0.25, snow: 0, green: 0.85, crop: 0.9, cloud: 0.55, sod: [0x78844e, 0x566339], straw: 0xb5b06a, soil: 0x6b5643, dirt: 0xb09a7b, bounce: 0x82827a, wind: 0.8 },
};
/** The same day toward its end, for whoever wants to see the sun go down. */
const evening = ({ sun: [month, day], ...look }) => ({ ...look, sun: [month, day, sinking(month, day, 3.3)], lift: 0, murk: look.murk * 1.25, wisps: Math.min(0.95, look.wisps + 0.3), exposure: look.exposure * 2.1, dust: look.dust * 1.7, cloud: look.cloud * 0.5, used: 0.18, gloss: 0.5 });
for (const year of Object.keys(LOOKS)) LOOKS[year + ' evening'] = evening(LOOKS[year]);

const FLOOD = 6; // sunlight above the air
const STRIPS = 48; // to paint the clouds in, while they drift
const A = new THREE.Color(), B = new THREE.Color(), V = new THREE.Vector3();

export class Season {
  constructor(renderer, scene, sky, sun, ground, darkroom) { Object.assign(this, { renderer, scene, sky, sun, ground, darkroom }); this.known = new Map(); this.wind = 1; this.now = 0; this.next = null; }

  /** Blend between two survey months, or between afternoon and evening; t from 0 to 1. A moment is a year, or a year and 'evening'. */
  set(from, to, t) {
    const a = LOOKS[from], b = LOOKS[to], p = this.known.get(from), q = this.known.get(to), n = (k) => lerp(a[k], b[k], t), c = (target, k) => target.copy(A.set(a[k])).lerp(B.set(b[k]), t), g = this.ground.u;
    V.copy(p.sun).lerp(q.sun, t).normalize();
    if (V.distanceTo(this.sun.position) > 1e-4) { this.sun.position.copy(V); this.sun.shadow.needsUpdate = true; } air.uSun.value.copy(V);
    this.sun.color.copy(p.light).lerp(q.light, t); this.sun.intensity = 1; air.uSunlight.value.copy(this.sun.color); this.renderer.toneMappingExposure = n('exposure');
    air.uHaze.value.copy(p.haze).lerp(q.haze, t); air.uHazeSun.value.copy(p.hazeSun).lerp(q.hazeSun, t); air.uDensity.value = this.density = n('density'); air.uSnow.value = n('snow'); air.uCloud.value = n('cloud');
    this.sky.show(p.page, q.page, t, this.now); this.sky.uniforms.uDisc.value.set(this.sun.color.r, this.sun.color.g, this.sun.color.b).multiplyScalar(14);
    g.uGreen.value = n('green'); g.uCrop.value = n('crop'); c(g.uStraw.value, 'straw'); c(g.uSoil.value, 'soil'); c(g.uDirt.value, 'dirt');
    g.uGrassA.value.copy(A.set(a.sod[0])).lerp(B.set(b.sod[0]), t); g.uGrassB.value.copy(A.set(a.sod[1])).lerp(B.set(b.sod[1]), t); this.wind = n('wind'); this.green = n('green'); this.snow = n('snow');
    this.darkroom.dust = n('dust') * 0.0007;
    // Eyes and cameras get used to the color of the light, though not all the way, and least in the evening.
    const { r, g: green, b: blue } = this.sun.color, l = 0.2126 * r + 0.7152 * green + 0.0722 * blue, used = lerp(a.used ?? 0.65, b.used ?? 0.65, t); this.darkroom.white.set((l / r) ** used, (l / green) ** used, (l / blue) ** used);
    bounced.uGain.value = lerp(p.fill / q.fill, 1, t); // the town already has the light in the shade that belongs to the second
    this.scene.environment = (t < 0.5 ? p : q).map.texture; this.scene.environmentIntensity = lerp(a.gloss ?? 1, b.gloss ?? 1, t); // for the cars and people of 2026
  }

  /** Let the wind move the clouds of the moment that shows. They slide by as one picture, so after a while they have to be
   *  painted anew as they'd look from where they are now: a strip in each frame, and then the old ones fade into them. */
  blow(moment, dt) {
    if (!dt) return;
    const { sky, renderer } = this, known = this.known.get(moment), page = known?.page; if (!page) return;
    this.now += dt; let n = this.next;
    if (!n && this.now - page.when > 75) n = this.next = { known, page: sky.pages.find((p) => p !== page), when: this.now + 4, strip: 0, mix: 0 };
    if (n?.strip === 0) this.clear(n.page);
    if (!n) { sky.show(page, page, 0, this.now); return; }
    if (n.strip < STRIPS) { sky.paint(renderer, n.page, { ...LOOKS[moment], flood: FLOOD }, known.sun, n.when, [n.strip++, STRIPS]); sky.show(page, page, 0, this.now); return; }
    n.mix = Math.min(1, n.mix + dt / 6); sky.show(page, n.page, smooth(0, 1, n.mix), this.now);
    if (n.mix === 1) { known.page = n.page; this.next = null; sky.show(n.page, n.page, 0, this.now); }
  }

  /** Two pages hold all the skies. Take one away from the moment that it showed. */
  clear(page) { for (const k of this.known.values()) if (k.page === page) { k.map?.dispose(); k.page = k.map = null; } }

  /** No sky is left, because the graphics card has lost them all. */
  forget() { this.next = null; for (const page of this.sky.pages) this.clear(page); this.sky.forget(); }

  /** End a change of clouds halfway, with whichever of them are the clearer. */
  settle() {
    const { next } = this; if (!next) return;
    if (next.mix >= 0.5) next.known.page = next.page;
    this.next = null; this.sky.show(next.known.page, next.known.page, 0, this.now);
  }

  /** Paint the sky of a moment and read from it what the haze and the shade look like. The sky of the moment `before`, if there is one, stays for the change. */
  prepare(moment, before = null) {
    this.settle();
    const look = { ...LOOKS[moment], flood: FLOOD }, { sky, renderer } = this, was = this.known.get(moment), page = sky.pages.find((p) => p !== this.known.get(before)?.page);
    const sun = sunDirection(...look.sun, look.lift);
    this.clear(page);
    sky.paint(renderer, page, look, sun, this.now);
    const map = sky.environment(renderer, page, look.bounce);
    if (was) return Object.assign(was, { page, map });
    // The haze has the color of the lowest sky, which is much brighter on the side of the sun.
    const table = sky.read(renderer, page), at = (Math.atan2(sun.z, sun.x) / 6.2831853) * table.w, low = [0, 0, 0], toward = [0, 0, 0]; let n = 0, m = 0;
    for (let i = 0; i < table.w; i++) { const off = Math.abs((((i + 0.5 - at) / table.w) * 2 + 5) % 2 - 1), k = 1 - off, c = table.at(i, 0), near = smooth(0.12, 0, k); if (k > 0.3) { c.forEach((v, j) => { low[j] += v; }); n++; } c.forEach((v, j) => { toward[j] += v * near; }); m += near; }
    const tone = (c, k) => { const l = 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]; return new THREE.Color().setRGB(...c.map((v) => lerp(v, l, k)), THREE.LinearSRGBColorSpace); };
    // How much light a level spot in the open gets from the whole sky, as the color of an even one.
    const mean = new THREE.Vector3(), of = (c) => 0.2126 * c.x + 0.7152 * c.y + 0.0722 * c.z; let all = 0;
    for (let j = 0; j < table.h; j++) for (let i = 0; i < table.w; i++) { const f = (j + 0.5) / table.h, e = f ** 1.5 * Math.PI / 2, k = Math.cos(e) * Math.sin(e) * Math.sqrt(f); mean.addScaledVector(V.set(...table.at(i, j)), k); all += k; }
    mean.divideScalar(all);
    const light = daylight(sun, look.murk).map((v) => v * FLOOD), known = { page, mean, fill: of(mean) + 0.04 * of(V.set(...light)) * sun.y, sun, light: new THREE.Color().setRGB(...light, THREE.LinearSRGBColorSpace), haze: tone(low.map((v) => v / n), 0.45), hazeSun: tone(toward.map((v) => v / m), 0.25), map };
    this.known.set(moment, known); return known;
  }
}
