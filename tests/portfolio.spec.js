import {test,expect} from '@playwright/test';
async function ready(page){await page.goto('/');await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true');}
async function enter(page){await page.locator('#computer-target').click();await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');}
const app=(page,name)=>page.getByRole('button',{name:`Open ${name}`,exact:true}).first();

test('partial zoom keeps the desktop on the CRT, and folders behave like windows',async({page})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));await ready(page);
  await enter(page);
  const bounds=await page.locator('#desktop').boundingBox();
  expect(bounds.width).toBeLessThan(1000);expect(bounds.x).toBeGreaterThan(100);expect(bounds.y).toBeGreaterThan(50);
  // Nothing may scroll the scene: a scrolled scene leaves the desktop outside the monitor.
  expect(await page.evaluate(()=>[document.scrollingElement,document.body,...document.querySelectorAll('#clearing,#desktop')].map(node=>{node.scrollTop=200;return node.scrollTop;}))).toEqual([0,0,0,0]);
  await app(page,'Projects').click();const project=page.getByRole('dialog',{name:'Projects',exact:true});
  await expect(project.getByText('A portfolio, found.',{exact:true})).toBeVisible();
  await project.getByRole('button',{name:'Details',exact:true}).click();await expect(project.getByText('File folder',{exact:true}).first()).toBeVisible();
  await project.getByRole('button',{name:'Open project: A portfolio, found.',exact:true}).click();
  await expect(project.locator('.project-preview')).toBeVisible();
  await project.getByText('Read the build notes').click();await expect(project.getByText(/Matching color, depth/)).toBeVisible();
  await project.getByRole('button',{name:'Back to Projects'}).click();await expect(project.locator('.explorer-list')).toBeVisible();
  await project.getByRole('button',{name:'Minimize Projects',exact:true}).click();await expect(project).toBeHidden();
  await page.getByRole('button',{name:'Restore Projects',exact:true}).click();await expect(project).toBeVisible();
  await project.getByRole('button',{name:'Maximize Projects',exact:true}).click();await expect(project).toHaveClass(/is-maximized/);
  await project.getByRole('button',{name:'Restore Projects',exact:true}).click();await expect(project).not.toHaveClass(/is-maximized/);
  await project.getByRole('button',{name:'Close Projects',exact:true}).click();await expect(project).toHaveCount(0);
  await app(page,'Recycle Bin').click();await expect(page.getByText('The bin is empty.')).toBeVisible();
  await page.keyboard.press('Escape');await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.getByRole('button',{name:'Leave computer and return to forest'}).click();await expect(page.locator('body')).toHaveAttribute('data-phase','forest');
  expect(errors).toEqual([]);
});

test('windows drag in screen coordinates and stay inside the glass',async({page})=>{
  await ready(page);await enter(page);await app(page,'About me').click();
  const window=page.getByRole('dialog',{name:'About me'}),title=window.locator('.window-title');
  const before=await window.evaluate(el=>({x:el.offsetLeft,y:el.offsetTop}));const box=await title.boundingBox();
  await page.mouse.move(box.x+60,box.y+12);await page.mouse.down();await page.mouse.move(box.x+110,box.y+46,{steps:10});await page.mouse.up();
  const after=await window.evaluate(el=>({x:el.offsetLeft,y:el.offsetTop,w:el.offsetWidth,h:el.offsetHeight,pw:el.parentElement.clientWidth,ph:el.parentElement.clientHeight}));
  expect(after.x).toBeGreaterThan(before.x);expect(after.y).toBeGreaterThan(before.y);
  expect(after.x+after.w).toBeLessThanOrEqual(after.pw+1);expect(after.y+after.h).toBeLessThanOrEqual(after.ph+1);
});

test('phone touch opens apps and start menu; resize retains the usable screen',async({browser})=>{
  const page=await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});await ready(page);
  await page.locator('#computer-target').tap();await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
  await app(page,'Contact').tap();await expect(page.getByRole('link',{name:/Résumé/})).toHaveAttribute('href','/resume.pdf');
  await expect(page.locator('#touch-cursor')).toHaveClass(/visible/);
  await page.getByRole('button',{name:'Close Contact',exact:true}).tap();
  await page.locator('#start').tap();await expect(page.locator('#start-menu')).toBeVisible();
  await page.locator('#start-menu [data-app="trash"]').tap();await expect(page.getByText('The bin is empty.')).toBeVisible();
  await page.setViewportSize({width:844,height:390});await page.waitForTimeout(500);
  const box=await page.locator('#desktop').boundingBox();expect(box.x).toBeGreaterThanOrEqual(0);expect(box.y).toBeGreaterThanOrEqual(0);expect(box.x+box.width).toBeLessThanOrEqual(844);expect(box.y+box.height).toBeLessThanOrEqual(390);
  expect(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth)).toBe(true);await page.close();
});

test('keyboard focus and Motion off work inside the computer',async({page})=>{
  await page.addInitScript(()=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem('forest-motion','off');}});await ready(page);
  await page.locator('#computer-target').focus();await page.keyboard.press('Enter');await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
  await expect(app(page,'Projects')).toBeFocused();await page.keyboard.press('Enter');await expect(page.getByRole('dialog',{name:'Projects',exact:true})).toBeVisible();
  for(let i=0;i<20;i++){await page.keyboard.press('Tab');expect(await page.evaluate(()=>document.querySelector('#desktop').contains(document.activeElement))).toBe(true);}
  await page.keyboard.press('Escape');await page.keyboard.press('Escape');await expect(page.locator('body')).toHaveAttribute('data-phase','forest');await expect(page.locator('#computer-target')).toBeFocused();
});

test('Escape cancels a camera flight without leaving an invisible overlay',async({page})=>{
  await ready(page);await page.locator('#computer-target').click();await page.waitForTimeout(300);await page.keyboard.press('Escape');
  await expect(page.locator('body')).toHaveAttribute('data-phase','forest');await expect(page.locator('#desktop')).toHaveAttribute('inert','');
  await enter(page);await expect(app(page,'Projects')).toBeVisible();
});

test('WebGL fallback still fits the desktop and opens folders',async({page})=>{
  await page.addInitScript(()=>{const original=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){return type==='webgl'?null:original.call(this,type,...args);};});
  await ready(page);await expect(page.locator('html')).toHaveAttribute('data-renderer','fallback');await enter(page);await app(page,'Projects').click();await expect(page.getByRole('dialog',{name:'Projects',exact:true})).toBeVisible();
  await page.screenshot({path:'test-results/desktop-os/fallback.png'});
});

test('motion setting persists through the desktop start menu',async({page})=>{
  await ready(page);await enter(page);await page.locator('#start').click();await page.locator('#motion-toggle').click();
  await page.reload();await expect(page.locator('html')).toHaveAttribute('data-motion','off');await enter(page);await page.locator('#start').click();await expect(page.locator('#motion-toggle')).toHaveAttribute('aria-pressed','false');
  await page.locator('#shutdown').click();await expect(page.locator('body')).toHaveAttribute('data-phase','forest');
});
