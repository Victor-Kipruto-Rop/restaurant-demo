import assert from 'node:assert/strict';
import {createHmac,generateKeyPairSync,sign} from 'node:crypto';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
const bundle=await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'});
const verification=new Map();
const {privateKey,publicKey}=generateKeyPairSync('rsa',{modulusLength:2048});
const jwk={...publicKey.export({format:'jwk'}),kid:'test-key',alg:'RS256',use:'sig'};
let nonce='',googleEmail='google@example.test',googleSub='google-test-id',googleVerified=true;
const provider=async req=>{
 const u=new URL(req.url);
 if(u.hostname==='api.resend.com'){const b=await req.json();const code=b.text.match(/\b\d{6}\b/)[0];verification.set(b.to[0],code);return Response.json({id:'mock-mail'})}
 if(u.hostname==='api.sandbox.africastalking.com'){const b=new URLSearchParams(await req.text());verification.set(b.get('to'),b.get('message').match(/\b\d{6}\b/)[0]);return Response.json({SMSMessageData:{Recipients:[{messageId:'mock-sms',statusCode:101}]}})}
 if(u.hostname==='oauth2.googleapis.com'){const f=new URLSearchParams(await req.text());assert.ok(f.get('code_verifier'));assert.equal(f.get('client_secret'),'test-google-secret');const header=Buffer.from(JSON.stringify({alg:'RS256',kid:'test-key'})).toString('base64url'),payload=Buffer.from(JSON.stringify({iss:'https://accounts.google.com',aud:'test-google-client',exp:Math.floor(Date.now()/1000)+300,sub:googleSub,email:googleEmail,email_verified:googleVerified,name:'Google Member',nonce})).toString('base64url');const sig=sign('RSA-SHA256',Buffer.from(header+'.'+payload),privateKey).toString('base64url');return Response.json({id_token:header+'.'+payload+'.'+sig})}
 if(u.hostname==='www.googleapis.com')return Response.json({keys:[jwk]});
 throw Error('Unexpected external request '+u.hostname)
};
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-12-22',d1Databases:{DB:'auth-test'},outboundService:provider,bindings:{SESSION_SECRET:'test-only-32-character-signing-secret',ADMIN_PASSWORD:'secure-test-owner-password',MANAGER_BOOTSTRAP_EMAIL:'manager@example.test',PUBLIC_ORIGIN:'https://test.example',RESEND_API_KEY:'fake-resend',RECEIPT_FROM_EMAIL:'sender@example.test',AT_API_KEY:'fake-at',AT_USERNAME:'sandbox',AT_SANDBOX:'true',GOOGLE_CLIENT_ID:'test-google-client',GOOGLE_CLIENT_SECRET:'test-google-secret',PAYMENTS_ENABLED:'false'}}));
const statements=JSON.parse(execFileSync('python',['-c',`import sqlite3,glob,json
r=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):r.append(s.strip());s=''
 if s.strip():r.append(s)
print(json.dumps(r))`],{encoding:'utf8'}));
function totp(s,offset=0){const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,b=0,v=[];for(const c of s){b=(b<<5)|abc.indexOf(c);bits+=5;if(bits>=8){bits-=8;v.push((b>>bits)&255)}}const data=Buffer.alloc(8);data.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)+offset));const dig=createHmac('sha1',Buffer.from(v)).update(data).digest();return String((dig.readUInt32BE(dig[dig.length-1]&15)&0x7fffffff)%1000000).padStart(6,'0')}
let checks=0;
const origin='https://test.example';
async function call(path,body,expected=200,cookie='',ip='127.0.0.1'){const r=await mf.dispatchFetch(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json','CF-Connecting-IP':ip,...(cookie?{cookie}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{}),redirect:'manual'});const d=expected===303?{}:await r.json();assert.equal(r.status,expected,path+' '+JSON.stringify(d));checks++;const cookies=r.headers.getSetCookie().map(c=>c.split(';')[0]);return {d,cookies,cookie:cookies.find(c=>c.startsWith('ember_pending='))||cookies[0]||'',r}}
try{
 const db=await mf.getD1Database('DB');for(const sql of statements)await db.prepare(sql).run();
 const pwd='test-passphrase-1234';
 const start=await call('auth/start',{kind:'customer',mode:'register',identifier:'guest@example.test',name:'Guest',password:pwd});
 assert.equal(start.d.stage,'verify');await call('account/profile',undefined,401,start.cookie);
 await call('auth/verify',{code:'bad'},401,start.cookie);
 const verified=await call('auth/verify',{code:verification.get('guest@example.test')},200,start.cookie);assert.equal(verified.d.stage,'enroll');
 await call('account/profile',undefined,401,verified.cookie);
 const done=await call('auth/mfa',{code:totp(verified.d.secret)},200,verified.cookie);assert.equal(done.d.recovery_codes.length,8);
 const customer=done.cookies.find(c=>c.startsWith('customer_session='));
 assert.ok((await call('account/profile',undefined,200,customer)).d.user);
 await call('admin/dashboard',undefined,401,customer);
 await call('account/login',{username:'guest',password:pwd},410);
 const login=await call('auth/start',{kind:'customer',mode:'login',identifier:'guest@example.test',password:pwd});
 assert.equal(login.d.stage,'mfa');await call('auth/mfa',{code:totp(verified.d.secret)},401,login.cookie);
 const recovered=await call('auth/mfa',{code:done.d.recovery_codes[0]},200,login.cookie);assert.equal(recovered.d.stage,'done');
 const relog=await call('auth/start',{kind:'customer',mode:'login',identifier:'guest@example.test',password:pwd});await call('auth/mfa',{code:done.d.recovery_codes[0]},401,relog.cookie);
 const phone=await call('auth/start',{kind:'customer',mode:'register',identifier:'0700000000',name:'Phone Member',password:pwd},200,'','127.0.0.2');
 const verifiedPhone=await call('auth/verify',{code:verification.get('+254700000000')},200,phone.cookie,'127.0.0.2');assert.equal(verifiedPhone.d.stage,'enroll');
 await call('auth/mfa',{code:totp(verifiedPhone.d.secret)},200,verifiedPhone.cookie,'127.0.0.2');
 const ownerStart=await call('auth/start',{kind:'staff',mode:'login',identifier:'manager@example.test',password:'secure-test-owner-password'},200,'','127.0.0.3');assert.equal(ownerStart.d.stage,'verify');
 await call('admin/dashboard',undefined,401,ownerStart.cookie);
 const ownerVerified=await call('auth/verify',{code:verification.get('manager@example.test')},200,ownerStart.cookie);
 const ownerDone=await call('auth/mfa',{code:totp(ownerVerified.d.secret)},200,ownerVerified.cookie);
 const owner=ownerDone.cookies.find(c=>c.startsWith('restaurant_session='));
 await call('admin/dashboard',undefined,200,owner);
 await call('admin/staff',{username:'waiter',name:'Waiter',password:pwd,role:'waiter',email:'waiter@example.test',branch_id:'eldoret'},200,owner);
 const staffStart=await call('auth/start',{kind:'staff',identifier:'waiter@example.test',password:pwd,mode:'login'},200,'','127.0.0.4');
 const staffVerify=await call('auth/verify',{code:verification.get('waiter@example.test')},200,staffStart.cookie);const staffDone=await call('auth/mfa',{code:totp(staffVerify.d.secret)},200,staffVerify.cookie);
 const staff=staffDone.cookies.find(c=>c.startsWith('staff_session='));
 assert.equal((await call('admin/dashboard',undefined,200,staff)).d.actor.role,'waiter');
 await call('admin/staff',{username:'bad',role:'manager',email:'bad@example.test',password:pwd},403,staff);
 const g=await call('auth/google',{kind:'customer'});const u=new URL(g.d.url);nonce=u.searchParams.get('nonce');assert.equal(u.searchParams.get('code_challenge_method'),'S256');const state=u.searchParams.get('state');
 const cb=await call('auth/google/callback?state='+state+'&code=mock-code',undefined,303,g.cookies.find(c=>c.startsWith('ember_oauth=')));
 const pending=cb.cookies.find(c=>c.startsWith('ember_pending='));
 const resumed=await call('auth/resume',undefined,200,pending);assert.equal(resumed.d.stage,'enroll');
 const gd=await call('auth/mfa',{code:totp(resumed.d.secret)},200,pending);assert.equal(gd.d.stage,'done');
 const logged=gd.cookies.find(c=>c.startsWith('customer_session='));
 assert.ok((await call('auth/security',{kind:'customer'},200,logged)).d.google_linked);
 const second=await call('auth/google',{kind:'customer'});const u2=new URL(second.d.url);nonce=u2.searchParams.get('nonce');const cb2=await call('auth/google/callback?state='+u2.searchParams.get('state')+'&code=mock-code2',undefined,303,second.cookies.find(c=>c.startsWith('ember_oauth=')));assert.equal((await call('auth/resume',undefined,200,cb2.cookies.find(c=>c.startsWith('ember_pending=')))).d.stage,'mfa');
 const contact=await call('auth/contact',{kind:'customer',identifier:'0700000001',code:totp(verified.d.secret,1)},200,customer);
 assert.equal(contact.d.stage,'verify');await call('auth/verify',{code:verification.get('+254700000001')},200,contact.cookie);
 const phoneLogin=await call('auth/start',{kind:'customer',identifier:'0700000001',mode:'login',password:pwd},200,'','127.0.0.2');assert.equal(phoneLogin.d.stage,'mfa');
 await call('auth/mfa',{code:done.d.recovery_codes[1]},200,phoneLogin.cookie);
 const reset=await call('auth/start',{kind:'customer',identifier:'guest@example.test',mode:'reset',password:'new-password-12345'});
 const resetVerified=await call('auth/verify',{code:verification.get('guest@example.test')},200,reset.cookie);assert.equal(resetVerified.d.stage,'reset_mfa');
 await call('auth/mfa',{code:done.d.recovery_codes[2]},200,resetVerified.cookie);
 await call('account/profile',undefined,401,customer);
 await call('auth/start',{kind:'customer',identifier:'guest@example.test',mode:'login',password:pwd},401);
 const resetLogin=await call('auth/start',{kind:'customer',identifier:'guest@example.test',mode:'login',password:'new-password-12345'});assert.equal(resetLogin.d.stage,'mfa');
 // Staff explicitly link Google only after verified local MFA, and must still pass MFA.
 googleEmail='waiter@example.test';googleSub='waiter-google-id';
 const link=await call('auth/google',{kind:'staff',link:true,code:totp(staffVerify.d.secret,1)},200,staff);const lu=new URL(link.d.url);nonce=lu.searchParams.get('nonce');
 await call('auth/google/callback?state='+lu.searchParams.get('state')+'&code=link-code',undefined,303,link.cookies.find(c=>c.startsWith('ember_oauth=')));
 assert.equal((await call('auth/security',{kind:'staff'},200,staff)).d.google_linked,1);
 const sg=await call('auth/google',{kind:'staff'},200);const su=new URL(sg.d.url);nonce=su.searchParams.get('nonce');const sb=await call('auth/google/callback?state='+su.searchParams.get('state')+'&code=staff-code',undefined,303,sg.cookies.find(c=>c.startsWith('ember_oauth=')));
 const sc=sb.cookies.find(c=>c.startsWith('ember_pending='));assert.equal((await call('auth/resume',undefined,200,sc)).d.stage,'mfa');
 const sd=await call('auth/mfa',{code:staffDone.d.recovery_codes[0]},200,sc);assert.equal((await call('admin/dashboard',undefined,200,sd.cookies.find(c=>c.startsWith('staff_session=')))).d.actor.role,'waiter');
 await call('admin/login',{username:'owner',password:'secure-test-owner-password'},410);
 console.log('PASS:',checks,'verified auth checks: email/SMS OTP, Google signed token + state + PKCE, role separation, mandatory TOTP, replay rejection and one-time recovery codes, verified contact linking, password reset, and staff Google linkage. No real provider calls.');
}finally{await mf.dispose()}
