// Goes through the album as a visitor: it opens by itself, every page comes forward and back, and nothing is missing.
import { expect, test } from '@playwright/test';

const WIDE = { width: 1440, height: 900 };
const PHONE = { width: 390, height: 844 };

// What stands in the address after each turn. On a phone a part with two pages shows up twice.
const WIDE_PAGES = [
  ...['cover', 'hi', 'hello', 'meanwhile', 'meanwhile-2', 'chorelog', 'chorelog-2'],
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

async function start(page, address = '/album/') {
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
    await start(page, '/album/#cover');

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

    // Every picture that has a place in this layout: a phone has no desk.
    const broken = await page.$$eval('img', (list) =>
      list.filter((img) => img.getClientRects().length && !img.naturalWidth).map((img) => img.dataset.day ?? img.src),
    );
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
  await start(page, '/album/#lever-2');
  for (let i = 0; i < 4; i++) await page.keyboard.press('ArrowLeft');
  await expect.poll(() => openPage(page)).toBe('meanwhile-2');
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
  await start(page, '/album/#hello');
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
      await start(page, '/album/');
      await start(page, `/album/#${id}`);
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
    await start(page, '/album/');
    await start(page, `/album/#${id}`);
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
    await start(page, '/album/');
    await start(page, '/album/#cover');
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
  await start(page, '/album/#hello');
  const placeOfCup = () => page.locator('.latte').evaluate((e) => e.getBoundingClientRect().left);
  const before = await placeOfCup();
  await page.locator('.latte').click();
  await page.locator('.latte').focus();
  expect(await placeOfCup()).toBe(before);
});

test('with the sound on, the tram rings and the latte only steams', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page, '/album/#hello');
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
  await start(page, '/album/#hello');
  await expect(page.locator('[title]')).toHaveCount(0);
});

test('the lamp turns the night on, and the choice stays', async ({ page }) => {
  await start(page, '/album/#hello');
  const lamp = page.getByRole('switch', { name: 'Night' });
  await expect(lamp).not.toBeChecked();
  await lamp.click();
  await expect(lamp).toBeChecked();
  await page.reload();
  await expect(lamp).toBeChecked();
});

test('an old address of Postcard Earth opens the page of Meanwhile', async ({ page }) => {
  for (const name of ['', '-2']) {
    await page.goto('about:blank');
    await start(page, `/album/#postcard-earth${name}`);
    expect(await openPage(page)).toBe(`meanwhile${name}`);
  }
});

/* ---- Turning by hand ---- */

const inTurn = (page) => page.evaluate(() => 'turning' in document.documentElement.dataset);
const seen = (page) => page.evaluate(() => [document.documentElement.dataset.open, location.hash]);
const middleOf = async (target) => {
  const { x, y, width, height } = await target.boundingBox();
  return [x + width / 2, y + height / 2];
};

// Takes the right page at its outer edge and moves it a little. The button stays down.
async function grabPage(page) {
  const { x, y, width, height } = await page.locator('.spreads').boundingBox();
  const at = { x: x + width - 12, y: y + height / 2 };
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  await page.mouse.move(at.x - 120, at.y, { steps: 6 });
  expect(await inTurn(page)).toBe(true);
  return at;
}

test('a page that is dragged over turns, and one that falls back leaves the place as it was', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page, '/album/#meanwhile');
  const at = await grabPage(page);
  await page.mouse.move(at.x - 700, at.y, { steps: 6 });
  await page.mouse.up();
  await isStill(page);
  expect(await seen(page)).toEqual(['meanwhile-2', '#meanwhile-2']);

  await grabPage(page);
  await page.mouse.move(at.x - 100, at.y, { steps: 3 });
  await page.mouse.up();
  await page.keyboard.press('ArrowRight'); // while it falls: one page, not two
  await expect.poll(() => seen(page)).toEqual(['chorelog', '#chorelog']);
  await isStill(page);
  expect(await seen(page)).toEqual(['chorelog', '#chorelog']);
});

