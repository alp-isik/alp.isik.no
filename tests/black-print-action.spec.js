// The actions of the black print: the result shows first, on the whole screen of the app, and only then the layers come apart
// to show how it happened. Without an action each drawing opens by itself, once, when it comes into view.
import { expect, test } from '@playwright/test';

const SIZES = [
  ['desktop', { width: 1440, height: 900 }],
  ['small laptop', { width: 1366, height: 657 }],
  ['phone', { width: 390, height: 844 }],
];
const IDS = ['postcard-earth', 'chorelog', 'pull-the-lever'];
const getProject = (page, id) => page.locator(`#project-${id}`);
const getDrawing = (project) => project.locator('.drawing');
const pressClock = (project) => project.getByRole('button', { name: 'Turn the clock to 22:00' }).click();
const getAmount = (project) =>
  project.locator('.drawing').evaluate((one) => getComputedStyle(one).getPropertyValue('--open'));

// How much of an element is inside the window: 1 is all of it.
const readShare = (locator) =>
  locator.evaluate((element) => {
    const { top, bottom, height } = element.getBoundingClientRect();
    return Math.max(0, Math.min(bottom, innerHeight) - Math.max(top, 0)) / height;
  });

for (const [name, viewport] of SIZES) {
  test.describe(`on a ${name}`, () => {
    test.use({ viewport });

    test('the clock at 22:00 shows the whole night first, and it stays', async ({ page }) => {
      const problems = [];
      page.on('pageerror', (error) => problems.push(error.message));
      await page.goto('/');
      const project = getProject(page, 'postcard-earth');
      const night = project.locator('.later');
      await expect(night).toHaveCSS('opacity', '0');
      await project.getByRole('button', { name: 'Turn the clock to 22:00' }).click();
      await expect(night).toHaveCSS('opacity', '1', { timeout: 2000 });
      await expect(project.locator('.drawing')).toHaveAttribute('data-state', 'closed');
      await expect.poll(() => readShare(night)).toBeGreaterThan(0.99);

      await expect(project.locator('.count')).toHaveText('2 of 5', { timeout: 10_000 });
      await expect(project.locator('.drawing')).toHaveAttribute('data-state', 'open');
      for (const next of ['3 of 5', '4 of 5', '5 of 5']) {
        await project.getByRole('button', { name: 'Next step' }).click();
        await expect(project.locator('.count')).toHaveText(next);
        await expect(night).toHaveCSS('opacity', '1');
      }
      await expect.poll(() => readShare(night)).toBeGreaterThan(0.99);

      // Once more starts from the day.
      await project.getByRole('button', { name: 'Once more' }).click();
      await expect(night).not.toHaveAttribute('data-shown');
      await expect(project.locator('.count')).toHaveText('1 of 5');
      await expect(night).toHaveCSS('opacity', '1');
      expect(problems).toEqual([]);
    });
  });
}

for (const [name, viewport] of SIZES.slice(0, 2)) {
  test(`on a ${name} the tools, the first project and the top of its painting are in the first view, and each drawing opens by itself`, async ({
    page,
  }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const first = getProject(page, 'postcard-earth');
    await expect(page.locator('.tool-groups')).toBeInViewport({ ratio: 1 });
    await expect(first.getByRole('link', { name: 'Open it live' })).toBeInViewport({ ratio: 1 });
    expect(await readShare(first.locator('.pane.screen'))).toBeGreaterThan(0.25);
    expect(Number(await getAmount(first))).toBe(0);
    for (const id of IDS) {
      const project = getProject(page, id);
      await expect(getDrawing(project)).toHaveAttribute('data-state', 'waiting');
      await getDrawing(project).evaluate((one) => one.scrollIntoView({ block: 'center' }));
      await expect(getDrawing(project)).toHaveAttribute('data-state', 'open');
      await expect.poll(async () => Number(await getAmount(project))).toBe(1);
    }
  });
}

test('a drawing that the visitor closed stays closed', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/#project-chorelog');
  const project = getProject(page, 'chorelog');
  await expect(getDrawing(project)).toHaveAttribute('data-state', 'open');
  await project.getByRole('button', { name: 'Assembled' }).click();
  await page.evaluate(() => scrollTo(0, 0));
  await expect(getDrawing(project)).not.toBeInViewport();
  await getDrawing(project).evaluate((one) => one.scrollIntoView({ block: 'center' }));
  // Longer than a drawing waits before it opens
  await page.waitForTimeout(1500);
  await expect(getDrawing(project)).toHaveAttribute('data-state', 'closed');
});

test('with less motion every drawing is open at once', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/');
  for (const id of IDS) expect(Number(await getAmount(getProject(page, id)))).toBe(1);
});

