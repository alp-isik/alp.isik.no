// The puzzle cube, taken up from the desk: it opens large over the page, and a visitor turns it and can solve it.
// This file has the window, the hands and the keys. The pieces are in cube-state.js, the drawing is in cube-draw.js, and cube-desk.js puts it back on the desk.
import { LETTERS, atFirst, frontAt, isSolved, newMix, solved, turn, turnOf } from './cube-state.js';
import { ON_DESK, layDown, matrixOf } from './cube-desk.js';
import { edgesOf, makePainter, onScreen, pointAt } from './cube-draw.js';
import { play } from './sound.js';

const TURN = 190; // one turn, in ms
const MIX_TURN = 55;
const UP = 460; // from the desk to the hand
const DOWN = 300;
const LONGEST_LAY = 600; // the desk never waits longer for its new picture
const SPIN = 2600; // the slow turn of a solved cube
const DRAG = 6; // fewer pixels than this is a click
const STEP = 30; // degrees for an arrow key
const HIGHEST = 80; // it never lies on its head

const IN_HAND = { yaw: -32, pitch: -26 };
const HINTS = {
  hand: 'Drag a tile to turn a layer. Drag beside the cube to look around it.',
  keys: `Arrows look around. ${[...LETTERS].join('\u00a0')} turn a layer, Shift the other way.`,
  none: 'This browser cannot draw the cube.',
};

const root = document.documentElement;
const calm = matchMedia('(prefers-reduced-motion: reduce)');

// The cube stays as the visitor left it, until the page goes.
let pieces = atFirst();
let isMixed = true; // a cube that nobody mixed does not count as solved
let turning = null; // the layer that is on its way: { axis, layer, angle }
let turnMove = null;
let turns = []; // what still comes while it mixes
let look = IN_HAND;
let lookGoal = null; // where it goes to by itself
let lookMove = null;
let grip = null; // the pointer that holds the cube
let wasDragged = false;
let isClosing = false;

/* ---- The window ---- */

const box = document.createElement('dialog');
box.className = 'cube-box';
box.ariaLabel = 'Puzzle cube';
box.innerHTML = `
  <canvas tabindex="0" autofocus role="application" aria-label="The cube" aria-describedby="cube-line"></canvas>
  <div class="cube-bar">
    <p id="cube-line"></p>
    <p class="hidden" role="status"></p>
    <div class="cube-buttons">
      <button class="slip" type="button" data-do="mix">Mix</button>
      <button class="slip" type="button" data-do="reset">Reset</button>
    </div>
  </div>
  <button class="cube-close" type="button" data-do="close" aria-label="Close">
    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 5l14 14M19 5 5 19" /></svg>
  </button>`;
const canvas = box.querySelector('canvas');
const line = box.querySelector('#cube-line');
const news = box.querySelector('[role=status]');

/* ---- Drawing: at most once a frame, and only when something changed ---- */

let paint = null;
let isWaiting = false;
function draw() {
  if (isWaiting) return;
  isWaiting = true;
  requestAnimationFrame(() => {
    isWaiting = false;
    if (!box.open) return;
    const side = Math.round(canvas.clientWidth * Math.min(2, devicePixelRatio));
    paint?.({ pieces, turning, look: matrixOf(look), light: root.dataset.theme, side });
  });
}

const soft = (t) => 1 - (1 - t) ** 3;
const slow = (t) => 0.5 - Math.cos(Math.PI * t) / 2;

// Calls step(0 to 1) in each frame, and done at the end. With reduced motion it is at its end at once.
function glide(time, step, done = () => {}) {
  const start = performance.now();
  let isOver = false;
  const stop = () => (isOver = true);
  const finish = () => {
    if (isOver) return;
    isOver = true;
    step(1);
    draw();
    done();
  };
  const frame = (now) => {
    if (isOver) return;
    const part = (now - start) / time;
    if (part >= 1) return finish();
    step(Math.max(0, part));
    draw();
    requestAnimationFrame(frame);
  };
  if (calm.matches) finish();
  else requestAnimationFrame(frame);
  return { stop, finish };
}

