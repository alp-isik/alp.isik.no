// The puzzle cube as a visitor uses it: with the mouse, the keyboard and a finger. What it shows is read from the picture on the screen.
import { expect, test } from '@playwright/test';
import { onScreen } from '../site/album/js/cube-draw.js';
import {
  FACES,
  colorsOf,
  multiply,
  newMix,
  atFirst,
  placeOf,
  rotation,
  solved,
  turn,
  turnOf,
} from '../site/album/js/cube-state.js';

const WIDE = { width: 1440, height: 900 };
const LOOK = multiply(rotation(0, -26), rotation(1, -32)); // how it lies in the hand after it opened
const SEEN = ['U', 'F', 'R'];

const cubeOnDesk = (page) => page.getByRole('button', { name: 'Pick up the puzzle cube' });
const box = (page) => page.getByRole('dialog', { name: 'Puzzle cube' });

async function openCube(page, address = '/album/#hello') {
  await page.goto(address);
  await page.waitForFunction(() => !('loading' in document.documentElement.dataset));
  await cubeOnDesk(page).click();
  await expect(box(page)).toHaveClass(/is-up/);
  await page.waitForTimeout(600); // it is up
}

async function openAgain(page) {
  await cubeOnDesk(page).click();
  await expect(box(page)).toHaveClass(/is-up/);
}

// The middle of a tile on the screen. side: the direction the tile looks to, place: where its piece is.
async function spotOf(page, side, place, look = LOOK) {
  const canvas = await page.locator('.cube-box canvas').boundingBox();
  const point = place.map((v, i) => (side[i] ? side[i] * 1.5 : v));
  const [x, y] = onScreen(canvas.width, look, point);
  return { x: canvas.x + canvas.width / 2 + x, y: canvas.y + canvas.height / 2 + y };
}

