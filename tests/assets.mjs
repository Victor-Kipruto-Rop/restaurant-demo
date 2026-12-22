import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {readFile} from 'node:fs/promises';
import {resolve,extname} from 'node:path';
const out=resolve('out');
const compiled=await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'});
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:compiled.outputFiles[0].text,compatibilityDate:'2026-12-22',serviceBindings:{ASSETS:async req=>{
 const pathname=new URL(req.url).pathname;
 const candidates=pathname==='/'?['index.html']:[pathname.slice(1).replace(/\/$/,'')+'.html',pathname.slice(1)];
 for(const file of candidates){const dest=resolve(out,file);if(!dest.startsWith(out+'/'))continue;try{const data=await readFile(dest);const type={'.html':'text/html','.jpg':'image/jpeg','.css':'text/css','.js':'application/javascript'}[extname(dest)]||'application/octet-stream';return new Response(data,{headers:{'content-type':type}})}catch{}}
 return new Response('Not found',{status:404})
}}}));
try{
 for(const p of ['/','/order/','/auth/','/admin/','/table/','/receipt/','/privacy/','/images/interior.jpg']){
  const res=await mf.dispatchFetch('https://local.test'+p);assert.equal(res.status,200,p);assert.match(res.headers.get('content-type'),p.endsWith('.jpg')?/image\//:/text\/html/);
 }
 console.log('PASS: static export assets and seven HTML routes through simulated ASSETS binding (not live Cloudflare routing).');
}finally{await mf.dispose()}
