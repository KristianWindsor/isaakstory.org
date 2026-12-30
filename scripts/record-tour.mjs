// Film the guided tour's moves in headless Chrome, both ways, for a last look by eye.
// scripts/tour.mjs measures the moves in seconds; this shows what they look like.
//
//   deno run --allow-all scripts/record-tour.mjs MOVES [--url URL] [--out DIR] [--since REF]
//
// MOVES are stop numbers: 4 films the move from stop 4 to 5 and back, 4-7 every move between
// stops 4 and 7, changed every move that differs from the approved version (--since, by default
// origin/main), and all the whole tour. URL is a running copy of the site, by default
// http://localhost:8000/eureka/ (see AGENTS.md). Each move becomes a strip of frames,
// out/sheet.jpg if ImageMagick is installed, and out/index.html in any case.
// Chrome draws with the graphics card, which it needs for smooth frames. CHROME names another browser.
import { Buffer } from 'node:buffer';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve } from 'node:path';
import process from 'node:process';
import { tourAt, untouched } from './tour-moves.mjs';

const args = process.argv.slice(2), option = (name, fallback) => { const i = args.indexOf(name); return i >= 0 ? args[i + 1] : fallback; };
const url = option('--url', 'http://localhost:8000/eureka/'), out = resolve(option('--out', mkdtempSync(join(tmpdir(), 'tour-'))));
const asked = args.filter((a, i) => !a.startsWith('--') && !['--url', '--out', '--since'].includes(args[i - 1]));
if (!asked.length) { console.error('Name the moves to film, such as 4 or 4-7 or all.'); process.exit(2); }
const chrome = process.env.CHROME || { darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }[process.platform] || 'google-chrome';
const tour = JSON.parse(readFileSync(new URL('../website/eureka/data/tour.json', import.meta.url), 'utf8')), local = tour.stops.map((s) => s.id);
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

// Chrome picks a free port and writes it into its profile, so another browser's port is never used.
const profile = mkdtempSync(join(tmpdir(), 'tour-chrome-'));
const gpu = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle'];
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', '--remote-allow-origins=*', `--user-data-dir=${profile}`, '--enable-gpu', ...gpu, 'about:blank'], { stdio: 'ignore' });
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
    socket.send(JSON.stringify({ id: n, method, params }));
  });
  const run = async (expression) => (await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true }))?.result?.value;
  const shoot = async (file) => writeFileSync(file, Buffer.from((await send('Page.captureScreenshot', { format: 'jpeg', quality: 60 })).data, 'base64'));

  await send('Runtime.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 800, deviceScaleFactor: 1, mobile: false });
  await send('Page.navigate', { url });
  for (let i = 0; i < 600 && !await run(`!!globalThis.eureka?.tour && !/Building the town/.test(document.body.innerText)`); i++) await sleep(200);
  const stops = await run('eureka.tour?.stops.map((s) => s.id)');
  if (!stops) throw new Error(`No tour at ${url}. Is the site running there?`);
  if (stops.join() !== local.join()) console.log(`The site at ${url} serves another tour than tour.json here. Filming what it serves.`);

  // Moves as the numbers of the stops they leave
  const moves = [];
  for (const word of asked.flatMap((a) => a.split(','))) {
    if (word === 'changed') {
      const since = option('--since', 'origin/main'), before = tourAt(since);
      if (!before) throw new Error(`Could not read tour.json at ${since}.`);
      tour.stops.slice(1).forEach((s, i) => { if (!untouched(tour, before, i) && !moves.includes(i + 1)) moves.push(i + 1); });
      continue;
    }
    const [a, b] = word === 'all' ? [1, stops.length] : word.split('-').map(Number), last = Math.min(b || a + 1, stops.length);
    for (let i = a; i < last; i++) if (i >= 1 && !moves.includes(i)) moves.push(i);
  }
  if (!moves.length) throw Object.assign(new Error('No moves to film: every move is as approved.'), { calm: true });
  moves.sort((a, b) => a - b);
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
  // Film each move there and back, carrying on from wherever the camera already is.
  let at = null;
  for (const i of moves) {
    if (at === i + 1) { await film(i + 1, i); await film(i, i + 1); at = i + 1; continue; }
    if (at !== i) {
      await run(`eureka.tour.visit(${i - 1}, true), 1`);
      for (let t = 0; t < 600 && !await run(`eureka.tour.index === ${i - 1} && !eureka.tour.moving`); t++) await sleep(100);
    }
    await film(i, i + 1);
    await film(i + 1, i);
    at = i;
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
  if (!error.calm) process.exitCode = 1;
} finally {
  socket?.close();
  if (!failed) { browser.kill(); await Promise.race([exited, sleep(3000)]); }
  rmSync(profile, { recursive: true, force: true });
}
