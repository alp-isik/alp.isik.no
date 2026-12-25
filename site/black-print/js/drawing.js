// The layers of one app as a stack that stands up. The app starts in the middle and faces you. When it comes into view
// it slides to the front right, and its layers stay behind it. On a phone they stand below each other, app first.
import { openCode } from './code-box.js';
import { make, prefersCalm } from './make.js';
import { circle, cutLine, line, paint, readCorners, toPoint } from './shapes.js';

const PHONE = matchMedia('(max-width: 999px)');
// The bar of the action covers this much at the top of a phone, in pixels.
const BAR = 150;
// How far the stack is turned and how far you look down on it, in degrees. A drag or the arrow keys turn it.
const TURN = { start: 36, least: 14, most: 62, step: 4, perPixel: 0.12 };
const TILT = 7;
// The room above, below and next to the drawing, in pixels.
const MARGIN = 28;
// How far a layer stands to the side of the next one: a part of its own width, and at least a part of the paper.
const APART = { width: 0.8, stage: 0.42 };
// How far each layer looks out behind the one before it, in pixels.
const PEEK = 6;

function makeScreen({ film, picture, pictureText }) {
  const video = make('video', {
    src: film,
    poster: picture,
    'aria-label': pictureText,
    loop: true,
    playsinline: true,
    preload: 'none',
  });
  video.muted = true; // the attribute only counts in a page that comes with it
  return make('div', { class: 'pane screen' }, video);
}

function makePart(project, name, code) {
  if (name !== code?.part) return make('div', { class: 'part', 'data-name': name }, name);
  const button = make(
    'button',
    { class: 'part has-code', type: 'button', 'data-name': name, 'aria-haspopup': 'dialog' },
    `${name} `,
    make('small', {}, 'see the code'),
  );
  button.addEventListener('click', () => openCode(project, code));
  return button;
}

function makePane(project, layer, index) {
  const pane =
    index === 0
      ? makeScreen(project)
      : make(
          'div',
          { class: 'pane', 'data-draw': layer.draw },
          ...layer.parts.map((name) => makePart(project, name, layer.code)),
        );
  for (const [left, top] of [
    [0, 0],
    [100, 0],
    [100, 100],
    [0, 100],
  ]) {
    pane.append(make('i', { class: 'corner', style: `left:${left}%;top:${top}%` }));
  }
  return pane;
}

function makeLayer(project, layer, index) {
  return make(
    'li',
    // The screen stands in front and at the right, the data behind it and at the left.
    { style: `z-index:${project.layers.length - index};--column:${project.layers.length - index}` },
    makePane(project, layer, index),
    make(
      'div',
      { class: 'layer-text' },
      make('h4', {}, layer.name),
      make('p', {}, layer.text),
      make('p', { class: 'tools' }, layer.tools.join(', ')),
    ),
  );
}

// Where a step stands: on the screen, or at the edge of a part where the light comes in, so it does not cover the word.
function findPlace(panes, { layer, part, at }) {
  const plane = layer - 1;
  if (at) return { plane, x: at[0], y: at[1] };
  const pane = panes[plane];
  const box = [...pane.querySelectorAll('.part')].find(({ dataset }) => dataset.name === part);
  const edge = PHONE.matches ? box.offsetLeft : box.offsetLeft + box.offsetWidth;
  return {
    plane,
    x: edge / pane.offsetWidth,
    y: (box.offsetTop + box.offsetHeight / 2) / pane.offsetHeight,
  };
}

// Standing up the way goes straight through to the next layer, and then along it. On a phone it goes down at the left
// of all layers, also of a screen that is not so wide.
function findWay(panes, from, to) {
  if (PHONE.matches) {
    const atLeft = (place) => ({ ...place, x: -panes[place.plane].offsetLeft / panes[place.plane].offsetWidth });
    return [from, atLeft(from), atLeft(to), to];
  }
  const through = { ...from, plane: to.plane };
  return [from, through, { ...through, x: to.x }, to];
}

// The lines on which the layers slide out, from each corner to the same corner of the next layer.
function drawAssembly(corners) {
  return corners
    .slice(1)
    .flatMap((pane, index) => pane.map((point, corner) => line('assembly', [corners[index][corner], point])));
}

// From the lower left corner of each layer to its text.
function drawLeaders(corners, texts, origin) {
  return corners.flatMap(([, , , corner], index) => {
    const { left, top } = texts[index].getBoundingClientRect();
    const [x, y] = [left - origin.left + 1, top - origin.top + 8];
    return [line('leader', [corner, [x, y - 34], [x, y]]), circle('dot', corner, 3)];
  });
}

// Without perspective: how far one step goes on the paper, to the side and up or down. `along` goes along a layer, and
// `front` from one layer to the one in front of it.
function getView(turn) {
  const [angle, tilt] = [turn, TILT].map((degrees) => (degrees * Math.PI) / 180);
  return {
    along: { side: Math.cos(angle), up: Math.sin(angle) * Math.sin(tilt) },
    front: { side: Math.sin(angle), down: Math.cos(angle) * Math.sin(tilt) },
  };
}

// The largest layers that fit on the paper, and how far they stand apart. Both need the same room, so it takes some rounds.
function fitLayers({ along, front }, { room, stage, ratio, gaps }) {
  let height = stage / 2;
  let apart = 0;
  for (let round = 0; round < 12; round += 1) {
    const width = height * ratio * along.side;
    const wanted = Math.max(width * APART.width, stage * APART.stage);
    apart = Math.min(wanted, (room - MARGIN * 2 - width) / gaps) / front.side;
    const tallest = (stage - MARGIN * 2 - gaps * apart * front.down) / (1 + ratio * along.up);
    height = (height + tallest) / 2;
  }
  return { height, width: height * ratio, apart };
}

