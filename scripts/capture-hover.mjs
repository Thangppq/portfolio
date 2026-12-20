import {chromium,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
await mkdir('test-results/hover',{recursive:true});
const browser=await chromium.launch({channel:'chrome'});
for(const [name,width,height] of [['pc',1440,900],['phone',390,760]]){
 const page=await browser.newPage({viewport:{width,height}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('https://trusted-plastics-default-resume.trycloudflare.com/?v=stable-hover&motion=on');
 await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true',{timeout:30000});
 for(const [side,x,y] of [['left',1,1],['right',width-1,height-1]]){
  await page.mouse.move(x,y);await page.waitForTimeout(750);await page.screenshot({path:`test-results/hover/${name}-${side}.png`});
 }
 await page.locator('#computer-target').click();await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
 await page.mouse.move(width-1,1);await page.waitForTimeout(750);await page.screenshot({path:`test-results/hover/${name}-screen.png`});
 expect(errors).toEqual([]);await page.close();
}await browser.close();console.log('Public hover extremes and camera entry checked at PC and phone sizes.');
