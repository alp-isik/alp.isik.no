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

// How each text of a part stands out from the paper (WCAG), with every opacity above it.
function measureContrasts(part) {
  const read = (color) => color.match(/[\d.]+/g).map(Number);
  const getLight = (color) => {
    const [red, green, blue] = color.map((value) => {
      const share = value / 255;
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const paper = read(getComputedStyle(document.body).backgroundColor);
  return [...part.querySelectorAll('h3, p:not(.date)')].map((text) => {
    let opacity = 1;
    for (let one = text; one; one = one.parentElement) opacity *= Number(getComputedStyle(one).opacity);
    const ink = read(getComputedStyle(text).color).map(
      (value, index) => paper[index] + (value - paper[index]) * opacity,
    );
    return (getLight(ink) + 0.05) / (getLight(paper) + 0.05);
  });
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
  // What did not run is out of the light, and its words can still be read: 4.5:1 or more.
  const readContrasts = (name) => way.getByRole('listitem').filter({ hasText: name }).evaluate(measureContrasts);
  await expect.poll(async () => Math.max(...(await readContrasts('Starbucks')))).toBeLessThan(6);
  expect(Math.min(...(await readContrasts('Starbucks')))).toBeGreaterThanOrEqual(4.5);
  expect(Math.min(...(await readContrasts('Poland')))).toBeGreaterThan(8);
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
