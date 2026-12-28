// The guided tour. data/tour.json has the stops. The tour changes the survey,
// moves the visitor and opens photographs only through what main.js hands it,
// so another way of comparing photographs can take over the same stops.
import { $, link, repo } from './guide.js';
import { fill } from '../../history/links.js';

const lower = text => text[0].toLowerCase() + text.slice(1);

export class Tour {
  /**
   * `album` opens, closes, marks and mixes photographs, and `finder` flies the
   * camera. `year` and `show` read and change the survey, `fetch` loads one
   * ahead of time and `label` names it. `beside` stands the visitor by a
   * photographer. `clear` puts away a panel, map or ride,
   * and `busy` tells whether one is out. `say` shows a hint.
   */
  constructor({ tour, sources, controls, album, finder, year, show, fetch, label, beside, clear, busy, compact, say }) {
    Object.assign(this, { sources, controls, album, finder, year, show, fetch, label, beside, clear, busy, compact, say });
    this.places = tour.places;
    this.minutes = tour.minutes;
    this.intro = tour.stops.length;
    this.stops = [...tour.stops, ...tour.more]; // one route for Back, Resume and loading ahead
    this.index = -1;     // the stop reached so far, remembered while the visitor wanders
    this.open = false;   // the tour has the visitor, and its card is on the screen
    this.moving = false; // on the way to a stop
    this.trip = 0;       // a newer move or an exit overtakes the last one
    $('tour-start').onclick = () => this.visit(Math.max(0, this.index), true);
    $('tour-restart').onclick = () => this.visit(0, true);
    $('tour-leave').onclick = () => this.leave();
    $('tour-back').onclick = () => this.visit(this.index - 1);
    $('tour-more').textContent = 'See ' + tour.more.length + ' more photos';
    $('tour-more').onclick = e => { if (e.detail < 2) this.visit(this.intro, true); };
    $('tour-next').onclick = e => {
      if (this.index + 1 !== this.intro && this.index + 1 < this.stops.length) this.visit(this.index + 1);
      else if (e.detail < 2) this.finish(); // a double click on the stop before should not end the tour
    };
    $('tour-show').onclick = () => this.point($('tour-show').getAttribute('aria-pressed') !== 'true');
    $('tour-retry').onclick = () => this.visit(this.index, true);
    addEventListener('keydown', e => this.key(e));
    this.invite();
  }

  get stop() { return this.stops[this.index]; }

  get progress() {
    const more = this.index >= this.intro;
    const number = this.index + 1 - (more ? this.intro : 0);
    const total = more ? this.stops.length - this.intro : this.intro;
    return { more, count: number + ' of ' + total, fraction: number / total };
  }

  // ---- Going from stop to stop --------------------------------------------

  async visit(index, focus) {
    const trip = ++this.trip, current = () => trip === this.trip;
    const { album, finder, controls } = this, stop = this.stops[index];
    this.clear(); // first, because closing a panel moves the focus
    this.show(this.year()); // forget any other survey still loading
    this.index = index;
    this.open = this.moving = true;
    this.leaving = album.dialog.open ? album.view.id : null;
    this.here = stop.place && this.place(stop);
    this.tell(stop);
    if (focus) $('tour-title').focus({ preventScroll: true });
    const photo = album.views.find(v => v.id === stop.photo);
    // The next stop's scan and survey can load while the visitor reads this one.
    const next = this.stops[index + 1], ahead = album.views.find(v => v.id === next?.photo);
    if (ahead) new Image().src = ahead.src;
    if (next) this.fetch(next.year);

    try {
      await this.show(stop.year);
      if (!current()) {
        if (!this.moving && !album.dialog.open) finder.release(); // left while the survey was loading
        return;
      }
      if (this.year() !== stop.year) { this.pause(); return; }
      // The visitor's own place goes ahead, and the camera makes a single flight:
      // to the photograph if there is one, otherwise to where they stand.
      finder.touring = true;
      if (!finder.held) finder.hold();
      if (this.here) this.take(this.here);
      else this.beside(photo);
      let done = !photo; // or given up, with a message where the photograph would be
      if (photo) this.steady(() => album.open(photo, stop.year).then(() => { done = true; }));
      else if (album.dialog.open) {
        this.leaving = null;
        this.steady(() => album.close());
      }
      else finder.leave();
      $('hint').hidden = true;
      const gone = () => photo && !album.dialog.open;
      await until(() => !current() || gone() || !finder.held && !finder.move && (done || finder.view === photo));
      if (!current()) return;
      if (gone()) { this.pause(); return; } // the visitor put the photograph away on the way there
      finder.touring = this.moving = false;
      this.leaving = null;
      this.date();
    } catch (error) {
      console.error(error);
      if (!current()) return;
      finder.release();
      this.moving = finder.touring = false;
      this.stuck = { ...this.controls.view };
      $('tour-trouble').hidden = false;
    }
  }

