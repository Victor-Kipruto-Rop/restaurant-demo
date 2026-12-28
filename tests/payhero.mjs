import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
const output=await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'});
const record=new Map();let sent=0;
const provider=async(req)=>{const u=new URL(req.url);assert.equal(u.hostname,'backend.payhero.co.ke');assert.equal(req.headers.get('authorization'),'Basic test-only-token');
 if(req.method==='POST'){const b=await req.json();const ref='mock-'+(++sent);record.set(ref,{...b,reference:ref,status:'QUEUED'});return Response.json({success:true,status:'QUEUED',reference:ref},{status:201})}
 const p=record.get(u.searchParams.get('reference'));assert.ok(p);return Response.json({status:p.status,success:p.status==='SUCCESS',external_reference:p.external_reference,amount:p.mismatch?p.amount+1:p.amount,phone_number:p.phone_number,third_party_reference:'MOCK-RECEIPT-'+p.reference});
};
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:output.outputFiles[0].text,compatibilityDate:'2026-12-22',d1Databases:{DB:'payhero-test'},outboundService:provider,bindings:{PAYMENTS_ENABLED:'true',PAYHERO_TOKEN:'test-only-token',PAYHERO_CHANNEL_ID:'42',PUBLIC_ORIGIN:'https://test.example',ADMIN_PASSWORD:'local-test-owner-password',SESSION_SECRET:'local-test-session-secret-32chars'}}));
const statements=JSON.parse(execFileSync('python',['-c',`import sqlite3,glob,json
r=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):r.append(s.strip());s=''
 if s.strip():r.append(s)
print(json.dumps(r))`],{encoding:'utf8'}));
const origin='https://test.example';
async function api(path,body,status=200,token=''){const r=await mf.dispatchFetch(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json','x-order-token':token},...(body===undefined?{}:{body:JSON.stringify(body)})});const d=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(d));return d}
try{
 const db=await mf.getD1Database('DB');for(const sql of statements)await db.prepare(sql).run();
 const token=randomUUID(),payload={name:'Test',phone:'0700000000',mode:'pickup',branch_id:'eldoret',request_key:randomUUID(),access_token:token,items:[{id:'steak',quantity:1}]};
 const o=await api('orders',payload,201,token);
 await api('orders/'+o.id+'/payment',{phone:payload.phone,consent:false},400,token);
 await api('orders/'+o.id+'/payment',{phone:payload.phone,consent:true},202,token);
 assert.equal(sent,1);assert.equal(record.get('mock-1').amount,1450);
 await api('orders/'+o.id+'/payment',{phone:payload.phone,consent:true},409,token);
 const p=record.get('mock-1');const callback=new URL(p.callback_url).pathname.slice(5);
 p.status='SUCCESS';p.mismatch=true;
 await api(callback,{},200);
 assert.equal((await api('orders/'+o.id,undefined,200,token)).payment_status,'review');
 p.mismatch=false;await db.prepare('UPDATE payments SET last_checked_at=0').run();
 await api(callback,{},200);
 const paid=await api('orders/'+o.id,undefined,200,token);
 assert.equal(paid.payment_status,'paid');assert.equal(paid.receipt,'MOCK-RECEIPT-mock-1');assert.equal(sent,1);
 await api(callback,{},200);
 console.log('PASS: isolated simulated PayHero STK, consent, duplicate prevention, server pricing, mismatched callback verification, successful status and receipt. No external request sent.');
}finally{await mf.dispose()}