// The colors on the three sides in sight, read from a screenshot.
async function readTiles(page) {
  const spots = [];
  for (const face of SEEN) {
    const { way } = FACES[face];
    for (const piece of solved().filter(({ home }) => home.some((v, i) => way[i] && v === way[i])))
      spots.push({ key: `${face} ${piece.home}`, ...(await spotOf(page, way, piece.home)) });
  }
  const shot = (await page.screenshot({ scale: 'css' })).toString('base64');
  return page.evaluate(
    async ([shot, spots]) => {
      const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${shot}`)).blob());
      const pen = new OffscreenCanvas(image.width, image.height).getContext('2d', { willReadFrequently: true });
      pen.drawImage(image, 0, 0);
      const nameOf = ([r, g, b]) => {
        const [most, least] = [Math.max(r, g, b), Math.min(r, g, b)];
        if (most < 40) return 'black';
        if ((most - least) / most < 0.2) return 'white';
        if (b === most) return 'blue';
        if (g === most) return 'green';
        const hue = (60 * (g - b)) / (most - least);
        return hue < 12 ? 'red' : hue < 38 ? 'orange' : 'yellow';
      };
      return Object.fromEntries(
        spots.map(({ key, x, y }) => [key, nameOf(pen.getImageData(Math.round(x), Math.round(y), 1, 1).data)]),
      );
    },
    [shot, spots],
  );
}
function tilesOf(pieces) {
  return Object.fromEntries(
    pieces.flatMap((piece) =>
      colorsOf(piece)
        .filter(([face]) => SEEN.includes(face))
        .map(([face, color]) => [`${face} ${placeOf(piece)}`, color]),
    ),
  );
}
const shows = (page, pieces, options) => expect.poll(() => readTiles(page), options).toEqual(tilesOf(pieces));
const play = (pieces, names) => names.split(' ').reduce((now, name) => turn(now, turnOf(name)), pieces);

// The speed of the hand counts, so each move carries its own time: 10 ms after the one before, also on a slow computer.
async function drag(page, from, to, { steps = 6 } = {}) {
  const chrome = await page.context().newCDPSession(page);
  let timestamp = Date.now() / 1000;
  const send = (type, k) =>
    chrome.send('Input.dispatchMouseEvent', {
      type,
      x: from.x + (to.x - from.x) * k,
      y: from.y + (to.y - from.y) * k,
      timestamp: (timestamp += 0.01),
      button: 'left',
      buttons: type === 'mouseReleased' ? 0 : 1,
      clickCount: type === 'mouseMoved' ? 0 : 1,
    });
  await send('mousePressed', 0);
  for (let i = 1; i <= steps; i++) await send('mouseMoved', i / steps);
  await send('mouseReleased', 1);
  await chrome.detach();
}

test.beforeEach(({ page }) => page.setViewportSize(WIDE));

test('nothing of the cube loads before the click', async ({ page }) => {
  const asked = [];
  page.on(
    'request',
    (request) => /cube[^/]*\.(js|css)$/.test(request.url()) && asked.push(request.url().split('/').pop()),
  );
  await page.goto('/album/#hello');
  await page.waitForLoadState('networkidle');
  await cubeOnDesk(page).hover();
  await page.waitForTimeout(300);
  expect(asked).toEqual([]);
  await cubeOnDesk(page).click();
  await expect(box(page)).toBeVisible();
  expect(asked.sort()).toEqual(['cube-desk.js', 'cube-draw.js', 'cube-state.js', 'cube.css', 'cube.js']);
});

test('it opens as the cube on the desk, and gives no errors, also with the sound on', async ({ page }) => {
  const problems = [];
  // Chrome without a graphics card notes that reading a picture back is slow: that is about the computer, not the page.
  const isSlowNote = (text) => text.includes('GPU stall due to ReadPixels');
  page.on(
    'console',
    (m) => ['error', 'warning'].includes(m.type()) && !isSlowNote(m.text()) && problems.push(m.text()),
  );
  page.on('pageerror', (e) => problems.push(e.message));
  await openCube(page);
  await shows(page, atFirst());
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await page.getByRole('switch', { name: 'Sound' }).click();
  await cubeOnDesk(page).click();
  await page.waitForTimeout(600);
  await page.keyboard.press('r');
  await shows(page, play(atFirst(), 'R'));
  expect(problems).toEqual([]);
});

// The side, two places on it (the drag goes from the first to the second), and the turn as cubers call it.
const DRAGS = [
  ['F', [-1, -1, 1], [0, -1, 1], "U'"],
  ['F', [1, -1, 1], [0, -1, 1], 'U'],
  ['F', [-1, 0, 1], [0, 0, 1], 'E'],
  ['F', [0, 1, 1], [-1, 1, 1], "D'"],
  ['F', [1, 1, 1], [1, 0, 1], 'R'],
  ['F', [1, -1, 1], [1, 0, 1], "R'"],
  ['F', [0, 1, 1], [0, 0, 1], "M'"],
  ['F', [-1, -1, 1], [-1, 0, 1], 'L'],
  ['U', [1, -1, 1], [1, -1, 0], 'R'],
  ['U', [0, -1, -1], [0, -1, 0], 'M'],
  ['U', [-1, -1, 1], [0, -1, 1], 'F'],
  ['U', [1, -1, -1], [0, -1, -1], 'B'],
  ['U', [1, -1, 0], [0, -1, 0], "S'"],
  ['R', [1, -1, 1], [1, -1, 0], "U'"],
  ['R', [1, 1, -1], [1, 1, 0], "D'"],
  ['R', [1, -1, 1], [1, 0, 1], 'F'],
  ['R', [1, 1, 1], [1, 0, 1], "F'"],
  ['R', [1, 1, -1], [1, 0, -1], 'B'],
];
test('a drag on a tile turns its layer, on every side in sight and in both directions', async ({ page }) => {
  test.slow(); // many turns: without a graphics card it takes half a minute
  await openCube(page);
  let pieces = atFirst();
  for (const [face, from, to, name] of DRAGS) {
    const { way } = FACES[face];
    await drag(page, await spotOf(page, way, from), await spotOf(page, way, to));
    pieces = play(pieces, name);
    await test.step(`${face}: ${name}`, () => shows(page, pieces));
  }
});

test('a short drag that rests goes back, a longer one goes on, and a quick flick is enough', async ({ page }) => {
  await openCube(page);
  const { way } = FACES.F;
  const [a, b] = [await spotOf(page, way, [-1, -1, 1]), await spotOf(page, way, [0, -1, 1])];
  const part = (k) => ({ x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k });
  const dragAndRest = async (to) => {
    await page.mouse.move(a.x, a.y);
    await page.mouse.down();
    await page.mouse.move(to.x, to.y, { steps: 5 });
    await page.waitForTimeout(200);
    await page.mouse.up();
  };
  await dragAndRest(part(0.8)); // about 30 of 90 degrees
  await shows(page, atFirst());
  await dragAndRest(part(1.6)); // about 60 degrees
  await shows(page, play(atFirst(), "U'"));
  await drag(page, a, part(0.7), { steps: 2 });
  await shows(page, play(atFirst(), "U' U'"));
});

test('fast drags after each other all count', async ({ page }) => {
  await openCube(page);
  const { way } = FACES.F;
  const [a, b, c] = [
    await spotOf(page, way, [1, 1, 1]),
    await spotOf(page, way, [1, 0, 1]),
    await spotOf(page, way, [0, 1, 1]),
  ];
  for (let i = 0; i < 3; i++) {
    await drag(page, a, b, { steps: 3 });
    await drag(page, a, c, { steps: 3 });
  }
  await shows(page, play(atFirst(), "R D' R D' R D'"));
});

test('a drag beside the cube looks around it, and the window can change its size', async ({ page }) => {
  await openCube(page);
  await drag(page, { x: 200, y: 500 }, { x: 200 - 90 / 0.4, y: 500 }); // a quarter to the left: the right side comes to the front
  await page.setViewportSize({ width: 1200, height: 700 });
  await page.keyboard.press('f'); // what is in front now is the old right side
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await shows(page, play(atFirst(), 'R'));
  await expect(box(page)).toBeVisible();
});

test('the keys turn the cube and not the pages of the album', async ({ page }) => {
  await openCube(page);
  for (const key of ['u', 'Shift+R', 'm', 'Shift+E', 's', 'd', 'l', 'b', 'f']) await page.keyboard.press(key);
  await shows(page, play(atFirst(), "U R' M E' S D L B F"));
  for (const key of ['ArrowRight', 'ArrowLeft', 'ArrowUp', 'ArrowDown', 'Home', 'End']) await page.keyboard.press(key);
  await page.waitForTimeout(400);
  expect(new URL(page.url()).hash).toBe('#hello');
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await page.keyboard.press('ArrowRight');
  await expect(page).toHaveURL(/#postcard-earth$/);
});

test('it closes with Escape, the button and a click beside it, and stays as it was', async ({ page }) => {
  await openCube(page);
  await page.keyboard.press('r');
  const ways = [
    () => page.keyboard.press('Escape'),
    () => page.getByRole('button', { name: 'Close' }).click(),
    () => page.mouse.click(120, 450),
  ];
  for (const close of ways) {
    const { x, y } = await spotOf(page, FACES.F.way, [0, 0, 1]);
    await page.mouse.click(x, y); // a click on the cube itself does nothing
    await expect(box(page)).toBeVisible();
    await close();
    await expect(box(page)).toBeHidden();
    await expect(cubeOnDesk(page)).toBeFocused();
    await cubeOnDesk(page).click();
    await page.waitForTimeout(600);
    await shows(page, play(atFirst(), 'R'));
  }
});

// The cube on the desk: the near row of its top, and under it the upper row of the front, as [red, green, blue].
const tilesOnDesk = (page) =>
  page.evaluate(async () => {
    const button = document.querySelector('.cube');
    const img = button.querySelector('img');
    await img.decode();
    const canvas = document.createElement('canvas');
    [canvas.width, canvas.height] = [img.naturalWidth, img.naturalHeight];
    const pen = canvas.getContext('2d');
    pen.drawImage(img, 0, 0);
    const [whole, cube] = [img, button].map((it) => it.getBoundingClientRect());
    const scale = canvas.width / whole.width;
    const pad = (canvas.width - cube.width * scale) / 2;
    return [0.64, 0.805].map((down) =>
      [1 / 6, 1 / 2, 5 / 6].map((across) => [
        ...pen.getImageData(pad + across * cube.width * scale, pad + down * cube.height * scale, 1, 1).data.slice(0, 3),
      ]),
    );
  });
const isWhite = ([r, g, b]) => g > r * 0.7 && b > r * 0.45;
const isBlue = ([r, , b]) => b > r * 1.3;
async function isSolvedOnDesk(page) {
  const [top, front] = await tilesOnDesk(page);
  return top.every(isWhite) && front.every(isBlue);
}

test('on the desk it lies as the visitor left it, by day and by night', async ({ page }) => {
  await openCube(page);
  expect(await isSolvedOnDesk(page)).toBe(false);
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await expect.poll(() => isSolvedOnDesk(page)).toBe(true);
  const [[byDay]] = await tilesOnDesk(page);
  await page.getByRole('switch', { name: 'Night' }).click();
  await expect.poll(async () => (await tilesOnDesk(page))[0][0][0]).toBeLessThan(byDay[0] * 0.7);
  expect(await isSolvedOnDesk(page)).toBe(true);
});

test('a key right after the click or an arrow does not stop the look halfway', async ({ page }) => {
  await openCube(page);
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await openAgain(page);
  await page.keyboard.press('r');
  await shows(page, play(atFirst(), 'R'));
  for (const key of ['ArrowRight', 'u', 'ArrowLeft']) await page.keyboard.press(key);
  await shows(page, play(atFirst(), 'R U'));
});

test('a second Escape shuts it at once, and it stays open the next time', async ({ page }) => {
  await openCube(page);
  await page.keyboard.press('Escape');
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await page.keyboard.press('Enter'); // the focus is on the cube on the desk
  await expect(box(page)).toHaveClass(/is-up/);
  await page.waitForFunction(() => !document.querySelector('.cube-box canvas').style.transform); // the flight is over
  await expect(box(page)).toHaveClass(/is-up/);
  await expect(box(page)).toBeVisible();
  await shows(page, atFirst());
});

test('Back closes it and stays on the page, and Forward opens it again', async ({ page }) => {
  await openCube(page, '/#postcard-earth');
  await page.keyboard.press('r');
  await page.goBack();
  await expect(box(page)).toBeHidden();
  await expect(page).toHaveURL(/#postcard-earth$/);
  await expect(page.locator('html')).toHaveAttribute('data-open', 'postcard-earth');
  await expect(cubeOnDesk(page)).toBeFocused();
  await page.goForward();
  await expect(box(page)).toHaveClass(/is-up/);
  await shows(page, play(atFirst(), 'R'));
  await page.goBack();
  await expect(box(page)).toBeHidden();
  await expect(page).toHaveURL(/#postcard-earth$/);
});

test('after Escape, also when it opens and closes fast, one Back goes to the page before', async ({ page }) => {
  await page.goto('/album/#hello');
  await page.waitForFunction(() => !('loading' in document.documentElement.dataset));
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('html')).toHaveAttribute('data-open', 'postcard-earth');
  await cubeOnDesk(page).click();
  await expect(box(page)).toHaveClass(/is-up/);
  const steps = await page.evaluate(() => history.length);
  for (let i = 0; i < 3; i++) {
    await page.keyboard.press('Escape');
    await page.keyboard.press('Escape');
    await expect(box(page)).toBeHidden();
    await openAgain(page);
  }
  expect(await page.evaluate(() => history.length)).toBe(steps);
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await page.goBack();
  await expect(page).toHaveURL(/#hello$/);
  await expect(page.locator('html')).toHaveAttribute('data-open', 'hello');
  await expect(box(page)).toBeHidden();
});

test('after a reload with the cube open, one Back goes to the page before', async ({ page }) => {
  await page.goto('/album/#hello');
  await page.waitForFunction(() => !('loading' in document.documentElement.dataset));
  await page.keyboard.press('ArrowRight');
  await expect(page.locator('html')).toHaveAttribute('data-open', 'postcard-earth');
  await cubeOnDesk(page).click();
  await expect(box(page)).toHaveClass(/is-up/);
  await page.reload();
  await page.waitForFunction(() => !('loading' in document.documentElement.dataset));
  await expect(box(page)).toBeHidden();
  await page.goBack();
  await expect(page.locator('html')).toHaveAttribute('data-open', 'hello');
});

test('Mix and Reset do nothing while it goes back to the desk', async ({ page }) => {
  await openCube(page);
  await page.evaluate(() => {
    for (const name of ['close', 'reset', 'mix']) document.querySelector(`[data-do=${name}]`).click();
  });
  await expect(box(page)).toBeHidden();
  await openAgain(page);
  await shows(page, atFirst());
});

test('a slow picture does not keep the desk empty, and never covers a newer one', async ({ page }) => {
  await openCube(page);
  // The first two pictures, for day and night, wait until the test lets them go.
  await page.evaluate(() => {
    const { toBlob } = HTMLCanvasElement.prototype;
    const waiting = [];
    HTMLCanvasElement.prototype.toBlob = function (done, ...how) {
      if (waiting.length === 2) return toBlob.call(this, done, ...how);
      waiting.push(() => new Promise((ready) => toBlob.call(this, (blob) => ready(done(blob)), ...how)));
    };
    window.letGo = () => Promise.all(waiting.map((make) => make()));
  });
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await expect(page.locator('.cube > img')).toBeVisible();
  await openAgain(page);
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await expect.poll(() => isSolvedOnDesk(page)).toBe(true);
  await page.evaluate(() => window.letGo());
  expect(await isSolvedOnDesk(page)).toBe(true);
});

test('a tablet that turns upright has no cube on its desk: it fades, and the page gets the focus', async ({ page }) => {
  await page.setViewportSize({ width: 1180, height: 820 });
  await openCube(page);
  await page.setViewportSize({ width: 820, height: 1180 });
  await expect(cubeOnDesk(page)).toBeHidden();
  const onItsWay = await page.evaluate(async () => {
    document.querySelector('[data-do=close]').click();
    const { style } = document.querySelector('.cube-box canvas');
    while (!style.opacity) await new Promise(requestAnimationFrame);
    return style.transform;
  });
  expect(onItsWay).toBe('');
  await expect(box(page)).toBeHidden();
  await expect(page.locator('#hello')).toBeFocused();
});

test('a double click on the desk leaves it open', async ({ page }) => {
  await openCube(page);
  await page.keyboard.press('Escape');
  await expect(box(page)).toBeHidden();
  await cubeOnDesk(page).dblclick();
  await page.waitForTimeout(700);
  await expect(box(page)).toBeVisible();
});

// The same numbers in the page and here, so the test knows the mix.
const numbers = () => {
  let seed = 7;
  return () => (seed = (seed * 16807) % 2147483647) / 2147483647;
};

// The key for a turn, such as R or R'.
const nameOf = (move) =>
  [...'UDLRFB']
    .flatMap((l) => [l, `${l}'`])
    .find((name) => Object.entries(turnOf(name)).every(([k, v]) => move[k] === v));

test('a mix is solved by hand, turn by turn, and only then it says so', async ({ page }) => {
  test.slow(); // many turns: without a graphics card it takes half a minute
  await openCube(page);
  await page.evaluate((code) => (Math.random = new Function(`return (${code})()`)()), numbers.toString());
  await page.getByRole('button', { name: 'Reset' }).click();
  await shows(page, solved());
  await expect(page.getByRole('status')).not.toHaveText('You solved it.');
  await page.getByRole('button', { name: 'Mix' }).click();
  const moves = newMix(numbers());
  await shows(page, moves.reduce(turn, solved()), { timeout: 15_000 }); // without a graphics card each turn takes longer

  const hands = Object.fromEntries(DRAGS.map(([face, from, to, name]) => [name, [face, from, to]]));
  let byHand = 0;
  for (const move of moves.toReversed()) {
    await expect(page.getByRole('status')).not.toHaveText('You solved it.');
    const name = nameOf({ ...move, quarters: -move.quarters });
    if (!hands[name]) {
      await page.keyboard.press(name.endsWith("'") ? `Shift+${name[0]}` : name[0].toLowerCase());
      continue;
    }
    byHand++;
    const [face, from, to] = hands[name];
    await drag(page, await spotOf(page, FACES[face].way, from), await spotOf(page, FACES[face].way, to));
  }
  expect(byHand).toBeGreaterThan(5);
  await expect(page.getByRole('status')).toHaveText('You solved it.');
  await expect(page.locator('#cube-line')).toHaveText('You solved it.');
  await page.waitForTimeout(2800); // the slow turn
  await shows(page, solved());

  // A cube that was only put back is no win.
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.keyboard.press('r');
  await page.keyboard.press('Shift+R');
  await page.waitForTimeout(400);
  await expect(page.getByRole('status')).not.toHaveText('You solved it.');
});

test('an arrow in the slow turn of a solved cube takes one step from there', async ({ page }) => {
  // The matrix of the core is the look, and the core is the only thing drawn at this size.
  await page.addInitScript(() => {
    const { uniformMatrix3fv, uniform1f } = WebGL2RenderingContext.prototype;
    let matrix;
    WebGL2RenderingContext.prototype.uniformMatrix3fv = function (...given) {
      matrix = given[2];
      uniformMatrix3fv.apply(this, given);
    };
    WebGL2RenderingContext.prototype.uniform1f = function (where, size) {
      if (size === 1.9)
        window.seen = { yaw: (Math.atan2(matrix[2], matrix[0]) * 180) / Math.PI, time: performance.now() };
      uniform1f.call(this, where, size);
    };
  });
  await openCube(page);
  await page.evaluate((code) => (Math.random = new Function(`return (${code})()`)()), numbers.toString());
  await page.getByRole('button', { name: 'Reset' }).click();
  await page.getByRole('button', { name: 'Mix' }).click();
  for (const move of newMix(numbers()).toReversed()) {
    const name = nameOf({ ...move, quarters: -move.quarters });
    await page.keyboard.press(name.endsWith("'") ? `Shift+${name[0]}` : name[0].toLowerCase());
  }
  await expect(page.getByRole('status')).toHaveText('You solved it.');
  await page.waitForFunction(() => window.seen.yaw > 30); // from -32, so it is on its way
  await page.keyboard.press('ArrowRight');
  await page.waitForFunction(() => performance.now() - window.seen.time > 300); // it lies still
  const yaw = await page.evaluate(() => window.seen.yaw);
  expect(yaw).toBeGreaterThan(55); // the whole turn and one step end at -2
});

test('with reduced motion it opens, turns and closes at once', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/album/#hello');
  await cubeOnDesk(page).click();
  await expect(box(page)).toBeVisible();
  expect(await page.locator('.cube-box canvas').evaluate((e) => e.style.transform)).toBe('');
  await page.getByRole('button', { name: 'Mix' }).click();
  await page.keyboard.press('Escape');
  expect(await box(page).isVisible()).toBe(false);
  await page.waitForFunction(() => !history.state.cube);
  await expect(cubeOnDesk(page)).toBeFocused();
});

test('when its files do not come, the next click tries again', async ({ page }) => {
  await page.goto('/album/#hello');
  for (const file of ['cube.js', 'cube.css']) {
    await page.route(`**/${file}`, (route) => route.abort());
    const failed = page.waitForEvent('requestfailed');
    await cubeOnDesk(page).click();
    await failed;
    await page.waitForTimeout(200);
    await expect(box(page)).toHaveCount(0);
    await page.unroute(`**/${file}`);
  }
  await cubeOnDesk(page).click();
  await expect(box(page)).toBeVisible();
});

test('a browser that cannot draw it says so', async ({ page }) => {
  await page.addInitScript(() => (HTMLCanvasElement.prototype.getContext = () => null));
  await openCube(page);
  await expect(page.getByText('This browser cannot draw the cube.')).toBeVisible();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(box(page)).toBeHidden();
});

test('a graphics card that refuses the drawing gives the same line', async ({ page }) => {
  await page.addInitScript(() => {
    const { shaderSource } = WebGL2RenderingContext.prototype;
    WebGL2RenderingContext.prototype.shaderSource = function (shader, code) {
      shaderSource.call(this, shader, code.replace('void main', 'void other'));
    };
  });
  await openCube(page);
  await expect(page.getByText('This browser cannot draw the cube.')).toBeVisible();
});

test('without the graphics card it says so and shows no white square, and it comes back with the card', async ({
  page,
}) => {
  await openCube(page);
  await page.evaluate(() => {
    window.card = document.querySelector('.cube-box canvas').getContext('webgl2').getExtension('WEBGL_lose_context');
    window.card.loseContext();
  });
  await expect(page.getByText('This browser cannot draw the cube.')).toBeVisible();
  const middle = `F ${[0, 0, 1]}`;
  expect((await readTiles(page))[middle]).not.toBe('white');
  await page.evaluate(() => window.card.restoreContext());
  await shows(page, atFirst());
  await expect(page.getByText('This browser cannot draw the cube.')).toBeHidden();
});

test.describe('with a finger', () => {
  test.use({ hasTouch: true });
  test('a finger turns a layer, and a second finger changes nothing', async ({ page }) => {
    await openCube(page);
    const { way } = FACES.F;
    const [a, b, other] = [
      await spotOf(page, way, [1, 1, 1]),
      await spotOf(page, way, [1, 0, 1]),
      await spotOf(page, way, [-1, -1, 1]),
    ];
    const touch = await page.context().newCDPSession(page);
    let timestamp = Date.now() / 1000;
    const send = (type, ...points) =>
      touch.send('Input.dispatchTouchEvent', {
        type,
        touchPoints: points.map((p, id) => ({ ...p, id })),
        timestamp: (timestamp += 0.01),
      });
    await send('touchStart', a);
    await send('touchMove', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
    await send('touchStart', { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }, other);
    await send('touchMove', b, { x: other.x + 150, y: other.y });
    await send('touchMove', b, { x: other.x + 250, y: other.y });
    await send('touchEnd');
    await shows(page, play(atFirst(), 'R'));
  });
});
