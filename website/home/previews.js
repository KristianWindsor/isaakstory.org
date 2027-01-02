// A picture of the homepage comes to life while the mouse rests on it, or, without a mouse, while it is the picture in
// view: the Mosel sails on, a comparison's divider follows the mouse or sweeps across by itself, and the family tree
// and the border globe play a short film. index.php loads this module once the page, its pictures and the pages behind
// its entries are in. Until a picture comes to life, its preview stays out of the page. See docs/homepage.md.

// The Mosel in the header painting, in its pixels: the sea and sky behind her, and the ship with her smoke and foam
const PAINTING = 2100, SEA = [542, 324, 780, 264], SHIP = [555, 337, 750, 235];
// She comes out from behind the bushes on the shore of Europe and sails on behind the hills of Dakota. She fades in
// and out quickly while the land hides most of her hull, and the next crossing begins just before the last one ends.
// Her home in the painting is 300 pixels from where a crossing starts. KNOTS are pixels of the painting a second.
const CROSSING = 530, RISE = 30, SET = 40, NEXT = CROSSING - 10, HOME = 300, KNOTS = 52;
// The land in front of her, as outlines in the painting
const SHORES = [
    [[380, 460], [545, 476], [592, 490], [625, 495], [665, 497], [688, 512], [690, 530], [660, 538], [600, 545], [560, 560], [380, 600]],
    [[1355, 530], [1362, 524], [1405, 511], [1450, 503], [1455, 496], [1520, 497], [1600, 505], [1700, 505], [1700, 640], [1600, 630],
        [1540, 601], [1500, 586], [1460, 566], [1430, 551], [1390, 536]],
];
const FADE = 450; // the fade back to the still picture in home.css
// Without a mouse, the picture that plays is the one nearest a line a third of the way down the screen, of those at
// least 60% in view, once it has been that for a moment, as YouTube does on a phone
const LINE = 0.3, SEEN = 0.6, DWELL = 400;

let previews, loading = false, stopped;
// A mouse or a pen follows the pointer, and a finger on the screen, or no pointer at all, the scrolling
let mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
let x = -1, y = -1, queued = false, candidate = null, since = 0, chosen = null;

/** Which picture is to play: under the mouse, or in view. */
function look() {
    if (!mouse) {
        let best = null, nearest = Infinity;
        for (const preview of previews) {
            const r = preview.box.getBoundingClientRect(), off = Math.abs((r.top + r.bottom) / 2 - innerHeight * LINE);
            if ((Math.min(r.bottom, innerHeight) - Math.max(r.top, 0)) / r.height >= SEEN && off < nearest) [best, nearest] = [preview, off];
        }
        const now = performance.now();
        if (best !== candidate) {
            [candidate, since] = [best, now];
            if (best) setTimeout(follow, DWELL + 20);
        }
        chosen = candidate && now - since >= DWELL ? candidate : null;
    }
    for (const preview of previews) preview.check();
}
// Once a frame at most
const follow = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(() => {
        queued = false;
        look();
    });
};

/** Start with the mouse where the page last saw it, perhaps already on a picture. */
export function start(pointer) {
    stopped = new AbortController();
    if (!previews) {
        previews = [...document.querySelectorAll('.crossing, .still')].map(box => box.matches('.crossing') ? voyage(box)
            : box.dataset.film ? film(box) : compare(box));
        if (pointer) ({ x, y } = pointer);
        addEventListener('pointermove', e => {
            if (e.pointerType === 'touch') return;
            if (!mouse) candidate = chosen = null;
            mouse = true;
            ({ clientX: x, clientY: y } = e);
            follow();
        }, { passive: true });
        addEventListener('pointerdown', e => {
            if (e.pointerType !== 'touch') return;
            mouse = false;
            x = y = -1;
            follow();
        }, { passive: true });
        // The page can also scroll under a mouse that stays where it is, and a hidden tab draws no frames
        addEventListener('scroll', follow, { passive: true });
        document.addEventListener('pointerout', follow);
        document.addEventListener('visibilitychange', look);
        addEventListener('pagehide', () => {
            x = y = -1;
            candidate = chosen = null;
            for (const preview of previews) preview.check();
        });
        look();
    }
    next();
}

// A click on a link needs the whole connection for its page
export function pause() {
    stopped?.abort();
}

/** Fetch the previews one at a time, in the order of the page, the one under the pointer first. */
async function next() {
    if (loading) return;
    loading = true;
    for (let preview; !stopped.signal.aborted && (preview = previews.find(p => p.inside && !p.ready) ?? previews.find(p => !p.ready));) {
        const { signal } = stopped;
        try {
            await preview.load(signal);
            preview.ready = true;
            // A pointer that is already there brings it to life at once, in the state that its place asks for
            if (preview.inside) {
                preview.inside = false;
                preview.check();
            }
        } catch {
            // Stopped by a click, to try again on the way back, or missing: then the still picture stays
            if (!signal.aborted) preview.ready = preview.broken = true;
        }
    }
    loading = false;
}

