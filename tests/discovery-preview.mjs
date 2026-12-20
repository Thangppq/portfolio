import {chromium} from '@playwright/test';
const browser=await chromium.launch({channel:'chrome'});
for(const [label,width,height] of [['desktop',1440,900],['phone',390,844]]){
 const page=await browser.newPage({viewport:{width,height}});const errors=[];page.on('pageerror',e=>errors.push(e.message));await page.goto('http://127.0.0.1:4175');await page.waitForSelector('html[data-scene-ready="true"]');await page.waitForTimeout(650);
 await page.screenshot({path:`test-results/discovery-${label}-idle.png`});
 await page.locator('#computer-target').hover();await page.waitForTimeout(650);await page.screenshot({path:`test-results/discovery-${label}-hover.png`});
 await page.locator('#computer-target').click();await page.waitForSelector('body[data-phase="desktop"]');await page.screenshot({path:`test-results/discovery-${label}-pc.png`});
 console.log(label,JSON.stringify(errors));await page.close();
}
await browser.close();
