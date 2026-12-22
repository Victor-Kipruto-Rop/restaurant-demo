import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
const output=await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'});
let cardStarts=0,mpesaStarts=0;const card=new Map(),mpesa=new Map(),sent=[];
const provider=async req=>{
 const u=new URL(req.url);
 if(u.hostname==='api.paystack.co'){assert.equal(req.headers.get('authorization'),'Bearer fake-card-key');if(req.method==='POST'){const b=await req.json();assert.deepEqual(b.channels,['card']);cardStarts++;card.set(b.reference,b);return Response.json({status:true,data:{reference:b.reference,authorization_url:'https://checkout.paystack.com/mock'+cardStarts}})}const ref=u.pathname.split('/').pop(),p=card.get(ref);return Response.json({status:true,data:{reference:ref,status:'success',amount:p.amount,currency:'KES',channel:'card'}})}
 if(u.hostname==='backend.payhero.co.ke'){assert.equal(req.headers.get('authorization'),'Basic fake-mpesa');if(req.method==='POST'){const b=await req.json();const ref='MPESA-MOCK-'+(++mpesaStarts);mpesa.set(ref,b);return Response.json({success:true,status:'QUEUED',reference:ref},{status:201})}const ref=u.searchParams.get('reference'),p=mpesa.get(ref);return Response.json({success:true,status:'SUCCESS',external_reference:p.external_reference,amount:p.amount,phone_number:p.phone_number,third_party_reference:'TEST-'+ref})}
 if(u.hostname==='api.resend.com'){const b=await req.json();assert.equal(b.to[0],'customer@example.test');assert.ok(b.text.includes('/receipt/#id='));sent.push('email');return Response.json({id:'mock-email'})}
 if(u.hostname==='api.sandbox.africastalking.com'){const b=new URLSearchParams(await req.text());assert.ok(b.get('message').includes('/receipt/#id='));sent.push('sms');return Response.json({SMSMessageData:{Recipients:[{messageId:'mock-sms',statusCode:101}]}})}
 if(u.hostname==='graph.facebook.com'){const b=await req.json();assert.equal(b.type,'template');assert.ok(b.template.components[0].parameters[2].text.includes('/receipt/#id='));sent.push('whatsapp');return Response.json({messages:[{id:'wamid.mock'}]})}
 throw new Error('Unexpected external request '+u.hostname)
};
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:output.outputFiles[0].text,compatibilityDate:'2026-12-22',d1Databases:{DB:'dining-test'},outboundService:provider,bindings:{ADMIN_PASSWORD:'test-owner-password-12345',SESSION_SECRET:'test-only-32-character-signing-secret',PAYMENTS_ENABLED:'true',PAYHERO_TOKEN:'fake-mpesa',PAYHERO_CHANNEL_ID:'42',CARD_PAYMENTS_ENABLED:'true',PAYSTACK_SECRET:'fake-card-key',PUBLIC_ORIGIN:'https://test.example',RECEIPT_DELIVERY_ENABLED:'true',RESEND_API_KEY:'fake-email',RECEIPT_FROM_EMAIL:'receipts@example.test',AT_USERNAME:'sandbox',AT_SANDBOX:'true',AT_API_KEY:'fake-sms',WA_ACCESS_TOKEN:'fake-wa',WA_PHONE_ID:'123456',WA_TEMPLATE:'receipt',WA_GRAPH_VERSION:'v23.0'}}));
const statements=JSON.parse(execFileSync('python',['-c',`import sqlite3,glob,json
r=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):r.append(s.strip());s=''
 if s.strip():r.append(s)
print(json.dumps(r))`],{encoding:'utf8'}));
const origin='https://test.example';let checks=0;
async function api(path,body,expected=200,cookie='',token=''){const r=await mf.dispatchFetch(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{}),...(token?{'x-order-token':token}:{})},...(body!==undefined?{body:JSON.stringify(body)}:{})});const d=await r.json();assert.equal(r.status,expected,path+' '+JSON.stringify(d));checks++;return {d,cookie:r.headers.get('set-cookie')?.split(';')[0]||''}}
try{
 const db=await mf.getD1Database('DB');for(const sql of statements)await db.prepare(sql).run();
 const owner=(await api('admin/login',{username:'owner',password:'test-owner-password-12345'})).cookie;
 await api('admin/staff',{username:'waiter1',name:'Test Waiter',password:'waiter-password-1234',role:'waiter',branch_id:'eldoret'},200,owner);
 await api('admin/staff',{username:'waiter2',name:'Other Waiter',password:'waiter-password-1234',role:'waiter',branch_id:'kapsabet'},200,owner);
 await api('admin/staff',{username:'supervisor',name:'Supervisor',password:'supervisor-password-1234',role:'supervisor',branch_id:'eldoret'},200,owner);
 const waiter=(await api('admin/login',{username:'waiter1',password:'waiter-password-1234'})).cookie;
 const other=(await api('admin/login',{username:'waiter2',password:'waiter-password-1234'})).cookie;
 const supervisor=(await api('admin/login',{username:'supervisor',password:'supervisor-password-1234'})).cookie;
 const dashboard=(await api('admin/dashboard',undefined,200,owner)).d;const t=dashboard.tables.find(t=>t.id==='eldoret-t1');assert.equal(t.qr_token.length,48);
 const publicMenu=(await api('catalog')).d;assert.equal(publicMenu.tables[0].qr_token,undefined);assert.deepEqual(publicMenu.receipt_channels,['screen','email','sms','whatsapp']);
 const scan=(await api('table/'+t.qr_token)).d;assert.equal(scan.label,t.label);
 await api('table/invalid',undefined,404);
 const base={name:'Test Party',phone:'0700001234',mode:'dine-in',branch_id:'eldoret',table_id:t.id,qr_token:t.qr_token,party_size:3,party_names:'Guest 1, Guest 2, Guest 3',items:[{id:'steak',quantity:2,price:1},{id:'coffee',quantity:3}]};
 await api('orders',{...base,qr_token:'invalid',request_key:randomUUID(),access_token:randomUUID()},400);
 await api('orders',{...base,party_size:8,request_key:randomUUID(),access_token:randomUUID()},400);
 async function make(){
  const token=randomUUID(),o=(await api('orders',{...base,request_key:randomUUID(),access_token:token},201)).d;assert.equal(o.total,3950);
  await api('orders/'+o.id+'/payment',{method:'cash',consent:true},409,'',token);
  const queue=(await api('admin/dashboard',undefined,200,waiter)).d;const ticket=queue.orders.find(x=>x.id===o.id);assert.equal(ticket.party_size,3);assert.ok(ticket.items.includes('2 × Flame-grilled steak'));assert.equal(ticket.table_label,t.label);assert.equal(ticket.phone,undefined);
  await api('admin/order-status',{id:o.id,status:'accepted'},403,other);
  const staff=(await api('admin/dashboard',undefined,200,supervisor)).d.staff.find(x=>x.username==='waiter1');
  await api('admin/assign',{id:o.id,waiter_id:staff.id},200,supervisor);
  for(const status of ['accepted','preparing','ready'])await api('admin/order-status',{id:o.id,status},200,waiter);
  await api('admin/serve',{id:o.id},200,waiter);await api('admin/serve',{id:o.id},409,waiter);
  assert.ok((await api('orders/'+o.id,undefined,200,'',token)).d.served_at);
  return {o,token}
 }
 async function receipt(o,token,amount,method){
  let data;
  for(let i=0;i<15;i++){data=(await api('orders/'+o.id,undefined,200,'',token)).d;if(data.receipt_info?.delivery_status==='submitted')break;await new Promise(r=>setTimeout(r,100))}
  assert.equal(data.payment_status,'paid');assert.equal(data.status,'completed');assert.equal(data.receipt_info.delivery_status,'submitted');
  await api('receipts/'+data.receipt_info.id,undefined,404);
  const r=(await api('receipts/'+data.receipt_info.id,undefined,200,'',data.receipt_info.access_token)).d;assert.equal(r.amount,amount);assert.equal(r.tip,100);assert.equal(r.method,method);assert.equal(r.items.length,2);
  await api('orders/'+o.id+'/review',{rating:5,service_rating:4,message:'Excellent service'},200,'',token);
  assert.equal((await api('orders/'+o.id,undefined,200,'',token)).d.reviewed,true);
 }
 const first=await make();
 await api('orders/'+first.o.id+'/payment',{method:'cash',tip:100,receipt_channel:'email',destination:'customer@example.test',receipt_consent:true,consent:true},202,'',first.token);
 await api('admin/cash-settle',{id:first.o.id,amount:100,collected:true},400,waiter);
 await api('admin/cash-settle',{id:first.o.id,amount:4050,collected:true},200,waiter);
 await api('admin/cash-settle',{id:first.o.id,amount:4050,collected:true},409,waiter);
 await receipt(first.o,first.token,4050,'cash');
 const second=await make();
 const cardInit=(await api('orders/'+second.o.id+'/payment',{method:'card',email:'customer@example.test',tip:100,receipt_channel:'sms',destination:base.phone,receipt_consent:true,consent:true},202,'',second.token)).d;assert.ok(cardInit.checkout_url.startsWith('https://checkout.paystack.com/'));assert.equal(cardStarts,1);assert.equal([...card.values()][0].amount,405000);
 await receipt(second.o,second.token,4050,'card');
 const third=await make();
 await api('orders/'+third.o.id+'/payment',{method:'mpesa',phone:base.phone,tip:100,receipt_channel:'whatsapp',destination:base.phone,receipt_consent:true,consent:true},202,'',third.token);
 assert.equal(mpesaStarts,1);assert.equal([...mpesa.values()][0].amount,4050);
 await receipt(third.o,third.token,4050,'mpesa');
 assert.deepEqual(sent.sort(),['email','sms','whatsapp']);assert.equal((await db.prepare('SELECT COUNT(*) n FROM receipts').first()).n,3);
 console.log('PASS:',checks,'dining API checks; QR privacy, party size, waiter assignment and branch isolation, served-before-payment, cash/card/M-Pesa, tips, receipts, three simulated delivery channels and reviews. No external requests.');
}finally{await mf.dispose()}
