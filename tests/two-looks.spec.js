// The two looks of the site: the switch goes both ways, they say the same facts, and old addresses still work.
import { expect, test } from '@playwright/test';

const SIZES = [
  ['phone', { width: 390, height: 664 }],
  ['desktop', { width: 1440, height: 900 }],
];
const ALBUM_PAGES = [
  ...['cover', 'hi', 'hello', 'meanwhile', 'meanwhile-2', 'chorelog', 'chorelog-2'],
  ...['lever', 'lever-2', 'about', 'next', 'end'],
];

// Every answer must be fine, nothing comes from another site, and the console must stay empty.
function watch(page, baseURL) {
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  page.on('console', (message) => message.type() === 'error' && problems.push(message.text()));
  page.on('response', (response) => response.status() >= 400 && problems.push(response.url()));
  page.on('request', (request) => request.url().startsWith(baseURL) || problems.push(request.url()));
  return problems;
}

const isReady = (page) => page.waitForFunction(() => !('loading' in document.documentElement.dataset));
const getLooks = (page) => page.getByRole('navigation', { name: 'Look of this page' });

for (const [name, viewport] of SIZES) {
  test(`the switch goes to the album and back on a ${name}`, async ({ page, baseURL }) => {
    const problems = watch(page, baseURL);
    await page.setViewportSize(viewport);
    await page.goto('/');
    await expect(getLooks(page).getByRole('listitem')).toHaveText(['Black print', 'Photo album']);
    await expect(getLooks(page).locator('[aria-current]')).toHaveText('Black print');
    await getLooks(page).getByRole('link', { name: 'Photo album' }).click();

    await expect(page).toHaveURL(/\/album\/(#.*)?$/);
    await page.goto('/album/#hello');
    await isReady(page);
    await expect(getLooks(page).getByRole('listitem')).toHaveText(['Black print', 'Photo album']);
    await expect(getLooks(page).locator('[aria-current]')).toHaveText('Photo album');
    const back = getLooks(page).getByRole('link', { name: 'Black print' });
    await expect(back).toBeInViewport({ ratio: 1 });
    await back.focus();
    await page.keyboard.press('Enter');
    await expect(page).toHaveURL('/');
    await expect(page.locator('.project')).toHaveCount(3);
    expect(problems).toEqual([]);
  });
}

test('in the album the switch lies on free paper', async ({ page }) => {
  for (const viewport of [
    ...[320, 360, 390, 412].map((width) => ({ width, height: 640 })),
    ...[600, 657, 900, 1080].map((height) => ({ width: 1440, height })),
    { width: 1100, height: 700 },
    { width: 768, height: 1024 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/album/#hello');
    await isReady(page);
    const covered = await page.evaluate(() => {
      const spread = document.querySelector('#hello');
      const paper = spread.querySelector('.page.left').getBoundingClientRect();
      const words = [...spread.querySelectorAll('.looks li > *')].map((one) => {
        const range = document.createRange();
        range.selectNodeContents(one);
        return range.getBoundingClientRect();
      });
      const others = [...spread.querySelectorAll('.photo, .who, .postcard')].map((one) => one.getBoundingClientRect());
      const touches = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
      return words.some((word) => word.right > paper.right || others.some((other) => touches(word, other)));
    });
    expect(covered, `${viewport.width} x ${viewport.height}`).toBe(false);
  }
});

test('both looks say the same facts', async ({ page }) => {
  const read = async (locator) => (await locator.textContent()).replace(/\s+/g, ' ').replaceAll('‑', '-').trim();
  const readLinks = (selector) =>
    page.locator(selector).evaluateAll((links) => links.map((link) => link.href).toSorted());
  const isCode = 'a[href*="github.com/alp-isik/"]';

  await page.goto('/');
  await expect(page.locator('.project')).toHaveCount(3);
  const school = await read(page.locator('.looking'));
  const contact = await readLinks('.contact a');
  const code = await readLinks(`.project-head ${isCode}`);
  const names = await page.locator('.project h3').allTextContents();
  const about = await page.locator('.project-head .about').allTextContents();

  await page.goto('/album/#hello');
  await isReady(page);
  // The front page says more about him: his marks here, and his road next to the name.
  for (const fact of [
    'I study back-end development at Noroff in Oslo',
    'looking for a position as a full-stack developer',
  ]) {
    expect(school).toContain(fact);
    expect(await read(page.locator('#hello .who'))).toContain(fact);
  }
  expect(await readLinks('#hello .postcard a')).toEqual(contact);
  expect(await readLinks(`#hello ${isCode}`)).toEqual(code);
  expect(await page.locator('#hello h3').allTextContents()).toEqual(names);
  for (const [index, id] of ['meanwhile', 'chorelog', 'lever'].entries()) {
    expect(await read(page.locator(`#${id} .what`))).toBe(about[index]);
  }
});

test('an old address of an album page opens that page in the album', async ({ page }) => {
  // Meanwhile took the pages of Postcard Earth.
  const oldPages = { 'postcard-earth': 'meanwhile', 'postcard-earth-2': 'meanwhile-2' };
  for (const name of [...Object.keys(oldPages), ...ALBUM_PAGES]) {
    await page.goto('about:blank');
    await page.goto(`/#${name}`);
    await expect(page).toHaveURL(/\/album\/#/);
    await expect(page.locator('html')).toHaveAttribute('data-open', oldPages[name] ?? name);
  }
});

test('/black-print/ leads to the front page, also to one of its projects', async ({ page }) => {
  await page.goto('/black-print');
  await expect(page).toHaveURL('/');
  await page.goto('/black-print/#project-chorelog');
  await expect(page).toHaveURL('/#project-chorelog');
  await expect(page.getByRole('heading', { name: 'ChoreLog', exact: true })).toBeInViewport();
});

test('a link to a project lands on its name', async ({ page }) => {
  await page.goto('/');
  for (const name of ['ChoreLog', 'Pull the Lever']) {
    await page.evaluate(() => scrollTo(0, 0));
    await page.getByRole('navigation', { name: 'Projects' }).getByRole('link', { name }).click();
    const top = () => page.locator('.project h3', { hasText: name }).evaluate((one) => one.getBoundingClientRect().top);
    await expect.poll(top).toBeLessThan(60);
    expect(await top()).toBeGreaterThan(0);
  }
});

test('the files that others may have saved are still there', async ({ request }) => {
  for (const [file, type] of [
    ['/alp-isik-cv.pdf', 'application/pdf'],
    ['/share.jpg', 'image/jpeg'],
    ['/black-print/share.jpg', 'image/jpeg'],
    ['/icon.svg', 'image/svg+xml'],
    ['/icon.png', 'image/png'],
    ['/apple-touch-icon.png', 'image/png'],
    ['/robots.txt', 'text/plain; charset=utf-8'],
  ]) {
    const answer = await request.get(file);
    expect(answer.status(), file).toBe(200);
    expect(answer.headers()['content-type'], file).toBe(type);
  }
});

test('each look can be found, and has its own address, icon and preview', async ({ page, request }) => {
  for (const address of ['/', '/album/']) {
    await page.goto(address);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    await expect(page.locator('link[rel="canonical"]')).toHaveAttribute('href', `https://alp.isik.no${address}`);
    const share = await page.locator('meta[property="og:image"]').getAttribute('content');
    const icons = await page.locator('link[rel*="icon"]').evaluateAll((links) => links.map((link) => link.href));
    expect(icons).toHaveLength(3);
    for (const file of [new URL(share).pathname, ...icons]) expect((await request.get(file)).status(), file).toBe(200);
  }
});

test('a wrong address, also in a folder, leads to both looks', async ({ page, baseURL }) => {
  const problems = watch(page, baseURL);
  await page.route('**/no/such/page', async (route) => {
    // As GitHub Pages does it: the 404 page at the wrong address.
    await route.fulfill({ response: await route.fetch({ url: `${baseURL}/404.html` }) });
  });
  for (const [name, address] of [
    ['See my projects', '/'],
    ['Photo album', /\/album\//],
  ]) {
    await page.goto('/no/such/page');
    await page.getByRole('link', { name }).click();
    await expect(page).toHaveURL(address);
  }
  expect(problems).toEqual([]);
});
