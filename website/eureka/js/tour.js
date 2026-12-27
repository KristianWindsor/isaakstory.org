// The guided tour. data/tour.json has the stops. The tour changes the survey,
// moves the visitor and opens photographs only through what main.js hands it,
// so another way of comparing photographs can take over the same stops.
import { $, link, repo } from './guide.js';
import { clamp } from './kit.js';

const lower = text => text[0].toLowerCase() + text.slice(1);

export class Tour {
  /**
   * `album` opens, closes, marks and mixes photographs. `year` and `show` read
   * and change the survey, and `label` names it. `clear` puts away a panel,
   * map or ride, and `busy` tells whether one is out. `say` shows a hint.
   */
  constructor({ tour, sources, controls, album, finder, year, show, label, clear, busy, compact, say }) {
    Object.assign(this, { sources, controls, album, finder, year, show, label, clear, busy, compact, say });
    Object.assign(this, tour); // stops, places, minutes
    this.index = -1;     // the stop reached so far, remembered while the visitor wanders
    this.open = false;   // the tour has the visitor, and its card is on the screen
    this.moving = false; // on the way to a stop
    this.trip = 0;       // a newer move or an exit overtakes the last one
    $('tour-start').onclick = () => this.visit(Math.max(0, this.index), true);
    $('tour-restart').onclick = () => this.visit(0, true);
    $('tour-leave').onclick = () => this.leave();
    $('tour-back').onclick = () => this.visit(this.index - 1);
    $('tour-next').onclick = () => { if (this.index + 1 < this.stops.length) this.visit(this.index + 1); else this.finish(); };
    $('tour-show').onclick = () => this.point($('tour-show').getAttribute('aria-pressed') !== 'true');
    $('tour-retry').onclick = () => this.visit(this.index, true);
    controls.addEventListener('arrived', () => { this.landed = true; });
    addEventListener('keydown', e => this.key(e));
    this.invite();
  }

  get stop() { return this.stops[this.index]; }

  /** At a stop in the street, no passing traffic: it would drive through the visitor and hide the store. */
  get quiet() { return this.open && 'look' in this.here; }

  // ---- Going from stop to stop --------------------------------------------

  async visit(index, focus) {
    const trip = ++this.trip, current = () => trip === this.trip;
    const last = this.open ? this.here : null, stop = this.stops[index];
    const { album, finder } = this;
    this.clear(); // first, because closing a panel moves the focus
    this.show(this.year()); // forget any other survey still loading
    this.index = index;
    this.open = this.moving = true;
    this.here = this.place(stop);
    this.tell(stop);
    if (focus) $('tour-title').focus({ preventScroll: true });
    const photo = album.views.find(v => v.id === stop.photo);
    // The next stop's scan can load while the visitor reads this one.
    const ahead = album.views.find(v => v.id === this.stops[index + 1]?.photo);
    if (ahead) new Image().src = ahead.src;

    try {
      const nearby = last === this.here && this.year() === stop.year;
      if (album.dialog.open && !(photo && nearby)) album.close();
      // On the street the years change in front of the visitor. Otherwise
      // they change before setting off, never halfway.
      const street = 'look' in this.here;
      if (!street) await this.change(stop, current);
      if (current() && !this.near(1) && !await this.travel(current) && photo) {
        // The visitor took hold of the town on the way to a photograph. Leave them there.
        if (current()) this.pause();
        return;
      }
      if (current() && street) await this.change(stop, current, photo);
      if (!current()) return;
      if (this.year() !== stop.year) { this.pause(); return; }
      if (photo) {
        const focused = document.activeElement;
        album.open(photo, stop.year);
        // Keep the keyboard on Next. The photograph's own controls come before the card.
        if ($('tour').contains(focused)) focused.focus({ preventScroll: true });
      }
      this.moving = false;
      this.date();
    } catch (error) {
      console.error(error);
      if (!current()) return;
      this.moving = false;
      this.stuck = { ...this.controls.view };
      $('tour-trouble').hidden = false;
    }
  }

