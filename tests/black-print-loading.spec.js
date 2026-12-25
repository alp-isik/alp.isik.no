// The black print while it loads: the list of projects has its room from the start, so nothing jumps.
import { expect, test } from '@playwright/test';

for (const [name, width, height] of [
  ['phone', 390, 844],
  ['small phone', 360, 640],
  ['desktop', 1440, 900],
]) {
  test(`nothing jumps while it loads on a ${name}, also when the font is late`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // The page is painted before its script is here.
    await page.route('**/js/main.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
      await route.continue();
    });
    await page.route('**/*.woff2', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 350));
      await route.continue();
    });
    await page.addInitScript(() => {
      window.jumps = 0;
      new PerformanceObserver((list) => {
        for (const { value } of list.getEntries()) window.jumps += value;
      }).observe({ type: 'layout-shift', buffered: true });
    });
    await page.goto('/');
    await expect(page.locator('.project')).toHaveCount(3);
    await page.evaluate(() => document.fonts.ready);
    // Two frames later the jump is counted.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    // 0.1 is what the web calls good. The font that comes in may move a word by a few pixels.
    expect(await page.evaluate(() => window.jumps)).toBeLessThan(0.03);
  });
}

test('without its script the page still says who he is, how he got here and where the code is', async ({ page }) => {
  await page.route('**/js/main.js', (route) => route.abort());
  await page.goto('/');
  await expect(page.locator('.without-script')).toBeVisible();
  await expect(page.getByRole('region', { name: 'How I got here' }).getByRole('listitem')).toHaveCount(6);
  await expect(page.locator('#films')).toBeHidden();
});
