/// <reference types="@cloudflare/workers-types" />
// Independent, staging-only scheduled worker. No public management endpoint.
export interface OperationsEnv {
  DB:D1Database;
  BACKUPS:R2Bucket;
  STAGING_ORIGIN:string;
  STAGING_BACKUP_KEY?:string;
  RESEND_API_KEY?:string;
  OPS_ALERT_RECIPIENT?:string;
}
const enc=new TextEncoder(),dec=new TextDecoder();
const tableNames=['audit_events','auth_access_events','auth_challenges','auth_identities','auth_passkeys','auth_recovery_requests','auth_security_events','auth_sessions','auth_webauthn_challenges','branches','customer_accounts','customers','d1_migrations','dining_tables','inquiries','loyalty_ledger','menu_items','order_events','order_items','orders','payments','platform_access_events','platform_registry_checks','promotions','rate_limits','receipts','recovery_codes','reservations','restaurant_tenant','reviews','settings','staff_accounts','staff_invitations','tenant_memberships'];
const maxRows=1000,maxBytes=2*1024*1024;
const identifier=(name:string)=>'"'+name.replaceAll('"','""')+'"';
const sqlValue=(v:unknown):string=>{
  if(v===null)return 'NULL';
  if(typeof v==='number'&&Number.isSafeInteger(v))return String(v);
  if(typeof v==='string')return v.includes('\0')?"CAST(X'"+Array.from(enc.encode(v),b=>b.toString(16).padStart(2,'0')).join('')+"' AS TEXT)":"'"+v.replaceAll("'","''")+"'";
  if(Array.isArray(v)&&v.every(b=>Number.isInteger(b)&&b>=0&&b<=255))return "X'"+v.map(b=>b.toString(16).padStart(2,'0')).join('')+"'";
  throw Error('unsupported snapshot value');
};
export const validatedOrigin=(e:OperationsEnv)=>{
  if(!/^https:\/\/restaurant-platform-staging\.[a-z0-9-]+\.workers\.dev$/.test(e.STAGING_ORIGIN))throw Error('invalid staging origin');
  return e.STAGING_ORIGIN;
};
const key=async(e:OperationsEnv)=>{
  const s=e.STAGING_BACKUP_KEY||'';
  if(!/^[A-Za-z0-9+/]{43}=$/.test(s))throw Error('backup encryption key not configured');
  const bytes=Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  if(bytes.length!==32||btoa(String.fromCharCode(...bytes))!==s)throw Error('invalid backup encryption key');
  return crypto.subtle.importKey('raw',bytes,'AES-GCM',false,['encrypt','decrypt']);
};
type Schema={type:string;name:string;tbl_name:string;sql:string};
async function snapshot(e:OperationsEnv){
  // A single D1 batch captures schema + all data in one transaction. Never silently truncate.
  const queries=[e.DB.prepare("SELECT type,name,tbl_name,sql FROM sqlite_schema WHERE sql IS NOT NULL AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '\\_cf\\_%' ESCAPE '\\' ORDER BY type,name"),
    ...tableNames.map(t=>e.DB.prepare('SELECT * FROM '+identifier(t)+' LIMIT '+(maxRows+1))),
    e.DB.prepare('SELECT name,seq FROM sqlite_sequence')];
  const result=await e.DB.batch<Record<string,unknown>>(queries);
  const schema=result[0].results as unknown as Schema[];
  const names=schema.filter(x=>x.type==='table').map(x=>x.name).sort();
  if(JSON.stringify(names)!==JSON.stringify(tableNames))throw Error('snapshot schema mismatch');
  if(schema.some(x=>!tableNames.includes(x.tbl_name)||!['table','index','trigger','view'].includes(x.type)))throw Error('snapshot schema unsupported');
  const lines=['PRAGMA foreign_keys=OFF;','BEGIN TRANSACTION;'];
  for(const s of schema.filter(x=>x.type==='table'))lines.push(s.sql+';');
  for(const [i,t] of tableNames.entries()){
    const rows=result[i+1].results;
    if(rows.length>maxRows)throw Error('snapshot row limit exceeded');
    for(const row of rows){const cols=Object.keys(row);lines.push('INSERT INTO '+identifier(t)+' ('+cols.map(identifier).join(',')+') VALUES ('+cols.map(c=>sqlValue(row[c])).join(',')+');')}
  }
  lines.push('DELETE FROM sqlite_sequence;');
  for(const row of result[result.length-1].results)lines.push('INSERT INTO sqlite_sequence(name,seq) VALUES ('+sqlValue(row.name)+','+sqlValue(row.seq)+');');
  // Triggers must be installed after data to avoid duplicating audit/loyalty/order events.
  for(const s of schema.filter(x=>x.type!=='table'))lines.push(s.sql+';');
  lines.push('COMMIT;','PRAGMA foreign_keys=ON;','');
  const bytes=enc.encode(lines.join('\n'));if(bytes.length>maxBytes)throw Error('snapshot size limit exceeded');
  return bytes;
}
export async function backup(e:OperationsEnv,time:number){
  validatedOrigin(e);const k=await key(e),plain=await snapshot(e),iv=crypto.getRandomValues(new Uint8Array(12));
  const cipher=new Uint8Array(await crypto.subtle.encrypt({name:'AES-GCM',iv},k,plain));
  // Same ETB1 envelope as the existing authenticated local decrypt utility.
  const envelope=new Uint8Array(16+cipher.length);envelope.set(enc.encode('ETB1'));envelope.set(iv,4);envelope.set(cipher.slice(-16),16);envelope.set(cipher.slice(0,-16),32);
  const name='ops-snapshots/'+new Date(time).toISOString().replace(/[:.]/g,'-')+'-'+crypto.randomUUID()+'.enc';
  await e.BACKUPS.put(name,envelope,{httpMetadata:{contentType:'application/octet-stream'}});
  const got=await e.BACKUPS.get(name);if(!got)throw Error('snapshot readback missing');
  const bytes=new Uint8Array(await got.arrayBuffer());
  if(bytes.length!==envelope.length||dec.decode(bytes.slice(0,4))!=='ETB1')throw Error('snapshot invalid format');
  const payload=new Uint8Array(bytes.length-16);payload.set(bytes.slice(32));payload.set(bytes.slice(16,32),bytes.length-32);
  const recovered=new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(4,16)},k,payload));
  if(recovered.length!==plain.length||!recovered.every((x,i)=>x===plain[i]))throw Error('snapshot readback mismatch');
  console.log(JSON.stringify({event:'staging_backup_verified',bytes:envelope.length}));
}
type Status={state:'healthy'|'unhealthy';notified:boolean;attempts:number;observed_at?:string;reason?:string;http_status?:number|null};
const statusKey='ops-state/readiness.json';
async function alert(e:OperationsEnv,state:Status['state'],time:number){
  const to=e.OPS_ALERT_RECIPIENT;
  if(!e.RESEND_API_KEY||!to||!/^\S+@\S+\.\S+$/.test(to))return false;
  const r=await fetch('https://api.resend.com/emails',{method:'POST',headers:{authorization:'Bearer '+e.RESEND_API_KEY,'content-type':'application/json','idempotency-key':'staging-readiness-'+state+'-'+Math.floor(time/300000)},body:JSON.stringify({from:'onboarding@resend.dev',to:[to],subject:'Restaurant staging readiness: '+state,text:'The isolated staging readiness monitor reports '+state+'. Inspect the staging Worker logs and health endpoint.'}),signal:AbortSignal.timeout(10000)});
  return r.ok;
}
export async function monitor(e:OperationsEnv,time:number){
  const origin=validatedOrigin(e);
  let state:Status['state']='unhealthy';
  const start=Date.now();
  let reason='fetch_failed',http_status:number|null=null;
  try{
    const r=await fetch(origin+'/api/readyz',{signal:AbortSignal.timeout(10000),redirect:'error',cache:'no-store'});
    http_status=r.status;
    reason=r.ok?'invalid_readiness_response':'http_failure';
    if(r.ok){
      const body=await r.json() as {ok?:boolean;environment?:string;release?:string};
      if(body.ok===true&&body.environment==='staging'&&/^[a-f0-9]{40}$/.test(body.release||'')){state='healthy';reason='ok'}
    }
  }catch{}
  console.log(JSON.stringify({event:'staging_readiness_probe',state,reason,http_status,duration_ms:Date.now()-start}));
  const previous=await e.BACKUPS.get(statusKey);
  const old=previous?await previous.json<Status>():null;
  const observation={state,observed_at:new Date(time).toISOString(),reason,http_status};
  if(old?.state===state&&(old.notified||old.attempts>=3)){
    // Refresh the heartbeat without repeating a notification.
    await e.BACKUPS.put(statusKey,JSON.stringify({...old,...observation}));
    return;
  }
  // No email for the first healthy sample; retry a failed incident/recovery send on the next probe.
  let notified=!old&&state==='healthy';
  if(!notified){try{notified=await alert(e,state,time)}catch{notified=false}}
  await e.BACKUPS.put(statusKey,JSON.stringify({...observation,notified,attempts:old?.state===state?(old.attempts||0)+1:1}));
  if(!notified)console.warn(JSON.stringify({event:'staging_readiness_notification_pending',state}));
}
export default {
  async fetch(){return new Response('Not found',{status:404,headers:{'cache-control':'no-store'}})},
  async scheduled(event:ScheduledController,e:OperationsEnv,ctx:ExecutionContext){
    const task=event.cron==='*/5 * * * *'?monitor(e,event.scheduledTime):event.cron==='0 2 * * *'?backup(e,event.scheduledTime):Promise.reject(Error('unexpected schedule'));
    ctx.waitUntil(task.catch(()=>{console.error(JSON.stringify({event:'staging_operations_failed',task:event.cron==='0 2 * * *'?'backup':'monitor'}));throw Error('staging operations failed')}));
  }
};
