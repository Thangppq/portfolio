import {chromium} from '@playwright/test';
import {mkdir,writeFile} from 'node:fs/promises';
await mkdir('test-results/references',{recursive:true});
const browser=await chromium.launch({channel:'chrome',headless:true});const page=await browser.newPage({viewport:{width:1280,height:1000}});
await page.goto('https://pin.it/2ifchZzbB',{waitUntil:'domcontentloaded',timeout:40000});await page.waitForTimeout(2500);
console.log('URL',page.url());console.log((await page.locator('body').innerText()).slice(0,3500));
const data=await page.evaluate(()=>({links:[...document.querySelectorAll('a[href]')].map(a=>({text:a.innerText,url:a.href})).filter(a=>/\/pin\//.test(a.url)),images:[...document.images].map(i=>({alt:i.alt,src:i.currentSrc||i.src,width:i.naturalWidth,height:i.naturalHeight}))}));
await writeFile('test-results/references/shared-pins.json',JSON.stringify(data,null,2));await writeFile('test-results/references/shared-page.html',await page.content());console.log(JSON.stringify(data));await page.screenshot({path:'test-results/references/shared-pins.png'});await browser.close();
