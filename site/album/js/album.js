// The photo album: which page is open, turning one page (a click, a key or a drag), riffling through many,
// the pictures and the films, day and night.
//
// The book is a row of spreads (two pages next to each other). Between two spreads lies one leaf: its
// front is the right page of the first, its back the left page of the second. The first and the last
// leaf are the covers. A phone shows one page at a time instead, and there each page is a leaf.
//
// A leaf that moves is a copy of its two pages, cut into upright strips that hang on each other, so the
// outer edge goes first and the card bends. Far away means more leaves, each a little later than the
// one before. Only transform and opacity move, so the browser paints nothing on the way.
import { play, setSound } from './sound.js';

const TURN = 460; // one page, in ms
const RIFFLE = 880; // the whole way through many pages
const STEPS = 14; // key frames for a turn
const MOST_LEAVES = 10; // more than this at once looks the same

const root = document.documentElement;
const stage = document.querySelector('.stage');
const box = document.querySelector('.spreads');
const spreads = [...document.querySelectorAll('.spread')];
const tabs = [...document.querySelectorAll('.tabs a')];
const [stackLeft, stackRight] = ['left', 'right'].map((s) => [...document.querySelectorAll(`.stack.${s} i`)]);
const HOME = spreads.findIndex((s) => s.id === 'hello'); // where an address without a page opens
const onePage = matchMedia('(max-width: 1099px), (max-height: 599px)');
const calm = matchMedia('(prefers-reduced-motion: reduce)');
const systemNight = matchMedia('(prefers-color-scheme: dark)');
const LAST = spreads.length - 1;

// The pages of the phone. There a project keeps its text and its pictures on one page, so a spread with
// data-merge moves its right half under its left half. A blank page is for the wide book only.
const sideOf = (spread, side) => spread.querySelector('.page.' + side);
const halves = spreads
  .filter((spread) => 'merge' in spread.dataset)
  .map((spread) => ({
    left: sideOf(spread, 'left'),
    right: sideOf(spread, 'right'),
    parts: [...sideOf(spread, 'right').children].filter((e) => !e.matches('.flap')),
  }));
function placeHalves() {
  halves.forEach(({ left, right, parts }) => (onePage.matches ? left : right).append(...parts));
}
placeHalves();

const pages = spreads.flatMap((spread, s) =>
  ['left', 'right']
    .map((side) => ({ s, node: sideOf(spread, side), isMerged: side === 'right' && 'merge' in spread.dataset }))
    .filter(({ node, isMerged }) => !isMerged && !('empty' in node.dataset)),
);

// The numbers at the foot of the pages. The covers and the first black leaf have none.
document
  .querySelectorAll('.spread:not(.is-cover) .page:not(.flyleaf, [data-empty])')
  .forEach((page, i) => (page.dataset.number = i + 1));

// Where we are: a spread on a wide screen, a page on a phone. While the pictures of the next page load, `aim` is there already,
// so a second press counts from it.
let here = 0;
let aim = 0;
let running = null;

const spreadOf = (place) => (onePage.matches ? pages[place].s : place);
const placeOfSpread = (s) => (onePage.matches ? pages.findIndex((p) => p.s === s) : s);
// Meanwhile took the pages of Postcard Earth: a saved link to them still opens.
const OLD_PAGES = { '#postcard-earth': '#meanwhile', '#postcard-earth-2': '#meanwhile-2' };
const placeOf = (hash) => {
  const s = spreads.findIndex((spread) => '#' + spread.id === (OLD_PAGES[hash] ?? hash));
  return placeOfSpread(s < 0 ? HOME : s);
};
const lastPlace = () => (onePage.matches ? pages.length - 1 : LAST);

/* ---- Pictures: a day and a night file each, loaded one after the other ---- */

const isNight = () => root.dataset.theme === 'night';
const fileOf = (img, atNight = isNight()) => (atNight && img.dataset.night) || img.dataset.day;
// Done when the picture is ready to show. One that failed loads again.
function setPicture(img) {
  const src = fileOf(img);
  const hasFailed = img.complete && !img.naturalWidth;
  if (img.getAttribute('src') !== src || hasFailed) img.src = src;
  return img.decode().catch(() => {});
}
// The other half of the day waits in the cache, so the light changes without a gap.
const warm = (src) => new Promise((done) => Object.assign(new Image(), { onload: done, onerror: done, src }));
const picturesOf = (s) => (spreads[s] ? [...spreads[s].querySelectorAll('img[data-day]')] : []);

let loading = 0;
async function loadPictures() {
  const mine = ++loading;
  const s = spreadOf(here);
  await Promise.all(picturesOf(s).map(setPicture));
  // The neighbors first, then the rest of the book.
  const order = spreads.map((_, i) => i).sort((a, b) => Math.abs(a - s) - Math.abs(b - s));
  for (const i of order)
    for (const img of picturesOf(i)) {
      // The first look has the network for itself, and a page that moves the computer.
      while (root.dataset.loading || root.dataset.turning) await new Promise((r) => setTimeout(r, 150));
      if (mine === loading) await setPicture(img);
    }
  if (mine === loading) await Promise.all(backgroundsOf(!isNight()).map(warm));
}

