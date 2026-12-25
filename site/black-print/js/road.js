// The road of "How I got here" runs once, when it comes into view (css/road.css). Without this script it stands there at once.
const road = document.querySelector('.road');
road.setAttribute('data-waiting', '');
const starter = new IntersectionObserver(
  (entries) => {
    const { isIntersecting } = entries.at(-1); // the newest one
    if (!isIntersecting) return;
    starter.disconnect();
    road.removeAttribute('data-waiting');
  },
  { rootMargin: '0px 0px -20% 0px' },
);
starter.observe(road);
