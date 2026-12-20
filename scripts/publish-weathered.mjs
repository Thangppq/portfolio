import sharp from 'sharp';
import {access,cp,mkdir,copyFile,readFile,stat} from 'node:fs/promises';
const source='assets/jungle-scene/weathered';
const sceneTime=(await stat('assets/jungle-scene/jungle-weathered.blend')).mtimeMs;
async function fresh(file){if((await stat(file)).mtimeMs<sceneTime)throw Error('Stale render: '+file);}
// Validate the complete set before replacing any public assets.
for(const mode of ['desktop','mobile']){
 for(let i=0;i<=16;i++)await fresh(`${source}/${i?`${mode}-${String(i).padStart(2,'0')}`:`${mode}-dark`}.png`);
 await fresh(`${source}/${mode}-mask.png`);
}
await fresh(`${source}/camera-metadata.json`);await fresh(`${source}/scene-metadata.json`);
const camera=JSON.parse(await readFile(`${source}/camera-metadata.json`));
for(const mode of ['desktop','mobile'])if(camera[mode].frames.length!==17)throw Error('Incomplete camera path');
const backup='assets/jungle-scene/pre-weathered-web';
try{await access(backup);}catch{await cp('public/scene',backup,{recursive:true,errorOnExist:true,force:false});}
for(const mode of ['desktop','mobile']){
 await sharp(`${source}/${mode}-dark.png`).webp({quality:92,effort:5}).toFile(`public/scene/${mode}-dark.webp`);
 await copyFile(`${source}/${mode}-mask.png`,`public/scene/${mode}-mask.png`);
 for(let i=1;i<=16;i++){
  const name=`${mode}-${String(i).padStart(2,'0')}`;
  await sharp(`${source}/${name}.png`).webp({quality:i===16?90:82,effort:5}).toFile(`public/scene/camera/${name}.webp`);
 }
}
await sharp(`${source}/desktop-dark.png`).resize({width:1000}).webp({quality:86}).toFile('public/scene/project-forest.webp');
await copyFile(`${source}/camera-metadata.json`,'public/scene/camera/metadata.json');
await copyFile(`${source}/scene-metadata.json`,'public/scene/metadata.json');
console.log('Published complete weathered camera set; previous assets preserved.');
