// Serves the folder `site` on this computer only: `npm run dev`. PORT picks another port.
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { extname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

const SITE = fileURLToPath(new URL('../site', import.meta.url));
const PORT = Number(process.env.PORT) || 5320;
const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.mp4': 'video/mp4',
  '.pdf': 'application/pdf',
  '.woff2': 'font/woff2',
};

// A folder without its last slash, such as /album: GitHub Pages sends it on to /album/, so this does too.
function isFolder(url) {
  const path = join(SITE, url);
  return path.startsWith(SITE + sep) && !path.endsWith(sep) && existsSync(join(path, 'index.html'));
}

// The file of an address, or nothing when it is not a file in `site`.
function findFile(url) {
  try {
    let path = join(SITE, decodeURIComponent(url.split('?')[0]));
    if (path.endsWith(sep)) path = join(path, 'index.html');
    if (!path.startsWith(SITE + sep)) return null;
    const info = statSync(path, { throwIfNoEntry: false });
    return info?.isFile() ? { path, size: info.size } : null;
  } catch {
    return null; // a broken % code, or a name that no file can have, such as %00
  }
}

createServer((request, response) => {
  const [path] = request.url.split('?');
  if (isFolder(path)) {
    response.writeHead(301, { Location: `${path}/` });
    response.end();
    return;
  }

  const file = findFile(request.url);
  if (!file) {
    response.writeHead(404, { 'Content-Type': TYPES['.txt'] });
    response.end('Not found');
    return;
  }

  const head = {
    'Content-Type': TYPES[extname(file.path)] ?? 'application/octet-stream',
    'Cache-Control': 'no-cache',
    'Accept-Ranges': 'bytes',
  };

  // Safari plays a film only from a server that can send a part of it.
  const range = /^bytes=(\d+)-(\d*)$/.exec(request.headers.range ?? '');
  const start = range ? Number(range[1]) : 0;
  const end = Math.min(range?.[2] ? Number(range[2]) : Infinity, file.size - 1);
  if (start > end) {
    response.writeHead(416, { 'Content-Range': `bytes */${file.size}` });
    response.end();
    return;
  }

  if (range) head['Content-Range'] = `bytes ${start}-${end}/${file.size}`;
  head['Content-Length'] = end - start + 1;
  response.writeHead(range ? 206 : 200, head);
  if (request.method === 'HEAD') response.end();
  else createReadStream(file.path, { start, end }).pipe(response);
}).listen(PORT, '127.0.0.1', () => console.log(`http://127.0.0.1:${PORT}/`));
