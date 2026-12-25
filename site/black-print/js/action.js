// One action, such as logging a chore. The first step shows the whole result on the screen of the app, before anything else
// moves. Then the layers come apart, and a light goes the same way again: the part it is in lights up, and one line says
// what happens there. It runs by itself after a press, or step by step.
import { findFile, make, prefersCalm } from './make.js';
import { updateFilms } from './films.js';

// How long the light needs for one straight piece of its way, and how long it rests so the line can be read.
const PIECE_MS = 300;
const REST_MS = { least: 800, perLetter: 24 };
// How long the screen takes to go back to how it was: --change in css/drawing.css.
const CHANGE_MS = 700;
// How long a step waits for its film on a slow line, before it goes on without it.
const FILM_WAIT_MS = 8000;

const INVITE = 'Press the button, then see what the app does with it, step by step.';

const ease = (time) => (time < 0.5 ? 2 * time * time : 1 - 2 * (1 - time) ** 2);

function makeStepButton(name, path) {
  const icon = make('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, make('path', { d: path }));
  return make('button', { class: 'button arrow-button', type: 'button', 'aria-label': name }, icon);
}

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

// Is done when the film has a picture to show, when it cannot load, or after the longest wait.
function waitForFilm(film) {
  if (film.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) return Promise.resolve();
  const comes = (event) => new Promise((resolve) => film.addEventListener(event, resolve, { once: true }));
  return Promise.race([comes('loadeddata'), comes('error'), wait(FILM_WAIT_MS)]);
}

// The screen of the app after the action, over its film. It plays only while it shows.
function makeLater({ film, picture }) {
  const later = make('video', {
    class: 'later',
    src: findFile(film),
    poster: findFile(picture),
    'aria-hidden': 'true',
    'data-held': true,
    loop: true,
    playsinline: true,
    preload: 'none',
  });
  later.muted = true;
  return later;
}

// panes: the layers of the drawing. onStart brings the screen of the app into view. onOpen takes the layers apart before the
// light sets off, and gives false when they were closed on the way. onMove draws the lines again,
// onLight(index, at) puts one layer in the light, and says in which one the action is.
export function makeAction(project, panes, { onStart, onOpen, onMove, onLight }) {
  const { name, steps } = project.action;
  const widest = [name, 'Once more'].sort((a, b) => b.length - a.length)[0];
  // The widest word stands under the label and never shows: it gives the button its size, so nothing next to it moves.
  const label = make('span', {}, name);
  const start = make(
    'button',
    { class: 'button main', type: 'button' },
    make('span', { class: 'widest', 'aria-hidden': 'true' }, widest),
    label,
  );
  const back = makeStepButton('Step back', 'M14.5 5l-7 7 7 7');
  const next = makeStepButton('Next step', 'M9.5 5l7 7-7 7');
  const count = make('p', { class: 'count' });
  const line = make('p', { class: 'happens', role: 'status' }, INVITE);
  const element = make(
    'section',
    { class: 'action', 'aria-label': name },
    start,
    line,
    make('div', { class: 'steps' }, count, back, next),
  );
  const film = panes[0].querySelector('video');
  const later = steps[0].later && makeLater(steps[0].later);
  if (later) panes[0].append(later);

  let current = -1;
  let share = 1; // how far the light is on its way to the current step
  let isRunning = false;
  let frame = 0;
  let timer = 0;
  let filmFrame = 0;
  let latestRun = 0; // a press ends what the one before it started

  const isLast = () => current === steps.length - 1;

  // The layer that is in the light now. While the screen shows the result, all of them are: null.
  const getLayer = () => (current <= 0 || isLast() ? null : steps[current].layer - 1);

  function showButtons() {
    label.textContent = isRunning ? 'Pause' : current < 0 ? name : isLast() ? 'Once more' : 'Go on';
    // A button that is really disabled would lose the keyboard focus.
    back.setAttribute('aria-disabled', current <= 0);
    next.setAttribute('aria-disabled', isLast());
  }

  function lightPart(step) {
    panes.forEach((pane, index) => {
      for (const part of pane.querySelectorAll('.part')) {
        part.classList.toggle('is-on', index + 1 === step?.layer && part.dataset.name === step.part);
      }
    });
  }

  function letFilmGo() {
    delete film.dataset.held;
    updateFilms();
  }

  // Plays the film from one second to another and holds it there, so the result stays in sight.
  function playFilm([from, to]) {
    cancelAnimationFrame(filmFrame);
    film.dataset.held = '';
    if (prefersCalm()) {
      film.preload = 'auto'; // it never played, so nothing of it is there yet
      film.pause();
      film.currentTime = to;
      return;
    }
    film.currentTime = from;
    film.play().catch(() => {});
    const watch = () => {
      if (film.currentTime < to) filmFrame = requestAnimationFrame(watch);
      else film.pause();
    };
    filmFrame = requestAnimationFrame(watch);
  }

  function showLater(isShown) {
    if (!later) return;
    later.toggleAttribute('data-shown', isShown);
    later.toggleAttribute('data-held', !isShown);
    updateFilms();
  }

  // How long a step stays: its line can be read, and its film is over.
  function getRest({ text, film: part = [0, 0] }) {
    return Math.max(REST_MS.least + REST_MS.perLetter * text.length, (part[1] - part[0]) * 1000);
  }

  // The next step comes when this one was seen: its film first, then the time to read its line.
  async function rest(step) {
    const run = latestRun;
    if (step.film) await waitForFilm(film);
    if (run === latestRun) timer = setTimeout(() => go(current + 1), getRest(step));
  }

  function arrive() {
    const step = steps[current];
    share = 1;
    lightPart(step);
    onLight(getLayer(), current > 0 ? step.layer - 1 : undefined);
    onMove();
    line.replaceChildren(
      ...(step.part ? [make('b', {}, step.part), ' '] : []),
      step.text,
      ...(step.code ? [' ', make('code', {}, step.code)] : []),
    );
    count.textContent = `${current + 1} of ${steps.length}`;
    showLater(true);
    if (step.film) playFilm(step.film);
    if (isLast()) isRunning = false;
    if (isRunning) rest(step);
    showButtons();
  }

  function halt() {
    latestRun += 1;
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  }

  async function go(index, { jumps = false } = {}) {
    halt();
    const run = latestRun;
    if (index > 0 && !(await onOpen())) return;
    if (run !== latestRun) return;
    current = index;
    showButtons();
    if (jumps || index === 0 || prefersCalm()) return arrive();
    const pieces = steps[index].layer === steps[index - 1].layer ? 1.4 : 3;
    const began = performance.now();
    lightPart(null);
    const move = (now) => {
      const time = Math.max(0, now - began) / (PIECE_MS * pieces);
      if (time >= 1) return arrive();
      share = ease(time);
      onMove();
      frame = requestAnimationFrame(move);
    };
    frame = requestAnimationFrame(move);
  }

  function pause() {
    halt();
    isRunning = false;
    if (current >= 0) showLater(true);
    if (share < 1) arrive();
    else showButtons();
  }

  // Back to the start, as before the first press.
  function stop() {
    if (current < 0 && !isRunning) return;
    halt();
    cancelAnimationFrame(filmFrame);
    isRunning = false;
    current = -1;
    share = 1;
    element.removeAttribute('data-on');
    lightPart(null);
    onLight(null);
    showLater(false);
    letFilmGo();
    line.replaceChildren(INVITE);
    count.textContent = '';
    showButtons();
  }

  // The bar gets its place at the top of a phone first, so it does not push the screen of the app away.
  function prepare() {
    element.setAttribute('data-on', '');
    onStart();
  }

  start.addEventListener('click', async () => {
    if (isRunning) return pause();
    halt();
    isRunning = true;
    showButtons();
    prepare();
    if (!isLast()) return go(current + 1);
    // Once more, from how it was before.
    const run = latestRun;
    showLater(false);
    if (later) await wait(CHANGE_MS);
    if (run === latestRun) go(0);
  });
  next.addEventListener('click', () => {
    if (isLast()) return;
    isRunning = false;
    prepare();
    go(current + 1);
  });
  back.addEventListener('click', () => {
    if (current <= 0) return;
    isRunning = false;
    go(current - 1, { jumps: true });
  });

  showButtons();

  return {
    element,
    // The steps so far, and how far the light is on its way to the last one of them.
    getTrace: () => (current < 0 ? null : { steps: steps.slice(0, current + 1), share }),
    pause: () => isRunning && pause(),
    stop,
  };
}
