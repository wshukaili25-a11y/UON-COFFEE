import {execFileSync} from 'node:child_process';
import {readdirSync} from 'node:fs';
import {join} from 'node:path';

const files=['sw.js'];
for(const dir of ['js','api'])for(const name of readdirSync(dir,{recursive:true}))if(/\.m?js$/.test(name))files.push(join(dir,name));
let failed=0;
for(const file of files){
  try{execFileSync(process.execPath,['--check',file],{stdio:'pipe'});}
  catch(error){failed++;console.error(`Syntax error in ${file}\n${error.stderr}`);}
}
if(failed)process.exit(1);
console.log(`JavaScript syntax verification passed (${files.length} files checked).`);
