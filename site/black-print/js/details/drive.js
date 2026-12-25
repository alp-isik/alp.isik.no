// The detail of Pull the Lever: the whole drive of the tram, worked out before it starts. The lever picks the track, and
// the ruler goes through the drive. The rules and the numbers are those of the game: the tracks (scene/geometry.js), the
// speed (scene/motion/timing.js) and the wheels on the rails (scene/tram/tramPose.js). All lengths are in its pixels.
import { make, prefersCalm } from '../make.js';
import { circle, line, paint } from '../shapes.js';
import { makeScale } from './frame.js';

const TRACK_Y = { main: 315, side: 485 };
const [WAIT_X, STOP_X] = [470, 1972];
// The side track leaves the main track here, on a curve: start, two control points, end.
const BRANCH_X = 692;
const CURVE = [
  [BRANCH_X, TRACK_Y.main],
  [BRANCH_X + 195, TRACK_Y.main],
  [BRANCH_X + 195, TRACK_Y.side],
  [BRANCH_X + 355, TRACK_Y.side],
];
const TOP_SPEED = 900; // in a second
const POWER = 1800; // how much faster it gets in a second, and how it brakes
const LEVER_SECONDS = 0.4; // the tram waits until the lever is over
const WHEEL_BASE = 240; // from the last wheel to the first one
const NEAR_RAIL = 22; // from the middle of the track
const SAMPLES = 90; // the browser gets this many steps of the drive, and draws what is between them
const SLEEPER_STEP = 60;

const LONGEST = 3; // the ruler, in seconds
const MOST_TURN = 45; // the top of the picture, for the line of the turn, in degrees
// What the drawing shows. A narrow one shows only a part of it, and follows the tram, as the camera of the game does.
const SCENE = { left: 270, width: 1890, top: 162, height: 372 };
const [NARROW, NARROW_WIDTH] = [700, 1000];

// The tram from its side, from the middle between its wheels. The windows stand where the painted tram has them.
const WINDOWS = [0.151, 0.252, 0.358, 0.547, 0.649, 0.755].map((share) => (share - 0.5) * 344);
const TRAM = [
  'M-168 -16V-112Q-168 -130 -150 -130H146Q160 -130 164 -112L170 -60V-16Z',
  'M-150 -130L-138 -142H132L146 -130M-168 -50H170M2 -130V-16',
  'M-52 -142L-20 -157L-46 -170M-62 -170H-30',
  ...WINDOWS.map((x) => `M${x.toFixed(0)} -106h31v36h-31z`),
].join('');

function getCurvePoints([a, b, c, d], count) {
  return Array.from({ length: count + 1 }, (_, index) => {
    const [t, k] = [index / count, 1 - index / count];
    return [0, 1].map(
      (axis) => k ** 3 * a[axis] + 3 * k * k * t * b[axis] + 3 * k * t * t * c[axis] + t ** 3 * d[axis],
    );
  });
}

// A way with the distance from its start to each of its points, so a place on it can be found by its distance.
function makeWay(points) {
  const distances = [0];
  points.slice(1).forEach(([x, y], index) => {
    distances.push(distances[index] + Math.hypot(x - points[index][0], y - points[index][1]));
  });
  return { points, distances, length: distances.at(-1) };
}

const WAYS = {
  main: makeWay([
    [WAIT_X, TRACK_Y.main],
    [STOP_X, TRACK_Y.main],
  ]),
  side: makeWay([[WAIT_X, TRACK_Y.main], ...getCurvePoints(CURVE, 60), [STOP_X, TRACK_Y.side]]),
};

// The place at a distance. Before its start and past its end the way goes straight on.
function getPlaceAt({ points, distances }, distance) {
  const after = distances.findIndex((one, index) => index > 0 && one >= distance);
  const index = after === -1 ? points.length - 1 : after;
  const [[x0, y0], [x1, y1]] = [points[index - 1], points[index]];
  const share = (distance - distances[index - 1]) / (distances[index] - distances[index - 1]);
  return [x0 + (x1 - x0) * share, y0 + (y1 - y0) * share];
}

// Both wheels stay on the rail, so the tram turns as the line between them.
function getPose(way, distance) {
  const [frontX, frontY] = getPlaceAt(way, distance + WHEEL_BASE / 2);
  const [backX, backY] = getPlaceAt(way, distance - WHEEL_BASE / 2);
  const direction = Math.atan2(frontY - backY, frontX - backX);
  return {
    x: (frontX + backX) / 2 - Math.sin(direction) * NEAR_RAIL,
    y: (frontY + backY) / 2 + Math.cos(direction) * NEAR_RAIL,
    turn: (direction * 180) / Math.PI,
  };
}

const RAMP_SECONDS = TOP_SPEED / POWER;
const RAMP_DISTANCE = (TOP_SPEED * RAMP_SECONDS) / 2;

