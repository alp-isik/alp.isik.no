// Puts the black print as a preview into another copy of this repo, whose front page is still the album:
//   node scripts/preview.js <folder of that copy>
// There it opens at /black-print/. Its folder is copied as it is. Only the page moves one folder down, so its links change.
import { cpSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../site', import.meta.url));
const copy = process.argv[2];
if (!copy) {
  console.error('Usage: node scripts/preview.js <folder of the other copy>');
  process.exit(1);
}

// Each change must fit exactly as often as it says, or the page has changed and this script no longer fits.
const CHANGES = [
  // Only the front page gets the old addresses of the album.
  [/ {6}\/\/ The photo album stood at this address first[\s\S]*?location\.replace\(.*\n\n/g, '', 1],
  [/<title>/g, '<meta name="robots" content="noindex" />\n    <title>', 1],
  [/"https:\/\/alp\.isik\.no\/"/g, '"https://alp.isik.no/black-print/"', 2],
  [/(href|src)="album\/"/g, '$1="../"', 1],
  [/(href|src)="(?=img\/|alp-isik-cv\.pdf)/g, '$1="../', 2],
];

let page = readFileSync(join(SITE, 'index.html'), 'utf8');
for (const [pattern, text, times] of CHANGES) {
  const found = page.match(pattern)?.length ?? 0;
  if (found !== times) throw new Error(`${pattern} fits ${found} times, not ${times}`);
  page = page.replace(pattern, text);
}
page = page.replace(/(href|src)="black-print\//g, '$1="');

const target = join(copy, 'site', 'black-print');
rmSync(target, { recursive: true, force: true });
cpSync(join(SITE, 'black-print'), target, { recursive: true });
writeFileSync(join(target, 'index.html'), page);
