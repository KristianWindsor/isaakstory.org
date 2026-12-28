// The six lives on one time scale. A child's line starts from the parent's, and the strip is also the year slider.
import { FIRST, LAST } from './journey.js';

const NS = 'http://www.w3.org/2000/svg';
const make = (tag, attributes, text) => {
    const el = document.createElementNS(NS, tag);
    for (const [k, v] of Object.entries(attributes)) el.setAttribute(k, v);
    if (text) el.textContent = text;
    return el;
};

export class Strip {
    constructor(root, journey, onYear) {
        Object.assign(this, { root, journey });
        this.svg = root.querySelector('svg');
        this.input = root.querySelector('input');
        Object.assign(this.input, { min: FIRST, max: LAST });
        this.input.addEventListener('input', () => onYear(Number(this.input.value)));
        new ResizeObserver(() => this.draw()).observe(root);
    }

    x(year) { return this.left + (Math.min(year, LAST) - FIRST) / (LAST - FIRST) * (this.width - this.left - this.right); }

    draw() {
        const { svg, root, journey } = this, narrow = root.clientWidth < 620 || root.clientHeight < 80, w = this.width = root.clientWidth, h = root.clientHeight;
        if (!w || !h) return;
        this.left = 14;
        this.right = 14;
        const axis = 15, top = narrow ? 5 : 8, row = (h - axis - top) / 6, bar = Math.max(4, Math.min(11, row - (narrow ? 3 : 5)));
        svg.setAttribute('viewBox', `0 0 ${w} ${h}`);
        svg.replaceChildren();
        for (let y = 1750; y <= LAST; y += narrow ? 50 : 25) {
            svg.append(make('line', { x1: this.x(y), x2: this.x(y), y1: top, y2: h - axis, class: 'rule' }), make('text', { x: this.x(y), y: h - 4, class: 'tick', 'text-anchor': y === 1750 ? 'start' : 'middle' }, String(y)));
        }
        const middle = i => top + row * (i + .5);
        journey.people.forEach((p, i) => {
            const y = middle(i), born = this.x(p.years[0]), g = make('g', { class: 'life', 'data-person': p.id });
            if (i) g.append(make('path', { d: `M${born} ${middle(i - 1) + bar / 2}V${y}`, class: 'descent', style: `stroke:${p.color}`, ...(p.possible ? { 'stroke-dasharray': '2 3' } : {}) }));
            g.append(make('rect', { x: born, y: y - bar / 2, width: this.x(p.years[1]) - born, height: bar, rx: bar / 2, fill: p.color, class: 'whole' }));
            const stays = journey.lifeOf(p.id);
            stays.forEach((s, k) => {
                const a = this.x(Math.max(s.from, p.years[0])), b = this.x(k + 1 < stays.length ? stays[k + 1].from : s.to);
                if (b - a > 1.5) g.append(make('rect', { x: a + (k ? .75 : 0), y: y - bar / 2, width: Math.max(1, b - a - (k ? 1.5 : .75)), height: bar, fill: p.color, class: 'stay', rx: 2 }, ''));
            });
            const name = p.short, before = !narrow && born > 26 + name.length * 6.2;
            const label = make('text', before ? { x: born - 7, y: y + 3.6, 'text-anchor': 'end', class: 'who' } : { x: this.x(p.years[1]) + 7, y: y + 3.6, class: 'who' }, name);
            if (!narrow || this.x(p.years[1]) + name.length * 5.4 < w - 10 && i < 2) g.append(label);
            else if (narrow) { label.setAttribute('x', born - 6); label.setAttribute('text-anchor', 'end'); g.append(label); }
            svg.append(g);
        });
        this.cursor = make('g', { class: 'cursor' });
        this.cursor.append(make('line', { y1: 0, y2: h - axis + 2 }), make('rect', { x: -17, y: h - axis, width: 34, height: 15, rx: 4 }), make('text', { y: h - 4, 'text-anchor': 'middle' }));
        svg.append(this.cursor);
        this.input.style.left = this.left - 8 + 'px';
        this.input.style.width = w - this.left - this.right + 16 + 'px';
        this.mark(this.year, this.who);
    }

    mark(year, who = []) {
        this.year = year;
        this.who = who;
        if (!this.cursor) return;
        this.cursor.style.display = year == null ? 'none' : '';
        for (const g of this.svg.querySelectorAll('.life')) g.classList.toggle('on', who.includes(g.dataset.person));
        this.svg.classList.toggle('chosen', who.length > 0);
        if (year == null) return;
        const x = Math.max(18, Math.min(this.width - 18, this.x(year)));
        this.cursor.setAttribute('transform', `translate(${x} 0)`);
        this.cursor.querySelector('line').setAttribute('transform', `translate(${this.x(year) - x} 0)`);
        this.cursor.querySelector('text').textContent = year;
        this.input.value = year;
        for (const tick of this.svg.querySelectorAll('.tick')) tick.style.visibility = Math.abs(tick.getAttribute('x') - x) < 34 ? 'hidden' : '';
        const at = this.journey.during(year).filter(d => d.stay).map(d => d.person.short + ' in ' + this.journey.place.get(d.stay.place).name);
        this.input.setAttribute('aria-valuetext', year + (at.length ? ': ' + at.join(', ') : ''));
    }
}
