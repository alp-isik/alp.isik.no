// The frame of a detail: like the enlarged part of a technical drawing, one hard thing of a project on a sheet of its own,
// drawn from the rules of the real app, to play with. Each file next to this one draws one detail.
import { make } from '../make.js';
import { makeDoubleLog } from './double-log.js';
import { makeDrive } from './drive.js';
import { makeGlobe } from './globe.js';

const DETAILS = { globe: makeGlobe, 'double-log': makeDoubleLog, drive: makeDrive };

// The scale of a ruler with its handle, like the one under the layers. gaps: from one long tick to the next, small: the
// short steps in each. words: what stands under the long ticks.
export function makeScale({ name, max, gaps, small, words }) {
  const slider = make('input', { type: 'range', min: 0, max, step: 'any', value: 0, 'aria-label': name });
  const scale = make('div', { class: 'scale' }, slider);
  const texts = words.map((word, index) => make('span', { style: `left:${(100 * index) / gaps}%` }, word));
  const element = make(
    'div',
    { class: 'detail-ruler', style: `--gaps:${gaps};--small:${small}` },
    scale,
    make('div', { class: 'scale-words', 'aria-hidden': 'true' }, ...texts),
  );
  return { element, slider };
}

export const makeProof = ({ label, text }) => make('p', { class: 'proof' }, make('span', {}, label), text);

// A detail gives { parts }, and when it needs them draw, which runs when its size changes, onShow and onHide: nothing is drawn
// while it is out of view.
// The proof stands in the head when no hard part follows it.
export function makeDetail({ id, detail, hardPart, proof }) {
  const { parts, draw, onShow, onHide } = DETAILS[detail.kind]();
  const paper = make('div', { class: `detail-paper ${detail.kind}` }, ...parts);
  let isInView = false;
  new IntersectionObserver((entries) => {
    const { isIntersecting } = entries.at(-1); // the newest one
    if (isIntersecting === isInView) return;
    isInView = isIntersecting;
    if (!isInView) return onHide?.();
    onShow?.();
    draw?.();
  }).observe(paper);
  new ResizeObserver(() => isInView && draw?.()).observe(paper);

  const titleId = `detail-${id}`;
  return make(
    'section',
    { class: 'detail', 'aria-labelledby': titleId },
    make(
      'header',
      { class: 'detail-head' },
      make('div', {}, make('p', { class: 'detail-label' }, 'Try it'), make('h4', { id: titleId }, detail.title)),
      make('p', {}, detail.text),
      ...(proof && !hardPart ? [makeProof(proof)] : []),
    ),
    paper,
  );
}
