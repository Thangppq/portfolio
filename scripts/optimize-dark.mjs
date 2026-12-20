import sharp from 'sharp';
for(const mode of ['desktop','mobile']) await sharp(`assets/jungle-scene/web-source/${mode}-dark.png`).webp({quality:86,effort:6}).toFile(`public/scene/${mode}-dark.webp`);
