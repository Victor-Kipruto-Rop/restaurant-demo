import assert from 'node:assert/strict';
import {createHash,createHmac,createCipheriv,generateKeyPairSync,randomBytes,sign} from 'node:crypto';
import {encodeCBOR} from '@levischuck/tiny-cbor';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
import {ownerFixture} from './session-fixtures.mjs';
const bundle=(await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'})).outputFiles[0].text;
const statements=JSON.parse(execFileSync('python3',['-c',`import sqlite3,glob,json
r=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):r.append(s.strip());s=''
 if s.strip():r.append(s)
print(json.dumps(r))`],{encoding:'utf8'}));
const origin='https://access-test.workers.dev',control='https://control-test.workers.dev',secret='test-only-primary-session-secret-123',controlSecret='control-only-fixture-secret-123456';
const inbox=new Map(),provider=async r=>{const u=new URL(r.url);if(u.hostname==='api.resend.com'){const b=await r.json();inbox.set(b.to[0],b.text.match(/\b\d{6}\b/)[0]);return Response.json({id:'simulated'})}if(u.origin===origin&&u.pathname==='/api/tenant')return Response.json({id:'ember-table',name:'Test'});if(u.origin===origin&&u.pathname==='/api/readyz')return Response.json({ok:true});throw Error('unexpected outbound')};
const settings={SESSION_SECRET:secret,ADMIN_PASSWORD:'test-owner-passphrase-2026',MANAGER_BOOTSTRAP_EMAIL:'owner@example.test',PUBLIC_ORIGIN:origin,RESEND_API_KEY:'simulated',AUTH_EMAIL_FROM:'sender@example.test',AUTH_EMAIL_ENABLED:'true',AUTH_PASSKEY_ENABLED:'true',AUTH_KEY_ID:'new',AUTH_KEY_CURRENT:'a1'.repeat(32),AUTH_PREVIOUS_KEY_ID:'old',AUTH_PREVIOUS_KEY:'b2'.repeat(32)};
const probeRequests=[];
function runtime(bindings,db){return new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle,compatibilityDate:'2026-12-22',d1Databases:{DB:db},bindings,outboundService:provider,...(db==='control'?{serviceBindings:{PLATFORM_HEALTH_EMBER:async r=>{probeRequests.push(new URL(r.url).pathname);assert.equal(r.method,'GET');assert.equal(r.headers.get('cookie'),null);assert.equal(r.headers.get('authorization'),null);return provider(r)}}}: {})}))}
const mf=runtime(settings,'access'),cp=runtime({...settings,SESSION_SECRET:controlSecret,PUBLIC_ORIGIN:control,PRIMARY_TENANT_ID:'platform-control',APP_PLANE:'platform',APP_ENV:'staging',AUTH_EMAIL_TEST_RECIPIENT:'owner@example.test',PLATFORM_ALLOWED_TENANTS:JSON.stringify([{id:'ember-table',origin,binding:'PLATFORM_HEALTH_EMBER'}])},'control');
const db=await mf.getD1Database('DB'),pdb=await cp.getD1Database('DB');let checks=0;
async function call(path,b,status=200,cookie='',plane=false){const base=plane?control:origin;const r=await (plane?cp:mf).dispatchFetch(base+'/api/'+path,{method:b===undefined?'GET':'POST',headers:{origin:base,'content-type':'application/json',...(cookie?{cookie}:{})},...(b===undefined?{}:{body:JSON.stringify(b)})});const d=await r.json();assert.equal(r.status,status,path+' '+JSON.stringify(d));checks++;return {d,cookies:r.headers.getSetCookie().map(v=>v.split(';')[0])}}
const pending=r=>r.cookies.find(x=>x.startsWith('ember_pending='));
const pwd='test-only-password-321';
function totp(secret,offset=0){const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,b=0,v=[];for(const c of secret){b=(b<<5)|abc.indexOf(c);bits+=5;if(bits>=8){bits-=8;v.push((b>>bits)&255)}}const t=Buffer.alloc(8);t.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)+offset));const h=createHmac('sha1',Buffer.from(v)).update(t).digest();return String((h.readUInt32BE(h[h.length-1]&15)&0x7fffffff)%1000000).padStart(6,'0')}
const hash=b=>createHash('sha256').update(b).digest(),b64=b=>Buffer.from(b).toString('base64url');
const {privateKey,publicKey}=generateKeyPairSync('ec',{namedCurve:'P-256'}),jwk=publicKey.export({format:'jwk'}),id=randomBytes(32),credId=b64(id);
const cose=encodeCBOR(new Map([[1,2],[3,-7],[-1,1],[-2,Uint8Array.from(Buffer.from(jwk.x,'base64url'))],[-3,Uint8Array.from(Buffer.from(jwk.y,'base64url'))]]));
const makeClient=(type,challenge,o=origin)=>Buffer.from(JSON.stringify({type,challenge,origin:o,crossOrigin:false}));
function registerResponse(options){const client=makeClient('webauthn.create',options.challenge),len=Buffer.alloc(2);len.writeUInt16BE(id.length);const data=Buffer.concat([hash(new URL(origin).hostname),Buffer.from([0x45]),Buffer.alloc(4),Buffer.alloc(16),len,id,cose]);return {id:credId,rawId:credId,type:'public-key',response:{clientDataJSON:b64(client),attestationObject:b64(encodeCBOR(new Map([['fmt','none'],['attStmt',new Map()],['authData',Uint8Array.from(data)]]))),transports:['internal']},clientExtensionResults:{}}}
function authResponse(options,counter=1,o=origin,tamper=false){const client=makeClient('webauthn.get',options.challenge,o),n=Buffer.alloc(4);n.writeUInt32BE(counter);const data=Buffer.concat([hash(new URL(origin).hostname),Buffer.from([0x05]),n]);const signature=sign('sha256',Buffer.concat([data,hash(client)]),privateKey);if(tamper)signature[signature.length-1]^=1;return {id:credId,rawId:credId,type:'public-key',response:{clientDataJSON:b64(client),authenticatorData:b64(data),signature:b64(signature),userHandle:null},clientExtensionResults:{}}}
async function enroll(kind,email,mode='register',password=pwd,plane=false){const start=await call('auth/start',{kind,mode,identifier:email,name:'Test User',password},200,'',plane);const e=await call('auth/verify',{code:inbox.get(email)},200,pending(start),plane);const done=await call('auth/mfa',{code:totp(e.d.secret)},200,pending(e),plane);return {secret:e.d.secret,codes:done.d.recovery_codes,cookie:done.cookies.find(c=>c.startsWith(kind==='customer'?'customer_session=':'restaurant_session='))}}
try{
 for(const d of [db,pdb])for(const sql of statements)await d.prepare(sql).run();
 await pdb.prepare("UPDATE restaurant_tenant SET tenant_id='platform-control',scope_kind='platform',display_name='Platform control' WHERE scope=1").run();
 assert.deepEqual((await call('tenant',undefined,200,'',true)).d,{id:'platform-control',name:'Platform control',plane:'platform'});
 await call('catalog',undefined,404,'',true);await call('admin/dashboard',undefined,404,'',true);await call('platform/overview',undefined,404);await call('platform/overview',undefined,401,'',true);
 await call('auth/start',{kind:'customer',mode:'register',identifier:'guest@example.test',password:pwd},403,'',true);
 await call('auth/start',{kind:'staff',mode:'login',identifier:'other@example.test',password:pwd},403,'',true);
 const owner=await enroll('staff','owner@example.test','login',settings.ADMIN_PASSWORD,true);
 const tenantOwnerCookie=await ownerFixture(db,secret);
 await call('platform/overview',undefined,401,tenantOwnerCookie,true);
 assert.equal((await call('platform/overview',undefined,200,owner.cookie,true)).d.tenants.length,1);
 await call('platform/verify',{id:'https://evil.example'},404,owner.cookie,true);
 assert.equal((await call('platform/verify',{id:'ember-table'},200,owner.cookie,true)).d.status,'ready');assert.deepEqual(probeRequests.sort(),['/api/readyz','/api/tenant']);
 await call('platform/verify',{id:'ember-table'},429,owner.cookie,true);
 assert.ok((await call('platform/overview',undefined,200,owner.cookie,true)).d.events.some(e=>e.action==='verify'));
 await call('admin/dashboard',undefined,401,owner.cookie);
 const user=await enroll('customer','guest@example.test');const identity=await db.prepare("SELECT * FROM auth_identities WHERE email='guest@example.test'").first();assert.ok(identity.mfa_cipher.startsWith('v2:new:'));
 function oldCipher(id){const iv=randomBytes(12),material=id?'mfa-encryption-v2:old:'+settings.AUTH_PREVIOUS_KEY:'mfa-encryption-v1:'+secret,enc=createCipheriv('aes-256-gcm',hash(material),iv),cipher=Buffer.concat([enc.update(user.secret,'utf8'),enc.final(),enc.getAuthTag()]);return (id?'v2:old:':'')+b64(iv)+'.'+b64(cipher)}
 for(const id of ['old','']){await db.prepare('UPDATE auth_identities SET mfa_cipher=?,last_totp=-1 WHERE subject=?').bind(oldCipher(id),identity.subject).run();const start=await call('auth/start',{kind:'customer',mode:'login',identifier:'guest@example.test',password:pwd});await call('auth/mfa',{code:totp(user.secret)},200,pending(start));assert.ok((await db.prepare('SELECT mfa_cipher FROM auth_identities WHERE subject=?').bind(identity.subject).first()).mfa_cipher.startsWith('v2:new:'))}
 assert.equal((await db.prepare("SELECT count(*) n FROM auth_access_events WHERE event='mfa_key_rotated'").first()).n,2);
 await call('auth/passkey-register-options',{kind:'customer',code:totp(user.secret)},401,user.cookie);
 await db.prepare('UPDATE auth_identities SET last_totp=-1 WHERE subject=?').bind(identity.subject).run();
 const r=await call('auth/passkey-register-options',{kind:'customer',code:totp(user.secret)},200,user.cookie);
 const credential=registerResponse(r.d.options);await call('auth/passkey-register-finish',{kind:'customer',token:r.d.token,credential},200,user.cookie);
 await call('auth/passkey-register-finish',{kind:'customer',token:r.d.token,credential},401,user.cookie);
 const s=await call('auth/security',{kind:'customer'},200,user.cookie);assert.equal(s.d.passkeys.length,1);assert.ok(s.d.activity.some(e=>e.event==='passkey_registered'));
 for(const [o,t] of [['https://other.example',false],[origin,true]]){const l=await call('auth/passkey-login-options',{kind:'customer'});await call('auth/passkey-login-finish',{kind:'customer',token:l.d.token,credential:authResponse(l.d.options,1,o,t)},401)}
 const l=await call('auth/passkey-login-options',{kind:'customer'}), proof=authResponse(l.d.options);const m=await call('auth/passkey-login-finish',{kind:'customer',token:l.d.token,credential:proof});assert.equal(m.d.stage,'mfa');await call('account/profile',undefined,401,pending(m));await call('auth/passkey-login-finish',{kind:'customer',token:l.d.token,credential:proof},401);
 const done=await call('auth/mfa',{code:user.codes[0]},200,pending(m));assert.equal(done.d.stage,'done');
 const old=await call('auth/passkey-login-options',{kind:'customer'});await call('auth/passkey-login-finish',{kind:'customer',token:old.d.token,credential:authResponse(old.d.options)},401);
 await call('auth/assisted-recovery-list',{},403,user.cookie);
 const recover=await call('auth/assisted-recovery-start',{kind:'customer',identifier:'guest@example.test'});const requested=await call('auth/verify',{code:inbox.get('guest@example.test')},200,pending(recover));assert.equal(requested.d.stage,'assisted_requested');const ref=requested.d.reference;
 await call('auth/assisted-recovery-start',{kind:'customer',identifier:'guest@example.test',complete:true,id:ref,password:pwd}); // decoy; no OTP delivery
 const pre=await call('auth/assisted-recovery-list',{},200,tenantOwnerCookie);assert.equal(pre.d.requests[0].id,ref);
 // Verify independent owner and manager approvals against actual TOTP. Owner enrollment
 // runs through email; manager is provisioned with a real MFA secret via test fixture.
 const tenantOwner=await enroll('staff','owner@example.test','login',settings.ADMIN_PASSWORD);
 const managerId='manager-fixture';await db.prepare("INSERT INTO staff_accounts(id,username,name,role,password_hash,active) VALUES(?,?,?,?,?,1)").bind(managerId,'fixture-manager','Fixture Manager','manager','fixture').run();
 await db.prepare("INSERT INTO auth_identities(kind,subject,email,email_verified,mfa_cipher) VALUES('staff',?,?,1,?)").bind(managerId,'manager@example.test',identity.mfa_cipher).run();
 const {staffFixture}=await import('./session-fixtures.mjs'),manager=await staffFixture(db,'fixture-manager');
 await db.prepare("UPDATE auth_identities SET last_totp=-1 WHERE kind='staff'").run();
 await call('auth/assisted-recovery-decide',{id:ref,decision:'approve',identity_reviewed:false,code:totp(tenantOwner.secret)},400,tenantOwner.cookie);
 await call('auth/assisted-recovery-decide',{id:ref,decision:'approve',identity_reviewed:true,code:totp(tenantOwner.secret)},200,tenantOwner.cookie);
 await db.prepare("UPDATE auth_identities SET last_totp=-1 WHERE subject='owner'").run();
 await call('auth/assisted-recovery-decide',{id:ref,decision:'approve',identity_reviewed:true,code:totp(tenantOwner.secret)},403,tenantOwner.cookie);
 await call('auth/assisted-recovery-decide',{id:ref,decision:'approve',identity_reviewed:true,code:totp(user.secret)},200,manager);
 const ticket=await db.prepare('SELECT * FROM auth_recovery_requests WHERE id=?').bind(ref).first();assert.ok(ticket.ready_at>Date.now()+23*3600000);
 await db.prepare('UPDATE auth_recovery_requests SET ready_at=? WHERE id=?').bind(Date.now()-1,ref).run(); // simulate 24h elapsed
 const complete=await call('auth/assisted-recovery-start',{kind:'customer',identifier:'guest@example.test',complete:true,id:ref,password:'new-fixture-password-452'});const renewed=await call('auth/verify',{code:inbox.get('guest@example.test')},200,pending(complete));assert.equal(renewed.d.stage,'enroll');await call('account/profile',undefined,401,user.cookie);assert.equal((await db.prepare('SELECT count(*) n FROM auth_passkeys').first()).n,0);assert.equal((await db.prepare('SELECT count(*) n FROM recovery_codes WHERE kind=\'customer\'').first()).n,0);await call('auth/mfa',{code:totp(renewed.d.secret)},200,pending(renewed));
 await call('platform/logout',{},200,owner.cookie,true);await call('platform/overview',undefined,401,owner.cookie,true);
 console.log(`PASS: ${checks} access-hardening HTTP checks, real P-256 WebAuthn signature verification with synthetic authenticator, isolated platform plane, MFA, assisted recovery, and audit; provider delivery simulated.`);
}finally{await Promise.all([mf.dispose(),cp.dispose()])}