  /** Stand somewhere at once. The camera follows. */
  take(here) {
    const { controls: c } = this;
    if ('look' in here) c.stand(...c.clear(here.x, here.z), here.yaw, here.look);
    else c.hover(here);
  }

  /** Opening or closing a photograph moves the focus. Keep the keyboard on Next. */
  steady(action) {
    const focused = document.activeElement;
    action();
    if ($('tour').contains(focused)) focused.focus({ preventScroll: true });
  }

  /** Where to stand for a stop. The card leaves less room beside it in a smaller window. */
  place({ place }) {
    const { narrow, medium, ...wide } = this.places[place];
    const size = this.compact() ? 'narrow' : innerWidth < 1200 ? 'medium' : 'wide', key = place + size;
    if (this.spot?.key !== key) this.spot = { key, at: { ...wide, ...{ narrow, medium }[size] } };
    return this.spot.at;
  }

  /** Is the visitor still at this stop, give or take some looking around? */
  near() {
    const { here, controls: { view, walking } } = this, far = Math.hypot(view.x - here.x, view.z - here.z);
    if (walking !== 'look' in here) return false;
    return walking ? far < 90 : far < here.dist * .5 && view.dist > here.dist * .45 && view.dist < here.dist * 2;
  }

  /** Every frame: step aside once the visitor goes off on their own. */
  update() {
    if (!this.open) return;
    const { stop, album, stuck, leaving, controls: { view } } = this, photo = album.dialog.open ? album.view.id : null;
    $('tour-show').disabled = !album.ready || photo !== stop.photo;
    if (this.busy() || photo && photo !== stop.photo && photo !== leaving) { this.pause(); return; }
    if (leaving && !photo || stuck && Math.hypot(view.x - stuck.x, view.z - stuck.z) > 150) this.pause();
    if (this.moving || stuck) return;
    if (stop.photo ? !photo : !this.near() || this.year() !== stop.year) { this.pause(); return; }
    // Dragging across to the town finds the answer too.
    if ($('tour-found').hidden && stop.when === 'model' && album.ready && album.showing < this.middle(stop)) this.answer();
  }

  // ---- Leaving and coming back --------------------------------------------

  /** Put the card away and keep the place. Arrow keys walk the town again at once. */
  pause() {
    const focused = $('tour').contains(document.activeElement);
    this.trip++;
    this.open = this.moving = this.finder.touring = false;
    this.stuck = null;
    this.album.mark();
    $('tour').hidden = true;
    document.body.classList.remove('touring');
    this.invite();
    if (focused) $('view').focus({ preventScroll: true });
  }

  leave() {
    this.show(this.year()); // stay in the year on the screen
    this.finder.touring = true; // come down gently
    if (this.album.dialog.open) this.album.close();
    this.pause();
  }

  finish() {
    this.index = -1;
    this.leave();
    $('view').focus({ preventScroll: true });
    this.say('The town is yours. ' + (this.controls.walking ? 'Tap the ground or use the arrows to walk, or press Rise to go up.' : 'Choose a building, or press Walk to step into the street.'), 9000);
  }

  invite() {
    const { more, count } = this.progress, begun = this.index >= 0;
    $('tour-start').querySelector('strong').textContent = begun ? 'Resume the tour' : 'Take a guided tour';
    $('tour-start').querySelector('small').textContent = begun ? (more ? 'Photo ' : 'Stop ') + count : this.intro + ' stops · about ' + this.minutes + ' minutes';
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
    const { index, album } = this, { more, count, fraction } = this.progress;
    this.stuck = null;
    album.mark();
    $('tour-count').textContent = (more ? 'More photos · ' : '') + count;
    $('tour-progress').style.width = fraction * 100 + '%';
    $('tour-title').textContent = stop.title;
    fill($('tour-story'), stop.text, { tab: true }); // the tour waits here
    $('tour-try').textContent = stop.try || '';
    $('tour-try').hidden = !stop.try;
    $('tour-found').hidden = $('tour-trouble').hidden = true;
    $('tour-found').textContent = '';
    $('tour-show').hidden = !stop.ring;
    $('tour-show').setAttribute('aria-pressed', false);
    this.date();
    $('tour-sources').replaceChildren('Sources: ', ...stop.sources.flatMap((id, i) => {
      const { title, url, repo: file } = this.sources[id];
      return [...(i ? [' · '] : []), link(title, url || repo + file)];
    }));
    $('tour-back').hidden = !index;
    $('tour-more').hidden = index + 1 !== this.intro;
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
    const taken = photo && (/photograph|postcard/i.test(photo.date) ? photo.date : 'Photograph: ' + lower(photo.date));
    const text = photo ? taken + ' · Town: ' + town : town;
    if ($('tour-when').textContent !== text) $('tour-when').textContent = text;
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
