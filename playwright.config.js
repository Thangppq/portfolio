import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests',
  testIgnore:'site/**', // Needs the API; see playwright.site.config.js.
  outputDir:'./test-results/playwright',
  fullyParallel:false,
  workers:1,
  timeout:30000,
  use:{ baseURL:'http://127.0.0.1:5173', channel:'chrome', viewport:{width:1440,height:900}, screenshot:'only-on-failure', trace:'retain-on-failure' },
  reporter:'list',
});
