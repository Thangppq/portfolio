import { chromium } from '@playwright/test';
const browser=await chromium.launch({channel:'chrome'});
for(const [label,width,height] of [['desktop',1440,900],['phone',390,844]]){
const page=await browser.newPage({viewport:{width,height}});await page.goto('http://127.0.0.1:4175');await page.waitForSelector('html[data-scene-ready="true"]');await page.locator('#computer-target').click();await page.waitForSelector('body[data-phase="desktop"]');
for(const app of ['Contact','About me','Projects']){
 await page.getByRole('button',{name:`Open ${app}`,exact:true}).first().click();
 if(app==='Projects')await page.getByRole('button',{name:'Open project: A portfolio, found.',exact:true}).click();
 await page.waitForTimeout(220);await page.screenshot({path:`test-results/app-controls-${label}-${app.replace(' ','-')}.png`});
 const content=page.getByRole('dialog',{name:app,exact:true}).locator('.window-content');
 console.log(label,app,await content.evaluate(el=>({width:el.clientWidth,scrollWidth:el.scrollWidth,height:el.clientHeight,scrollHeight:el.scrollHeight})));
 await page.getByRole('button',{name:`Close ${app}`,exact:true}).click();
}
await page.close();}
await browser.close();
