import {chromium,webkit,expect} from '@playwright/test';
import {mkdir} from 'node:fs/promises';
const url='https://trusted-plastics-default-resume.trycloudflare.com/?v=wider-pc&motion=on';
await mkdir('test-results/refinements',{recursive:true});
for(const [name,engine,options] of [['pc',chromium,{viewport:{width:1440,height:900},reducedMotion:'reduce'}],['phone',webkit,{viewport:{width:390,height:760},isMobile:true,hasTouch:true}]]){
  const browser=await engine.launch(name==='pc'?{channel:'chrome'}:{}),page=await browser.newPage(options);
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.goto(url,{timeout:60000});await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true',{timeout:30000});
  await expect(page.locator('html')).toHaveAttribute('data-motion','on');expect(new URL(page.url()).searchParams.has('motion')).toBe(false);
  const before=await page.locator('#atmosphere').evaluate(c=>c.toDataURL());await page.waitForTimeout(300);expect(await page.locator('#atmosphere').evaluate(c=>c.toDataURL())).not.toBe(before);
  await page.screenshot({path:`test-results/refinements/public-${name}-forest.png`});
  await page.locator('#computer-target').click();await page.waitForTimeout(700);
  await expect(page.locator('body')).toHaveAttribute('data-phase','entering');await page.screenshot({path:`test-results/refinements/public-${name}-flight.png`});
  await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
  if(name==='pc')expect((await page.locator('#desktop').boundingBox()).width).toBeLessThan(760);
  await page.getByRole('button',{name:'Open Projects',exact:true}).first().click();
  await page.getByRole('button',{name:'Open project: A portfolio, found.',exact:true}).click();
  await page.locator('.project-preview').evaluate(img=>img.decode());
  const title=await page.locator('.project-readme h2').boundingBox(),content=await page.locator('.window-content').boundingBox();
  expect(title.y+title.height).toBeLessThan(content.y+content.height);
  await page.screenshot({path:`test-results/refinements/public-${name}-project.png`});
  await page.getByText('Read the build notes',{exact:true}).click();await expect(page.getByText(/Matching color, depth/)).toBeVisible();
  await page.getByRole('button',{name:'Back to Projects'}).click();await page.locator('#leave').click();await expect(page.locator('body')).toHaveAttribute('data-phase','forest');
  expect(errors).toEqual([]);console.log(`${name}: public effects, continuous zoom, project navigation, and return passed.`);await browser.close();
}