// The backgrounds of album.css: the wood, the book and its tabs.
const frontCover = () => (onePage.matches ? ['cover-tall', 'closed-tall'] : ['cover', 'closed']);
const backCover = () => (onePage.matches ? [] : ['back', 'closed-back']);
const tabSides = () => (onePage.matches ? ['-up'] : ['', '-left']);
const backgroundsOf = (atNight, covers = [...frontCover(), ...backCover()], sides = tabSides()) => [
  ...['desk/oak', ...['page-left', 'page-right', 'board-left', 'board-right', ...covers].map((n) => `book/${n}`)].map(
    (name) => `img/${name}-${atNight ? 'night' : 'day'}.webp`,
  ),
  ...['hello', 'earth', 'chorelog', 'lever', 'about'].flatMap((name) =>
    sides.map((side) => `img/tabs/${name}${side}${atNight ? '-night' : ''}.webp`),
  ),
];

/* ---- Films: a print comes alive while its page is open ---- */

let film = null; // { box, video }
const pauseButton = (box) => box.querySelector('.pause');

function setPaused(box, isPaused) {
  box.classList.toggle('is-paused', isPaused);
  pauseButton(box).ariaLabel = isPaused ? 'Play the film' : 'Stop the film';
}

function stopFilm() {
  if (!film) return;
  film.video.pause();
  film.video.removeAttribute('src');
  film.video.load();
  film.video.remove();
  setPaused(film.box, false);
  film = null;
}

// The film lies over its first picture and shows when it runs, so there is never an empty hole.
function startFilm(box) {
  stopFilm();
  const video = Object.assign(document.createElement('video'), {
    muted: true,
    loop: true,
    playsInline: true,
    ariaHidden: 'true',
    tabIndex: -1,
  });
  video.src = `../films/${box.dataset.film}-${isNight() ? 'night' : 'day'}.mp4`;
  video.addEventListener('playing', () => video.classList.add('is-on'), { once: true });
  box.querySelector('img').after(video);
  film = { box, video };
  setPaused(box, false);
  // A hidden tab stops it too: it goes on when the tab is back.
  video.play().catch(() => film?.video === video && !document.hidden && setPaused(box, true));
}

const openFilmBox = () => {
  const place = onePage.matches ? pages[here].node : spreads[here];
  return place.querySelector('.film[data-film]');
};

// Quiet by itself for people who asked for less motion, and on a connection that saves data. A film that the
// visitor stopped stays so in the other light.
function wakeFilm() {
  if (root.dataset.loading) return;
  const box = openFilmBox();
  if (!box) return stopFilm();
  if (film?.box === box && film.video.src.includes(`/${box.dataset.film}-${isNight() ? 'night' : 'day'}.`)) return;
  const isStopped = box.classList.contains('is-paused') && !film?.video.error;
  if (isStopped || calm.matches || navigator.connection?.saveData) {
    stopFilm();
    return setPaused(box, true);
  }
  startFilm(box);
}

document.addEventListener('click', (e) => {
  const button = e.target.closest('.pause');
  if (!button) return;
  const box = button.closest('.film');
  if (film?.box !== box || film.video.error) return startFilm(box);
  if (film.video.paused) film.video.play();
  else film.video.pause();
  setPaused(box, film.video.paused);
});
document.addEventListener('visibilitychange', () => {
  if (!film || film.box.classList.contains('is-paused')) return;
  if (document.hidden) film.video.pause();
  else film.video.play().catch(() => {});
});

/* ---- Day and night: the lamp on the desk is the switch ---- */

const lamp = document.querySelector('.lamp');
const deskPictures = [...document.querySelectorAll('.desk img[data-day]')];
// Only the things that this layout shows: a phone has no desk.
const loadDesk = () => Promise.all(deskPictures.filter((img) => img.getClientRects().length).map(setPicture));
addEventListener('resize', loadDesk);
// What failed without a network loads again.
addEventListener('online', () => {
  loadDesk();
  loadPictures();
});
const readChoice = () => {
  try {
    return localStorage.getItem('album-theme');
  } catch {
    return null;
  }
};

function setTheme(theme) {
  root.dataset.theme = theme;
  lamp.setAttribute('aria-checked', String(theme === 'night'));
  loadDesk();
  setSunlight();
  loadPictures();
  wakeFilm();
}

let wanted = root.dataset.theme; // the last choice, also while its pictures still load
let light = null; // the soft change that runs now

async function changeTheme(theme) {
  wanted = theme;
  finish();
  const shown = picturesOf(spreadOf(here)).map((img) => warm(fileOf(img, theme === 'night')));
  await Promise.race([Promise.all(shown), new Promise((r) => setTimeout(r, 400))]);
  if (theme !== wanted) return; // somebody pressed again
  if (calm.matches || !document.startViewTransition || document.hidden) return setTheme(theme);
  // The whole desk goes softly from one light to the other.
  light = document.startViewTransition(async () => {
    const list = picturesOf(spreadOf(here));
    setTheme(theme);
    await Promise.race([
      Promise.all(list.map((img) => img.decode().catch(() => {}))),
      new Promise((r) => setTimeout(r, 200)),
    ]);
  });
  light.ready.catch(() => {}); // the next press may end it early
}

// While the light changes, the browser gives each click to the root: end the change, and give the click to what lies there.
document.addEventListener('click', async (e) => {
  if (e.target !== root || !light) return;
  light.skipTransition();
  await light.finished;
  light = null;
  document.elementFromPoint(e.clientX, e.clientY)?.dispatchEvent(new MouseEvent('click', e));
});

function pickTheme() {
  const theme = wanted === 'night' ? 'day' : 'night';
  try {
    localStorage.setItem('album-theme', theme);
  } catch {
    /* not saved: it still works for this visit */
  }
  playSound('switch');
  changeTheme(theme);
}
systemNight.addEventListener('change', (e) => !readChoice() && changeTheme(e.matches ? 'night' : 'day'));
lamp.addEventListener('click', pickTheme);

