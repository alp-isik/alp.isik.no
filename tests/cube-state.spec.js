// The pieces of the puzzle cube: known facts about a real one, and a check that a mix can be solved.
import { expect, test } from '@playwright/test';
import {
  FIRST,
  ROTATIONS,
  apply,
  colorsOf,
  frontAt,
  isSolved,
  multiply,
  newMix,
  atFirst,
  placeOf,
  solved,
  turn,
  turnOf,
} from '../site/album/js/cube-state.js';

const play = (pieces, names) => names.split(' ').reduce((now, name) => turn(now, turnOf(name)), pieces);
const isSame = (a, b) => a.every((v, i) => v === b[i]);
const count = (pieces) => new Set(pieces.map((piece) => String(placeOf(piece)))).size;

/* ---- Can it be solved? A cube that was taken apart and put together in a wrong way cannot ---- */

const isCorner = ({ home }) => home.every(Boolean);
const isEdge = ({ home }) => home.filter(Boolean).length === 2;

// Odd or even: how many swaps of two pieces it takes to bring all of them home.
function isOdd(pieces) {
  const next = pieces.map((piece) => pieces.findIndex(({ home }) => isSame(home, placeOf(piece))));
  const seen = new Set();
  let swaps = 0;
  next.forEach((_, start) => {
    for (let i = start; !seen.has(i); i = next[i]) {
      seen.add(i);
      if (next[i] !== start) swaps++;
    }
  });
  return swaps % 2 === 1;
}

// The axis that counts for the twist of a piece at this place: up and down first, then front and back.
const mainAxis = (place) => [1, 2, 0].find((axis) => place[axis] !== 0);

// How far a piece is twisted at its place: 0 to 2 for a corner, 0 or 1 for an edge.
function twistOf(piece) {
  const place = placeOf(piece);
  const from = mainAxis(piece.home);
  const axis = apply(
    piece.turned,
    [0, 1, 2].map((i) => Number(i === from)),
  ).findIndex(Boolean);
  if (isEdge(piece)) return Number(axis !== mainAxis(place));
  const isMirrored = place[0] * place[1] * place[2] < 0;
  return ((isMirrored ? axis - 1 : 1 - axis) + 3) % 3;
}

// The turn of the whole cube that brings the six middles home.
function straighten(pieces) {
  const middles = pieces.filter((piece) => !isCorner(piece) && !isEdge(piece));
  const whole = ROTATIONS.find((r) => middles.every((piece) => isSame(apply(r, placeOf(piece)), piece.home)));
  return whole && pieces.map((piece) => ({ ...piece, turned: multiply(whole, piece.turned) }));
}

function canBeSolved(pieces) {
  const straight = straighten(pieces);
  if (!straight) return false;
  const [corners, edges] = [straight.filter(isCorner), straight.filter(isEdge)];
  const sum = (list) => list.reduce((total, piece) => total + twistOf(piece), 0);
  return isOdd(corners) === isOdd(edges) && sum(corners) % 3 === 0 && sum(edges) % 2 === 0;
}

// A piece that lies at the place of `other`, in one of the ways that are possible there.
const layAt = (piece, place, nth) => ({
  home: piece.home,
  turned: ROTATIONS.filter((r) => isSame(apply(r, piece.home), place))[nth],
});

test('a turn made four times is no turn, and one turn is not solved', () => {
  for (const letter of 'UDLRFBMES') {
    expect(isSolved(play(solved(), letter)), letter).toBe(false);
    expect(isSolved(play(solved(), `${letter} ${letter} ${letter} ${letter}`)), letter).toBe(true);
    expect(isSolved(play(solved(), `${letter} ${letter}'`)), letter).toBe(true);
  }
});

