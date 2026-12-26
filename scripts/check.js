import { readdir } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { join } from 'node:path';
async function files(dir){const out=[];for(const e of await readdir(dir,{withFileTypes:true})){const p=join(dir,e.name);if(e.isDirectory())out.push(...await files(p));else if(p.endsWith('.js'))out.push(p);}return out;}
const targets=[...(await files('src')),...(await files('scripts'))];
let failed=false;
for(const file of targets){const r=spawnSync(process.execPath,['--check',file],{stdio:'inherit'});if(r.status!==0)failed=true;}
if(failed)process.exit(1);
console.log('Syntax check passed for '+targets.length+' JavaScript files.');