// The light of a window lies on the desk where the sun of this hour would put it: long and golden in the
// morning and the evening, short and white at noon.
function setSunlight() {
  const now = new Date();
  const hour = Math.min(20, Math.max(6, now.getHours() + now.getMinutes() / 60));
  const side = (hour - 13) / 7; // -1 in the morning, 0 at one o'clock, 1 in the evening
  const low = side * side;
  const style = root.style;
  style.setProperty('--sun-x', `${(-side * 16).toFixed(1)}vw`);
  style.setProperty('--sun-lean', `${(side * 26).toFixed(1)}deg`);
  style.setProperty('--sun-long', (1 + low * 0.35).toFixed(2));
  style.setProperty('--sun-gold', low.toFixed(2));
}
setInterval(setSunlight, 10 * 60 * 1000);

/* ---- What is open ---- */

const sectionOf = (s) => tabs.findLastIndex((t) => Number(t.dataset.leaf) <= s);

function showStacks(s) {
  const right = Math.max(0, LAST - 2 - s);
  const left = Math.max(0, Math.min(s, LAST - 1) - 2);
  stackRight.forEach((e, i) => e.style.setProperty('--at', s === 0 || i >= right ? 0 : i + 1));
  stackLeft.forEach((e, i) => e.style.setProperty('--at', s === LAST || i >= left ? 0 : i + 1));
}

function placeTabs(s) {
  const section = sectionOf(s);
  tabs.forEach((t, i) => {
    const leaf = Number(t.dataset.leaf);
    const isLeft = leaf < s;
    t.classList.toggle('is-left', isLeft);
    t.style.setProperty('--depth', isLeft ? s - 1 - leaf : leaf - s);
    t.style.visibility = '';
    if (i === section) t.setAttribute('aria-current', 'true');
    else t.removeAttribute('aria-current');
  });
}

function show(place) {
  here = aim = place;
  const s = spreadOf(place);
  spreads.forEach((e, i) => {
    e.classList.toggle('is-open', i === s);
    e.classList.remove('no-left', 'no-right');
    e.inert = i !== s;
  });
  pages.forEach((p, i) => p.node.classList.toggle('is-here', i === place));
  placeTabs(s);
  showStacks(s);
  root.dataset.open = spreads[s].id;
  root.dataset.boards = (s > 0 ? 'left ' : '') + (s < LAST ? 'right' : '');
  root.classList.toggle('at-start', place === 0);
  root.classList.toggle('at-end', place === lastPlace());
  document.title = spreads[s].dataset.title;
  if (!root.dataset.turning) wakeFilm();
}

/* ---- One leaf ---- */

// How far the lower board looks out of the shut album, in percent of the board. The same numbers are in album.css (.closed, .fall).
const SHUT = 1.75;
// The shut album lies in the middle of the screen, as the open one does, and its tabs look out farther. In percent of the stage, and in rem.
const SLIDE = 25.44;
const TABS_OUT = { right: 2.95, left: 3.2 };

const el = (className, parent) => {
  const e = document.createElement('div');
  e.className = className;
  parent?.append(e);
  return e;
};

function copyOf(node) {
  const copy = node.cloneNode(true);
  copy.removeAttribute('id');
  copy.querySelectorAll('[id]').forEach((n) => n.removeAttribute('id'));
  // It is painted with all its pictures at once, not one after the other.
  copy.querySelectorAll('img').forEach((img) => (img.decoding = 'sync'));
  // A copy of a film would start to load again: the turning page carries the frame of this moment.
  const video = node.querySelector?.('video.is-on');
  const still = copy.querySelector('video');
  if (video && still) {
    const canvas = Object.assign(document.createElement('canvas'), {
      width: video.clientWidth,
      height: video.clientHeight,
      className: 'is-on',
    });
    const { videoWidth: vw, videoHeight: vh } = video;
    const scale = Math.max(canvas.width / vw, canvas.height / vh);
    canvas
      .getContext('2d')
      .drawImage(video, (canvas.width - vw * scale) / 2, (canvas.height - vh * scale) / 2, vw * scale, vh * scale);
    still.replaceWith(canvas);
  } else still?.remove();
  copy.inert = true;
  copy.setAttribute('aria-hidden', 'true');
  return copy;
}

const swing = (t) => 0.5 - Math.cos(Math.PI * Math.min(1, Math.max(0, t))) / 2;

// The angle of each strip at each step, 0 to `end` degrees. The outer edge leads, the fold follows.
function anglesOf(count, end, back) {
  return Array.from({ length: STEPS + 1 }, (_, i) => {
    const p = i / STEPS;
    const outer = end * swing(p / 0.8);
    const fold = end * swing((p - 0.2) / 0.8);
    const row = Array.from({ length: count }, (_, k) =>
      count === 1 ? end * swing(p) : fold + ((outer - fold) * k) / (count - 1),
    );
    return back ? row.map((a) => end - a) : row;
  });
}

