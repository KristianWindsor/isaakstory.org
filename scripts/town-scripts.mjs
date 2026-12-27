// The scripts of the 3D town, for tests that run without a browser. The page tells the
// browser where to find three.js. Here a temporary copy of the scripts names the file itself.
import { cpSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';

const town = new URL('../website/eureka/', import.meta.url);
export const data = (name) => JSON.parse(readFileSync(new URL(`data/${name}.json`, town), 'utf8'));

/** Calls `use(load)`, where `load(name)` imports one of the scripts in website/eureka/js/, or 'three.js'. */
export async function withScripts(use) {
  const site = mkdtempSync(join(tmpdir(), 'eureka-')), copy = join(site, 'eureka');
  try {
    cpSync(new URL('js', town), join(copy, 'js'), { recursive: true });
    cpSync(new URL('vendor', town), join(copy, 'vendor'), { recursive: true });
    cpSync(new URL('../history/links.js', town), join(site, 'history', 'links.js'));
    writeFileSync(join(site, 'package.json'), '{ "type": "module" }');
    const three = pathToFileURL(join(copy, 'vendor', readdirSync(join(copy, 'vendor')).find((f) => /^three-.*\.js$/.test(f)))).href;
    for (const dir of ['js', 'js/modern']) for (const f of readdirSync(join(copy, dir))) if (f.endsWith('.js')) {
      const path = join(copy, dir, f);
      writeFileSync(path, readFileSync(path, 'utf8').replace(/ from 'three';/g, ` from '${three}';`));
    }
    await use((name) => import(name === 'three.js' ? three : pathToFileURL(join(copy, 'js', name)).href));
  } finally {
    rmSync(site, { recursive: true });
  }
}
