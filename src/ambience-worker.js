// Original stereo wind and insect bed with a quiet loop seam. Generating it takes
// about 0.4 s, so it happens here instead of freezing the page on the first click.
onmessage=({data:{rate,seconds}})=>{
  const channels=[0,1].map(channel=>{
    const samples=new Float32Array(rate*seconds);
    let wind=0;
    for(let i=0;i<samples.length;i++){
      const t=i/rate;
      const seam=Math.min(1,t/.2,(seconds-t)/.2);
      wind=(wind+(Math.random()*2-1)*.025)/1.025;
      const breeze=.45+.25*Math.sin(t*Math.PI/6+channel);
      const chirp=Math.max(0,Math.sin(t*Math.PI*.5+channel))**8;
      const trill=(.5+.5*Math.sin(t*Math.PI*34))**4;
      samples[i]=seam*(wind*breeze+.018*chirp*trill*Math.sin(t*Math.PI*(5400+channel*90)));
    }
    return samples;
  });
  postMessage(channels,channels.map(samples=>samples.buffer));
};