function buildLeaf({ width, height, left, count, front, back }) {
  const leaf = el('leaf');
  Object.assign(leaf.style, { left: left + 'px', width: width + 'px', height: height + 'px' });
  const w = width / count;
  const parts = [];
  let parent = leaf;
  for (let k = 0; k < count; k++) {
    const strip = el('strip', parent);
    Object.assign(strip.style, { width: w + 'px', left: k ? w + 'px' : 0 });
    const sides = [
      [front, 'front', k * w],
      [back, 'back', width - (k + 1) * w],
    ].map(([fill, name, shift]) => {
      if (!fill) return null;
      const face = el('face ' + name, strip);
      // Two pixels more, so nothing shines through between two strips.
      if (k < count - 1) face.style[name === 'front' ? 'right' : 'left'] = '-2px';
      fill(face, shift);
      return el('shade', face);
    });
    parts.push({ strip, sides });
    parent = strip;
  }
  return { leaf, parts, w };
}

const rad = (a) => (Math.min(180, a) * Math.PI) / 180;

function moveLeaf({ parts, angles, time, play, lift }) {
  parts.forEach(({ strip, sides }, k) => {
    const height = (i) =>
      k || !lift ? '' : `translateZ(${(lift[0] + ((lift[1] - lift[0]) * i) / STEPS).toFixed(2)}px) `;
    play(
      strip,
      angles.map((a, i) => ({ transform: `${height(i)}rotateY(${-(k ? a[k] - a[k - 1] : a[0])}deg)` })),
      time,
    );
    sides.forEach(
      (shade, side) =>
        shade &&
        play(
          shade,
          angles.map((a) => ({ opacity: (side ? 0.26 : 0.34) * Math.sin(rad(a[k])) })),
          time,
        ),
    );
  });
}

// When each of n leaves starts, and how long it takes. The last one lands softly.
function plan(n) {
  if (n === 1) return [{ delay: 0, duration: TURN }];
  const total = Math.min(RIFFLE, TURN + 90 + n * 55);
  const last = TURN + 40;
  return Array.from({ length: n }, (_, i) => ({
    delay: ((total - last) * i) / (n - 1),
    duration: i === n - 1 ? last : TURN - 30,
  }));
}

// Which leaves fly by: all of them, or an even pick with the first and the last one.
function pick(from, to) {
  const all = Array.from({ length: Math.abs(to - from) }, (_, i) => (from < to ? from + i : from - 1 - i));
  if (all.length <= MOST_LEAVES) return all;
  return Array.from({ length: MOST_LEAVES }, (_, i) => all[Math.round((i * (all.length - 1)) / (MOST_LEAVES - 1))]);
}

function player(list) {
  return (node, frames, { delay, duration }) =>
    list.push(node.animate(frames, { delay, duration, easing: 'linear', fill: 'both' }));
}

/* ---- Turning on a wide screen ---- */

// What moves with a cover (right: the front, left: the back) while it opens or shuts. angles: where it stands, 0 is on the right side.
function moveCover(name, angles, time, play) {
  const side = name === 'right' ? 1 : -1;
  // The pages and the lower board come out from under the cover as it comes down, and go back as it lifts.
  const down = angles.map((v) => Math.max(0, side * Math.cos(rad(v))));
  document.querySelectorAll(`:is(.closed, .fall).${name}`).forEach((e) =>
    play(
      e,
      down.map((d) => ({ visibility: 'visible', translate: `${side * d * SHUT}% 0` })),
      time,
    ),
  );
  // The whole book slides with the angle of the cover, so it is one movement. The two covers have a property each, as in album.css.
  const shut = angles.map((v) => (1 + side * Math.cos(rad(v))) / 2);
  const move = (x) => (side > 0 ? { translate: `${x} 0` } : { transform: `translateX(${x})` });
  play(
    stage,
    shut.map((k) => move(`${-side * k * SLIDE}%`)),
    time,
  );
  play(
    document.querySelector('.stage > .tabs'),
    shut.map((k) => move(`${side * k * TABS_OUT[name]}rem`)),
    time,
  );
}

