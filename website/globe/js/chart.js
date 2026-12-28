// Geometry shared by the water worker and the base globe.
import * as THREE from '../../eureka/vendor/three-0.188.0.min.js';
import { vector } from './geo.js';
import { packLines } from './lines.js';

export function decode(list, size) {
    const out = [];
    for (let i = 0, x = 0, y = 0; i < list.length; i += 2) out.push([(x += list[i]) / size, (y += list[i + 1]) / size]);
    return out;
}

/** Triangles for polygons that were already cut into small cells. */
export function triangles(pieces, size) {
    const at = [], index = [];
    for (const rings of pieces) {
        const [outer, ...holes] = rings.map(r => decode(r, size).map(([x, y]) => new THREE.Vector2(x, y)));
        const start = at.length / 3;
        for (const f of THREE.ShapeUtils.triangulateShape(outer, holes)) index.push(f[0] + start, f[1] + start, f[2] + start);
        for (const ring of [outer, ...holes]) for (const v of ring) at.push(...vector([v.x, v.y]));
    }
    return { at: new Float32Array(at), index: new Uint32Array(index) };
}

export function prepareChart(bytes) {
    const { unit, water, banks, rivers } = JSON.parse(new TextDecoder().decode(bytes));
    const lines = (paths, width) => packLines(paths.map(path => ({ points: decode(path, unit).map(vector), width })));
    return {
        fill: triangles(water, unit), banks: lines(banks, .8),
        rivers: [lines(rivers[0], .84), lines(rivers[1], 1.15), lines(rivers[2], 1.65)],
        dense: rivers[0].length > 1500,
    };
}
