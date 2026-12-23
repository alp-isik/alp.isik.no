// Goes through the album as a visitor: it opens by itself, every page comes forward and back, and nothing is missing.
import { expect, test } from '@playwright/test';

const WIDE = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

// What stands in the address after each turn. On a phone a part with two pages shows up twice.
const WIDE_PAGES = [
  ...['cover', 'hi', 'hello', 'postcard-earth', 'postcard-earth-2', 'chorelog', 'chorelog-2'],
  ...['lever', 'lever-2', 'about', 'next', 'end'],
];
const PHONE_PAGES = WIDE_PAGES.flatMap((page) => (['hello', 'about', 'next'].includes(page) ? [page, page] : page));

const openPage = (page) => page.evaluate(() => document.documentElement.dataset.open);
const isStill = (page) =>
  page.waitForFunction(
    () => !('turning' in document.documentElement.dataset || 'loading' in document.documentElement.dataset),
  );

// Every answer must be fine, and the console must stay empty.
function watch(page) {
  const problems = [];
  page.on('response', (r) => r.status() >= 400 && problems.push(`${r.status()} ${r.url()}`));
  page.on('console', (m) => ['error', 'warning'].includes(m.type()) && problems.push(m.text()));
  page.on('pageerror', (e) => problems.push(e.message));
  return problems;
}

async function start(page, address = '/') {
  await page.goto(address);
  await isStill(page);
}

async function press(page, key) {
  const before = await page.evaluate(() => history.length + location.hash);
  await page.keyboard.press(key);
  await page.waitForFunction((old) => history.length + location.hash !== old, before);
  await page.waitForTimeout(150); // the pictures of the next page come first, then it turns
  await isStill(page);
}

for (const [name, viewport, pages] of [
  ['wide', WIDE, WIDE_PAGES],
  ['phone', PHONE, PHONE_PAGES],
]) {
  test(`${name}: every page, forward and back`, async ({ page }) => {
    test.setTimeout(90_000);
    const problems = watch(page);
    await page.setViewportSize(viewport);
    await start(page, '/#cover');

    const forward = [await openPage(page)];
    while (forward.length < pages.length) {
      await press(page, 'ArrowRight');
      forward.push(await openPage(page));
    }
    expect(forward).toEqual(pages);

    const back = [await openPage(page)];
    while (back.length < pages.length) {
      await press(page, 'ArrowLeft');
      back.push(await openPage(page));
    }
    expect(back).toEqual([...pages].reverse());

    const broken = await page.$$eval('img', (list) => list.filter((img) => !img.naturalWidth).map((img) => img.src));
    expect(broken).toEqual([]);
    expect(problems).toEqual([]);
  });
}

test('the album opens by itself on Hello, and Back goes one page at a time to the cover', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page);
  expect(await openPage(page)).toBe('hello');

  await press(page, 'ArrowLeft');
  await expect(page.locator('#hi')).toContainText('Hi, I’m Alp.');
  expect(await openPage(page)).toBe('hi');
  await press(page, 'ArrowLeft');
  expect(await openPage(page)).toBe('cover');

  await page.getByRole('button', { name: 'Open the album' }).click();
  await expect.poll(() => openPage(page)).toBe('hi');
});

test('four fast presses turn four pages, also when the pictures are slow', async ({ page }) => {
  await page.route('**/img/**', async (route) => {
    await new Promise((resolve) => setTimeout(resolve, 300));
    await route.continue().catch(() => {}); // the test may be over
  });
  await page.setViewportSize(WIDE);
  await start(page, '/#lever-2');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  await expect.poll(() => openPage(page)).toBe('postcard-earth-2');
});

// While a page turns, a copy of it moves. Where the copy differs from the page, the text jumps when the page lies down.
test('a page that lies down looks the same as while it turned, and every caption fits its picture', async ({
  page,
}) => {
  const measure = (node) =>
    [...node.querySelectorAll('h2, h3, p, figure, figcaption, .last, .sketch')].map((e) => ({
      name: `${e.tagName} ${e.className}`,
      box: [e.offsetLeft, e.offsetTop, e.offsetWidth, e.offsetHeight, parseFloat(getComputedStyle(e).fontSize)],
    }));
  // The browser rounds each number to a whole pixel, so the same place can differ by 1.
  const isSamePlace = (a, b) => a?.name === b?.name && a.box.every((n, i) => Math.abs(n - b.box[i]) <= 1);
  await page.setViewportSize(WIDE);
  await start(page, '/#hello');
  await page.evaluate((code) => (window.measure = eval(code)), `(${measure})`);

  for (const id of WIDE_PAGES.slice(WIDE_PAGES.indexOf('hello') + 1, -1)) {
    await page.keyboard.press('ArrowRight');
    const copy = await page.waitForFunction(() => {
      const turning = document.querySelector('.leaf .face.back .page');
      return turning && window.measure(turning);
    });
    await isStill(page);
    expect(await openPage(page)).toBe(id);
    const turned = await copy.jsonValue();
    const lying = await page.locator(`#${id} .page.left`).evaluate(measure);
    expect(turned.length, id).toBe(lying.length);
    expect(
      turned.filter((part, i) => !isSamePlace(part, lying[i])),
      id,
    ).toEqual([]);

    const cut = await page
      .locator(`#${id} figcaption`)
      .evaluateAll((list) => list.filter((e) => e.scrollWidth > e.clientWidth).map((e) => e.textContent));
    expect(cut, id).toEqual([]);
  }
});