function turnSpreads(from, to, opening) {
  // opening: the times of the leaves when the album opens by itself
  const on = from < to;
  const W = box.clientWidth / 2;
  const H = box.clientHeight;
  const list = [];
  const play = player(list);
  const made = [];

  // A side of a leaf: the page itself, and for a cover the green board around it.
  const side = (s, name, isBoard) => (face, shift) => {
    const page = spreads[s].querySelector('.page.' + name);
    const wrap = el('copy', face);
    const holder = spreads[s].cloneNode(false);
    holder.removeAttribute('id');
    holder.classList.add('is-open');
    Object.assign(wrap.style, {
      width: W * 2 + 'px',
      height: H + 'px',
      left: -(name === 'right' ? W + shift : shift) + 'px',
    });
    if (isBoard && s > 0 && s < LAST) el('board ' + name, wrap);
    holder.append(copyOf(page));
    wrap.append(holder);
  };
  const leaves = pick(from, to).map((k) => {
    const isBoard = k === 0 || k === LAST - 1;
    return { k, isBoard, front: side(k, 'right', isBoard), back: side(k + 1, 'left', isBoard) };
  });
  const times = opening ?? plan(leaves.length);

  leaves.forEach(({ k, isBoard, front, back }, i) => {
    const isEnd = i === 0 || i === leaves.length - 1;
    const count = isBoard ? 1 : isEnd ? 6 : 3;
    const built = buildLeaf({ width: W, height: H, left: W, count, front, back });
    built.leaf.classList.toggle('is-board', isBoard);
    const riders = tabs.filter((t) => Number(t.dataset.leaf) === k);
    for (const name of riders.length ? ['front', 'back'] : []) {
      const holder = el('tabs riding ' + name, built.parts.at(-1).strip);
      Object.assign(holder.style, { height: H + 'px', width: W + 'px', left: -(count - 1) * built.w + 'px' });
      for (const t of riders) {
        const copy = copyOf(t);
        copy.classList.toggle('is-left', name === 'back');
        copy.style.setProperty('--depth', 0);
        // Its own section is open on this side, so the tab is pulled out a little.
        copy.classList.toggle('is-pulled', name === 'front' || sectionOf(k + 1) === tabs.indexOf(t));
        holder.append(copy);
      }
    }
    // On the right the first leaf lies on top, on the left the last one.
    const n = leaves.length;
    const [top, below] = [i + 1, n - i];
    const lift = on ? [below * 0.7, top * 0.7] : [top * 0.7, below * 0.7];
    moveLeaf({ parts: built.parts, angles: anglesOf(count, 180, !on), time: times[i], play, lift });
    made.push(built.leaf);
  });

  show(to);
  const [a, b] = on ? [from, to] : [to, from];
  spreads[a].classList.add('is-open', 'no-right');
  spreads[b].classList.add('is-open', 'no-left');
  tabs.forEach((t) => {
    const leaf = Number(t.dataset.leaf);
    if (leaf >= a && leaf < b) t.style.visibility = 'hidden';
  });
  root.dataset.boards = (a > 0 ? 'left ' : '') + (b < LAST ? 'right' : '');

  const castLeft = el(a === 0 ? 'cast left on-desk' : 'cast left', box);
  const castRight = el(b === LAST ? 'cast right on-desk' : 'cast right', box);
  box.append(...made);
  const middle = anglesOf(1, 180, !on).map((r) => r[0]);
  const rightLeaf = on ? times.at(-1) : times[0];
  const leftLeaf = on ? times[0] : times.at(-1);
  play(
    castRight,
    middle.map((v) => ({ opacity: v < 90 ? 0.85 * Math.cos(rad(v)) : 0 })),
    rightLeaf,
  );
  play(
    castLeft,
    middle.map((v) => ({ opacity: v > 90 ? 0.85 * Math.sin(rad(v)) : 0 })),
    leftLeaf,
  );
  if (a === 0) moveCover('right', middle, on ? times[0] : times.at(-1), play);
  if (b === LAST) moveCover('left', middle, on ? times.at(-1) : times[0], play);
  return { list, nodes: [...made, castLeft, castRight] };
}

/* ---- Turning on a phone: the page goes over the left edge ---- */

function turnPages(from, to, opening) {
  const on = from < to;
  const { width, height } = box.getBoundingClientRect();
  const leaves = pick(from, to);
  const times = opening ?? plan(leaves.length);
  const list = [];
  const play = player(list);
  const made = leaves.map((k, i) => {
    const front = (face, shift) => {
      const wrap = el('copy', face);
      Object.assign(wrap.style, { width: width + 'px', height: height + 'px', left: -shift + 'px' });
      const holder = spreads[pages[k].s].cloneNode(false);
      holder.removeAttribute('id');
      holder.classList.add('is-open');
      const page = copyOf(pages[k].node);
      page.classList.add('is-here');
      holder.append(page);
      wrap.append(holder);
    };
    const count = i === 0 || i === leaves.length - 1 ? 5 : 3;
    const built = buildLeaf({ width, height, left: 0, count, front });
    const n = leaves.length;
    const z = on ? (n - i) * 0.7 : (i + 1) * 0.7;
    moveLeaf({ parts: built.parts, angles: anglesOf(count, 112, !on), time: times[i], play, lift: [z, z] });
    return built.leaf;
  });
  if (Math.min(from, to) === 0) {
    const down = anglesOf(1, 112, !on).map((r) => Math.max(0, Math.cos(rad(r[0]))));
    const time = on ? times[0] : times.at(-1);
    play(
      document.querySelector('.closed.right'),
      down.map((d) => ({
        visibility: 'visible',
        opacity: Math.min(1, 2 * d),
        translate: `${d * SHUT}% 0`,
      })),
      time,
    );
    for (const part of [box, document.querySelector('.boards')])
      play(
        part,
        down.map((d) => ({ translate: `calc(var(--shut) * ${d}) 0` })),
        time,
      );
  }
  if (on) show(to);
  box.append(...made);
  // Each copy is scrolled as far as its page.
  made.forEach((leaf, i) => {
    const { scrollTop } = pages[leaves[i]].node;
    if (scrollTop) leaf.querySelectorAll('.page').forEach((page) => (page.scrollTop = scrollTop));
  });
  return { list, nodes: made };
}

/* ---- Going somewhere ---- */

// Takes the moving pages away. Gives the turn that ran.
function clearTurn() {
  const turn = running;
  if (!turn) return null;
  running = null;
  turn.nodes.forEach((n) => n.remove());
  turn.list.forEach((a) => a.cancel());
  delete root.dataset.turning;
  delete root.dataset.opening;
  return turn;
}

function finish() {
  const turn = clearTurn();
  if (turn) show(turn.end);
}

// `end` is where the book lies after the turn. A page in the hand goes back to `from` until it is let go.
function begin(from, to, end = to) {
  root.dataset.turning = 'yes';
  const turn = { ...(onePage.matches ? turnPages : turnSpreads)(from, to), from, to, end };
  aim = end;
  return turn;
}

