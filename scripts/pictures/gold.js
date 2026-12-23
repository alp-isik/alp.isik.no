// Makes the gold print of the covers as a white mask: npm run gold. Then run book.py, which presses it into the cloth.
// gold.html draws it, in the font of the page.
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';

const SIZES = { front: [1160, 1502], tall: [800, 1502], back: [928, 1202] };
const PAGE = new URL('gold.html', import.meta.url);
const OUT = fileURLToPath(new URL('../../art/book/', import.meta.url));

const browser = await chromium.launch({ channel: 'chrome', args: ['--allow-file-access-from-files'] });
const page = await browser.newPage();
for (const [kind, [width, height]] of Object.entries(SIZES)) {
  await page.setViewportSize({ width, height });
  await page.goto(`${PAGE}?cover=${kind}`);
  await page.evaluate(() => document.fonts.ready);
  await page.waitForTimeout(200);
  await page.screenshot({ path: `${OUT}gold-${kind}.png`, omitBackground: true });
}
await browser.close();
