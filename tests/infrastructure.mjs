import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
import {createStagingConfig,validateScopedStaging,verifiedStaging} from '../scripts/check-deploy.mjs';
import {nativeEnvironment} from '../scripts/ci-cloudflare.mjs';
const native={WORKERS_CI:'1',WORKERS_CI_BRANCH:'feature/restaurant-platform',WORKERS_CI_COMMIT_SHA:'a'.repeat(40),WORKERS_CI_BUILD_UUID:'test-build-001'};
assert.equal(nativeEnvironment(native,native.WORKERS_CI_COMMIT_SHA).STAGING_D1_ID,verifiedStaging.STAGING_D1_ID);
for(const bad of [{WORKERS_CI:'0'},{WORKERS_CI_BRANCH:'main'},{WORKERS_CI_COMMIT_SHA:'b'.repeat(40)},{STAGING_D1_ID:'unverified'},{WORKERS_CI_BUILD_UUID:''}])assert.throws(()=>nativeEnvironment({...native,...bad},native.WORKERS_CI_COMMIT_SHA));
const valid={STAGING_D1_ID:'e1234567-89ab-4cde-8123-456789abcdef',STAGING_ORIGIN:'https://restaurant-platform-staging.example.workers.dev',RELEASE_SHA:'a'.repeat(40)};
const c=createStagingConfig(valid);
assert.equal(c.observability.enabled,true);assert.equal(c.observability.head_sampling_rate,1);assert.deepEqual(c.observability.logs,{enabled:true,invocation_logs:false});assert.deepEqual(c.observability.issues,{enabled:false});
assert.equal(c.name,'restaurant-platform-staging');assert.equal(c.vars.PAYMENTS_ENABLED,'false');assert.equal(c.vars.CARD_PAYMENTS_ENABLED,'false');assert.equal(c.vars.RECEIPT_DELIVERY_ENABLED,'false');assert.equal(c.vars.AUTH_EMAIL_ENABLED,'true');assert.equal(c.vars.AUTH_GOOGLE_ENABLED,'true');assert.equal(c.vars.AUTH_SMS_ENABLED,'false');assert.equal(c.r2_buckets[0].bucket_name,'restaurant-platform-staging-media');
for(const bad of [{STAGING_D1_ID:'00000000-0000-0000-0000-000000000000'},{STAGING_ORIGIN:'https://restaurant-demo.example.workers.dev'},{STAGING_ORIGIN:'http://restaurant-platform-staging.example.workers.dev'},{RELEASE_SHA:'main'}])assert.throws(()=>createStagingConfig({...valid,...bad}));
assert.equal(validateScopedStaging({...verifiedStaging,RELEASE_SHA:valid.RELEASE_SHA}).d1_databases[0].database_id,verifiedStaging.STAGING_D1_ID);
for(const name of Object.keys(verifiedStaging))assert.throws(()=>validateScopedStaging({...verifiedStaging,RELEASE_SHA:valid.RELEASE_SHA,[name]:'unverified'}));
const compiled=await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'});
// Test the same versioned-key validator used by MFA and readiness, without
// loading or generating any live key material.
const keyFixture=await build({entryPoints:['worker/mfa-keys.ts'],bundle:true,write:false,format:'esm',platform:'neutral'});
const {validMFAKeyConfiguration}=await import('data:text/javascript;base64,'+Buffer.from(keyFixture.outputFiles[0].text).toString('base64'));
const current={AUTH_KEY_ID:'fixture-current',AUTH_KEY_CURRENT:'ab'.repeat(32)},previous={AUTH_PREVIOUS_KEY_ID:'fixture-previous',AUTH_PREVIOUS_KEY:'cd'.repeat(32)};
for(const keys of [{},current,{...current,...previous}])assert.equal(validMFAKeyConfiguration(keys),true);
for(const keys of [{AUTH_KEY_ID:'missing'},{AUTH_KEY_CURRENT:current.AUTH_KEY_CURRENT},{...current,AUTH_KEY_CURRENT:'short'},{...current,AUTH_KEY_ID:'bad:id'},previous,{...current,AUTH_PREVIOUS_KEY_ID:'missing'},{...current,...previous,AUTH_PREVIOUS_KEY_ID:current.AUTH_KEY_ID},{...current,...previous,AUTH_PREVIOUS_KEY:current.AUTH_KEY_CURRENT.toUpperCase()}])assert.equal(validMFAKeyConfiguration(keys),false);
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:compiled.outputFiles[0].text,compatibilityDate:'2026-12-22',d1Databases:{DB:'infra-test'},r2Buckets:{MEDIA:'infra-media'},bindings:{APP_ENV:'staging',RELEASE_SHA:valid.RELEASE_SHA,PUBLIC_ORIGIN:valid.STAGING_ORIGIN,SESSION_SECRET:'x'.repeat(40),ADMIN_PASSWORD:'test-only-password-strong',MANAGER_BOOTSTRAP_EMAIL:'owner@example.test',PAYMENTS_ENABLED:'false',CARD_PAYMENTS_ENABLED:'false',RECEIPT_DELIVERY_ENABLED:'false'}}));
const stmts=JSON.parse(execFileSync('python3',['-c',`import sqlite3,glob,json
r=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):r.append(s.strip());s=''
 if s.strip():r.append(s)
 r.append("INSERT INTO d1_migrations(name) VALUES ('"+path.split('/')[-1]+"')")
print(json.dumps(r))`],{encoding:'utf8'}));
async function get(path,status){const r=await mf.dispatchFetch(valid.STAGING_ORIGIN+path);assert.equal(r.status,status);return r.json()}
try{
 assert.equal((await get('/api/livez',200)).ok,true);await get('/api/auth/config',503);
 assert.equal((await get('/api/readyz',503)).checks.database,'unavailable');
 const db=await mf.getD1Database('DB');await db.prepare('CREATE TABLE d1_migrations (id INTEGER PRIMARY KEY,name TEXT UNIQUE)').run();
 for(const s of stmts)await db.prepare(s).run();
 assert.deepEqual(await get('/api/auth/config',200),{email:false,phone:false,google:false,passkey:false});
 const ready=await get('/api/readyz',200);assert.deepEqual(ready.checks,{database:'ok',media:'ok',configuration:'ok'});assert.equal(ready.release,valid.RELEASE_SHA);
 assert.equal((await get('/api/health',200)).ok,true);
 const cat=await get('/api/catalog',200);assert.equal(cat.items.length,48);assert.equal(cat.payments_enabled,false);assert.equal(cat.card_enabled,false);assert.ok(cat.tables.every(x=>!x.qr_token));
 // A real D1/R2-backed readiness probe with malformed versioned MFA settings
 // must fail while liveness and the schema stay healthy; no values are exposed.
 const healthFixture=await build({entryPoints:['worker/infrastructure.ts'],bundle:true,write:false,format:'esm',platform:'neutral'});
 const {infrastructureHealth}=await import('data:text/javascript;base64,'+Buffer.from(healthFixture.outputFiles[0].text).toString('base64'));
 const env={DB:db,MEDIA:await mf.getR2Bucket('MEDIA'),APP_ENV:'staging',RELEASE_SHA:valid.RELEASE_SHA,PUBLIC_ORIGIN:valid.STAGING_ORIGIN,SESSION_SECRET:'x'.repeat(40),ADMIN_PASSWORD:'test-only-password-strong',MANAGER_BOOTSTRAP_EMAIL:'owner@example.test',PAYMENTS_ENABLED:'false',CARD_PAYMENTS_ENABLED:'false',RECEIPT_DELIVERY_ENABLED:'false'};
 for(const [keys,status] of [[current,200],[{...current,...previous},200],[{AUTH_KEY_ID:'incomplete'},503],[{...current,...previous,AUTH_PREVIOUS_KEY:current.AUTH_KEY_CURRENT},503]]){
  const r=await infrastructureHealth({...env,...keys},true);assert.equal(r.status,status);const body=await r.json();assert.deepEqual(body.checks,{database:'ok',media:'ok',configuration:status===200?'ok':'unavailable'});assert.ok(!JSON.stringify(body).includes(current.AUTH_KEY_CURRENT));
  assert.equal((await infrastructureHealth({...env,...keys},false)).status,200);
 }
 await db.prepare("DELETE FROM d1_migrations WHERE name='0010_tenant_boundaries.sql'").run();assert.equal((await get('/api/readyz',503)).checks.database,'unavailable');
 assert.equal((await get('/api/livez',200)).ok,true);
 console.log('PASS: staging identity guards, disabled providers, live vs ready behavior, migration checks, D1/R2 and config readiness, release marker, catalog privacy; valid, incomplete and duplicate versioned MFA key checks');
}finally{await mf.dispose()}