test('a key while a page is in the hand leaves the book in the middle', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page, '/album/#hi');
  const place = () => page.locator('.stage').evaluate((e) => e.getBoundingClientRect().left);
  const middle = await place();
  const { x, y, height } = await page.locator('.spreads').boundingBox();
  await page.mouse.move(x + 12, y + height / 2);
  await page.mouse.down();
  await page.mouse.move(x + 200, y + height / 2, { steps: 6 }); // back to the cover, which slides the book
  expect(await inTurn(page)).toBe(true);
  await page.keyboard.press('ArrowRight');
  await page.mouse.move(x + 260, y + height / 2, { steps: 4 });
  await page.mouse.up();
  await expect.poll(() => seen(page)).toEqual(['hello', '#hello']);
  await isStill(page);
  expect(await place()).toBeCloseTo(middle, 1);
});

// A swipe to the left, as the page gets it from a finger.
async function swipe(page, on) {
  const finger = (type, x) =>
    page
      .locator(on)
      .dispatchEvent(type, { pointerId: 9, isPrimary: true, pointerType: 'touch', clientX: x, clientY: 400 });
  await finger('pointerdown', 330);
  for (const x of [300, 200, 60]) await finger('pointermove', x);
  await finger('pointerup', 60);
}

test('the first tap after a swipe works', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await start(page, '/album/#hello');
  await swipe(page, '#hello .page.left');
  await expect.poll(() => page.evaluate(() => history.state.place)).toBe(3);
  await isStill(page);
  await page.locator('.speaker .switch').tap();
  await expect(page.locator('.speaker')).toBeChecked();
  await context.close();
});

test('a page that is dragged back to its start lies down at once', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page, '/album/#meanwhile');
  const at = await grabPage(page);
  await page.mouse.move(at.x + 60, at.y, { steps: 4 });
  await page.mouse.up();
  expect(await inTurn(page)).toBe(false);
  expect(await seen(page)).toEqual(['meanwhile', '#meanwhile']);
});

test('phone: back to a page that was scrolled, its copy stands where the page stands', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await start(page, '/album/#meanwhile');
  const scrolled = await page.locator('#meanwhile .page.left').evaluate((e) => {
    e.scrollTop = 300;
    return e.scrollTop;
  });
  expect(scrolled).toBeGreaterThan(100);
  await press(page, 'ArrowRight');
  await page.keyboard.press('ArrowLeft');
  const copy = await page.waitForFunction(() => document.querySelector('.leaf .page.left'));
  expect(await copy.evaluate((e) => e.scrollTop)).toBe(scrolled);
});

test('phone: zoomed in, a finger does not turn the page', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await start(page, '/album/#hello');
  const chrome = await context.newCDPSession(page);
  const paper = page.locator('#hello .page.left');
  await expect(paper).toHaveCSS('touch-action', 'pan-y pinch-zoom');
  await chrome.send('Emulation.setPageScaleFactor', { pageScaleFactor: 2 });
  await expect(paper).toHaveCSS('touch-action', 'auto');
  await swipe(page, '#hello .page.left');
  expect(await inTurn(page)).toBe(false);
  await chrome.send('Emulation.setPageScaleFactor', { pageScaleFactor: 1 });
  await expect(paper).toHaveCSS('touch-action', 'pan-y pinch-zoom');
  await context.close();
});

for (const width of [320, 360, 390]) {
  test(`phone, ${width} px wide: the five small prints of a row are in sight`, async ({ page }) => {
    await page.setViewportSize({ width, height: 740 });
    for (const id of ['meanwhile', 'lever-2']) {
      await start(page, '/album/#cover');
      await start(page, `/album/#${id}`);
      const { edge, boxes } = await page.locator(`#${id} .page.left > .row`).evaluate((row) => ({
        edge: row.closest('.page').getBoundingClientRect().right,
        boxes: [...row.children].map((e) => e.getBoundingClientRect()).map(({ width, right }) => ({ width, right })),
      }));
      expect(boxes).toHaveLength(5);
      for (const box of boxes) {
        expect(box.width).toBeGreaterThanOrEqual(24);
        expect(box.right).toBeLessThanOrEqual(edge);
      }
    }
  });
}

