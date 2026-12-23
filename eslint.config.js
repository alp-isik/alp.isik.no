import js from '@eslint/js';
import globals from 'globals';

// ESLint finds likely bugs, such as unused variables. Prettier does the formatting.
export default [
  { ignores: ['raw/', 'test-results/'] },
  js.configs.recommended,
  { files: ['site/**/*.js'], languageOptions: { globals: globals.browser } },
  // The scripts and the tests run in Node, and send some functions to run in the browser.
  {
    files: ['*.js', 'scripts/**/*.js', 'tests/**/*.js'],
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
  },
];
