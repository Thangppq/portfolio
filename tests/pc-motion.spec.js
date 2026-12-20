import {test,expect} from '@playwright/test';

async function ready(page,path='/'){
  await page.goto(path);await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true');
}
async function traceFlight(page){
  await page.evaluate(()=>{
    window.flightFrames=[];const start=performance.now();
    const record=()=>{
      const desktop=document.querySelector('#desktop');
      window.flightFrames.push({time:performance.now()-start,phase:document.body.dataset.phase,width:desktop.getBoundingClientRect().width,power:Number(desktop.style.getPropertyValue('--screen-power')),camera:!document.querySelector('#camera-path').hidden});
      if(performance.now()-start<2100)requestAnimationFrame(record);
    };requestAnimationFrame(record);
  });
  await page.locator('#computer-target').click();
  await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
  const frames=await page.evaluate(()=>window.flightFrames);
  const moving=frames.filter(f=>f.phase==='entering'&&f.camera);
  expect(moving.length).toBeGreaterThan(12);
  expect(moving.at(-1).time-moving[0].time).toBeGreaterThan(1200);
  expect(new Set(moving.map(f=>Math.round(f.width/5))).size).toBeGreaterThan(15);
  expect(moving.some(f=>f.power===0)).toBe(true);
  expect(moving.some(f=>f.power>.1&&f.power<.9)).toBe(true);
  expect((await page.locator('#desktop').boundingBox()).width).toBeLessThan(760);
}

test('the OS reduced-motion setting keeps the scene animated by default',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});await ready(page);
  await expect(page.locator('html')).toHaveAttribute('data-motion','on');
});

test('PC motion can be turned back on after an explicit Motion off',async({page})=>{
  await page.addInitScript(()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('forest-motion','off');}});await ready(page);
  await expect(page.locator('html')).toHaveAttribute('data-motion','off');
  await page.locator('#computer-target').click();await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
  await page.locator('#start').click();await page.locator('#motion-toggle').click();
  await expect(page.locator('html')).toHaveAttribute('data-motion','on');
  await page.locator('#leave').click();await expect(page.locator('body')).toHaveAttribute('data-phase','forest');
  await traceFlight(page);
  await page.reload();await expect(page.locator('html')).toHaveAttribute('data-motion','on');
});

test('the effects preview restores PC atmosphere and a continuous camera flight',async({page})=>{
  await page.emulateMedia({reducedMotion:'reduce'});
  await page.addInitScript(()=>localStorage.setItem('forest-motion','off'));
  await ready(page,'/?motion=on');
  await expect(page.locator('html')).toHaveAttribute('data-motion','on');
  const before=await page.locator('#atmosphere').evaluate(canvas=>canvas.toDataURL());
  await page.waitForTimeout(250);
  const after=await page.locator('#atmosphere').evaluate(canvas=>canvas.toDataURL());
  expect(after).not.toBe(before);
  await traceFlight(page);
});
