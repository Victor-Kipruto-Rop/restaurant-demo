/// <reference types="@cloudflare/workers-types" />
import {validMFAKeyConfiguration,type MFAKeyBindings} from './mfa-keys';
export interface InfrastructureEnv extends MFAKeyBindings {
 DB:D1Database;MEDIA?:R2Bucket;APP_ENV?:string;RELEASE_SHA?:string;PUBLIC_ORIGIN?:string;TENANT_EXPECTED_ID?:string;APP_PLANE?:string;
 SESSION_SECRET?:string;ADMIN_PASSWORD?:string;MANAGER_BOOTSTRAP_EMAIL?:string;
 PAYMENTS_ENABLED?:string;CARD_PAYMENTS_ENABLED?:string;RECEIPT_DELIVERY_ENABLED?:string;
}
const json=(value:unknown,status=200)=>new Response(JSON.stringify(value),{status,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store','x-content-type-options':'nosniff'}});
const timeout=async<T>(p:Promise<T>,ms=2500)=>{let timer:ReturnType<typeof setTimeout>|undefined;try{return await Promise.race([p,new Promise<never>((_,reject)=>{timer=setTimeout(()=>reject(Error('probe timeout')),ms)})])}finally{clearTimeout(timer)}};
const check=async(fn:()=>Promise<unknown>)=>{try{await timeout(fn());return 'ok'}catch{return 'unavailable'}};
export async function infrastructureHealth(env:InfrastructureEnv,ready:boolean){
 const environment=env.APP_ENV||'test',release=/^[a-f0-9]{40}$/i.test(env.RELEASE_SHA||'')?env.RELEASE_SHA:'local';
 if(!ready)return json({ok:true,environment,release});
 const [database,media]=await Promise.all([
   check(async()=>{const tenant=await env.DB.prepare('SELECT tenant_id,active,scope_kind FROM restaurant_tenant WHERE scope=1').first<{tenant_id:string;active:number;scope_kind:string}>();if(!tenant||tenant.tenant_id!==(env.TENANT_EXPECTED_ID||'ember-table')||tenant.active!==1||tenant.scope_kind!==(env.APP_PLANE||'restaurant'))throw Error('tenant identity mismatch');await env.DB.prepare('SELECT id,catalog_revision FROM menu_items LIMIT 1').first();await env.DB.prepare('SELECT mfa_verified,session_id,last_seen_at FROM auth_sessions LIMIT 1').first();await env.DB.prepare('SELECT qr_token FROM dining_tables LIMIT 1').first();const migrations=await env.DB.prepare("SELECT COUNT(*) AS applied FROM d1_migrations WHERE name IN ('0001_platform.sql','0002_accounts_loyalty.sql','0003_table_management.sql','0004_payment_attempts.sql','0005_dining_service.sql','0006_receipt_recovery.sql','0007_verified_auth.sql','0008_expanded_menu.sql','0009_auth_session_security.sql','0010_tenant_boundaries.sql','0011_access_hardening.sql','0012_catalog_management.sql')").first<{applied:number}>();if(migrations?.applied!==12)throw Error('schema not current')}),
   check(async()=>{if(env.APP_PLANE==='platform')return;if(!env.MEDIA)throw Error('missing storage');await env.MEDIA.head('__infra/readiness')})
 ]);
 // Do not expose secret material, database IDs, error text, customer data, or bucket names.
 const configuration=validMFAKeyConfiguration(env)&&(environment==='staging'?(
   (env.TENANT_EXPECTED_ID&&env.TENANT_EXPECTED_ID!=='ember-table'?/^https:\/\/[^/]+$/.test(env.PUBLIC_ORIGIN||''):/^https:\/\/restaurant-platform-staging\.[a-z0-9-]+\.workers\.dev$/.test(env.PUBLIC_ORIGIN||''))&&
   (env.SESSION_SECRET||'').length>=32&&(env.ADMIN_PASSWORD||'').length>=16&&
   /^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(env.MANAGER_BOOTSTRAP_EMAIL||'')&&release!=='local'&&
   env.PAYMENTS_ENABLED==='false'&&env.CARD_PAYMENTS_ENABLED==='false'&&env.RECEIPT_DELIVERY_ENABLED==='false'
 ):'development'===environment||'test'===environment);
 const ok=database==='ok'&&media==='ok'&&configuration;
 return json({ok,environment,release,checks:{database,media,configuration:configuration?'ok':'unavailable'}},ok?200:503)
}
const safeGroups=new Set(['health','livez','readyz','catalog','auth','admin','account','orders','table','receipts','reservations','inquiries','payhero','paystack','tenant','platform','media']);
export const routeGroup=(url:string)=>{const p=new URL(url).pathname.split('/');return p[1]==='api'?(safeGroups.has(p[2])?p[2]:'other-api'):'asset'};
export function requestLog(env:InfrastructureEnv,req:Request,r:Response,started:number){
 if(!env.APP_ENV)return;
 const event={event:'request',environment:env.APP_ENV,route:routeGroup(req.url),method:['GET','POST','HEAD','OPTIONS'].includes(req.method)?req.method:'OTHER',status:r.status,duration_ms:Date.now()-started};
 if(r.status>=500)console.error(JSON.stringify(event));else console.log(JSON.stringify(event));
}
