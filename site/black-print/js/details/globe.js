// The detail of Meanwhile: the globe with the light of this moment, and the way of the sun over one city from midnight to
// midnight. A drag turns the globe, and the ruler moves the hour. The globe is seen from so far away that half of the Earth
// shows.
import { make, prefersCalm } from '../make.js';
import { circle, line, paint } from '../shapes.js';
import { makeScale } from './frame.js';
import { LAND, STEP } from './land.js';
import { cos, DAY_MS, getSunDay, getSunHeight, getSunPoint, HOUR_MS, sin, toDegrees, toHalfTurn } from './sun.js';

// Cities all around the Earth, so at each moment some have day and some have night.
const CITIES = [
  { name: 'Oslo', latitude: 59.91, longitude: 10.75, timeZone: 'Europe/Oslo' },
  { name: 'London', latitude: 51.51, longitude: -0.13, timeZone: 'Europe/London' },
  { name: 'Paris', latitude: 48.85, longitude: 2.35, timeZone: 'Europe/Paris' },
  { name: 'Istanbul', latitude: 41.01, longitude: 28.95, timeZone: 'Europe/Istanbul' },
  { name: 'Tokyo', latitude: 35.69, longitude: 139.69, timeZone: 'Asia/Tokyo' },
  { name: 'New York', latitude: 40.71, longitude: -74.01, timeZone: 'America/New_York' },
  { name: 'Sydney', latitude: -33.87, longitude: 151.21, timeZone: 'Australia/Sydney' },
];
// The sky still has light while the sun is less than this under the horizon (DUSK_DEGREES in the app).
const TWILIGHT = 6;
// A place in the north stands this far above the middle of the ball. In the south the view goes half the way down.
const ABOVE_MIDDLE = 35;
const SOUTH_SHARE = 0.5;
// The globe turns up and down only this far, so north stays up.
const MOST_TILT = 70;
const GLIDE_MS = 800;
// A press that moves less than this is a click, and it picks a city that is this near. In pixels.
const CLICK = 5;
const NEAR = 24;
const MINUTE_MS = 60 * 1000;
// The heights with a line in the way of the sun, in degrees.
const HEIGHTS = [60, 30, -30, -60];

const toVector = (latitude, longitude) => [
  cos(latitude) * cos(longitude),
  cos(latitude) * sin(longitude),
  sin(latitude),
];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];

// The dots of the land, in the order in which scripts/globe/make-land.py wrote them.
function getLandDots() {
  const bits = Uint8Array.from(atob(LAND), (letter) => letter.charCodeAt(0));
  const dots = [];
  let place = 0;
  for (let latitude = 90 - STEP / 2; latitude > -90; latitude -= STEP) {
    const count = Math.floor((360 / STEP) * cos(latitude) + 0.5);
    for (let index = 0; index < count; index += 1, place += 1) {
      const isLand = (bits[place >> 3] >> (place & 7)) & 1;
      if (isLand) dots.push(toVector(latitude, -180 + (360 * (index + 0.5)) / count));
    }
  }
  return dots;
}

// One line each hour from pole to pole, and one each 30 degrees around.
function getGrid() {
  const range = (from, to, step) => Array.from({ length: (to - from) / step + 1 }, (_, index) => from + index * step);
  return [
    ...range(-180, 165, 15).map((longitude) => range(-90, 90, 5).map((latitude) => toVector(latitude, longitude))),
    ...range(-60, 60, 30).map((latitude) => range(-180, 180, 5).map((longitude) => toVector(latitude, longitude))),
  ];
}

// The line on the Earth where the sun stands at one height: a circle around the point under the sun.
function getLineOfHeight({ latitude, longitude }, height) {
  const sun = toVector(latitude, longitude);
  const east = toVector(0, longitude + 90);
  const north = toVector(latitude + 90, longitude);
  return Array.from({ length: 91 }, (_, index) =>
    sun.map(
      (value, axis) => value * sin(height) + cos(height) * (east[axis] * cos(index * 4) + north[axis] * sin(index * 4)),
    ),
  );
}

function getClockAhead(timeZone, time) {
  const name = new Intl.DateTimeFormat('en-US', { timeZone, timeZoneName: 'longOffset' }).format(time);
  const [, sign, hours, minutes] = /GMT([+-])(\d+):(\d+)/.exec(name) ?? [null, '+', 0, 0];
  return Number(`${sign}1`) * (Number(hours) + Number(minutes) / 60);
}