test('a click on a picture or its words stays on the page, and one on empty paper turns it', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page, '/album/#hello');
  for (const thing of ['.photo img', '.photo figcaption', '.who', '.note', 'h1 img']) {
    await page.locator(`#hello ${thing}`).click();
    expect(await inTurn(page), thing).toBe(false);
    expect((await seen(page))[0], thing).toBe('hello');
  }
  const { x, y, width } = await page.locator('#hello .page.right').boundingBox();
  await page.mouse.click(x + width / 2, y + 12);
  await expect.poll(() => seen(page)).toEqual(['meanwhile', '#meanwhile']);
});

/* ---- The opening, the layouts and the light ---- */

const isOpening = (page) =>
  page.waitForFunction(
    () => 'opening' in document.documentElement.dataset && !('loading' in document.documentElement.dataset),
  );

test('a window that gets narrow in the opening still works', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await page.goto('/album/');
  await isOpening(page);
  await page.setViewportSize({ width: 1000, height: 900 });
  await expect(page.locator('#meanwhile .page.left > .row')).toBeAttached(); // a narrow page holds its pictures too
  expect(await page.evaluate(() => 'opening' in document.documentElement.dataset)).toBe(false);
  await page.setViewportSize(WIDE);
  await expect(page.locator('#meanwhile .page.right > .row')).toBeAttached();
  await press(page, 'ArrowRight');
  expect(await openPage(page)).toBe('meanwhile');
});

test('a click on a tab in the opening goes to its page', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await page.goto('/album/');
  await isOpening(page);
  await page.mouse.click(...(await middleOf(page.locator('.stage > .tabs .lever > .long'))));
  await expect.poll(() => openPage(page)).toBe('lever');
});

test('a swipe or a right click that ends the opening leaves the next tap alone', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true });
  const page = await context.newPage();
  await page.goto('/album/');
  await isOpening(page);
  await swipe(page, '.stage > .tabs .lever');
  await isStill(page);
  expect(await openPage(page)).not.toBe('lever');
  await page.locator('.speaker .switch').tap();
  await expect(page.locator('.speaker')).toBeChecked();
  expect(await openPage(page)).not.toBe('lever');
  await context.close();

  const other = await browser.newPage({ viewport: WIDE });
  await other.goto('/album/');
  await isOpening(other);
  await other.mouse.click(...(await middleOf(other.locator('.stage > .tabs .lever > .long'))), { button: 'right' });
  await other.locator('.speaker').click();
  await expect(other.locator('.speaker')).toBeChecked();
  expect(await openPage(other)).toBe('hello');
  await other.close();
});

test('a phone loads no picture of the desk, and a window that gets wide does', async ({ page }) => {
  const loaded = () =>
    page.locator('.desk img').evaluateAll((list) => list.filter((img) => img.naturalWidth > 0).length);
  await page.setViewportSize(PHONE);
  await start(page, '/album/#hello');
  expect(await loaded()).toBe(0);
  await page.setViewportSize(WIDE);
  await expect.poll(loaded).toBe(9);
});

test('the opening waits for its cover, and an unknown address opens Hello', async ({ page }) => {
  let giveCover;
  const cover = new Promise((resolve) => (giveCover = resolve));
  await page.route('**/book/cover-day.webp', async (route) => {
    await cover;
    await route.continue();
  });
  await page.setViewportSize(WIDE);
  await page.goto('/album/', { waitUntil: 'commit' });
  await page.waitForFunction(() => 'opening' in document.documentElement.dataset);
  await page.waitForFunction(() => document.fonts.status === 'loaded' && performance.now() > 2500);
  expect(await page.evaluate(() => 'loading' in document.documentElement.dataset)).toBe(true);
  giveCover();
  await isOpening(page);

  await start(page, '/album/#hi');
  await start(page, '/album/#no-such-page');
  expect(await openPage(page)).toBe('hello');
});

test('two fast presses on the lamp give the first light back, and a click while the light changes counts', async ({
  page,
}) => {
  await page.setViewportSize(WIDE);
  await start(page, '/album/#hello');
  const theme = () => page.evaluate(() => document.documentElement.dataset.theme);
  const lamp = await middleOf(page.locator('.lamp .switch'));
  const tab = await middleOf(page.locator('.stage > .tabs .lever > .long'));
  const isChanging = () =>
    page.waitForFunction(() =>
      document.getAnimations().some((a) => a.effect.pseudoElement?.startsWith('::view-transition')),
    );

  await page.mouse.click(...lamp);
  await page.mouse.click(...lamp);
  await page.waitForFunction(() => document.getAnimations().length === 0);
  expect(await theme()).toBe('day');

  await page.mouse.click(...lamp);
  await isChanging();
  await page.mouse.click(...tab);
  await expect.poll(() => openPage(page)).toBe('lever');
  expect(await theme()).toBe('night');
});

