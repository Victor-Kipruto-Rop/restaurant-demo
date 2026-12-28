import fs from 'node:fs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
// Only opt in for new isolated synthetic fixtures. Never target public/production.
if(process.env.PHASE02_SYNTHETIC_TEST!=='true')throw Error('Explicit staging-only synthetic test opt-in required');
const p='https://restaurant-platform-staging.kiprutovictor39.workers.dev',h='https://restaurant-harvest-staging.kiprutovictor39.workers.dev',c='https://restaurant-control-staging.kiprutovictor39.workers.dev';
let checks=0;
async function request(o,path,status,body,headers={}){const r=await fetch(o+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{origin:o,'content-type':'application/json',...headers},...(body===undefined?{}:{body:JSON.stringify(body)}),signal:AbortSignal.timeout(15000)});assert.equal(r.status,status,`${path} returned unexpected status`);checks++;return r.json()}
const [hc,cc]=await Promise.all([request(h,'auth/config',200),request(c,'auth/config',200)]);assert.equal(hc.email,false);assert.equal(cc.email,false); // no live provider messages in this test
const root=process.env.PHASE02_SECRET_DIR;if(!root)throw Error('Ephemeral independent staging owner test credentials must be supplied');
const H=JSON.parse(fs.readFileSync(root+'/harvest.json')),C=JSON.parse(fs.readFileSync(root+'/control.json'));
assert.notEqual(H.SESSION_SECRET,C.SESSION_SECRET);assert.notEqual(H.ADMIN_PASSWORD,C.ADMIN_PASSWORD);
const login=(e,pw)=>({kind:'staff',mode:'login',identifier:e.MANAGER_BOOTSTRAP_EMAIL,password:pw});
await request(h,'auth/start',401,login(H,C.ADMIN_PASSWORD));await request(c,'auth/start',401,login(C,H.ADMIN_PASSWORD));
await request(h,'auth/start',503,login(H,H.ADMIN_PASSWORD));await request(c,'auth/start',503,login(C,C.ADMIN_PASSWORD)); // provider correctly fails closed before contact verification
// Create one clearly labelled synthetic guest order, ONLY in the newly provisioned Harvest partition.
const token=randomUUID(),payload={name:'Phase 02 Synthetic Verification',phone:'0700000000',branch_id:'eldoret',mode:'pickup',request_key:randomUUID(),access_token:token,items:[{id:'steak',quantity:1}],notes:'ISOLATED STAGING TEST — NO PAYMENT OR FULFILLMENT'};
const order=await request(h,'orders',201,payload);assert.equal(order.total,2100);assert.equal(order.payment_status,'unpaid');const own=await request(h,'orders/'+order.id,200,undefined,{'x-order-token':token});assert.equal(own.total,2100);
await request(h,'orders/'+order.id,404,undefined,{'x-order-token':randomUUID()});await request(p,'orders/'+order.id,404,undefined,{'x-order-token':token});await request(c,'orders/'+order.id,404,undefined,{'x-order-token':token});
console.log(`PASS: ${checks} live HTTP checks, independently configured bootstrap credentials reject cross-tenant passwords, delivery unavailable fails closed, synthetic unpaid Harvest order accessible only in its own partition with its correct token. No real email or payments.`);
