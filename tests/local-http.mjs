import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {assertProtectedPageHeaders} from './protected-page-headers.mjs';

// Exercise the built site and Worker through real localhost HTTP with native
// Miniflare asset routing and fresh, isolated D1/R2; never a remote binding.
const browser=process.argv.includes('--browser');
const verification=new Map();
const mockProvider=async req=>{
 if(new URL(req.url).origin!=='https://api.resend.com')throw Error('Unexpected fixture outbound request');
 const b=await req.json(),code=b.text.match(/\b\d{6}\b/)?.[0];
 assert.match(code,/^\d{6}$/);assert.ok(b.to[0].endsWith('@example.test'));verification.set(b.to[0],code);return Response.json({id:'local-email-fixture'});
};
const config=JSON.parse(readFileSync('wrangler.development.jsonc','utf8'));
assert.equal(config.name,'restaurant-platform-development');
const compiled=await build({entryPoints:[config.main],bundle:true,write:false,format:'esm',platform:'browser'});
const mf=new Miniflare(convertV4MiniflareOptions({
 modules:true,script:compiled.outputFiles[0].text,compatibilityDate:config.compatibility_date,
 host:'127.0.0.1',port:0,
 assets:{...config.assets,routerConfig:{has_user_worker:true}},
 d1Databases:{DB:'local-http-fixture'},r2Buckets:{MEDIA:'local-http-media'},...(browser?{outboundService:mockProvider}:{}),
 bindings:{...config.vars,APP_ENV:'development',RELEASE_SHA:'local',SESSION_SECRET:'fixture-session-secret-only-not-for-use',ADMIN_PASSWORD:'fixture-password-only-not-for-use',MANAGER_BOOTSTRAP_EMAIL:'owner@example.test',...(browser?{AUTH_EMAIL_ENABLED:'true',RESEND_API_KEY:'fixture-email-key',AUTH_EMAIL_FROM:'sender@example.test'}:{})}
}));
try{
 const db=await mf.getD1Database('DB');
 await db.prepare('CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT UNIQUE)').run();
 // Same complete-statement handling as other migration tests; triggers must stay intact.
 const statements=JSON.parse(execFileSync('python3',['-c',`import sqlite3,glob,json
result=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):
   result.append(s.strip());s=''
 if s.strip():result.append(s)
 result.append("INSERT INTO d1_migrations(name) VALUES ('"+path.split('/')[-1]+"')")
print(json.dumps(result))`],{encoding:'utf8'}));
 for(const statement of statements)await db.prepare(statement).run();
 const origin=(await mf.ready).origin;
 assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 const env={...process.env,TEST_ORIGIN:origin,RELEASE_SHA:''};
 execFileSync(process.execPath,['tests/smoke.mjs'],{env,stdio:'inherit'});
 // Include client-side bundles, not just HTML and a single raster image.
 for(const path of ['/auth','/auth/','/admin','/admin/','/recovery','/recovery/','/recovery/operators','/recovery/operators/','/platform','/platform/']){
  const response=await fetch(origin+path);
  assertProtectedPageHeaders(response,path);
 }
 console.log('PASS: protected-page security headers on 10 canonical and slash-form routes.');
 const page=await (await fetch(origin+'/')).text();
 const js=[...new Set([...page.matchAll(/<script[^>]+src="([^"]+\.js)"/g)].map(m=>m[1]))];
 assert.ok(js.length>0,'Missing static client scripts');
 for(const src of js){
  assert.ok(src.startsWith('/_next/'),'Unexpected script origin');
  const r=await fetch(origin+src);assert.equal(r.status,200,src);
  assert.match(r.headers.get('content-type')||'',/javascript/);
 }
 if(browser&&!process.argv.includes('--phase03-only')){execFileSync(process.execPath,['tests/browser-smoke.mjs'],{env,stdio:'inherit'});const {verifyAuthBrowser}=await import('./browser-auth.mjs');await verifyAuthBrowser(origin,verification);const {verifyPhase02Browser}=await import('./browser-phase02.mjs');await verifyPhase02Browser(origin)}
 if(browser){const {ownerFixture}=await import('./session-fixtures.mjs');const cookie=await ownerFixture(db,'fixture-session-secret-only-not-for-use');const table=await db.prepare("SELECT qr_token FROM dining_tables WHERE id='eldoret-t1'").first();const {verifyPhase03Browser}=await import('./browser-phase03.mjs');await verifyPhase03Browser(origin,{cookie,qr:table.qr_token})}
 console.log('PASS: native local asset routing and actual HTTP smoke on fresh isolated D1/R2; '+js.length+' client bundles served. '+(browser?'Desktop/mobile browser passed.':'Browser not run.'));
}finally{await mf.dispose()}
