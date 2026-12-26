// Longitude and latitude to map kilometers: the Lambert azimuthal equal-area projection,
// centered on 52° N 20° E on the WGS84 ellipsoid (Snyder 1987, pp. 187-190). y points down.
const A = 6378.137, E2 = 0.00669437999014, E = Math.sqrt(E2), RAD = Math.PI / 180;
const q = s => (1 - E2) * (s / (1 - E2 * s * s) - Math.log((1 - E * s) / (1 + E * s)) / (2 * E));
const QP = q(1), LAT0 = 52 * RAD, LON0 = 20, RQ = A * Math.sqrt(QP / 2);
const B1 = Math.asin(q(Math.sin(LAT0)) / QP);
const D = A * Math.cos(LAT0) / Math.sqrt(1 - E2 * Math.sin(LAT0) ** 2) / (RQ * Math.cos(B1));

export function project(lon, lat) {
    const b = Math.asin(q(Math.sin(lat * RAD)) / QP), l = (lon - LON0) * RAD;
    const r = RQ * Math.sqrt(2 / (1 + Math.sin(B1) * Math.sin(b) + Math.cos(B1) * Math.cos(b) * Math.cos(l)));
    return [r * D * Math.cos(b) * Math.sin(l),
        -r / D * (Math.cos(B1) * Math.sin(b) - Math.sin(B1) * Math.cos(b) * Math.cos(l))];
}

// The value in force in a given year, from [[year, value], ...] in ascending order
export function inYear(list, year) {
    let value;
    for (const [from, v] of list ?? []) if (from <= year) value = v;
    return value;
}
