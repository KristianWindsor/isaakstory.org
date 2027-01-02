// Film the guided tour's moves in headless Chrome, both ways, for a last look by eye.
// scripts/tour.mjs measures the moves in seconds; this shows what they look like.
//
//   deno run --allow-all scripts/record-tour.mjs MOVES [--url URL] [--out DIR] [--since REF]
//
// MOVES are stop numbers: 4 films the move from stop 4 to 5 and back, 4-7 every move between
// stops 4 and 7, changed every move that differs from the approved version (--since, by default
// origin/main), and all the whole tour. URL is a running copy of the site, by default
// http://localhost:8000/eureka/ (see AGENTS.md). It must serve this worktree's data and scripts. Each move
// becomes a strip of frames, out/sheet.jpg if ImageMagick is installed, and out/index.html in any case.
// The out folder must be new or empty: by default a new one in the temporary folder. An option's value
// may follow it after a space or an =. Any other option is refused.
// Chrome draws with the graphics card, which it needs for smooth frames. CHROME names another browser.
import { Buffer } from 'node:buffer';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import { readArgs, tourAt, untouched, viewsAt } from './tour-moves.mjs';

let cli;
try { cli = readArgs(process.argv.slice(2), { valued: ['--url', '--out', '--since'] }); }
catch (error) { console.error(error.message); process.exit(2); }
const { words: asked, option } = cli, url = option('--url', 'http://localhost:8000/eureka/');
const chrome = process.env.CHROME || { darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }[process.platform] || 'google-chrome';
const data = (name) => JSON.parse(readFileSync(new URL(`../website/eureka/data/${name}.json`, import.meta.url), 'utf8'));
const tour = data('tour'), local = tour.stops.map((s) => s.id);

// Moves as the numbers of the stops they leave, worked out before starting Chrome
const moves = [];
let only = true; // whether nothing but changed moves were asked for
for (const word of asked.flatMap((a) => a.split(',')).filter(Boolean)) {
  if (word === 'changed') {
    const since = option('--since', 'origin/main'), before = tourAt(since);
    if (!before) { console.error(`Could not read tour.json at ${since}.`); process.exit(1); }
    tour.stops.slice(1).forEach((s, i) => { if (!untouched(tour, before, i, [data('views').views, viewsAt(since)]) && !moves.includes(i + 1)) moves.push(i + 1); });
    continue;
  }
  only = false;
  const m = word === 'all' ? [1, local.length] : /^(\d+)(?:-(\d+))?$/.exec(word)?.slice(1).map((n) => n && +n);
  if (!m || m[0] < 1 || m[0] >= local.length || m[1] !== undefined && (m[1] <= m[0] || m[1] > local.length)) {
    console.error(`${word} isn't a move: name stops 1 to ${local.length - 1}, a range from low to high such as 4-7, up to ${local.length}, changed or all.`);
    process.exit(1);
  }
  for (let i = m[0]; i < Math.min(m[1] || m[0] + 1, local.length); i++) if (!moves.includes(i)) moves.push(i);
}
if (!asked.length) { console.error('Name the moves to film, such as 4 or 4-7, changed or all.'); process.exit(2); }
if (!moves.length) { console.log(only ? 'No moves to film: every move is as approved.' : 'No moves to film.'); process.exit(0); }
moves.sort((a, b) => a - b);

// A new folder for every film, so that nothing already there is written over
const named = option('--out') && resolve(option('--out'));
if (named && existsSync(named)) {
  let full = true;
  try { full = readdirSync(named).length > 0; } catch { /* a file, not a folder */ }
  if (full) { console.error(`${named} isn't an empty folder. Name a new one with --out, or leave --out off for a new one.`); process.exit(1); }
}

// The site must serve this worktree's town, its tour, cameras, scenes and code, or the film shows another version.
const here = new URL('../website/eureka/', import.meta.url), files = [];
const walk = (dir) => { for (const e of readdirSync(new URL(dir, here), { withFileTypes: true })) if (e.isDirectory()) walk(`${dir}${e.name}/`); else if (/\.(js|json)$/.test(e.name)) files.push(dir + e.name); };
walk('data/'); walk('js/');
try {
  const differ = (await Promise.all(files.map(async (file) => {
    const answer = await fetch(new URL(`/eureka/${file}`, url));
    const served = answer.ok ? Buffer.from(await answer.arrayBuffer()) : await answer.body?.cancel();
    return served && served.equals(readFileSync(new URL(file, here))) ? null : file;
  }))).filter(Boolean);
  if (differ.length) {
    console.error(`The site at ${url} serves another version of ${differ.length === 1 ? differ[0] : `${differ.length} files, ${differ.slice(0, 4).join(', ')}${differ.length > 4 ? ' and more' : ''}`}. Serve this worktree: php -S localhost:8000 -t website website/index.php`);
    process.exit(1);
  }
} catch (error) {
  console.error(`No site at ${url} (${error.message}). Serve this worktree: php -S localhost:8000 -t website website/index.php`);
  process.exit(1);
}
const out = named || mkdtempSync(join(tmpdir(), 'tour-'));
mkdirSync(out, { recursive: true });
const timers = new Set(), sleep = (ms) => new Promise((done) => { const t = setTimeout(() => { timers.delete(t); done(); }, ms); timers.add(t); });