async function fetched(address, signal) {
    const response = await fetch(address, { priority: 'low', signal });
    if (!response.ok) throw new Error(`${address}: ${response.status}`);
    return URL.createObjectURL(await response.blob());
}
async function picture(address, signal, className) {
    const image = new Image();
    image.src = await fetched(address, signal);
    image.className = className;
    image.alt = '';
    await image.decode();
    return image;
}

/** The layers of a preview, over its picture. They take part in the page only while they show. */
function layer(box, ...children) {
    const div = document.createElement('div');
    let hiding;
    div.className = 'preview';
    div.setAttribute('aria-hidden', 'true');
    div.append(...children);
    box.append(div);
    return {
        div,
        show(fade = true) {
            clearTimeout(hiding);
            div.classList.add('live');
            if (fade) div.getBoundingClientRect(); // so that the fade starts from nothing
            div.classList.add('on');
        },
        hide(then) {
            div.classList.remove('on');
            clearTimeout(hiding);
            hiding = setTimeout(() => { div.classList.remove('live'); then?.(); }, FADE);
        },
    };
}

/**
 * Each preview plays while its picture is the one chosen. The link of an entry covers the whole entry, so the mouse is
 * compared with the picture's place, as long as it is over the entry or the header at all.
 */
function watched(box, preview) {
    const area = box.closest('.entry, header');
    preview.check = () => {
        const r = box.getBoundingClientRect();
        const inside = !document.hidden && (mouse ? area.matches(':hover') && x >= r.left && x < r.right && y >= r.top && y < r.bottom
            : chosen === preview);
        const usable = preview.ready && !preview.broken;
        if (inside !== preview.inside) {
            preview.inside = inside;
            if (usable) inside ? preview.enter() : preview.leave();
            else if (inside) next();
        }
        if (inside && usable && mouse) preview.move?.((x - r.left) / r.width);
    };
    return Object.assign(preview, { box, inside: false, ready: false });
}

// One loop of frames serves every preview that is moving, and stops when none is
const running = new Set();
let last;
function animate(preview) {
    if (!running.size) requestAnimationFrame(tick);
    running.add(preview);
}
function tick(now) {
    const dt = Math.min(64, now - (last ?? now - 16));
    last = now;
    for (const preview of running) if (!preview.frame(dt)) running.delete(preview);
    if (running.size) requestAnimationFrame(tick);
    else last = undefined;
}

/**
 * The photograph and the 3D town, or the map of 1880 and today: the divider follows the mouse across the picture.
 * Without a mouse it sweeps slowly to either side and back, starting gently from where it stands.
 */
function compare(box) {
    const rest = +box.dataset.split, reach = Math.min(rest, 100 - rest) - 12;
    let split = rest, aim = rest, left, right, divider, shown, sweep = null;
    const draw = () => {
        left.style.clipPath = `inset(0 ${100 - split}% 0 0)`;
        right.style.clipPath = `inset(0 0 0 ${split}%)`;
        divider.style.transform = `translateX(${split - rest}%)`;
    };
    return watched(box, {
        async load(signal) {
            [left, right, divider] = await Promise.all(['left', 'right', 'divider'].map(side => picture(box.dataset[side], signal, side)));
            shown = layer(box, left, right, divider);
            draw();
        },
        // At rest the layers are the still picture, so they come and go at once
        enter() {
            draw();
            shown.show(false);
            sweep = mouse ? null : performance.now();
            animate(this);
        },
        move(at) {
            sweep = null;
            aim = Math.min(100, Math.max(0, at * 100));
            animate(this);
        },
        leave() {
            sweep = null;
            aim = rest;
            animate(this);
        },
        // The divider glides after its aim and stops when it has caught up, or goes when it is back at rest
        frame(dt) {
            if (sweep !== null) {
                const t = (performance.now() - sweep) / 1000;
                aim = rest - reach * Math.sin(2 * Math.PI * t / 7) * Math.min(1, t / 0.8);
            }
            split += (aim - split) * (1 - Math.exp(-dt / 85));
            const there = Math.abs(aim - split) < 0.05;
            if (there) split = aim;
            draw();
            if (there && !this.inside) shown.div.classList.remove('on', 'live');
            return sweep !== null || !there;
        },
    });
}

