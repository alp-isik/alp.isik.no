// The puzzle cube on the desk, as the visitor left it. Its picture is painted (scripts/pictures/desk.py makes it), so its
// tiles are only laid in a new order: the picture of the first cube has every color on the top and on the side.
import { atFirst, colorsOf, multiply, placeOf, rotation } from './cube-state.js';

// Straight, seen from above: a square top, and under it the three layers.
export const ON_DESK = { yaw: 0, pitch: -73 };
export const matrixOf = ({ yaw, pitch }) => multiply(rotation(0, pitch), rotation(1, yaw));

const STEPS = [-1, 0, 1];
// The places in sight, row by row: nine on the top, then nine on the front.
const PLACES = [
  ...STEPS.flatMap((z) => STEPS.map((x) => `U ${[x, -1, z]}`)),
  ...STEPS.flatMap((y) => STEPS.map((x) => `F ${[x, y, 1]}`)),
];
function tilesOf(pieces) {
  const colors = new Map(
    pieces.flatMap((piece) => colorsOf(piece).map(([face, color]) => [`${face} ${placeOf(piece)}`, color])),
  );
  return PLACES.map((place) => colors.get(place));
}
const FIRST_TILES = tilesOf(atFirst());

let newest = 0; // counts the calls of layDown
let first = null; // the two pictures that came with the page
async function load(src) {
  const image = Object.assign(new Image(), { src });
  await image.decode();
  return image;
}

// room: how much of the picture lies around the cube for its shadow, on each side, as a part of the width.
function lay(picture, room, tiles) {
  const canvas = document.createElement('canvas');
  canvas.width = picture.naturalWidth;
  canvas.height = picture.naturalHeight;
  const pen = canvas.getContext('2d');
  pen.drawImage(picture, 0, 0);
  const pad = Math.round(room * canvas.width);
  const wide = (canvas.width - 2 * pad) / 3; // a tile of the top is as high as it is wide
  const low = (canvas.height - 2 * pad) / 3 - wide; // a tile of the front
  const boxOf = (spot) => {
    const row = Math.floor(spot / 3);
    const isTop = row < 3;
    return [
      pad + (spot % 3) * wide + 1,
      pad + (isTop ? row * wide : 3 * wide + (row - 3) * low) + 1,
      wide - 2,
      (isTop ? wide : low) - 2,
    ];
  };
  pen.globalCompositeOperation = 'source-atop'; // the round corners at the outline stay
  tiles.forEach((color, spot) => {
    if (color === FIRST_TILES[spot]) return;
    const from = spot < 9 ? FIRST_TILES.indexOf(color) : FIRST_TILES.indexOf(color, 9);
    pen.drawImage(picture, ...boxOf(from), ...boxOf(spot));
  });
  return new Promise((done) => canvas.toBlob((blob) => done(URL.createObjectURL(blob)), 'image/webp', 0.95));
}

// Puts the cube as it is now in the two pictures on the desk. Ready when it shows.
export async function layDown(button, pieces) {
  const mine = ++newest;
  const img = button.querySelector('img');
  first ??= { day: img.dataset.day, night: img.dataset.night };
  const style = getComputedStyle(button);
  const room = style.getPropertyValue('--p') / style.getPropertyValue('--iw');
  const tiles = tilesOf(pieces);
  const [day, night] = await Promise.all(
    [first.day, first.night].map(async (src) => lay(await load(src), room, tiles)),
  );
  // The cube was put down again in the meantime: that picture is the right one.
  if (mine !== newest) return [day, night].forEach((src) => URL.revokeObjectURL(src));
  const old = [img.dataset.day, img.dataset.night];
  // The switch for day and night reads the same two names.
  Object.assign(img.dataset, { day, night });
  img.src = img.dataset[document.documentElement.dataset.theme];
  await img.decode();
  old.filter((src) => src.startsWith('blob:')).forEach((src) => URL.revokeObjectURL(src));
}
