import { chromium, webkit } from '@playwright/test';
import assert from 'node:assert/strict';
for (const [type, mobile] of [[chromium, false], [chromium, true], [webkit, true]]) {
  const browser = await type.launch(type === chromium ? {channel:'chrome'} : {});
  const page = await browser.newPage({ viewport: mobile ? {width:390,height:844} : {width:1440,height:900}, hasTouch: mobile });
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(() => {
    const Native=window.AudioContext || window.webkitAudioContext;
    window.audioProbe={contexts:[],gains:[],tones:0,loops:0,supported:!!Native,peak:0};
    if(!Native)return;
    window.AudioContext=class extends Native {
      constructor(...args){super(...args);window.audioProbe.contexts.push(this);}
      createGain(){const g=super.createGain();
        if(!window.audioProbe.gains.length){const meter=this.createAnalyser();g.connect(meter);const samples=new Float32Array(meter.fftSize);setInterval(()=>{meter.getFloatTimeDomainData(samples);for(const value of samples)window.audioProbe.peak=Math.max(window.audioProbe.peak,Math.abs(value));},10);}
        window.audioProbe.gains.push(g);return g;}
      createOscillator(){window.audioProbe.tones++;return super.createOscillator();}
      createBufferSource(){window.audioProbe.loops++;return super.createBufferSource();}
    };
  });
  const ready=async()=>{await page.waitForSelector('html[data-scene-ready="true"]',{timeout:30000});};
  const enter=async()=>{await page.locator('#computer-target')[mobile?'tap':'click']();await page.waitForSelector('body[data-phase="desktop"]');};
  const menu=async()=>{if(!await page.locator('#start-menu').isVisible())await page.locator('#start').click();};
  await page.goto('http://127.0.0.1:4175/');await ready();
  assert.equal(await page.evaluate(()=>audioProbe.contexts.length),0);
  if(await page.evaluate(()=>audioProbe.supported)){
    await page.locator('#forest-sound')[mobile?'tap':'click']();
    await page.waitForFunction(()=>audioProbe.contexts[0]?.state==='running');
    assert.equal(await page.locator('#forest-sound').getAttribute('aria-pressed'),'true');
    await page.waitForFunction(()=>audioProbe.tones>=4);
    assert.ok(await page.evaluate(()=>audioProbe.peak>.01),'Forest bird phrase reaches the master output');
  }
  await enter();
  if(!await page.evaluate(()=>audioProbe.supported)){
    await menu();assert.equal(await page.locator('#sound-toggle').textContent(),'Sound unavailable');
    assert.deepEqual(errors,[]);console.log(type.name()+': unavailable audio fallback passed (engine has no Web Audio)');await browser.close();continue;
  }
  assert.equal(await page.evaluate(()=>audioProbe.contexts[0].state),'running');
  assert.ok(await page.evaluate(()=>audioProbe.tones>=4));
  assert.ok(await page.evaluate(()=>audioProbe.gains[1].gain.value<.2));
  await page.evaluate(()=>{audioProbe.peak=0;});
  const tonesBefore=await page.evaluate(()=>audioProbe.tones);
  await page.getByRole('button',{name:'Open Projects',exact:true}).first()[mobile?'tap':'click']();
  await page.waitForTimeout(250);
  assert.ok(await page.evaluate(n=>audioProbe.tones>=n+2,tonesBefore),'Opening an app plays UI tones');
  assert.ok(await page.evaluate(()=>audioProbe.peak>.015),'UI produces an audible signal at the master output');
  console.log('Measured UI peak:',await page.evaluate(()=>audioProbe.peak));
  await page.getByRole('button',{name:'Close Projects',exact:true}).click();
  await page.locator('#taskbar-sound')[mobile?'tap':'click']();
  assert.equal(await page.locator('#sound-toggle').textContent(),'Sound off');
  await page.waitForFunction(()=>audioProbe.contexts[0].state==='suspended');
  const mutedTones=await page.evaluate(()=>audioProbe.tones);
  await page.getByRole('button',{name:'Open About me',exact:true}).first().click();await page.waitForTimeout(200);
  assert.equal(await page.evaluate(()=>audioProbe.tones),mutedTones,'Muted app interaction stays silent');
  await page.reload();await ready();await enter();
  assert.equal(await page.evaluate(()=>audioProbe.contexts.length),0);
  await menu();assert.equal(await page.locator('#sound-toggle').textContent(),'Sound off');
  await page.locator('#sound-toggle').click();
  await page.waitForFunction(()=>audioProbe.contexts[0]?.state==='running');
  await menu();await page.locator('#shutdown').click();await page.waitForSelector('body[data-phase="forest"]');
  await page.waitForFunction(()=>audioProbe.gains[1].gain.value>.5);
  await enter();assert.equal(await page.evaluate(()=>audioProbe.contexts.length),1);assert.equal(await page.evaluate(()=>audioProbe.loops),1);
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>true});document.dispatchEvent(new Event('visibilitychange'));});
  await page.waitForFunction(()=>audioProbe.contexts[0].state==='suspended');
  await page.evaluate(()=>{Object.defineProperty(document,'hidden',{configurable:true,get:()=>false});document.dispatchEvent(new Event('visibilitychange'));});
  await page.waitForFunction(()=>audioProbe.contexts[0].state==='running');
  assert.deepEqual(errors,[]);
  console.log(type.name()+(mobile?' mobile':' desktop')+': first gesture, boot tones, ducking, persistent mute, reuse, tab pause/resume passed');
  await browser.close();
}
