// Draws the puzzle cube of the desk with the code of the page: npm run cube. Then run desk.py, which gives it its shadow.
import { spawn } from 'node:child_process';
import { writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const PORT = 5324;
const WIDTH = 1000;
const OUT = new URL('../../art/desk/', import.meta.url);

const server = spawn(process.execPath, [fileURLToPath(new URL('../serve.js', import.meta.url))], {
  env: { ...process.env, PORT },
});
await new Promise((ready) => server.stdout.once('data', ready));
const browser = await chromium.launch({ channel: 'chrome' });
try {
  const page = await browser.newPage();
  await page.goto(`http://127.0.0.1:${PORT}/`);
  for (const [name, light] of [
    ['cube', 'day-desk'],
    ['cube-night', 'night-desk'],
  ]) {
    const picture = await page.evaluate(
      async ([light, width]) => {
        const { drawForDesk } = await import('/js/cube-desk.js');
        const { atFirst } = await import('/js/cube-state.js');
        return drawForDesk(atFirst(), light, width).toDataURL('image/webp', 1);
      },
      [light, WIDTH],
    );
    await writeFile(new URL(`${name}.webp`, OUT), Buffer.from(picture.split(',')[1], 'base64'));
  }
} finally {
  await browser.close();
  server.kill();
}
