import {test,expect} from '@playwright/test';

test('hover preserves rendered silhouettes as a single translation',async({page})=>{
 await page.setViewportSize({width:800,height:500});
 await page.addInitScript(()=>{
  const original=HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext=function(type,...args){
   const gl=original.call(this,type,...args);if(type!=='webgl'||!gl||gl.tracked)return gl;gl.tracked=true;
   const names=new Map(),loc=gl.getUniformLocation.bind(gl),u2=gl.uniform2fv.bind(gl),u1=gl.uniform1f.bind(gl),draw=gl.drawArrays.bind(gl);
   window.samplePointer=0;window.captureFrame=false;
   gl.getUniformLocation=(p,n)=>{const l=loc(p,n);names.set(l,n);return l;};
   gl.uniform2fv=(l,v)=>u2(l,names.get(l)==='uPointer'?[window.samplePointer,0]:v);
   gl.uniform1f=(l,v)=>u1(l,['uTime','uHover','uMotion'].includes(names.get(l))?0:v);
   gl.drawArrays=(...a)=>{draw(...a);if(window.captureFrame){
    const pixels=new Uint8Array(gl.canvas.width*gl.canvas.height*4);
    gl.readPixels(0,0,gl.canvas.width,gl.canvas.height,gl.RGBA,gl.UNSIGNED_BYTE,pixels);
    window.sampleFrame=pixels;window.captureFrame=false;
   }};return gl;
  };
 });
 await page.goto('/?motion=on');await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true');
 await expect(page.locator('html')).toHaveAttribute('data-renderer','webgl');
 await expect(page.locator('#scene-status')).toContainText('Forest scene ready');
 await page.evaluate(()=>{window.captureFrame=true;});await page.waitForFunction(()=>!window.captureFrame);
 await page.evaluate(()=>{window.baseline=window.sampleFrame;window.samplePointer=2/(1.045*800*.004);window.captureFrame=true;});
 await page.waitForFunction(()=>!window.captureFrame);
 const error=await page.evaluate(()=>{
  let sum=0,count=0,large=0,min=255,max=0;
  for(let y=20;y<480;y++)for(let x=20;x<778;x++)for(let c=0;c<3;c++){
   const diff=Math.abs(window.sampleFrame[(y*800+x)*4+c]-window.baseline[(y*800+x+2)*4+c]);
   sum+=diff;count++;if(diff>6)large++;const value=window.baseline[(y*800+x)*4+c];min=Math.min(min,value);max=Math.max(max,value);
  }return {mean:sum/count,large:large/count,range:max-min};
 });
 expect(error.range).toBeGreaterThan(80);
 expect(error.mean).toBeLessThan(.5);expect(error.large).toBeLessThan(.005);
});
