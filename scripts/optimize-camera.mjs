import sharp from 'sharp';
import {mkdir,copyFile} from 'node:fs/promises';
const out='public/scene/camera';await mkdir(out,{recursive:true});
for(const mode of ['desktop','mobile'])for(let i=1;i<=16;i++){
 const name=`${mode}-${String(i).padStart(2,'0')}`;
 await sharp(`assets/jungle-scene/camera-path/${name}.png`).webp({quality:i===16?88:78,effort:5}).toFile(`${out}/${name}.webp`);
}
await copyFile('assets/jungle-scene/camera-path/metadata.json',`${out}/metadata.json`);
