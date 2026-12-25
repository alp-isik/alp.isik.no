// The real code behind one part: a few lines from the project, why they are there, and the way to them on GitHub.
import { make } from './make.js';

const dialog = document.querySelector('#code');

function getAddress({ links, commit }, { file, from, text }) {
  return `${links.code}/blob/${commit}/${file}#L${from}-L${from + text.split('\n').length - 1}`;
}

function makeLine(text, number) {
  const isComment = text.trimStart().startsWith('//');
  return make('span', { class: isComment ? 'line comment' : 'line', 'data-number': number }, `${text}\n`);
}

export function openCode(project, code) {
  const close = make('button', { class: 'button', type: 'button' }, 'Close');
  close.addEventListener('click', () => dialog.close());
  const lines = code.text.split('\n').map((text, index) => makeLine(text, code.from + index));
  dialog.replaceChildren(
    make('div', { class: 'code-head' }, make('h2', { id: 'code-title' }, code.part), close),
    make('p', {}, code.why),
    make('pre', { tabindex: 0, role: 'group', 'aria-label': `Code from ${code.file}` }, make('code', {}, ...lines)),
    make(
      'div',
      { class: 'code-foot' },
      make('p', {}, code.file),
      make('a', { class: 'button main', href: getAddress(project, code) }, 'Read it on GitHub'),
    ),
  );
  dialog.showModal();
}

// A click outside the box closes it. The press must start there too: a selection of code may end outside.
let startedOutside = false;
function isOutside({ clientX, clientY }) {
  const { left, right, top, bottom } = dialog.getBoundingClientRect();
  return clientX < left || clientX > right || clientY < top || clientY > bottom;
}
dialog.addEventListener('pointerdown', (event) => (startedOutside = isOutside(event)));
dialog.addEventListener('click', (event) => {
  if (event.target === dialog && startedOutside && isOutside(event)) dialog.close();
});