function drawTrace(corners, panes, { steps, share }) {
  const places = steps.map((step) => findPlace(panes, step));
  const ways = places.map((place, index) =>
    findWay(panes, places[Math.max(0, index - 1)], place).map((bend) => toPoint(corners, bend)),
  );
  const last = cutLine(ways.pop(), share);
  return {
    way: line('trace', [...ways.flat(), ...last]),
    light: [circle('light-glow', last.at(-1), 11), circle('light', last.at(-1), 5)],
  };
}

export function makeDrawing(project) {
  const layers = project.layers.map((layer, index) => makeLayer(project, layer, index));
  const panes = layers.map((layer) => layer.firstChild);
  const texts = layers.map((layer) => layer.lastChild);
  const under = make('svg', { class: 'lines', 'aria-hidden': 'true' });
  const over = make('svg', { class: 'lines over', 'aria-hidden': 'true' });
  const ratio = project.screen.width / project.screen.height;
  const element = make(
    'div',
    {
      class: 'drawing',
      style: `--ratio:${ratio};--count:${layers.length}`,
      tabindex: 0,
      role: 'group',
      'aria-label': `Drawing of ${project.name}. The left and right arrow keys turn it.`,
    },
    under,
    make('ol', { class: 'layers-across' }, ...layers),
    over,
  );
  let getTrace = () => null;
  let turn = TURN.start;

  function draw() {
    const origin = under.getBoundingClientRect();
    const corners = panes.map((pane) => readCorners(pane, origin));
    const steps = getTrace();
    const trace = steps && drawTrace(corners, panes, steps);
    const stands = !PHONE.matches;
    paint(
      under,
      stands ? [...drawAssembly(corners), ...drawLeaders(corners, texts, origin)] : trace ? [trace.way] : [],
    );
    paint(over, [...(stands && trace ? [trace.way] : []), ...(trace ? trace.light : [])]);
  }

  // Where each layer stands: closed, in the middle and facing you, and open, turned and behind the one before it.
  function place() {
    if (PHONE.matches) return;
    const room = element.offsetWidth;
    const stage = parseFloat(getComputedStyle(element.querySelector('ol')).gridTemplateRows);
    const { along, front } = getView(turn);
    const gaps = panes.length - 1;
    const { height, width, apart } = fitLayers({ along, front }, { room, stage, ratio, gaps });
    const right = (room + gaps * apart * front.side - width * along.side) / 2;
    const bottom = MARGIN + width * along.up + gaps * apart * front.down;
    // The part of a layer that the one in front of it leaves in view
    const strip = Math.min(width, (apart * front.side) / along.side);
    const zoom = Math.min((stage - MARGIN * 3) / height, (room * 0.6) / width);
    for (const [name, value] of Object.entries({ w: width, h: height, strip })) {
      element.style.setProperty(`--${name}`, value);
    }
    panes.forEach((pane, index) => {
      const peek = PEEK * index;
      const flat = [(room - width * zoom) / 2 - peek, (stage - height * zoom) / 2 - peek];
      const turned = [right - index * apart * front.side, bottom - index * apart * front.down];
      pane.style.setProperty('--closed', `matrix(${zoom}, 0, 0, ${zoom}, ${flat})`);
      pane.style.setProperty('--open', `matrix(${along.side}, ${-along.up}, 0, 1, ${turned})`);
    });
  }

  async function open() {
    if (element.hasAttribute('data-apart')) return;
    element.setAttribute('data-apart', '');
    await Promise.allSettled(panes.flatMap((pane) => pane.getAnimations()).map(({ finished }) => finished));
    draw();
    element.setAttribute('data-lines', '');
  }
  function turnTo(wanted) {
    if (PHONE.matches || !element.hasAttribute('data-lines')) return;
    turn = Math.min(TURN.most, Math.max(TURN.least, wanted));
    place();
    draw();
  }

  function listenToTurns() {
    const list = element.querySelector('ol');
    let from = null;
    list.addEventListener('pointerdown', (event) => {
      if (event.button !== 0 || event.pointerType !== 'mouse' || event.target.closest('.has-code, .layer-text')) return;
      from = { x: event.clientX, turn };
      list.setPointerCapture(event.pointerId);
    });
    list.addEventListener('pointermove', ({ clientX }) => {
      if (from) turnTo(from.turn - (clientX - from.x) * TURN.perPixel);
    });
    for (const end of ['pointerup', 'pointercancel']) list.addEventListener(end, () => (from = null));
    element.addEventListener('keydown', ({ key, target }) => {
      const way = { ArrowLeft: 1, ArrowRight: -1 }[key];
      if (way && target === element) turnTo(turn + way * TURN.step);
    });
  }
  listenToTurns();

  // The keyboard can come to a part before the layers are in view.
  element.addEventListener('focusin', open);

  return {
    element,
    panes,
    draw,
    place,
    open,
    follow: (read) => (getTrace = read),
    // One layer in the light, the others step back. null: all are the same.
    light(lit) {
      element.toggleAttribute('data-lit', lit !== null);
      layers.forEach((layer, index) => layer.classList.toggle('is-lit', index === lit));
    },
    // Brings a layer into view when it is not.
    show(index) {
      const { top, bottom } = panes[index].getBoundingClientRect();
      const isInView = top >= (PHONE.matches ? BAR : 0) && bottom <= innerHeight;
      if (!isInView) panes[index].scrollIntoView({ block: 'center', behavior: prefersCalm() ? 'auto' : 'smooth' });
    },
  };
}
