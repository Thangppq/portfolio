// Sets the owner's email and password for the editor inside the PC.
//   npm run admin:setup             the live site
//   npm run admin:setup -- --local  a test copy on this computer (npm run dev:site)
// Run it again to change the password; that also logs out every device.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { deriveKey, hashKey } from '../src/login-key.js';

const local=process.argv.includes('--local');
if(!process.stdin.isTTY){console.error('Run this in a terminal, so you can type your password.');process.exit(1);}

function ask(question,hidden=false) {
  return new Promise(resolve=>{
    const {stdin,stdout}=process;let value='';
    stdout.write(question);stdin.setRawMode(true);stdin.setEncoding('utf8');stdin.resume();
    stdin.on('data',function read(text){
      for(const key of text){
        if(key==='\u0003'){stdout.write('\nCancelled. Nothing was changed.\n');process.exit(1);}
        if(key==='\r'||key==='\n'){stdin.off('data',read);stdin.setRawMode(false);stdin.pause();stdout.write('\n');resolve(value);return;}
        if(key==='\u007f'||key==='\b'){if(value){value=[...value].slice(0,-1).join('');stdout.write('\b \b');}}
        else if(key>=' '){value+=key;stdout.write(hidden?'*':key);}
      }
    });
  });
}

console.log(`Setting the editor login for ${local?'the test copy on this computer':'the live website'}.\n`);
let email='';
while(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email=(await ask('Email: ')).trim()))console.log('That email address does not look right.');
let password='';
for(;;){
  password=await ask('New password (12 characters or more, not shown): ',true);
  if([...password].length<12){console.log('Too short. A few unrelated words together work well.');continue;}
  if(password===await ask('Same password again: ',true))break;
  console.log('Those did not match.');
}

const login=`${await hashKey(await deriveKey(email,password))}.${randomBytes(32).toString('hex')}`;
const folder=mkdtempSync(join(tmpdir(),'portfolio-')),file=join(folder,'login.sql');
try {
  writeFileSync(file,`${readFileSync(new URL('../database.sql',import.meta.url),'utf8')}\nINSERT INTO settings (key,value) VALUES ('login','${login}') ON CONFLICT (key) DO UPDATE SET value=excluded.value;\nDELETE FROM attempts;\n`,{mode:0o600});
  const {status}=spawnSync(`npx --yes wrangler@4.156.2 d1 execute forest-portfolio ${local?'--local':'--remote'} --yes --file "${file}"`,{shell:true,stdio:'inherit'});
  if(status){console.error('\nThe login was NOT saved. If Cloudflare asked you to sign in, run "npx wrangler login" and try again.');process.exitCode=1;}
  else console.log('\nSaved. Open the PC, then Start > Owner login.');
} finally { rmSync(folder,{recursive:true,force:true}); }
