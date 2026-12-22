import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:8787';
async function api(path,body,headers={},expected=200){
  const r=await fetch(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...headers},body:body===undefined?undefined:JSON.stringify(body)});
  const data=await r.json();assert.equal(r.status,expected,JSON.stringify(data));return {data,r};
}
const {data:catalog}=await api('catalog');assert.ok(catalog.items.length);assert.equal(catalog.payments_enabled,false);
const item=catalog.items[0], token=randomUUID(), key=randomUUID();
const payload={name:'Smoke Test',phone:'0700000000',branch_id:'eldoret',mode:'pickup',request_key:key,access_token:token,promo:'WELCOME10',items:[{id:item.id,quantity:2,price:1}]};
const {data:order}=await api('orders',payload,{},201);
assert.equal(order.total,item.price*2-Math.floor(item.price*2/10));
assert.equal((await api('orders',payload)).data.id,order.id);
await api('orders/'+order.id,undefined,{},404);
assert.equal((await api('orders/'+order.id,undefined,{'x-order-token':token})).data.id,order.id);
await api('orders/'+order.id+'/payment',{phone:payload.phone,consent:true},{'x-order-token':token},503);
const date=new Date(Date.now()+86400000*2).toISOString().slice(0,10);
const {data:r}=await api('reservations',{branch_id:'eldoret',date,time:'12:00',guests:2,name:'Smoke Test',phone:payload.phone},{},201);
await api('reservations/'+r.id,undefined,{},404);
await api('reservations/'+r.id,{action:'cancel'},{'x-order-token':r.access_token});
assert.equal((await api('reservations/'+r.id,undefined,{'x-order-token':r.access_token})).data.status,'cancelled');
await api('admin/dashboard',undefined,{},401);
const login=await api('admin/login',{password:process.env.TEST_ADMIN_PASSWORD});const cookie=login.r.headers.get('set-cookie').split(';')[0];
const headers={cookie};
assert.ok((await api('admin/dashboard',undefined,headers)).data.orders.some(o=>o.id===order.id));
for(const status of ['accepted','preparing','ready','completed'])await api('admin/order-status',{id:order.id,status},headers);
assert.equal((await api('orders/'+order.id,undefined,{'x-order-token':token})).data.status,'completed');
console.log('PASS: catalog, authoritative prices, promotion, repeat request, privacy, payments off, reservations, admin authentication and order lifecycle.');
