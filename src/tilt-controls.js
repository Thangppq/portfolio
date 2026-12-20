// Opt-in sensors, calibrated to the pose in which the visitor enables them.
export class TiltControls {
  constructor(scene,button,status) {
    this.scene=scene;this.button=button;this.status=status;this.enabled=false;this.neutral=null;
    this.onReading=event=>this.read(event);
    button.addEventListener('click',()=>this.toggle());
    screen.orientation?.addEventListener('change',()=>this.recenter());
    document.addEventListener('visibilitychange',()=>{if(!document.hidden)this.recenter();});
  }
  recenter(){this.neutral=null;this.scene.look(0,0);}
  async toggle() {
    if(this.enabled){this.stop();return;}
    if(!this.scene.motion){this.status.textContent='Turn Motion on to use tilt.';return;}
    if(!window.isSecureContext||!window.DeviceOrientationEvent){this.status.textContent='Tilt is unavailable here. You can still tap every folder.';return;}
    this.button.disabled=true;
    try {
      if(typeof DeviceOrientationEvent.requestPermission==='function') {
        const permission=await DeviceOrientationEvent.requestPermission();
        if(permission!=='granted'){this.status.textContent='Tilt permission was not granted. Touch controls still work.';return;}
      }
      if(!this.scene.motion){this.status.textContent='Turn Motion on to use tilt.';return;}
      this.enabled=true;this.neutral=null;this.button.textContent='Tilt on';this.button.setAttribute('aria-pressed','true');
      this.status.textContent='Hold comfortably, then gently lean your phone.';
      window.addEventListener('deviceorientation',this.onReading,{passive:true});
      this.timeout=setTimeout(()=>{if(!this.neutral){this.stop();this.status.textContent='No tilt sensor data received. Touch controls still work.';}},4500);
    } catch {this.status.textContent='Tilt could not start. Touch controls still work.';}
    finally{this.button.disabled=false;}
  }
  read({beta,gamma}) {
    if(!this.enabled||document.hidden||!Number.isFinite(beta)||!Number.isFinite(gamma))return;
    if(!this.neutral){this.neutral={beta,gamma};clearTimeout(this.timeout);return;}
    const delta=(a,b)=>((a-b+540)%360)-180;
    const x=delta(gamma,this.neutral.gamma)/18,y=delta(beta,this.neutral.beta)/18;
    const angle=(screen.orientation?.angle||0)*Math.PI/180;
    const dead=value=>Math.abs(value)<.025?0:value;
    this.scene.look(dead(x*Math.cos(angle)+y*Math.sin(angle)),dead(y*Math.cos(angle)-x*Math.sin(angle)));
  }
  stop(){this.enabled=false;this.neutral=null;clearTimeout(this.timeout);window.removeEventListener('deviceorientation',this.onReading);this.scene.look(0,0);this.button.textContent='Enable tilt';this.button.setAttribute('aria-pressed','false');this.status.textContent='Tilt off.';}
}
