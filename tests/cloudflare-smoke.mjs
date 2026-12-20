import { chromium, webkit, expect } from '@playwright/test';
import assert from 'node:assert/strict';
const origin='https://minh-thang-nguyen.pages.dev';
for(const [type,label,viewport] of [[chromium,'desktop',{width:1440,height:900}],[webkit,'phone',{width:390,height:844}]]){
 const browser=await type.launch(type===chromium?{channel:'chrome'}:{});
 const page=await browser.newPage({viewport,hasTouch:label==='phone'});page.setDefaultTimeout(30000);
 const errors=[],bad=[];page.on('pageerror',e=>errors.push(e.message));page.on('response',r=>{if(r.status()>=400)bad.push(r.status()+' '+r.url());});
 const response=await page.goto(origin,{waitUntil:'domcontentloaded'});assert.equal(response.status(),200);
 await expect(page).toHaveTitle('Minh Thang Nguyen | Software Engineering Portfolio');
 await expect(page.locator('html')).toHaveAttribute('data-scene-ready','true');
 await expect(page.locator('#scene-status')).toContainText('Forest scene ready');
 await expect(page.locator('#idle-screen')).toBeVisible();
 await expect(page.locator('#idle-screen')).toHaveText('Minh Thang Nguyen');
 await expect(page.locator('#forest-sound')).toBeVisible();
 await page.screenshot({path:`test-results/cloudflare-${label}-forest.png`});
 if(label==='desktop'){await page.locator('#computer-target').hover();await page.waitForTimeout(500);await page.screenshot({path:'test-results/cloudflare-desktop-hover.png'});}
 await page.locator('#computer-target')[label==='phone'?'tap':'click']();
 await expect(page.locator('body')).toHaveAttribute('data-phase','desktop');
 await expect(page.locator('#taskbar-sound')).toBeVisible();
 await expect(page.locator('#idle-screen')).toBeHidden();
 await page.getByRole('button',{name:'Open Projects',exact:true}).first().click();
 await expect(page.getByRole('dialog',{name:'Projects',exact:true})).toBeVisible();
 await page.getByRole('button',{name:'Close Projects',exact:true}).click();
 await page.getByRole('button',{name:'Open Contact',exact:true}).first().click();
 await expect(page.getByRole('link',{name:/Résumé/})).toHaveAttribute('href','/resume.pdf');
 const cardStyle=await page.locator('.contact-card').first().evaluate(el=>({decoration:getComputedStyle(el).textDecorationLine,border:getComputedStyle(el).borderTopWidth}));
 assert.equal(cardStyle.decoration,'none');assert.equal(cardStyle.border,'2px');
 const resume=await page.request.get(origin+'/resume.pdf');assert.equal(resume.status(),200);assert.equal((await resume.body()).subarray(0,5).toString(),'%PDF-');
 await page.screenshot({path:`test-results/cloudflare-${label}-portfolio.png`});
 await page.locator('#leave').click();await expect(page.locator('body')).toHaveAttribute('data-phase','forest');
 assert.deepEqual(errors,[]);assert.deepEqual(bad,[]);
 console.log(`${label}: public HTTPS, scene, PC zoom, Projects, Contact, resume PDF, return to forest; no page errors or failed assets`);
 await browser.close();
}
