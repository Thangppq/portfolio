import { test, expect } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { deriveKey } from '../../src/login-key.js';
import { owner } from './owner.js';
const origin='http://127.0.0.1:8788';
const project={title:'Test',year:'',description:'',tags:[],notes:'',image:'',imageAlt:'',url:'',source:''};
const content={name:'Owner',about:[],interests:[],email:'',github:'',linkedin:'',resume:'',projects:[project]};
let key,cookie;
const send=(request,method,path,{data,headers,login=true}={})=>request.fetch(`/api/${path}`,{method,data,headers:{Origin:origin,...(login&&cookie?{Cookie:cookie}:{}),...headers}});
const version=async request=>(await (await request.get('/api/content')).json()).version;

test.describe.configure({mode:'serial'});
test.beforeAll(async({request})=>{
  key=await deriveKey(` ${owner.email.toUpperCase()} `,owner.password);
  const response=await send(request,'POST','login',{data:{key}});
  expect(response.status()).toBe(200);
  const header=response.headers()['set-cookie'];
  for(const part of ['__Host-editor=','HttpOnly','Secure','SameSite=Strict','Path=/'])expect(header).toContain(part);
  cookie=header.split(';')[0];
});

test('visitors can read but not change anything',async({request})=>{
  const before=await version(request);
  expect((await (await send(request,'GET','session',{login:false})).json())).toEqual({signedIn:false,ready:true});
  expect((await send(request,'PUT','content',{login:false,data:{version:0,content}})).status()).toBe(401);
  expect((await send(request,'POST','files',{login:false,data:readFileSync('public/resume.pdf')})).status()).toBe(401);
  expect(await version(request)).toBe(before);
});
test('forged, altered and expired cookies are refused',async({request})=>{
  const [expires,signature]=cookie.split('=')[1].split('.');
  for(const token of ['',`${expires}.`,`${expires}.${'0'.repeat(64)}`,`${Number(expires)+9999}.${signature}`,`1.${signature}`,`${expires}.${signature}x`,`NaN.${signature}`]){
    const response=await send(request,'GET','session',{login:false,headers:{Cookie:`__Host-editor=${token}`}});
    expect((await response.json()).signedIn,token).toBe(false);
  }
});
test('requests from another site are refused',async({request})=>{
  for(const headers of [{Origin:'https://evil.example'},{Origin:'null'},{Origin:''}])
    for(const [method,path] of [['PUT','content'],['POST','files'],['POST','login'],['POST','logout']])
      expect((await send(request,method,path,{data:{version:0,content},headers})).status(),`${method} ${path}`).toBe(403);
});
test('unsafe or oversized content is refused with the field named',async({request})=>{
  for(const [change,path] of [
    [{github:'javascript:alert(1)'},'github'],[{linkedin:'data:text/html,x'},'linkedin'],[{email:'nope'},'email'],[{name:' '},'name'],
    [{resume:'//evil.example/x.pdf'},'resume'],[{resume:'https://evil.example/x.pdf'},'resume'],[{about:['x'.repeat(3001)]},'about'],
    [{projects:[{...project,url:'javascript:alert(1)'}]},'projects.0.url'],[{projects:[{...project,image:'javascript:alert(1)'}]},'projects.0.image'],
    [{projects:[project,{...project,title:''}]},'projects.1.title'],[{projects:Array(41).fill(project)},'projects'],
  ]){
    const response=await send(request,'PUT','content',{data:{version:0,content:{...content,...change}}});
    expect([response.status(),(await response.json()).path]).toEqual([400,path]);
  }
  expect((await send(request,'PUT','content',{data:{version:0,content,padding:'x'.repeat(600_000)}})).status()).toBe(413);
  expect((await send(request,'PUT','content',{data:'not json',headers:{'Content-Type':'application/json'}})).status()).toBe(400);
});
test('publishing keeps known fields only and refuses to overwrite newer changes',async({request})=>{
  const before=await version(request);
  const first=await send(request,'PUT','content',{data:{version:before,content:{...content,github:'github.com/someone',surprise:'<script>'}}});
  expect(first.status()).toBe(200);
  const saved=await (await request.get('/api/content')).json();
  expect(saved.version).toBe(before+1);expect(saved.content.github).toBe('https://github.com/someone');expect(saved.content.surprise).toBeUndefined();
  expect((await send(request,'PUT','content',{data:{version:before,content}})).status()).toBe(409);
  const race=await Promise.all([1,2,3].map(()=>send(request,'PUT','content',{data:{version:before+1,content}})));
  expect(race.map(response=>response.status()).sort()).toEqual([200,409,409]);
  expect(await version(request)).toBe(before+2);
});
test('uploads accept real pictures and PDFs only, and come back unchanged',async({request})=>{
  for(const [file,type] of [['public/resume.pdf','application/pdf'],['public/projects/loi-haven.webp','image/webp']]){
    const data=readFileSync(file),upload=await send(request,'POST','files',{data,headers:{'Content-Type':'text/html'}});
    expect(upload.status()).toBe(201);
    const download=await request.get((await upload.json()).path);
    expect(download.headers()['content-type']).toBe(type);expect(download.headers()['x-content-type-options']).toBe('nosniff');
    expect((await download.body()).equals(data)).toBe(true);
  }
  for(const data of ['<script>alert(1)</script>','<svg xmlns="http://www.w3.org/2000/svg"/>','x'])
    expect((await send(request,'POST','files',{data:Buffer.from(data)})).status()).toBe(415);
  const largest=Buffer.alloc(1_400_000,7);largest.write('%PDF-');
  expect((await send(request,'POST','files',{data:largest})).status()).toBe(201);
  expect((await send(request,'POST','files',{data:Buffer.concat([largest,Buffer.from('x')])})).status()).toBe(413);
});
test('unknown addresses and methods do nothing',async({request})=>{
  for(const [method,path] of [['GET',''],['GET','login'],['DELETE','content'],['GET','files/../settings'],['GET',`files/${"'".repeat(32)}`],['GET',`files/${'0'.repeat(32)}`],['PUT','content/1'],['POST','session']])
    expect((await send(request,method,path)).status(),`${method} ${path}`).toBe(404);
});
test('pages cannot be framed and only run this site’s own scripts',async({request})=>{
  const policy=(await request.get('/')).headers()['content-security-policy'];
  expect(policy).toContain("frame-ancestors 'none'");expect(policy).toContain("script-src 'self';");
});
test('password guessing is stopped after five tries, even in parallel',async({request})=>{
  const wrong='0'.repeat(64);
  const results=await Promise.all(Array.from({length:12},()=>send(request,'POST','login',{data:{key:wrong}})));
  const codes=results.map(response=>response.status());
  expect(codes.filter(code=>code===401)).toHaveLength(5);expect(codes.filter(code=>code===429)).toHaveLength(7);
  // Even the right password waits, so a correct guess cannot be told apart.
  expect((await send(request,'POST','login',{data:{key}})).status()).toBe(429);
  // The owner's open session keeps working.
  expect((await (await send(request,'GET','session')).json()).signedIn).toBe(true);
});
