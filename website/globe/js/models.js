// Small models that travel the documented legs. Each is about one unit long, faces +z and stands on y = 0.
import * as THREE from '/eureka/vendor/three-0.188.0.min.js';

const paint = {};
const material = color => paint[color] ??= new THREE.MeshLambertMaterial({ color });
const box = (w, h, d, color, x = 0, y = 0, z = 0) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material(color));
    m.position.set(x, y, z);
    return m;
};
const tube = (r, h, color, x, y, z, top = r) => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(top, r, h, 14), material(color));
    m.position.set(x, y, z);
    return m;
};
const wheel = (r, x, z, color = '#4a3526') => {
    const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, .016, 16), material(color));
    m.rotation.z = Math.PI / 2;
    m.position.set(x, r, z);
    return m;
};
const group = (...parts) => { const g = new THREE.Group(); parts.forEach(p => g.add(p)); return g; };

/** The Mosel of 1872: iron hull, straight bow, one funnel, two masts rigged for sail */
function steamship() {
    const outline = new THREE.Shape(), w = .062;
    outline.moveTo(0, .5);
    outline.bezierCurveTo(w * .5, .42, w, .3, w, .16);
    outline.lineTo(w, -.32);
    outline.bezierCurveTo(w, -.44, w * .6, -.5, 0, -.5);
    outline.bezierCurveTo(-w * .6, -.5, -w, -.44, -w, -.32);
    outline.lineTo(-w, .16);
    outline.bezierCurveTo(-w, .3, -w * .5, .42, 0, .5);
    const deck = (h, color, y, k = 1) => {
        const m = new THREE.Mesh(new THREE.ExtrudeGeometry(outline, { depth: h, bevelEnabled: false, curveSegments: 10 }), material(color));
        m.rotation.x = -Math.PI / 2; // the outline's +y becomes −z
        m.rotation.z = Math.PI;      // and turns to face +z
        m.scale.set(k, k, 1);
        m.position.y = y;
        return m;
    };
    const ship = group(deck(.018, '#8c3a2a', 0, .985), deck(.1, '#23211f', .018), deck(.006, '#b89a6a', .118), box(.07, .034, .36, '#efe6d2', 0, .141, .02), box(.05, .024, .12, '#d9c8a4', 0, .17, .1));
    ship.add(tube(.025, .17, '#2b2623', 0, .24, .02, .023), tube(.0265, .024, '#b9a27a', 0, .275, .02));
    for (const [z, h] of [[.27, .42], [-.25, .4]]) {
        const mast = tube(.0065, h, '#7a5a38', 0, .12 + h / 2, z, .003);
        mast.rotation.x = -.05;
        ship.add(mast);
        for (const [y, w2] of [[.55, .2], [.75, .15], [.9, .1]]) {
            ship.add(box(w2, .006, .006, '#7a5a38', 0, .12 + h * y, z - h * y * .05));
            ship.add(box(w2 * .86, .012, .012, '#efe8d8', 0, .113 + h * y, z - h * y * .05)); // furled sail
        }
    }
    const spar = tube(.004, .1, '#7a5a38', 0, .13, .53, .003);
    spar.rotation.x = 1.25;
    ship.add(spar);
    for (const z of [-.12, -.02, .08, .18]) ship.add(box(.012, .012, .05, '#f3ecdc', .056, .15, z), box(.012, .012, .05, '#f3ecdc', -.056, .15, z));
    return ship;
}

