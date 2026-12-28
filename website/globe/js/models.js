// Travelers face +z, with their feet on y = 0. A vehicle is about one unit long.
import * as THREE from '../../eureka/vendor/three-0.188.0.min.js';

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
const group = (...parts) => { const g = new THREE.Group(); parts.forEach(p => g.add(p)); return g; };
const both = [-1, 1];

function oval(w, h, d, color, x, y, z) {
    const m = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), material(color));
    m.scale.set(w / 2, h / 2, d / 2);
    m.position.set(x, y, z);
    return m;
}

// Attach the pose to the joint that owns it. The clock is in seconds.
function wheel(r, x, z, color = '#713f24', speed = .42) {
    const rim = new THREE.Mesh(new THREE.TorusGeometry(r * .91, r * .09, 6, 20), material('#38281e'));
    rim.rotation.y = Math.PI / 2;
    const hub = tube(.17 * r, .022, '#ca984f', 0, 0, 0);
    hub.rotation.z = Math.PI / 2;
    const g = group(rim, hub);
    for (let i = 0; i < 4; i++) {
        const spoke = box(.01, r * 1.8, r * .1, color);
        spoke.rotation.x = i * Math.PI / 4;
        g.add(spoke);
    }
    g.position.set(x, r, z);
    g.pose = t => { g.rotation.x = t * speed / r; };
    return g;
}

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
    engine.add(box(.094, .032, .047, '#f9d78a', 0, .125, -.08), box(.032, .03, .02, '#ffd886', 0, .115, .143));
    for (const side of both) {
        for (const z of [-.08, -.01]) engine.add(wheel(.033, side * .04, z, '#b34830'));
        for (const z of [.07, .12]) engine.add(wheel(.018, side * .036, z));
        const rod = box(.008, .009, .085, '#e4c492', side * .052, .033, -.045);
        rod.pose = t => {
            const a = t * .42 / .033 + side * Math.PI / 4;
            rod.position.setY(.033 + .017 * Math.cos(a)).setZ(-.045 + .017 * Math.sin(a));
        };
        engine.add(rod);
    }
    engine.position.z = .36;
    g.add(engine, box(.078, .055, .1, '#3c332c', 0, .066, .15), box(.06, .02, .08, '#1d1a18', 0, .098, .15));
    for (const side of both) for (const z of [.12, .18]) g.add(wheel(.018, side * .036, z));
    for (const z of [-.06, -.34]) {
        g.add(box(.082, .08, .24, '#a8763a', 0, .085, z), box(.088, .014, .25, '#4a3a2c', 0, .132, z), box(.05, .012, .22, '#5a4736', 0, .145, z), box(.084, .022, .2, '#f0dfae', 0, .098, z));
        for (let i = -3; i <= 3; i++) g.add(box(.086, .024, .007, '#623827', 0, .098, z + .03 * i));
        for (const d of [-.08, .08]) g.add(wheel(.018, .036, z + d), wheel(.018, -.036, z + d));
    }
    return g;
}

// Coat, neckerchief and a felt hat. Origin at the waist, in units of a person's height.
function traveler(coat) {
    return group(
        tube(.125, .3, coat, 0, .14, 0, .106),
        tube(.093, .052, '#a73e23', 0, .286, 0),
        oval(.158, .206, .177, '#d89966', 0, .392, .012),
        oval(.15, .17, .115, '#523323', 0, .411, -.037),
        tube(.148, .022, '#3d3023', 0, .457, .011),
        tube(.092, .085, '#493525', 0, .506, .011, .072),
    );
}

