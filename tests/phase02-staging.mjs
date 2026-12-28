import assert from 'node:assert/strict';
import {assertProtectedPageHeaders} from './protected-page-headers.mjs';
const sha=process.env.RELEASE_SHA;
if(!/^[a-f0-9]{40}$/.test(sha||''))throw Error('Exact deployed release SHA required');
const primary='https://restaurant-platform-staging.kiprutovictor39.workers.dev',harvest='https://restaurant-harvest-staging.kiprutovictor39.workers.dev',control='https://restaurant-control-staging.kiprutovictor39.workers.dev';
let checks=0;
async function call(o,p,status=200,body,headers={}){const r=await fetch(o+p,{method:body===undefined?'GET':'POST',headers:{...(body===undefined?{}:{origin:o,'content-type':'application/json'}),...headers},...(body===undefined?{}:{body:JSON.stringify(body)}),redirect:'follow',signal:AbortSignal.timeout(15000)});assert.equal(r.status,status,p+' on '+o);checks++;return p.startsWith('/api/')?r.json():r;}
for(const [o,id,other] of [[primary,'ember-table',harvest],[harvest,'harvest-table',primary],[control,'platform-control',primary]]){
 const [ready,identity,config]=await Promise.all([call(o,'/api/readyz'),call(o,'/api/tenant'),call(o,'/api/auth/config')]);assert.equal(ready.ok,true);assert.equal(ready.release,sha);assert.equal(identity.id,id);assert.equal(config.phone,false);assert.equal(config.passkey,true);
 await call(o,'/api/auth/start',403,{kind:'staff',mode:'register',identifier:'not-sent@example.invalid',password:'non-secret-rejected-test'},{origin:other});
 await call(o,'/api/auth/sessions',401,{kind:'staff'},{cookie:'restaurant_session=invalid-staging-test'});
}
const [a,b,st]=await Promise.all([call(primary,'/api/catalog'),call(harvest,'/api/catalog'),call(harvest,'/api/tenant',200,undefined,{'x-tenant-id':'ember-table'})]);
assert.equal(st.id,'harvest-table');assert.equal(a.items.find(x=>x.id==='steak').price,1450);assert.equal(b.items.find(x=>x.id==='steak').price,2100);assert.ok(a.tables.some(t=>b.tables.some(u=>u.id===t.id&&u.label===t.label)));assert.ok(!a.tables.some(t=>'qr_token' in t)&&!b.tables.some(t=>'qr_token' in t));
for(const data of [a,b]){assert.equal(data.payments_enabled,false);assert.equal(data.card_enabled,false);assert.equal(data.items.length,48)}
await Promise.all([call(primary,'/api/platform/overview',404),call(harvest,'/api/platform/overview',404),call(control,'/api/catalog',404),call(control,'/api/admin/dashboard',404),call(control,'/api/platform/overview',401),call(control,'/api/auth/start',403,{kind:'customer',mode:'register',identifier:'not-sent@example.invalid',password:'non-secret-rejected-test'}),call(control,'/api/auth/google',403,{kind:'staff'}),call(control,'/api/auth/config')]);
for(const [origin,path] of [[primary,'/auth/'],[primary,'/admin/'],[primary,'/recovery/'],[harvest,'/auth/'],[harvest,'/admin/'],[harvest,'/recovery/'],[harvest,'/recovery/operators/'],[control,'/platform/'],[control,'/auth/']]){
 const r=await call(origin,path);
 assertProtectedPageHeaders(r,path);
}
console.log('PASS: security headers verified on nine protected staging page responses.');
console.log(`PASS: ${checks} live staging HTTP checks across three exact Worker origins; all have expected release, readiness, distinct tenant IDs, overlapping catalog/table keys with different prices, denied cross-origin requests, control-plane route isolation, disabled payments/SMS, and static routes. No accounts, messages or payment actions.`);