function toClock(hour) {
  const minutes = Math.round(hour * 60) % (24 * 60);
  return [Math.floor(minutes / 60), minutes % 60].map((part) => String(part).padStart(2, '0')).join(':');
}

const sayHeight = (height) => `${Math.abs(height).toFixed(1)}° ${height < 0 ? 'below' : 'above'} the horizon`;

export function makeGlobe() {
  const canvas = make('canvas', { 'aria-hidden': 'true' });
  const cityButtons = CITIES.map((city) => {
    const button = make('button', { type: 'button', 'aria-pressed': 'false' }, city.name);
    button.addEventListener('click', () => pickCity(city));
    return make('li', {}, button);
  });
  const clock = make('p', { class: 'clock' });
  const heightText = make('p', { class: 'height' });
  const now = make('button', { class: 'quiet', type: 'button' }, 'Back to now');
  const graph = make('svg', { class: 'lines', 'aria-hidden': 'true' });
  const rise = make('span', { class: 'rise' });
  const set = make('span', { class: 'set' });
  const heightWords = HEIGHTS.map((height) =>
    make('span', { class: 'degrees', style: `top:${50 - height / 1.8}%` }, `${height}°`),
  );
  const { element: ruler, slider } = makeScale({
    name: 'The hour of the day',
    max: 24,
    gaps: 4,
    small: 12,
    words: ['00:00', '06:00', '12:00', '18:00', '24:00'],
  });
  const context = canvas.getContext('2d');
  let landDots = null; // made when the globe comes into view for the first time
  let grid = null;
  let city = null;
  let midnight = 0; // when the day of the city starts
  let sunDay = null;
  let hour = 0;
  let view = { latitude: 0, longitude: 0 }; // the point of the Earth in the middle of the ball
  let isShown = false;
  let isLive = true; // the hour is the real one, until the visitor moves it
  let minute = 0;
  let frame = 0;
  let glide = 0;
  let turnStart = null;

  function setTime(time) {
    const clockAhead = getClockAhead(city.timeZone, time);
    const local = time + clockAhead * HOUR_MS;
    midnight = Math.floor(local / DAY_MS) * DAY_MS - clockAhead * HOUR_MS;
    sunDay = getSunDay(city, midnight, clockAhead);
    setHour((time - midnight) / HOUR_MS);
  }

  function setHour(value) {
    hour = value;
    const height = getSunHeight(hour, sunDay);
    slider.value = hour;
    slider.setAttribute('aria-valuetext', `${toClock(hour)} in ${city.name}, the sun is ${sayHeight(height)}`);
    clock.textContent = toClock(hour);
    heightText.textContent = `Sun ${sayHeight(height)}`;
    requestDraw();
  }

  const getCityView = ({ latitude, longitude }) => ({
    latitude: latitude < 0 ? latitude * SOUTH_SHARE : Math.max(0, latitude - ABOVE_MIDDLE),
    longitude,
  });

  // Another city, at the same moment: its clock shows another hour.
  function pickCity(next) {
    const time = midnight + hour * HOUR_MS;
    city = next;
    CITIES.forEach((one, index) => cityButtons[index].firstChild.setAttribute('aria-pressed', one === city));
    setTime(time);
    glideTo(getCityView(city));
  }

  function glideTo(to) {
    cancelAnimationFrame(glide);
    const from = view;
    const east = toHalfTurn(to.longitude - from.longitude);
    const began = performance.now();
    const step = (time) => {
      const share = prefersCalm() ? 1 : Math.min(1, Math.max(0, time - began) / GLIDE_MS);
      const eased = share * share * (3 - 2 * share);
      view = {
        latitude: from.latitude + (to.latitude - from.latitude) * eased,
        longitude: from.longitude + east * eased,
      };
      requestDraw();
      if (share < 1) glide = requestAnimationFrame(step);
    };
    glide = requestAnimationFrame(step);
  }

  function requestDraw() {
    if (!isShown) return;
    cancelAnimationFrame(frame);
    frame = requestAnimationFrame(draw);
  }

  function draw() {
    landDots ??= getLandDots();
    grid ??= getGrid();
    drawGlobe();
    drawSunWay();
  }

  // Where the middle of the ball is, how large it is, and how a point of the Earth comes on it.
  function getBall() {
    const { clientWidth: width, clientHeight: height } = canvas;
    const radius = Math.min(width, height) / 2 - 2;
    const right = toVector(0, view.longitude + 90);
    const up = toVector(view.latitude + 90, view.longitude);
    const front = toVector(view.latitude, view.longitude);
    const place = (point) => [width / 2 + radius * dot(point, right), height / 2 - radius * dot(point, up)];
    return { width, height, radius, right, up, front, place, isFront: (point) => dot(point, front) > 0 };
  }

  function drawGlobe() {
    const ball = getBall();
    const { width, height, radius, right, up, front, place, isFront } = ball;
    const sharp = devicePixelRatio || 1;
    if (canvas.width !== Math.round(width * sharp) || canvas.height !== Math.round(height * sharp)) {
      canvas.width = Math.round(width * sharp);
      canvas.height = Math.round(height * sharp);
    }
    context.setTransform(sharp, 0, 0, sharp, 0, 0);
    context.clearRect(0, 0, width, height);
    const sunPoint = getSunPoint(city, hour, sunDay);
    const sun = toVector(sunPoint.latitude, sunPoint.longitude);

    // The half with daylight: from the edge at the side of the sun to the line between day and night.
    const toSun = dot(sun, front);
    context.beginPath();
    context.arc(width / 2, height / 2, radius, 0, 2 * Math.PI);
    context.fillStyle = '#0c0e11';
    context.fill();
    context.save();
    context.translate(width / 2, height / 2);
    context.rotate(Math.atan2(-dot(sun, up), dot(sun, right)));
    context.beginPath();
    context.arc(0, 0, radius, -Math.PI / 2, Math.PI / 2);
    context.ellipse(0, 0, Math.abs(toSun) * radius, radius, 0, Math.PI / 2, -Math.PI / 2, toSun < 0);
    context.fillStyle = 'rgb(207 218 225 / 9%)';
    context.fill();
    context.restore();

    const stroke = (points, color, dash = []) => {
      context.beginPath();
      let isDown = false;
      for (const point of points) {
        if (isFront(point)) context[isDown ? 'lineTo' : 'moveTo'](...place(point));
        isDown = isFront(point);
      }
      context.setLineDash(dash);
      context.strokeStyle = color;
      context.stroke();
      context.setLineDash([]);
    };
    context.lineWidth = 1;
    for (const points of grid) stroke(points, 'rgb(207 218 225 / 11%)');

    // The land: bright by day, dark at night, and something between them in the twilight.
    const size = Math.max(1.1, radius / 150);
    const twilight = -sin(TWILIGHT);
    for (const [color, least, most] of [
      ['#eef2f4', 0, 2],
      ['rgb(207 218 225 / 62%)', twilight, 0],
      ['rgb(207 218 225 / 32%)', -2, twilight],
    ]) {
      context.beginPath();
      for (const point of landDots) {
        if (!isFront(point)) continue;
        const light = dot(point, sun);
        if (light < least || light >= most) continue;
        const [x, y] = place(point);
        context.rect(x - size / 2, y - size / 2, size, size);
      }
      context.fillStyle = color;
      context.fill();
    }

    stroke(getLineOfHeight(sunPoint, 0), '#cfdae1');
    stroke(getLineOfHeight(sunPoint, -TWILIGHT), 'rgb(207 218 225 / 60%)', [4, 5]);
    context.beginPath();
    context.arc(width / 2, height / 2, radius, 0, 2 * Math.PI);
    context.strokeStyle = '#cfdae1';
    context.stroke();

    const ring = ([x, y], size, fill) => {
      context.beginPath();
      context.arc(x, y, size, 0, 2 * Math.PI);
      context.fillStyle = fill;
      context.fill();
      context.stroke();
    };
    if (toSun > 0) {
      ring(place(sun), 6, '#0c0e11');
      ring(place(sun), 1, '#cfdae1');
    }
    for (const one of CITIES) {
      const point = toVector(one.latitude, one.longitude);
      if (one !== city && isFront(point)) ring(place(point), 3.5, '#0c0e11');
    }
    const point = toVector(city.latitude, city.longitude);
    if (!isFront(point)) return;
    const [x, y] = place(point);
    context.beginPath();
    context.arc(x, y, 11, 0, 2 * Math.PI);
    context.fillStyle = 'rgb(255 255 255 / 30%)';
    context.fill();
    ring([x, y], 4.5, '#ffffff');
    context.font = '500 17px Jost, "Century Gothic", sans-serif';
    context.lineWidth = 5;
    context.lineJoin = 'round';
    context.strokeStyle = '#0c0e11';
    context.strokeText(city.name, x + 18, y + 6);
    context.fillStyle = '#eef2f4';
    context.fillText(city.name, x + 18, y + 6);
  }

  // The height of the sun over the day: a line from the ruler up to the sun, and the horizon in the middle.
  function drawSunWay() {
    const { clientWidth: width, clientHeight: height } = graph;
    const toRow = (degrees) => height / 2 - (degrees / 180) * height;
    const toPoint = (at) => [(at / 24) * width, toRow(getSunHeight(at, sunDay))];
    const way = Array.from({ length: 97 }, (_, index) => index / 4);
    const horizon = height / 2;
    const [x, y] = toPoint(hour);
    const { sunrise, sunset } = sunDay;
    const hasSunrise = sunset > sunrise && sunset - sunrise < 24;
    const day = [sunrise, ...way.filter((at) => at > sunrise && at < sunset), sunset].map(toPoint);
    const crossings = hasSunrise ? [toPoint(sunrise), toPoint(sunset)] : [];
    paint(graph, [
      ...HEIGHTS.map((degrees) =>
        line('faint', [
          [0, toRow(degrees)],
          [width, toRow(degrees)],
        ]),
      ),
      line('leader', [
        [0, horizon],
        [width, horizon],
      ]),
      line('assembly', way.map(toPoint)),
      line('strong', hasSunrise ? day : [[0, 0]]),
      line('leader', [
        [x, height],
        [x, y],
      ]),
      ...crossings.map((point) => circle('ring', point, 3.5)),
      circle('light-glow', [x, y], 11),
      circle('light', [x, y], 5),
    ]);
    [rise, set].forEach((mark, index) => {
      mark.textContent = hasSunrise ? toClock([sunrise, sunset][index]) : '';
      mark.style.left = `${crossings[index]?.[0] ?? 0}px`;
    });
  }

  function turn({ clientX, clientY }) {
    const { radius } = getBall();
    const degrees = toDegrees(1 / radius);
    const tilt = turnStart.view.latitude + (clientY - turnStart.y) * degrees;
    view = {
      latitude: Math.min(MOST_TILT, Math.max(-MOST_TILT, tilt)),
      longitude: turnStart.view.longitude - (clientX - turnStart.x) * degrees,
    };
    requestDraw();
  }

  function pickNearest({ clientX, clientY }) {
    const { left, top } = canvas.getBoundingClientRect();
    const { place, isFront } = getBall();
    const [nearest] = CITIES.map((one) => ({ one, point: toVector(one.latitude, one.longitude) }))
      .filter(({ point }) => isFront(point))
      .map(({ one, point }) => ({
        one,
        away: Math.hypot(place(point)[0] + left - clientX, place(point)[1] + top - clientY),
      }))
      .sort((a, b) => a.away - b.away);
    if (nearest?.away < NEAR) pickCity(nearest.one);
  }

  canvas.addEventListener('pointerdown', (event) => {
    if (event.button !== 0 || turnStart) return; // one finger turns it
    cancelAnimationFrame(glide);
    canvas.setPointerCapture(event.pointerId);
    turnStart = { pointerId: event.pointerId, x: event.clientX, y: event.clientY, view };
  });
  const isTurning = ({ pointerId }) => turnStart?.pointerId === pointerId;
  canvas.addEventListener('pointermove', (event) => isTurning(event) && turn(event));
  canvas.addEventListener('pointerup', (event) => {
    if (!isTurning(event)) return;
    const moved = Math.hypot(event.clientX - turnStart.x, event.clientY - turnStart.y);
    turnStart = null;
    if (moved < CLICK) pickNearest(event);
  });
  canvas.addEventListener('pointercancel', (event) => {
    if (isTurning(event)) turnStart = null;
  });

  slider.addEventListener('input', () => {
    isLive = false;
    setHour(slider.valueAsNumber);
  });
  now.addEventListener('click', () => {
    isLive = true;
    setTime(Date.now());
  });

  const followClock = () => isLive && setTime(Date.now());
  [city] = CITIES;
  cityButtons[0].firstChild.setAttribute('aria-pressed', 'true');
  view = getCityView(city);
  setTime(Date.now());

  return {
    parts: [
      canvas,
      make(
        'div',
        { class: 'sun-side' },
        make('ul', { class: 'cities', 'aria-label': 'City' }, ...cityButtons),
        clock,
        now,
        heightText,
        make(
          'div',
          { class: 'graph' },
          graph,
          make('span', { class: 'horizon' }, 'Horizon'),
          rise,
          set,
          ...heightWords,
        ),
        ruler,
      ),
    ],
    draw,
    onShow() {
      isShown = true;
      followClock();
      minute = setInterval(followClock, MINUTE_MS);
    },
    onHide() {
      isShown = false;
      clearInterval(minute);
    },
  };
}
