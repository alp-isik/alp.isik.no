// The slider under a drawing of the black print: free in the hand, and at rest only in a dent.
// Each dent pulls one more layer out from behind the app.
import { expect, test } from '@playwright/test';

test.use({ viewport: { width: 1600, height: 900 } });

const HANDLE = 16;

async function openDrawing(page) {
  const problems = [];
  page.on('pageerror', (error) => problems.push(error.message));
  await page.goto('/#project-chorelog');
  const drawing = page.locator('#project-chorelog .drawing');
  const slider = drawing.getByRole('slider');
  // It opens by itself after this press.
  await page.locator('#project-chorelog').getByRole('button', { name: 'How it works' }).click();
  await expectRest(slider, 1);
  await slider.scrollIntoViewIfNeeded();
  const box = await slider.boundingBox();
  const at = (value) => [box.x + HANDLE / 2 + value * (box.width - HANDLE), box.y + box.height / 2];
  return { drawing, slider, at, problems };
}

// It stands still there: the drawing says that nothing moves any more.
async function expectRest(slider, value) {
  await expect.poll(async () => Number(await slider.inputValue())).toBeCloseTo(value, 4);
  await expect(slider.locator('xpath=ancestor::div[contains(@class, "drawing")]')).not.toHaveAttribute('data-moving');
  expect(Number(await slider.inputValue())).toBeCloseTo(value, 4);
}

test('a handle let go between two dents goes to the nearest one', async ({ page }) => {
  const { slider, at, problems } = await openDrawing(page);
  await page.mouse.move(...at(1));
  await page.mouse.down();
  await page.mouse.move(...at(0.8), { steps: 5 });
  await page.mouse.move(...at(0.43), { steps: 5 });
  // In the hand it stays where the hand is.
  expect(Number(await slider.inputValue())).toBeCloseTo(0.43, 1);
  await page.mouse.up();
  await expectRest(slider, 1 / 3);
  expect(problems).toEqual([]);
});

test('a click on the scale glides to the dent next to it', async ({ page }) => {
  const { slider, at } = await openDrawing(page);
  for (const [click, dent] of [
    [0.3, 1 / 3],
    [0.72, 2 / 3],
    [0, 0],
    [0.36, 1 / 3],
    [1, 1],
  ]) {
    await page.mouse.move(...at(click));
    await page.mouse.down();
    // Not there at once: a jump of the layers looks broken.
    expect(Number(await slider.inputValue())).not.toBeCloseTo(dent, 2);
    await page.mouse.up();
    await expectRest(slider, dent);
  }
});

test('a key goes one dent further, Home and End go all the way', async ({ page }) => {
  const { slider } = await openDrawing(page);
  await slider.focus();
  for (const [key, dent, words] of [
    ['ArrowLeft', 2 / 3, 'Open to: The server'],
    ['ArrowDown', 1 / 3, 'Open to: The logic'],
    ['ArrowRight', 2 / 3, 'Open to: The server'],
    ['Home', 0, 'In one piece'],
    ['ArrowLeft', 0, 'In one piece'],
    ['ArrowUp', 1 / 3, 'Open to: The logic'],
    ['End', 1, 'Taken apart'],
    ['ArrowRight', 1, 'Taken apart'],
  ]) {
    await page.keyboard.press(key);
    await expectRest(slider, dent);
    await expect(slider).toHaveAttribute('aria-valuetext', words);
  }
});

test('the words at the ends work, also in the middle of a move', async ({ page }) => {
  const { drawing, slider } = await openDrawing(page);
  await drawing.getByRole('button', { name: 'In one piece' }).click();
  await drawing.getByRole('button', { name: 'Taken apart' }).click();
  await expectRest(slider, 1);
  await drawing.getByRole('button', { name: 'In one piece' }).click();
  await expectRest(slider, 0);
});

test('with less motion it is in the dent at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  const { slider, at } = await openDrawing(page);
  await page.mouse.click(...at(0.3));
  await expectRest(slider, 1 / 3);
});

test('each dent shows one layer more, and the rest cannot be reached', async ({ page }) => {
  const { drawing, slider } = await openDrawing(page);
  const parts = { logic: 'Points', server: 'middleware', data: 'users' };
  const texts = ['What you see', 'The logic', 'The server', 'The data'];
  await slider.focus();
  for (const [dent, out] of [
    [1, 3],
    [2 / 3, 2],
    [1 / 3, 1],
    [0, 0],
  ]) {
    if (dent < 1) await page.keyboard.press('ArrowLeft');
    await expectRest(slider, dent);
    for (const [index, name] of Object.values(parts).entries()) {
      const part = drawing.locator(`.part[data-name="${name}"]`);
      await expect(part).toBeVisible({ visible: index < out });
      // The browser rounds: 0.999997 is all of it.
      const opacity = Number(await part.evaluate((element) => getComputedStyle(element).opacity));
      expect(opacity).toBeCloseTo(index < out ? 1 : 0, 3);
    }
    for (const [index, name] of texts.entries()) {
      // The text of the app comes with the first layer.
      await expect(drawing.getByRole('heading', { name })).toBeVisible({ visible: Math.max(1, index) <= out });
    }
  }
});