test('the browser Back button returns to the page before', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page);
  await page.getByRole('link', { name: 'Pull the Lever' }).first().click();
  await expect.poll(() => openPage(page)).toBe('lever');
  await page.goBack();
  await expect.poll(() => openPage(page)).toBe('hello');
});

for (const [name, viewport] of [
  ['wide', WIDE],
  ['phone', PHONE],
]) {
  test(`${name}: the shut album lies in the middle of the screen`, async ({ page }) => {
    await page.setViewportSize(viewport);
    for (const [id, side] of [
      ['cover', 'right'],
      ['end', 'left'],
    ]) {
      if (name === 'phone' && id === 'end') continue; // a phone shows the last words on a page
      await start(page, '/');
      await start(page, `/#${id}`);
      const middle = await page.evaluate(
        ([id, side]) => {
          const parts = [`#${id} .cover`, `.closed.${side}`].map((s) =>
            document.querySelector(s).getBoundingClientRect(),
          );
          const left = Math.min(...parts.map((p) => p.left));
          return (left + Math.max(...parts.map((p) => p.right))) / 2 - innerWidth / 2;
        },
        [id, side],
      );
      expect(Math.abs(middle)).toBeLessThan(1);
    }
  });
}

test('the shut album does not cover the things on the desk', async ({ page }) => {
  await page.setViewportSize(WIDE);
  for (const id of ['cover', 'end']) {
    await start(page, '/');
    await start(page, `/#${id}`);
    for (const name of ['Night', 'Sound']) await page.getByRole('switch', { name }).click({ trial: true });
    for (const name of ['Push the toy tram', 'Warm the latte up', 'Pick up the puzzle cube']) {
      await page.getByRole('button', { name }).click({ trial: true });
    }
  }
});

test('the things on the desk have their real size next to the album, and both switches are in sight', async ({
  page,
}) => {
  for (const viewport of [WIDE, { width: 1280, height: 720 }, { width: 1920, height: 950 }]) {
    await page.setViewportSize(viewport);
    await start(page, '/');
    await start(page, '/#cover');
    const album = await page.locator('#cover .cover').boundingBox();
    const latte = await page.locator('.latte').boundingBox();
    expect(latte.width / album.height).toBeCloseTo(15 / 36, 2); // 15 cm next to 36 cm
    for (const thing of ['lamp', 'speaker']) {
      await expect(page.locator(`.${thing} .switch`)).toBeInViewport({ ratio: 1 });
    }
  }
});

test('a click on a thing at the edge of the window does not move the desk', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page, '/#hello');
  const placeOfCup = () => page.locator('.latte').evaluate((e) => e.getBoundingClientRect().left);
  const before = await placeOfCup();
  await page.locator('.latte').click();
  await page.locator('.latte').focus();
  expect(await placeOfCup()).toBe(before);
});

test('with the sound on, the tram rings and the latte only steams', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page, '/#hello');
  const speaker = page.locator('.speaker');
  await speaker.click();
  await expect(speaker).not.toHaveClass(/beats/); // the hello of the speaker is over
  await page.locator('.latte').click();
  await expect(page.locator('.latte')).toHaveClass(/steams/);
  await expect(speaker).not.toHaveClass(/beats/);
  await page.locator('.tram.thing').click();
  await expect(speaker).toHaveClass(/beats/);
});

test('nothing shows a text on hover', async ({ page }) => {
  await start(page, '/#hello');
  await expect(page.locator('[title]')).toHaveCount(0);
});

test('the lamp turns the night on, and the choice stays', async ({ page }) => {
  await start(page, '/#hello');
  const lamp = page.getByRole('switch', { name: 'Night' });
  await expect(lamp).not.toBeChecked();
  await lamp.click();
  await expect(lamp).toBeChecked();
  await page.reload();
  await expect(lamp).toBeChecked();
});
