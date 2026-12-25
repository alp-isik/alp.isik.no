// The layers of one app as a stack that comes apart. One number, --open, says how far: at 0 the app faces you in the middle
// and its layers lie behind it, at 1 it stands at the front right and the layers stand apart behind it. In between they
// come out one after the other. css/drawing.css makes the place of each layer from it. The visitor drags it on a ruler
// with a dent for each layer, and it always comes to rest in one. On a phone the layers stand below each other, app first, and a button opens and closes them.
import { openCode } from './code-box.js';
import { findFile, make, prefersCalm } from './make.js';
import { circle, cutLine, line, paint, readCorners, toPoint } from './shapes.js';

export const PHONE = matchMedia('(max-width: 999px)');
// The bar of the action covers this much at the top of a phone, in pixels.
const BAR = 150;
// How far left of the layers the way of an action runs on a phone, in pixels.
const BESIDE = 8;
// The corners of a layer are inside its border, this much from its edge.
const BORDER = 1;
// The places of the corners in the list of a layer.
const [UPPER_RIGHT, LOWER_RIGHT, LOWER_LEFT] = [1, 2, 3];
// How wide the handle of the slider is, in pixels: --handle in css/drawing.css.
const HANDLE = 16;
// How long the layers need for no way at all, and for all of it.
const MOVE_MS = { least: 250, most: 1200 };

