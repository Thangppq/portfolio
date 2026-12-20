import sharp from 'sharp';
import { readdir, mkdir } from 'node:fs/promises';
import path from 'node:path';

// Enhance the sunlight already present in the Blender render. Green chroma and
// existing luminance keep reflected light on foliage, out of the CRT and shadows.
// Derive every frame from its original so regeneration never compounds the grade.
const root = path.resolve('public/scene');
const smooth = (a,b,x) => {const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
const files = ['desktop-dark.webp','mobile-dark.webp',...(await readdir(path.join(root,'camera'))).filter(f=>f.endsWith('.webp')).map(f=>'camera/'+f)];
for (const file of files) {
  const input=process.argv.includes('--weathered')?path.resolve('assets/jungle-scene/weathered',path.basename(file,'.webp')+'.png'):path.join(root,file);
  const {data,info} = await sharp(input).removeAlpha().raw().toBuffer({resolveWithObject:true});
  for(let i=0;i<data.length;i+=3) {
    const r=data[i]/255,g=data[i+1]/255,b=data[i+2]/255;
    const foliage=smooth(.014,.085,g-Math.max(r,b));
    const lit=smooth(.075,.42,.2126*r+.7152*g+.0722*b);
    const reflection=foliage*lit;
    data[i]=Math.round(255*(r+(1-r)*reflection*.105));
    data[i+1]=Math.round(255*(g+(1-g)*reflection*.09));
    data[i+2]=Math.round(255*(b+(1-b)*reflection*.045));
  }
  const out=path.join(root,'sunlit',file);
  await mkdir(path.dirname(out),{recursive:true});
  await sharp(data,{raw:{width:info.width,height:info.height,channels:3}}).webp({quality:92,smartSubsample:true}).toFile(out);
}
console.log(`Prepared ${files.length} matching sunlit camera frames.`);