  /** Change the survey in place, and leave time to see it before moving on. */
  async change(stop, current, linger = true) {
    if (this.year() === stop.year) return;
    await until(() => !current() || !this.finder.active && !this.finder.cover);
    if (!current()) return;
    await this.show(stop.year);
    if (linger && current()) await new Promise(done => setTimeout(done, 1200));
  }

  /** Resolves true on arrival, or false if something cut the move short. */
  async travel(current) {
    const { controls: c, here } = this, [x, , z] = c.pose().p;
    this.landed = false;
    if ('look' in here) {
      // Come down over the roofs, or simply step across the street.
      const far = Math.hypot(here.x - x, here.z - z);
      c.walkTo(here.x, here.z, here.yaw, clamp(1.1 + far / 400, 1.2, 3.6), here.look, clamp((far - 60) * .25, 0, 170));
    } else c.fly({ x: here.x, z: here.z, dist: here.dist, yaw: here.yaw, pitch: here.pitch });
    const { flight } = c;
    await until(() => !current() || c.flight !== flight);
    return this.landed;
  }

  /** Where to stand for a stop. The card leaves less room beside it in a smaller window. */
  place({ place }) {
    const { narrow, medium, ...wide } = this.places[place];
    const size = this.compact() ? 'narrow' : innerWidth < 1200 ? 'medium' : 'wide', key = place + size;
    if (this.spot?.key !== key) this.spot = { key, at: { ...wide, ...{ narrow, medium }[size] } };
    return this.spot.at;
  }

  /** Is the visitor still at this stop, give or take some looking around? */
  near(slack) {
    const { here, controls: { view, walking } } = this, far = Math.hypot(view.x - here.x, view.z - here.z);
    if (walking !== 'look' in here) return false;
    if (slack) return far < slack && Math.abs(view.yaw - here.yaw) < .02 && (walking || Math.abs(view.dist - here.dist) < 1);
    return walking ? far < 90 : far < here.dist * .5 && view.dist > here.dist * .45 && view.dist < here.dist * 2;
  }

  /** Every frame: step aside once the visitor goes off on their own. */
  update() {
    if (!this.open) return;
    const { stop, album, stuck, controls: { view } } = this;
    $('tour-show').disabled = !album.ready;
    if (this.busy() || album.dialog.open && album.view.id !== stop.photo) { this.pause(); return; }
    if (stuck && Math.hypot(view.x - stuck.x, view.z - stuck.z) > 150) this.pause();
    if (this.moving || stuck) return;
    if (stop.photo ? !album.dialog.open : !this.near() || ![stop.year, stop.compare].includes(this.year())) { this.pause(); return; }
    // Dragging across to the town, or changing the year, finds the answer too.
    if ($('tour-found').hidden && (stop.when === 'model' && album.ready && album.showing < this.middle(stop) || stop.compare === this.year())) this.answer();
    if (stop.compare) this.date();
  }

  // ---- Leaving and coming back --------------------------------------------

  /** Put the card away and keep the place. Arrow keys walk the town again at once. */
  pause() {
    const focused = $('tour').contains(document.activeElement);
    this.trip++;
    this.open = this.moving = false;
    this.stuck = null;
    this.album.mark();
    $('tour').hidden = true;
    document.body.classList.remove('touring');
    this.invite();
    if (focused) $('view').focus({ preventScroll: true });
  }

  leave() {
    if (this.album.dialog.open) this.album.close();
    this.show(this.year()); // stay in the year on the screen
    this.pause();
  }

  finish() {
    this.index = -1;
    this.pause();
    $('view').focus({ preventScroll: true });
    this.say('The town is yours. ' + (this.controls.walking ? 'Tap the ground or use the arrows to walk, or press Rise to go up.' : 'Choose a building, or press Walk to step into the street.'), 9000);
  }

  invite() {
    const { index, stops } = this, begun = index >= 0;
    $('tour-start').querySelector('strong').textContent = begun ? 'Resume the tour' : 'Take a guided tour';
    $('tour-start').querySelector('small').textContent = begun ? 'Stop ' + (index + 1) + ' of ' + stops.length : stops.length + ' stops · about ' + this.minutes + ' minutes';
    $('tour-restart').hidden = !begun;
    $('tour-invite').hidden = this.open;
  }

