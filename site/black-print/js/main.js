// Starts the black print. The words of the page stand in index.html, and this adds the projects with their drawings.
import { watchFilms } from './films.js';
import { projects } from './projects.js';
import { showProjects } from './sections.js';

const list = document.querySelector('#projects');

showProjects(list, document.querySelector('#project-names'), projects);
watchFilms(list);