function makeScreen({ film, picture, pictureText }) {
  const video = make('video', {
    src: findFile(film),
    poster: findFile(picture),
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

// The ruler under the drawing, with a slider on it. A press on it, or on a word at its end, brings the layers there.
function makeRuler({ name }) {
  const makeEnd = (text) =>
    make('button', { class: 'ruler-end', type: 'button', 'aria-label': `${text}: ${name}` }, text);
  const slider = make('input', {
    type: 'range',
    min: 0,
    max: 1,
    step: 'any',
    value: 0,
    'aria-label': `Layers of ${name}`,
  });
  const assembled = makeEnd('Assembled');
  const exploded = makeEnd('Exploded');
  const ruler = make('div', { class: 'ruler' }, assembled, make('div', { class: 'scale' }, slider), exploded);
  return { ruler, slider, assembled, exploded };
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

// The lines on which the layers slide out, from a corner to the same corner of the next layer. Not from the upper left
// one: that line would run behind its own layer and come out at the middle of the side.
function drawAssembly(corners) {
  return corners.slice(1).flatMap((pane, index) => {
    const before = corners[index];
    return [UPPER_RIGHT, LOWER_RIGHT, LOWER_LEFT].map((corner) => line('assembly', [before[corner], pane[corner]]));
  });
}

// From the lower left corner of each layer to its text. It stands straight when the layers are all the way apart.
function drawLeaders(corners, texts, origin) {
  return corners.flatMap(([, , , corner], index) => {
    const text = texts[index].getBoundingClientRect();
    const end = [text.left - origin.left + BORDER, text.top - origin.top + 13];
    const leader = [line('leader', [corner, end]), circle('dot', corner, 3)];
    // It shows together with the text of its layer.
    return leader.map(([tag, attributes]) => [tag, { ...attributes, style: `--index:${index}` }]);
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
  const { ruler, slider, assembled, exploded } = makeRuler(project);
  const under = make('svg', { class: 'lines', 'aria-hidden': 'true' });
  const over = make('svg', { class: 'lines over', 'aria-hidden': 'true' });
  const ratio = project.screen.width / project.screen.height;
  // One dent for the app alone, and one for each layer that comes out from behind it.
  const gaps = layers.length - 1;
  const findDent = (value) => Math.round(value * gaps) / gaps;
  // data-state: "waiting" until it came into view, then "closed" at 0 and "open" from there on.
  const element = make(
    'div',
    { class: 'drawing', 'data-state': 'waiting', style: `--ratio:${ratio};--gaps:${gaps}` },
    under,
    make('ol', { class: 'layers-across', id: `layers-${project.id}` }, ...layers),
    over,
    ruler,
  );
  let getTrace = () => null;
  let latestMove = 0;
  let amount = 0; // where the layers are, or where they move to
  let shown = 0; // where the layers are at this moment
  let held = null; // what the pointer pressed: the "handle", or the "scale" next to it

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

  function sayAmount() {
    if (amount === 0) return 'Assembled';
    return amount === 1 ? 'Exploded' : `Open to: ${project.layers[Math.ceil(amount * gaps)].name}`;
  }

  function setAmount(value) {
    amount = value;
    element.style.setProperty('--open', amount);
    element.dataset.state = amount > 0 ? 'open' : 'closed';
    // Only what is out can be used. The text of the app comes with the first layer.
    layers.forEach((layer, index) => layer.toggleAttribute('data-out', amount * gaps > Math.max(0, index - 1)));
    toggle.setAttribute('aria-expanded', amount > 0);
    slider.setAttribute('aria-valuetext', sayAmount());
  }

  // Moves by itself, and is done when all layers stand still. The lines and the slider follow the layers.
  async function moveTo(value) {
    latestMove += 1;
    const move = latestMove;
    const time = MOVE_MS.least + (MOVE_MS.most - MOVE_MS.least) * Math.abs(value - shown);
    element.style.setProperty('--move-time', `${time}ms`);
    element.setAttribute('data-moving', '');
    setAmount(value);
    const moving = element.getAnimations({ subtree: true }).filter((animation) => animation instanceof CSSTransition);
    const follow = () => {
      if (move !== latestMove) return;
      shown = Number(getComputedStyle(element).getPropertyValue('--open'));
      slider.value = shown;
      draw();
      if (element.hasAttribute('data-moving')) requestAnimationFrame(follow);
    };
    follow();
    await Promise.allSettled(moving.map(({ finished }) => finished));
    if (move === latestMove) element.removeAttribute('data-moving');
  }

  setAmount(0);
  element.dataset.state = 'waiting';

  let opening = null;
  function glideTo(value) {
    if (value === 0) onClose();
    opening = moveTo(value);
  }

  // Gives true when it is open, and false when the visitor closed it on the way.
  async function open() {
    glideTo(1);
    await opening;
    return amount > 0;
  }

  const close = () => glideTo(0);

  // The visitor has the handle in the hand: the layers are where it is, and nothing moves by itself.
  function followHand() {
    latestMove += 1;
    element.removeAttribute('data-moving');
    for (const animation of element.getAnimations()) animation.cancel();
    shown = slider.valueAsNumber;
    setAmount(shown);
    if (amount === 0) onClose();
    draw();
  }

  function press({ clientX, button }) {
    if (button !== 0) return;
    const { left, width } = slider.getBoundingClientRect();
    const middle = left + HANDLE / 2 + slider.valueAsNumber * (width - HANDLE);
    held = Math.abs(clientX - middle) <= HANDLE / 2 ? 'handle' : 'scale';
    if (held === 'handle') followHand();
  }

  function letGo() {
    if (held === 'handle') glideTo(findDent(amount));
    held = null;
  }

  // A key goes one dent further. Home and End go all the way.
  function findNextDent(value) {
    if (value === 0 || value === 1) return value;
    const next = findDent(amount + (value > shown ? 1 : -1) / gaps);
    return Math.min(1, Math.max(0, next));
  }

  // The browser has put the handle at its new place already. Only a hand on the handle keeps it there: after a press on
  // the scale or a key it goes back, and glides to its dent.
  function handleInput() {
    if (held === 'handle') return followHand();
    const value = slider.valueAsNumber;
    const dent = held === 'scale' ? findDent(value) : findNextDent(value);
    slider.value = shown;
    glideTo(dent);
  }

  slider.addEventListener('pointerdown', press);
  slider.addEventListener('input', handleInput);
  addEventListener('pointerup', letGo);
  addEventListener('pointercancel', letGo);
  assembled.addEventListener('click', close);
  exploded.addEventListener('click', open);
  toggle.addEventListener('click', () => (amount > 0 ? close() : open()));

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
