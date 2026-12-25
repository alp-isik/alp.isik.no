// The black print while it loads: the list of projects has its room from the start, so nothing jumps.
import { expect, test } from '@playwright/test';

for (const [name, width, height] of [
  ['phone', 390, 844],
  ['desktop', 1440, 900],
]) {
  test(`nothing jumps while it loads on a ${name}`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    // The page is painted before its script is here.
    await page.route('**/js/main.js', async (route) => {
      await new Promise((resolve) => setTimeout(resolve, 500));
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
    // Two frames later the jump is counted.
    await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
    // 0.1 is what the web calls good. The font that comes in may move a word by a few pixels.
    expect(await page.evaluate(() => window.jumps)).toBeLessThan(0.03);
  });
}
