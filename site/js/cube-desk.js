// The puzzle cube as it lies on the desk: the same drawing as the large one, small, and in the light of the desk.
// scripts/pictures/cube.js makes the first pictures with it. Later the page makes its own, so the cube lies there as the visitor left it.
import { edgesOf, makePainter } from './cube-draw.js';
import { multiply, rotation } from './cube-state.js';

// Straight, seen from above: the top lies flat to the eye, and the three layers stand under it.
export const ON_DESK = { yaw: 0, pitch: -70 };
const EYE = 1000; // so far away that there is no perspective: its sides are straight, like all things on the desk
export const matrixOf = ({ yaw, pitch }) => multiply(rotation(0, pitch), rotation(1, yaw));

const small = document.createElement('canvas');
let paint = null;

// The cube on a canvas of its own, cut at its edges. light: 'day-desk' or 'night-desk'. Nothing when the browser cannot draw it.
export function drawForDesk(pieces, light, width) {
  if (!paint || small.getContext('webgl2').isContextLost()) paint = makePainter(small);
  if (!paint) return null;
  const look = matrixOf(ON_DESK);
  const { left, right, top, bottom } = edgesOf(1, look, EYE);
  const side = Math.round(width / (right - left));
  paint({ pieces, look, light, side, eye: EYE });
  const cut = document.createElement('canvas');
  cut.width = width;
  cut.height = Math.round((bottom - top) * side);
  cut.getContext('2d').drawImage(small, -(0.5 + left) * side, -(0.5 + top) * side);
  return cut;
}

let first = null; // the pictures that came with the page. Their shadows stay
async function load(src) {
  const image = Object.assign(new Image(), { src });
  await image.decode();
  return image;
}

// Puts the cube as it is now in the two pictures on the desk. Ready when it shows.
export async function layDown(button, pieces) {
  const img = button.querySelector('img');
  first ??= { day: img.dataset.day, night: img.dataset.night };
  const style = getComputedStyle(button);
  const room = style.getPropertyValue('--p') / style.getPropertyValue('--iw'); // for the shadow, on each side
  const old = [img.dataset.day, img.dataset.night];
  const [day, night] = await Promise.all(
    ['day', 'night'].map(async (time) => {
      const picture = await load(first[time]);
      const canvas = document.createElement('canvas');
      canvas.width = picture.naturalWidth;
      canvas.height = picture.naturalHeight;
      const pen = canvas.getContext('2d');
      const pad = Math.round(room * canvas.width);
      pen.drawImage(picture, 0, 0);
      pen.drawImage(drawForDesk(pieces, `${time}-desk`, canvas.width - 2 * pad), pad, pad);
      const blob = await new Promise((done) => canvas.toBlob(done, 'image/webp', 0.92));
      return URL.createObjectURL(blob);
    }),
  );
  // The switch for day and night reads the same two names.
  Object.assign(img.dataset, { day, night });
  img.src = img.dataset[document.documentElement.dataset.theme];
  await img.decode();
  old.filter((src) => src.startsWith('blob:')).forEach((src) => URL.revokeObjectURL(src));
}
