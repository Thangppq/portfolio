import {test,expect} from '@playwright/test';
test('idle name follows the glass, hover highlights the PC, and entry replaces the name',async({page})=>{
 await page.addInitScript(()=>{const get=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(type,...args){const gl=get.call(this,type,...args);if(type!=='webgl'||!gl||gl.hoverTracked)return gl;gl.hoverTracked=true;const names=new Map(),loc=gl.getUniformLocation.bind(gl),put=gl.uniform1f.bind(gl);gl.getUniformLocation=(p,n)=>{const l=loc(p,n);names.set(l,n);return l;};gl.uniform1f=(l,v)=>{if(names.get(l)==='uHover')window.pcHover=v;return put(l,v);};return gl;};});
 await page.goto('/');await expect(page.locator('#idle-screen')).toBeVisible();await expect(page.locator('#idle-screen')).toHaveText('Minh Thang Nguyen');
 await page.locator('#computer-target').hover();await page.waitForFunction(()=>window.pcHover>.7);
 expect(await page.locator('#idle-screen').evaluate(el=>el.style.transform===document.querySelector('#desktop').style.transform)).toBe(true);
 await page.locator('#computer-target').click();await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');await expect(page.locator('#idle-screen')).toBeHidden();
 await page.locator('#leave').click();await expect(page.locator('body')).toHaveAttribute('data-phase','forest');await expect(page.locator('#idle-screen')).toBeVisible();
 await page.setViewportSize({width:390,height:844});await expect(page.locator('#idle-screen')).toHaveAttribute('data-compact','true');
 expect(await page.locator('#idle-screen').evaluate(el=>el.style.transform===document.querySelector('#desktop').style.transform)).toBe(true);
});
