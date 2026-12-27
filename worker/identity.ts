/// <reference types="@cloudflare/workers-types" />
const enc=new TextEncoder();
const hex=(b:ArrayBuffer|Uint8Array)=>Array.from(new Uint8Array(b),v=>v.toString(16).padStart(2,'0')).join('');
export type SessionKind='customer'|'staff';
type Actor=Record<string,any>;
export type SessionContext={actor:Actor; tokenHash:string; sessionId:string; kind:SessionKind};
export const sessionLifetime=(kind:SessionKind)=>kind==='staff'?28800:2592000;
// Absolute expiry never changes. Inactivity is enforced server-side for every protected request.
export const idleLifetime=(kind:SessionKind)=>kind==='staff'?30*60*1000:24*60*60*1000;
export async function hashToken(s:string){return hex(await crypto.subtle.digest('SHA-256',enc.encode(s)))}
export async function ownerTokenHash(secret:string,value:string){const k=await crypto.subtle.importKey('raw',enc.encode(secret),{name:'HMAC',hash:'SHA-256'},false,['sign']);return hex(await crypto.subtle.sign('HMAC',k,enc.encode(value)))}
export function username(value:unknown){return typeof value==='string'&&/^[a-zA-Z0-9_.-]{3,48}$/.test(value.trim())?value.trim().toLowerCase():null}
export function strongPassword(value:unknown):value is string{return typeof value==='string'&&value.length>=12&&value.length<=128}
async function derive(password:string,salt:Uint8Array){const k=await crypto.subtle.importKey('raw',enc.encode(password),'PBKDF2',false,['deriveBits']);return hex(await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:salt as BufferSource,iterations:100000},k,256))}
export async function passwordHash(password:string){const salt=crypto.getRandomValues(new Uint8Array(16));return hex(salt)+':'+await derive(password,salt)}
export async function checkPassword(password:unknown,stored:string){if(typeof password!=='string'||password.length>128||!/^([a-f0-9]{32}):([a-f0-9]{64})$/.test(stored))return false;const [salt,hash]=stored.split(':');const got=await derive(password,Uint8Array.from(salt.match(/../g)!.map(v=>parseInt(v,16))));let mismatch=got.length^hash.length;for(let i=0;i<got.length;i++)mismatch|=got.charCodeAt(i)^hash.charCodeAt(i);return mismatch===0}
export function cookie(req:Request,name:string){return req.headers.get('cookie')?.split(';').map(s=>s.trim()).find(s=>s.startsWith(name+'='))?.slice(name.length+1)||''}
export function cookieHeader(kind:SessionKind,value:string,age:number){return kind+'_session='+value+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+age}
export function ownerCookieHeader(value:string,age:number){return 'restaurant_session='+value+'; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age='+age}
export function deviceLabel(req:Request){
 const ua=(req.headers.get('user-agent')||'').slice(0,512);
 const browser=/Edg\//i.test(ua)?'Edge':/OPR\//i.test(ua)?'Opera':/Firefox\//i.test(ua)?'Firefox':/Chrome\//i.test(ua)?'Chrome':/Safari\//i.test(ua)?'Safari':'Browser';
 const platform=/iPhone|iPad|iPod/i.test(ua)?'iOS':/Android/i.test(ua)?'Android':/Windows/i.test(ua)?'Windows':/Mac OS|Macintosh/i.test(ua)?'macOS':/Linux/i.test(ua)?'Linux':'unknown platform';
 return ua?browser+' · '+platform:'Unknown device';
}
async function insertSession(db:D1Database,kind:SessionKind,subject:string,hash:string,req:Request){
 const now=Date.now(),age=sessionLifetime(kind),id=hex(crypto.getRandomValues(new Uint8Array(16)));
 if(!await db.prepare('SELECT 1 FROM tenant_memberships WHERE kind=? AND subject=? AND active=1').bind(kind,subject).first())throw Error('inactive tenant membership');
 await db.prepare('INSERT INTO auth_sessions(token_hash,subject,kind,expires_at,mfa_verified,session_id,created_at,last_seen_at,device) VALUES(?,?,?,?,1,?,?,?,?)').bind(hash,subject,kind,now+age*1000,id,now,now,deviceLabel(req)).run();
 return age;
}
export async function createSession(db:D1Database,kind:SessionKind,subject:string,req:Request){const value=hex(crypto.getRandomValues(new Uint8Array(32))),age=await insertSession(db,kind,subject,await hashToken(value),req);return cookieHeader(kind,value,age)}
export async function createOwnerSession(db:D1Database,secret:string,req:Request){const value=crypto.randomUUID()+'-'+crypto.randomUUID(),age=await insertSession(db,'staff','owner',await ownerTokenHash(secret,value),req);return ownerCookieHeader(value,age)}
async function touch(db:D1Database,tokenHash:string,kind:SessionKind,seen:number,now:number){
 if(now-seen>=60000)await db.prepare('UPDATE auth_sessions SET last_seen_at=? WHERE token_hash=? AND kind=? AND expires_at>? AND last_seen_at>? AND last_seen_at<?').bind(now,tokenHash,kind,now,now-idleLifetime(kind),now).run();
}
export async function currentSession(db:D1Database,req:Request,kind:SessionKind,secret?:string):Promise<SessionContext|null>{
 const now=Date.now(),idle=now-idleLifetime(kind),value=cookie(req,kind+'_session');
 if(/^[a-f0-9]{64}$/.test(value)){
  const tokenHash=await hashToken(value),table=kind==='staff'?'staff_accounts':'customer_accounts';
  const r=await db.prepare('SELECT a.id,a.username,a.name'+(kind==='staff'?',a.role,a.branch_id':'')+',s.session_id,s.last_seen_at FROM auth_sessions s JOIN '+table+' a ON a.id=s.subject JOIN tenant_memberships m ON m.scope=1 AND m.kind=s.kind AND m.subject=s.subject AND m.active=1 WHERE s.token_hash=? AND s.kind=? AND s.expires_at>? AND s.last_seen_at>? AND s.mfa_verified=1 AND s.session_id IS NOT NULL'+(kind==='staff'?' AND a.active=1 AND m.role=a.role AND m.branch_id IS a.branch_id':' AND m.role=\'customer\'')).bind(tokenHash,kind,now,idle).first<Actor>();
  if(r){const {session_id,last_seen_at,...actor}=r;await touch(db,tokenHash,kind,last_seen_at,now);return {actor,tokenHash,sessionId:session_id,kind}}
 }
 if(kind==='staff'&&secret&&secret.length>=32){
  const token=cookie(req,'restaurant_session');
  if(/^[a-f0-9-]{73}$/.test(token)){
   const tokenHash=await ownerTokenHash(secret,token),r=await db.prepare("SELECT session_id,last_seen_at FROM auth_sessions WHERE kind='staff' AND subject='owner' AND token_hash=? AND expires_at>? AND last_seen_at>? AND mfa_verified=1 AND session_id IS NOT NULL AND EXISTS(SELECT 1 FROM tenant_memberships m WHERE m.scope=1 AND m.kind='staff' AND m.subject='owner' AND m.role='owner' AND m.active=1)").bind(tokenHash,now,idle).first<Actor>();
   if(r){await touch(db,tokenHash,kind,r.last_seen_at,now);return {actor:{id:'owner',username:'owner',name:'Owner',role:'owner',branch_id:null},tokenHash,sessionId:r.session_id,kind}}
  }
 }
 return null;
}
export async function session(db:D1Database,req:Request,kind:SessionKind){return (await currentSession(db,req,kind))?.actor||null}
export async function securityEvent(db:D1Database,kind:SessionKind,subject:string,event:string,req:Request){
 await db.prepare('INSERT INTO auth_security_events(kind,subject,event,device,created_at) VALUES(?,?,?,?,?)').bind(kind,subject,event,deviceLabel(req),Date.now()).run();
}
export async function deleteSession(db:D1Database,req:Request,kind:SessionKind){
 const current=await currentSession(db,req,kind);
 if(current){await db.prepare('DELETE FROM auth_sessions WHERE token_hash=? AND kind=?').bind(current.tokenHash,kind).run();await securityEvent(db,kind,current.actor.id,'sign_out',req)}
 return cookieHeader(kind,'',0)
}
export async function deleteOwnerSession(db:D1Database,req:Request,secret?:string){
 const value=cookie(req,'restaurant_session');if(secret&&secret.length>=32&&/^[a-f0-9-]{73}$/.test(value)){
  const r=await db.prepare("DELETE FROM auth_sessions WHERE kind='staff' AND subject='owner' AND token_hash=?").bind(await ownerTokenHash(secret,value)).run();
  if(r.meta.changes)await securityEvent(db,'staff','owner','sign_out',req)
 }
 return ownerCookieHeader('',0);
}
