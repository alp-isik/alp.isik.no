// The handle on the line of years. It runs once from 2017 to today when the years come into view. The visitor can drag it
// to any month, and sees what ran at that time. On a narrow screen there is no handle (css/years.css).
import { make, prefersCalm } from './make.js';

const FIRST_YEAR = 2017;
const ALL_MONTHS = 132;
const RUN_MS = 2600;
// Let go this close to today, the handle goes to today. In months.
const NEAR = 3;
const WIDE = matchMedia('(min-width: 1200px)');

const today = new Date();
const now = Math.min((today.getFullYear() - FIRST_YEAR) * 12 + today.getMonth() + today.getDate() / 31, ALL_MONTHS);

const way = document.querySelector('.way');
const words = document.querySelector('#way-at');
way.style.setProperty('--now', now);
const parts = [...way.querySelectorAll('.years li')].map((element) => {
  const { style } = element;
  const to = Number(style.getPropertyValue('--to'));
  return {
    element,
    name: element.querySelector('h3').textContent,
    from: Number(style.getPropertyValue('--from')),
    to: Number.isNaN(to) ? ALL_MONTHS : to, // it still goes on: up to today, and further
  };
});
const slider = make('input', {
  type: 'range',
  min: 0,
  max: ALL_MONTHS,
  step: 'any',
  'aria-label': 'Go through the years',
});
document.querySelector('#year-ruler').append(slider);

let latestRun = 0;

function sayTime(at) {
  if (at === now) return 'Now';
  const date = new Date(FIRST_YEAR, Math.min(Math.floor(at), ALL_MONTHS - 1));
  return date.toLocaleDateString('en', { month: 'long', year: 'numeric' });
}

function setTime(at) {
  way.style.setProperty('--at', at);
  way.toggleAttribute('data-moved', at !== now);
  const running = parts.filter(({ from, to }) => at >= from && at < to);
  for (const part of parts) part.element.toggleAttribute('data-on', running.includes(part));
  const text = [sayTime(at), running.map(({ name }) => name).join(' and ')].filter(Boolean).join(': ');
  words.textContent = text;
  slider.value = at;
  slider.setAttribute('aria-valuetext', text);
}

function runToNow(duration) {
  latestRun += 1;
  const run = latestRun;
  const from = slider.valueAsNumber;
  const began = performance.now();
  const step = (time) => {
    if (run !== latestRun) return;
    const share = Math.min(1, Math.max(0, time - began) / duration);
    const eased = share * share * (3 - 2 * share);
    setTime(share === 1 ? now : from + (now - from) * eased);
    if (share < 1) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

slider.addEventListener('pointerdown', () => (latestRun += 1));
slider.addEventListener('input', () => {
  latestRun += 1;
  setTime(slider.valueAsNumber);
});
slider.addEventListener('change', () => {
  if (Math.abs(slider.valueAsNumber - now) < NEAR) runToNow(prefersCalm() ? 0 : 200);
});

setTime(now);
if (WIDE.matches && !prefersCalm()) {
  setTime(0);
  const starter = new IntersectionObserver(
    ([{ isIntersecting }]) => {
      if (!isIntersecting) return;
      starter.disconnect();
      if (latestRun === 0) runToNow(RUN_MS);
    },
    { rootMargin: '0px 0px -20% 0px' },
  );
  starter.observe(way.querySelector('.years'));
}
