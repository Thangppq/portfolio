// The portfolio's small server. Visitors may read content and files; everything else
// needs the owner's login cookie. Routes:
//   GET  content            GET  files/:id
//   GET  session            POST login            POST logout
//   PUT  content (owner)    POST files (owner)
import { cleanContent, ContentError } from '../../src/content-schema.js';
import { hashKey, hex } from '../../src/login-key.js';

const COOKIE='__Host-editor';
const SESSION_SECONDS=8*60*60;
const TRIES=5,TRY_SECONDS=15*60;
const DAY=24*60*60;
// Files are stored as base64 text, and D1 allows 2 MB in one row.
const MAX_BYTES={login:1000,content:600_000,files:1_400_000};
const SIGNATURES=[
  ['application/pdf',data=>ascii(data,0,5)==='%PDF-'],
  ['image/webp',data=>ascii(data,0,4)==='RIFF'&&ascii(data,8,12)==='WEBP'],
  ['image/png',data=>ascii(data,1,4)==='PNG'&&data[0]===0x89],
  ['image/jpeg',data=>data[0]===0xff&&data[1]===0xd8&&data[2]===0xff],
];
const ascii=(data,from,to)=>String.fromCharCode(...data.subarray(from,to));
const now=()=>Math.floor(Date.now()/1000);
const json=(data,status=200,headers={})=>new Response(JSON.stringify(data),{status,headers:{'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store','X-Content-Type-Options':'nosniff',...headers}});
const fail=(status,error,extra)=>json({error,...extra},status);
const cookie=(value,seconds)=>({'Set-Cookie':`${COOKIE}=${value}; Path=/; Max-Age=${seconds}; HttpOnly; Secure; SameSite=Strict`});

async function sign(secret,text) {
  const encode=value=>new TextEncoder().encode(value);
  const key=await crypto.subtle.importKey('raw',encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);
  return hex(await crypto.subtle.sign('HMAC',key,encode(text)));
}
function same(a,b) {
  const [left,right]=[a,b].map(value=>new TextEncoder().encode(value));
  return left.length===right.length&&crypto.subtle.timingSafeEqual(left,right);
}

// The saved login is "<hash of the key>.<random secret>". Setting a new password
// replaces both, which also ends every open session.
async function savedLogin(env) {
  const row=await env.DB.prepare("SELECT value FROM settings WHERE key='login'").first().catch(()=>null);
  return row?.value||'';
}
async function isOwner(request,login) {
  if(!login)return false;
  const token=(request.headers.get('Cookie')||'').split('; ').find(part=>part.startsWith(`${COOKIE}=`))?.slice(COOKIE.length+1)||'';
  const [expires,signature='']=token.split('.');
  return Number(expires)>now()&&same(signature,await sign(login,`session:${expires}`));
}

// One household usually owns a whole IPv6 /64, so count that as one visitor.
function network(address) {
  if(!address.includes(':'))return address;
  const [head,tail]=address.split('::'),start=head.split(':'),end=tail?tail.split(':'):[];
  const groups=tail===undefined?start:[...start,...Array(Math.max(0,8-start.length-end.length)).fill('0'),...end];
  return groups.slice(0,4).map(group=>group||'0').join(':');
}

async function login(request,env,saved) {
  if(!saved)return fail(503,'The login has not been set up yet.',{setup:true});
  const time=now(),visitor=(await sign(saved,`visitor:${network(request.headers.get('CF-Connecting-IP')||'local')}`)).slice(0,32);
  // Counting and checking in one statement leaves no gap for parallel guesses.
  // Past the limit nothing is written, so guessing cannot use up the daily writes.
  const allowed=await env.DB.prepare(`INSERT INTO attempts (visitor,count,expires) VALUES (?1,1,?2+${TRY_SECONDS})
    ON CONFLICT (visitor) DO UPDATE SET count=CASE WHEN expires<=?2 THEN 1 ELSE count+1 END, expires=CASE WHEN expires<=?2 THEN ?2+${TRY_SECONDS} ELSE expires END
    WHERE count<${TRIES} OR expires<=?2 RETURNING count`).bind(visitor,time).first();
  if(!allowed)return fail(429,'Too many tries. Wait 15 minutes, then try again.');
  const {key}=await request.json().catch(()=>({}));
  if(typeof key!=='string'||!/^[\da-f]{64}$/.test(key)||!same(await hashKey(key),saved.split('.')[0]))return fail(401,'The email or password is wrong.');
  await env.DB.prepare('DELETE FROM attempts WHERE visitor=?1 OR expires<=?2').bind(visitor,time).run();
  const expires=time+SESSION_SECONDS;
  return json({signedIn:true},200,cookie(`${expires}.${await sign(saved,`session:${expires}`)}`,SESSION_SECONDS));
}

