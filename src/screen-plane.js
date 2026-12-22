// Map a responsive HTML desktop onto the four corners of the rendered CRT.
// A projective transform keeps buttons, pointer hit testing and the image aligned.
function solve(a, b) {
  const rows = a.map((row, i) => [...row, b[i]]);
  for (let i=0; i<8; i++) {
    let pivot=i;
    for(let j=i+1;j<8;j++) if(Math.abs(rows[j][i])>Math.abs(rows[pivot][i])) pivot=j;
    [rows[i],rows[pivot]]=[rows[pivot],rows[i]];
    const divisor=rows[i][i];
    for(let k=i;k<9;k++) rows[i][k]/=divisor;
    for(let j=0;j<8;j++) if(j!==i) {
      const factor=rows[j][i];
      for(let k=i;k<9;k++) rows[j][k]-=factor*rows[i][k];
    }
  }
  return rows.map(row=>row[8]);
}
export class ScreenPlane {
  constructor(element) {
    this.element=element;
    this.flash=document.createElement('div');this.flash.className='crt-flash';this.flash.setAttribute('aria-hidden','true');element.append(this.flash);
  }
  // A CRT warming up: a bright line draws across the glass, opens into the
  // picture, and the glow fades. Runs backwards as the camera pulls away.
  power(value) {
    if(value===this.lit)return;
    this.lit=value;
    const {style}=this.element,line=Math.min(1,value/.3),open=Math.max(0,(value-.3)/.7);
    style.setProperty('--screen-power',String(value));
    style.clipPath=value>0&&value<1?`inset(${(1-open*open*(3-2*open))*49.4}% ${(1-line)*50}%)`:'';
    this.flash.style.opacity=String((1-open)**2);
  }
  place(points, mobile) {
    if(points.some(p=>p.some(v=>!Number.isFinite(v))))return;
    this.width=mobile?360:760; this.height=mobile?246:520;
    const from=[[0,0],[this.width,0],[this.width,this.height],[0,this.height]];
    const h=homography(from,points); this.h=h;
    this.element.style.width=`${this.width}px`; this.element.style.height=`${this.height}px`;
    this.element.dataset.compact=String(mobile);
    this.element.style.transform=cssTransform(h);
  }
  local(x,y) {
    if(!this.h) return [0,0];
    const h=this.h,a=h[0]-x*h[6],b=h[1]-x*h[7],c=x-h[2],d=h[3]-y*h[6],e=h[4]-y*h[7],f=y-h[5];
    return [(c*e-b*f)/(a*e-b*d),(a*f-c*d)/(a*e-b*d)];
  }
}

export function homography(from,points) {
  const a=[],b=[];
  from.forEach(([x,y],i)=>{const [u,v]=points[i];a.push([x,y,1,0,0,0,-u*x,-u*y],[0,0,0,x,y,1,-v*x,-v*y]);b.push(u,v);});
  return solve(a,b);
}
// Lets the driver compile in the background; asking for the result too early
// freezes the page until it is done.
export async function linked(gl,program) {
  const parallel=gl.getExtension('KHR_parallel_shader_compile');
  while(parallel&&!gl.isContextLost()&&!gl.getProgramParameter(program,parallel.COMPLETION_STATUS_KHR))await new Promise(resolve=>setTimeout(resolve,16));
  if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw new Error('A scene shader could not link.');
}
export const cssTransform=h=>`matrix3d(${h[0]},${h[3]},0,${h[6]},${h[1]},${h[4]},0,${h[7]},0,0,1,0,${h[2]},${h[5]},0,1)`;