test("R U R' U' comes back after six times, R U after 105", () => {
  const rounds = (names) => {
    let pieces = play(solved(), names);
    let n = 1;
    for (; !isSolved(pieces); n++) pieces = play(pieces, names);
    return n;
  };
  expect(rounds("R U R' U'")).toBe(6);
  expect(rounds('R U')).toBe(105);
  // The three middle layers after each other turn the whole cube with the outer ones.
  expect(isSolved(play(solved(), "R M' L'"))).toBe(true);
  expect(isSolved(play(solved(), "U E' D'"))).toBe(true);
  expect(isSolved(play(solved(), "F S B'"))).toBe(true);
});

test('R brings the front up, U brings the front to the left', () => {
  const colorAt = (pieces, face, place) =>
    colorsOf(pieces.find((piece) => isSame(placeOf(piece), place))).find(([f]) => f === face)[1];
  expect(colorAt(play(solved(), 'R'), 'U', [1, -1, 0])).toBe('blue');
  expect(colorAt(play(solved(), 'U'), 'L', [-1, -1, 0])).toBe('blue');
  expect(colorAt(play(solved(), 'F'), 'R', [1, 0, 1])).toBe('white');
});

test('the letters go with the side that is in front', () => {
  expect([0, -32, -90, 180, 90, 360].map(frontAt)).toEqual(['F', 'F', 'R', 'B', 'L', 'F']);
  expect(turnOf('F', 'R')).toEqual(turnOf('R'));
  expect(turnOf('L', 'B')).toEqual(turnOf('R'));
  expect(turnOf('U', 'B')).toEqual(turnOf('U'));
});

test('a mix can be solved, and the same way back solves it', () => {
  for (let i = 0; i < 200; i++) {
    const moves = newMix();
    const mixed = moves.reduce(turn, solved());
    expect(canBeSolved(mixed)).toBe(true);
    expect(isSolved(mixed)).toBe(false);
    const back = moves.toReversed().map((move) => ({ ...move, quarters: -move.quarters }));
    expect(isSolved(back.reduce(turn, mixed))).toBe(true);
  }
});

test('the check finds a cube that was put together in a wrong way', () => {
  const pieces = solved();
  const at = (...home) => pieces.findIndex((piece) => isSame(piece.home, home));
  const [corner, edge, other] = [at(1, 1, 1), at(1, 1, 0), at(0, 1, 1)];
  const lay = (from, to, nth) => layAt(pieces[from], pieces[to].home, nth);
  const isSolvable = (...changes) =>
    canBeSolved(pieces.map((piece, i) => changes.find(([at]) => at === i)?.[1] ?? piece));

  for (const nth of [0, 1, 2]) {
    const isHome = isSame(lay(corner, corner, nth).turned, pieces[corner].turned);
    expect(isSolvable([corner, lay(corner, corner, nth)]), 'one twisted corner').toBe(isHome);
  }
  for (const nth of [0, 1]) {
    const isHome = isSame(lay(edge, edge, nth).turned, pieces[edge].turned);
    expect(isSolvable([edge, lay(edge, edge, nth)]), 'one flipped edge').toBe(isHome);
    for (const second of [0, 1])
      expect(isSolvable([edge, lay(edge, other, nth)], [other, lay(other, edge, second)]), 'two swapped edges').toBe(
        false,
      );
  }
});

test('the first cube can be solved, and its front shows the colors of its list', () => {
  const pieces = atFirst();
  expect(pieces.every(Boolean)).toBe(true);
  expect(count(pieces)).toBe(26);
  expect(canBeSolved(pieces)).toBe(true);
  expect(isSolved(pieces)).toBe(false);
  const front = pieces.filter((piece) => placeOf(piece)[2] === 1);
  const seen = front.map((piece) => [
    placeOf(piece)[1] * 3 + placeOf(piece)[0] + 4,
    colorsOf(piece)
      .find(([face]) => face === 'F')[1][0]
      .toUpperCase(),
  ]);
  expect(
    seen
      .sort(([a], [b]) => a - b)
      .map(([, color]) => color)
      .join(''),
  ).toBe(FIRST.F.tiles.replaceAll(' ', ''));
});
