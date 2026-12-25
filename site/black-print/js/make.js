// Makes one element: make("p", { class: "line" }, "text", anotherElement). Texts are only ever set as text.
const SVG = 'http://www.w3.org/2000/svg';
const SVG_TAGS = new Set(['svg', 'g', 'path', 'circle']);

export function make(tag, attributes = {}, ...children) {
  const element = SVG_TAGS.has(tag) ? document.createElementNS(SVG, tag) : document.createElement(tag);
  for (const [name, value] of Object.entries(attributes)) {
    if (value !== undefined && value !== false) element.setAttribute(name, value === true ? '' : value);
  }
  element.append(...children);
  return element;
}

// A plus that becomes a minus while its button is open (css/page.css).
export const makePlus = () =>
  make(
    'svg',
    { class: 'plus-minus', viewBox: '0 0 24 24', 'aria-hidden': 'true' },
    make('path', { d: 'M5 12h14' }),
    make('path', { class: 'plus', d: 'M12 5v14' }),
  );

// The address of a film or a picture in `site`, the same from every page that shows the black print.
export const findFile = (path) => new URL(`../../${path}`, import.meta.url).href;

export const prefersCalm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
