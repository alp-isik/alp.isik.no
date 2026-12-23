// Films the views of Postcard Earth: npm run film:earth [name ...], for example `npm run film:earth fjord-day`.
// The app runs on this computer (EARTH_URL). We step its clock frame by frame, so no frame drops, and only its own
// server is reached: no live weather or map service. The raw films and pictures go to raw/, the films to site/films.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, writeFileSync } from 'node:fs';
import { chromium } from '@playwright/test';
import { encodeLoop, RAW } from './encode.js';

const FPS = 24;
const SECONDS = 9;
const AT_ONCE = 3;

const MILD = 'weather=clear&temperature=15';
const LONDON = 'city=London&view=thames';
const BIG_BEN = { view: LONDON, size: [1440, 997], hasClock: true, scale: 'scale=1080:748:flags=lanczos' };
const oslo = (view) => `city=Oslo&view=${view}`;

const FILMS = {
  'big-ben-day': { ...BIG_BEN, time: `${MILD}&season=autumn&hour=8.6` },
  'big-ben-night': { ...BIG_BEN, time: `${MILD}&season=autumn&hour=22` },
  'fjord-day': { view: oslo('fjord'), time: `${MILD}&season=summer&hour=11` },
  'fjord-night': { view: oslo('fjord'), time: `${MILD}&season=autumn&hour=22` },
  'london-day': { view: LONDON, time: `${MILD}&season=summer&hour=21` },
  'london-night': { view: LONDON, time: `${MILD}&season=autumn&hour=21` },
  'akerselva-day': { view: oslo('akerselva'), time: `${MILD}&season=summer&hour=14` },
  'akerselva-night': { view: oslo('akerselva'), time: `${MILD}&season=autumn&hour=19` },
  'akerbrygge-day': { view: oslo('akerbrygge'), time: `${MILD}&season=summer&hour=21.8` },
  'akerbrygge-night': { view: oslo('akerbrygge'), time: `${MILD}&season=autumn&hour=21` },
  'damstredet-day': { view: oslo('damstredet'), time: `${MILD}&season=summer&hour=14` },
  'damstredet-night': { view: oslo('damstredet'), time: 'weather=71&temperature=-3&season=winter&hour=18' },
};
const PICTURES = {
  'year-autumn': { view: LONDON, time: `${MILD}&season=autumn&hour=8.4` },
  'year-summer': { view: LONDON, time: `${MILD}&season=summer&hour=16` },
  'year-rain': { view: LONDON, time: 'weather=rain&temperature=9&season=autumn&hour=19' },
  'year-winter': { view: LONDON, time: 'weather=71&temperature=-1&season=winter&hour=12' },
  'year-night': { view: LONDON, time: `${MILD}&season=winter&hour=23` },
  'ekeberg-day': { view: oslo('ekeberg'), time: `${MILD}&season=summer&hour=17`, size: [1200, 675] },
  'ekeberg-night': { view: oslo('ekeberg'), time: `${MILD}&season=autumn&hour=19.2`, size: [1200, 675] },
};

// The answers of the map service for the two cities.
const city = (id, name, latitude, longitude, timezone, country, code) => ({
  ...{ id, name, latitude, longitude, timezone, country, country_code: code },
  ...{ elevation: 25, feature_code: 'PPLC', population: 1000000, admin1: name },
});
const CITIES = [
  city(2643743, 'London', 51.50853, -0.12574, 'Europe/London', 'United Kingdom', 'GB'),
  city(3143244, 'Oslo', 59.91273, 10.74609, 'Europe/Oslo', 'Norway', 'NO'),
];

const HIDDEN = `#open-globe, #menu-show, #rotate-hint, #menu-button, #scene-switch, .menu-button, #menu-toggle,
  button[aria-label*="enu"], button[aria-label*="lobe"], .round-button { display: none !important; }`;

async function openView(browser, { view, time, size: [width, height] = [900, 1080], hasClock }) {
  const page = await browser.newPage({ viewport: { width, height } });
  const { origin } = new URL(process.env.EARTH_URL);
  await page.route(
    (url) => url.origin !== origin,
    (route) => {
      const url = route.request().url();
      const found = url.includes('geocoding') && CITIES.find(({ name }) => url.includes(name));
      return found ? route.fulfill({ json: { results: [found] } }) : route.abort();
    },
  );
  // The clock goes in before the page opens: put in later, it starts at 0 and the app waits, so the film stands still.
  await page.clock.install();
  await page.goto(`${process.env.EARTH_URL}/?menu=off&${view}&${time}`);
  await page.addStyleTag({ content: hasClock ? HIDDEN : `${HIDDEN} #title { visibility: hidden !important; }` });
  await page.waitForTimeout(22000); // the view is painted
  return page;
}

async function film(page, name) {
  await page.clock.pauseAt(new Date(Date.now() + 500));
  const input = ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', FPS, '-c:v', 'mjpeg', '-i', '-'];
  const output = ['-c:v', 'libx264', '-crf', '12', '-preset', 'veryfast', '-pix_fmt', 'yuv444p'];
  const writer = spawn('ffmpeg', [...input, ...output, `${RAW}${name}-raw.mp4`], {
    stdio: ['pipe', 'inherit', 'inherit'],
  });
  for (let frame = 0; frame < FPS * SECONDS; frame++) {
    await page.clock.runFor(frame % 3 ? 42 : 41); // 3 frames are 125 ms
    const shot = await page.screenshot({ type: 'jpeg', quality: 97 });
    if (!writer.stdin.write(shot)) await once(writer.stdin, 'drain');
  }
  writer.stdin.end();
  await once(writer, 'close');
}

async function make(browser, name) {
  const page = await openView(browser, FILMS[name] ?? PICTURES[name]);
  if (FILMS[name]) {
    await film(page, name);
    encodeLoop(name, `postcard-earth/${name}`, { seconds: SECONDS, fps: FPS, scale: FILMS[name].scale });
  } else {
    writeFileSync(`${RAW}${name}.png`, await page.screenshot());
  }
  await page.close();
  console.log(name);
}

const all = [...Object.keys(FILMS), ...Object.keys(PICTURES)];
const names = process.argv.length > 2 ? process.argv.slice(2) : all;
const unknown = names.filter((name) => !all.includes(name));
if (unknown.length) throw new Error(`Unknown: ${unknown.join(', ')}. The names are: ${all.join(', ')}`);

mkdirSync(RAW, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });
const queue = [...names];
const work = async () => {
  while (queue.length) await make(browser, queue.shift());
};
await Promise.all(Array.from({ length: AT_ONCE }, work));
await browser.close();
