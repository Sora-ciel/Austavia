/**
 * A production build carries none of the markdown lab.
 *
 * Asked 2026-11-27: the lab is "only in Arial Staging and not the real
 * Austavia, so that it doesn't hold space in the real app". Every route into
 * it sits behind `import.meta.env.MODE !== 'production'`, which Vite settles
 * at build time -- but a single static import anywhere would quietly bring it
 * all back. So after every production build (`npm run build`, as postbuild)
 * this looks at what was actually built, and fails if any of it is there.
 * Staging builds (`build:staging`) do not run it; they are meant to carry it.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

const TRACES = ['MarkdownLab', '__markdownLab', 'markdown-lab-', 'Markdown lab'];
const root = new URL('../dist/', import.meta.url).pathname;

function* files(dir) {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) yield* files(path);
    else if (/\.(js|html|css|map)$/.test(name)) yield path;
  }
}

const found = [];
for (const path of files(root)) {
  const text = readFileSync(path, 'utf8');
  for (const trace of TRACES) if (text.includes(trace)) found.push(`${path.slice(root.length)}: ${trace}`);
}

if (found.length) {
  console.error('The markdown lab is in a production build; it must only be in staging and dev builds:');
  for (const line of found) console.error(`  ${line}`);
  process.exit(1);
}
console.log('Production build: no trace of the markdown lab.');