/** The family tree turning, or the border globe through the years: a film that starts on the still picture. */
function film(box) {
    let video, shown, year;
    // The border globe shows a year a frame, from the still picture's year to the last one and round again from the first
    const [first, final, from, pace] = box.dataset.years?.split(' ').map(Number) ?? [];
    const count = n => {
        year.textContent = first + (from - first + Math.round(n)) % (final - first + 1);
    };
    const each = (_, { mediaTime }) => {
        if (year) count(mediaTime * pace);
        if (!video.paused) video.requestVideoFrameCallback(each);
    };
    return watched(box, {
        async load(signal) {
            video = document.createElement('video');
            Object.assign(video, { muted: true, loop: true, playsInline: true, preload: 'auto', disablePictureInPicture: true });
            video.setAttribute('muted', ''); // for Safari, which plays a film without a click only if it is silent
            const loaded = new Promise((done, failed) => {
                video.addEventListener('loadedmetadata', done, { once: true });
                video.addEventListener('error', failed, { once: true });
                setTimeout(() => failed(new Error(`${box.dataset.film} didn't load`)), 30000);
            });
            video.src = await fetched(box.dataset.film, signal);
            const parts = [video];
            if (first) {
                year = document.createElement('span');
                year.className = 'year';
                count(0);
                parts.push(year);
            }
            shown = layer(box, ...parts);
            await loaded;
        },
        enter() {
            // The film fades in once its first frame, which is the still picture, is on screen
            shown.div.classList.add('live');
            const play = video.play();
            const appear = () => { if (this.inside) shown.show(); };
            if (video.requestVideoFrameCallback) video.requestVideoFrameCallback((now, frame) => { appear(); each(now, frame); });
            else {
                const follow = () => {
                    if (year) count(video.currentTime * pace);
                    if (!video.paused) requestAnimationFrame(follow);
                };
                play.then(() => { appear(); follow(); });
            }
            play.catch(() => { if (this.inside) shown.hide(); });
        },
        leave() {
            video.pause();
            // Start again from the still picture next time, once the film has faded
            shown.hide(() => {
                video.currentTime = 0;
                if (year) count(0);
            });
        },
    });
}

/** The Mosel sails on across the header, with the sea and sky that she hid painted in behind her. */
function voyage(box) {
    const place = (element, [x, y, w, h]) => Object.assign(element.style, {
        left: `${x / PAINTING * 100}%`, top: `${y / (PAINTING / 3) * 100}%`, width: `${w / PAINTING * 100}%`, height: `${h / (PAINTING / 3) * 100}%`,
    });
    let shown, ships, sailed = HOME, speed = 0, clock = 0, sailing = false;
    const moor = () => {
        sailed = HOME;
        speed = clock = 0;
        for (const [i, ship] of ships.entries()) Object.assign(ship.style, { transform: '', opacity: i ? 0 : 1 });
    };
    return watched(box, {
        async load(signal) {
            const [sea, ship] = await Promise.all([picture(box.dataset.sea, signal, 'sea'), picture(box.dataset.ship, signal, 'ship')]);
            ships = [ship, ship.cloneNode()];
            place(sea, SEA);
            for (const s of ships) place(s, SHIP);
            // The land on either shore is the painting itself, cut to the outline of the shore
            const painting = box.querySelector('img'), shores = SHORES.map(outline => {
                const shore = new Image();
                shore.src = painting.currentSrc;
                shore.className = 'shore';
                shore.alt = '';
                shore.style.clipPath = `polygon(${outline.map(([x, y]) => `${x / PAINTING * 100}% ${y / (PAINTING / 3) * 100}%`).join(', ')})`;
                return shore;
            });
            await Promise.all(shores.map(shore => shore.decode()));
            shown = layer(box, sea, ...ships, ...shores);
            moor();
        },
        enter() {
            sailing = true;
            shown.show();
            animate(this);
        },
        leave() {
            // She sails on while the painting comes back, then waits at home
            shown.hide(() => { sailing = false; moor(); });
        },
        frame(dt) {
            if (!sailing) return false;
            // She gathers way gently and rolls a little on the swell
            clock += dt / 1000;
            speed += (KNOTS - speed) * (1 - Math.exp(-dt / 900));
            sailed += speed * dt / 1000;
            const k = box.clientWidth / PAINTING, round = Math.floor(sailed / NEXT);
            const bob = Math.sin(clock * Math.PI * 1.1), roll = Math.sin(clock * Math.PI * 1.1 + 1);
            for (const n of [round, round - 1]) {
                const ship = ships[((n % 2) + 2) % 2], on = sailed - n * NEXT;
                if (on < 0 || on > CROSSING) {
                    ship.style.opacity = 0;
                    continue;
                }
                ship.style.transform = `translate(${(on - HOME) * k}px, ${bob * 1.6 * k}px) rotate(${roll * 0.35}deg)`;
                ship.style.opacity = Math.min(1, on / RISE, (CROSSING - on) / SET);
            }
            return true;
        },
    });
}
