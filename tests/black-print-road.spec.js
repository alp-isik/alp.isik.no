// "How I got here" on the black print: a road of six stops with a thing on each one. The photo album shows the same things.
import { expect, test } from '@playwright/test';

const STOPS = [
  ['2017 - 2021', 'Journalism', 'A bachelor’s degree in Kastamonu, Turkey, with an Erasmus exchange in Poland.'],
  [
    '2021 - 2022',
    'Cabin crew',
    'First the call center of Turkish Airlines, then 100+ flights with SunExpress. I still know where the exits are.',
  ],
  ['2023 - 2024', 'Learning Norwegian', 'A new country and a new language. I speak it at level B2 now.'],
  [
    'since 2024',
    'Starbucks',
    'Barista. I also tried a staffing plan for my store for one month, made with a Node.js script.',
  ],
  ['2025 - 2027', 'Noroff', 'Back-end development.'],
  ['next', 'This spot is free', 'For my first job as a developer.'],
];
const THINGS = ['press-pass', 'wings', 'mitten', 'paper-cup', 'student-card'].map((name) => `/img/road/${name}.webp`);
const SIZES = [
  ['desktop', { width: 1440, height: 900 }],
  ['phone', { width: 390, height: 844 }],
];

const getRoad = (page) => page.getByRole('region', { name: 'How I got here' });

// The address of each picture that has loaded.
const readLoaded = (pictures) =>
  pictures.evaluateAll((all) =>
    all.filter(({ complete, naturalWidth }) => complete && naturalWidth > 0).map(({ src }) => new URL(src).pathname),
  );

// How each text stands out from the paper (WCAG), with every opacity above it.
function measureContrasts(road) {
  const read = (color) => color.match(/[\d.]+/g).map(Number);
  const getLight = (color) => {
    const [red, green, blue] = color.map((value) => {
      const share = value / 255;
      return share <= 0.04045 ? share / 12.92 : ((share + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * red + 0.7152 * green + 0.0722 * blue;
  };
  const paper = read(getComputedStyle(document.body).backgroundColor);
  return [...road.querySelectorAll('h3, p')].map((text) => {
    let opacity = 1;
    for (let one = text; one; one = one.parentElement) opacity *= Number(getComputedStyle(one).opacity);
    const ink = read(getComputedStyle(text).color).map(
      (value, index) => paper[index] + (value - paper[index]) * opacity,
    );
    return (getLight(ink) + 0.05) / (getLight(paper) + 0.05);
  });
}

for (const [name, viewport] of SIZES) {
  for (const reducedMotion of ['no-preference', 'reduce']) {
    test(`on a ${name}, motion: ${reducedMotion}, all six stops show with their words and things`, async ({ page }) => {
      await page.setViewportSize(viewport);
      await page.emulateMedia({ reducedMotion });
      await page.goto('/');
      const road = getRoad(page);
      const stops = road.getByRole('listitem');
      await expect(stops).toHaveCount(STOPS.length);
      for (const [index, [date, title, text]] of STOPS.entries()) {
        const stop = stops.nth(index);
        await stop.scrollIntoViewIfNeeded();
        await expect(stop.getByRole('heading')).toHaveText(title);
        await expect(stop.getByRole('paragraph')).toHaveText([date, text]);
        await expect(stop.locator('.thing > *')).toHaveCSS('opacity', '1');
      }
      await expect.poll(() => readLoaded(road.locator('img'))).toEqual(THINGS);
      // 4.5:1 is what small text needs.
      expect(Math.min(...(await road.evaluate(measureContrasts)))).toBeGreaterThanOrEqual(4.5);
      expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(viewport.width);
    });
  }
}

test('with less motion the road stands there before anybody scrolls to it', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const thing of await getRoad(page).locator('.thing > *').all()) await expect(thing).toHaveCSS('opacity', '1');
});

test('the photo album shows the same five things', async ({ page }) => {
  await page.goto('/album/#about');
  await page.waitForFunction(() => !('loading' in document.documentElement.dataset));
  await expect.poll(() => readLoaded(page.locator('#about .way img'))).toEqual(THINGS);
});