test('on a phone a drawing waits for a tap on "Layers"', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.goto('/');
  for (const id of IDS) {
    const project = getProject(page, id);
    await getDrawing(project).evaluate((one) => one.scrollIntoView());
    // Longer than a drawing waits before it opens, also on the first visit
    await page.waitForTimeout(2500);
    await expect(project.getByRole('heading', { name: 'The data' })).toBeHidden();
    await project.getByRole('button', { name: 'See its layers' }).click();
    await expect(project.getByRole('heading', { name: 'The data' })).toBeVisible();
  }
});

test('an action pressed before the drawing opened keeps it whole until the result was seen', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  // Not the first visit: there the drawing waits longer, for the page that draws itself.
  await page.reload();
  const project = getProject(page, 'postcard-earth');
  // The page itself takes the time, so a slow computer does not matter.
  await project.evaluate((element) => {
    window.times = {};
    const [night, drawing] = [element.querySelector('.later'), element.querySelector('.drawing')];
    new MutationObserver(() => {
      if (night.hasAttribute('data-shown')) window.times.night ??= performance.now();
      if (drawing.dataset.state === 'open') window.times.open ??= performance.now();
    }).observe(element, { attributes: true, subtree: true });
  });
  await pressClock(project);
  await expect(getDrawing(project)).toHaveAttribute('data-state', 'open', { timeout: 10_000 });
  const { night, open } = await page.evaluate(() => window.times);
  expect(open - night).toBeGreaterThan(2000);
});

for (const [when, wait] of [
  ['while the drawing opens', (drawing) => expect(drawing).toHaveAttribute('data-moving')],
  ['after the drawing opened', (drawing) => expect(drawing.getByRole('slider')).toHaveValue('1')],
]) {
  test(`an action pressed ${when} shows its result and goes on`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const project = getProject(page, 'postcard-earth');
    await project.evaluate((one) => one.scrollIntoView());
    await wait(getDrawing(project));
    await pressClock(project);
    const night = project.locator('.later');
    await expect(night).toHaveCSS('opacity', '1', { timeout: 2000 });
    await expect(project.locator('.count')).toHaveText('1 of 5');
    await expect.poll(() => readShare(night)).toBeGreaterThan(0.99);
    await expect(project.locator('.count')).toHaveText('2 of 5', { timeout: 10_000 });
    await expect(project.locator('.part.is-on')).toHaveText('climate');
    await expect(project.locator('.lines .light')).toBeVisible();
    expect(Number(await getAmount(project))).toBe(1);
    await expect(night).toHaveCSS('opacity', '1');
  });
}

test('a press on "Assembled" ends the action and brings the day back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const project = getProject(page, 'postcard-earth');
  await pressClock(project);
  await expect(project.locator('.count')).toHaveText('2 of 5', { timeout: 10_000 });
  await project.getByRole('button', { name: 'Assembled' }).click();
  await expect(project.locator('.later')).toHaveCSS('opacity', '0');
  await expect(project.getByRole('button', { name: 'Turn the clock to 22:00' })).toBeVisible();
  await expect.poll(async () => Number(await getAmount(project))).toBe(0);
});

// The film holds at its result, in seconds: the points, and what the others would do.
for (const [id, action, [from, to]] of [
  ['chorelog', 'Log a chore', [2.9, 3.4]],
  ['pull-the-lever', 'Vote once', [3.9, 4.4]],
]) {
  test(`${id}: the film shows the whole result first, and holds it`, async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/');
    const project = getProject(page, id);
    await project.locator('.action').getByRole('button', { name: action }).click();
    await expect(project.locator('.count')).toHaveText(/^2 of/, { timeout: 10_000 });
    const film = project.locator('.pane video');
    const readTime = () => film.evaluate(({ currentTime }) => currentTime);
    const time = await readTime();
    expect(time).toBeGreaterThan(from);
    expect(time).toBeLessThan(to);
    await page.waitForTimeout(500);
    expect(await readTime()).toBe(time);
  });
}