async function readContent(env) {
  const row=await env.DB.prepare('SELECT version,json FROM content WHERE id=1').first().catch(error=>{console.error(error);return null;});
  return json(row?{version:row.version,content:JSON.parse(row.json)}:{version:0,content:null});
}

async function saveContent(request,env) {
  const body=await request.json().catch(()=>null);
  if(!body||!Number.isInteger(body.version))return fail(400,'The request was incomplete.');
  const content=cleanContent(body.content),text=JSON.stringify(content);
  // Refuse to overwrite changes published from another tab or device.
  const row=await env.DB.prepare(`INSERT INTO content (id,version,json) VALUES (1,1,?1)
    ON CONFLICT (id) DO UPDATE SET version=version+1,json=excluded.json WHERE version=?2 RETURNING version`).bind(text,body.version).first();
  if(!row)return fail(409,'The portfolio was changed somewhere else since you opened it.');
  // Uploads that are no longer used are removed after a day.
  await env.DB.prepare('DELETE FROM files WHERE created<?1 AND instr(?2,id)=0').bind(now()-DAY,text).run();
  return json({version:row.version,content});
}

async function saveFile(request,env) {
  const data=new Uint8Array(await request.arrayBuffer());
  const type=SIGNATURES.find(([,matches])=>matches(data))?.[0];
  if(!type)return fail(415,'Only pictures (WebP, PNG, JPEG) and PDF files can be uploaded.');
  const id=crypto.randomUUID().replaceAll('-','');
  await env.DB.prepare('INSERT INTO files (id,type,created,data) VALUES (?1,?2,?3,?4)').bind(id,type,now(),data.toBase64()).run();
  return json({path:`/api/files/${id}`},201);
}

async function readFile(env,id) {
  const row=/^[\da-f]{32}$/.test(id)?await env.DB.prepare('SELECT type,data FROM files WHERE id=?1').bind(id).first():null;
  if(!row)return fail(404,'File not found.');
  // An id never changes its file, so browsers can keep it.
  return new Response(Uint8Array.fromBase64(row.data),{headers:{'Content-Type':row.type,'Cache-Control':'public, max-age=31536000, immutable','X-Content-Type-Options':'nosniff',...(row.type==='application/pdf'?{'Content-Disposition':'inline; filename="resume.pdf"'}:{})}});
}

async function route(request,env,path) {
  const [name,id]=path,action=`${request.method} ${name}`;
  if(action==='GET content'&&path.length===1)return readContent(env);
  if(action==='GET files'&&path.length===2)return readFile(env,id);
  if(path.length!==1||!['GET session','POST login','POST logout','PUT content','POST files'].includes(action))return fail(404,'Not found.');
  // Changes are accepted only from pages of this same site.
  if(request.method!=='GET'&&request.headers.get('Origin')!==new URL(request.url).origin)return fail(403,'This request came from another site.');
  if(action==='POST logout')return json({signedIn:false},200,cookie('',0));
  if(request.method!=='GET'&&!(Number(request.headers.get('Content-Length')||Infinity)<=MAX_BYTES[name]))return fail(413,name==='files'?'That file is too big. The limit is 1.4 MB.':'That is too much text to save at once.');
  const saved=await savedLogin(env);
  if(action==='POST login')return login(request,env,saved);
  const owner=await isOwner(request,saved);
  if(action==='GET session')return json({signedIn:owner,ready:Boolean(saved)});
  if(!owner)return fail(401,'Your login has ended. Log on again.');
  return name==='content'?saveContent(request,env):saveFile(request,env);
}

export async function onRequest({request,env,params}) {
  try { return await route(request,env,params.path||['']); }
  catch(error) {
    if(error instanceof ContentError)return fail(400,error.message,{path:error.path});
    console.error(error);
    return fail(500,'The server had a problem. Try again in a moment.');
  }
}
