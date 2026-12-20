import {test,expect} from '@playwright/test';
test('rotating with delayed image downloads never stretches a loaded texture',async({browser})=>{
 const page=await browser.newPage({viewport:{width:390,height:760},isMobile:true,hasTouch:true});
 await page.addInitScript(()=>{
   window.aspectErrors=[];
   const original=HTMLCanvasElement.prototype.getContext;
   HTMLCanvasElement.prototype.getContext=function(type,...args){
     const gl=original.call(this,type,...args);if(type!=='webgl'||!gl||gl.tracked)return gl;gl.tracked=true;
     const names=new Map();let slot=gl.TEXTURE0,aspect=0,fit=null;
     const location=gl.getUniformLocation.bind(gl),uniform=gl.uniform2fv.bind(gl),active=gl.activeTexture.bind(gl),texture=gl.texImage2D.bind(gl),draw=gl.drawArrays.bind(gl);
     gl.getUniformLocation=(p,name)=>{const v=location(p,name);names.set(v,name);return v;};
     gl.uniform2fv=(l,v)=>{if(names.get(l)==='uFit')fit=[...v];return uniform(l,v);};
     gl.activeTexture=v=>{slot=v;return active(v);};
     gl.texImage2D=(...a)=>{const img=a.at(-1);if(slot===gl.TEXTURE0&&img?.naturalWidth)aspect=img.naturalWidth/img.naturalHeight;return texture(...a);};
     gl.drawArrays=(...a)=>{if(fit&&aspect){const error=Math.abs(fit[0]/fit[1]*aspect/(gl.canvas.width/gl.canvas.height)-1);if(error>.01)window.aspectErrors.push(error);}return draw(...a);};return gl;
   };
 });
 await page.route('**/scene/sunlit/*-dark.webp',async route=>{await new Promise(resolve=>setTimeout(resolve,500));await route.continue();});
 await page.goto('/');await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true');
 await page.setViewportSize({width:844,height:390});await page.waitForTimeout(180);
 await page.setViewportSize({width:390,height:760});await page.waitForTimeout(850);
 expect(await page.evaluate(()=>window.aspectErrors)).toEqual([]);
 await page.close();
});

test('rotate, enter, reload, leave, and reopen retain a fitted usable desktop',async({browser})=>{
 const page=await browser.newPage({viewport:{width:390,height:760},isMobile:true,hasTouch:true});
 const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.goto('/');await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true');
 await page.setViewportSize({width:844,height:390});await page.locator('#computer-target').tap();
 await page.setViewportSize({width:390,height:760});await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
 await page.reload();await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true');
 for(let i=0;i<2;i++){
   await page.locator('#computer-target').tap();await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
   const box=await page.locator('#desktop').boundingBox();expect(box.width/box.height).toBeGreaterThan(1.3);expect(box.width/box.height).toBeLessThan(1.7);expect(box.x).toBeGreaterThan(0);expect(box.x+box.width).toBeLessThan(390);
   await page.getByRole('button',{name:'Open Projects',exact:true}).first().tap();await expect(page.getByRole('dialog',{name:'Projects',exact:true})).toBeVisible();
   await page.getByRole('button',{name:'Close Projects',exact:true}).tap();await page.locator('#leave').tap();await expect(page.locator('body')).toHaveAttribute('data-phase','forest');
 }
 expect(errors).toEqual([]);await page.close();
});
