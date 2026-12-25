// Films the globe of Meanwhile: npm run film:meanwhile [name ...], for example `npm run film:meanwhile globe-day`.
// The app runs on this computer with its saved answers (npm run dev:saved there), at MEANWHILE_URL. We step its clock frame
// by frame, so no frame drops, and only its own server is reached. The raw films go to raw/, the films to site/films, and
// their first pictures to site/black-print/img.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { encodeLoop, ffmpeg, RAW } from './encode.js';

const FPS = 24;
const SECONDS = 9;
const SIZE = { width: 1440, height: 997 };
const SCALE = 'scale=1080:748:flags=lanczos';
const PICTURES = fileURLToPath(new URL('../../site/black-print/img/meanwhile/', import.meta.url));
// After so long nobody moved the mouse, the buttons are gone, and the Earth turns by itself.
const QUIET_MS = 16_000;

// Both films show the same moment: day in America, and night in Europe. view: latitude, longitude and distance.
const MOMENT = '2026-12-25T20:00Z';
const FILMS = {
  'globe-day': '15,-82,9',
  'globe-night': '30,22,9',
};
// The clock would jump back at the end of the loop, and the number of cameras grows.
const HIDDEN = '#utc, #live-count { visibility: hidden !important; }';

async function openGlobe(browser, view) {
  const page = await browser.newPage({ viewport: SIZE });
  const { origin } = new URL(process.env.MEANWHILE_URL);
  await page.route(
    (url) => url.origin !== origin,
    (route) => route.abort(),
  );
  // The clock goes in before the page opens: put in later, it starts at 0 and the app waits, so the film stands still.
  await page.clock.install();
  await page.goto(`${process.env.MEANWHILE_URL}/?at=${MOMENT}&view=${view}`);
  await page.addStyleTag({ content: HIDDEN });
  await page.waitForTimeout(QUIET_MS);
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
  const page = await openGlobe(browser, FILMS[name]);
  await film(page, name);
  encodeLoop(name, `meanwhile/${name}`, { seconds: SECONDS, fps: FPS, scale: SCALE, crf: 31 });
  ffmpeg('-i', `${RAW}${name}.png`, '-vf', SCALE, '-c:v', 'libwebp', '-quality', '86', `${PICTURES}${name}.webp`);
  await page.close();
  console.log(name);
}

const all = Object.keys(FILMS);
const names = process.argv.length > 2 ? process.argv.slice(2) : all;
const unknown = names.filter((name) => !all.includes(name));
if (unknown.length) throw new Error(`Unknown: ${unknown.join(', ')}. The names are: ${all.join(', ')}`);

for (const folder of [RAW, PICTURES]) mkdirSync(folder, { recursive: true });
const browser = await chromium.launch({ channel: 'chrome', args: ['--use-angle=d3d11', '--enable-gpu'] });
await Promise.all(names.map((name) => make(browser, name)));
await browser.close();