  key(e) {
    if (!this.open || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const { album } = this, side = { ArrowLeft: -5, ArrowRight: 5 }[e.key];
    if (e.key === 'Escape') {
      e.preventDefault();
      if (album.dialog.open && !$('photo-info').hidden) album.about(false);
      else this.leave();
    } else if (side && album.dialog.open && album.ready && $('tour').contains(e.target)) {
      e.preventDefault();
      album.mix(album.split + side);
    }
  }

  // ---- The card -----------------------------------------------------------

  tell(stop) {
    const { index, stops, album } = this;
    this.stuck = null;
    album.mark();
    $('tour-count').textContent = index + 1 + ' of ' + stops.length;
    $('tour-progress').style.width = (index + 1) / stops.length * 100 + '%';
    $('tour-title').textContent = stop.title;
    $('tour-story').textContent = stop.text;
    $('tour-try').textContent = stop.try || '';
    $('tour-try').hidden = !stop.try;
    $('tour-found').hidden = $('tour-trouble').hidden = true;
    $('tour-found').textContent = '';
    $('tour-show').hidden = !stop.ring;
    $('tour-show').setAttribute('aria-pressed', false);
    $('tour-years').replaceChildren(...(stop.compare ? [stop.compare, stop.year] : []).map(year => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = b.dataset.year = year;
      b.onclick = async () => {
        $('tour-trouble').hidden = true;
        try { await this.show(year); } catch (error) {
          console.error(error);
          $('tour-trouble').hidden = false;
        }
      };
      return b;
    }));
    $('tour-years').hidden = !stop.compare;
    this.date();
    $('tour-sources').replaceChildren('Sources: ', ...stop.sources.flatMap((id, i) => {
      const { title, url, repo: file } = this.sources[id];
      return [...(i ? [' · '] : []), link(title, url || repo + file)];
    }));
    $('tour-back').hidden = !index;
    $('tour-next').querySelector('span').textContent = stop.next;
    // With a photograph open the arrow keys move its divider. Otherwise they walk the visitor.
    $('tour').toggleAttribute('data-keys', !!stop.photo);
    $('tour').hidden = false;
    $('tour-text').scrollTop = 0;
    document.body.classList.add('touring');
    this.invite();
  }

  /** Say which year this is. A photograph and the survey behind it have different dates, or no date at all. */
  date() {
    const { stop, album, label } = this, now = this.year(), photo = album.views.find(v => v.id === stop.photo);
    const town = this.moving && now !== stop.year ? label(now) + ' → ' + label(stop.year) : label(this.moving ? stop.year : now);
    const taken = photo && (/photograph/i.test(photo.date) ? photo.date : 'Photograph: ' + lower(photo.date));
    const text = photo ? taken + ' · Town: ' + town : town;
    if ($('tour-when').textContent !== text) $('tour-when').textContent = text;
    for (const b of $('tour-years').children) b.setAttribute('aria-pressed', +b.dataset.year === now);
  }

  /** How far across the print the thing to find is, in percent. */
  middle({ ring: [left, , width] }) {
    const [x, , w] = this.album.view.print || [0, 0, 1];
    return (left + width / 2 - x) / w * 100;
  }

  /** Ring the thing to look for on the print itself. */
  point(on) {
    const { stop, album } = this;
    if (!album.ready) return;
    $('tour-show').setAttribute('aria-pressed', on);
    if (!on) { album.mark(); return; }
    album.mix(100, true);
    album.mark(stop.ring, stop.loupe);
    // Someone who has to be shown the place still has the comparing to do.
    if (stop.when !== 'model') this.answer();
  }

  answer() {
    $('tour-found').textContent = this.stop.found;
    $('tour-found').hidden = false;
    $('tour-found').scrollIntoView({ block: 'nearest' });
  }
}

function until(test) {
  return new Promise(done => {
    const look = () => { if (test()) done(); else requestAnimationFrame(look); };
    look();
  });
}