async function goTo(place) {
  finish();
  aim = place;
  if (place === here) return;
  const ready = Promise.all(picturesOf(spreadOf(place)).map(setPicture));
  await Promise.race([ready, new Promise((r) => setTimeout(r, 120))]);
  if (running || aim !== place || here === place) return; // somebody turned on, or the layout changed, in the meantime
  const from = here;
  if (calm.matches) return show(place);
  playSound(Math.abs(place - from) > 2 ? 'riffle' : 'page');
  running = begin(from, place);
  const mine = running;
  // The clock starts when the sheet is painted, or a slow computer misses the first half of the turn.
  mine.list.forEach((a) => a.pause());
  for (let i = 0; i < 2; i++) await new Promise(requestAnimationFrame);
  if (running !== mine) return;
  mine.list.forEach((a) => a.play());
  await Promise.all(mine.list.map((a) => a.finished)).catch(() => {});
  if (running === mine) finish();
}

const remember = (place) => history.pushState({ place, one: onePage.matches }, '', '#' + spreads[spreadOf(place)].id);

// Every way to move ends here: it writes the address, so Back and a shared link work.
function visit(place) {
  finish();
  if (place < 0 || place > lastPlace() || place === aim) return Promise.resolve();
  remember(place);
  return goTo(place);
}

const hasFocus = () => document.activeElement !== document.body;

addEventListener('popstate', (e) => {
  const saved = e.state?.one === onePage.matches ? e.state.place : undefined;
  const hadFocus = hasFocus();
  goTo(saved ?? placeOf(location.hash)).then(() => hadFocus && keepFocus());
});

// The focus may be on a page that is closed now: the keyboard goes on from the new page.
function keepFocus() {
  const { activeElement } = document;
  const isLost = activeElement === document.body || !activeElement.checkVisibility({ visibilityProperty: true });
  if (isLost) spreads[spreadOf(here)].focus({ preventScroll: true });
}

// Everything that lies on the paper. On a desktop a click on it does not turn the page.
const ON_PAPER = 'a, button, img, figure, address, h1, h2, h3, h4, p, .tags li, .kit li, .date, .card-note';

document.addEventListener('click', (e) => {
  const isKeyboard = e.detail === 0;
  const link = e.target.closest('a[href^="#"]');
  if (link && !e.ctrlKey && !e.metaKey) {
    e.preventDefault();
    const target = placeOf(link.hash);
    visit(target).then(() => isKeyboard && keepFocus());
    return;
  }
  const turn = e.target.closest('[data-turn]');
  if (turn) return void visit(aim + Number(turn.dataset.turn)).then(() => isKeyboard && keepFocus());
  if (!e.target.closest('.stage') || String(getSelection())) return;
  // On a phone a tap turns the page, also on a picture: there is hardly any empty paper. Most of the page goes on, its left side goes back.
  if (onePage.matches) {
    const { left, width } = stage.getBoundingClientRect();
    if (!isZoomed() && !e.target.closest('a, button, .tabs')) visit(aim + (e.clientX > left + width * 0.3 ? 1 : -1));
    return;
  }
  // Empty paper turns the page on that side, as a finger would.
  if (!e.target.closest(ON_PAPER)) visit(aim + (e.clientX > innerWidth / 2 ? 1 : -1));
});

// On a phone a page can be longer than the screen: Page Down and Page Up go through it before they turn.
function scrollPage(way) {
  if (!onePage.matches || running) return false;
  const { node } = pages[here];
  const rest = way > 0 ? node.scrollHeight - node.clientHeight - node.scrollTop : node.scrollTop;
  if (rest < 2) return false;
  node.scrollBy({ top: way * node.clientHeight * 0.9, behavior: calm.matches ? 'instant' : 'smooth' });
  return true;
}

addEventListener('keydown', (e) => {
  if (e.altKey || e.ctrlKey || e.metaKey || document.querySelector('dialog[open]')) return;
  // The shut album opens with Enter or Space too, when no other button has the focus.
  const cover = spreads[spreadOf(aim)].querySelector('.cover');
  if (cover && ['Enter', ' '].includes(e.key) && !e.target.closest('a, button')) {
    e.preventDefault();
    return cover.click();
  }
  const to = { ArrowRight: aim + 1, PageDown: aim + 1, ArrowLeft: aim - 1, PageUp: aim - 1, Home: 0, End: lastPlace() }[
    e.key
  ];
  if (to === undefined) return;
  e.preventDefault();
  const way = { PageDown: 1, PageUp: -1 }[e.key];
  if (way && scrollPage(way)) return;
  const hadFocus = hasFocus();
  visit(to).then(() => hadFocus && keepFocus());
});

/* ---- Turning by hand: the page follows the finger, or the mouse at the outer edge ---- */

const HAND = 0.8; // a turn is in the hand up to here, the rest falls by itself
let grip = null; // { id, x, y, turn, isMouse, lastX, lastTime, speed }
let justDragged = false;

const isEdge = (e) => {
  const { left, right, top, bottom } = box.getBoundingClientRect();
  const edge = (right - left) * 0.045; // less than the margin, so the words can be selected
  return e.clientY > top && e.clientY < bottom && (e.clientX < left + edge || e.clientX > right - edge);
};

// How far a turn is (0 to 1) when its edge lies under the pointer.
function progressAt(e) {
  const { from, to } = grip.turn;
  const on = to > from;
  if (onePage.matches)
    return Math.min(HAND, Math.max(0, ((on ? grip.x - e.clientX : e.clientX - grip.x) / box.clientWidth) * 0.95));
  // The book lies in the middle of the screen. With a cover it slides, so the edge moves less than the page is wide.
  const slide = (stage.clientWidth * SLIDE) / 200;
  const cover = Math.min(from, to) === 0 ? 1 : Math.max(from, to) === LAST ? -1 : 0;
  const reach = Math.min(
    1,
    Math.max(-1, (e.clientX - innerWidth / 2 + cover * slide) / (box.clientWidth / 2 - Math.abs(cover) * slide)),
  );
  const way = Math.acos(on ? reach : -reach) / Math.PI; // 0 to 1, as an angle
  return Math.min(HAND, (0.8 * Math.acos(1 - 2 * way)) / Math.PI); // the outer edge swings in the first 0.8 of a turn
}

