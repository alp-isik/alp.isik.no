// Films ChoreLog and Pull the Lever while somebody uses them, and takes the pictures of both:
// npm run film:apps [chorelog] [pull-the-lever]
// Both apps run on this computer with their demo data (see .env.example). The raw films and pictures go to raw/,
// the films to site/films.
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { encodeOnce, ffmpeg, RAW } from './encode.js';

const THEMES = [
  ['day', 'light'],
  ['night', 'dark'],
];
const TRAMS = ['oslo', 'istanbul', 'lisbon', 'melbourne', 'countryside'];

// Films in real time, from the frames that Chrome paints.
async function record(page, name, seconds, act) {
  const folder = `${RAW}${name}-frames`;
  mkdirSync(folder, { recursive: true });
  const session = await page.context().newCDPSession(page);
  const frames = [];
  session.on('Page.screencastFrame', ({ data, metadata, sessionId }) => {
    const file = `${String(frames.length).padStart(4, '0')}.jpg`;
    writeFileSync(`${folder}/${file}`, Buffer.from(data, 'base64'));
    frames.push({ file, time: metadata.timestamp });
    session.send('Page.screencastFrameAck', { sessionId }).catch(() => {}); // the page may be closed already
  });
  await session.send('Page.startScreencast', { format: 'jpeg', quality: 96, everyNthFrame: 1 });
  await act();
  await page.waitForTimeout(seconds * 1000);
  await session.send('Page.stopScreencast');

  const lines = frames.map(({ file, time }, i) => {
    const next = frames[i + 1]?.time ?? time + 0.05;
    return `file '${file}'\nduration ${(next - time).toFixed(4)}`;
  });
  writeFileSync(`${folder}/list.txt`, `${lines.join('\n')}\nfile '${frames.at(-1).file}'\n`);
  const source = ['-f', 'concat', '-safe', '0', '-i', `${folder}/list.txt`, '-vf', 'fps=30'];
  ffmpeg(...source, '-c:v', 'libx264', '-crf', '10', '-pix_fmt', 'yuv444p', `${RAW}${name}-raw.mp4`);
}

async function filmChorelog(browser) {
  const { CHORELOG_URL: url, CHORELOG_EMAIL: email, CHORELOG_PASSWORD: password } = process.env;
  const answer = await fetch(`${url}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  if (!answer.ok) throw new Error(`ChoreLog did not let us in (${answer.status}): check .env`);
  const { token } = await answer.json();

  for (const [time, colorScheme] of THEMES) {
    const phone = { deviceScaleFactor: 2, isMobile: true, hasTouch: true, colorScheme };
    const open = async (height, path) => {
      const context = await browser.newContext({ ...phone, viewport: { width: 390, height } });
      await context.addInitScript((value) => localStorage.setItem('chorelog.token', value), token);
      const page = await context.newPage();
      await page.goto(url + path);
      await page.waitForTimeout(2500);
      return page;
    };

    const views = { points: '/points', stats: '/stats', often: '/stats/how-often' };
    for (const [name, path] of Object.entries(views)) {
      const page = await open(844, path);
      await page.screenshot({ path: `${RAW}chorelog-${name}-${time}.png` });
      await page.context().close();
    }

    const page = await open(742, '/');
    await page.evaluate(() => scrollTo(0, 78));
    await page.waitForTimeout(600);
    await record(page, `chorelog-list-${time}`, 4.8, async () => {
      await page.waitForTimeout(1200);
      const chore = page.getByRole('button', { name: /Take out the trash/ });
      await chore.last().tap();
    });
    // The chore is taken back, so the demo data stays the same.
    const undo = page.getByRole('button', { name: /undo|take back/i });
    if (await undo.count()) await undo.first().tap();
    await page.waitForTimeout(1500);
    await page.context().close();
    encodeOnce(`chorelog-list-${time}`, `chorelog/list-${time}`, { seconds: 6.1, crf: 28 });
  }
}

async function filmLever(browser) {
  for (const [time, colorScheme] of THEMES) {
    const open = async (tram, deviceScaleFactor) => {
      const context = await browser.newContext({
        viewport: { width: 450, height: 573 },
        deviceScaleFactor,
        colorScheme,
      });
      await context.addInitScript((value) => localStorage.setItem('tram', value), tram);
      const page = await context.newPage();
      await page.goto(`${process.env.LEVER_URL}/play`);
      // The page holds the room of a scroll bar free: in the film it would be an empty strip.
      await page.addStyleTag({
        content: 'main { scrollbar-gutter: auto !important; scrollbar-width: none !important; }',
      });
      await page.waitForTimeout(4500);
      return page;
    };

    for (const tram of TRAMS) {
      const page = await open(tram, 2.6);
      await page.evaluate(() => {
        const isText = (e) => /trolley is heading|Dilemma 1/.test(e.textContent);
        const words = [...document.querySelectorAll('h1, h2, p')].filter(isText);
        for (const e of words) e.style.visibility = 'hidden';
      });
      await page.waitForTimeout(300);
      await page.screenshot({ path: `${RAW}tram-${tram}-${time}.png` });
      await page.context().close();
    }

    const page = await open('oslo', 2);
    const isCar = async () => /ex.s brand new car/.test(await page.locator('main').innerText());
    for (let i = 0; i < 25 && !(await isCar()); i++) {
      await page.getByRole('button', { name: /Leave it/ }).click();
      const next = page.getByRole('button', { name: /Next dilemma/ });
      await next.waitFor();
      await next.click();
      await page.waitForTimeout(1200);
    }
    if (!(await isCar())) throw new Error('The dilemma with the car did not come');
    await page.waitForTimeout(3500);
    await record(page, `lever-vote-${time}`, 8, async () => {
      await page.waitForTimeout(900);
      await page.getByRole('button', { name: /Pull it/ }).click();
    });
    await page.context().close();
    encodeOnce(`lever-vote-${time}`, `pull-the-lever/vote-${time}`, { seconds: 9, crf: 27 });
  }
}

const APPS = { chorelog: filmChorelog, 'pull-the-lever': filmLever };
const names = process.argv.length > 2 ? process.argv.slice(2) : Object.keys(APPS);
if (names.some((name) => !APPS[name])) throw new Error(`The names are: ${Object.keys(APPS).join(', ')}`);

mkdirSync(RAW, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--force-device-scale-factor=2'] });
for (const name of names) await APPS[name](browser);
await browser.close();
