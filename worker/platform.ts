/// <reference types="@cloudflare/workers-types" />
import {currentSession,ownerCookieHeader} from './identity';
interface PlatformEnv {DB:D1Database;SESSION_SECRET?:string;PLATFORM_ALLOWED_TENANTS?:string;PUBLIC_ORIGIN?:string;APP_ENV?:string;PLATFORM_HEALTH_EMBER?:Fetcher;PLATFORM_HEALTH_HARVEST?:Fetcher}
type HealthBinding="PLATFORM_HEALTH_EMBER"|"PLATFORM_HEALTH_HARVEST";
type RegisteredTenant={id:string;origin:string;binding?:HealthBinding};
const reply=(body:unknown,status=200)=>new Response(JSON.stringify(body),{status,headers:{'content-type':'application/json','cache-control':'no-store','x-content-type-options':'nosniff'}});
function registry(e:PlatformEnv):RegisteredTenant[]{
 const data=JSON.parse(e.PLATFORM_ALLOWED_TENANTS||'[]');
 if(!Array.isArray(data)||data.length>20)throw Error('Invalid registry');
 const ids=new Set<string>(),origins=new Set<string>(),bindings=new Set<string>();
 return data.map(x=>{if(!x||!['id,origin','binding,id,origin'].includes(Object.keys(x).sort().join(','))||typeof x.id!=='string'||!/^[a-z][a-z0-9-]{1,47}$/.test(x.id)||x.id==='platform-control'||ids.has(x.id)||typeof x.origin!=='string'||origins.has(x.origin))throw Error('Invalid registry');
 const url=new URL(x.origin);if(url.protocol!=='https:'||url.origin!==x.origin||url.username||url.password||url.origin===e.PUBLIC_ORIGIN||!url.hostname.endsWith('.workers.dev'))throw Error('Invalid staging registry');
 const expected=x.id==='ember-table'?'PLATFORM_HEALTH_EMBER':x.id==='harvest-table'?'PLATFORM_HEALTH_HARVEST':undefined;
 if(x.binding!==undefined&&(x.binding!==expected||bindings.has(x.binding)))throw Error('Invalid health binding');
 if(e.APP_ENV==='staging'&&(!x.binding||!expected||!e[expected]))throw Error('Missing staging health binding');
 if(x.binding)bindings.add(x.binding);ids.add(x.id);origins.add(x.origin);return {id:x.id,origin:x.origin,binding:x.binding}})
}
export async function platformRoute(req:Request,e:PlatformEnv){
 const path=new URL(req.url).pathname;
 if(!['/api/platform/overview','/api/platform/verify','/api/platform/logout'].includes(path))return reply({error:'Not found'},404);
 const ctx=await currentSession(e.DB,req,'staff',e.SESSION_SECRET);
 if(!ctx||ctx.actor.id!=='owner'||ctx.actor.role!=='owner')return reply({error:'Platform administrator sign-in required'},401);
 const audit=(action:string,id:string|null=null)=>e.DB.prepare('INSERT INTO platform_access_events(id,action,tenant_id,created_at) VALUES(?,?,?,?)').bind(crypto.randomUUID(),action,id,Date.now());
 if(path==='/api/platform/logout'){
  if(req.method!=='POST'||req.headers.get('origin')!==new URL(req.url).origin)return reply({error:'Same-origin POST required'},403);
  await e.DB.prepare('DELETE FROM auth_sessions WHERE session_id=?').bind(ctx.sessionId).run();
  const r=reply({ok:true});r.headers.append('set-cookie',ownerCookieHeader('',0));return r;
 }
 const allowed=registry(e);
 if(path==='/api/platform/overview'&&req.method==='GET'){
  await audit('overview').run();
  const recent=(await e.DB.prepare('SELECT tenant_id,status,checked_at FROM platform_registry_checks').all()).results;
  const events=(await e.DB.prepare('SELECT action,tenant_id,created_at FROM platform_access_events ORDER BY created_at DESC LIMIT 30').all()).results;
  return reply({tenants:allowed.map(t=>({id:t.id,origin:t.origin,verification:recent.find(r=>r.tenant_id===t.id)||null})),events});
 }
 if(path!=='/api/platform/verify'||req.method!=='POST')return reply({error:'Method not allowed'},405);
 if(req.headers.get('origin')!==new URL(req.url).origin)return reply({error:'Same-origin required'},403);
 const raw=await req.text();if(raw.length>500)return reply({error:'Request too large'},413);
 let b:any;try{b=JSON.parse(raw)}catch{return reply({error:'Invalid JSON'},400)}
 const target=allowed.find(t=>t.id===b?.id);if(!target)return reply({error:'Unknown restaurant'},404);
 const existing=await e.DB.prepare('SELECT checked_at FROM platform_registry_checks WHERE tenant_id=?').bind(target.id).first<{checked_at:number}>();
 if(existing&&Date.now()-existing.checked_at<30000)return reply({error:'Wait before verifying again'},429);
 let status='unavailable';
 try{
 const service=target.binding?e[target.binding]:undefined;
 // Requests are constructed here, not forwarded from the caller: no cookies,
 // tokens, request payload, arbitrary endpoints or user-selected destinations.
 const probe=(path:'/api/tenant'|'/api/readyz')=>{
   const request=new Request(target.origin+path,{method:'GET',redirect:'error',signal:AbortSignal.timeout(4000)});
   if(service)return service.fetch(request);
   if(e.APP_ENV==='staging')throw Error('Staging binding unavailable');
   return fetch(request);
 };
 const [i,h]=await Promise.all([probe('/api/tenant'),probe('/api/readyz')]);
 const identity=await i.json() as {id?:string;plane?:string},health=await h.json() as {ok?:boolean};if(i.ok&&h.ok&&identity.id===target.id&&!identity.plane&&health.ok===true)status='ready'}catch{}
 await e.DB.batch([e.DB.prepare('INSERT INTO platform_registry_checks(tenant_id,checked_at,status) VALUES(?,?,?) ON CONFLICT(tenant_id) DO UPDATE SET checked_at=excluded.checked_at,status=excluded.status').bind(target.id,Date.now(),status),audit('verify',target.id)]);
 return reply({id:target.id,status});
}