function lookTo(goal, time, ease) {
  lookMove?.stop();
  const from = look;
  lookGoal = goal;
  lookMove = glide(
    time,
    (t) => {
      const k = ease(t);
      look = { yaw: from.yaw + (goal.yaw - from.yaw) * k, pitch: from.pitch + (goal.pitch - from.pitch) * k };
    },
    () => (lookGoal = null),
  );
}

/* ---- Turning a layer ---- */

function turnLayer({ axis, layer, quarters }, { from = 0, time = TURN } = {}) {
  const end = quarters * 90;
  turning = { axis, layer, angle: from };
  turnMove = glide(
    time,
    (t) => (turning.angle = from + (end - from) * soft(t)),
    () => {
      pieces = turn(pieces, { axis, layer, quarters });
      turning = null;
      if (turns.length) turnLayer(turns.shift(), { time: MIX_TURN });
      else if (isMixed && isSolved(pieces)) celebrate();
    },
  );
}

// What still moves goes to its end at once, so a fast hand never waits.
function settle() {
  if (grip?.layer) letGo(0);
  grip = null;
  while (turning) turnMove.finish();
  if (lookGoal) lookMove.finish();
  else lookMove?.stop(); // the slow turn of a solved cube stays where the hand caught it
}

function mix() {
  settle();
  play('switch');
  turns = newMix();
  isMixed = true;
  turnLayer(turns.shift(), { time: MIX_TURN });
  news.textContent = 'The cube is mixed.';
}

function reset() {
  settle();
  pieces = solved();
  isMixed = false;
  draw();
  news.textContent = 'Each side has one color.';
}

function celebrate() {
  isMixed = false;
  line.textContent = news.textContent = 'You solved it.';
  lookTo({ yaw: look.yaw + 360, pitch: look.pitch }, SPIN, slow);
  lookGoal = null; // an arrow goes on from where the cube is now
}

function showHint(name) {
  line.textContent = HINTS[paint ? name : 'none'];
  news.textContent = '';
}

/* ---- Hands: a drag on a tile turns its layer, a drag beside the cube looks around it ---- */

const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];

// The layer that goes with the finger: a tile can go two ways on its face, and the one closest to the drag wins.
// `perPixel` says how many degrees it turns for each pixel that the finger moves that way.
function pickLayer({ point, face }, dx, dy) {
  const m = matrixOf(look);
  const [x, y] = onScreen(canvas.clientWidth, m, point);
  const ways = [0, 1, 2]
    .filter((axis) => !face[axis])
    .map((axis) => {
      const way = [0, 1, 2].map((i) => Number(i === axis));
      const [x2, y2] = onScreen(
        canvas.clientWidth,
        m,
        point.map((v, i) => v + way[i] * 0.1),
      );
      const [sx, sy] = [(x2 - x) * 10, (y2 - y) * 10]; // pixels on the screen for the width of one piece
      return { way, sx, sy, fit: Math.abs(dx * sx + dy * sy) / Math.hypot(sx, sy) };
    });
  const { way, sx, sy } = ways[0].fit > ways[1].fit ? ways[0] : ways[1];
  const around = cross(face, way);
  const axis = around.findIndex(Boolean);
  const degrees = (around[axis] * 180) / Math.PI / 1.5 / (sx * sx + sy * sy); // the face is 1.5 from the middle
  return {
    axis,
    layer: Math.max(-1, Math.min(1, Math.round(point[axis]))),
    perPixel: [sx * degrees, sy * degrees],
  };
}

// It snaps to the nearest quarter. A quick flick (speed, in degrees for each ms) carries it on.
function letGo(speed) {
  const { axis, layer } = grip.layer;
  const { angle } = turning;
  const quarters = Math.round((angle + Math.max(-60, Math.min(60, speed * 120))) / 90);
  grip = null;
  if (quarters % 4) play('switch');
  turnLayer({ axis, layer, quarters }, { from: angle });
}

