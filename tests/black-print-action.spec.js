// The actions of the black print: the result shows first, on the whole screen of the app, and only then the layers come apart
// to show how it happened. The first project is open, the others have their drawing behind "How it works".
import { expect, test } from '@playwright/test';

const SIZES = [
  ['desktop', { width: 1440, height: 900 }],
  ['small laptop', { width: 1366, height: 657 }],
  ['phone', { width: 390, height: 844 }],
];
const getProject = (page, id) => page.locator(`#project-${id}`);
const getHow = (project) => project.getByRole('button', { name: 'How it works' });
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
  test(`most of the painting is in the first view of a ${name}, and it stays whole`, async ({ page }) => {
    await page.setViewportSize(viewport);
    await page.goto('/');
    const project = getProject(page, 'postcard-earth');
    expect(await readShare(project.locator('.pane.screen'))).toBeGreaterThan(0.6);
    // Longer than the drawing of the page on the first visit
    await page.waitForTimeout(2500);
    expect(Number(await getAmount(project))).toBe(0);
  });
}

test('a press on "In one piece" ends the action and brings the day back', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/');
  const project = getProject(page, 'postcard-earth');
  await project.getByRole('button', { name: 'Turn the clock to 22:00' }).click();
  await expect(project.locator('.count')).toHaveText('2 of 5', { timeout: 10_000 });
  await project.getByRole('button', { name: 'In one piece' }).click();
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
    await getHow(project).click();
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

test('"How it works" opens and closes with the keyboard, and what stands over it stays in place', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/#project-chorelog');
  const project = getProject(page, 'chorelog');
  const how = getHow(project);
  await expect(project.locator('.inside')).toBeHidden();
  const readPlace = () => how.evaluate((one) => one.getBoundingClientRect().top + scrollY);
  const place = await readPlace();
  await how.focus();
  await page.keyboard.press('Enter');
  await expect(how).toHaveAttribute('aria-expanded', 'true');
  await expect(project.locator('.inside')).toBeVisible();
  await expect(project.getByRole('button', { name: 'services see the code' })).toBeVisible();
  await expect(how).toBeFocused();
  await expect(how).toBeInViewport({ ratio: 1 });
  expect(await readPlace()).toBe(place);
  await page.keyboard.press('Enter');
  await expect(how).toHaveAttribute('aria-expanded', 'false');
  await expect(project.locator('.inside')).toBeHidden();
});

test('no line of code is cut off on a laptop or on a phone', async ({ page }) => {
  for (const viewport of [
    { width: 1366, height: 657 },
    { width: 390, height: 844 },
  ]) {
    await page.setViewportSize(viewport);
    await page.goto('/');
    for (const id of ['postcard-earth', 'chorelog', 'pull-the-lever']) {
      const project = getProject(page, id);
      if (id === 'postcard-earth') {
        await project
          .getByRole('button', { name: /^(Taken apart|Layers of)/ })
          .first()
          .click();
      } else {
        await getHow(project).click();
      }
      for (const part of await project.locator('.has-code').all()) {
        await part.click();
        const code = page.locator('#code pre');
        expect(await code.evaluate((one) => one.scrollWidth - one.clientWidth), await code.textContent()).toBe(0);
        await page.getByRole('button', { name: 'Close' }).click();
      }
    }
  }
});