// It speeds up, drives on at its top speed, and brakes the same way.
function getDrive(side) {
  const way = WAYS[side];
  const delay = side === 'side' ? LEVER_SECONDS : 0;
  const cruiseSeconds = (way.length - 2 * RAMP_DISTANCE) / TOP_SPEED;
  const driveSeconds = 2 * RAMP_SECONDS + cruiseSeconds;
  const getSpeed = (time) =>
    Math.max(0, Math.min(TOP_SPEED, POWER * (time - delay), POWER * (delay + driveSeconds - time)));
  const getDistance = (time) => {
    const seconds = Math.min(driveSeconds, Math.max(0, time - delay));
    const left = driveSeconds - seconds;
    if (seconds <= RAMP_SECONDS) return (POWER * seconds * seconds) / 2;
    if (left <= RAMP_SECONDS) return way.length - (POWER * left * left) / 2;
    return RAMP_DISTANCE + TOP_SPEED * (seconds - RAMP_SECONDS);
  };
  const samples = Array.from({ length: SAMPLES + 1 }, (_, index) => {
    const time = delay + (driveSeconds * index) / SAMPLES;
    const distance = getDistance(time);
    return { time, place: getPlaceAt(way, distance), turn: getPose(way, distance).turn };
  });
  return {
    end: delay + driveSeconds,
    corners: [0, RAMP_SECONDS, RAMP_SECONDS + cruiseSeconds, driveSeconds].map((time) => time + delay),
    samples,
    getSpeed,
    getPose: (time) => getPose(way, getDistance(time)),
  };
}

// Two rails and the sleepers under them, as one path for each.
function drawTrack(points) {
  const way = makeWay(points);
  const across = (distance, aside) => {
    const [x, y] = getPlaceAt(way, distance);
    const [[x0, y0], [x1, y1]] = [getPlaceAt(way, distance - 1), getPlaceAt(way, distance + 1)];
    const angle = Math.atan2(y1 - y0, x1 - x0);
    return [x - Math.sin(angle) * aside, y + Math.cos(angle) * aside];
  };
  const toPath = (places) => `M${places.map((place) => place.map((value) => value.toFixed(1)).join(' ')).join('L')}`;
  const steps = Array.from({ length: Math.ceil(way.length / 20) + 1 }, (_, index) => Math.min(way.length, index * 20));
  const sleepers = Array.from(
    { length: Math.floor(way.length / SLEEPER_STEP) },
    (_, index) => (index + 0.5) * SLEEPER_STEP,
  );
  return {
    rails: [-NEAR_RAIL, NEAR_RAIL].map((aside) => toPath(steps.map((step) => across(step, aside)))).join(''),
    sleepers: sleepers.map((step) => toPath([across(step, -34), across(step, 34)])).join(''),
  };
}

function makeTrack(points) {
  const { rails, sleepers } = drawTrack(points);
  return make(
    'g',
    { class: 'track-line' },
    make('path', { class: 'sleepers', d: sleepers }),
    make('path', { d: rails }),
  );
}