box.addEventListener('pointerdown', (e) => {
  if (!e.isPrimary || e.button > 0 || grip || isClosing || e.target.closest('button, .cube-bar')) return;
  settle();
  flight?.finish();
  showHint('hand');
  wasDragged = false;
  box.setPointerCapture(e.pointerId);
  grip = {
    id: e.pointerId,
    x: e.clientX,
    y: e.clientY,
    look,
    hit: pointAt(canvas, matrixOf(look), e.clientX, e.clientY),
    layer: null,
    speed: 0,
    lastTime: e.timeStamp,
  };
});
box.addEventListener('pointermove', (e) => {
  if (!grip || e.pointerId !== grip.id) return;
  const [dx, dy] = [e.clientX - grip.x, e.clientY - grip.y];
  if (!wasDragged && Math.hypot(dx, dy) < DRAG) return;
  wasDragged = true;
  if (!grip.hit) {
    const pitch = Math.max(-HIGHEST, Math.min(HIGHEST, grip.look.pitch - dy * 0.4));
    look = { yaw: grip.look.yaw + dx * 0.4, pitch };
    return draw();
  }
  if (!grip.layer) {
    grip.layer = pickLayer(grip.hit, dx, dy);
    turning = { ...grip.layer, angle: 0 };
  }
  const [px, py] = grip.layer.perPixel;
  const angle = dx * px + dy * py;
  grip.speed = (angle - turning.angle) / Math.max(1, e.timeStamp - grip.lastTime);
  grip.lastTime = e.timeStamp;
  turning.angle = angle;
  draw();
});
function release(e) {
  if (!grip || e.pointerId !== grip.id) return;
  const hasRested = e.type === 'pointercancel' || e.timeStamp - grip.lastTime > 80;
  if (grip.layer) letGo(hasRested ? 0 : grip.speed);
  grip = null;
}
box.addEventListener('pointerup', release);
box.addEventListener('pointercancel', release);

/* ---- Clicks and keys ---- */

const ACTIONS = { mix, reset, close: shut };
box.addEventListener('click', (e) => {
  if (isClosing) return;
  const pressed = e.target.closest('button');
  if (pressed) {
    if (pressed.dataset.do !== 'close') showHint(e.detail ? 'hand' : 'keys');
    return ACTIONS[pressed.dataset.do]();
  }
  // A click beside the cube puts it back. The second half of a double click on the desk does not count.
  if (wasDragged || e.detail > 1 || e.target.closest('.cube-bar')) return;
  if (!pointAt(canvas, matrixOf(look), e.clientX, e.clientY)) shut();
});

const ARROWS = { ArrowLeft: [-STEP, 0], ArrowRight: [STEP, 0], ArrowUp: [0, STEP], ArrowDown: [0, -STEP] };
document.addEventListener('keydown', (e) => {
  if (!box.open || isClosing || e.altKey || e.ctrlKey || e.metaKey) return;
  const letter = e.key.toUpperCase();
  if (e.key in ARROWS) {
    e.preventDefault();
    showHint('keys');
    const { yaw, pitch } = lookGoal ?? look;
    const [right, up] = ARROWS[e.key];
    lookTo({ yaw: yaw + right, pitch: Math.max(-HIGHEST, Math.min(HIGHEST, pitch + up)) }, TURN, soft);
  } else if (letter.length === 1 && LETTERS.includes(letter) && !e.repeat) {
    settle();
    showHint('keys');
    play('switch');
    turnLayer(turnOf(letter + (e.shiftKey ? "'" : ''), frontAt(look.yaw)));
  }
});

/* ---- Up from the desk, and back ---- */

let button = null; // the cube on the desk
let isLaid = false; // the desk shows it as it is in the hand
let laying = null; // on its way there
let flight = null;

// Moves the canvas between the desk (0) and its own place (1).
function fly(time, placeAt, done) {
  const land = () => {
    flight = null;
    canvas.style.transform = '';
    done?.();
  };
  canvas.style.transform = '';
  const desk = button.getBoundingClientRect();
  // An upright tablet shows no cube on the desk: it fades where it is.
  if (!desk.width) {
    flight = glide(time, (t) => (canvas.style.opacity = placeAt(t)), land);
    return;
  }
  const { left, top, width } = canvas.getBoundingClientRect();
  const edges = edgesOf(width, matrixOf(ON_DESK));
  const small = desk.width / (edges.right - edges.left);
  const x = desk.left - edges.left * small - left - width / 2;
  const y = desk.top - edges.top * small - top - width / 2;
  flight = glide(
    time,
    (t) => {
      const k = placeAt(t);
      canvas.style.transform = `translate(${x * (1 - k)}px, ${y * (1 - k)}px) scale(${small + (1 - small) * k})`;
      if (!isClosing) return;
      // Right above the desk its picture takes over.
      button.classList.toggle('is-away', k > 0.08 || !isLaid);
      canvas.style.opacity = Math.min(1, k / 0.08);
    },
    land,
  );
}

