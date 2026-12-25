// One action that goes through the layers of a drawing, such as logging a chore: a light follows the way, the part
// it is in lights up, and one line says what happens there. It runs by itself after a press, or step by step.
import { findFile, make, prefersCalm } from './make.js';
import { updateFilms } from './films.js';

// How long the light needs for one straight piece of its way, and how long it rests so the line can be read.
const PIECE_MS = 300;
const REST_MS = { least: 800, perLetter: 24 };

const INVITE = 'Press it, and watch what happens inside the app.';

const ease = (time) => (time < 0.5 ? 2 * time * time : 1 - 2 * (1 - time) ** 2);

function makeStepButton(name, path) {
  const icon = make('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true' }, make('path', { d: path }));
  return make('button', { class: 'button arrow-button', type: 'button', 'aria-label': name }, icon);
}

// panes: the layers of the drawing. onStart opens the drawing before the light sets off, and gives false when it was closed on
// the way. onMove draws the lines again,
// onLight(index, at) puts one layer in the light, and says in which one the action is.
export function makeAction(project, panes, { onStart, onMove, onLight }) {
  const { name, steps } = project.action;
  const widest = [name, 'Once more'].sort((a, b) => b.length - a.length)[0];
  const start = make('button', { class: 'button main', type: 'button', 'data-widest': widest }, name);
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

  let current = -1;
  let share = 1; // how far the light is on its way to the current step
  let isRunning = false;
  let frame = 0;
  let timer = 0;
  let filmFrame = 0;

  const isLast = () => current === steps.length - 1;

  // The layer that is in the light now. At the start and at the end all of them are: null.
  const getLayer = () => (current < 0 || isLast() ? null : steps[current].layer - 1);

  function showButtons() {
    start.textContent = isRunning ? 'Pause' : current < 0 ? name : isLast() ? 'Once more' : 'Go on';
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

  // Plays the film from one second to another and holds it there. After the last step it goes on as before.
  function playFilm([from, to]) {
    cancelAnimationFrame(filmFrame);
    film.dataset.held = '';
    if (prefersCalm()) {
      film.pause();
      film.currentTime = to;
      return;
    }
    film.currentTime = from;
    film.play().catch(() => {});
    const watch = () => {
      if (film.currentTime < to) filmFrame = requestAnimationFrame(watch);
      else if (isLast()) letFilmGo();
      else film.pause();
    };
    filmFrame = requestAnimationFrame(watch);
  }

  // The screen as it is at the current step, also after a step back.
  function showScreen() {
    const soFar = steps.slice(0, current + 1);
    panes[0].querySelector('.later')?.toggleAttribute(
      'data-shown',
      soFar.some(({ picture }) => picture),
    );
    if (steps[current].film) return playFilm(steps[current].film);
    const last = soFar.findLast((step) => step.film)?.film;
    if (last && film.currentTime > last[1] + 0.3) film.currentTime = last[1];
  }

  function arrive() {
    const step = steps[current];
    share = 1;
    lightPart(step);
    onLight(getLayer(), step.layer - 1);
    onMove();
    line.replaceChildren(
      ...(step.part ? [make('b', {}, step.part), ' '] : []),
      step.text,
      ...(step.code ? [' ', make('code', {}, step.code)] : []),
    );
    count.textContent = `${current + 1} of ${steps.length}`;
    showScreen();
    if (isLast()) isRunning = false;
    if (isRunning) timer = setTimeout(() => go(current + 1), REST_MS.least + REST_MS.perLetter * step.text.length);
    showButtons();
  }

  function halt() {
    cancelAnimationFrame(frame);
    clearTimeout(timer);
  }

  function go(index, { jumps = false } = {}) {
    halt();
    element.setAttribute('data-on', '');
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
    panes[0].querySelector('.later')?.removeAttribute('data-shown');
    letFilmGo();
    line.replaceChildren(INVITE);
    count.textContent = '';
    showButtons();
  }

  start.addEventListener('click', async () => {
    if (isRunning) return pause();
    isRunning = true;
    showButtons();
    const isOpen = await onStart();
    if (isOpen && isRunning) go(isLast() ? 0 : current + 1);
  });
  next.addEventListener('click', async () => {
    if (isLast()) return;
    halt();
    isRunning = false;
    const isOpen = await onStart();
    if (isOpen && !isLast()) go(current + 1);
  });
  back.addEventListener('click', () => {
    if (current <= 0) return;
    isRunning = false;
    go(current - 1, { jumps: true });
  });

  const later = steps.find(({ picture }) => picture)?.picture;
  if (later) panes[0].append(make('img', { class: 'later', src: findFile(later), alt: '' }));
  showButtons();

  return {
    element,
    // The steps so far, and how far the light is on its way to the last one of them.
    getTrace: () => (current < 0 ? null : { steps: steps.slice(0, current + 1), share }),
    pause: () => isRunning && pause(),
    stop,
  };
}
