// The detail of ChoreLog: one log on its way from the phone to the table, and an answer that can get lost on the way back.
// The rules are those of the app: the phone keeps the random id until an answer comes (frontend/src/chores/notLogged.js),
// and the server looks for the id before it saves (findSentLog in backend/services/completion.js).
import { make, prefersCalm } from '../make.js';

const REQUEST_MS = 900;
const ANSWER_MS = 1600;
const STEP_MS = 750;
// The table shows the last rows, and has room for them from the start.
const ROOM = 4;
const LOSE = 'Lose the signal';
const [USER_ID, TASK_ID] = [2, 7];

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
const shorten = (requestId) => `${requestId.slice(0, 8)}…`;

// 32 random letters and digits, as in frontend/src/api/postOnce.js.
function newRequestId() {
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

function makeWire(name, title) {
  const packet = make('span', { class: 'packet' });
  const track = make('div', { class: 'track' }, packet);
  return {
    element: make('div', { class: `wire ${name}` }, make('span', { class: 'wire-name' }, title), track),
    packet,
  };
}

// Moves the packet along its wire. at: from 0 at its start to 1 at its end.
async function send(packet, from, to, ms) {
  packet.dataset.shown = '';
  packet.style.setProperty('--at', to);
  if (prefersCalm()) return wait(ms / 2);
  await packet.animate({ '--at': [from, to] }, { duration: ms, easing: 'linear' }).finished;
}

const hide = (packet) => delete packet.dataset.shown;

export function makeDoubleLog() {
  const rows = []; // the table: { id, requestId }
  let waiting = null; // the id of a log that got no answer yet
  let tries = 0; // how often a log arrived at the server
  let isBusy = false;
  let isCut = false;

  const log = make('button', { class: 'button main', type: 'button' }, 'Log a chore');
  const told = make('p', { class: 'told' }, '3 pts');
  const kept = make('p', { class: 'kept' });
  const cut = make('button', { class: 'button cut', type: 'button' }, LOSE);
  const request = makeWire('request', 'log + id');
  const answer = makeWire('answer', 'answer');
  const look = make('li', {}, 'Is this id in the table?');
  const save = make('li', {}, 'No: save it');
  const find = make('li', {}, 'Yes: use the saved one');
  const body = make('tbody', {});
  const count = make('p', { class: 'count-rows' });
  const status = make('p', { class: 'story', role: 'status' }, 'Nothing is sent yet.');

  function light(part) {
    for (const one of [look, save, find]) one.classList.toggle('is-on', one === part);
  }

  function showPhone(text) {
    told.textContent = text;
    kept.replaceChildren(...(waiting ? ['keeps the id ', make('code', {}, shorten(waiting))] : []));
    log.textContent = isBusy ? 'Sending…' : waiting ? 'Try again' : 'Log a chore';
    log.setAttribute('aria-disabled', isBusy);
  }

  function showTable(lit) {
    const shown = rows.slice(-ROOM);
    const cells = Array.from({ length: ROOM }, (_, index) => {
      const row = shown[index];
      const values = row ? [row.id, USER_ID, TASK_ID, shorten(row.requestId)] : ['', '', '', ''];
      return make(
        'tr',
        { class: row && row === lit && 'is-on' },
        ...values.map((value) => make('td', {}, String(value))),
      );
    });
    body.replaceChildren(...cells);
    const makeCount = (name, number) => make('span', {}, `${name} `, make('b', {}, String(number)));
    count.replaceChildren(makeCount('Tries', tries), ' ', makeCount('Chores saved', rows.length));
  }

  // What the server does with a log: it saves an id only once, and answers with the log in both cases.
  async function receive(requestId) {
    tries += 1;
    showTable();
    light(look);
    await wait(STEP_MS);
    const sentLog = rows.find((row) => row.requestId === requestId);
    if (sentLog) {
      light(find);
      showTable(sentLog);
      status.textContent = 'This id is in the table already. So there is no new row, and the first log goes back.';
    } else {
      const row = { id: rows.length + 1, requestId };
      rows.push(row);
      light(save);
      showTable(row);
      status.textContent = 'The id is new, so the server saves one row, and answers.';
    }
    await wait(STEP_MS);
  }

  // Gives false when the answer got lost: the wire was cut when it came to the middle.
  async function sendAnswer() {
    answer.packet.textContent = 'saved';
    await send(answer.packet, 0, 0.5, ANSWER_MS / 2);
    if (!isCut) await send(answer.packet, 0.5, 1, ANSWER_MS / 2);
    const hasArrived = !isCut || answer.packet.style.getPropertyValue('--at') === '1';
    hide(answer.packet);
    return hasArrived;
  }

  async function sendLog() {
    if (isBusy) return;
    isBusy = true;
    const isRetry = waiting !== null;
    waiting ??= newRequestId();
    showPhone(isRetry ? 'Sending it again' : 'On its way');
    status.textContent = isRetry
      ? 'The app sends the same log again, with the same id.'
      : 'The app gives this log a random id, and sends it.';
    request.packet.textContent = shorten(waiting);
    await send(request.packet, 0, 1, REQUEST_MS);
    hide(request.packet);
    await receive(waiting);
    const hasArrived = await sendAnswer();
    light(null);
    showTable();
    isBusy = false;
    if (hasArrived) waiting = null;
    showPhone(hasArrived ? '+3 pts' : 'Not logged: no connection.');
    status.textContent = hasArrived
      ? 'The answer is here. This log counts once.'
      : 'The answer got lost. The chore is saved, but the phone does not know it. Try again.';
  }

  log.addEventListener('click', sendLog);
  cut.addEventListener('click', () => {
    isCut = !isCut;
    cut.textContent = isCut ? 'Fix the signal' : LOSE;
    answer.element.toggleAttribute('data-cut', isCut);
  });

  showPhone('3 pts');
  showTable();

  const head = make(
    'tr',
    {},
    ...['id', 'userId', 'taskId', 'requestId'].map((name) => make('th', { scope: 'col' }, name)),
  );
  return {
    parts: [
      make(
        'div',
        { class: 'station phone' },
        make('h5', {}, 'The phone'),
        make('p', { class: 'chore' }, 'Take out the trash'),
        told,
        kept,
        log,
      ),
      make('div', { class: 'wires' }, request.element, answer.element, cut),
      make('div', { class: 'station server' }, make('h5', {}, 'The server'), make('ul', {}, look, save, find)),
      make('div', { class: 'link', 'aria-hidden': 'true' }),
      make(
        'div',
        { class: 'station' },
        make('h5', {}, 'The table'),
        make('table', {}, make('thead', {}, head), body),
        count,
      ),
      status,
    ],
  };
}
