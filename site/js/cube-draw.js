// Draws the puzzle cube with WebGL, and says which tile lies under a pointer.
//
// All pieces share one shape: a black block with round edges. The tiles are not shapes of their own: the shader
// paints them on the block, and they bend down with its edges. The light stays where it is while the cube turns.
import { FACES, apply, multiply, placeOf, rotation } from './cube-state.js';

const EYE = 12; // from the middle of the cube to the eye, in the hand. One piece is 1 wide
const LENS = 0.375; // for each step that the eye is away. With this the cube fits in the canvas at every angle
const HALF = 1.5; // half of the cube
const ROUND = 0.085; // the edges of a piece
const BLACK = [0, 0, 0, 0];

// The colors of the painting on the desk.
const COLORS = {
  white: [0.93, 0.915, 0.89, 1],
  yellow: [0.9, 0.745, 0.17, 1],
  red: [0.79, 0.2, 0.225, 1],
  orange: [0.89, 0.52, 0.225, 1],
  blue: [0.21, 0.435, 0.79, 1],
  green: [0.24, 0.62, 0.25, 1],
};

// By day the light comes from the window at the upper left, at night from the lamp at the upper right, as in the pictures of the desk.
const LIGHT = {
  day: { sun: [-0.42, -0.56, 0.71], tint: [1, 1, 1] },
  night: { sun: [0.46, -0.54, 0.7], tint: [0.9, 0.79, 0.64] },
  // On the desk it is a small thing among the others: by day a little calmer, at night far from the lamp.
  'day-desk': { sun: [-0.42, -0.56, 0.71], tint: [0.95, 0.94, 0.92] },
  'night-desk': { sun: [0.46, -0.54, 0.7], tint: [0.5, 0.4, 0.28] },
};

const VERTEX = `#version 300 es
in vec3 place;
in vec3 normal;
in vec3 spot; // across and down on its face, from -0.5 to 0.5, and the number of the face
uniform mat3 view;
uniform vec3 home;
uniform float size;
uniform float eye;
uniform vec4 tiles[6];
out vec3 facing;
out vec2 at;
out vec4 tile;
void main() {
  vec3 p = view * (place * size + home);
  float away = eye - p.z;
  float lens = eye * ${LENS};
  // Nothing of the cube is more than 4 in front of its middle or behind it.
  gl_Position = vec4(p.x * lens, -p.y * lens, (eye * away - eye * eye + 16.0) / 4.0, away);
  facing = view * normal;
  at = spot.xy;
  tile = tiles[int(spot.z)];
}`;

const FRAGMENT = `#version 300 es
precision highp float;
in vec3 facing;
in vec2 at;
in vec4 tile;
uniform vec3 sun;
uniform vec3 tint;
out vec4 color;
// How far a point lies outside of a square with round corners. Below 0 it is inside.
float outside(vec2 p, float reach, float corner) {
  vec2 q = abs(p) - reach + corner;
  return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - corner;
}
float grain(vec2 p) {
  return fract(sin(dot(floor(p * 70.0), vec2(12.99, 78.23))) * 43758.55) - 0.5;
}
void main() {
  vec3 n = normalize(facing);
  float light = 0.6 + 0.5 * max(dot(n, sun), 0.0);
  float shine = pow(max(dot(n, normalize(sun + vec3(0.0, 0.0, 1.0))), 0.0), 26.0);
  float edge = outside(at, 0.468, 0.105);
  float soft = max(fwidth(edge), 0.001);
  float onTile = tile.a * (1.0 - smoothstep(-soft, soft, edge));
  float rim = 1.0 - 0.3 * smoothstep(-0.018, 0.0, edge);
  vec3 paint = tile.rgb * (light + grain(at) * 0.022) * rim + shine * 0.07;
  vec3 body = vec3(0.045) * light + shine * 0.05;
  color = vec4(mix(body, paint, onTile) * tint, 1.0);
}`;

/* ---- The shape of a piece ---- */

function buildBlock() {
  // Lines across a face: close together at the round edges, none in the flat middle.
  const flat = 0.5 - ROUND;
  const bend = [0, 1, 2, 3, 4].map((i) => flat + (ROUND * i) / 4);
  const lines = [...bend.map((v) => -v).reverse(), ...bend];
  const n = lines.length;
  const points = [];
  const corners = [];
  Object.values(FACES).forEach(({ way }, face) => {
    const axis = way.findIndex(Boolean);
    const first = face * n * n;
    for (const v of lines)
      for (const u of lines) {
        const p = [0, 0, 0];
        p[axis] = way[axis] / 2;
        p[(axis + 1) % 3] = u;
        p[(axis + 2) % 3] = v;
        const inner = p.map((c) => Math.min(flat, Math.max(-flat, c)));
        const out = p.map((c, i) => c - inner[i]);
        const normal = out.map((c) => c / Math.hypot(...out));
        points.push(...inner.map((c, i) => c + normal[i] * ROUND), ...normal, u, v, face);
      }
    for (let row = 0; row < n - 1; row++)
      for (let col = 0; col < n - 1; col++) {
        const i = first + row * n + col;
        corners.push(i, i + 1, i + n, i + 1, i + n + 1, i + n);
      }
  });
  return { points: new Float32Array(points), corners: new Uint16Array(corners) };
}

