const navigation = document.querySelector('#top');
const menu = navigation.querySelector('button');
menu.hidden = false;
menu.addEventListener('click', () => {
    menu.setAttribute('aria-expanded', menu.getAttribute('aria-expanded') !== 'true');
});
function closeMenu() {
    menu.setAttribute('aria-expanded', 'false');
}
document.addEventListener('click', event => {
    if (!menu.contains(event.target)) closeMenu();
});
navigation.addEventListener('focusout', event => {
    if (!navigation.contains(event.relatedTarget)) closeMenu();
});
navigation.addEventListener('keydown', event => {
    if (event.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') {
        closeMenu();
        menu.focus();
    }
});

const slider = document.querySelector('.store input');
function compare() {
    slider.parentElement.style.setProperty('--split', slider.value + '%');
    slider.setAttribute('aria-valuetext', slider.value + '% photograph, ' + (100 - slider.value) + '% model');
}
slider.hidden = false;
slider.addEventListener('input', compare);
compare();

// Fit the curve to the actual stops, including when text wraps on a phone.
const route = document.querySelector('.route');
const trail = document.querySelector('#trail');
const points = [...document.querySelectorAll('.point')];
const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
let stops = [];
let pending = false;

function trace() {
    pending = false;
    const top = route.getBoundingClientRect().top;
    // Reach the last point even when it sits below the viewport's midpoint.
    const below = document.documentElement.scrollHeight - scrollY - innerHeight;
    const progress = reducedMotion.matches ? Infinity : Math.max(innerHeight * .59, innerHeight - below) - top;
    route.style.setProperty('--remaining', Math.max(0, route.clientHeight - progress) + 'px');
    points.forEach((point, i) => point.classList.toggle('ahead', stops[i] > progress));
}

function draw() {
    route.classList.add('drawn');
    const { top, width } = route.getBoundingClientRect();
    const x = width / 2;
    stops = points.map(point => {
        const box = point.getBoundingClientRect();
        return box.top + box.height / 2 - top;
    });
    let path = 'M' + x + ' 0';
    let y = 0;
    const curves = [[.65, -.7], [.9, -1.1], [1.2, 1.18], [-.96, -1.04], [.6, -.37]];
    for (const [i, end] of stops.entries()) {
        const [outgoing, incoming] = curves[i % curves.length];
        const dy = (end - y) / 3;
        path += ` C${x + x * outgoing} ${y + dy} ${x + x * incoming} ${end - dy} ${x} ${end}`;
        y = end;
    }
    trail.setAttribute('d', path);
    trace();
}
new ResizeObserver(draw).observe(document.querySelector('.journey'));
reducedMotion.addEventListener('change', trace);
window.addEventListener('scroll', () => {
    if (!pending && !reducedMotion.matches) {
        pending = true;
        requestAnimationFrame(trace);
    }
}, { passive: true });
