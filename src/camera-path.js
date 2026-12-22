import { FOREST_PAN } from './view-motion.js';
import { homography, cssTransform, linked } from './screen-plane.js';
const mix=(a,b,t)=>a+(b-a)*t;
const smooth=t=>t*t*(3-2*t);
const nextIdle=()=>new Promise(resolve=>window.requestIdleCallback?requestIdleCallback(resolve,{timeout:60}):setTimeout(resolve,16));

// Seventeen matched renders, blended on the plane of the CRT glass. Frames are
// uploaded to the GPU before the visitor clicks, so the flight never waits on a
// decode. Without WebGL the same views are drawn as transformed images.
export class CameraPath {
  constructor(canvas) {
    this.element=document.createElement('div');this.element.id='camera-path';this.element.setAttribute('aria-hidden','true');
    this.layers=[];canvas.after(this.element);
    this.cache=new Map();this.gl=null;this.unprimed=[];
  }

  // Shares the forest canvas and its full-screen quad; call with that buffer bound.
  attach(gl) {
    const compile=(type,source)=>{const shader=gl.createShader(type);gl.shaderSource(shader,source);gl.compileShader(shader);return shader;};
    const program=gl.createProgram();
    gl.attachShader(program,compile(gl.VERTEX_SHADER,`attribute vec2 aPosition; varying vec2 vScreen; void main(){ vScreen=vec2(aPosition.x*.5+.5,.5-aPosition.y*.5); gl_Position=vec4(aPosition,0.,1.); }`));
    gl.attachShader(program,compile(gl.FRAGMENT_SHADER,`
      precision highp float;
      varying vec2 vScreen;
      uniform sampler2D uFrom; uniform sampler2D uTo;
      uniform mat3 uToFrom; uniform mat3 uToTo; uniform float uMix; uniform float uAlpha;
      void main(){
        vec3 a=uToFrom*vec3(vScreen,1.),b=uToTo*vec3(vScreen,1.);
        vec3 from=texture2D(uFrom,clamp(a.xy/a.z,.001,.999)).rgb;
        vec3 to=texture2D(uTo,clamp(b.xy/b.z,.001,.999)).rgb;
        gl_FragColor=vec4(mix(from,to,uMix),uAlpha);
      }`));
    gl.bindAttribLocation(program,0,'aPosition');gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    gl.linkProgram(program);
    this.program=program;this.gl=gl;
  }

  async finish() {
    if(this.uniforms)return;
    const {gl,program}=this;
    await linked(gl,program);
    gl.useProgram(program);
    this.uniforms=Object.fromEntries(['uFrom','uTo','uToFrom','uToTo','uMix','uAlpha'].map(name=>[name,gl.getUniformLocation(program,name)]));
    gl.uniform1i(this.uniforms.uFrom,2);gl.uniform1i(this.uniforms.uTo,3);
  }

  async load(mode) {
    if(!this.cache.has(mode)) {
      const promise=(async()=>{
        const response=await fetch('/scene/camera/metadata.json');if(!response.ok)throw new Error('Camera metadata unavailable');
        const metadata=(await response.json())[mode];
        const urls=metadata.frames.map((_,i)=>i?`/scene/sunlit/camera/${mode}-${String(i).padStart(2,'0')}.webp`:`/scene/sunlit/${mode}-dark.webp`);
        // Equal steps in apparent size look like constant speed; equal steps in
        // frame number would rush the end of the approach.
        const size=metadata.frames.map(([a,b])=>Math.log(b[0]-a[0]));
        const steps=size.map(value=>(value-size[0])/(size.at(-1)-size[0]));
        return {metadata,urls,steps,textures:[],images:[],warm:null};
      })();
      this.cache.set(mode,promise);
      promise.catch(()=>{this.cache.delete(mode);});
    }
    return this.cache.get(mode);
  }

  // Resolves once every view can be shown without decoding anything. Asking for
  // one layout stops work on the other, so a rotation never waits for the old one.
  warm(data) {
    this.wanted=data;
    if(data.warm)return data.warm;
    data.warm=this.gl?this.upload(data):Promise.all(data.urls.map((_,i)=>this.image(data,i).decode()));
    data.warm.catch(()=>{data.warm=null;});
    return data.warm;
  }

