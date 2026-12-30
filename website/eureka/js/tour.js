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
    this.stops = tour.stops;
    this.index = -1;     // the stop reached so far, remembered while the visitor wanders
    this.open = false;   // the tour has the visitor, and its card is on the screen
    this.moving = false; // on the way to a stop
    this.trip = 0;       // a newer move or an exit overtakes the last one
    $('tour-start').onclick = () => this.visit(Math.max(0, this.index), true);
    $('tour-restart').onclick = () => this.visit(0, true);
    $('tour-leave').onclick = () => this.leave();
    $('tour-back').onclick = () => this.visit(this.index - 1);
    $('tour-next').onclick = e => {
      if (this.index + 1 < this.stops.length) this.visit(this.index + 1);
      else if (e.detail < 2) this.finish(); // a double click on the stop before should not end the tour
    };
    $('tour-show').onclick = () => this.point($('tour-show').getAttribute('aria-pressed') !== 'true');
    $('tour-retry').onclick = () => this.visit(this.index, true);
    addEventListener('keydown', e => this.key(e));
    addEventListener('keydown', e => this.step(e), true); // ahead of walking and of the photograph's own arrows
    this.invite();
  }

  get stop() { return this.stops[this.index]; }

  get count() { return (this.index + 1) + ' of ' + this.stops.length; }

  // ---- Going from stop to stop --------------------------------------------

  async visit(index, focus) {
    const trip = ++this.trip, current = () => trip === this.trip;
    const { album, finder } = this, stop = this.stops[index];
    this.clear(); // first, because closing a panel moves the focus
    this.show(this.year()); // forget any other survey still loading
    this.index = index;
    this.open = this.moving = true;
    this.leaving = album.dialog.open ? album.view.id : null;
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
      // Leave the visitor beside the tripod. The camera flies straight to the photograph.
      finder.touring = true;
      if (!finder.held) finder.hold();
      if (stop.place) this.take(this.place(stop));
      else this.beside(photo);
      // Opening the photograph moves focus. Keep the keyboard on the tour card.
      const focused = document.activeElement;
      let done = false;
      album.open(photo, stop.year).then(() => { done = true; });
      if ($('tour').contains(focused)) focused.focus({ preventScroll: true });
      $('hint').hidden = true;
      await until(() => !current() || !album.dialog.open || !finder.held && !finder.move && (done || finder.view === photo));
      if (!current()) return;
      if (!album.dialog.open) { this.pause(); return; }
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

  /** Where to stand for a stop. The card leaves less room beside it in a smaller window. */
  place({ place }) {
    const { narrow, medium, ...wide } = this.places[place];
    return { ...wide, ...(this.compact() ? narrow : innerWidth < 1200 ? medium : null) };
  }

  /** Every frame: step aside once the visitor goes off on their own. */
  update() {
    if (!this.open) return;
    const { stop, album, stuck, leaving, controls: { view } } = this, photo = album.dialog.open ? album.view.id : null;
    $('tour-show').disabled = !album.ready || photo !== stop.photo;
    if (this.busy() || photo && photo !== stop.photo && photo !== leaving) { this.pause(); return; }
    if (leaving && !photo || stuck && Math.hypot(view.x - stuck.x, view.z - stuck.z) > 150) { this.pause(); return; }
    if (this.moving || stuck) return;
    if (!photo) { this.pause(); return; }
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
    const begun = this.index >= 0;
    $('tour-start').querySelector('strong').textContent = begun ? 'Resume the tour' : 'Take a guided tour';
    $('tour-start').querySelector('small').textContent = begun ? 'Stop ' + this.count : this.stops.length + ' stops · about ' + this.minutes + ' minutes';
    $('tour-restart').hidden = !begun;
    $('tour-invite').hidden = this.open;
  }

  key(e) {
    if (!this.open || e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey) return;
    const { album } = this;
    if (e.key === 'Escape') {
      e.preventDefault();
      if (album.dialog.open && !$('photo-info').hidden) album.about(false);
      else this.leave();
    }
  }

  /** ← and → go to the stop before and after, from the first round to the last and back. */
  step(e) {
    const by = { ArrowLeft: -1, ArrowRight: 1 }[e.key], n = this.stops.length;
    if (!by || !this.open || e.metaKey || e.ctrlKey || e.altKey || e.target.closest?.('input, select, textarea, #photo-info')) return;
    e.preventDefault();
    e.stopPropagation();
    if (!e.repeat) this.visit((this.index + by + n) % n);
  }

  // ---- The card -----------------------------------------------------------

  tell(stop) {
    const { index, album } = this;
    this.stuck = null;
    album.mark();
    $('tour-count').textContent = this.count;
    $('tour-progress').style.width = (index + 1) / this.stops.length * 100 + '%';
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
    $('tour-next').querySelector('span').textContent = stop.next;
    $('tour').hidden = false;
    $('tour-text').scrollTop = 0;
    document.body.classList.add('touring');
    this.invite();
  }

  /** Say which year this is. A photograph and the survey behind it have different dates, or no date at all. */
  date() {
    const { stop, album, label } = this, now = this.year(), photo = album.views.find(v => v.id === stop.photo);
    const town = this.moving && now !== stop.year ? label(now) + ' → ' + label(stop.year) : label(this.moving ? stop.year : now);
    const taken = /photograph|postcard/i.test(photo.date) ? photo.date : 'Photograph: ' + lower(photo.date);
    const text = taken + ' · Town: ' + town;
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
