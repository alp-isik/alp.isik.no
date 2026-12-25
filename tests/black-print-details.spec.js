// The details of the black print: one hard thing of each project, drawn from the rules of the real app, to play with.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1600, height: 900 } });

async function openDetail(page, id) {
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto(`/#project-${id}`);
  const detail = page.locator(`#project-${id} .detail`);
  await detail.scrollIntoViewIfNeeded();
  return { detail, problems };
}

// Puts a range slider at a value, as a hand does.
async function drag(page, slider, value) {
  const { x, y, width, height } = await slider.boundingBox();
  const at = (share) => [x + 8 + share * (width - 16), y + height / 2];
  const max = Number(await slider.getAttribute('max'));
  await page.mouse.move(...at(Number(await slider.inputValue()) / max));
  await page.mouse.down();
  await page.mouse.move(...at(value / max), { steps: 8 });
  await page.mouse.up();
}

const picture = (canvas) => canvas.evaluate((element) => element.toDataURL());

test.describe('the globe', () => {
  // The shortest day: the sun gets 90 - 59.91 - 23.44 = 6.65 degrees high in Oslo, at about 12:15.
  test.beforeEach(({ page }) => page.clock.setFixedTime(new Date('2026-12-21T11:15:00Z')));

  test('shows the hour and the height of the sun in Oslo, right now', async ({ page }) => {
    const { detail, problems } = await openDetail(page, 'postcard-earth');
    await expect(detail.locator('.clock')).toHaveText('12:15');
    await expect(detail.locator('.height')).toHaveText(/^Sun 6\.[67]° above the horizon$/);
    expect(problems).toEqual([]);
  });

  test('another city shows its own clock at the same moment', async ({ page }) => {
    const { detail } = await openDetail(page, 'postcard-earth');
    const sydney = detail.getByRole('button', { name: 'Sydney' });
    await sydney.click();
    await expect(sydney).toHaveAttribute('aria-pressed', 'true');
    await expect(detail.locator('.clock')).toHaveText('22:15');
    await expect(detail.locator('.height')).toContainText('below the horizon');
  });

  test('the ruler moves the hour, and "Back to now" brings it back', async ({ page }) => {
    const { detail } = await openDetail(page, 'postcard-earth');
    const slider = detail.getByRole('slider', { name: 'The hour of the day' });
    await drag(page, slider, 0);
    await expect(detail.locator('.clock')).toHaveText('00:00');
    await expect(slider).toHaveAttribute('aria-valuetext', /^00:00 in Oslo, the sun is 5\d\.\d° below the horizon$/);
    await detail.getByRole('button', { name: 'Back to now' }).click();
    await expect(detail.locator('.clock')).toHaveText('12:15');
  });

  test('a drag turns it, and a click on a point picks that city', async ({ page }) => {
    const { detail } = await openDetail(page, 'postcard-earth');
    const canvas = detail.locator('canvas');
    const { x, y, width, height } = await canvas.boundingBox();
    const radius = Math.min(width, height) / 2 - 2;
    const middle = [x + width / 2, y + height / 2];
    // The middle of the view is at 24.91 north and 10.75 east. Istanbul, at 41.01 north and 28.95 east, is here:
    const [right, up] = [0.236, 0.293];
    await page.mouse.click(middle[0] + right * radius, middle[1] - up * radius);
    await expect(detail.getByRole('button', { name: 'Istanbul' })).toHaveAttribute('aria-pressed', 'true');

    await expect.poll(async () => (await picture(canvas)) === (await picture(canvas))).toBe(true);
    const before = await picture(canvas);
    await page.mouse.move(...middle);
    await page.mouse.down();
    await page.mouse.move(middle[0] + 120, middle[1] + 30, { steps: 5 });
    await page.mouse.up();
    await expect.poll(() => picture(canvas)).not.toBe(before);
    await expect(detail.getByRole('button', { name: 'Istanbul' })).toHaveAttribute('aria-pressed', 'true');
  });
});

