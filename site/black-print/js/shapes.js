// The lines and dots that lie over the layers of a drawing: how they are made, painted, and where they stand.
import { make } from './make.js';

const toPath = (points) => `M${points.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}`;
export const line = (kind, points) => ['path', { class: kind, d: toPath(points) }];
export const circle = (kind, [cx, cy], r) => ['circle', { class: kind, cx, cy, r }];

export function readCorners(plane, origin) {
  return [...plane.querySelectorAll('.corner')].map((corner) => {
    const { left, top } = corner.getBoundingClientRect();
    return [left - origin.left, top - origin.top];
  });
}

// A layer is flat, so a place on it follows from three of its corners.
export function toPoint(corners, { plane, x, y }) {
  const [start, right, , down] = corners[plane];
  return [0, 1].map((axis) => start[axis] + x * (right[axis] - start[axis]) + y * (down[axis] - start[axis]));
}

// Each shape goes in the element that had its place before, so a drawing that moves makes no new ones.
export function paint(svg, shapes) {
  shapes.forEach(([tag, attributes], index) => {
    let element = svg.children[index];
    if (element?.tagName !== tag) {
      const fresh = make(tag);
      if (element) element.replaceWith(fresh);
      else svg.append(fresh);
      element = fresh;
    }
    for (const [name, value] of Object.entries(attributes)) element.setAttribute(name, value);
  });
  while (svg.children.length > shapes.length) svg.lastChild.remove();
}

const distance = ([x1, y1], [x2, y2]) => Math.hypot(x2 - x1, y2 - y1);

// The first part of a line of points on the screen. share: from 0 to 1 of its length.
export function cutLine(points, share) {
  const lengths = points.slice(1).map((point, index) => distance(points[index], point));
  let left = lengths.reduce((sum, length) => sum + length, 0) * share;
  const cut = [points[0]];
  for (const [index, length] of lengths.entries()) {
    const [from, to] = [points[index], points[index + 1]];
    if (left < length) {
      const part = left / length;
      return [...cut, [from[0] + (to[0] - from[0]) * part, from[1] + (to[1] - from[1]) * part]];
    }
    cut.push(to);
    left -= length;
  }
  return cut;
}
