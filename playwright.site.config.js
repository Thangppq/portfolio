// Tests of the login, the API and the editor, on a local copy of the deployed site.
import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir:'./tests/site',
  outputDir:'./test-results/playwright-site',
  workers:1,
  timeout:30000,
  use:{ baseURL:'http://127.0.0.1:8788', channel:'chrome', viewport:{width:1440,height:900}, screenshot:'only-on-failure', trace:'retain-on-failure' },
  webServer:{ command:'node tests/site/server.mjs', url:'http://127.0.0.1:8788/api/content', timeout:90000, reuseExistingServer:true, stdout:'ignore' },
  reporter:'list',
});
