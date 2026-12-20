import sharp from 'sharp';
// Keep the original hit mask in red. Green contains a closed, hole-filled
// silhouette so cracks, vents, and individual keys do not acquire neon edges.
for(const mode of ['desktop','mobile']){
 const file=`public/scene/${mode}-mask.png`;
 const {data,info}=await sharp(file).extractChannel(0).raw().toBuffer({resolveWithObject:true});
 const w=info.width,h=info.height,size=w*h,radius=2;
 let shape=Uint8Array.from(data,v=>v>127?1:0);
 function pass(input,horizontal,dilate){const out=new Uint8Array(size);for(let y=0;y<h;y++)for(let x=0;x<w;x++){let value=dilate?0:1;for(let d=-radius;d<=radius;d++){const xx=x+(horizontal?d:0),yy=y+(horizontal?0:d);const sample=xx>=0&&xx<w&&yy>=0&&yy<h?input[yy*w+xx]:0;value=dilate?Math.max(value,sample):Math.min(value,sample);}out[y*w+x]=value;}return out;}
 shape=pass(pass(shape,true,true),false,true);shape=pass(pass(shape,true,false),false,false);
 // Remove thin cable/grass spurs from the highlight while retaining hit testing.
 shape=pass(pass(shape,true,false),false,false);shape=pass(pass(shape,true,true),false,true);
 const outside=new Uint8Array(size),queue=new Int32Array(size);let head=0,tail=0;
 function add(i){if(!shape[i]&&!outside[i]){outside[i]=1;queue[tail++]=i;}}
 for(let x=0;x<w;x++){add(x);add((h-1)*w+x);}for(let y=0;y<h;y++){add(y*w);add(y*w+w-1);}
 while(head<tail){const i=queue[head++],x=i%w;if(x)add(i-1);if(x<w-1)add(i+1);if(i>=w)add(i-w);if(i<size-w)add(i+w);}
 const soft=await sharp(Buffer.from(outside.map(v=>v?0:255)),{raw:{width:w,height:h,channels:1}}).blur(.65).greyscale().raw().toBuffer();
 const rgb=Buffer.alloc(size*3);for(let i=0;i<size;i++){rgb[i*3]=data[i];rgb[i*3+1]=soft[i];rgb[i*3+2]=0;}
 const png=await sharp(rgb,{raw:{width:w,height:h,channels:3}}).png({compressionLevel:9}).toBuffer();await sharp(png).toFile(file);
}
console.log('Prepared clean hover silhouettes; original hit masks retained in red.');
