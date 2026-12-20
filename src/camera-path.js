import { FOREST_PAN } from './view-motion.js';
import { homography, cssTransform } from './screen-plane.js';
const mix=(a,b,t)=>a+(b-a)*t;

export class CameraPath {
  constructor(canvas) {
    this.element=document.createElement('div');this.element.id='camera-path';this.element.setAttribute('aria-hidden','true');
    this.layers=[];canvas.after(this.element);
    this.cache=new Map();this.progress=0;
  }
  async load(mode) {
    if(!this.cache.has(mode)) {
      const promise=(async()=>{
        const response=await fetch('/scene/camera/metadata.json');if(!response.ok)throw new Error('Camera metadata unavailable');
        const metadata=(await response.json())[mode];
        const images=await Promise.all(metadata.frames.map(async(_,i)=>{
          const img=new Image();img.src=i?`/scene/sunlit/camera/${mode}-${String(i).padStart(2,'0')}.webp`:`/scene/sunlit/${mode}-dark.webp`;
          img.alt='';img.setAttribute('draggable','false');await img.decode();return img;
        }));return {metadata,images};
      })();
      this.cache.set(mode,promise);
      promise.catch(()=>{this.cache.delete(mode);});
    }
    return this.cache.get(mode);
  }
  draw(data,progress,pointer,width,height,mobile) {
    this.element.hidden=!data||progress<=0;
    if(!data||progress<=0)return null;
    const {metadata,images}=data;
    const position=Math.min(1,Math.max(0,progress))*16;
    const index=Math.min(15,Math.floor(position)),fraction=position-index;
    const a=metadata.frames[index],b=metadata.frames[index+1];
    const fit=[Math.min(1,width/height/metadata.aspect)/1.045,Math.min(1,metadata.aspect/(width/height))/1.045];
    // The final camera faces the glass squarely; small head movements remain bounded.
    const yaw=pointer[0]*.018*progress,pitch=pointer[1]*.014*progress;
    const distance=Math.max(width,height)*1.8,shift=mobile?5:10;
    // Portrait phones crop the rendered bezel into a flat band and leave a
    // small glass. Push the last part of the flight in until the glass spans
    // the viewport width; the render still covers the screen when scaled up.
    const last=metadata.frames[metadata.frames.length-1];
    const glassWidth=(last[1][0]-last[0][0])/fit[0];
    const settle=Math.min(1,Math.max(0,(progress-.5)/.5));
    const push=mobile&&glassWidth<.97?1+(.97/glassWidth-1)*settle*settle*(3-2*settle):1;
    const points=a.map(([u,v],i)=>{
      const x=(mix(u,b[i][0],fraction)-.5)/fit[0]*width*push;
      const y=(mix(v,b[i][1],fraction)-.5)/fit[1]*height*push;
      const rx=x*Math.cos(yaw),rz=-x*Math.sin(yaw);
      const ry=y*Math.cos(pitch)-rz*Math.sin(pitch),z=y*Math.sin(pitch)+rz*Math.cos(pitch);
      const scale=distance/(distance-z);
      return [width/2+rx*scale-pointer[0]*(shift*progress+FOREST_PAN/fit[0]*width*(1-progress)),height/2+ry*scale+pointer[1]*(shift*progress+FOREST_PAN/fit[1]*height*(1-progress))];
    });
    const next=[images[index],images[index+1]];
    if(this.layers[0]!==next[0]||this.layers[1]!==next[1]){
      // Mount already-decoded nodes. Changing src on a visible image can leave
      // Safari painting old pixels with the next image's dimensions.
      this.element.replaceChildren(...next);this.layers=next;
    }
    this.layers.forEach((layer,slot)=>{
      const image=images[index+slot],corners=metadata.frames[index+slot];

      layer.style.width=`${image.naturalWidth}px`;layer.style.height=`${image.naturalHeight}px`;
      const from=corners.map(([u,v])=>[u*image.naturalWidth,v*image.naturalHeight]);
      layer.style.transform=cssTransform(homography(from,points));
      layer.style.opacity=slot?fraction:1;
    });
    return points;
  }
}