function walker(cart = false) {
    const body = traveler('#355166'), stride = cart ? .31 : .48;
    body.rotation.x = cart ? .19 : .095;
    body.add(box(.194, .234, .127, '#8e4d29', 0, .167, -.145), tube(.045, .222, '#e0c192', 0, .314, -.142));
    body.children.at(-1).rotation.z = Math.PI / 2;
    const person = group(body);
    for (const side of both) {
        const arm = group(oval(.085, .31, .099, '#355166', 0, -.124, 0), oval(.069, .095, .07, '#d89966', 0, -.3, .022));
        arm.position.set(side * .122, .247, 0);
        arm.pose = t => { arm.rotation.x = cart ? .52 : -.45 * side * Math.sin(t * 6); };
        body.add(arm);

        const shin = group(box(.081, .205, .083, '#3f3027', 0, -.095, 0), box(.09, .064, .148, '#2b211d', 0, -.195, .026));
        shin.position.y = -.218;
        const leg = group(oval(.104, .285, .129, '#735135', 0, -.098, 0), shin);
        leg.position.set(side * .055, 0, 0);
        leg.pose = t => {
            const a = side * Math.sin(t * 6);
            leg.rotation.x = stride * a;
            shin.rotation.x = .69 * Math.max(0, -side * Math.cos(t * 6));
        };
        person.add(leg);
    }
    person.pose = t => { person.position.y = (.443 - .038 * Math.sin(t * 6) ** 2) * person.scale.y; };
    if (!cart) return person;

    person.scale.setScalar(.62);
    person.position.z = .267;
    const barrow = group(person, box(.24, .088, .357, '#87512e', 0, .195, -.198),
        box(.209, .113, .22, '#bf945a', 0, .29, -.23), oval(.156, .135, .183, '#a6aaa2', 0, .31, -.087));
    for (const side of both) {
        const shaft = box(.019, .022, .557, '#553321', .083 * side, .194, -.087);
        shaft.rotation.x = -.135;
        barrow.add(shaft, wheel(.136, side * .144, -.217));
    }
    return barrow;
}

function animal(ox, side) {
    const coat = ox ? '#914a27' : side > 0 ? '#6b3924' : '#93512a', dark = '#38231d';
    const body = group(oval(.092, .099, .209, coat, 0, .139, 0));
    const neck = group(oval(.061, .137, .071, coat, 0, .044, 0),
        oval(.058, .088, .068, coat, 0, .101, .022),
        oval(.05, .047, .068, ox ? '#d39b78' : dark, 0, .072, .054));
    neck.position.set(0, .153, .073);
    if (!ox) neck.add(oval(.031, .122, .035, dark, 0, .064, -.028));
    for (const s of both) {
        const ear = tube(.009, .032, coat, .016 * s, .149, .016, .002);
        ear.rotation.z = -s * .27;
        neck.add(ear);
        if (ox) {
            const horn = tube(.011, .054, '#f4e5bd', .042 * s, .139, .017, .002);
            horn.rotation.z = -s * 1.15;
            neck.add(horn);
        }
        neck.add(oval(.009, .011, .011, dark, s * .027, .11, .036));
    }
    neck.pose = t => { neck.rotation.x = (ox ? 1.08 : .45) + .065 * Math.sin(t * 10 + side); };
    const tail = oval(.025, .129, .026, dark, 0, .112, -.107);
    tail.rotation.x = .26;
    tail.pose = t => { tail.rotation.z = .22 * Math.sin(t * 4 + side); };
    body.add(neck, tail);
    for (const x of both) for (const z of both) {
        const lower = group(box(.016, .054, .017, coat, 0, -.027, 0), box(.021, .02, .027, dark, 0, -.056, .003));
        lower.position.y = -.064;
        const leg = group(oval(.026, .097, .036, coat, 0, -.024, 0), lower);
        leg.position.set(x * .027, .129, z * .064);
        leg.pose = t => {
            // Opposite legs advance together, with a shorter stride under the yoke.
            const a = (ox ? 5 : 7) * t + side + (x === z ? Math.PI : 0);
            leg.rotation.x = (ox ? .31 : .47) * Math.sin(a);
            lower.rotation.x = z * .62 * Math.max(0, -Math.cos(a));
        };
        body.add(leg);
    }
    return body;
}

function rider() {
    const horse = animal(false, 0), person = traveler('#274459');
    person.scale.setScalar(.26);
    person.rotation.x = .09;
    person.pose = t => { person.position.y = .196 + .005 * Math.sin(t * 14); };
    horse.add(box(.105, .031, .096, '#872e1c', 0, .181, -.012), person);
    for (const s of both) {
        const arm = box(.022, .025, .091, '#274459', .033 * s, .234, .045);
        arm.rotation.x = .52;
        const rein = box(.005, .005, .126, '#41291a', .036 * s, .218, .127);
        rein.rotation.x = -.16;
        horse.add(arm, rein, box(.025, .07, .036, '#855732', .054 * s, .164, .013),
            box(.022, .058, .029, '#2f211c', .056 * s, .117, .006));
    }
    return horse;
}