/* ---- When a file does not come ---- */

test.describe('Hello shows, with its mail and links,', () => {
  const showsHello = async (page) => {
    await expect(page.locator('.stage')).toHaveCSS('opacity', '1');
    await expect(page.locator('#hello .claim')).toBeVisible();
    for (const name of ['alp@isik.no', 'GitHub', 'LinkedIn', 'CV']) {
      // Not a trial click: the page without its script stops the listener that holds such a click back.
      const link = page.locator('#hello').getByRole('link', { name, exact: true });
      const isOnTop = (a) => {
        const { x, y, width, height } = a.getBoundingClientRect();
        return a.contains(document.elementFromPoint(x + width / 2, y + height / 2));
      };
      expect(await link.evaluate(isOnTop), name).toBe(true);
    }
    await expect(page.locator('.tabs')).toBeHidden();
  };

  for (const file of ['album.js', 'sound.js']) {
    test(`when ${file} does not load`, async ({ page }) => {
      await page.route(`**/js/${file}`, (route) => route.abort());
      await page.goto('/album/');
      await showsHello(page);
      await expect.poll(() => page.locator('#hello .big img').evaluate((img) => img.naturalWidth)).toBeGreaterThan(0);
    });
  }

  test('when album.js breaks while it starts, and its keys do nothing then', async ({ page }) => {
    await page.addInitScript(() => delete Array.prototype.findLastIndex); // as in an old browser
    await page.goto('/album/#lever');
    await showsHello(page);
    await page.keyboard.press('ArrowRight');
    await showsHello(page);
  });

  test('when album.js takes too long, and it takes over when it comes', async ({ page }) => {
    let give;
    const wait = new Promise((resolve) => (give = resolve));
    await page.route('**/js/album.js', async (route) => {
      await wait;
      await route.continue();
    });
    await page.goto('/album/', { waitUntil: 'commit' });
    await expect(page.locator('html')).toHaveAttribute('data-loading');
    await expect(page.locator('html')).not.toHaveAttribute('data-loading', { timeout: 10_000 });
    await showsHello(page);
    give();
    await expect(page.locator('.tabs').first()).toBeVisible();
    await expect(page.locator('html')).not.toHaveAttribute('data-opening');
    await press(page, 'ArrowRight');
    expect(await openPage(page)).toBe('meanwhile');
  });

  test('when scripts are off', async ({ browser }) => {
    const page = await browser.newPage({ javaScriptEnabled: false });
    await page.goto('/album/');
    await showsHello(page);
    await page.close();
  });
});

test('an error after the start leaves the album as it is', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page, '/album/#lever');
  await page.evaluate(() => dispatchEvent(new ErrorEvent('error', { message: 'something else' })));
  await expect(page.locator('.tabs').first()).toBeVisible();
  expect(await openPage(page)).toBe('lever');
});

for (const [name, audio] of [
  ['is missing', undefined],
  ['is refused', 'throws'],
]) {
  test(`the album works when Web Audio ${name}`, async ({ page }) => {
    await page.addInitScript((audio) => {
      window.AudioContext =
        audio &&
        class {
          constructor() {
            throw new Error('No sound here');
          }
        };
    }, audio);
    const problems = watch(page);
    await page.setViewportSize(WIDE);
    await start(page, '/album/#hello');
    await page.locator('.speaker').click();
    await expect(page.locator('.speaker')).not.toBeChecked();
    await press(page, 'ArrowRight');
    expect(await openPage(page)).toBe('meanwhile');
    await page.locator('.lamp').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
    expect(problems).toEqual([]);
  });
}

