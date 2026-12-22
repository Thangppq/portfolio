import { FOREST_PAN } from './view-motion.js';
import { Atmosphere } from './atmosphere.js';
import { CameraPath } from './camera-path.js';
import { ScreenPlane, homography, linked } from './screen-plane.js';
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
const smooth = t => t * t * (3 - 2 * t);
// Leaves promptly and spends the saved time settling, instead of a slow start.
const LEAD = 1.5;

// A small, uniform pan preserves the silhouettes in the Blender render.
// This preserves the rendered light and atmosphere without loading the high-poly scene.
export class ForestScene {
  constructor({ canvas, target, onEnter, screen, onZoomEnd, name = '' }) {
    this.canvas = canvas;
    this.atmosphere = new Atmosphere(canvas);
    this.screen = new ScreenPlane(screen);
    this.cameraPath = new CameraPath(canvas); this.entryId=0;
    this.idleElement=document.createElement('div');this.idleElement.id='idle-screen';this.idleElement.hidden=true;this.idleElement.setAttribute('aria-hidden','true');
    const label=document.createElement('span');label.className='idle-name';label.textContent=name;this.idleElement.append(label);canvas.after(this.idleElement);
    this.onZoomEnd = onZoomEnd;
    this.elapsed = 0;
    this.target = target;
    this.onEnter = onEnter;
    this.velocity = [0, 0]; this.pointer = [0, 0];
    this.destination = [0, 0];
    this.fit = [1, 1];
    this.anchor = [.6233, .5886];
    this.zoom = 0; this.zoomSpeed = 0;
    this.zoomTarget = 0;
    this.hover = 0;
    this.hoverTarget = 0;
    this.motion = true;
    this.active = true;
    this.still = false;
    this.frame = 0;
    this.lastTime = 0; this.lastForest = 0;
    this.loadId = 0;
    this.mode = ''; this.desiredMode=''; this.bundles=new Map(); this.enterPending=false;
    this.onResize = () => this.resize();
    try {
      this.gl = canvas.getContext('webgl', { alpha: false, antialias: false, powerPreference: 'low-power' });
      if (this.gl) {
        this.setupGL(); this.cameraPath.attach(this.gl);
        this.glReady = this.finishGL().catch(() => { this.gl = null; this.cameraPath.gl = null; });
      }
    } catch {
      this.gl = null;
    }
    canvas.addEventListener('webglcontextlost', (event) => {
      event.preventDefault();
      this.gl = null; this.cameraPath.gl = null;
      canvas.classList.remove('is-ready');
      document.documentElement.dataset.renderer = 'fallback';
      this.invalidate();
    });
    target.addEventListener('focus',()=>{if(this.active){this.hoverTarget=1;this.invalidate();}});
    target.addEventListener('blur',()=>{this.hoverTarget=0;this.invalidate();});
    window.addEventListener('resize', this.onResize);
    window.visualViewport?.addEventListener('resize',this.onResize);
    this.observer=new ResizeObserver(this.onResize);this.observer.observe(canvas);
    window.addEventListener('pageshow',()=>{this.lastTime=0;this.destination=[0,0];this.onResize();});
    window.addEventListener('pointermove', (event) => {
      if (event.pointerType === 'touch' || event.buttons || this.flight || this.still) return;
      const rect = canvas.getBoundingClientRect();
      this.destination = this.motion ? [clamp((event.clientX - rect.left) / rect.width * 2 - 1, -1, 1), clamp(1 - (event.clientY - rect.top) / rect.height * 2, -1, 1)] : [0, 0];
      this.hoverTarget = this.active && this.hit(event.clientX, event.clientY) ? 1 : 0;
      document.body.classList.toggle('is-on-computer', Boolean(this.hoverTarget));
      this.invalidate();
    }, { passive: true });
    document.documentElement.addEventListener('pointerleave', () => {
      this.destination = [0, 0]; this.hoverTarget = 0;
      document.body.classList.remove('is-on-computer'); this.invalidate();
    });
    canvas.addEventListener('click', (event) => {
      if (this.active && this.hit(event.clientX, event.clientY)) this.onEnter();
    });
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) { cancelAnimationFrame(this.frame); this.frame = 0; this.lastTime = 0; }
      else this.invalidate();
    });
    this.resize();
  }

  setupGL() {
    const gl = this.gl;
    const compile = (type, source) => {
      const shader = gl.createShader(type); gl.shaderSource(shader, source); gl.compileShader(shader); return shader;
    };
    const vertex = compile(gl.VERTEX_SHADER, `attribute vec2 aPosition; varying vec2 vUv; void main(){ vUv=aPosition*.5+.5; gl_Position=vec4(aPosition,0.,1.); }`);
    const fragment = compile(gl.FRAGMENT_SHADER, `
      precision highp float;
      varying vec2 vUv;
      uniform sampler2D uColor; uniform sampler2D uMask;
      uniform vec2 uTexel; uniform vec2 uFit; uniform vec2 uPointer; uniform vec2 uAnchor;
      uniform float uZoom; uniform float uHover;
      uniform float uTime; uniform float uMotion; uniform mat3 uGlass;
      void main(){
        vec2 center=mix(vec2(.5),uAnchor,uZoom*.86);
        vec2 base=(vUv-.5)*uFit/(1.+uZoom*1.5)+center;
        // A single render has no hidden background pixels to reveal at depth edges.
        vec2 uv=base+uPointer*${FOREST_PAN};
        uv=clamp(uv,.001,.999);
        vec3 color=texture2D(uColor,uv).rgb;
        float mask=texture2D(uMask,uv).r;
        // Light varies in image coordinates, so leaf edges never slide or tear.
        // Favor already-lit green surfaces; preserve the black CRT and deep shade.
        float foliage=smoothstep(.014,.085,color.g-max(color.r,color.b))*(1.-mask);
        float lit=smoothstep(.09,.43,dot(color,vec3(.2126,.7152,.0722)));
        float breeze=uTime*.24;
        float dapple=sin(uv.x*47.+uv.y*31.+sin(breeze)*.65)
          *sin(uv.y*59.-uv.x*19.+cos(breeze*.73)*.5);
        float glint=smoothstep(.12,.88,dapple)*foliage*lit;
        color+=(1.-color)*vec3(.095,.077,.036)*glint;
        // Dilate the matched object mask: a rim on the actual silhouette,
        // never a rectangular highlight or a displaced image edge.
        if(uHover>.001){
          float outline=texture2D(uMask,uv).g;
          float outer=outline,inner=outline,halo=0.;
          for(int i=0;i<8;i++){
            float a=float(i)*.78539816;
            vec2 direction=vec2(cos(a),sin(a));
            float nearMask=texture2D(uMask,clamp(uv+direction*uTexel*2.4,.001,.999)).g;
            outer=max(outer,nearMask);inner=min(inner,nearMask);
            halo+=texture2D(uMask,clamp(uv+direction*uTexel*9.,.001,.999)).g*.125;
          }
          float rim=max(outer-outline,0.)+max(outline-inner,0.)*.16;
          float aura=max(halo-outline,0.);
          color+=vec3(.78,.92,.58)*(rim*.65+aura*.18)*uHover;
          color+=vec3(.012,.022,.009)*mask*uHover;
        }
        // Screen coordinates are measured from the matched camera renders.
        // Work in displaced image UVs so the light stays attached to the glass.
        vec3 glassPoint=uGlass*vec3(uv.x,1.-uv.y,1.);
        vec2 p=glassPoint.xy/glassPoint.z;
        float sx=p.x,sy=p.y;
        float glass=smoothstep(0.,.04,sx)*(1.-smoothstep(.96,1.,sx))
          *smoothstep(0.,.045,sy)*(1.-smoothstep(.955,1.,sy))*mask;
        // Mostly unpowered glass; two softly edged white pulses per cycle.
        float cycle=mod(uTime,7.8);
        float flicker=.32*exp(-pow((cycle-1.3)/.16,2.))
          +.19*exp(-pow((cycle-2.6)/.23,2.));
        float scan=.7+.3*sin(sy*400.);
        color+=vec3(1.)*glass*flicker*scan*uMotion;
        gl_FragColor=vec4(color,1.);
      }
    `);
    this.program = gl.createProgram(); gl.attachShader(this.program, vertex); gl.attachShader(this.program, fragment);
    gl.bindAttribLocation(this.program, 0, 'aPosition'); gl.linkProgram(this.program);
    const buffer = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1,-1, 1,-1, -1,1, -1,1, 1,-1, 1,1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  }

  async finishGL() {
    const gl = this.gl;
    await linked(gl, this.program);
    gl.useProgram(this.program);
    this.uniforms = Object.fromEntries(['uTexel','uFit','uPointer','uAnchor','uZoom','uHover','uTime','uMotion','uGlass'].map((key) => [key, gl.getUniformLocation(this.program, key)]));
    this.textures = [];
    ['uColor','uMask'].forEach((name, i) => {
      gl.uniform1i(gl.getUniformLocation(this.program, name), i);
      const texture = gl.createTexture(); this.textures.push(texture); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, texture);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    });
  }

  async load(mode) {
    const id=++this.loadId;
    if(!this.bundles.has(mode)) {
      const image=async url=>{const img=new Image();img.src=url;await img.decode();return img;};
      const promise=Promise.all([
        image(`/scene/sunlit/${mode}-dark.webp`),image(`/scene/${mode}-mask.png`),
        fetch('/scene/metadata.json').then(r=>{if(!r.ok)throw new Error('Missing scene metadata');return r.json();}),
        this.cameraPath.load(mode),
      ]).then(([color,mask,metadata,camera])=>({color,mask,metadata,camera}));
      this.bundles.set(mode,promise);promise.catch(()=>this.bundles.delete(mode));
    }
    try {
      const bundle=await this.bundles.get(mode);
      await this.glReady;
      if(id!==this.loadId||mode!==this.desiredMode)return;
      const {color,mask,metadata,camera}=bundle;
      // Outside, the forest appears first and the zoom views follow in idle time.
      // Inside, the new layout must be complete before it replaces the old one.
      const warm=this.cameraPath.warm(camera);
      if(this.active)warm.catch(()=>{});else await warm;
      if(id!==this.loadId||mode!==this.desiredMode)return;
      // Commit the complete layout together. Never apply portrait proportions to
      // a landscape texture while new network requests are still outstanding.
      const maskData=this.readImage(mask);
      if(this.gl) {
        const gl=this.gl;gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
        [color,mask].forEach((img,i)=>{gl.activeTexture(gl.TEXTURE0+i);gl.bindTexture(gl.TEXTURE_2D,this.textures[i]);gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,img);});
      }
      this.mode=mode;this.imageAspect=color.naturalWidth/color.naturalHeight;this.texel=[1/color.naturalWidth,1/color.naturalHeight];
      this.anchor=[metadata[mode].anchor[0],1-metadata[mode].anchor[1]];
      this.maskData=maskData;this.cameraData=camera;void this.cameraPath.use(camera);
      const h=homography(camera.metadata.frames[0],[[0,0],[1,0],[1,1],[0,1]]);
      this.glassMatrix=[h[0],h[3],h[6],h[1],h[4],h[7],h[2],h[5],1];
      this.ready=true;this.pointer=[0,0];this.destination=[0,0];this.velocity=[0,0];
      this.measure();
      this.canvas.classList.toggle('is-ready',Boolean(this.gl));
      document.documentElement.dataset.renderer=this.gl?'webgl':'fallback';
      document.documentElement.dataset.sceneReady='true';
      document.querySelector('#scene-status').textContent='Forest scene ready. Click the computer to explore.';
      this.invalidate();
    } catch {
      if(id!==this.loadId)return;
      if(!this.ready){this.canvas.classList.remove('is-ready');document.documentElement.dataset.renderer='fallback';}
      document.documentElement.dataset.sceneReady='true';
      document.querySelector('#scene-status').textContent='The computer view could not load. Tap the computer to retry.';
    }
  }

  readImage(image) {
    const canvas = document.createElement('canvas'); canvas.width = image.width; canvas.height = image.height;
    const context = canvas.getContext('2d', { willReadFrequently: true }); context.drawImage(image, 0, 0);
    return { width: canvas.width, height: canvas.height, pixels: context.getImageData(0, 0, canvas.width, canvas.height).data };
  }

  sample(image, u, v) {
    const x = Math.floor(clamp(u, 0, .99999) * image.width);
    const y = Math.floor(clamp(1 - v, 0, .99999) * image.height);
    return image.pixels[(y * image.width + x) * 4] / 255;
  }

  hit(x, y) {
    if (!this.maskData || !this.active || this.flight) return false;
    const rect=this.canvas.getBoundingClientRect();
    const u=((x-rect.left)/rect.width-.5)*this.fit[0]+.5+this.pointer[0]*FOREST_PAN;
    const v=(.5-(y-rect.top)/rect.height)*this.fit[1]+.5+this.pointer[1]*FOREST_PAN;
    return this.sample(this.maskData,u,v)>.5;
  }

  resize() {
    const {width,height}=this.canvas.getBoundingClientRect();
    if(width<2||height<2)return;
    const mode=width<=680?'mobile':'desktop';
    if(mode!==this.desiredMode){
      this.desiredMode=mode;
      if(!this.imageAspect)this.imageAspect=mode==='mobile'?.625:1.6;
      this.pendingLoad=this.load(mode);
    }
    this.measure();this.invalidate();
  }

  measure() {
    const {width,height}=this.rect=this.canvas.getBoundingClientRect();
    if(width<2||height<2)return;
    this.lastForest=0;
    const ratio=width/height;
    this.fit=[Math.min(1,ratio/this.imageAspect)/1.045,Math.min(1,this.imageAspect/ratio)/1.045];
    // Allow finer detail on dense displays when the visible crop has enough texels.
    const sourceDensity = this.texel
      ? Math.min(this.fit[0] / (width * this.texel[0]), this.fit[1] / (height * this.texel[1]))
      : 1.75;
    const dpr = Math.min(window.devicePixelRatio || 1, clamp(sourceDensity, 1.75, 2.5));
    const w=Math.round(width*dpr),h=Math.round(height*dpr);
    if(this.canvas.width!==w||this.canvas.height!==h){
      this.canvas.width=w;this.canvas.height=h;
      this.atmosphere.resize(width,height);
      if(this.gl)this.gl.viewport(0,0,w,h);
    }
  }

  setMotion(value) {
    this.motion = value;
    if (!value) { this.pointer = [0, 0]; this.destination = [0, 0]; this.velocity=[0,0]; if(this.flight)this.flight.duration=0; }
    this.invalidate();
  }

  look(x,y) {
    if(!this.motion||this.flight)return;
    this.destination=[clamp(x,-1,1),clamp(y,-1,1)];this.invalidate();
  }

  async enter(reduced = false) {
    const id=++this.entryId;this.enterPending=true;
    // The glow answers a tap at once if the views are still loading.
    this.active=false;this.destination=[0,0];this.hoverTarget=1;this.invalidate();
    if(!this.bundles.has(this.desiredMode))this.pendingLoad=this.load(this.desiredMode);
    // Rotation may replace a pending request while the visitor is entering.
    // Wait for the latest layout instead of letting an older request win.
    for(;;){
      const pending=this.pendingLoad;await pending;
      if(this.cameraData&&this.mode===this.desiredMode)await this.cameraPath.warm(this.cameraData);
      if(id!==this.entryId||this.active)return false;
      if(pending===this.pendingLoad)break;
    }
    this.enterPending=false;this.hoverTarget=0;document.body.classList.remove('is-on-computer');
    if(this.mode!==this.desiredMode||!this.cameraData)throw new Error('View unavailable');
    this.fly(1,reduced?0:2100);return true;
  }

  leave(reduced = false) {
    this.entryId++;this.enterPending=false;this.active = true; this.hoverTarget = 0;
    this.fly(0, reduced ? 0 : 1500);
  }

  // Typing on a swaying screen is unpleasant, so the editor holds the view.
  hold(still) { this.still = still; if (still) this.destination = [0, 0]; this.invalidate(); }

  // Turning around mid-flight keeps the current speed, and shorter trips take less time.
  fly(target, duration) {
    duration *= .45 + .55 * Math.abs(target - this.zoom);
    this.zoomTarget = target;
    this.flight = { from: this.zoom, speed: this.zoomSpeed * duration / 1000 / LEAD, start: null, duration };
    this.screen.element.classList.add('is-moving');
    this.invalidate();
  }

  invalidate() {
    if (!this.frame && !document.hidden) this.frame = requestAnimationFrame((time) => this.draw(time));
  }

  draw(time) {
    this.frame = 0;
    const settling = this.flight || Math.abs(this.hover-this.hoverTarget)>.004 || this.pointer.some((value,i)=>Math.abs(value-this.destination[i])>.0004) || this.velocity.some(value=>Math.abs(value)>.001);
    // Ambient life alone runs at up to 60 fps; the forest light behind it at 30.
    if (!settling && this.lastTime && time - this.lastTime < 14) { this.invalidate(); return; }
    const dt = Math.min((time - (this.lastTime || time - 16)) / 1000, .05); this.lastTime = time;
    // Fireflies and butterflies drift past as the camera leans in, then rest.
    const ambient = this.motion && this.zoom < .45;
    if (ambient) this.elapsed += dt;
    const ease = 1 - Math.exp(-dt * 6);
    // Critically damped response: continuous velocity without overshoot or snaps.
    const omega=12,decay=Math.exp(-omega*dt);
    for(let i=0;i<2;i++){
      const offset=this.pointer[i]-this.destination[i],step=(this.velocity[i]+omega*offset)*dt;
      this.pointer[i]=this.destination[i]+(offset+step)*decay;
      this.velocity[i]=(this.velocity[i]-omega*step)*decay;
    }
    if(this.flight) {
      const flight=this.flight,before=this.zoom;
      if(flight.start===null) flight.start=time;
      const t=flight.duration ? Math.min(1,(time-flight.start)/flight.duration) : 1;
      // Minimum-jerk path from the current position and speed to a full stop.
      const u=1-(1-t)**LEAD,u3=u*u*u;
      const travel=(this.zoomTarget-flight.from)*u3*(10-15*u+6*u*u)+flight.speed*(u-u3*(6-8*u+3*u*u));
      this.zoom=t===1?this.zoomTarget:clamp(flight.from+travel,0,1);
      this.zoomSpeed=t===1?0:(this.zoom-before)/dt;
      if(t===1) { this.flight=null; this.screen.element.classList.remove('is-moving'); this.onZoomEnd?.(!this.active); }
    }
    this.hover += (this.hoverTarget - this.hover) * ease;
    const rect=this.rect;
    if(!rect||rect.width<2||rect.height<2)return;
    const mobile=rect.width<=680,gl=this.gl;
    if (gl && this.ready && (this.zoom<.05 || !this.cameraData) && (settling || time-this.lastForest>30)) {
      this.lastForest=time;
      gl.useProgram(this.program);
      gl.uniform2fv(this.uniforms.uTexel,this.texel);
      gl.uniform2fv(this.uniforms.uFit, this.fit); gl.uniform2fv(this.uniforms.uPointer, this.pointer); gl.uniform2fv(this.uniforms.uAnchor, this.anchor);
      gl.uniform1f(this.uniforms.uTime, this.elapsed); gl.uniform1f(this.uniforms.uMotion, this.motion ? 1 : 0); gl.uniformMatrix3fv(this.uniforms.uGlass,false,this.glassMatrix);
      gl.uniform1f(this.uniforms.uZoom, 0); gl.uniform1f(this.uniforms.uHover, this.hover); gl.drawArrays(gl.TRIANGLES, 0, 6);
      if(this.zoom===0)this.cameraPath.prime(this.textures[0]);
    }
    const x = ((this.anchor[0] - this.pointer[0] * FOREST_PAN - .5) / this.fit[0] + .5) * 100;
    const y = (.5 - (this.anchor[1] - this.pointer[1] * FOREST_PAN - .5) / this.fit[1]) * 100;
    if (this.active) { this.target.style.left = `${x}%`; this.target.style.top = `${y}%`; }
    const points=this.cameraPath.draw(this.cameraData,this.zoom,this.pointer,rect.width,rect.height,mobile,this.textures?.[0]);
    if(points)this.screen.place(points,mobile);
    else {
      const corners=this.cameraData?.metadata.frames[0] || (this.mode==='mobile' ? [[.316,.362],[.603,.379],[.603,.517],[.318,.492]] : [[.545,.295],[.708,.320],[.707,.526],[.547,.489]]);
      this.screen.place(corners.map(([u,v])=>[((u-.5-this.pointer[0]*FOREST_PAN)/this.fit[0]+.5)*rect.width,((v-.5+this.pointer[1]*FOREST_PAN)/this.fit[1]+.5)*rect.height]),mobile);
    }
    // Power follows the camera, rather than an independent timer that can pop early.
    this.screen.power(smooth(clamp((this.zoom-.5)/.42,0,1)));
    this.idleElement.hidden=!this.ready || this.zoom>=.4;
    if(!this.idleElement.hidden){
      const style=this.screen.element.style;
      this.idleElement.style.width=style.width;this.idleElement.style.height=style.height;this.idleElement.style.transform=style.transform;
      this.idleElement.dataset.compact=String(mobile);
      this.idleElement.style.opacity=String((.78+this.hover*.22)*(1-smooth(this.zoom/.4)));
    }
    this.atmosphere.lean(this.zoom/.45, x, y);
    this.atmosphere.draw(this.elapsed, ambient, this.pointer, this.velocity);
    const difference = Math.abs(this.zoom - this.zoomTarget) + Math.abs(this.hover - this.hoverTarget) + this.pointer.reduce((total, value, i) => total + Math.abs(value - this.destination[i]), 0);
    if (difference + this.velocity.reduce((sum,value)=>sum+Math.abs(value)*.05,0) > .0004 || ambient || this.flight) this.invalidate();
  }
}
