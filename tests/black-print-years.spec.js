// The line of years on the black print: it ends at today with everything in the light, and the handle shows what ran when.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1600, height: 900 } });

async function openYears(page) {
  await page.goto('/');
  const way = page.locator('.way');
  await way.evaluate((element) => element.scrollIntoView({ block: 'center' }));
  await expect(way).not.toHaveAttribute('data-moved');
  const slider = way.getByRole('slider');
  return { way, slider, words: way.locator('#way-at') };
}

test('it stops at today, and every part can be read', async ({ page }) => {
  const { way, words } = await openYears(page);
  await expect(words).toHaveText('Now: Starbucks and Noroff');
  for (const part of await way.getByRole('listitem').all()) await expect(part).toHaveCSS('opacity', '1');
});

test('the handle shows what ran at the same time', async ({ page }) => {
  const { way, slider, words } = await openYears(page);
  const box = await slider.boundingBox();
  const at = (months) => [box.x + 8 + (months / 132) * (box.width - 16), box.y + box.height / 2];
  await page.mouse.click(...at(27.5)); // April 2019
  await expect(words).toHaveText('April 2019: Journalism and Poland');
  await expect(way.getByRole('listitem').filter({ hasText: 'Starbucks' })).toHaveCSS('opacity', '0.4');
  await page.mouse.click(...at(80.5)); // September 2023
  await expect(words).toHaveText('September 2023: Learning Norwegian');
});

test('with less motion it stands at today at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  await expect(page.locator('#way-at')).toHaveText('Now: Starbucks and Noroff');
});

test('on a phone there is no handle, and all years can be read', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  await expect(page.locator('.way').getByRole('slider')).toBeHidden();
  await expect(page.locator('.way .date')).toHaveCount(7);
  await expect(page.getByText('2023 - 2024')).toBeVisible();
});
