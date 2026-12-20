import {chromium,expect} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
const out='test-results/refinements';await mkdir(out,{recursive:true});
const browser=await chromium.launch({channel:'chrome'});const errors=[];
for(const [name,width,height] of [['pc',1440,900],['phone',390,844]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:name==='phone',hasTouch:name==='phone'});
  page.on('pageerror',e=>errors.push(e.message));
  await page.goto('http://127.0.0.1:5173/?motion=on');await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true');
  await page.screenshot({path:`${out}/${name}-forest.png`});
  await page.locator('#computer-target').click();await page.waitForTimeout(850);await page.screenshot({path:`${out}/${name}-flight.png`});
  await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');await page.waitForTimeout(300);await page.screenshot({path:`${out}/${name}-desktop.png`});
  await page.getByRole('button',{name:'Open Projects',exact:true}).first().click();await page.screenshot({path:`${out}/${name}-folders.png`});
  await page.getByRole('button',{name:'Details',exact:true}).click();await page.screenshot({path:`${out}/${name}-details.png`});
  await page.getByRole('button',{name:'Open project: A portfolio, found.',exact:true}).click();await page.locator('.project-preview').evaluate(img=>img.decode());
  await page.screenshot({path:`${out}/${name}-project.png`});
  await page.getByRole('button',{name:'Back to Projects'}).click();await page.getByRole('button',{name:'Close Projects',exact:true}).click();
  await page.locator('#start').click();await page.screenshot({path:`${out}/${name}-start.png`});
  await page.close();
}
await writeFile(`${out}/errors.json`,JSON.stringify(errors));console.log({errors});await browser.close();
