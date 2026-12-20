import sharp from 'sharp';
import { readFile, writeFile, mkdir, unlink } from 'node:fs/promises';
import path from 'node:path';
const root = process.cwd();
const directory = path.join(root, 'public/scene');
const source = path.join(root, 'assets/jungle-scene/web-source');
await mkdir(source, { recursive:true });
for (const mode of ['desktop','mobile']) {
  const input = await readFile(path.join(directory, `${mode}-color.png`));
  await writeFile(path.join(source, `${mode}-color.png`), input);
  await sharp(input).webp({ quality:86, effort:6 }).toFile(path.join(directory, `${mode}-color.webp`));
  await unlink(path.join(directory, `${mode}-color.png`));
  for (const type of ['depth','mask']) {
    const file = path.join(directory, `${mode}-${type}.png`);
    const data = await readFile(file);
    await writeFile(path.join(source, `${mode}-${type}.png`), data);
    await sharp(data).resize({ width:640 }).grayscale().png({ compressionLevel:9 }).toFile(file + '.optimized');
    await writeFile(file, await readFile(file + '.optimized'));
    await unlink(file + '.optimized');
  }
}
await sharp(path.join(root, 'assets/jungle-scene/renders/jungle-pc-hero.png')).resize(900,560,{fit:'cover'}).webp({quality:84}).toFile(path.join(directory,'project-forest.webp'));
console.log('Web images optimized; source renders retained under assets/jungle-scene/web-source.');
