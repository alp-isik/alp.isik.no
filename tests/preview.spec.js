// The preview of the black print at /black-print/: everything on it loads, it stays on this site, and it leads to the album.
import { expect, test } from '@playwright/test';

for (const [name, width, height] of [
  ['phone', 390, 844],
  ['desktop', 1440, 900],
]) {
  test(`the preview works from top to bottom on a ${name}`, async ({ page, request, baseURL }) => {
    const problems = [];
    page.on('pageerror', (error) => problems.push(error.message));
    page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
    page.on('response', (response) => response.status() >= 400 && problems.push(response.url()));
    page.on('request', (one) => one.url().startsWith(baseURL) || problems.push(one.url()));
    await page.setViewportSize({ width, height });
    // GitHub Pages sends the address without its last slash on, and so does the server here.
    await page.goto('/black-print');
    await expect(page).toHaveURL('/black-print/');
    await expect(page.locator('meta[name="robots"]')).toHaveAttribute('content', 'noindex');

    await expect(page.locator('.project')).toHaveCount(3);
    for (const section of await page.locator('.title-block, .project, .way, .parts, footer').all()) {
      await section.scrollIntoViewIfNeeded();
    }
    const files = await page
      .locator('video, img, a.button[href$=".pdf"], link[rel*="icon"]')
      .evaluateAll((all) => all.flatMap((one) => [one.src ?? one.href, one.poster]).filter(Boolean));
    const share = await page.locator('meta[property="og:image"]').getAttribute('content');
    for (const file of [...files, new URL(share).pathname]) {
      expect((await request.get(file)).status(), file).toBe(200);
    }

    await page.getByRole('link', { name: 'Photo album' }).click();
    await expect(page).toHaveURL(/^http:\/\/[^/]+\/(#.*)?$/);
    await expect(page.locator('.title-block')).toHaveCount(0);
    expect(problems).toEqual([]);
  });
}