function train() {
    const g = group();
    const engine = group(box(.075, .02, .26, '#2a2624', 0, .045, 0), box(.09, .1, .08, '#7a2f22', 0, .105, -.08), box(.1, .01, .1, '#2a2624', 0, .16, -.08));
    const boiler = tube(.034, .19, '#35302c', 0, .085, .045);
    boiler.rotation.x = Math.PI / 2;
    engine.add(boiler, tube(.012, .07, '#2a2624', 0, .145, .11, .026), tube(.014, .03, '#b98a3a', 0, .128, .04), box(.07, .03, .03, '#7a2f22', 0, .03, .155));
    for (const z of [-.08, -.01]) engine.add(wheel(.033, .04, z, '#8c3a2a'), wheel(.033, -.04, z, '#8c3a2a'));
    for (const z of [.07, .12]) engine.add(wheel(.018, .036, z), wheel(.018, -.036, z));
    engine.position.z = .36;
    g.add(engine, box(.078, .055, .1, '#3c332c', 0, .066, .15), box(.06, .02, .08, '#1d1a18', 0, .098, .15));
    for (const z of [-.06, -.34]) {
        g.add(box(.082, .08, .24, '#a8763a', 0, .085, z), box(.088, .014, .25, '#4a3a2c', 0, .132, z), box(.05, .012, .22, '#5a4736', 0, .145, z), box(.084, .022, .2, '#f0dfae', 0, .098, z));
        for (const d of [-.08, .08]) g.add(wheel(.018, .036, z + d), wheel(.018, -.036, z + d));
    }
    return g;
}

function wagon() {
    const horse = x => {
        const h = group(box(.05, .06, .17, '#7d5636', 0, .13, 0), box(.035, .08, .04, '#7d5636', 0, .185, .09), box(.03, .035, .075, '#7d5636', 0, .215, .125), box(.012, .07, .03, '#3a271a', 0, .13, -.095));
        for (const [dx, dz] of [[.016, .065], [-.016, .065], [.016, -.065], [-.016, -.065]]) h.add(box(.014, .1, .016, '#5f4129', dx, .05, dz));
        h.position.set(x, 0, .3);
        return h;
    };
    const cart = group(box(.15, .012, .42, '#8a6a42', 0, .1, -.17));
    for (const side of [-1, 1]) {
        const rail = box(.01, .075, .42, '#9b7a4e', side * .085, .15, -.17);
        rail.rotation.z = -side * .25;
        cart.add(rail);
    }
    cart.add(box(.11, .05, .12, '#c8b48c', 0, .135, -.27), box(.09, .06, .09, '#6d7f8c', .01, .14, -.13), box(.08, .045, .08, '#a35b45', -.02, .132, -.03));
    // the driver and a passenger
    for (const [x, z, c] of [[.03, .02, '#38434f'], [-.035, -.08, '#7c4038']]) {
        const head = new THREE.Mesh(new THREE.SphereGeometry(.02, 10, 8), material('#d9b48f'));
        head.position.set(x, .245, z);
        cart.add(box(.04, .065, .035, c, x, .195, z), head);
    }
    for (const x of [.095, -.095]) cart.add(wheel(.07, x, -.3), wheel(.058, x, -.04));
    cart.add(box(.01, .01, .26, '#6b4f30', 0, .09, .14));
    return group(cart, horse(.045), horse(-.045));
}

function iceberg() {
    const g = group();
    for (const [r, h, x, z, turn] of [[.2, .62, 0, 0, .3], [.16, .36, .17, .05, 1.1], [.13, .26, -.16, -.06, 2]]) {
        const m = new THREE.Mesh(new THREE.ConeGeometry(r, h, 7, 1), material('#eef6f7'));
        m.material.flatShading = true;
        m.material.emissive.set('#5d6f75'); // light through the ice
        m.position.set(x, h / 2 - .02, z);
        m.rotation.y = turn;
        g.add(m);
    }
    return g;
}

const builders = { ship: steamship, rail: train, wagon, iceberg };
export function model(kind, pale = false) {
    const g = builders[kind]();
    // Where no record gives the way, the traveler is a plain paper model
    if (pale) g.traverse(m => { if (m.isMesh) m.material = m.material.color.getHSL({}).l < .25 ? material('#a3937a') : material('#d8c8a8'); });
    g.traverse(m => { m.renderOrder = 30; });
    g.matrixAutoUpdate = false;
    const holder = new THREE.Group();
    holder.add(g);
    g.matrixAutoUpdate = true;
    return holder;
}
