// Take the homepage's pictures of the 3D town, the journey globe, the 1880 map, the family tree and the border globe again,
// together with
// the files that bring them to life, so that each preview starts from its still picture.
// See docs/homepage.md.
//
//   deno run --allow-all scripts/homepage-pictures.mjs [eureka] [globe] [dakota] [tree] [borders] [--url URL]
//
// With no names it takes all five. URL is a running copy of this worktree's site, by default http://localhost:8000
// (see AGENTS.md). The files go straight into website/home and website/home/previews, so look at the diff afterwards.
// It needs Chrome, which draws with the graphics card, and ImageMagick, cwebp and ffmpeg. CHROME names another browser.
import { Buffer } from 'node:buffer';
import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

const PICTURES = ['eureka', 'globe', 'dakota', 'tree', 'borders'];
const args = process.argv.slice(2), asked = [];
let url = 'http://localhost:8000';
for (let i = 0; i < args.length; i++) {
  if (args[i] === '--url' && i + 1 < args.length) url = args[++i];
  else if (args[i].startsWith('--url=')) url = args[i].slice(6);
  else if (PICTURES.includes(args[i])) asked.push(args[i]);
  else {
    console.error(`${args[i]} isn't a picture: name ${PICTURES.join(', ')} or none for all, and --url for the site.`);
    process.exit(2);
  }
}
const wanted = asked.length ? asked : PICTURES;
url = url.replace(/\/$/, '');
const site = new URL('../website/', import.meta.url), home = new URL('home/', site);
const file = (path) => fileURLToPath(new URL(path, home));

for (const tool of ['magick', 'cwebp', 'ffmpeg']) {
  if (spawnSync(tool, ['-version'], { stdio: 'ignore' }).error) {
    console.error(`${tool} is missing. Install ImageMagick, WebP and FFmpeg, for example with brew install imagemagick webp ffmpeg.`);
    process.exit(1);
  }
}
const sh = (command, ...rest) => {
  const done = spawnSync(command, rest, { stdio: ['ignore', 'ignore', 'pipe'] });
  if (done.status !== 0) throw new Error(`${command} ${rest.join(' ')} failed: ${done.stderr}`);
};

// The site must serve this worktree's pages, or the pictures show another version.
const pages = { eureka: 'eureka/js/photographs.js', globe: 'globe/js/main.js', dakota: 'dakota/js/main.js', tree: 'family-tree/js/scene.js', borders: 'borders/js/main.js' };
try {
  for (const name of wanted) {
    const answer = await fetch(`${url}/${pages[name]}`);
    const served = answer.ok ? Buffer.from(await answer.arrayBuffer()) : await answer.body?.cancel();
    if (!served || !served.equals(readFileSync(new URL(pages[name], site)))) {
      throw new Error(`it serves another version of /${pages[name]}`);
    }
  }
} catch (error) {
  console.error(`The site at ${url} won't do (${error.message}). Serve this worktree: php -S localhost:8000 -t website website/index.php`);
  process.exit(1);
}

const work = mkdtempSync(join(tmpdir(), 'homepage-pictures-'));
const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const chrome = process.env.CHROME || { darwin: '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', win32: 'C:/Program Files/Google/Chrome/Application/chrome.exe' }[process.platform] || 'google-chrome';
const profile = join(work, 'chrome');
const gpu = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle'];
const browser = spawn(chrome, ['--headless=new', '--remote-debugging-port=0', '--remote-allow-origins=*', `--user-data-dir=${profile}`,
  '--enable-gpu', ...gpu, '--mute-audio', 'about:blank'], { stdio: 'ignore' });
let failed = null, socket;
browser.on('error', (error) => { failed = error; });
const exited = new Promise((done) => browser.on('exit', done));