test('the cube looks busy while its code loads, and rests again when it does not come', async ({ page }) => {
  let fail;
  const failure = new Promise((resolve) => (fail = resolve));
  await page.route('**/js/cube.js', async (route) => {
    await failure;
    await route.abort();
  });
  await page.setViewportSize(WIDE);
  await start(page, '/album/#hello');
  const cube = page.getByRole('button', { name: 'Pick up the puzzle cube' });
  await cube.click();
  await expect(cube).toHaveAttribute('aria-busy', 'true');
  fail();
  await expect(cube).not.toHaveAttribute('aria-busy');
});

test('a film that did not load starts with a click, and one that is stopped stays so in the other light', async ({
  page,
}) => {
  let isDown = true;
  await page.route('**/*.mp4', (route) => (isDown ? route.abort() : route.continue()));
  await page.setViewportSize(WIDE);
  await start(page, '/album/#chorelog');
  const button = page.locator('#chorelog .pause');
  const isRunning = () => page.evaluate(() => document.querySelector('#chorelog video')?.paused === false);
  await expect(button).toHaveAccessibleName('Play the film');
  isDown = false;
  await button.click();
  await expect(button).toHaveAccessibleName('Stop the film');
  await expect.poll(isRunning).toBe(true);
  await button.click();
  await page.locator('.lamp').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'night');
  await expect(button).toHaveAccessibleName('Play the film');
  expect(await isRunning()).toBe(false);
});

/* ---- The keyboard ---- */

for (const reducedMotion of ['no-preference', 'reduce']) {
  test(`the keyboard focus stays in the book, motion: ${reducedMotion}`, async ({ page }) => {
    await page.emulateMedia({ reducedMotion });
    await page.setViewportSize(WIDE);
    await start(page, '/album/#about');
    const next = page.getByRole('button', { name: 'Next page' });
    await next.focus();
    await page.keyboard.press('Enter');
    await expect.poll(() => openPage(page)).toBe('next');
    await isStill(page);
    await expect(next).toBeFocused();
    await page.keyboard.press('Enter'); // the last page has no next one
    await expect(page.locator('#end')).toBeFocused();
  });
}

test('a key or Back that turns the page takes the keyboard focus along', async ({ page }) => {
  await page.setViewportSize(WIDE);
  await start(page, '/album/#chorelog');
  await page.locator('#chorelog a').first().focus();
  await page.keyboard.press('ArrowRight');
  await expect.poll(() => openPage(page)).toBe('chorelog-2');
  await expect(page.locator('#chorelog-2')).toBeFocused();
  await page.goBack();
  await expect.poll(() => openPage(page)).toBe('chorelog');
  await expect(page.locator('#chorelog')).toBeFocused();
});

test('phone: Page Down reads a long page to its end before it turns', async ({ page }) => {
  await page.setViewportSize(PHONE);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await start(page, '/album/#meanwhile');
  const rest = () =>
    page
      .locator('#meanwhile .page.left')
      .evaluate((e) => Math.round(e.scrollHeight - e.clientHeight - e.scrollTop));
  let before = await rest();
  expect(before).toBeGreaterThan(100);
  while (before > 1) {
    await page.keyboard.press('PageDown');
    expect(await openPage(page)).toBe('meanwhile');
    const now = await rest();
    expect(now).toBeLessThan(before);
    before = now;
  }
  await page.keyboard.press('PageDown');
  await expect.poll(() => openPage(page)).toBe('meanwhile-2');
});

test('on a phone a tap turns the page, on a picture too, and a link stays a link', async ({ browser }) => {
  const context = await browser.newContext({ viewport: PHONE, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await start(page, '/album/#hello');
  await expect(page.locator('#hello .hint')).toBeVisible();

  await page.locator('.who').tap();
  await expect(page.getByRole('heading', { name: 'My projects' })).toBeVisible();
  await isStill(page);
  await page.getByRole('link', { name: 'Pull the Lever', exact: true }).last().tap();
  await expect(page).toHaveURL(/#lever$/);
  await isStill(page);

  const picture = page.locator('#lever .page.is-here .print img').first();
  await picture.tap();
  await expect(page).toHaveURL(/#lever-2$/);
  await isStill(page);
  await page.touchscreen.tap(20, 700);
  await expect(page).toHaveURL(/#lever$/);
  await context.close();
});