function letGo(goesOn) {
  const { turn } = grip;
  grip = null;
  if (running !== turn) return;
  if (goesOn) {
    aim = turn.end = turn.to;
    remember(turn.to);
  }
  if (!goesOn && !turn.list[0].currentTime) return finish(); // back at its start: there is nothing left to play
  turn.list.forEach((a) => {
    a.playbackRate = goesOn ? 1 : -1.4;
    a.play();
  });
  if (goesOn) playSound('page');
  Promise.all(turn.list.map((a) => a.finished))
    .catch(() => {})
    .then(() => running === turn && finish());
}

// Zoomed in, a finger moves over the page instead of turning it (data-zoomed in album.css).
const isZoomed = () => visualViewport.scale > 1.01;
visualViewport.addEventListener('resize', () => root.toggleAttribute('data-zoomed', isZoomed()));

addEventListener('pointerdown', () => (justDragged = false), true);
stage.addEventListener('pointerdown', (e) => {
  const isMouse = e.pointerType === 'mouse';
  if (!e.isPrimary || e.button > 0 || grip || calm.matches || isZoomed()) return;
  if (isMouse && (onePage.matches || !isEdge(e))) return;
  grip = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    turn: null,
    isMouse,
    lastX: e.clientX,
    lastTime: e.timeStamp,
    speed: 0,
  };
});
addEventListener('pointermove', (e) => {
  if (!grip || e.pointerId !== grip.id) return;
  const dx = e.clientX - grip.x;
  if (!grip.turn) {
    if (Math.abs(dx) < 9 || Math.abs(dx) < Math.abs(e.clientY - grip.y) * 1.3) return;
    finish();
    const to = here + (dx < 0 ? 1 : -1);
    if (to < 0 || to > lastPlace()) return void (grip = null);
    picturesOf(spreadOf(to)).forEach(setPicture);
    running = grip.turn = begin(here, to, here);
    grip.turn.list.forEach((a) => a.pause());
    justDragged = true;
    endingPress = null;
    getSelection()?.removeAllRanges();
  }
  if (running !== grip.turn) return void (grip = null); // a key or the lamp ended this turn
  const time = progressAt(e) * TURN;
  grip.turn.list.forEach((a) => (a.currentTime = time));
  grip.speed = (e.clientX - grip.lastX) / Math.max(1, e.timeStamp - grip.lastTime);
  Object.assign(grip, { lastX: e.clientX, lastTime: e.timeStamp });
});
addEventListener('pointerup', (e) => {
  if (!grip || e.pointerId !== grip.id) return;
  if (!grip.turn) return void (grip = null);
  const forward = grip.turn.to > grip.turn.from ? -grip.speed : grip.speed;
  letGo(forward > 0.35 || (forward > -0.35 && progressAt(e) > 0.36));
});
addEventListener('pointercancel', () => {
  if (!grip) return;
  if (grip.turn) letGo(false);
  grip = null;
});
stage.addEventListener('dragstart', (e) => e.preventDefault());
// The click that comes after a drag is not a click.
document.addEventListener(
  'click',
  (e) => {
    if (!justDragged || e.detail === 0) return; // 0: from the keyboard
    justDragged = false;
    e.stopImmediatePropagation();
    e.preventDefault();
  },
  true,
);

// The other layout counts pages instead of spreads: stay at the page of the address.
onePage.addEventListener('change', () => {
  clearTurn();
  grip = null;
  stopFilm();
  placeHalves();
  show(placeOf(location.hash));
  loadPictures();
});

/* ---- Small prints that change the big one ---- */

document.addEventListener('click', async (e) => {
  const button = e.target.closest('.row button');
  if (!button || button.getAttribute('aria-pressed') === 'true') return;
  const row = button.closest('.row');
  row.querySelectorAll('button').forEach((b) => b.setAttribute('aria-pressed', String(b === button)));
  const big = row.parentElement.querySelector('img[data-main]');
  await warm(isNight() ? button.dataset.night : button.dataset.day);
  if (button.getAttribute('aria-pressed') !== 'true') return;
  // The old picture lies on top for a moment and fades, so the light changes and nothing blinks.
  if (!calm.matches) {
    const old = big.cloneNode();
    ['data-main', 'data-day', 'data-night'].forEach((name) => old.removeAttribute(name));
    old.alt = '';
    old.className = 'old';
    big.after(old);
    old.animate({ opacity: [1, 0] }, { duration: 420, easing: 'ease-out' }).finished.finally(() => old.remove());
  }
  Object.assign(big.dataset, { day: button.dataset.day, night: button.dataset.night });
  big.alt = button.dataset.alt;
  row.parentElement.querySelector('[data-caption]').textContent = button.dataset.name;
  const box = big.closest('.film');
  if (box) {
    stopFilm();
    box.dataset.film = button.dataset.film;
  }
  await setPicture(big);
  wakeFilm();
});

/* ---- Things on the desk ---- */

