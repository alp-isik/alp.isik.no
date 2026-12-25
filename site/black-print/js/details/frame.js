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

export const makeMeasured = (measured) => make('p', { class: 'measured' }, make('span', {}, 'Measured'), measured);

// A detail gives { parts }, and when it needs them draw, which runs when its size changes, onShow and onHide: nothing is drawn
// while it is out of view.
// measured stands in the head when no hard part follows it.
export function makeDetail({ id, detail, hardPart, measured }, letter) {
  const { parts, draw, onShow, onHide } = DETAILS[detail.kind]();
  const paper = make('div', { class: `detail-paper ${detail.kind}` }, ...parts);
  let isInView = false;
  new IntersectionObserver(([{ isIntersecting }]) => {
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
      make(
        'h4',
        { id: titleId },
        make('span', { class: 'detail-letter', 'aria-hidden': 'true' }, letter),
        detail.title,
      ),
      make('p', {}, detail.text),
      ...(measured && !hardPart ? [makeMeasured(measured)] : []),
    ),
    paper,
  );
}
