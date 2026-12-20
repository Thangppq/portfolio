import { chromium } from '@playwright/test';
import { mkdir,writeFile } from 'node:fs/promises';
const out='test-results/desktop-os';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});
const errors=[];
for(const [name,width,height] of [['desktop',1440,900],['mobile',390,844]]){
 const page=await browser.newPage({viewport:{width,height},isMobile:name==='mobile',hasTouch:name==='mobile'});
 page.on('pageerror',e=>errors.push(e.message));
 await page.goto('http://127.0.0.1:5173');await page.waitForFunction(()=>document.documentElement.dataset.sceneReady==='true');
 await page.locator('#computer-target').click();await page.waitForFunction(()=>document.body.dataset.phase==='desktop');await page.waitForTimeout(400);
 await page.screenshot({path:`${out}/${name}-desktop.png`});
 await page.getByRole('button',{name:'Open Projects',exact:true}).first().click();
 await page.screenshot({path:`${out}/${name}-projects.png`});
 console.log(name,await page.locator('#desktop').boundingBox());await page.close();
}
console.log({errors});await writeFile(`${out}/errors.json`,JSON.stringify(errors));await browser.close();
