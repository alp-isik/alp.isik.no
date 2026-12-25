// The real code behind one part: a few lines from the project, why they are there, and the way to them on GitHub.
// The open box is a step in the history of the browser, so Back closes it and stays on the page.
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
  if (!history.state?.code) history.pushState({ code: true }, '');
}

dialog.addEventListener('click', ({ target }) => target === dialog && dialog.close());
dialog.addEventListener('close', () => history.state?.code && history.back());
addEventListener('popstate', () => !history.state?.code && dialog.close());
if (history.state?.code) history.back(); // a reload, or a way back from GitHub, while the box was open
