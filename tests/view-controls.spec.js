import {test,expect} from '@playwright/test';
async function open(page){await page.goto('/');await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true');await page.locator('#computer-target').click();await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');}
async function reading(page,beta,gamma){await page.evaluate(({beta,gamma})=>{const e=new Event('deviceorientation');Object.assign(e,{beta,gamma});dispatchEvent(e);},{beta,gamma});}
test('the camera ends straight on and looks left/right/up/down',async({page})=>{
  await open(page);await page.mouse.move(720,450);await page.waitForTimeout(1000);
  const matrix=await page.locator('#desktop').evaluate(el=>{const m=new DOMMatrix(getComputedStyle(el).transform);return {skewX:m.m21,skewY:m.m12,perspectiveX:m.m14,perspectiveY:m.m24};});
  expect(Math.abs(matrix.skewX)).toBeLessThan(.001);expect(Math.abs(matrix.skewY)).toBeLessThan(.001);expect(Math.abs(matrix.perspectiveX)).toBeLessThan(.00001);expect(Math.abs(matrix.perspectiveY)).toBeLessThan(.00001);
  await page.mouse.move(30,450);await page.waitForTimeout(900);const left=await page.locator('#desktop').boundingBox();
  await page.mouse.move(1410,450);await page.waitForTimeout(900);const right=await page.locator('#desktop').boundingBox();expect(Math.abs(left.x-right.x)).toBeGreaterThan(8);
  await page.mouse.move(720,30);await page.waitForTimeout(900);const top=await page.locator('#desktop').boundingBox();
  await page.mouse.move(720,870);await page.waitForTimeout(900);const bottom=await page.locator('#desktop').boundingBox();expect(Math.abs(top.y-bottom.y)).toBeGreaterThan(8);
  await page.getByRole('button',{name:'Open Projects',exact:true}).first().click();await expect(page.getByRole('dialog',{name:'Projects',exact:true})).toBeVisible();
});
test('phone tilt requests permission only on tap, calibrates, and obeys Motion off',async({browser})=>{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  await page.addInitScript(()=>{window.permissionCalls=0;DeviceOrientationEvent.requestPermission=async()=>{window.permissionCalls++;return 'granted';};});
  await open(page);expect(await page.evaluate(()=>window.permissionCalls)).toBe(0);
  await page.locator('#start').tap();await page.locator('#tilt-toggle').tap();expect(await page.evaluate(()=>window.permissionCalls)).toBe(1);
  await reading(page,40,8);await page.waitForTimeout(500);const baseline=await page.locator('#desktop').boundingBox();
  await reading(page,50,22);await page.waitForTimeout(900);const leaned=await page.locator('#desktop').boundingBox();expect(Math.abs(baseline.x-leaned.x)+Math.abs(baseline.y-leaned.y)).toBeGreaterThan(3);
  await page.locator('#motion-toggle').tap();await expect(page.locator('#tilt-toggle')).toHaveAttribute('aria-pressed','false');await page.waitForTimeout(500);
  const still=await page.locator('#desktop').getAttribute('style');await reading(page,80,-30);await page.waitForTimeout(400);expect(await page.locator('#desktop').getAttribute('style')).toBe(still);
  await page.close();
});
test('denied sensor permission leaves touch navigation usable',async({page})=>{
  await page.addInitScript(()=>{DeviceOrientationEvent.requestPermission=async()=>'denied';});
  await open(page);await page.locator('#start').click();await page.locator('#tilt-toggle').click();await expect(page.locator('#tilt-status')).toContainText('not granted');await expect(page.locator('#tilt-toggle')).toHaveAttribute('aria-pressed','false');
  await page.locator('#start-menu [data-app="trash"]').click();await expect(page.getByText('The bin is empty.')).toBeVisible();
});
test('Motion off disables mouse look in the front-facing view',async({page})=>{
  await page.addInitScript(()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('forest-motion','off');}});await open(page);
  const before=await page.locator('#desktop').getAttribute('style');await page.mouse.move(30,30);await page.waitForTimeout(300);await page.mouse.move(1400,850);await page.waitForTimeout(300);expect(await page.locator('#desktop').getAttribute('style')).toBe(before);
  await page.locator('#start').click();await page.locator('#tilt-toggle').click();await expect(page.locator('#tilt-status')).toContainText('Turn Motion on');
});
