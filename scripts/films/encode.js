// Turns a raw film into the small one of the page, and saves the first picture of it.
import { execFileSync } from 'node:child_process';
import { mkdirSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

export const RAW = fileURLToPath(new URL('../../raw/', import.meta.url));
const FILMS = fileURLToPath(new URL('../../site/films/', import.meta.url));

export const ffmpeg = (...args) => execFileSync('ffmpeg', ['-y', '-loglevel', 'error', ...args]);

function save(name, film, filter, { start = 0, crf }) {
  mkdirSync(dirname(`${FILMS}${film}.mp4`), { recursive: true });
  const small = ['-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', String(crf), '-movflags', '+faststart'];
  ffmpeg('-i', `${RAW}${name}-raw.mp4`, '-filter_complex', filter, '-map', '[out]', ...small, `${FILMS}${film}.mp4`);
  ffmpeg('-ss', String(start), '-i', `${RAW}${name}-raw.mp4`, '-frames:v', '1', '-update', '1', `${RAW}${name}.png`);
}

// A view that never ends: its last second fades into the first one. It starts at second 1, and so does its picture.
export function encodeLoop(name, film, { seconds = 9, fps = 24, scale = 'null', crf = 27 } = {}) {
  const part = (from, to) => `trim=${from}:${to},setpts=PTS-STARTPTS`;
  const filter = [
    `[0:v]fps=${fps},${scale},split=3[a][b][c]`,
    `[a]${part(0, 1)}[head]`,
    `[b]${part(1, seconds - 1)}[middle]`,
    `[c]${part(seconds - 1, seconds)}[tail]`,
    `[tail][head]blend=all_expr='A*(1-(N/${fps}))+B*(N/${fps})':shortest=1[fade]`,
    '[middle][fade]concat=n=2:v=1,format=yuv420p[out]',
  ];
  save(name, film, filter.join(';'), { start: 1, crf });
}

// Somebody uses an app: it plays once, then its end fades back to the first picture.
export function encodeOnce(name, film, { seconds, crf }) {
  const end = (seconds - 0.6).toFixed(2);
  const filter = [
    '[0:v]fps=30,split=3[a][b][c]',
    `[a]trim=0:${end},setpts=PTS-STARTPTS[middle]`,
    `[b]trim=${end}:${seconds},setpts=PTS-STARTPTS[tail]`,
    '[c]trim=0:0.034,setpts=PTS-STARTPTS,loop=30:1:0,setpts=N/30/TB[first]',
    `[tail][first]blend=all_expr='A*(1-min(N/17,1))+B*min(N/17,1)':shortest=1[fade]`,
    '[middle][fade]concat=n=2:v=1,format=yuv420p[out]',
  ];
  save(name, film, filter.join(';'), { crf });
}
