// The projects, one wide section for each: what it is, the drawing of its layers, one action that runs through them, a
// detail to play with, and the hard part.
import { makeAction } from './action.js';
import { makeDetail } from './details/frame.js';
import { makeDrawing, PHONE } from './drawing.js';
import { make, prefersCalm } from './make.js';

// A drawing opens a moment after it came into view. On the first visit the page draws itself first (css/first-visit.css).
const WAIT_MS = 300;
const readyAt = document.documentElement.classList.contains('first-visit') ? performance.now() + 1500 : 0;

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

function makeHardPart({ hardPart, measured }) {
  return make(
    'div',
    { class: 'hard-part' },
    ...(hardPart ? [make('h4', {}, 'The hard part'), make('p', {}, `${hardPart.problem} ${hardPart.answer}`)] : []),
    ...(measured ? [make('p', { class: 'measured' }, make('span', {}, 'Measured'), measured)] : []),
  );
}

function makeSection(project, index, onStart) {
  const drawing = makeDrawing(project, () => action?.stop());
  const action =
    project.action &&
    makeAction(project, drawing.panes, {
      onStart: () => {
        onStart(action);
        return drawing.open();
      },
      onMove: drawing.draw,
      onLight: (lit, at) => {
        drawing.light(lit);
        if (at !== undefined) drawing.show(at);
      },
    });
  if (action) drawing.follow(action.getTrace);
  // Not only the id: the old addresses of the album have the same names (index.html).
  const id = `project-${project.id}`;
  const element = make(
    'article',
    { class: 'project', id, 'aria-labelledby': `${id}-name` },
    make(
      'header',
      { class: 'project-head' },
      make('h3', { id: `${id}-name` }, project.name),
      make('p', {}, project.about),
      makeLinks(project),
    ),
    ...(action ? [action.element] : []),
    drawing.element,
    ...(project.detail ? [makeDetail(project, String.fromCharCode(65 + index))] : []),
    ...(project.hardPart || project.measured ? [makeHardPart(project)] : []),
  );
  return { element, drawing };
}

export function showProjects(list, names, projects) {
  let running = null;
  // Only one action runs at a time.
  const onStart = (action) => {
    if (running !== action) running?.pause();
    running = action;
  };
  const sections = projects.map((project, index) => makeSection(project, index, onStart));
  list.replaceChildren(...sections.map(({ element }) => element));
  names.append(...projects.map(({ id, name }) => make('li', {}, make('a', { href: `#project-${id}` }, name))));

  const drawings = new Map(sections.map(({ drawing }) => [drawing.element, drawing]));
  // Each drawing opens by itself once, when it comes into view, and with less motion at once. On a phone it waits for a
  // tap, so the page stays short.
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
    { rootMargin: '0px 0px -35% 0px' },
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
  PHONE.addEventListener('change', watch);

  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) drawings.get(target).draw();
  });
  for (const { drawing } of sections) sizes.observe(drawing.element);
  // The browser looked for the section in the address before it was there.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