/* ---- The painter ---- */

function compile(gl) {
  const program = gl.createProgram();
  for (const [type, code] of [
    [gl.VERTEX_SHADER, VERTEX],
    [gl.FRAGMENT_SHADER, FRAGMENT],
  ]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, code);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  return program;
}

// Gets the graphics card ready. Gives back a function that draws one picture, or nothing when the browser cannot do it.
export function makePainter(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true });
  if (!gl) return null;
  const program = compile(gl);
  gl.useProgram(program);
  const block = buildBlock();
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, block.points, gl.STATIC_DRAW);
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, block.corners, gl.STATIC_DRAW);
  ['place', 'normal', 'spot'].forEach((name, i) => {
    const where = gl.getAttribLocation(program, name);
    gl.enableVertexAttribArray(where);
    gl.vertexAttribPointer(where, 3, gl.FLOAT, false, 36, i * 12);
  });
  gl.enable(gl.DEPTH_TEST);
  const [view, home, size, far, tiles, sun, tint] = ['view', 'home', 'size', 'eye', 'tiles', 'sun', 'tint'].map(
    (name) => gl.getUniformLocation(program, name),
  );

  const drawBlock = (matrix, place, scale, colors) => {
    gl.uniformMatrix3fv(view, true, matrix);
    gl.uniform3fv(home, place);
    gl.uniform1f(size, scale);
    gl.uniform4fv(tiles, colors);
    gl.drawElements(gl.TRIANGLES, block.corners.length, gl.UNSIGNED_SHORT, 0);
  };
  const noTiles = Array(6).fill(BLACK).flat();

  // turning: the layer that is on its way, { axis, layer, angle }, or nothing.
  // light: one of LIGHT. side: how many pixels the canvas gets on each side.
  // eye: how far away it is.
  return ({ pieces, turning, look, light, side, eye = EYE }) => {
    if (canvas.width !== side) canvas.width = canvas.height = side;
    gl.viewport(0, 0, side, side);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniform1f(far, eye);
    gl.uniform3fv(sun, LIGHT[light].sun);
    gl.uniform3fv(tint, LIGHT[light].tint);
    const turned = turning && multiply(look, rotation(turning.axis, turning.angle));
    for (const piece of pieces) {
      const isTurning = turning && placeOf(piece)[turning.axis] === turning.layer;
      const colors = Object.values(FACES).flatMap(({ way, color }) =>
        way.some((v, i) => v && v === piece.home[i]) ? COLORS[color] : BLACK,
      );
      drawBlock(multiply(isTurning ? turned : look, piece.turned), piece.home, 1, colors);
    }
    drawBlock(look, [0, 0, 0], 1.9, noTiles); // the core, so no light falls through between the pieces
  };
}

/* ---- From the screen to the cube and back ---- */

const back = (m, p) => apply([m[0], m[3], m[6], m[1], m[4], m[7], m[2], m[5], m[8]], p);

// The point of the cube under a spot of the screen, and the direction that its face looks to. Nothing next to the cube.
export function pointAt(canvas, look, x, y) {
  const { left, top, width } = canvas.getBoundingClientRect();
  const scale = 2 / width / (LENS * EYE);
  const eye = back(look, [0, 0, EYE]);
  const ray = back(look, [(x - left - width / 2) * scale, (y - top - width / 2) * scale, -1]);
  // A ray along a face never meets it: a tiny step off keeps the numbers finite.
  const way = ray.map((r) => r || 1e-9);
  // It goes in through the last of the three near planes. It left a far one before that: it misses the cube.
  const near = way.map((r, i) => (-Math.sign(r) * HALF - eye[i]) / r);
  const far = way.map((r, i) => (Math.sign(r) * HALF - eye[i]) / r);
  const hit = Math.max(...near);
  if (hit > Math.min(...far)) return null;
  const axis = near.indexOf(hit);
  return {
    point: eye.map((e, i) => e + way[i] * hit),
    face: way.map((r, i) => (i === axis ? -Math.sign(r) : 0)),
  };
}

// Where a point of the cube is on a canvas of this width, from its middle.
export function onScreen(width, look, point, eye = EYE) {
  const [x, y, z] = apply(look, point);
  const scale = (width / 2) * ((LENS * eye) / (eye - z));
  return [x * scale, y * scale];
}

// How far the cube reaches on a canvas of this width, from its middle. Each corner of the cube is a small ball.
export function edgesOf(width, look, eye = EYE) {
  const ends = [-1, 1].map((v) => v * (HALF - ROUND));
  const balls = ends.flatMap((x) => ends.flatMap((y) => ends.map((z) => [x, y, z])));
  const reach = balls.map((ball) => {
    const [x, y] = onScreen(width, look, ball, eye);
    const radius = (ROUND * width * LENS * eye) / 2 / (eye - apply(look, ball)[2]);
    return { left: x - radius, right: x + radius, top: y - radius, bottom: y + radius };
  });
  return {
    left: Math.min(...reach.map((r) => r.left)),
    right: Math.max(...reach.map((r) => r.right)),
    top: Math.min(...reach.map((r) => r.top)),
    bottom: Math.max(...reach.map((r) => r.bottom)),
  };
}
