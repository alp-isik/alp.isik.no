// The projects, one wide section for each: what it is, a detail to play with, the hard part, and the drawing of its layers
// with one action that runs through them. The drawing of the first project is open. The others start with what there is to
// play with, and have the drawing behind the button "How it works".
import { makeAction } from './action.js';
import { makeDetail, makeProof } from './details/frame.js';
import { makeDrawing, makeFilm, PHONE } from './drawing.js';
import { make, makePlus, prefersCalm } from './make.js';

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

function makeHead(project, id, hasFilm) {
  const { name, about, line } = project;
  return make(
    'header',
    { class: hasFilm ? 'project-head has-film' : 'project-head' },
    make('h3', { id: `${id}-name` }, name),
    make('p', { class: 'about' }, about),
    ...(line ? [make('p', { class: 'punchline' }, line)] : []),
    makeLinks(project),
    ...(hasFilm ? [make('div', { class: 'film' }, makeFilm(project))] : []),
  );
}

// The button that shows the drawing under it. What stands over it stays in its place.
function makeHow({ name }, inside, onOpen, onClose) {
  const button = make(
    'button',
    { class: 'button how', type: 'button', 'aria-expanded': 'false', 'aria-controls': inside.id },
    make(
      'span',
      {},
      'How it works',
      make('span', { class: 'how-more' }, `${name} in layers, from the screen to the data`),
    ),
    makePlus(),
  );
  button.addEventListener('click', () => {
    inside.hidden = !inside.hidden;
    button.setAttribute('aria-expanded', !inside.hidden);
    if (inside.hidden) return onClose();
    onOpen();
    inside.scrollIntoView({ block: 'nearest', behavior: prefersCalm() ? 'auto' : 'smooth' });
  });
  return button;
}

function makeSection(project, isFirst, onStart) {
  const drawing = makeDrawing(project, () => action?.stop());
  const action =
    project.action &&
    makeAction(project, drawing.panes, {
      onStart: () => {
        onStart(action);
        // The whole screen of the app in view, before it changes
        if (PHONE.matches) drawing.show(0);
        else inside.scrollIntoView({ block: 'nearest', behavior: prefersCalm() ? 'auto' : 'smooth' });
      },
      onOpen: drawing.open,
      onMove: drawing.draw,
      onLight: (lit, at) => {
        drawing.light(lit);
        if (at !== undefined) drawing.show(at);
      },
    });
  if (action) drawing.follow(action.getTrace);
  // Not only the id: the old addresses of the album have the same names (index.html).
  const id = `project-${project.id}`;
  const inside = make(
    'div',
    { class: 'inside', id: `inside-${project.id}`, hidden: !isFirst },
    ...(action ? [action.element] : []),
    drawing.element,
  );
  const openInside = () => {
    drawing.draw(); // it had no size while it was hidden, and moves only from a place that the browser knows
    drawing.open();
  };
  const more = [...(project.detail ? [makeDetail(project)] : []), ...(project.hardPart ? [makeHardPart(project)] : [])];
  const element = make(
    'article',
    { class: 'project', id, 'aria-labelledby': `${id}-name` },
    makeHead(project, id, !isFirst),
    ...(isFirst ? [inside, ...more] : [...more, makeHow(project, inside, openInside, () => action?.stop()), inside]),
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
  const sections = projects.map((project, index) => makeSection(project, index === 0, onStart));
  list.replaceChildren(...sections.map(({ element }) => element));
  names.append(...projects.map(({ id, name }) => make('li', {}, make('a', { href: `#project-${id}` }, name))));

  const drawings = new Map(sections.map(({ drawing }) => [drawing.element, drawing]));
  const sizes = new ResizeObserver((entries) => {
    for (const { target } of entries) drawings.get(target).draw();
  });
  for (const { drawing } of sections) sizes.observe(drawing.element);
  // The browser looked for the section in the address before it was there.
  if (location.hash) document.getElementById(location.hash.slice(1))?.scrollIntoView();
}
