// The films play while they are in view, and one button stops them all. An action can hold the film of its project.
import { prefersCalm } from './make.js';

const button = document.querySelector('#films');
const inView = new Set();
let isPlaying = !prefersCalm();

export function updateFilms() {
  for (const film of document.querySelectorAll('video:not([data-held])')) {
    if (isPlaying && inView.has(film))
      film.play().catch(() => {}); // the browser may refuse: the picture stays
    else film.pause();
  }
  button.textContent = isPlaying ? 'Pause the videos' : 'Play the videos';
}

const watcher = new IntersectionObserver((entries) => {
  for (const { target, isIntersecting } of entries) {
    if (isIntersecting) inView.add(target);
    else inView.delete(target);
  }
  updateFilms();
});

export function watchFilms(parent) {
  for (const film of parent.querySelectorAll('video')) watcher.observe(film);
  updateFilms();
}

button.addEventListener('click', () => {
  isPlaying = !isPlaying;
  updateFilms();
});
