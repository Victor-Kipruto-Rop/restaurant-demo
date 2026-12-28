/// <reference types="@cloudflare/workers-types" />
// Tenant routing is based ONLY on a configured canonical origin and a verified
// database identity. A request never supplies a binding name or tenant ID.
export const DEFAULT_TENANT = 'ember-table';
export type TenantIdentity = {tenant_id:string;display_name:string;active:number;scope_kind:string};
type TenantEntry = {id:string;origin:string;binding:string};
export type TenantEnvironment = {DB:D1Database;PUBLIC_ORIGIN?:string;APP_ENV?:string;TENANT_REGISTRY?:string;[key:string]:unknown};
export class TenantError extends Error {
  constructor(public status:number, message:string){super(message)}
}
const idPattern=/^[a-z][a-z0-9-]{1,47}$/;
const bindingPattern=/^TENANT_[A-Z][A-Z0-9_]{1,40}_DB$/;
const credentialKeys=[
  'AUTH_KEY_ID','AUTH_KEY_CURRENT','AUTH_PREVIOUS_KEY_ID','AUTH_PREVIOUS_KEY','AUTH_PASSKEY_ENABLED',
  'SESSION_SECRET','ADMIN_PASSWORD','MANAGER_BOOTSTRAP_EMAIL',
  'GOOGLE_CLIENT_ID','GOOGLE_CLIENT_SECRET','RESEND_API_KEY','RECEIPT_FROM_EMAIL',
  'AUTH_EMAIL_FROM','AUTH_EMAIL_TEST_RECIPIENT','AUTH_EMAIL_TEST_RECIPIENTS','AUTH_EMAIL_ENABLED','AUTH_SMS_ENABLED',
  'AUTH_GOOGLE_ENABLED','AT_API_KEY','AT_USERNAME','AT_SENDER','AT_SANDBOX',
  'PAYHERO_TOKEN','PAYHERO_CHANNEL_ID','PAYMENTS_ENABLED','PAYSTACK_SECRET',
  'CARD_PAYMENTS_ENABLED','RECEIPT_DELIVERY_ENABLED','WA_ACCESS_TOKEN',
  'WA_PHONE_ID','WA_TEMPLATE','WA_TEMPLATE_LANGUAGE','WA_GRAPH_VERSION'
] as const;
function origin(value:unknown):string{
  if(typeof value!=='string')throw new TenantError(503,'Tenant configuration unavailable');
  let u:URL;try{u=new URL(value)}catch{throw new TenantError(503,'Tenant configuration unavailable')}
  if(u.protocol!=='https:'||u.origin!==value||u.username||u.password)throw new TenantError(503,'Tenant configuration unavailable');
  return u.origin;
}
function primary(env:TenantEnvironment):string{
  const id=env.PRIMARY_TENANT_ID||DEFAULT_TENANT,plane=env.APP_PLANE||'restaurant';
  if(typeof id!=='string'||!idPattern.test(id)||!['restaurant','platform'].includes(String(plane))||(id==='platform-control')!==(plane==='platform')||(plane==='platform'&&env.TENANT_REGISTRY))throw new TenantError(503,'Tenant configuration unavailable');
  return id;
}
export function tenantEntries(env:TenantEnvironment):TenantEntry[]{
  const root=primary(env);if(!env.TENANT_REGISTRY)return [];
  let raw:unknown;try{raw=JSON.parse(env.TENANT_REGISTRY)}catch{throw new TenantError(503,'Tenant configuration unavailable')}
  if(!Array.isArray(raw)||raw.length>20)throw new TenantError(503,'Tenant configuration unavailable');
  if(raw.length===0)return [];
  if(!env.PUBLIC_ORIGIN)throw new TenantError(503,'Tenant configuration unavailable');
  const canonical=origin(env.PUBLIC_ORIGIN);
  const ids=new Set([root,'platform-control']),origins=new Set([canonical]),bindings=new Set(['DB']);
  return raw.map(v=>{
    if(!v||typeof v!=='object'||Array.isArray(v)||Object.keys(v).sort().join(',')!=='binding,id,origin'||!idPattern.test(v.id)||!bindingPattern.test(v.binding))throw new TenantError(503,'Tenant configuration unavailable');
    const o=origin(v.origin);
    if(ids.has(v.id)||origins.has(o)||bindings.has(v.binding))throw new TenantError(503,'Tenant configuration unavailable');
    ids.add(v.id);origins.add(o);bindings.add(v.binding);return {id:v.id,origin:o,binding:v.binding};
  });
}
async function identity(db:D1Database,expected:string):Promise<TenantIdentity>{
  if(!db||typeof db.prepare!=='function')throw new TenantError(503,'Tenant database unavailable');
  let row:TenantIdentity|null;
  try{row=await db.prepare('SELECT tenant_id,display_name,active,scope_kind FROM restaurant_tenant WHERE scope=1').first<TenantIdentity>()}
  catch{throw new TenantError(503,'Tenant database unavailable')}
  if(!row||row.tenant_id!==expected||row.active!==1||row.scope_kind!==(expected==='platform-control'?'platform':'restaurant'))throw new TenantError(503,'Tenant database unavailable');
  return row;
}
function scopedEnv<T extends TenantEnvironment>(env:T,entry?:TenantEntry):T{
  // Project only this tenant's resources/credentials. Neither application
  // handlers nor a future export job receive the registry or other tenants'
  // bindings, even when the request selected the default restaurant.
  const prefix=entry?entry.binding.slice(0,-3)+'_':'';
  const scoped:Record<string,unknown>={
    DB:entry?env[entry.binding]:env.DB,
    MEDIA:env[prefix+'MEDIA'],ASSETS:env.ASSETS,
    APP_ENV:env.APP_ENV,RELEASE_SHA:env.RELEASE_SHA,
    PUBLIC_ORIGIN:entry?entry.origin:env.PUBLIC_ORIGIN,
    TENANT_EXPECTED_ID:entry?entry.id:primary(env),
    APP_PLANE:entry?'restaurant':env.APP_PLANE||'restaurant',
    PLATFORM_ALLOWED_TENANTS:!entry&&env.APP_PLANE==='platform'?env.PLATFORM_ALLOWED_TENANTS:undefined,
    PLATFORM_HEALTH_EMBER:!entry&&env.APP_PLANE==='platform'?env.PLATFORM_HEALTH_EMBER:undefined,
    PLATFORM_HEALTH_HARVEST:!entry&&env.APP_PLANE==='platform'?env.PLATFORM_HEALTH_HARVEST:undefined
  };
  for(const key of credentialKeys)scoped[key]=env[prefix+key];
  return scoped as T;
}
export function selectTenant<T extends TenantEnvironment>(env:T,request:Request):{env:T;id:string}{
  const entries=tenantEntries(env),requested=new URL(request.url).origin;
  // Explicit canonical HTTPS origin is mandatory outside local development/test.
  const local=env.APP_ENV==='development'||!env.APP_ENV||env.APP_ENV==='test';
  let canonical:string|undefined;
  if(env.PUBLIC_ORIGIN)canonical=origin(env.PUBLIC_ORIGIN);
  else if(!local)throw new TenantError(503,'Tenant configuration unavailable');
  if(!canonical||requested===canonical)return {env:scopedEnv(env),id:primary(env)};
  const entry=entries.find(e=>e.origin===requested);
  if(!entry)throw new TenantError(404,'Restaurant not found');
  const scoped=scopedEnv(env,entry);
  return {env:scoped,id:entry.id};
}
export async function resolveTenant<T extends TenantEnvironment>(env:T,request:Request):Promise<{env:T;tenant:TenantIdentity}>{
  const selected=selectTenant(env,request),tenant=await identity(selected.env.DB,selected.id);
  return {env:{...selected.env,TENANT_ID:tenant.tenant_id,TENANT_DISPLAY_NAME:tenant.display_name},tenant};
}
export async function scheduledTenants<T extends TenantEnvironment>(env:T):Promise<T[]>{
  const entries=tenantEntries(env);
  const candidates=[{env:scopedEnv(env),id:primary(env)},...entries.map(entry=>({env:scopedEnv(env,entry),id:entry.id}))];
  const settled=await Promise.allSettled(candidates.map(async c=>{await identity(c.env.DB,c.id);return c.env}));
  if(settled.some(r=>r.status==='rejected'))console.error(JSON.stringify({event:'scheduled_tenant_unavailable'}));
  return settled.flatMap(r=>r.status==='fulfilled'?[r.value]:[]);
}