export function makeDrive() {
  const tracks = {
    main: makeTrack([
      [SCENE.left, TRACK_Y.main],
      [SCENE.left + SCENE.width, TRACK_Y.main],
    ]),
    side: makeTrack([...getCurvePoints(CURVE, 60), [SCENE.left + SCENE.width, TRACK_Y.side]]),
  };
  const steps = make('path', { class: 'steps-ahead' });
  const wheels = [-WHEEL_BASE / 2, WHEEL_BASE / 2].map((cx) => make('circle', { class: 'light', cx, cy: 0, r: 13 }));
  const tram = make('g', { class: 'tram' }, make('path', { d: TRAM }), ...wheels);
  const scene = make('svg', { class: 'lines scene', 'aria-hidden': 'true' }, tracks.side, tracks.main, steps, tram);

  const leverIcon = make(
    'svg',
    { viewBox: '0 0 64 48', 'aria-hidden': 'true' },
    make('g', { class: 'stick' }, make('path', { d: 'M32 38V12' }), make('circle', { cx: 32, cy: 9, r: 5 })),
    make('path', { class: 'base', d: 'M14 46V38Q14 34 18 34H46Q50 34 50 38V46Z' }),
  );
  const leverWord = make('span', {}, 'Pull the lever');
  const lever = make('button', { class: 'button main lever', type: 'button' }, leverIcon, leverWord);
  const makeReading = (name) => {
    const value = make('dd', {});
    return { value, element: make('div', {}, make('dt', {}, name), value) };
  };
  const [time, speed, turn] = ['Time', 'Speed', 'Turn'].map(makeReading);
  const graph = make('svg', { class: 'lines', 'aria-hidden': 'true' });
  const speedWord = make('span', {}, 'speed');
  const turnWord = make('span', {}, 'turn');
  const { element: ruler, slider } = makeScale({
    name: 'The time of the drive',
    max: LONGEST,
    gaps: LONGEST,
    small: 10,
    words: ['0 s', '1 s', '2 s', '3 s'],
  });
  let side = 'main';
  let drive = getDrive(side);
  let now = 0; // seconds after the lever
  let frame = 0;
  let isPlaying = false;

  function draw() {
    const pose = drive.getPose(now);
    const isNarrow = scene.clientWidth < NARROW;
    const width = isNarrow ? NARROW_WIDTH : SCENE.width;
    const most = SCENE.left + SCENE.width - width;
    const left = isNarrow ? Math.min(most, Math.max(SCENE.left, pose.x - width * 0.45)) : SCENE.left;
    scene.setAttribute('viewBox', `${left.toFixed(1)} ${SCENE.top} ${width} ${SCENE.height}`);
    tram.setAttribute(
      'transform',
      `translate(${pose.x.toFixed(1)} ${pose.y.toFixed(1)}) rotate(${pose.turn.toFixed(2)})`,
    );
    drawGraph();
  }

  // The speed and the turn over the time, with a line from the ruler up to where the drive is now.
  function drawGraph() {
    const { clientWidth: width, clientHeight: height } = graph;
    const foot = height - 1;
    const room = foot - 28;
    const toX = (at) => (at / LONGEST) * width;
    const toSpeedPoint = (at) => [toX(at), foot - (drive.getSpeed(at) / TOP_SPEED) * room];
    const toTurnPoint = ({ time, turn }) => [toX(time), foot - (turn / MOST_TURN) * room];
    const inCurve = drive.samples.filter(({ turn }) => turn > 0);
    const here = [toSpeedPoint(now), toTurnPoint({ time: now, turn: drive.getPose(now).turn })];
    paint(graph, [
      line('assembly', inCurve.length ? inCurve.map(toTurnPoint) : [[0, foot]]),
      line('strong', drive.corners.map(toSpeedPoint)),
      line('leader', [
        [toX(now), height],
        [toX(now), Math.min(here[0][1], here[1][1])],
      ]),
      circle('ring', here[1], 3.5),
      circle('light-glow', here[0], drive.getSpeed(now) > 0 ? 11 : 0),
      circle('light', here[0], 5),
    ]);
    const middle = toX((drive.corners[1] + drive.corners[2]) / 2);
    speedWord.style.left = `${middle}px`;
    const peak = drive.samples.reduce((most, sample) => (sample.turn > most.turn ? sample : most));
    const [peakX, peakY] = toTurnPoint(peak);
    turnWord.style.left = `${peakX}px`;
    turnWord.style.top = `${peakY}px`;
    turnWord.hidden = peak.turn === 0;
  }

  function setTime(value) {
    now = value;
    const pose = drive.getPose(now);
    time.value.textContent = `${now.toFixed(2)} s`;
    speed.value.textContent = `${Math.round(drive.getSpeed(now))} px/s`;
    turn.value.textContent = `${Math.round(pose.turn)}°`;
    slider.value = now;
    slider.setAttribute('aria-valuetext', [time, speed, turn].map(({ value }) => value.textContent).join(', '));
    draw();
  }

  function stopPlaying() {
    cancelAnimationFrame(frame);
    isPlaying = false;
  }

  function play() {
    stopPlaying();
    if (prefersCalm()) return setTime(drive.end);
    isPlaying = true;
    const began = performance.now();
    const step = (at) => {
      setTime(Math.min(drive.end, Math.max(0, at - began) / 1000));
      if (now < drive.end) frame = requestAnimationFrame(step);
      else isPlaying = false;
    };
    frame = requestAnimationFrame(step);
  }

  function setSide(value) {
    side = value;
    drive = getDrive(side);
    lever.toggleAttribute('data-pulled', side === 'side');
    leverWord.textContent = side === 'side' ? 'Put it back' : 'Pull the lever';
    for (const [name, track] of Object.entries(tracks)) track.toggleAttribute('data-taken', name === side);
    // One dot for each step: where the middle of the tram is then.
    steps.setAttribute('d', drive.samples.map(({ place: [x, y] }) => `M${x.toFixed(1)} ${y.toFixed(1)}h0`).join(''));
  }

  lever.addEventListener('click', () => {
    setSide(side === 'main' ? 'side' : 'main');
    play();
  });
  slider.addEventListener('input', () => {
    stopPlaying();
    setTime(slider.valueAsNumber);
  });

  setSide('main');
  setTime(0);

  return {
    parts: [
      scene,
      make(
        'div',
        { class: 'controls' },
        lever,
        make('dl', { class: 'readings' }, time.element, speed.element, turn.element),
      ),
      make('div', { class: 'over-time' }, make('div', { class: 'graph' }, graph, speedWord, turnWord), ruler),
    ],
    draw,
    // A drive that nobody sees any more is over.
    onHide() {
      if (!isPlaying) return;
      stopPlaying();
      setTime(drive.end);
    },
  };
}