test.describe('the double log', () => {
  const readCounts = async (detail) => (await detail.locator('.count-rows b').allTextContents()).map(Number);
  const readIds = (detail) => detail.locator('tbody td:last-child').filter({ hasText: /./ }).allTextContents();

  test('a log with a lost answer is sent again with the same id, and stays one row', async ({ page }) => {
    const { detail, problems } = await openDetail(page, 'chorelog');
    const { height } = await detail.boundingBox();
    await detail.getByRole('button', { name: 'Lose the signal' }).click();
    await detail.getByRole('button', { name: 'Log a chore' }).click();
    await expect(detail.getByRole('button', { name: 'Try again' })).toBeVisible();
    await expect(detail.getByRole('status')).toContainText('The answer got lost');
    await expect(detail).toContainText('Not logged: no connection.');
    const kept = await detail.locator('.kept code').textContent();
    expect(await readCounts(detail)).toEqual([1, 1]);
    expect(await readIds(detail)).toEqual([kept]);

    await detail.getByRole('button', { name: 'Fix the signal' }).click();
    await detail.getByRole('button', { name: 'Try again' }).click();
    await expect(detail).toContainText('+3 pts');
    expect(await readCounts(detail)).toEqual([2, 1]);
    expect(await readIds(detail)).toEqual([kept]);
    // Nothing jumps.
    expect((await detail.boundingBox()).height).toBe(height);
    expect(problems).toEqual([]);
  });

  test('a new log gets a new id and a new row', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { detail } = await openDetail(page, 'chorelog');
    for (const rows of [1, 2]) {
      await detail.getByRole('button', { name: 'Log a chore' }).click();
      await expect(detail.getByRole('status')).toContainText('The answer is here');
      expect(await readCounts(detail)).toEqual([rows, rows]);
    }
    const [first, second] = await readIds(detail);
    expect(first).not.toBe(second);
  });
});

test.describe('the drive of the tram', () => {
  const read = async (detail) => (await detail.locator('.readings dd').allTextContents()).join(', ');

  test('the lever sends the tram down the side track, and it stops at the end', async ({ page }) => {
    const { detail, problems } = await openDetail(page, 'pull-the-lever');
    expect(await read(detail)).toBe('0.00 s, 0 px/s, 0°');
    await detail.getByRole('button', { name: 'Pull the lever' }).click();
    await expect(detail.getByRole('button', { name: 'Put it back' })).toBeVisible();
    // It waits 0.4 seconds for the lever, and needs half a second to speed up and to brake.
    await expect(detail.locator('.readings')).toContainText('900 px/s');
    await expect.poll(() => read(detail)).toMatch(/^2\.6\d s, 0 px\/s, 0°$/);
    expect(problems).toEqual([]);
  });

  test('a drive that the visitor scrolls away from is over when they come back', async ({ page }) => {
    const { detail } = await openDetail(page, 'pull-the-lever');
    await detail.getByRole('button', { name: 'Pull the lever' }).click();
    await expect(detail.locator('.readings')).toContainText('900 px/s');
    await page.evaluate(() => scrollTo({ top: 0, behavior: 'instant' }));
    await expect.poll(() => read(detail)).toMatch(/^2\.6\d s, 0 px\/s, 0°$/);
  });

  test('the ruler goes to any moment of the drive', async ({ page }) => {
    const { detail } = await openDetail(page, 'pull-the-lever');
    const slider = detail.getByRole('slider', { name: 'The time of the drive' });
    // 1800 px/s faster in a second: 450 after a quarter of one.
    await slider.evaluate((element) => {
      element.value = 0.25;
      element.dispatchEvent(new Event('input'));
    });
    await expect(slider).toHaveAttribute('aria-valuetext', '0.25 s, 450 px/s, 0°');
    await drag(page, slider, 1.5);
    await expect(slider).toHaveAttribute('aria-valuetext', /^1\.\d\d s, 900 px\/s, 0°$/);
    await slider.focus();
    await page.keyboard.press('End');
    await expect(slider).toHaveAttribute('aria-valuetext', '3.00 s, 0 px/s, 0°');
  });

  test('with less motion the tram is at the end at once', async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    const { detail } = await openDetail(page, 'pull-the-lever');
    await detail.getByRole('button', { name: 'Pull the lever' }).click();
    expect(await read(detail)).toMatch(/^2\.6\d s, 0 px\/s, 0°$/);
  });
});

for (const width of [320, 390, 700, 1000]) {
  test(`no detail is wider than a screen of ${width} px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 844 });
    await page.goto('/');
    await expect(page.locator('.detail')).toHaveCount(3);
    const wide = await page.locator('.detail').evaluateAll((details) =>
      details.flatMap((detail) => {
        const { left, right } = detail.getBoundingClientRect();
        return (
          [...detail.querySelectorAll('button, p, h4, h5, li, td, th, dd, .scale-words span, .graph span')]
            // What does not show has no box.
            .filter((one) => [...one.getClientRects()].some((box) => box.left < left - 1 || box.right > right + 1))
            .map((one) => one.textContent)
        );
      }),
    );
    expect(wide).toEqual([]);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(width);
  });
}
