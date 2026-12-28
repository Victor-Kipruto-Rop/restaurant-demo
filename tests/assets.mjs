import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
import {execFileSync} from 'node:child_process';
const out=resolve('out');
const compiled=await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'});
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:compiled.outputFiles[0].text,compatibilityDate:'2026-12-22',d1Databases:{DB:'asset-fixture'},bindings:{PUBLIC_ORIGIN:'https://local.test'},serviceBindings:{ASSETS:async req=>{
 const pathname=new URL(req.url).pathname;
 const candidates=pathname==='/'?['index.html']:[pathname.slice(1).replace(/\/$/,'')+'.html',pathname.slice(1)];
 for(const file of candidates){const dest=resolve(out,file);if(!dest.startsWith(out+'/'))continue;try{const data=await readFile(dest);const type={'.html':'text/html','.jpg':'image/jpeg','.css':'text/css','.js':'application/javascript'}[extname(dest)]||'application/octet-stream';return new Response(data,{headers:{'content-type':type}})}catch{}}
 return new Response('Not found',{status:404})
}}}));
try{
 // Phase 02 requires a verified tenant even when the request is an asset.
 // Use the actual schema, never a bypass of the tenant resolver.
 assert.equal((await mf.dispatchFetch('https://local.test/')).status,503);
 const db=await mf.getD1Database('DB');
 const migrations=JSON.parse(execFileSync('python3',['-c',`import sqlite3,glob,json
r=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):r.append(s.strip());s=''
 if s.strip():r.append(s)
print(json.dumps(r))`],{encoding:'utf8'}));
 for(const s of migrations)await db.prepare(s).run();
 assert.equal((await mf.dispatchFetch('https://untrusted.test/')).status,404);
 for(const p of ['/','/order/','/auth/','/admin/','/table/','/receipt/','/privacy/','/recovery/','/recovery/operators/','/platform/','/images/interior.jpg']){
  const res=await mf.dispatchFetch('https://local.test'+p);assert.equal(res.status,200,p);assert.match(res.headers.get('content-type'),p.endsWith('.jpg')?/image\//:/text\/html/);
 }
 console.log('PASS: ten HTML routes and image through simulated ASSETS binding; missing tenant and wrong origin denied (not live Cloudflare routing).');
}finally{await mf.dispose()}
