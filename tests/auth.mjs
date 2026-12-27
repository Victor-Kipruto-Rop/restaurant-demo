import assert from 'node:assert/strict';
import {createHash,createHmac,generateKeyPairSync,sign} from 'node:crypto';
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
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle.outputFiles[0].text,compatibilityDate:'2026-12-22',d1Databases:{DB:'auth-test'},outboundService:provider,bindings:{SESSION_SECRET:'test-only-32-character-signing-secret',ADMIN_PASSWORD:'secure-test-owner-password',MANAGER_BOOTSTRAP_EMAIL:'manager@example.test',PUBLIC_ORIGIN:'https://test.example',RESEND_API_KEY:'fake-resend',AUTH_EMAIL_FROM:'sender@example.test',AUTH_EMAIL_ENABLED:'true',AUTH_SMS_ENABLED:'true',AUTH_GOOGLE_ENABLED:'true',AT_API_KEY:'fake-at',AT_USERNAME:'sandbox',AT_SANDBOX:'true',GOOGLE_CLIENT_ID:'test-google-client',GOOGLE_CLIENT_SECRET:'test-google-secret',PAYMENTS_ENABLED:'false'}}));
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
 assert.deepEqual((await call('auth/config',undefined)).d,{email:true,phone:true,google:true,passkey:false});
 const crossOrigin=await mf.dispatchFetch(origin+'/api/auth/start',{method:'POST',headers:{origin:'https://other.invalid','content-type':'application/json'},body:JSON.stringify({kind:'customer'})});assert.equal(crossOrigin.status,403);
 const malformed=await mf.dispatchFetch(origin+'/api/auth/start',{method:'POST',headers:{origin,'content-type':'application/json'},body:'{'});assert.equal(malformed.status,400);

 const start=await call('auth/start',{kind:'customer',mode:'register',identifier:'guest@example.test',name:'Guest',password:pwd});
 assert.equal(start.d.stage,'verify');assert.ok(start.d.retry_after_seconds>0);assert.equal(start.r.headers.get('x-frame-options'),'DENY');await call('account/profile',undefined,401,start.cookie);
 const oldOTP=verification.get('guest@example.test');await call('auth/resend',{},429,start.cookie);
 const hash=createHash('sha256').update(start.cookie.split('=')[1]).digest('hex');
 await db.prepare("UPDATE auth_challenges SET data=json_set(data,'$.resend_at',0) WHERE id=?").bind(hash).run();
 const replacement=await call('auth/resend',{},200,start.cookie);assert.equal(replacement.d.stage,'verify');assert.notEqual(oldOTP,verification.get('guest@example.test'));await call('auth/verify',{code:oldOTP},401,start.cookie);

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
 const recoveredCookie=recovered.cookies.find(c=>c.startsWith('customer_session='));
 const active=(await call('auth/sessions',{kind:'customer'},200,customer)).d.sessions;assert.equal(active.length,2);assert.equal(active.filter(x=>x.current).length,1);assert.ok(active.every(x=>/^[a-f0-9]{32}$/.test(x.id)&&!('token_hash' in x)&&!('subject' in x)));
 const activity=(await call('auth/security',{kind:'customer'},200,customer)).d;assert.equal(activity.recovery_codes_remaining,7);assert.ok(activity.activity.some(v=>v.event==='recovery_sign_in'));
 const inactive=active.find(s=>!s.current);await db.prepare('UPDATE auth_sessions SET last_seen_at=? WHERE session_id=?').bind(Date.now()-25*3600000,inactive.id).run();await call('account/profile',undefined,401,recoveredCookie);
 await call('account/profile',undefined,200,customer);

 const relog=await call('auth/start',{kind:'customer',mode:'login',identifier:'guest@example.test',password:pwd});await call('auth/mfa',{code:done.d.recovery_codes[0]},401,relog.cookie);
 const phone=await call('auth/start',{kind:'customer',mode:'register',identifier:'0700000000',name:'Phone Member',password:pwd},200,'','127.0.0.2');
 const verifiedPhone=await call('auth/verify',{code:verification.get('+254700000000')},200,phone.cookie,'127.0.0.2');assert.equal(verifiedPhone.d.stage,'enroll');
 const phoneDone=await call('auth/mfa',{code:totp(verifiedPhone.d.secret,-1)},200,verifiedPhone.cookie,'127.0.0.2');
 const phoneCookie=phoneDone.cookies.find(c=>c.startsWith('customer_session='));
 const phoneNew=await call('auth/start',{kind:'customer',mode:'login',identifier:'+254700000000',password:pwd},200,'','127.0.0.2');
 const phoneSecond=await call('auth/mfa',{code:phoneDone.d.recovery_codes[0]},200,phoneNew.cookie,'127.0.0.2');
 const phoneSecondCookie=phoneSecond.cookies.find(c=>c.startsWith('customer_session='));
 const phoneSessions=(await call('auth/sessions',{kind:'customer'},200,phoneCookie)).d.sessions;assert.equal(phoneSessions.length,2);
 await call('auth/revoke-session',{kind:'customer',session_id:active.find(s=>s.current).id,code:totp(verifiedPhone.d.secret)},404,phoneCookie);
 await call('auth/revoke-other-sessions',{kind:'customer',code:'invalid'},401,phoneCookie);
 await call('auth/revoke-other-sessions',{kind:'customer',code:totp(verifiedPhone.d.secret)},200,phoneCookie);
 await call('account/profile',undefined,401,phoneSecondCookie);await call('account/profile',undefined,200,phoneCookie);
 const mine=phoneSessions.find(s=>s.current);const signedOut=await call('auth/revoke-session',{kind:'customer',session_id:mine.id},200,phoneCookie);assert.equal(signedOut.d.signed_out,true);await call('account/profile',undefined,401,phoneCookie);

 const ownerStart=await call('auth/start',{kind:'staff',mode:'login',identifier:'manager@example.test',password:'secure-test-owner-password'},200,'','127.0.0.3');assert.equal(ownerStart.d.stage,'verify');
 await call('admin/dashboard',undefined,401,ownerStart.cookie);
 const ownerVerified=await call('auth/verify',{code:verification.get('manager@example.test')},200,ownerStart.cookie);
 const ownerDone=await call('auth/mfa',{code:totp(ownerVerified.d.secret)},200,ownerVerified.cookie);
 const owner=ownerDone.cookies.find(c=>c.startsWith('restaurant_session='));
 await call('admin/dashboard',undefined,200,owner);
 const ownerSessions=(await call('auth/sessions',{kind:'staff'},200,owner)).d.sessions;assert.equal(ownerSessions.length,1);assert.equal(ownerSessions[0].current,true);

 await call('admin/staff',{username:'waiter',name:'Waiter',password:pwd,role:'waiter',email:'waiter@example.test',branch_id:'eldoret'},200,owner);
 const staffStart=await call('auth/start',{kind:'staff',identifier:'waiter@example.test',password:pwd,mode:'login'},200,'','127.0.0.4');
 const staffVerify=await call('auth/verify',{code:verification.get('waiter@example.test')},200,staffStart.cookie);const staffDone=await call('auth/mfa',{code:totp(staffVerify.d.secret)},200,staffVerify.cookie);
 const staff=staffDone.cookies.find(c=>c.startsWith('staff_session='));
 assert.equal((await call('admin/dashboard',undefined,200,staff)).d.actor.role,'waiter');
 await call('admin/staff',{username:'bad',role:'manager',email:'bad@example.test',password:pwd},403,staff);
 const g=await call('auth/google',{kind:'customer'});const u=new URL(g.d.url);nonce=u.searchParams.get('nonce');assert.equal(u.searchParams.get('code_challenge_method'),'S256');const state=u.searchParams.get('state');
 const cb=await call('auth/google/callback?state='+state+'&code=mock-code',undefined,303,g.cookies.find(c=>c.startsWith('ember_oauth=')));await call('auth/google/callback?state='+state+'&code=mock-code',undefined,401,g.cookies.find(c=>c.startsWith('ember_oauth=')));
 const pending=cb.cookies.find(c=>c.startsWith('ember_pending='));
 const resumed=await call('auth/resume',undefined,200,pending);assert.equal(resumed.d.stage,'enroll');
 const gd=await call('auth/mfa',{code:totp(resumed.d.secret)},200,pending);assert.equal(gd.d.stage,'done');
 const logged=gd.cookies.find(c=>c.startsWith('customer_session='));
 assert.ok((await call('auth/security',{kind:'customer'},200,logged)).d.google_linked);
 await call('auth/unlink-google',{kind:'customer',password:'wrong-password',code:totp(resumed.d.secret,1)},401,logged);
 googleVerified=false;
 const rejected=await call('auth/google',{kind:'customer'});const rejectedURL=new URL(rejected.d.url);nonce=rejectedURL.searchParams.get('nonce');
 await call('auth/google/callback?state='+rejectedURL.searchParams.get('state')+'&code=mock-unverified-email',undefined,401,rejected.cookies.find(c=>c.startsWith('ember_oauth=')));
 googleVerified=true;

 const second=await call('auth/google',{kind:'customer'});const u2=new URL(second.d.url);nonce=u2.searchParams.get('nonce');const cb2=await call('auth/google/callback?state='+u2.searchParams.get('state')+'&code=mock-code2',undefined,303,second.cookies.find(c=>c.startsWith('ember_oauth=')));assert.equal((await call('auth/resume',undefined,200,cb2.cookies.find(c=>c.startsWith('ember_pending=')))).d.stage,'mfa');
 const contact=await call('auth/contact',{kind:'customer',identifier:'0700000001',code:totp(verified.d.secret,1)},200,customer);
 assert.equal(contact.d.stage,'verify');await call('auth/verify',{code:verification.get('+254700000001')},401,contact.cookie);await call('auth/verify',{code:verification.get('+254700000001')},200,contact.cookie+'; '+customer);
 const phoneLogin=await call('auth/start',{kind:'customer',identifier:'0700000001',mode:'login',password:pwd},200,'','127.0.0.2');assert.equal(phoneLogin.d.stage,'mfa');
 await call('auth/mfa',{code:done.d.recovery_codes[1]},200,phoneLogin.cookie);
 const reset=await call('auth/start',{kind:'customer',identifier:'guest@example.test',mode:'reset',password:'new-password-12345'});
 const resetVerified=await call('auth/verify',{code:verification.get('guest@example.test')},200,reset.cookie);assert.equal(resetVerified.d.stage,'reset_mfa');
 await call('auth/mfa',{code:done.d.recovery_codes[2]},200,resetVerified.cookie);await call('auth/mfa',{code:done.d.recovery_codes[3]},401,relog.cookie);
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
 await call('admin/staff',{username:'manager-test',name:'Manager Test',email:'manager-test@example.test',password:pwd,role:'manager'},200,owner);
 const managerStart=await call('auth/start',{kind:'staff',identifier:'manager-test@example.test',password:pwd,mode:'login'},200,'','127.0.0.8');
 const managerVerify=await call('auth/verify',{code:verification.get('manager-test@example.test')},200,managerStart.cookie,'127.0.0.8');
 const managerDone=await call('auth/mfa',{code:totp(managerVerify.d.secret)},200,managerVerify.cookie,'127.0.0.8');
 const managerCookie=managerDone.cookies.find(c=>c.startsWith('staff_session='));
 await call('admin/staff',{username:'another-manager',name:'Another',email:'another-manager@example.test',password:pwd,role:'manager'},403,managerCookie);
 await call('admin/staff',{username:'manager-test',name:'Manager Test',email:'manager-test@example.test',password:pwd,role:'waiter',branch_id:'eldoret'},403,managerCookie);
 await call('admin/staff',{username:'duplicate-contact',name:'Duplicate',email:'waiter@example.test',password:pwd,role:'waiter',branch_id:'eldoret'},409,managerCookie);
 assert.equal(await db.prepare("SELECT id FROM staff_accounts WHERE username='duplicate-contact'").first(),null);

 const ownerId=ownerSessions[0].id;await db.prepare('UPDATE auth_sessions SET last_seen_at=? WHERE session_id=?').bind(Date.now()-31*60000,ownerId).run();await call('admin/dashboard',undefined,401,owner);
 await call('auth/sessions',{kind:'staff'},401,owner);

 console.log('PASS:',checks,'verified auth checks: email/SMS OTP, Google signed token + state + PKCE, role separation, mandatory TOTP, replay rejection and one-time recovery codes, verified contact linking, password reset, staff Google linkage, OTP resend and session revocation/expiry, role escalation rejection, invalid OAuth rejection. No real provider calls.');
}finally{await mf.dispose()}