// Plays the small move of a thing once, and its sound if it has one.
function touch(selector, className, sound) {
  const thing = document.querySelector('.thing' + selector);
  thing.addEventListener('click', () => {
    if (!calm.matches) thing.classList.add(className);
    if (sound) playSound(sound);
  });
  thing.addEventListener(
    'animationend',
    (e) => (e.target.tagName !== 'I' || !e.target.nextElementSibling) && thing.classList.remove(className),
  );
}
touch('.tram', 'rolls', 'tram');
touch('.latte', 'steams');

// The puzzle cube opens large, and can be solved. Its code and its look come with the first click, not before.
const cube = document.querySelector('.cube');
cube.addEventListener('click', async (e) => {
  cube.ariaBusy = 'true';
  try {
    const { openCube } = await import('./cube.js');
    await openCube(cube, { withKeys: e.detail === 0 });
  } finally {
    cube.ariaBusy = null;
  }
});

/* ---- The speaker is the sound switch. It starts off, and the choice is not saved: a page that makes a sound by itself is rude ---- */

const speaker = document.querySelector('.speaker');
const isLoud = () => speaker.getAttribute('aria-checked') === 'true';

// Each sound comes out of the speaker: notes float up.
function playSound(name) {
  if (!isLoud()) return;
  play(name);
  if (!calm.matches) speaker.classList.add('beats');
}
speaker.addEventListener(
  'animationend',
  (e) => e.target.matches('.notes svg:last-child') && speaker.classList.remove('beats'),
);
speaker.addEventListener('click', () => {
  speaker.setAttribute('aria-checked', String(setSound(!isLoud())));
  playSound('hello');
});

/* ---- The first look: the album lies closed in the middle of the desk, and opens by itself, once a visit ----
   The page is on Hello from the start, so the keyboard and a screen reader have it at once. What moves is a
   copy on top. A click, a key or a scroll ends it. */

// Milliseconds: a calm moment, then the cover, a moment for the greeting, then its page.
const OPENING = onePage.matches
  ? [
      { delay: 750, duration: 1000 },
      { delay: 2150, duration: 850 },
    ]
  : [
      { delay: 750, duration: 1300 },
      { delay: 2300, duration: 950 },
    ];

function wasOpened() {
  try {
    const seen = sessionStorage.getItem('album-opened');
    sessionStorage.setItem('album-opened', 'yes');
    return seen !== null;
  } catch {
    return true;
  }
}

function prepareOpening() {
  root.dataset.turning = root.dataset.opening = 'yes';
  const turn = onePage.matches ? turnPages : turnSpreads;
  running = { ...turn(0, here, OPENING), end: here };
  running.list.forEach((a) => a.pause());
  return running;
}

async function playOpening(mine) {
  if (running !== mine) return;
  mine.list.forEach((a) => a.play());
  await Promise.all(mine.list.map((a) => a.finished)).catch(() => {});
  if (running === mine) finish();
}

// The first click, key or scroll only ends the opening, but a link still does its work, and Tab still moves on.
// The book jumps to its place then, so the click lands beside a link that was pressed: that link still gets it.
let endingPress = null; // { link }: the press that ended the opening, until its click
function endOpening(e) {
  if (['pointerdown', 'keydown'].includes(e.type)) endingPress = null;
  if (!root.dataset.opening) return;
  finish();
  if (e.type === 'pointerdown' && e.button === 0) endingPress = { link: e.target.closest('a, button') };
  if (e.type === 'keydown' && e.key !== 'Tab') {
    e.preventDefault();
    e.stopImmediatePropagation();
  }
}
['pointerdown', 'keydown', 'wheel', 'touchmove'].forEach((type) =>
  addEventListener(type, endOpening, { capture: true, passive: type !== 'keydown' }),
);
addEventListener('pointercancel', () => (endingPress = null));
addEventListener(
  'click',
  (e) => {
    if (!endingPress) return;
    const { link } = endingPress;
    endingPress = null;
    if (link?.contains(e.target)) return;
    e.stopImmediatePropagation();
    link?.click();
  },
  true,
);

// Without data-loading this script came too late: Hello shows already (index.html).
const opensItself = 'loading' in root.dataset && !location.hash && !calm.matches && !wasOpened();
show(placeOf(location.hash));
history.replaceState({ place: here, one: onePage.matches }, '');
const opening = opensItself && prepareOpening();
setTheme(root.dataset.theme);

// The first look waits for all that it shows, so nothing pops in later. The rest of the book loads after it.
// On a very slow line it shows what is there, and the album is open at once: a cover without its cloth would look broken.
const LONGEST_WAIT = 4000; // ms since the visit began
const spread = spreadOf(here);
const covers = [...(opening || spread === 0 ? frontCover() : []), ...(spread === LAST ? backCover() : [])];
const sides = tabSides().filter((side) => side !== '-left' || document.querySelector('.tabs .is-left'));
const firstLook = [
  document.fonts.ready,
  loadDesk(),
  ...picturesOf(spread).map(setPicture),
  ...backgroundsOf(isNight(), covers, sides).map(warm),
  ...[...spreads[spread].querySelectorAll('img:not([data-day])')].map((img) => img.decode().catch(() => {})),
];
Promise.race([
  Promise.all(firstLook).then(() => true),
  new Promise((r) => setTimeout(() => r(false), LONGEST_WAIT - performance.now())),
]).then((isReady) => {
  delete root.dataset.loading;
  if (opening && !isReady && running === opening) finish();
  if (opening && isReady) requestAnimationFrame(() => playOpening(opening));
  wakeFilm();
});
delete root.dataset.noScript; // the last line: until here index.html takes an error as a page without its script
