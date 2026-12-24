import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
const script=(await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'})).outputFiles[0].text;
const migrations=JSON.parse(execFileSync('python',['-c',`import sqlite3,glob,json
r=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):r.append(s.strip());s=''
 if s.strip():r.append(s)
print(json.dumps(r))`],{encoding:'utf8'}));
const origin='https://test.example',approved='approved@example.test';
const outbound=[];
async function fixture(from,recipient,fn){
 const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script,compatibilityDate:'2026-12-22',d1Databases:{DB:'email-sandbox'},outboundService:async req=>{
  assert.equal(new URL(req.url).hostname,'api.resend.com');
  const body=await req.json();outbound.push({from:body.from,to:body.to});
  return Response.json({id:'mock-only'});
 },bindings:{SESSION_SECRET:'test-only-32-character-signing-secret',PUBLIC_ORIGIN:origin,AUTH_EMAIL_ENABLED:'true',AUTH_EMAIL_FROM:from,RESEND_API_KEY:'fake-test-key',...(recipient===undefined?{}:{AUTH_EMAIL_TEST_RECIPIENT:recipient})}}));
 try{
  const db=await mf.getD1Database('DB');for(const sql of migrations)await db.prepare(sql).run();
  const config=async()=>await (await mf.dispatchFetch(origin+'/api/auth/config')).json();
  const start=async(identifier,mode='register')=>await mf.dispatchFetch(origin+'/api/auth/start',{method:'POST',headers:{origin,'content-type':'application/json'},body:JSON.stringify({kind:'customer',identifier,mode,name:'Sandbox Test',password:'test-strong-passphrase'})});
  await fn(config,start,db);
 }finally{await mf.dispose()}
}
await fixture('onboarding@resend.dev',undefined,async(config,start)=>{
 assert.equal((await config()).email,false);
 assert.equal((await start(approved)).status,503);
});
await fixture('Ember & Table <onboarding@resend.dev>','invalid',async(config,start)=>{
 assert.equal((await config()).email,false);
 assert.equal((await start(approved)).status,503);
});
await fixture('onboarding@resend.dev',approved,async(config,start,db)=>{
 assert.equal((await config()).email,true);
 assert.equal((await start('other@example.test')).status,503);
 assert.equal((await start('other@example.test','reset')).status,503);
 assert.equal((await db.prepare('SELECT COUNT(*) n FROM auth_challenges').first()).n,0);
 assert.equal(outbound.length,0);
 const res=await start(' Approved@EXAMPLE.test ');assert.equal(res.status,200);
 assert.equal((await res.json()).stage,'verify');
 assert.deepEqual(outbound,[{from:'onboarding@resend.dev',to:[approved]}]);
});
await fixture('sender@example.test',approved,async(config,start)=>{
 assert.equal((await config()).email,true);
 assert.equal((await start('other@example.test')).status,503);
 assert.equal(outbound.length,1);
});
console.log('PASS: 15 sandbox assertions: test sender requires valid allowlist, only authorized normalized address can request email, unauthorized reset and registration create no challenge or provider call, explicit allowlist also protects verified sender. Provider simulated.');