  async upload(data) {
    const {textures}=data;
    const blobs=data.urls.map((url,i)=>i&&!textures[i]?fetch(url).then(r=>{if(!r.ok)throw new Error('Camera view unavailable');return r.blob();}):null);
    blobs.forEach(blob=>blob?.catch(()=>{}));
    if(this.gl)await this.finish();
    for(let i=1;i<blobs.length;i++){
      if(this.wanted!==data){data.warm=null;return;}
      if(textures[i])continue;
      const bitmap=await createImageBitmap(await blobs[i]);
      await nextIdle();
      const gl=this.gl;
      // Rotation may have dropped this layout while it was decoding.
      if(data.textures!==textures||!gl){bitmap.close();return;}
      const texture=gl.createTexture();
      gl.activeTexture(gl.TEXTURE2);gl.bindTexture(gl.TEXTURE_2D,texture);gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,false);
      gl.texImage2D(gl.TEXTURE_2D,0,gl.RGB,gl.RGB,gl.UNSIGNED_BYTE,bitmap);
      for(const [name,value] of [[gl.TEXTURE_MIN_FILTER,gl.LINEAR],[gl.TEXTURE_MAG_FILTER,gl.LINEAR],[gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE],[gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE]])gl.texParameteri(gl.TEXTURE_2D,name,value);
      textures[i]=texture;bitmap.close();this.unprimed.push([data,i]);
    }
  }

  // Drivers finish shaders and uploads on first use. Use each view once, fully
  // transparent, over an ordinary forest frame so the flight has no first uses.
  prime(base) {
    const next=this.unprimed.shift();
    if(!next||!next[0].textures[next[1]])return;
    const [data,i]=next,screen=[[0,0],[1,0],[1,1],[0,1]];
    this.drawFrames(data,i-1,.5,screen,1,1,base,0);
  }

  // Keep only the current layout on the GPU.
  async use(data) {
    for(const promise of this.cache.values()){
      const other=await promise.catch(()=>null);
      if(!other||other===data)continue;
      other.textures.forEach(texture=>this.gl?.deleteTexture(texture));
      other.textures=[];other.warm=null;
    }
  }

  image(data,i) {
    if(!data.images[i]){const img=new Image();img.src=data.urls[i];img.alt='';img.setAttribute('draggable','false');data.images[i]=img;}
    return data.images[i];
  }

  draw(data,progress,pointer,width,height,mobile,base) {
    this.element.hidden=!data||progress<=0;
    if(!data||progress<=0)return null;
    const {metadata,steps}=data;
    progress=Math.min(1,progress);
    let index=0;while(index<15&&steps[index+1]<progress)index++;
    const fraction=(progress-steps[index])/(steps[index+1]-steps[index]);
    const a=metadata.frames[index],b=metadata.frames[index+1];
    const fit=[Math.min(1,width/height/metadata.aspect)/1.045,Math.min(1,metadata.aspect/(width/height))/1.045];
    // The final camera faces the glass squarely; small head movements remain bounded.
    const yaw=pointer[0]*.018*progress,pitch=pointer[1]*.014*progress;
    const distance=Math.max(width,height)*1.8,shift=mobile?5:10;
    // Portrait phones crop the rendered bezel into a flat band and leave a small
    // glass, so they also push in until the glass spans the viewport width.
    const last=metadata.frames.at(-1),glassWidth=(last[1][0]-last[0][0])/fit[0];
    const push=mobile&&glassWidth<.97?(.97/glassWidth)**smooth(progress):1;
    const points=a.map(([u,v],i)=>{
      const x=(mix(u,b[i][0],fraction)-.5)/fit[0]*width*push;
      const y=(mix(v,b[i][1],fraction)-.5)/fit[1]*height*push;
      const rx=x*Math.cos(yaw),rz=-x*Math.sin(yaw);
      const ry=y*Math.cos(pitch)-rz*Math.sin(pitch),z=y*Math.sin(pitch)+rz*Math.cos(pitch);
      const scale=distance/(distance-z);
      return [width/2+rx*scale-pointer[0]*(shift*progress+FOREST_PAN/fit[0]*width*(1-progress)),height/2+ry*scale+pointer[1]*(shift*progress+FOREST_PAN/fit[1]*height*(1-progress))];
    });
    if(this.gl)this.drawFrames(data,index,fraction,points,width,height,base,Math.min(1,progress/.05));
    else this.drawImages(data,index,fraction,points);
    return points;
  }

  drawFrames(data,index,fraction,points,width,height,base,alpha) {
    const gl=this.gl,screen=points.map(([x,y])=>[x/width,y/height]);
    const textures=[index?data.textures[index]:base,data.textures[index+1]];
    if(!textures[0]||!textures[1])return;
    gl.useProgram(this.program);
    [this.uniforms.uToFrom,this.uniforms.uToTo].forEach((uniform,slot)=>{
      const h=homography(screen,data.metadata.frames[index+slot]);
      // The first view reuses the forest texture, which is stored upside down.
      const v=index+slot?[h[3],h[4],h[5]]:[h[6]-h[3],h[7]-h[4],1-h[5]];
      gl.uniformMatrix3fv(uniform,false,[h[0],v[0],h[6],h[1],v[1],h[7],h[2],v[2],1]);
      gl.activeTexture(gl.TEXTURE2+slot);gl.bindTexture(gl.TEXTURE_2D,textures[slot]);
    });
    gl.uniform1f(this.uniforms.uMix,fraction);gl.uniform1f(this.uniforms.uAlpha,alpha);
    gl.enable(gl.BLEND);gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    gl.drawArrays(gl.TRIANGLES,0,6);gl.disable(gl.BLEND);
  }

  drawImages(data,index,fraction,points) {
    const next=[this.image(data,index),this.image(data,index+1)];
    if(this.layers[0]!==next[0]||this.layers[1]!==next[1]){
      // Mount already-decoded nodes. Changing src on a visible image can leave
      // Safari painting old pixels with the next image's dimensions.
      this.element.replaceChildren(...next);this.layers=next;
    }
    next.forEach((image,slot)=>{
      const corners=data.metadata.frames[index+slot];
      image.style.width=`${image.naturalWidth}px`;image.style.height=`${image.naturalHeight}px`;
      const from=corners.map(([u,v])=>[u*image.naturalWidth,v*image.naturalHeight]);
      image.style.transform=cssTransform(homography(from,points));
      image.style.opacity=slot?fraction:1;
    });
  }
}
