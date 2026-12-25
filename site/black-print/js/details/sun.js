// Where the sun stands, with the same steps as src/world/sky/almanac.js and sun.js of Postcard Earth: the low precision
// formulas of the Astronomical Almanac, page C5, good to 0.01 degrees. All angles are in degrees.
export const HOUR_MS = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR_MS;
const TILT = 23.439;
// The sun counts as up when its top edge shows, and the air bends its light.
const SUNRISE_HEIGHT = -0.833;

export const sin = (degrees) => Math.sin((degrees * Math.PI) / 180);
export const cos = (degrees) => Math.cos((degrees * Math.PI) / 180);
export const toDegrees = (radians) => (radians * 180) / Math.PI;
export const wrap = (value, length) => ((value % length) + length) % length;
export const toHalfTurn = (degrees) => wrap(degrees + 180, 360) - 180;

// declination: how far north of the equator the sun stands overhead. early: how many hours it stands highest before an
// even clock says noon.
function getSun(time) {
  const days = (time - Date.UTC(2000, 0, 1, 12)) / DAY_MS;
  const mean = 280.46 + 0.9856474 * days;
  const anomaly = 357.528 + 0.9856003 * days;
  const longitude = mean + 1.915 * sin(anomaly) + 0.02 * sin(2 * anomaly);
  const rise = toDegrees(Math.atan2(cos(TILT) * sin(longitude), cos(longitude)));
  return { declination: toDegrees(Math.asin(sin(TILT) * sin(longitude))), early: toHalfTurn(mean - rise) / 15 };
}

// The sun of one day at a place. midnight: when the day starts there, clockAhead: how many hours its clock is ahead of UTC.
export function getSunDay({ latitude, longitude }, midnight, clockAhead) {
  const evenNoon = wrap(12 - longitude / 15 + clockAhead, 24);
  const { declination, early } = getSun(midnight + evenNoon * HOUR_MS);
  const noon = wrap(evenNoon - early, 24);
  const cosHalfDay = (sin(SUNRISE_HEIGHT) - sin(latitude) * sin(declination)) / (cos(latitude) * cos(declination));
  const halfDay = toDegrees(Math.acos(Math.min(1, Math.max(-1, cosHalfDay)))) / 15;
  return { latitude, declination, noon, sunrise: noon - halfDay, sunset: noon + halfDay };
}

// How high the sun stands at an hour of that day, below 0 under the horizon. The Earth turns 15 degrees each hour.
export function getSunHeight(hour, { latitude, declination, noon }) {
  const turned = (hour - noon) * 15;
  return toDegrees(Math.asin(sin(latitude) * sin(declination) + cos(latitude) * cos(declination) * cos(turned)));
}

// The point of the Earth where the sun stands straight overhead.
export function getSunPoint({ longitude }, hour, { declination, noon }) {
  return { latitude: declination, longitude: toHalfTurn(longitude - 15 * (hour - noon)) };
}
