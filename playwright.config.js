const { defineConfig } = require('@playwright/test');

module.exports = defineConfig({
  testDir: './e2e',
  use: { browserName: 'chromium', headless: true },
  workers: 1,
  reporter: 'list',
});
