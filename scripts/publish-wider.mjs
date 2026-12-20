import sharp from 'sharp';
import {readFile,writeFile,copyFile,mkdir} from 'node:fs/promises';
const from='assets/jungle-scene/wider-desktop';
const backup='assets/jungle-scene/pre-wider-camera';await mkdir(backup,{recursive:true});
for(const name of ['desktop-dark.webp','desktop-depth.png','desktop-mask.png','metadata.json'])await copyFile(`public/scene/${name}`,`${backup}/${name}`,1).catch(e=>{if(e.code!=='EEXIST')throw e;});
await copyFile('public/scene/camera/metadata.json',`${backup}/camera-metadata.json`,1).catch(e=>{if(e.code!=='EEXIST')throw e;});
for(let i=1;i<=16;i++){
  const name=`desktop-${String(i).padStart(2,'0')}`;
  await copyFile(`public/scene/camera/${name}.webp`,`${backup}/${name}.webp`,1).catch(e=>{if(e.code!=='EEXIST')throw e;});
  await sharp(`${from}/${name}.png`).webp({quality:i===16?88:78,effort:5}).toFile(`public/scene/camera/${name}.webp`);
  await copyFile(`${from}/${name}.png`,`assets/jungle-scene/camera-path/${name}.png`);
}
await sharp(`${from}/desktop-dark.png`).webp({quality:90,effort:5}).toFile('public/scene/desktop-dark.webp');
await sharp(`${from}/desktop-dark.png`).resize({width:1000}).webp({quality:82,effort:5}).toFile('public/scene/project-forest.webp');
await copyFile(`${from}/desktop-dark.png`,'assets/jungle-scene/web-source/desktop-dark.png');
for(const pass of ['depth','mask'])await sharp(`${from}/desktop-${pass}.png`).png({compressionLevel:9}).toFile(`public/scene/desktop-${pass}.png`);
const camera=JSON.parse(await readFile('public/scene/camera/metadata.json'));
camera.desktop=JSON.parse(await readFile(`${from}/camera-metadata.json`));
await writeFile('public/scene/camera/metadata.json',JSON.stringify(camera));
await writeFile('assets/jungle-scene/camera-path/metadata.json',JSON.stringify(camera));
const scene=JSON.parse(await readFile('public/scene/metadata.json'));
scene.desktop=JSON.parse(await readFile(`${from}/scene-metadata.json`));
await writeFile('public/scene/metadata.json',JSON.stringify(scene,null,2));
console.log('Wider desktop assets published; mobile camera retained.');
