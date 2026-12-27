// Positions and distances on the globe. A point is [longitude, latitude] or a unit vector [x, y, z]
// with the north pole at +y and 0° at +z, so that east is to the right when north is up.
export const RADIUS = 6371; // kilometers
const RAD = Math.PI / 180;
export const clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
export const mix = (a, b, t) => a + (b - a) * t;
export const ease = t => { t = clamp(t); return t * t * t * (t * (t * 6 - 15) + 10); };
export const smooth = (a, b, x) => { const t = clamp((x - a) / (b - a)); return t * t * (3 - 2 * t); };

export function vector([lon, lat]) {
    const c = Math.cos(lat * RAD);
    return [c * Math.sin(lon * RAD), Math.sin(lat * RAD), c * Math.cos(lon * RAD)];
}
export const lonLat = ([x, y, z]) => [Math.atan2(x, z) / RAD, Math.asin(clamp(y / Math.hypot(x, y, z), -1, 1)) / RAD];
export const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const unit = a => { const n = Math.hypot(...a) || 1; return [a[0] / n, a[1] / n, a[2] / n]; };
export const angle = (a, b) => Math.atan2(Math.hypot(...cross(a, b)), dot(a, b));

/** Kilometers between two points, along the surface */
export const distance = (a, b) => RADIUS * angle(vector(a), vector(b));

/** Part of the way along the shortest line between two vectors */
export function between(a, b, t) {
    const w = angle(a, b);
    if (w < 1e-9) return [...a];
    const p = Math.sin((1 - t) * w) / Math.sin(w), q = Math.sin(t * w) / Math.sin(w);
    return [a[0] * p + b[0] * q, a[1] * p + b[1] * q, a[2] * p + b[2] * q];
}

/** A line through every given point, bending gently at each one. `steps` counts the pieces between two points. */
export function curve(points, steps = 24) {
    const p = points.map(vector), out = [];
    if (p.length === 2) {
        const n = steps * 3;
        for (let i = 0; i <= n; i++) out.push(between(p[0], p[1], i / n));
        return { points: out, at: [0, n] };
    }
    const at = [0];
    out.push(p[0]);
    for (let i = 0; i + 1 < p.length; i++) {
        // Centripetal Catmull-Rom: the curve can't loop or overshoot near close points
        const b = p[i], c = p[i + 1], a = p[i - 1] ?? b.map((v, k) => 2 * v - c[k]), d = p[i + 2] ?? c.map((v, k) => 2 * v - b[k]);
        const gap = (u, v) => Math.sqrt(Math.max(1e-9, Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2])));
        const t0 = 0, t1 = gap(a, b), t2 = t1 + gap(b, c), t3 = t2 + gap(c, d);
        for (let s = 1; s <= steps; s++) {
            const t = mix(t1, t2, s / steps);
            const lerp = (u, v, ta, tb) => u.map((x, k) => (x * (tb - t) + v[k] * (t - ta)) / (tb - ta));
            const a1 = lerp(a, b, t0, t1), a2 = lerp(b, c, t1, t2), a3 = lerp(c, d, t2, t3);
            out.push(unit(lerp(lerp(a1, a2, t0, t2), lerp(a2, a3, t1, t3), t1, t2)));
        }
        at.push(out.length - 1);
    }
    return { points: out, at };
}

/** Kilometers from the start to each point */
export function lengths(points) {
    let sum = 0;
    return points.map((p, i) => i ? sum += RADIUS * angle(points[i - 1], p) : 0);
}

/** The point and the direction of travel after so many kilometers */
export function along(points, km, d) {
    d = clamp(d, 0, km.at(-1));
    let lo = 0, hi = km.length - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (km[m] <= d) lo = m; else hi = m; }
    const a = points[lo], b = points[hi], p = between(a, b, km[hi] > km[lo] ? (d - km[lo]) / (km[hi] - km[lo]) : 0);
    const toward = b.map((v, i) => v - a[i]), out = dot(toward, p);
    return { point: p, heading: unit(toward.map((v, i) => v - out * p[i])) };
}

// The border map stores kilometers in an equal-area projection centered on 52° N, 20° E (see
// website/borders/js/geo.js). This is the way back, from Snyder 1987, pp. 189-190. y points down.
const A = 6378.137, E2 = 0.00669437999014, E = Math.sqrt(E2);
const q = s => (1 - E2) * (s / (1 - E2 * s * s) - Math.log((1 - E * s) / (1 + E * s)) / (2 * E));
const QP = q(1), LAT0 = 52 * RAD, LON0 = 20, RQ = A * Math.sqrt(QP / 2), B1 = Math.asin(q(Math.sin(LAT0)) / QP);
const D = A * Math.cos(LAT0) / Math.sqrt(1 - E2 * Math.sin(LAT0) ** 2) / (RQ * Math.cos(B1));
export function unproject(x, down) {
    const y = -down, rho = Math.hypot(x / D, D * y);
    if (rho < 1e-9) return [LON0, 52];
    const c = 2 * Math.asin(rho / (2 * RQ)), s = Math.sin(c), k = Math.cos(c);
    const b = Math.asin(k * Math.sin(B1) + D * y * s * Math.cos(B1) / rho);
    const lat = b + (E2 / 3 + 31 * E2 ** 2 / 180 + 517 * E2 ** 3 / 5040) * Math.sin(2 * b)
        + (23 * E2 ** 2 / 360 + 251 * E2 ** 3 / 3780) * Math.sin(4 * b) + 761 * E2 ** 3 / 45360 * Math.sin(6 * b);
    return [LON0 + Math.atan2(x * s, D * rho * Math.cos(B1) * k - D * D * y * Math.sin(B1) * s) / RAD, lat / RAD];
}
