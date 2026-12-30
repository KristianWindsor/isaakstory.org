// The railway beyond the edges of the fire-insurance surveys. The line from Roscoe came in from the
// south-southeast in 1887 and was carried on north toward Linton in 1902. Where it ended before then
// isn't known; the model stops it where the key maps stop drawing it. town.json `railway` holds the
// lines, traced from the 2022 lidar.
import * as THREE from 'three';

/** Rails, ties and telegraph poles are built this far north and south. Beyond, the ground shows the line. */
export const REACH = { z0: -6000, z1: 6800 };

/** The lines of town.json `railway` that had track in a year. `until` is the year the line was abandoned. */
export const standing = (railway, year) => (railway?.lines || []).filter((l) => l.since <= year && year < l.until);

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The part of a line between two east–west lines. The lines run north and south, so z decides. */
export function clip(line, { z0, z1 }) {
  const out = [], inner = ([, z]) => z >= z0 && z <= z1, cut = (a, b) => {
    const z = a[1] < z0 !== b[1] < z0 ? z0 : z1, t = (z - a[1]) / (b[1] - a[1]);
    return [a[0] + (b[0] - a[0]) * t, z];
  };
  for (let i = 0; i < line.length; i++) {
    const p = line[i], q = line[i - 1];
    if (q && inner(p) !== inner(q)) out.push(cut(q, p));
    if (inner(p)) out.push(p);
  }
  return out;
}

/** Add the lines that stood in the survey's year to its tracks. Where the survey's main track stops short of
 *  a line, a stub of track joins them, so that the line itself starts at the same place in every year. */
export function joinRailway(survey, railway) {
  if (!railway || survey.tracks.some((t) => t.outer)) return;
  const main = survey.tracks.find((t) => t.name === 'main')?.line;
  for (const l of standing(railway, survey.year)) {
    const line = clip(l.line, REACH);
    if (line.length < 2) continue;
    const end = main && [main[0], main[main.length - 1]].sort((a, b) => dist(a, line[0]) - dist(b, line[0]))[0];
    if (end && dist(end, line[0]) > 0.5 && dist(end, line[0]) < 200) survey.tracks.push({ name: l.name, basis: 'traced', line: [end, line[0]], outer: true, stub: true });
    survey.tracks.push({ name: l.name, basis: 'traced', line, end: !!l.end, outer: true });
  }
}

/** Which of the far lines the ground shows in a year: [south, north]. */
export const farLines = (railway, year) => ['south', 'north'].map((side) => standing(railway, year).some((l) => l.far === side));

// The ground shader reads the far lines from a texture laid along the railway's bearing in town:
// s runs along the track and d across it, both in feet. Red holds the signed distance to the line
// south, green says where red is valid; blue and alpha do the same for the line north.
const ALONG = [0.2698, 0.9629];
const toRail = (x, z) => [ALONG[0] * (x - 663) + ALONG[1] * z, ALONG[1] * (x - 663) - ALONG[0] * z];
const fromRail = (s, d) => [663 + ALONG[0] * s + ALONG[1] * d, ALONG[1] * s - ALONG[0] * d];
export const RAIL_FRAME = /* glsl */`vec2 railFrame( vec2 w ) { return vec2( ${ALONG[0]} * ( w.x - 663.0 ) + ${ALONG[1]} * w.y, ${ALONG[1]} * ( w.x - 663.0 ) - ${ALONG[0]} * w.y ); }`;

/** The far lines as a texture for the ground, and the box it covers in railway feet [s, d, length, width]. */
export function railStrip(railway, texel = 12) {
  const lines = (railway?.lines || []).filter((l) => l.far), reach = 100, all = lines.flatMap((l) => l.line.map(([x, z]) => toRail(x, z)));
  if (!all.length) return null;
  const s0 = Math.min(...all.map((p) => p[0])) - reach, s1 = Math.max(...all.map((p) => p[0])) + reach;
  const d0 = Math.min(...all.map((p) => p[1])) - reach, d1 = Math.max(...all.map((p) => p[1])) + reach;
  const w = Math.ceil((s1 - s0) / texel), h = Math.ceil((d1 - d0) / texel), data = new Uint8Array(w * h * 4), near = new Float32Array(w * h * 2).fill(Infinity);
  for (const l of lines) {
    const k = l.far === 'north' ? 1 : 0;
    for (let i = 0; i + 1 < l.line.length; i++) {
      const [ax, az] = l.line[i], [bx, bz] = l.line[i + 1], vx = bx - ax, vz = bz - az, ll = vx * vx + vz * vz;
      const ends = [toRail(ax, az), toRail(bx, bz)];
      const u0 = Math.max(0, Math.floor((Math.min(ends[0][0], ends[1][0]) - reach - s0) / texel)), u1 = Math.min(w - 1, Math.ceil((Math.max(ends[0][0], ends[1][0]) + reach - s0) / texel));
      const v0 = Math.max(0, Math.floor((Math.min(ends[0][1], ends[1][1]) - reach - d0) / texel)), v1 = Math.min(h - 1, Math.ceil((Math.max(ends[0][1], ends[1][1]) + reach - d0) / texel));
      for (let v = v0; v <= v1; v++) for (let u = u0; u <= u1; u++) {
        const [x, z] = fromRail(s0 + (u + 0.5) * texel, d0 + (v + 0.5) * texel), t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / ll));
        const e = Math.hypot(x - ax - vx * t, z - az - vz * t), j = (v * w + u) * 2 + k;
        if (e < Math.abs(near[j])) near[j] = Math.sign(vx * (z - az) - vz * (x - ax)) * e || e;
      }
    }
  }
  for (let i = 0; i < w * h; i++) for (const k of [0, 1]) {
    const e = near[i * 2 + k], known = Math.abs(e) <= reach;
    data[i * 4 + k * 2] = known ? Math.max(0, Math.min(255, Math.round(128 + e * 2))) : 128;
    data[i * 4 + k * 2 + 1] = known ? 255 : 0;
  }
  const texture = new THREE.DataTexture(data, w, h, THREE.RGBAFormat, THREE.UnsignedByteType);
  texture.minFilter = texture.magFilter = THREE.LinearFilter; texture.needsUpdate = true;
  return { texture, box: [s0, d0, w * texel, h * texel] };
}
