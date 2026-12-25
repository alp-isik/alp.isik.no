// The projects, one wide section for each: what it is, the drawing of its layers, one action that runs through them, a
// detail to play with, and the hard part.
import { makeAction } from './action.js';
import { makeDetail, makeProof } from './details/frame.js';
import { makeDrawing, PHONE } from './drawing.js';
import { make, prefersCalm } from './make.js';

// A drawing comes apart a moment after it came into view, so the app is seen whole first. On the first visit the page
// draws itself before that (css/first-visit.css).
const WAIT_MS = 500;
const readyAt = performance.now() + (document.documentElement.classList.contains('first-visit') ? 2200 : 900);

// "Open it live" comes only when a stranger can open the app.
function makeLinks({ name, links }) {
  const makeLink = (className, href, text) =>
    make('a', { class: className, href, 'aria-label': `${text}: ${name}` }, text);
  return make(
    'div',
    { class: 'links' },
    ...(links.live ? [makeLink('button main', links.live, 'Open it live')] : []),
    makeLink('button', links.code, 'Read the code'),
  );
}

function makeHardPart({ hardPart, proof }) {
  return make(
    'div',
    { class: 'hard-part' },
    make('h4', {}, 'The hard part'),
    make('p', {}, `${hardPart.problem} ${hardPart.answer}`),
    ...(proof ? [makeProof(proof)] : []),
  );
}

function makeHead(project, id) {
  const { name, about, line } = project;
  return make(
    'header',
    { class: 'project-head' },
    make('h3', { id: `${id}-name` }, name),
    make('div', {}, make('p', { class: 'about' }, about), ...(line ? [make('p', { class: 'punchline' }, line)] : [])),
    makeLinks(project),
  );
}

// An action brings its layers into view, until the visitor scrolls away by hand.
let followsAction = true;
for (const event of ['wheel', 'touchmove']) addEventListener(event, () => (followsAction = false), { passive: true });

function makeSection(project, onStart) {
  const drawing = makeDrawing(project, { onClose: () => action?.stop(), onHand: () => action?.pause() });
  const action =
    project.action &&
    makeAction(project, drawing.panes, {
      onStart: () => {
        onStart(action);
        drawing.stopWaiting();
        // The whole screen of the app in view, before it changes
        if (PHONE.matches) drawing.show(0);
        else inside.scrollIntoView({ block: 'nearest', behavior: prefersCalm() ? 'auto' : 'smooth' });
      },
      onOpen: drawing.open,
      onMove: drawing.draw,
      onLight: (lit, at) => {
        drawing.light(lit);
        if (at !== undefined && followsAction) drawing.show(at);
      },
    });
  if (action) {
    drawing.follow(action.getTrace);
    action.element.addEventListener('click', () => (followsAction = true), { capture: true });
  }
  // Not only the id: the old addresses of the album have the same names (index.html).
  const id = `project-${project.id}`;
  const inside = make('div', { class: 'inside' }, ...(action ? [action.element] : []), drawing.element);
  const element = make(
    'article',
    { class: 'project', id, 'aria-labelledby': `${id}-name` },
    makeHead(project, id),
    inside,
    ...(project.detail ? [makeDetail(project)] : []),
    ...(project.hardPart ? [makeHardPart(project)] : []),
  );
  return { element, drawing, action };
}

export function showProjects(list, names, projects) {
  let running = null;
  // Only one action runs at a time.
  const onStart = (action) => {
    if (running !== action) running?.pause();
    running = action;
  };
  const sections = projects.map((project) => makeSection(project, onStart));
  list.replaceChildren(...sections.map(({ element }) => element));
  names.append(...projects.map(({ id, name }) => make('li', {}, make('a', { href: `#project-${id}` }, name))));

  const drawings = new Map(sections.map(({ drawing }) => [drawing.element, drawing]));
  // Each drawing opens by itself once, when its top is well inside the window, and with less motion at once. On a phone it
  // waits for a tap, so the page stays short. A press on an action ends the waiting: the action opens it, after its result.
  const opener = new IntersectionObserver(
    (entries) => {
      for (const { target, isIntersecting } of entries) {
        if (!isIntersecting) continue;
        opener.unobserve(target);
        const { open, isWaiting } = drawings.get(target);
        const wait = Math.max(WAIT_MS, readyAt - performance.now());
        setTimeout(() => isWaiting() && open(), wait);
      }
    },
    { rootMargin: '0px 0px -52% 0px' },
  );
  const watch = () => {
    opener.disconnect();
    if (PHONE.matches) return;
    for (const { drawing } of sections.filter(({ drawing }) => drawing.isWaiting())) {
      if (prefersCalm()) drawing.open();
      else opener.observe(drawing.element);
    }
  };
  watch();
  // Out of view an action waits, so it does not go on where nobody sees it.
  const pauser = new IntersectionObserver((entries) => {
    for (const { target, isIntersecting } of entries) {
      if (isIntersecting) continue;
      const { action } = sections.find(({ element }) => element === target);
      if (action && action === running) {
        followsAction = false;
        action.pause();
      }
    }
  });
  for (const { element } of sections) pauser.observe(element);
  PHONE.addEventListener('change', watch);

  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) drawings.get(target).draw();
  });
  for (const { drawing } of sections) sizes.observe(drawing.element);
  // The browser looked for the section in the address before it was there.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