// Chrome picks a free port and writes it into its profile, so another browser's port is never used.
const profile = mkdtempSync(join(tmpdir(), 'tour-chrome-'));
const gpu = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle'];
const browser = spawn(chrome, ['--headless=new', '--mute-audio', '--remote-debugging-port=0', '--remote-allow-origins=*', `--user-data-dir=${profile}`, '--enable-gpu', ...gpu, 'about:blank'], { stdio: 'ignore' });
let failed = null, socket;
const exited = new Promise((done) => browser.on('exit', done));
browser.on('error', (error) => { failed = error; });
try {
  let port;
  for (let i = 0; i < 100 && !port && !failed; i++) {
    await sleep(100);
    const file = join(profile, 'DevToolsActivePort');
    if (existsSync(file)) port = readFileSync(file, 'utf8').split('\n')[0];
  }
  if (!port) throw new Error(`Chrome did not start (${failed?.message || 'no answer'}). Set CHROME to its path.`);
  const page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((list) => list.find((t) => t.type === 'page'));
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  let id = 0;
  const waiting = new Map(), errors = [];
  socket.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (waiting.has(m.id)) { waiting.get(m.id)(m.result); waiting.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  };
  // Clear each timeout once Chrome answers. A forgotten one keeps the script alive long after the last frame.
  const send = (method, params = {}) => new Promise((done, fail) => {
    const n = ++id, timer = setTimeout(() => { waiting.delete(n); fail(new Error(`Chrome did not answer ${method}.`)); }, 20000);
    waiting.set(n, (result) => { clearTimeout(timer); done(result); });
    try { socket.send(JSON.stringify({ id: n, method, params })); }
    catch (error) { clearTimeout(timer); waiting.delete(n); fail(error); }
  });
  const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))?.result?.value;
  const shoot = async (file) => writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 })).data, 'base64'));

  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  for (let i = 0; i < 600 && !await run(`!!globalThis.eureka?.tour && !/Building the town/.test(document.body.innerText)`); i++) await sleep(200);
  const stops = await run('eureka.tour?.stops.map((s) => s.id)');
  if (!stops) throw new Error(`No tour at ${url}. Is the site running there?`);

  const strips = [];
  /** Go to a stop and keep taking pictures until the camera has landed. */
  const film = async (from, to) => {
    const dir = join(out, `${String(from).padStart(2, '0')}-${stops[from - 1]}-to-${String(to).padStart(2, '0')}-${stops[to - 1]}`), frames = [];
    mkdirSync(dir, { recursive: true });
    const start = Date.now(), take = async () => { const file = join(dir, `${String(frames.length).padStart(3, '0')}.jpg`); await shoot(file); frames.push(file); };
    await run(`eureka.tour.visit(${to - 1}, true), 1`);
    while (Date.now() - start < 60000) {
      await take();
      if (Date.now() - start > 1500 && !await run('eureka.tour.moving')) break;
      await sleep(30);
    }
    await sleep(1000);
    await take();
    strips.push({ name: `${from} ${stops[from - 1]} → ${to} ${stops[to - 1]}`, frames });
    console.log(`${from} → ${to}: ${frames.length} frames in ${((Date.now() - start) / 1000).toFixed(1)} s`);
  };
  // Film each run of neighboring moves forward and then back, so that only its first stop needs a flight unfilmed.
  for (let k = 0; k < moves.length;) {
    let end = k;
    while (moves[end + 1] === moves[end] + 1) end++;
    const [first, last] = [moves[k], moves[end]];
    await run(`eureka.tour.visit(${first - 1}, true), 1`);
    for (let t = 0; t < 600 && !await run(`eureka.tour.index === ${first - 1} && !eureka.tour.moving`); t++) await sleep(100);
    for (let i = first; i <= last; i++) await film(i, i + 1);
    for (let i = last; i >= first; i--) await film(i + 1, i);
    k = end + 1;
  }

  // Each move in a row, from the left
  const html = strips.map((s) => `<h2>${s.name}</h2><div>${s.frames.map((f) => `<img src="${relative(out, f)}">`).join('')}</div>`).join('');
  writeFileSync(join(out, 'index.html'), `<!doctype html><meta charset="utf-8"><title>Tour moves</title><style>body{font:14px sans-serif;background:#222;color:#eee}div{display:flex;flex-wrap:wrap;gap:2px}img{width:200px}</style>${html}`);
  const magick = spawnSync('magick', ['-version']).status === 0;
  if (magick) {
    const rows = strips.map((s, k) => {
      const n = Math.min(20, s.frames.length), row = join(out, `row-${k}.jpg`);
      const picked = Array.from({ length: n }, (_, i) => s.frames[Math.round(i * (s.frames.length - 1) / Math.max(1, n - 1))]);
      spawnSync('magick', [...picked, '-resize', '180x120', '-bordercolor', '#222', '-border', '1', '+append', row]);
      return row;
    });
    spawnSync('magick', [...rows, '-append', join(out, 'sheet.jpg')]);
    for (const row of rows) rmSync(row);
  }
  if (errors.length) console.log('Errors on the page:\n' + errors.join('\n'));
  console.log(`\nFrames in ${out}\nOpen ${join(out, 'index.html')}${magick ? ` or ${join(out, 'sheet.jpg')}` : ''}.`);
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  socket?.close();
  if (!failed) { browser.kill(); await Promise.race([exited, sleep(3000)]); }
  for (const t of timers) clearTimeout(t);
  rmSync(profile, { recursive: true, force: true });
}
