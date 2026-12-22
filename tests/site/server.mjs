// Builds the site and serves it with its real API on a fresh, local, throwaway database.
import { spawn, spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { deriveKey, hashKey } from '../../src/login-key.js';
import { owner } from './owner.js';
const folder='test-results/site',wrangler='npx --yes wrangler@4.156.2';
const run=command=>{if(spawnSync(command,{shell:true,stdio:'inherit'}).status)process.exit(1);};
rmSync(folder,{recursive:true,force:true});mkdirSync(folder,{recursive:true});
const login=`${await hashKey(await deriveKey(owner.email,owner.password))}.${'0123456789abcdef'.repeat(4)}`;
writeFileSync(`${folder}/seed.sql`,`${readFileSync('database.sql','utf8')}\nINSERT INTO settings (key,value) VALUES ('login','${login}');\n`);
run('npx vite build');
run(`${wrangler} d1 execute forest-portfolio --local --persist-to ${folder}/state --yes --file ${folder}/seed.sql`);
spawn(`${wrangler} pages dev --ip 127.0.0.1 --port 8788 --persist-to ${folder}/state`,{shell:true,stdio:'inherit'});
