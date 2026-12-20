import {defineConfig} from '@playwright/test';
export default defineConfig({testDir:'./tests',testMatch:'rotation-regression.spec.js',outputDir:'test-results/webkit',workers:1,timeout:40000,use:{browserName:'webkit',baseURL:'http://127.0.0.1:5173',viewport:{width:390,height:760},screenshot:'only-on-failure',trace:'retain-on-failure'},reporter:'list'});