function wagon(ox = false) {
    const cart = group(box(.17, .027, .418, '#593420', 0, .107, -.17),
        box(.158, .078, .4, '#ac6b35', 0, .151, -.17), box(.014, .016, .329, '#5d3820', 0, .105, .18));
    if (ox) {
        // A canvas tilt with a rounded roof and open ends.
        const roof = new THREE.Mesh(new THREE.CylinderGeometry(.098, .098, .353, 14, 1, true, 0, Math.PI), material('#ffebc6'));
        roof.rotation.z = Math.PI / 2;
        roof.rotation.y = Math.PI / 2;
        roof.position.set(0, .224, -.206);
        cart.add(roof, box(.182, .09, .347, '#f0d7a8', 0, .2, -.206), box(.136, .063, .35, '#775036', 0, .222, -.206));
        for (const z of [-.38, -.265, -.15, -.035]) {
            const bow = new THREE.Mesh(new THREE.TorusGeometry(.098, .0055, 6, 16, Math.PI), material('#c69e72'));
            bow.position.set(0, .224, z);
            cart.add(bow);
        }
    } else {
        cart.add(box(.124, .074, .118, '#d4b583', 0, .212, -.286), box(.13, .064, .101, '#647985', 0, .212, -.161));
        const passenger = traveler('#944430');
        passenger.scale.setScalar(.24);
        passenger.position.set(-.038, .19, -.069);
        cart.add(passenger);
    }
    const driver = traveler('#334b5f');
    driver.scale.setScalar(.245);
    driver.position.set(.022, .19, .011);
    cart.add(driver, box(.236, .016, .024, ox ? '#b77e3f' : '#54311d', 0, .158, .343));
    for (const s of both) {
        const h = animal(ox, s);
        h.position.set(s * .063, 0, .281);
        const trace = box(.007, .009, .336, '#5c3925', s * .094, .153, .179);
        cart.add(h, trace, wheel(.081, s * .102, -.302), wheel(.065, s * .102, -.054));
    }
    return cart;
}

function ferry(steam) {
    const hull = (length, z) => group(box(.28, .06, length, '#493931', 0, .034, z),
        box(.31, .018, length, '#c49359', 0, .073, z));
    const barge = hull(steam ? .42 : .78, steam ? -.265 : 0);
    for (const s of both) barge.add(box(.013, .05, steam ? .42 : .78, '#704126', s * .148, .103, steam ? -.265 : 0));
    if (!steam) {
        const load = wagon(true);
        load.scale.setScalar(.79);
        load.position.y = .084;
        barge.add(load);
        return barge;
    }
    const tug = hull(.436, .247);
    tug.add(box(.19, .103, .315, '#f5dbab', 0, .129, .239), box(.209, .02, .33, '#743b22', 0, .19, .239),
        box(.124, .064, .092, '#fcf1d5', 0, .223, .34), tube(.029, .177, '#393231', 0, .272, .15),
        box(.012, .012, .1, '#73502a', 0, .069, -.012));
    for (const s of both) {
        const paddle = wheel(.089, s * .153, .22, '#b44824');
        paddle.position.y = .071;
        tug.add(paddle);
        barge.add(box(.105, .092, .212, '#a46e37', s * .059, .122, -.294));
    }
    return group(tug, barge);
}

function tender() {
    const boat = group(box(.246, .067, .67, '#323838', 0, .043, 0),
        oval(.247, .13, .84, '#323838', 0, .057, 0), oval(.27, .034, .862, '#c49359', 0, .095, 0),
        tube(.027, .175, '#332d28', 0, .273, -.15), box(.16, .084, .118, '#f6ead7', 0, .155, .18),
        box(.13, .119, .177, '#efdcaf', 0, .166, -.189),
        box(.185, .024, .211, '#514338', 0, .232, -.189), box(.15, .026, .096, '#4c4640', 0, .176, .18));
    for (const s of both) {
        const person = traveler(s > 0 ? '#2e495b' : '#8b3624');
        person.scale.setScalar(.2);
        person.position.set(s * .067, .11, -.01);
        boat.add(person);
    }
    return boat;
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

const builders = {
    ship: steamship, rail: train, wagon, oxwagon: () => wagon(true), rider,
    walk: walker, handcart: () => walker(true), tender, ferry: () => ferry(false), steamer: () => ferry(true), iceberg,
};

export function model(kind) {
    const g = builders[kind](), joints = [];
    g.traverse(m => {
        if (m.pose) joints.push(m);
        // Draw above the route ribbons, still using depth within the model.
        if (m.material) m.material.transparent = true;
        m.renderOrder = 30;
    });
    const holder = group(g);
    holder.pose = time => { for (const joint of joints) joint.pose(time); };
    return holder;
}
