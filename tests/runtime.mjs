import {ownerFixture,staffFixture,customerFixture} from './session-fixtures.mjs';
import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
const output=await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'});
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:output.outputFiles[0].text,compatibilityDate:'2026-12-22',d1Databases:{DB:'test-db'},bindings:{ADMIN_PASSWORD:'test-owner-password-12345',SESSION_SECRET:'test-only-32-character-signing-secret',PAYMENTS_ENABLED:'false'}}));
const statements=JSON.parse(execFileSync('python',['-c',`import sqlite3,glob,json
r=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):
   r.append(s.strip());s=''
 if s.strip():r.append(s)
print(json.dumps(r))`],{encoding:'utf8'}));
const origin='https://test.example';
let count=0;
async function api(path,body,expected=200,cookie='',token=''){
 const r=await mf.dispatchFetch(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{}),...(token?{'x-order-token':token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 const d=await r.json();assert.equal(r.status,expected,path+' '+JSON.stringify(d));count++;return {d,cookie:r.headers.get('set-cookie')?.split(';')[0]||''};
}
try{
 const db=await mf.getD1Database('DB');
 for(const sql of statements)await db.prepare(sql).run();
 console.log('Applied',statements.length,'migration statements');
 const catalog=(await api('catalog')).d;assert.equal(catalog.items.length,48);assert.equal(new Set(catalog.items.map(i=>i.category)).size,8);assert.equal(catalog.items.find(i=>i.id==="nyamachoma").price,1350);assert.equal(catalog.payments_enabled,false);
 const owner=await ownerFixture(db,'test-only-32-character-signing-secret');
 const customer=await customerFixture(db,'guest1');
 const other=await customerFixture(db,'guest2');
 const profile=(await api('account/profile',undefined,200,customer)).d;assert.equal(profile.points,0);
 await api('account/profile',undefined,401);
 const payload={name:'Test Member',phone:'0700000000',branch_id:'eldoret',mode:'pickup',request_key:randomUUID(),access_token:randomUUID(),items:[{id:'steak',quantity:2,price:1}],promo:'WELCOME10'};
 const order=(await api('orders',payload,201,customer)).d;assert.equal(order.total,2610);
 assert.equal((await api('orders',payload,200,customer)).d.id,order.id);
 await api('orders/'+order.id,undefined,404,other);
 await api('orders/'+order.id,undefined,200,customer);
 await api('orders/'+order.id+'/payment',{phone:payload.phone,consent:true},503,customer);
 await api('admin/dashboard',undefined,401);
 await api('admin/staff',{username:'chef',name:'Test Chef',email:'chef@example.test',password:'test-chef-password',role:'waiter',branch_id:'eldoret',active:true},200,owner);
 const chef=await staffFixture(db,'chef');
 const kd=(await api('admin/dashboard',undefined,200,chef)).d;assert.equal(kd.actor.role,'waiter');assert.equal(kd.customers,undefined);assert.equal(kd.orders[0].phone,undefined);
 await api('admin/order-status',{id:order.id,status:'preparing'},403,chef);
 await api('admin/order-status',{id:order.id,status:'accepted'},200,chef);
 await api('admin/order-status',{id:order.id,status:'preparing'},200,chef);
 await api('admin/order-status',{id:order.id,status:'ready'},200,chef);
 await api('admin/order-status',{id:order.id,status:'completed'},200,owner);
 // Simulate verified payment solely in isolated D1 to test reward transitions, not PayHero.
 await db.prepare("UPDATE orders SET payment_status='paid' WHERE id=?").bind(order.id).run();
 const balance=(await api('account/profile',undefined,200,customer)).d.points;assert.equal(balance,26);
 const redeemed={...payload,promo:'',request_key:randomUUID(),access_token:randomUUID(),loyalty_points:10};
 const o2=(await api('orders',redeemed,201,customer)).d;assert.equal(o2.total,2890);assert.equal((await api('account/profile',undefined,200,customer)).d.points,16);
 await api('orders',{...redeemed,request_key:randomUUID(),loyalty_points:100},409,customer);
 await api('admin/order-status',{id:o2.id,status:'cancelled'},200,owner);
 assert.equal((await api('account/profile',undefined,200,customer)).d.points,26);
 const date=new Date(Date.now()+86400000*3).toISOString().slice(0,10);
 const res=(await api('reservations',{branch_id:'eldoret',date,time:'12:00',guests:4,name:'Test Member',phone:payload.phone},201,customer)).d;
 await api('admin/reservation-status',{id:res.id,status:'confirmed'},200,owner);
 const booking=(await api('reservations/'+res.id,undefined,200,customer)).d;assert.ok(booking.table_id);
 await api('reservations/'+res.id,undefined,404,other);
 await api('reservations/'+res.id,{action:'cancel'},200,customer);
 await api('admin/staff',{username:'chef',name:'Test Chef',email:'chef@example.test',role:'waiter',branch_id:'eldoret',active:false},200,owner);
 await api('admin/dashboard',undefined,401,chef);
 // New items are genuinely orderable at server-owned prices and editable by managers.
 const expanded={...payload,promo:'',request_key:randomUUID(),access_token:randomUUID(),items:[{id:'nyamachoma',quantity:2,price:1},{id:'mango-juice',quantity:3,price:1}]};
 const newOrder=(await api('orders',expanded,201,customer)).d;assert.equal(newOrder.total,3750);
 const dish=(await api('admin/catalog',undefined,200,owner)).d.items.find(i=>i.id==='nyamachoma');
 await api('admin/items',{...dish,expected_revision:dish.catalog_revision,available:false,image:''},200,owner);
 assert.ok(!(await api('catalog')).d.items.some(i=>i.id==='nyamachoma'));
 await api('orders',{...expanded,request_key:randomUUID()},409,customer);
 const current=(await api('admin/catalog',undefined,200,owner)).d.items.find(i=>i.id==='nyamachoma');
 await api('admin/items',{...current,expected_revision:current.catalog_revision,available:true,image: dish.image},200,owner);
 const dashboard=(await api('admin/dashboard',undefined,200,owner)).d;assert.ok(dashboard.audit.length>=5);assert.ok(dashboard.series.length);
 console.log('PASS',count,'API checks: authentication, privacy, staff access, pricing, payment disabled, tracking, table allocation, loyalty debit/release, revocation and audit.');
}finally{await mf.dispose()}
