// Each homepage preview runs only while its picture is active. On touchscreens the reader's
// scroll chooses a picture. With a pointer the reader can also steer the comparisons.
const FADE = 450; // the fade back to the still picture in home.css
// Without a mouse, the picture that plays is the one nearest a line a third of the way down the screen, of those at
// least 60% in view, once it has been that for a moment, as YouTube does on a phone
const LINE = 0.3, SEEN = 0.6, DWELL = 400;

let previews, loading = false, stopped;
// A mouse or a pen follows the pointer, and a finger on the screen, or no pointer at all, the scrolling
let mouse = matchMedia('(hover: hover) and (pointer: fine)').matches;
let focused = null, x = -1, y = -1, queued = false, candidate = null, since = 0, chosen = null;

/** Which picture is to play: under the mouse, or in view. */
function look() {
    if (!mouse && !focused) {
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
    if (!document.hidden) next();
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
        previews = [...document.querySelectorAll('.crossing, .still')].map(box => {
            if (box.matches('.crossing')) return voyage(box);
            if (box.dataset.split) return compare(box);
            if (box.dataset.film) return film(box);
            if (box.hasAttribute('data-zoom')) return tree(box);
            return book(box);
        });
        if (pointer) ({ x, y } = pointer);
        focused = document.querySelector('.entry a:focus-visible')?.closest('.entry');
        addEventListener('pointermove', e => {
            if (e.pointerType === 'touch') return;
            if (!mouse) candidate = chosen = null;
            focused = null;
            mouse = true;
            ({ clientX: x, clientY: y } = e);
            follow();
        }, { passive: true });
        addEventListener('pointerdown', e => {
            if (e.pointerType !== 'touch') return;
            focused = null;
            mouse = false;
            x = y = -1;
            follow();
        }, { passive: true });
        document.addEventListener('focusin', ({ target }) => {
            focused = target.matches('.entry a:focus-visible') ? target.closest('.entry') : null;
            follow();
        });
        document.addEventListener('focusout', () => {
            focused = null;
            follow();
        });
        // The page can also scroll under a mouse that stays where it is, and a hidden tab draws no frames
        addEventListener('scroll', follow, { passive: true });
        addEventListener('resize', follow, { passive: true });
        document.addEventListener('pointerout', follow);
        document.addEventListener('visibilitychange', look);
        addEventListener('pagehide', () => {
            x = y = -1;
            focused = candidate = chosen = null;
            pause();
        });
    }
    look();
}

// A click on a link needs the whole connection for its page
export function pause() {
    stopped?.abort();
    for (const preview of previews ?? []) preview.check();
}