function shut() {
  if (isClosing) return;
  leaveStep();
  settle();
  flight?.finish();
  isClosing = true;
  isLaid = false;
  // Without its picture (no network) or a graphics card, the desk keeps the cube it had. On a slow network it shows that one until the new one is there.
  laying = Promise.race([layDown(button, pieces), new Promise((done) => setTimeout(done, LONGEST_LAY))])
    .catch(() => {})
    .then(() => (isLaid = true));
  box.classList.remove('is-up');
  lookTo({ ...ON_DESK, yaw: ON_DESK.yaw + Math.round((look.yaw - ON_DESK.yaw) / 360) * 360 }, DOWN, soft);
  fly(
    DOWN,
    (t) => 1 - soft(t),
    () => box.close(),
  );
}
box.addEventListener('cancel', (e) => {
  e.preventDefault();
  shut();
});
box.addEventListener('close', () => {
  leaveStep(); // Forward was pressed while it flew back
  settle();
  // A second Escape shuts the window at once, also in the middle of the flight.
  flight?.stop();
  flight = null;
  isClosing = false;
  canvas.style.transform = canvas.style.opacity = '';
  box.classList.remove('is-up');
  laying.then(() => box.open || button.classList.remove('is-away'));
  focusDesk();
  leaving?.then(focusDesk); // that step gives the focus to the page of the address
});
// An upright tablet shows no cube on the desk: the open page gets the focus.
function focusDesk() {
  if (box.open) return;
  const place = button.checkVisibility() ? button : document.querySelector('.spread.is-open');
  place.focus({ preventScroll: true });
}

/* ---- The open cube is a step in the history of the browser, so Back closes it and Forward opens it again ---- */

let leaving = null; // on the way back to the step of the page
function leaveStep() {
  if (!history.state?.cube || leaving) return;
  leaving = new Promise((done) => {
    addEventListener('popstate', () => setTimeout(done), { once: true }); // the browser moves the focus right after it
    setTimeout(done, 500); // when another step came in between
  }).then(() => (leaving = null));
  history.back();
}
addEventListener('popstate', (e) => {
  if (e.state?.cube) openCube(button, { withKeys: false });
  else if (box.open) shut();
});

let style = null;
function loadStyle() {
  const link = Object.assign(document.createElement('link'), { rel: 'stylesheet', href: 'css/cube.css' });
  document.head.append(link);
  return new Promise((done, fail) => {
    link.onload = done;
    link.onerror = () => {
      link.remove();
      style = null; // the next click tries again
      fail(new Error('cube.css did not load'));
    };
  });
}

function setPainter(painter) {
  paint = painter;
  box.classList.toggle('is-blank', !paint);
  showHint('hand');
  draw();
}

function setUp() {
  document.body.append(box);
  setPainter(makePainter(canvas));
  // The graphics card can lose everything, for example when a computer sleeps.
  canvas.addEventListener('webglcontextlost', (e) => {
    e.preventDefault(); // without this it never comes back
    setPainter(null);
  });
  canvas.addEventListener('webglcontextrestored', () => setPainter(makePainter(canvas)));
  new ResizeObserver(draw).observe(canvas);
  new MutationObserver(draw).observe(root, { attributeFilter: ['data-theme'] });
}

export async function openCube(from, { withKeys }) {
  button = from;
  style ??= loadStyle();
  await style;
  await leaving;
  if (box.open) return;
  if (!box.isConnected) setUp();
  showHint(withKeys ? 'keys' : 'hand');
  look = ON_DESK;
  if (!history.state?.cube) history.pushState({ ...history.state, cube: true }, '');
  box.showModal();
  button.classList.add('is-away');
  lookTo(IN_HAND, UP, soft);
  fly(UP, soft);
  box.classList.add('is-up');
}