// The page's own clock, which the family tree's film steps one frame at a time
const clock = `(() => {
  const real = performance.now.bind(performance), frame = requestAnimationFrame.bind(globalThis);
  let now = null;
  globalThis.__clock = { freeze() { now = real(); }, advance(ms) { now += ms; } };
  performance.now = () => now ?? real();
  globalThis.requestAnimationFrame = (f) => frame((t) => f(now ?? t));
  globalThis.__drawn = () => new Promise((done) => frame(() => frame(() => done(true))));
})()`;

try {
  let port;
  for (let i = 0; i < 100 && !port && !failed; i++) {
    await sleep(100);
    const active = join(profile, 'DevToolsActivePort');
    if (existsSync(active)) port = readFileSync(active, 'utf8').split('\n')[0];
  }
  if (!port) throw new Error(`Chrome did not start (${failed?.message || 'no answer'}). Set CHROME to its path.`);
  const page = await fetch(`http://127.0.0.1:${port}/json`).then((r) => r.json()).then((list) => list.find((t) => t.type === 'page'));
  socket = new WebSocket(page.webSocketDebuggerUrl);
  await new Promise((done, fail) => { socket.onopen = done; socket.onerror = fail; });
  let id = 0;
  const waiting = new Map(), errors = [];
  socket.onmessage = (e) => {
    const m = JSON.parse(e.data);
    if (waiting.has(m.id)) { waiting.get(m.id)(m); waiting.delete(m.id); }
    if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
  };
  const send = (method, params = {}) => new Promise((done, fail) => {
    const n = ++id, timer = setTimeout(() => { waiting.delete(n); fail(new Error(`Chrome did not answer ${method}.`)); }, 30000);
    waiting.set(n, (m) => { clearTimeout(timer); m.error ? fail(new Error(`${method}: ${m.error.message}`)) : done(m.result); });
    socket.send(JSON.stringify({ id: n, method, params }));
  });
  const run = async (expression) => {
    const { result, exceptionDetails } = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (exceptionDetails) throw new Error(`${expression.slice(0, 80)}: ${exceptionDetails.exception?.description || exceptionDetails.text}`);
    return result.value;
  };
  const until = async (expression, what, seconds = 90) => {
    for (let i = 0; i < seconds * 4; i++) {
      if (await run(`(() => { try { return !!(${expression}); } catch { return false; } })()`)) return;
      await sleep(250);
    }
    throw new Error(`${what} didn't happen within ${seconds} s.`);
  };
  const open = async (address, width, height, scale, motion = 'no-preference') => {
    await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: motion }] });
    await send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: scale, mobile: false });
    await send('Page.navigate', { url: 'about:blank' });
    await sleep(300);
    await send('Page.navigate', { url: url + address });
  };
  const hide = (css) => run(`document.head.append(Object.assign(document.createElement('style'), { textContent: ${JSON.stringify(css)} }))`);
  const box = (selector) => run(`(() => { const r = document.querySelector('${selector}').getBoundingClientRect(); return { x: r.left, y: r.top, width: r.width, height: r.height }; })()`);
  const shoot = async (path, clip) => {
    const { data } = await send('Page.captureScreenshot', { format: 'png', ...(clip && { clip: { ...clip, scale: 1 } }) });
    writeFileSync(path, Buffer.from(data, 'base64'));
  };
  const transparent = (on) => send('Emulation.setDefaultBackgroundColorOverride', on ? { color: { r: 0, g: 0, b: 0, a: 0 } } : {});
  const mouse = (type, x, y) => send('Input.dispatchMouseEvent', { type, x, y, button: 'left', buttons: type === 'mouseReleased' ? 0 : 1, clickCount: type === 'mouseMoved' ? 0 : 1 });
  await send('Runtime.enable');
  await send('Page.enable');
  await send('Page.addScriptToEvaluateOnNewDocument', { source: clock });

  const webp = (from, to, quality, ...options) => sh('cwebp', '-quiet', '-q', String(quality), '-m', '6', '-metadata', 'none', ...options, from, '-o', file(to));
  const still = (name, captures) => join(work, `${name}-${captures}.png`);
  const small = (from, to) => sh('magick', from, '-resize', '960x720!', to);
  // A comparison: the left picture up to the split, the right one after it, and the divider over both
  const compare = (name, left, right, divider, split, [leftFile, rightFile]) => {
    for (const part of [left, right, divider]) small(part, part.replace(/\.png$/, '-960.png'));
    const [l, r, d] = [left, right, divider].map((part) => part.replace(/\.png$/, '-960.png'));
    const joined = still(name, 'still');
    sh('magick', l, '(', r, '-crop', `${960 - split}x720+${split}+0`, ')', '-geometry', `+${split}+0`, '-composite', d, '-composite', joined);
    webp(joined, `${name}.webp`, 82, '-sharp_yuv');
    webp(l, `previews/${leftFile}`, 80, '-sharp_yuv');
    webp(r, `previews/${rightFile}`, 80, '-sharp_yuv');
    webp(d, `previews/${name}-divider.webp`, 90, '-alpha_q', '100', '-exact');
    console.log(`${name}: divider at ${(split / 9.6).toFixed(3)}% of the picture, as data-split in index.php`);
  };

  if (wanted.includes('eureka')) {
    // The store comparison at 1200 × 900, all photograph, all town, and the divider alone
    await open('/eureka/#1893/photo/hardware', 1200, 900, 2);
    await until(`document.body && !/Building the town/.test(document.body.innerText) && document.querySelector('#plate.developed')`, 'Opening the store photograph', 180);
    await sleep(8000);
    await hide('#plate-tip, #mix, #divider { visibility: hidden !important; }');
    const plate = await box('#plate'), clip = { x: plate.x + 24, y: plate.y + 2, width: 960, height: 720 };
    const mix = (percent) => run(`(() => { const a = document.getElementById('mix'); a.value = ${percent}; a.dispatchEvent(new Event('input')); })()`);
    for (const [part, percent] of [['photo', 100], ['model', 0]]) {
      await mix(percent);
      await sleep(2500);
      await shoot(still('eureka', part), clip);
    }
    await mix(50);
    await sleep(1500);
    await hide(`html, body, #plate { background: transparent !important; box-shadow: none !important; } body * { visibility: hidden !important; }
      #plate::before { display: none !important; } #divider { visibility: visible !important; } #divider span { visibility: hidden !important; }`);
    await transparent(true);
    await sleep(500);
    await shoot(still('eureka', 'divider'), clip);
    await transparent(false);
    // The divider stands in the middle of the plate
    compare('eureka', still('eureka', 'photo'), still('eureka', 'model'), still('eureka', 'divider'), Math.round(plate.width / 2 - 24),
      ['eureka-photo.webp', 'eureka-model.webp']);
  }

  if (wanted.includes('globe')) {
    // The Mosel's crossing as the journey globe plays it in a 600 × 450 window without its panel, a frame every 1/30 s of
    // the page's clock. The film starts just past Southampton, 9.5 s after she sails from Bremerhaven, and ends off Cape
    // Cod before the camera goes down into New York harbor. Its last half second fades into the half second before its
    // first frame, so that it loops without a jump.
    const first = 270, fade = 15, last = 575;
    await open('/globe/#journey/europe', 600, 450, 1.6);
    await until(`window.globe?.view && document.getElementById('next')`, 'Drawing the journey globe');
    await sleep(6000);
    // Without its header the globe fills the window
    await hide('header, nav { display: none !important; } #panel, #strip, #zoom, #key, #credits, #chip, #loading, #map-year, #bar { visibility: hidden !important; }');
    await run(`dispatchEvent(new Event('resize'))`);
    await sleep(3000);
    await run('__clock.freeze()');
    await run(`document.getElementById('next').click()`);
    const frames = join(work, 'globe');
    mkdirSync(frames);
    for (let i = 0; i <= last; i++) {
      await run(`__clock.advance(${1000 / 30}); __drawn()`);
      // Time for the relief and water of the places that come into view
      await sleep(i < first ? 40 : 150);
      if (i >= first) await shoot(join(frames, `${String(i).padStart(4, '0')}.png`));
    }
    webp(join(frames, `${String(first + fade).padStart(4, '0')}.png`), 'globe.webp', 78, '-sharp_yuv');
    sh('ffmpeg', '-v', 'error', '-y', '-framerate', '30', '-start_number', String(first + fade), '-i', join(frames, '%04d.png'),
      '-framerate', '30', '-start_number', String(first), '-i', join(frames, '%04d.png'),
      '-filter_complex', `[0]trim=end_frame=${last + 1 - first - fade},setpts=PTS-STARTPTS[a];[1]trim=end_frame=${fade},setpts=PTS-STARTPTS[b];` +
        `[a][b]xfade=transition=fade:duration=${fade / 30}:offset=${(last + 1 - first - 2 * fade) / 30},fps=24,scale=720:540:flags=lanczos`,
      '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '32', '-g', '240', '-pix_fmt', 'yuv420p', '-an', '-map_metadata', '-1',
      '-movflags', '+faststart', file('previews/globe.mp4'));
    console.log(`globe: ${((last + 1 - first - fade) / 30).toFixed(1)} s from Southampton toward New York`);
  }

  if (wanted.includes('dakota')) {
    // The map in Compare with the panel closed, around the curtain: 1880 alone, today alone and the curtain alone
    await open('/dakota/', 1200, 800, 2);
    await until(`document.querySelector('#atlas')?.dataset.view`, 'Drawing the 1880 map');
    await sleep(3000);
    await run(`document.getElementById('shut').click()`);
    await sleep(1500);
    await run(`document.querySelector('#view [data-view=compare]').click()`);
    await sleep(4000);
    await hide(`#view, #zoom, #county, #isaaks, #seek, #reveal, #place, #tip, #credit, #legend, #inset, #thread { visibility: hidden !important; }
      .bare #curtain { visibility: hidden !important; }`);
    const curtain = await box('#curtain'), middle = curtain.x + curtain.width / 2, clip = { x: middle - 400, y: 85, width: 800, height: 600 };
    const key = (k) => run(`document.getElementById('curtain').dispatchEvent(new KeyboardEvent('keydown', { key: '${k}', bubbles: true }))`);
    await run(`document.body.classList.add('bare')`);
    for (const [part, k] of [['then', 'End'], ['now', 'Home']]) {
      await key(k);
      await sleep(6000);
      await shoot(still('dakota', part), clip);
    }
    // Compare again puts the curtain back in the middle
    await run(`document.body.classList.remove('bare'); document.querySelector('#view [data-view=compare]').click()`);
    await sleep(2000);
    await hide(`html, body, #map { background: transparent !important; box-shadow: none !important; } body * { visibility: hidden !important; }
      #atlas, #atlas * { display: none !important; } #curtain, #curtain * { visibility: visible !important; }`);
    await transparent(true);
    await sleep(800);
    await shoot(still('dakota', 'curtain'), clip);
    await transparent(false);
    compare('dakota', still('dakota', 'then'), still('dakota', 'now'), still('dakota', 'curtain'), 480, ['dakota-1880.webp', 'dakota-today.webp']);
  }

  if (wanted.includes('tree')) {
    // The tree in a 600 × 450 window without its header and footer, turned 40° toward the sunset and back in 10 s.
    // Without motion the branches stand still in the wind, so that the film loops.
    await open('/family-tree/', 600, 450, 1.6, 'reduce');
    await until(`document.getElementById('status')?.hidden && document.querySelectorAll('#labels *').length > 5`, 'Drawing the family tree');
    await sleep(5000);
    await hide('header, footer, #panel, #status { visibility: hidden !important; }');
    await sleep(1000);
    await run('__clock.freeze()');
    const frames = join(work, 'tree'), count = 300, reach = (40 * Math.PI / 180) / 0.006, x0 = 420, y0 = 430;
    mkdirSync(frames);
    await mouse('mouseMoved', x0, y0);
    await mouse('mousePressed', x0, y0);
    for (let i = 0; i < count; i++) {
      if (i) await mouse('mouseMoved', x0 - reach * (1 - Math.cos(2 * Math.PI * i / count)) / 2, y0);
      await run(`__clock.advance(${1000 / 30}); __drawn()`);
      await shoot(join(frames, `${String(i).padStart(4, '0')}.png`));
    }
    await mouse('mouseReleased', x0, y0);
    webp(join(frames, '0000.png'), 'family-tree.webp', 68);
    sh('ffmpeg', '-v', 'error', '-y', '-framerate', '30', '-i', join(frames, '%04d.png'), '-vf', 'fps=24,scale=720:540:flags=lanczos',
      '-c:v', 'libx264', '-preset', 'veryslow', '-crf', '32', '-g', '240', '-pix_fmt', 'yuv420p', '-an', '-map_metadata', '-1',
      '-movflags', '+faststart', file('previews/family-tree.mp4'));
    console.log('tree: 10 s turning 40° and back');
  }

  if (wanted.includes('borders')) {
    // The globe in 1805 with the family at Pabianice, turned to Europe and the Atlantic, in a window whose map is
    // 600 × 450. Then a frame a year, from 1805 to 2026 and round from 1700: data-years in index.php.
    await open('/borders/#1805/pabianice', 980, 590, 1.6, 'reduce');
    await until(`globalThis.borders?.globe && document.getElementById('loading')?.hidden !== false`, 'Drawing the border globe');
    await sleep(6000);
    await hide('#views, #zoom, #tip, #loading { visibility: hidden !important; }');
    // A little east of the middle of Europe, where the name of Pabianice finds room beside its ring
    await run(`borders.globe.view.fly({ lon: 0.5, lat: 47, span: 9000 }, { instant: true })`);
    await sleep(5000);
    const clip = await box('#stage'), frames = join(work, 'borders');
    mkdirSync(frames);
    const years = [...Array.from({ length: 2026 - 1805 + 1 }, (_, i) => 1805 + i), ...Array.from({ length: 1805 - 1700 }, (_, i) => 1700 + i)];
    for (const [i, year] of years.entries()) {
      if (i) {
        await run(`borders.setYear(${year}, { quiet: true })`);
        await sleep(200);
        await run('__drawn()');
      }
      await shoot(join(frames, `${String(i).padStart(4, '0')}.png`), clip);
    }
    webp(join(frames, '0000.png'), 'borders.webp', 76, '-sharp_yuv');
    sh('ffmpeg', '-v', 'error', '-y', '-framerate', '20', '-i', join(frames, '%04d.png'), '-c:v', 'libx264', '-preset', 'veryslow',
      '-crf', '25', '-tune', 'animation', '-g', '200', '-pix_fmt', 'yuv420p', '-an', '-map_metadata', '-1', '-movflags', '+faststart',
      file('previews/borders.mp4'));
    console.log('borders: 1805 to 2026 and 1700 to 1804, 20 years a second');
  }

  if (errors.length) console.error(`The pages reported errors:\n${[...new Set(errors)].slice(0, 5).join('\n')}`);
  for (const [name, path] of [['eureka', 'eureka.webp'], ['globe', 'globe.webp'], ['dakota', 'dakota.webp'], ['tree', 'family-tree.webp'], ['borders', 'borders.webp']]) {
    if (!wanted.includes(name)) continue;
    const size = statSync(file(path)).size;
    console.log(`${path}: ${Math.round(size / 1000)} kB${size > 100000 ? ', over the 100 kB that a picture of the homepage may have' : ''}`);
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  socket?.close();
  browser.kill();
  if (await Promise.race([exited.then(() => true), sleep(5000)]) !== true) browser.kill('SIGKILL');
  // Only the folder that this run made for its frames and its browser
  try { rmSync(work, { recursive: true, force: true }); } catch { console.error(`Could not remove ${work}.`); }
}
