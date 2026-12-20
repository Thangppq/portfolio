import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome',headless:true});
const page=await browser.newPage({viewport:{width:1440,height:900}});
await page.goto('http://127.0.0.1:5173');await page.waitForFunction(()=>document.documentElement.dataset.sceneReady==='true');await page.waitForTimeout(800);await page.locator('#computer-target').click();await page.waitForTimeout(850);await page.screenshot({path:'test-results/desktop-os/camera-midway.png'});await browser.close();
