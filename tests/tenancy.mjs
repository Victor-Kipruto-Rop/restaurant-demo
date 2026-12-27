import assert from 'node:assert/strict';
import {randomUUID,createHmac} from 'node:crypto';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
import {ownerFixture,staffFixture,customerFixture} from './session-fixtures.mjs';
const bundle=(await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'})).outputFiles[0].text;
const a='https://ember.example.test',b='https://harvest.example.test',wrong='https://wrong.example.test';
const secrets=['fixture-only-primary-session-secret-000','fixture-only-secondary-session-secret-001'];
const providerMessages=[];
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle,compatibilityDate:'2026-12-22',d1Databases:{DB:'tenant-a',TENANT_HARVEST_DB:'tenant-b',TENANT_MISMATCH_DB:'tenant-b'},bindings:{
 PUBLIC_ORIGIN:a,SESSION_SECRET:secrets[0],ADMIN_PASSWORD:'primary-owner-test-password',MANAGER_BOOTSTRAP_EMAIL:'owner@example.test',
 AUTH_EMAIL_ENABLED:'true',AUTH_EMAIL_FROM:'primary@example.test',RESEND_API_KEY:'test-primary-resend',
 TENANT_HARVEST_SESSION_SECRET:secrets[1],TENANT_HARVEST_ADMIN_PASSWORD:'secondary-owner-test-password',TENANT_HARVEST_MANAGER_BOOTSTRAP_EMAIL:'owner@example.test',
 TENANT_HARVEST_AUTH_EMAIL_ENABLED:'true',TENANT_HARVEST_AUTH_EMAIL_FROM:'secondary@example.test',TENANT_HARVEST_RESEND_API_KEY:'test-secondary-resend',
 TENANT_REGISTRY:JSON.stringify([{id:'harvest-table',origin:b,binding:'TENANT_HARVEST_DB'},{id:'mismatch-table',origin:wrong,binding:'TENANT_MISMATCH_DB'}])
},outboundService:async req=>{
 assert.equal(req.url,'https://api.resend.com/emails');const data=await req.json();
 providerMessages.push({data,authorization:req.headers.get('authorization')});return Response.json({id:'simulated-only'});
}}));
const stmts=JSON.parse(execFileSync('python3',['-c',`import sqlite3,glob,json
r=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):r.append(s.strip());s=''
 if s.strip():r.append(s)
print(json.dumps(r))`],{encoding:'utf8'}));
let checks=0;
async function api(origin,path,body,expected=200,cookie='',token='',extra={}){
 const resp=await mf.dispatchFetch(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{}),...(token?{'x-order-token':token}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const d=await resp.json();assert.equal(resp.status,expected,origin+' '+path+' '+JSON.stringify(d));checks++;
 return {d,cookies:resp.headers.getSetCookie().map(v=>v.split(';')[0])};
}
function totp(secret){const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let n=0,v=0,bytes=[];for(const c of secret){v=(v<<5)|abc.indexOf(c);n+=5;if(n>=8){n-=8;bytes.push((v>>n)&255)}}const time=Buffer.alloc(8);time.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));const h=createHmac('sha1',Buffer.from(bytes)).update(time).digest();return String((h.readUInt32BE(h[h.length-1]&15)&0x7fffffff)%1000000).padStart(6,'0')}
try{
 const da=await mf.getD1Database('DB'),db=await mf.getD1Database('TENANT_HARVEST_DB');
 for(const d of [da,db])for(const sql of stmts)await d.prepare(sql).run();
 await db.prepare("UPDATE restaurant_tenant SET tenant_id='harvest-table',display_name='Harvest Table' WHERE scope=1").run();
 await db.prepare("UPDATE settings SET value='Harvest Table' WHERE key='restaurant_name'").run();
 await db.prepare("UPDATE menu_items SET price=2100 WHERE id='steak'").run();
 assert.deepEqual((await api(a,'tenant')).d,{id:'ember-table',name:'Ember & Table'});
 assert.deepEqual((await api(b,'tenant')).d,{id:'harvest-table',name:'Harvest Table'});
 assert.equal((await api(a,'catalog',undefined,200,'','',{'x-tenant-id':'harvest-table'})).d.items.find(x=>x.id==='steak').price,1450);
 assert.equal((await api(b,'catalog')).d.items.find(x=>x.id==='steak').price,2100);
 await api('https://unknown.example.test','catalog',undefined,404);await api(wrong,'catalog',undefined,503);
 const oa=await ownerFixture(da,secrets[0]),ob=await ownerFixture(db,secrets[1]);
 await api(a,'admin/dashboard',undefined,401,ob);await api(b,'admin/dashboard',undefined,401,oa);
 const dashboards=await Promise.all([api(a,'admin/dashboard',undefined,200,oa),api(b,'admin/dashboard',undefined,200,ob)]);
 const ta=dashboards[0].d.tables.find(t=>t.id==='eldoret-t1'),tb=dashboards[1].d.tables.find(t=>t.id==='eldoret-t1');assert.equal(ta.label,tb.label);assert.notEqual(ta.qr_token,tb.qr_token);
 await api(a,'table/'+tb.qr_token,undefined,404);await api(b,'table/'+ta.qr_token,undefined,404);
 await api(a,'table/'+ta.qr_token);await api(b,'table/'+tb.qr_token);
 const staff={username:'same-waiter',name:'Fixture Waiter',email:'staff@example.test',password:'fixture-password-12345',role:'waiter',branch_id:'eldoret',active:true};
 await api(a,'admin/staff',staff,200,oa);await api(b,'admin/staff',staff,200,ob);
 const sa=await staffFixture(da,staff.username),sb=await staffFixture(db,staff.username);
 await api(a,'admin/dashboard',undefined,401,sb);await api(b,'admin/dashboard',undefined,401,sa);
 await api(a,'admin/staff',{...staff,username:'platform',role:'platform_admin'},400,oa);
 const ca=await customerFixture(da,'same-customer'),cb=await customerFixture(db,'same-customer');
 await api(a,'account/profile',undefined,401,cb);await api(b,'account/profile',undefined,401,ca);
 const payload={name:'Fixture Customer',phone:'0700000001',branch_id:'eldoret',mode:'pickup',request_key:randomUUID(),access_token:randomUUID(),items:[{id:'steak',quantity:1}]};
 const orderA=(await api(a,'orders',payload,201,ca)).d;
 const orderB=(await api(b,'orders',payload,201,cb)).d;
 assert.equal(orderA.total,1450);assert.equal(orderB.total,2100);assert.notEqual(orderA.id,orderB.id);
 await api(a,'orders/'+orderB.id,undefined,404,ca,payload.access_token);await api(b,'orders/'+orderA.id,undefined,404,cb,payload.access_token);
 await api(a,'admin/order-status',{id:orderB.id,status:'accepted'},404,oa);await api(b,'admin/order-status',{id:orderA.id,status:'accepted'},404,ob);
 assert.deepEqual((await api(a,'admin/dashboard',undefined,200,oa)).d.orders.map(o=>o.id),[orderA.id]);
 assert.deepEqual((await api(b,'admin/dashboard',undefined,200,ob)).d.orders.map(o=>o.id),[orderB.id]);
 // Real auth handler with simulated delivery: same verified email may exist in both tenants.
 const email='shared@example.test',registration={kind:'customer',mode:'register',identifier:email,password:'fixture-password-12345',name:'Scoped Member'};
 const ar=await api(a,'auth/start',registration),br=await api(b,'auth/start',registration);
 const ac=ar.cookies.find(c=>c.startsWith('ember_pending=')),bc=br.cookies.find(c=>c.startsWith('ember_pending='));
 assert.equal(providerMessages.length,2);assert.equal(providerMessages[0].authorization,'Bearer test-primary-resend');assert.equal(providerMessages[1].authorization,'Bearer test-secondary-resend');
 const codeA=providerMessages[0].data.text.match(/\b\d{6}\b/)[0],codeB=providerMessages[1].data.text.match(/\b\d{6}\b/)[0];
 await api(b,'auth/verify',{code:codeA},401,ac);await api(a,'auth/verify',{code:codeB},401,bc);
 const av=await api(a,'auth/verify',{code:codeA},200,ac),bv=await api(b,'auth/verify',{code:codeB},200,bc);
 const mfaA=await api(a,'auth/mfa',{code:totp(av.d.secret)},200,av.cookies.find(c=>c.startsWith('ember_pending=')));
 const mfaB=await api(b,'auth/mfa',{code:totp(bv.d.secret)},200,bv.cookies.find(c=>c.startsWith('ember_pending=')));
 const liveA=mfaA.cookies.find(c=>c.startsWith('customer_session=')),liveB=mfaB.cookies.find(c=>c.startsWith('customer_session='));
 await api(a,'account/profile',undefined,200,liveA);await api(b,'account/profile',undefined,200,liveB);
 await api(a,'account/profile',undefined,401,liveB);await api(b,'account/profile',undefined,401,liveA);
 for(let i=0;i<3;i++)await api(a,'auth/start',{kind:'customer',mode:'login',identifier:email,password:'wrong-fixture-password'},401);
 const securityA=(await api(a,'auth/security',{kind:'customer'},200,liveA)).d;
 const securityB=(await api(b,'auth/security',{kind:'customer'},200,liveB)).d;
 assert.equal(securityA.failed_password_attempts_24h,3);assert.equal(securityA.suspicious_activity,true);
 assert.equal(securityB.failed_password_attempts_24h,0);assert.equal(securityB.suspicious_activity,false);

 await api(b,'auth/start',registration,403,'','',{origin:a}); // cross-origin POST denied
 // Invitations must be issued by tenant management, remain inactive until
 // verified contact acceptance, and cannot be presented to another tenant.
 const invited={username:'invited-waiter',name:'Invited Fixture',email:'invited@example.test',role:'waiter',branch_id:'eldoret'};
 await api(a,'admin/staff-invite',invited,403,sa);
 const invite=(await api(a,'admin/staff-invite',invited,201,oa)).d;
 const raw=new URLSearchParams(new URL(invite.invite_url).hash.slice(1)).get('invite');assert.match(raw,/^[a-f0-9]{64}$/);
 const invitedRow=await da.prepare("SELECT id,active FROM staff_accounts WHERE username=?").bind(invited.username).first();assert.equal(invitedRow.active,0);
 assert.equal((await da.prepare("SELECT token_hash FROM staff_invitations WHERE subject=?").bind(invitedRow.id).first()).token_hash===raw,false);
 const acceptance={token:raw,identifier:invited.email,password:'invited-password-12345'};
 await api(b,'auth/invitation',acceptance,401);await api(a,'auth/start',{kind:'staff',mode:'login',identifier:invited.email,password:acceptance.password},401);
 await api(a,'auth/invitation',{...acceptance,identifier:'wrong@example.test'},401);
 const renewed=(await api(a,'admin/staff-invite-reissue',{id:invitedRow.id},201,oa)).d;
 await api(a,'auth/invitation',acceptance,401);
 const raw2=new URLSearchParams(new URL(renewed.invite_url).hash.slice(1)).get('invite');
 const ar2=await api(a,'auth/invitation',{...acceptance,token:raw2},200);
 const c2=ar2.cookies.find(c=>c.startsWith('ember_pending='));
 const otp2=providerMessages.at(-1).data.text.match(/\b\d{6}\b/)[0];
 await api(a,'admin/staff-invite-revoke',{id:invitedRow.id},200,oa);
 await api(a,'auth/verify',{code:otp2},401,c2);
 const renewed3=(await api(a,'admin/staff-invite-reissue',{id:invitedRow.id},201,oa)).d;
 const raw3=new URLSearchParams(new URL(renewed3.invite_url).hash.slice(1)).get('invite');
 const ar3=await api(a,'auth/invitation',{...acceptance,token:raw3},200);
 const c3=ar3.cookies.find(c=>c.startsWith('ember_pending='));
 const otp3=providerMessages.at(-1).data.text.match(/\b\d{6}\b/)[0];
 const enrolled=await api(a,'auth/verify',{code:otp3},200,c3);assert.equal(enrolled.d.stage,'enroll');
 const mfaCookie=enrolled.cookies.find(c=>c.startsWith('ember_pending='));
 await api(a,'admin/dashboard',undefined,401,mfaCookie);
 const complete=await api(a,'auth/mfa',{code:totp(enrolled.d.secret)},200,mfaCookie);
 const staffSession=complete.cookies.find(c=>c.startsWith('staff_session='));
 assert.equal((await api(a,'admin/dashboard',undefined,200,staffSession)).d.actor.role,'waiter');
 await api(b,'admin/dashboard',undefined,401,staffSession);
 await api(a,'auth/invitation',{...acceptance,token:raw3},401);
 await api(a,'admin/staff-invite-reissue',{id:invitedRow.id},409,oa);
 const managerInvite={...invited,username:'new-manager',email:'newmanager@example.test',role:'manager'};
 await api(a,'admin/staff',{username:'manager',name:'Manager',email:'manager@example.test',password:'fixture-manager-password',role:'manager'},200,oa);
 const manager=await staffFixture(da,'manager');
 await api(a,'admin/staff-invite',managerInvite,403,manager);
 await da.prepare("UPDATE tenant_memberships SET active=0 WHERE kind='staff' AND subject=(SELECT id FROM staff_accounts WHERE username='same-waiter')").run();
 await api(a,'admin/dashboard',undefined,401,sa);await api(b,'admin/dashboard',undefined,200,sb);
 await assert.rejects(()=>db.prepare("UPDATE restaurant_tenant SET tenant_id='new-tenant' WHERE scope=1").run());
 await assert.rejects(()=>da.prepare("UPDATE orders SET tenant_scope=2 WHERE id=?").bind(orderA.id).run());
 await db.prepare('UPDATE restaurant_tenant SET active=0 WHERE scope=1').run();await api(b,'catalog',undefined,503);await api(a,'catalog');
 console.log('PASS: '+checks+' tenant HTTP assertions: canonical routing, overlapping business keys, independent provider credentials and MFA, cross-tenant sessions/orders/QRs, misbound/unknown/disabled partitions and membership revocation, staff invitation lifecycle and suspicious activity. Simulated providers; isolated local D1 only.');
}finally{await mf.dispose()}