/** Fetch only nearby pictures, one at a time, giving the active one priority. */
async function next() {
    if (loading) return;
    loading = true;
    while (!stopped.signal.aborted && !document.hidden) {
        const preview = previews.find(p => p.inside && !p.ready) ?? previews.find(p => p.near && !p.ready);
        if (!preview) break;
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
        show() {
            clearTimeout(hiding);
            div.classList.add('live');
            div.getBoundingClientRect(); // so that the fade starts from nothing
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
 * The two comparisons play over the whole entry, including its text, caption and padding.
 * Only movement within the image steers a divider. The other previews use the picture alone.
 */
function watched(box, preview) {
    const area = box.closest('.entry, header');
    preview.check = () => {
        const r = box.getBoundingClientRect();
        preview.near = r.top < innerHeight * 1.25 && r.bottom > -innerHeight * .25;
        const onPicture = x >= r.left && x < r.right && y >= r.top && y < r.bottom;
        const over = mouse ? area.matches(':hover') && (onPicture || box.hasAttribute('data-split')) : chosen === preview;
        const inside = !document.hidden && !stopped.signal.aborted && (focused ? area === focused && r.bottom > 0 && r.top < innerHeight : over);
        const usable = preview.ready && !preview.broken;
        if (inside !== preview.inside) {
            preview.inside = inside;
            if (usable) inside ? preview.enter() : preview.leave();
        }
        if (inside && usable && mouse && !focused && onPicture) preview.move?.((x - r.left) / r.width);
    };
    return Object.assign(preview, { box, inside: false, ready: !preview.load });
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

const ease = t => (1 - Math.cos(Math.PI * Math.max(0, Math.min(1, t)))) / 2;

/** A silent film over the matching still. Keep the still until playback actually starts. */
async function movie(address, signal, loop = false) {
    const video = document.createElement('video');
    Object.assign(video, { muted: true, loop, playsInline: true, preload: 'auto', disablePictureInPicture: true });
    video.setAttribute('muted', '');
    video.src = await fetched(address, signal);
    video.addEventListener('playing', () => { if (!video.paused) video.classList.add('playing'); });
    video.addEventListener('error', () => video.classList.remove('playing'));
    return video;
}

/** A comparison is still a slider whenever the mouse moves. At rest, reveal the photograph
 * and fly up from the photographer's tripod, or trace the same field across both maps. */
function compare(box) {
    const rest = +box.dataset.split, town = box.dataset.flight;
    let split = rest, aim = rest, start = rest, zoom = 0, cursor, time, left, right, divider, shown, flight, outline;
    function draw() {
        left.parentElement.style.clipPath = `inset(0 ${100 - split}% 0 0)`;
        divider.style.transform = `translateX(${split - rest}%)`;
    }
    function land(t, dt) {
        // The farm's corners match in both 960 × 720 images. Keep the divider at screen scale.
        zoom += (ease(t / 1.5) * ease((6 - t) / 1.35) - zoom) * (1 - Math.exp(-dt / 115));
        left.style.transform = right.style.transform = outline.style.transform = `scale(${1 + .65 * zoom})`;
        outline.style.opacity = ease((t - .6) / .4) * ease((5.4 - t) / .65);
        outline.firstElementChild.style.strokeDashoffset = 1 - ease((t - .6) / 1.65);
    }
    function stopFlight() {
        if (!flight) return;
        flight.pause();
        flight.classList.remove('playing');
    }
    return watched(box, {
        async load(signal) {
            [left, right, divider] = await Promise.all(['left', 'right', 'divider'].map(side => picture(box.dataset[side], signal, side)));
            const old = document.createElement('div');
            old.append(left);
            if (town) {
                // The comparison itself still works if video is unavailable.
                try { flight = await movie(town, signal); } catch (error) { if (signal.aborted) throw error; }
            } else {
                outline = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
                outline.setAttribute('viewBox', '0 0 960 720');
                outline.innerHTML = '<path d="M629 436L628 379L741 377L740 321L796 320L798 433Z" pathLength="1" fill="none" stroke="#fff5ae" stroke-width="5" stroke-linejoin="round" stroke-dasharray="1"/>';
                land(0, 0);
            }
            shown = layer(box, ...[right, old, outline, divider, flight].filter(Boolean));
            draw();
        },
        enter() {
            time = 0;
            start = split;
            cursor = null;
            shown.show();
            animate(this);
        },
        move(at) {
            // Ignore jitter and the first pointer event on entry.
            if (cursor !== null && Math.abs(cursor - at) < .006) return;
            if (cursor !== null) {
                time = -1.25;
                aim = at * 100;
                stopFlight();
            }
            cursor = at;
        },
        leave() {
            stopFlight();
            shown.hide(() => {
                split = rest;
                draw();
                zoom = 0;
                if (outline) land(0, 0);
            });
        },
        frame(dt) {
            if (!this.inside) return false;
            const before = time;
            time += dt / 1000;
            if (before < 0 && time >= 0) start = split;
            if (time >= 0) {
                if (town) {
                    aim = start + (101 - start) * ease(time / .8) - 102 * ease((time - 1) / 1.15);
                    if (flight && !flight.error && before < 2.25 && time >= 2.25) {
                        flight.currentTime = 0;
                        flight.play().catch(() => {});
                    }
                    if (time > 3 && (!flight || flight.paused || flight.error)) {
                        stopFlight();
                        start = split;
                        time = 0;
                    }
                } else {
                    aim = start + (110 - start) * ease(time / 1.2) - 120 * ease((time - 2.35) / 1.8) + (rest + 10) * ease((time - 4.9) / 1.35);
                    if (time > 6.6) {
                        start = split;
                        time = 0;
                    }
                }
            }
            if (outline) land(time, dt);
            split += (aim - split) * (1 - Math.exp(-dt / 90));
            draw();
            return true;
        },
    });
}

/** A slow push into the upper branches, using the still at its original resolution. */
function tree(box) {
    return watched(box, {
        enter() { box.classList.add('closer'); },
        leave() { box.classList.remove('closer'); },
    });
}

/** Both map films dissolve back to their opening view. The border map holds on
 * the present for half a second, then runs back one year per frame. */
function film(box) {
    let video, shown, year;
    const [latest, earliest, pace] = box.dataset.years?.split(' ').map(Number) ?? [];
    return watched(box, {
        async load(signal) {
            video = await movie(box.dataset.film, signal, true);
            shown = layer(box, video);
            if (latest) {
                year = document.createElement('span');
                year.className = 'year';
                shown.div.append(year);
            }
        },
        enter() {
            shown.show();
            video.play().catch(() => { if (this.inside && video.paused) shown.hide(); });
            animate(this);
        },
        leave() {
            video.pause();
            shown.hide(() => {
                video.classList.remove('playing');
                video.currentTime = 0;
            });
        },
        frame() {
            if (!this.inside || video.paused) return false;
            const t = video.currentTime;
            if (year) {
                const date = Math.max(earliest, latest - Math.floor(Math.max(0, t - .5) * pace));
                if (date !== +year.textContent) year.textContent = date;
            }
            if (video.duration) shown.div.style.setProperty('--fade', ease((video.duration - t) / .55));
            return true;
        },
    });
}

/** Draw at the coordinates of the original print and keep the paper outside it transparent. */
function illustration(box, width, height, paint, load) {
    const canvas = document.createElement('canvas');
    const scale = Math.min(1, 2 * box.clientWidth / width);
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    const ctx = canvas.getContext('2d');
    ctx.scale(canvas.width / width, canvas.height / height);
    let shown, images, time = 0;
    return watched(box, {
        async load(signal) {
            images = await load?.(signal);
            shown = layer(box, canvas);
        },
        enter() {
            shown.show();
            animate(this);
        },
        leave() {
            shown.hide(() => { time = 0; });
        },
        frame(dt) {
            if (!this.inside) return false;
            time += dt / 1000;
            ctx.clearRect(0, 0, width, height);
            ctx.save();
            const more = paint(ctx, time, images);
            ctx.restore();
            return more !== false;
        },
    });
}

/** The painted gulls lift into the wind, alternating a few wingbeats with a glide. */
function gull(ctx, x, y, phase) {
    const beat = Math.sin(phase * 8) * ease(Math.sin(phase * 1.9) + .65);
    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(.17 * Math.sin(phase * 2.2));
    ctx.fillStyle = '#11374b';
    ctx.fill(new Path2D('M-11 1 Q-4 -4 2 -2 L12 0 Q0 5 -6 2Z'));
    for (const side of [-1, 1]) {
        ctx.save();
        ctx.scale(side, 1);
        const bend = -7 - beat * 6, tip = -10 - beat * 15;
        ctx.beginPath();
        ctx.moveTo(-2, 1);
        ctx.quadraticCurveTo(8, bend - 6, 15, bend - 3);
        ctx.lineTo(29, tip);
        ctx.quadraticCurveTo(14, bend + 4, 11, bend);
        ctx.lineTo(1, 2);
        ctx.fill();
        ctx.restore();
    }
    ctx.restore();
}

function voyage(box) {
    const painting = box.querySelector('img');
    const breakers = [
        'M440 608 Q550 583 617 555 Q676 526 706 589 Q760 631 872 585 Q907 569 954 587',
        'M789 611 Q823 607 869 593 T970 590 Q1007 565 1044 577 T1157 565 Q1184 557 1232 574',
        'M411 652 Q516 583 612 661 Q685 705 939 660',
        'M730 693 Q957 665 1120 625 T1388 589 Q1430 592 1509 556',
        'M759 552 Q820 571 925 555 T1103 556 Q1160 536 1194 554 T1367 557',
    ].map(d => new Path2D(d));
    const plume = new Path2D('M-41 -103 C-59 -128 -86 -109 -136 -133 S-207 -130 -264 -167 S-393 -146 -470 -174');
    const flock = [[1228, 398], [1305, 432], [1396, 396]];
    const bank = new Path2D('M1355 530 L1362 524 1405 511 1450 503 1455 496 1520 497 1600 505 1700 505 1700 640 1600 630 1540 601 1500 586 1460 566 1430 551 1390 536Z');
    return illustration(box, 2100, 700, (ctx, t, [sea, ship]) => {
        ctx.drawImage(sea, 542, 324, 780, 264);
        // Bare sky from the same print covers the three stationary birds.
        for (const [x, y] of flock) {
            ctx.drawImage(painting, .5 * painting.naturalWidth, .35 * painting.naturalHeight, 30, 10, x - 34, y - 23, 68, 38);
        }

        // Ease off as the bow passes the headland.
        const distance = 260 * (1 - Math.exp(-t / 4.6)), swell = t * 2.34;
        ctx.save();
        ctx.translate(1080 + distance, 546 + 4 * Math.sin(swell) + 1.6 * Math.sin(1.3 * t));
        ctx.rotate(.018 * Math.sin(swell + 1) + .006 * Math.sin(4.1 * t));
        ctx.drawImage(ship, -525, -209, 750, 235);
        // Wind carries the fine hatching back along the plume, away from the funnel.
        ctx.save();
        ctx.setLineDash([17, 4, 2, 9, 10, 40, 12, 6, 8, 15, 3, 12]);
        ctx.lineCap = 'round';
        for (let i = -1; i <= 1; i++) {
            ctx.lineDashOffset = 29 * i - t * (84 + 12 * i);
            ctx.lineWidth = 2.3;
            ctx.strokeStyle = i ? '#fff2d680' : '#0c354787';
            ctx.save();
            ctx.translate(0, 4 * i + 2 * Math.sin(4 * t + i));
            ctx.stroke(plume);
            ctx.restore();
        }
        ctx.restore();
        // Short, broken strokes of foam peeling away from the stern.
        ctx.strokeStyle = ctx.fillStyle = '#fff0d1';
        ctx.lineCap = 'round';
        for (let i = 0; i < 34; i++) {
            const a = (t * .72 + i * .618) % 1, x = -160 - 181 * a, y = (5 + 9 * a) * Math.sin(i * 57 + t);
            ctx.globalAlpha = Math.sin(Math.PI * a);
            ctx.lineWidth = 1.4 + 2 * a;
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.quadraticCurveTo(x - 11, y - 3, x - 24, y + 1);
            ctx.stroke();
        }
        // Bow spray. Drop the flecks back into the water under gravity.
        for (let i = 0; i < 56; i++) {
            const a = (t * 1.65 + i * .382) % 1;
            const x = 156 + 39 * Math.sin(i) + (i % 11 - 5) * 8 * a;
            const y = 6 - (65 + 38 * Math.sin(i * 3.7 + swell)) * a + 110 * a * a;
            if (y > 9) continue;
            ctx.globalAlpha = 1 - a * a;
            ctx.fillRect(x, y, i % 4 + 1, i % 3 + 1);
        }
        ctx.restore();
        ctx.save();
        ctx.clip(bank);
        ctx.drawImage(painting, 0, 0, 2100, 700);
        ctx.restore();

        // Travel along the crests, faster for the nearer waves.
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#fff6de';
        ctx.setLineDash([1, 8, 16, 5, 3, 6, 30, 21, 4, 4, 2, 48]);
        breakers.forEach((wave, i) => {
            ctx.globalAlpha = .58 + .26 * Math.sin(t * 2.7 + i);
            ctx.lineDashOffset = (49 + i * 13) * t;
            ctx.lineWidth = 3.5 + 1.8 * Math.cos(t * 3 + i);
            ctx.stroke(wave);
        });
        for (const [i, [start, height]] of flock.entries()) {
            const x = 305 + (start - 305 - (t * 103) % 1430 + 1430) % 1430;
            ctx.globalAlpha = ease(Math.min(x - 305, 1735 - x) / 115);
            const y = height - 97 * Math.exp(-(((x - 835) / 355) ** 2)) + 16 * Math.sin(t * 1.9 + i);
            gull(ctx, x, y, t + i * 2.31);
        }
    }, signal => Promise.all([picture(box.dataset.sea, signal, 'sea'), picture(box.dataset.ship, signal, 'ship')]));
}

/** A single leaf lifts at the outer corners, bends over the spine and settles on the left. */
function book(box) {
    return illustration(box, 480, 320, (ctx, t) => {
        if (t >= 1.35) return false;
        const turn = Math.PI * ease(t / 1.35);
        const w = Math.cos(turn), lift = Math.sin(turn), top = 72 - 57 * lift, bottom = 217 - 48 * lift;
        ctx.translate(240, 0);
        ctx.beginPath();
        ctx.moveTo(0, 87);
        ctx.bezierCurveTo(22 * w, top - 36, 109 * w, top + 5, 180 * w, top);
        ctx.quadraticCurveTo(192 * w + 28 * lift, 141 - 32 * lift, 207 * w + 18 * lift, bottom);
        ctx.bezierCurveTo(139 * w, bottom + 5, 47 * w, bottom - 42, 0, 227);
        ctx.closePath();
        const shade = ctx.createLinearGradient(0, 0, 200 * w, -16);
        shade.addColorStop(0, '#c2ac8a');
        shade.addColorStop(.16, '#fff9eb');
        shade.addColorStop(.75, '#fffcf2');
        shade.addColorStop(1, '#ecddbe');
        ctx.globalAlpha = Math.min(1, 9 * lift);
        ctx.shadowColor = '#3a241745';
        ctx.shadowBlur = 14 * lift;
        ctx.shadowOffsetX = -24 * lift;
        ctx.fillStyle = shade;
        ctx.fill();
        ctx.lineWidth = 1.7;
        ctx.strokeStyle = '#13354a';
        ctx.stroke();
    });
}
