// The puzzle cube without its looks: 26 pieces, the turns, and the question "is it solved".
//
// The axes are the ones of CSS: x goes to the right, y down, z to the viewer. The cube reaches from -1 to 1.
// A piece keeps its home, a place such as [1, -1, 0], and all the turns it made, as one 3 x 3 matrix. Its place now is that matrix times its home.

// The face that a direction belongs to, and the color of that face when the cube is solved.
export const FACES = {
  U: { way: [0, -1, 0], color: 'white' },
  D: { way: [0, 1, 0], color: 'yellow' },
  F: { way: [0, 0, 1], color: 'blue' },
  B: { way: [0, 0, -1], color: 'green' },
  L: { way: [-1, 0, 0], color: 'red' },
  R: { way: [1, 0, 0], color: 'orange' },
};

const NONE = [1, 0, 0, 0, 1, 0, 0, 0, 1];
const STEPS = [-1, 0, 1];
const HOMES = STEPS.flatMap((x) => STEPS.flatMap((y) => STEPS.map((z) => [x, y, z]))).filter((home) =>
  home.some(Boolean),
);

const isSame = (a, b) => a.every((v, i) => v === b[i]);
const dot = (a, b) => a.reduce((sum, v, i) => sum + v * b[i], 0);

export const apply = (m, [x, y, z]) => [0, 3, 6].map((row) => m[row] * x + m[row + 1] * y + m[row + 2] * z);
export const multiply = (a, b) =>
  [0, 3, 6].flatMap((row) =>
    [0, 1, 2].map((col) => a[row] * b[col] + a[row + 1] * b[col + 3] + a[row + 2] * b[col + 6]),
  );

// The same matrix as rotateX, rotateY and rotateZ in CSS. Axis: 0 is x, 1 is y, 2 is z.
export function rotation(axis, degrees) {
  const angle = (degrees * Math.PI) / 180;
  const [c, s] = [Math.cos(angle), Math.sin(angle)];
  return [
    [1, 0, 0, 0, c, -s, 0, s, c],
    [c, 0, s, 0, 1, 0, -s, 0, c],
    [c, -s, 0, s, c, 0, 0, 0, 1],
  ][axis];
}
const quarter = (axis, quarters) => rotation(axis, quarters * 90).map((v) => Math.round(v) + 0); // + 0: no -0

// All 24 ways a piece can lie.
export const ROTATIONS = [0, 1, 2, 3].flatMap((q) =>
  [...[0, 1, 2, 3].map((side) => quarter(1, side)), ...[1, 3].map((side) => quarter(0, side))].map((tilt) =>
    multiply(tilt, quarter(2, q)),
  ),
);

export const solved = () => HOMES.map((home) => ({ home, turned: NONE }));
export const placeOf = (piece) => apply(piece.turned, piece.home);

// Turns one layer (-1, 0 or 1 on its axis) by a number of quarters.
export function turn(pieces, { axis, layer, quarters }) {
  const step = quarter(axis, quarters);
  return pieces.map((piece) =>
    placeOf(piece)[axis] === layer ? { ...piece, turned: multiply(step, piece.turned) } : piece,
  );
}

// A turn by its usual letter, as seen from the side of that face: R is clockwise, R' the other way.
// M, E and S are the middle layers, and go the way of L, D and F. `front` is the face that somebody has in front of them.
const MIDDLES = { M: 'L', E: 'D', S: 'F' };
const AROUND = ['F', 'R', 'B', 'L'];
export const LETTERS = 'UDLRFBMES';
export const frontAt = (yaw) => AROUND[((Math.round(-yaw / 90) % 4) + 4) % 4];
export function turnOf(name, front = 'F') {
  const letter = name[0];
  const like = MIDDLES[letter] ?? letter;
  const place = AROUND.indexOf(like);
  const { way } = FACES[place < 0 ? like : AROUND[(place + AROUND.indexOf(front)) % 4]];
  const axis = way.findIndex(Boolean);
  return { axis, layer: letter in MIDDLES ? 0 : way[axis], quarters: name.endsWith("'") ? -way[axis] : way[axis] };
}

// The colors of a piece now: a list of [face, color].
export function colorsOf({ home, turned }) {
  return Object.values(FACES)
    .filter(({ way }) => dot(way, home) > 0)
    .map(({ way, color }) => {
      const now = apply(turned, way);
      return [Object.keys(FACES).find((face) => isSame(FACES[face].way, now)), color];
    });
}

// Each side has one color. It does not matter how the whole cube lies.
export function isSolved(pieces) {
  const colors = pieces.flatMap(colorsOf);
  return Object.keys(FACES).every((face) => new Set(colors.filter(([f]) => f === face).map(([, c]) => c)).size === 1);
}

/* ---- The cube on the desk, and a new mix ---- */

// The cube as it lies on the desk when the page opens: a mix that can be solved.
// Each side is read row by row as on an unfolded cube, with the first letter of each color: `across` goes to the right, `down` to the next row.
export const FIRST = {
  U: { across: [1, 0, 0], down: [0, 0, 1], tiles: 'RYO GWG OBY' },
  F: { across: [1, 0, 0], down: [0, 1, 0], tiles: 'WYR OBG BWY' },
  D: { across: [1, 0, 0], down: [0, 0, -1], tiles: 'OBG RYB BGR' },
  L: { across: [0, 0, 1], down: [0, 1, 0], tiles: 'GOG WRB RWY' },
  R: { across: [0, 0, -1], down: [0, 1, 0], tiles: 'GRW YOY ORW' },
  B: { across: [-1, 0, 0], down: [0, 1, 0], tiles: 'BOW RGO BWY' },
};

// Its color at a place, on one of the faces.
function firstAt(place, face) {
  const { across, down, tiles } = FIRST[face];
  return tiles.split(' ')[dot(down, place) + 1][dot(across, place) + 1];
}

// Each piece lies where its colors are.
export function atFirst() {
  const fits = (piece) =>
    colorsOf(piece).every(([face, color]) => firstAt(placeOf(piece), face) === color[0].toUpperCase());
  return HOMES.map((home) => ROTATIONS.map((turned) => ({ home, turned })).find(fits));
}

// 24 turns, never two on the same axis after each other, so none takes back the one before.
export function newMix(random = Math.random) {
  const moves = [];
  while (moves.length < 24) {
    const move = turnOf('UDLRFB'[Math.floor(random() * 6)] + (random() < 0.5 ? "'" : ''));
    if (move.axis !== moves.at(-1)?.axis) moves.push(move);
  }
  return moves;
}
