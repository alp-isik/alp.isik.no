import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: 'tests',
  // Chrome from this computer (GitHub has it too), so nothing is downloaded.
  use: { channel: 'chrome', baseURL: 'http://127.0.0.1:5321' },
  webServer: { command: 'node scripts/serve.js', env: { PORT: '5321' }, url: 'http://127.0.0.1:5321' },
});
