// The layers of one app as a stack that stands up. Closed, the app faces you in the middle and its layers lie behind it.
// Open, it stands at the front right and the layers stand apart behind it. css/drawing.css says where each one stands.
// On a phone they stand below each other, app first.
import { openCode } from './code-box.js';
import { make, prefersCalm } from './make.js';
import { circle, cutLine, line, paint, readCorners, toPoint } from './shapes.js';

export const PHONE = matchMedia('(max-width: 999px)');
// The bar of the action covers this much at the top of a phone, in pixels.
const BAR = 150;
// How far left of the layers the way of an action runs on a phone, in pixels.
const BESIDE = 8;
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
    { style: `--index:${index}` },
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

function makeToggle({ id, name }) {
  const icon = make(
    'svg',
    { viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    make('path', { d: 'M5 12h14' }),
    make('path', { class: 'plus', d: 'M12 5v14' }),
  );
  return make(
    'button',
    {
      class: 'button toggle',
      type: 'button',
      'aria-label': `Layers of ${name}`,
      'aria-expanded': 'false',
      'aria-controls': `layers-${id}`,
    },
    'Layers',
    icon,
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
    const atLeft = (place) => ({
      ...place,
      x: -(panes[place.plane].offsetLeft + BESIDE) / panes[place.plane].offsetWidth,
    });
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

// From the lower left corner of each layer straight down to its text.
function drawLeaders(corners, texts, origin) {
  return corners.flatMap(([, , , corner], index) => {
    const end = texts[index].getBoundingClientRect().top - origin.top + 8;
    return [line('leader', [corner, [corner[0], end]]), circle('dot', corner, 3)];
  });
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

// onClose runs when the visitor closes the drawing.
export function makeDrawing(project, onClose) {
  const layers = project.layers.map((layer, index) => makeLayer(project, layer, index));
  const panes = layers.map((layer) => layer.firstChild);
  const texts = layers.map((layer) => layer.lastChild);
  const toggle = makeToggle(project);
  layers[0].append(toggle);
  const under = make('svg', { class: 'lines', 'aria-hidden': 'true' });
  const over = make('svg', { class: 'lines over', 'aria-hidden': 'true' });
  const ratio = project.screen.width / project.screen.height;
  // data-state: "waiting" until it came into view, then "open" or "closed".
  const element = make(
    'div',
    { class: 'drawing', 'data-state': 'waiting', style: `--ratio:${ratio};--gaps:${layers.length - 1}` },
    under,
    make('ol', { class: 'layers-across', id: `layers-${project.id}` }, ...layers),
    over,
  );
  let getTrace = () => null;
  let latestMove = 0;

  const isOpen = () => element.dataset.state === 'open';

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

  // Opens or closes, and is done when all layers stand still. The lines stay on the layers while they move.
  async function moveTo(state) {
    latestMove += 1;
    const move = latestMove;
    element.dataset.state = state;
    element.setAttribute('data-moving', '');
    toggle.setAttribute('aria-expanded', isOpen());
    const moving = element.getAnimations({ subtree: true }).filter((animation) => animation instanceof CSSTransition);
    const follow = () => {
      if (move !== latestMove || !element.hasAttribute('data-moving')) return;
      draw();
      requestAnimationFrame(follow);
    };
    follow();
    await Promise.allSettled(moving.map(({ finished }) => finished));
    if (move !== latestMove) return;
    element.removeAttribute('data-moving');
    draw();
  }

  let opening = null;
  // Gives true when it stands open, and false when the visitor closed it on the way.
  async function open() {
    if (!isOpen()) opening = moveTo('open');
    await opening;
    return isOpen();
  }

  toggle.addEventListener('click', () => {
    if (!isOpen()) return open();
    onClose();
    moveTo('closed');
  });

  return {
    element,
    panes,
    draw,
    open,
    isWaiting: () => element.dataset.state === 'waiting',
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