test('no line of code is cut off on a laptop or on a phone', async ({ page }) => {
  for (const viewport of [
    { width: 1366, height: 657 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    for (const id of IDS) {
      const project = getProject(page, id);
      await project.getByRole('button', { name: /^(Exploded|See its layers)/ }).click();
      for (const part of await project.locator('.has-code').all()) {
        await part.click();
        const code = page.locator('#code pre');
        expect(await code.evaluate((one) => one.scrollWidth - one.clientWidth), await code.textContent()).toBe(0);
        await page.getByRole('button', { name: 'Close' }).click();
      }
    }
  }
});

const openAt = async (page, id, media = {}) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia(media);
  await page.goto('/');
  return getProject(page, id);
};
const pressAction = (project, name) => project.locator('.action').getByRole('button', { name }).click();

for (const [id, action, result] of [
  ['chorelog', 'Log a chore', 3],
  ['pull-the-lever', 'Vote once', 4],
]) {
  test(`${id}: with less motion the picture of the result shows too`, async ({ page }) => {
    const project = await openAt(page, id, { reducedMotion: 'reduce' });
    await pressAction(project, action);
    const read = () =>
      project.locator('.pane video').evaluate(({ readyState, currentTime }) => [readyState, currentTime]);
    await expect.poll(async () => (await read())[0]).toBeGreaterThanOrEqual(2);
    expect((await read())[1]).toBeCloseTo(result, 1);
  });
}

test('on a slow line an action waits for its film before it goes on', async ({ page }) => {
  let sendFilm;
  const isSent = new Promise((resolve) => (sendFilm = resolve));
  await page.route('**/*.mp4', async (route) => {
    await isSent;
    await route.continue();
  });
  const project = await openAt(page, 'chorelog');
  await pressAction(project, 'Log a chore');
  await expect(project.locator('.count')).toHaveText(/^1 of/);
  // Longer than the first step stays
  await page.waitForTimeout(4500);
  await expect(project.locator('.count')).toHaveText(/^1 of/);
  sendFilm();
  await expect(project.locator('.count')).toHaveText(/^2 of/, { timeout: 10_000 });
});

for (const [when, isThere] of [
  ['between two steps', (project) => expect(project.locator('.part.is-on')).toBeVisible({ timeout: 10_000 })],
  ['while the light moves', (project) => expect(project.locator('.part.is-on')).toBeHidden({ timeout: 10_000 })],
]) {
  test(`an action waits when the visitor scrolls away ${when}, and does not pull the page back`, async ({ page }) => {
    const project = await openAt(page, 'chorelog');
    await pressAction(project, 'Log a chore');
    await expect(project.locator('.count')).toHaveText(/^2 of/, { timeout: 10_000 });
    await expect(project.locator('.part.is-on')).toBeVisible();
    await isThere(project);
    await page.evaluate(() => scrollTo({ top: document.body.scrollHeight, behavior: 'instant' }));
    await expect(project.locator('.action').getByRole('button', { name: 'Go on' })).toBeAttached();
    const place = await page.evaluate(() => scrollY);
    // Longer than a step stays
    await page.waitForTimeout(3500);
    expect(await page.evaluate(() => scrollY)).toBe(place);
  });
}

test('a hand on the slider stops the action, and the layers stay where they are', async ({ page }) => {
  const project = await openAt(page, 'chorelog');
  await pressAction(project, 'Log a chore');
  await expect(project.locator('.count')).toHaveText(/^2 of/, { timeout: 10_000 });
  await expect(getDrawing(project)).not.toHaveAttribute('data-moving');
  const box = await getDrawing(project).getByRole('slider').boundingBox();
  await page.mouse.move(box.x + box.width - 8, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2, { steps: 5 });
  await page.waitForTimeout(3500);
  expect(Number(await getAmount(project))).toBeCloseTo(0.5, 1);
  await page.mouse.up();
  await expect(project.locator('.action').getByRole('button', { name: 'Go on' })).toBeVisible();
});

test('"Step back" right after "Once more" still shows the night', async ({ page }) => {
  const project = await openAt(page, 'postcard-earth');
  await pressClock(project);
  for (const next of ['2 of 5', '3 of 5', '4 of 5', '5 of 5']) {
    await project.getByRole('button', { name: 'Next step' }).click();
    await expect(project.locator('.count')).toHaveText(next);
  }
  await project.getByRole('button', { name: 'Once more' }).click();
  await project.getByRole('button', { name: 'Step back' }).click();
  await expect(project.locator('.count')).toHaveText('4 of 5');
  await expect(project.locator('.later')).toHaveCSS('opacity', '1');
});

test('a selection of code that ends outside the box leaves it open, and a click outside closes it', async ({
  page,
}) => {
  const project = await openAt(page, 'chorelog');
  await project.getByRole('button', { name: 'Exploded' }).click();
  await project.locator('.has-code').first().click();
  const box = page.locator('#code');
  const code = await box.locator('pre').boundingBox();
  const { x } = await box.boundingBox();
  await page.mouse.move(code.x + 200, code.y + 40);
  await page.mouse.down();
  await page.mouse.move(x - 60, code.y + 40, { steps: 5 });
  await page.mouse.up();
  await expect(box).toBeVisible();
  await page.mouse.click(x + 6, code.y + 40);
  await expect(box).toBeVisible();
  await page.mouse.click(x - 60, code.y + 40);
  await expect(box).toBeHidden();
});
