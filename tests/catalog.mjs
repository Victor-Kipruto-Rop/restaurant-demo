import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import {readFileSync,existsSync} from 'node:fs';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
import {ownerFixture,staffFixture,customerFixture} from './session-fixtures.mjs';

const bundle=(await build({entryPoints:['worker/index.ts'],bundle:true,write:false,format:'esm',platform:'browser'})).outputFiles[0].text;
const catalogBundle=(await build({entryPoints:['worker/catalog.ts'],bundle:true,write:false,format:'esm',platform:'node'})).outputFiles[0].text;
const {isScheduled,rasterInfo}=await import('data:text/javascript;base64,'+Buffer.from(catalogBundle).toString('base64'));
const a='https://ember.example.test',b='https://harvest.example.test',secret='catalog-only-primary-secret-test-001',secretB='catalog-only-secondary-secret-test-002';
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script:bundle,compatibilityDate:'2026-12-22',
 d1Databases:{DB:'catalog-a',TENANT_HARVEST_DB:'catalog-b'},r2Buckets:{MEDIA:'media-a',TENANT_HARVEST_MEDIA:'media-b'},
 bindings:{PUBLIC_ORIGIN:a,SESSION_SECRET:secret,ADMIN_PASSWORD:'fixture-only-password',MANAGER_BOOTSTRAP_EMAIL:'owner@example.test',
 TENANT_HARVEST_SESSION_SECRET:secretB,TENANT_HARVEST_ADMIN_PASSWORD:'fixture-only-password-b',TENANT_HARVEST_MANAGER_BOOTSTRAP_EMAIL:'owner@example.test',
 TENANT_REGISTRY:JSON.stringify([{id:'harvest-table',origin:b,binding:'TENANT_HARVEST_DB'}])}
}));
const stmts=JSON.parse(execFileSync('python3',['-c',`import sqlite3,glob,json
r=[]
for p in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(p):
  s+=line
  if sqlite3.complete_statement(s):r.append(s.strip());s=''
 if s.strip():r.append(s)
print(json.dumps(r))`],{encoding:'utf8'}));
let count=0;
async function api(origin,path,body,expected=200,cookie='',extra={}){
 const r=await mf.dispatchFetch(origin+'/api/'+path,{method:body===undefined?'GET':'POST',headers:{origin,'content-type':'application/json',...(cookie?{cookie}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});
 const d=await r.json();assert.equal(r.status,expected,path+' '+JSON.stringify(d));count++;return d;
}
async function photo(origin,path,bytes,status,cookie='',type='image/jpeg',requestOrigin=origin){
 const r=await mf.dispatchFetch(origin+'/api/'+path,{method:bytes?'POST':'GET',headers:{origin:requestOrigin,...(bytes?{'content-type':type,'x-photo-origin':'restaurant'}:{}),...(cookie?{cookie}:{})},...(bytes?{body:bytes}:{})});
 assert.equal(r.status,status,path+' '+(r.status!==status?await r.text():''));count++;return r;
}
try{
 const da=await mf.getD1Database('DB'),db=await mf.getD1Database('TENANT_HARVEST_DB');
 for(const d of [da,db])for(const sql of stmts)await d.prepare(sql).run();
 await db.prepare("UPDATE restaurant_tenant SET tenant_id='harvest-table',display_name='Harvest Table' WHERE scope=1").run();
 await db.prepare("UPDATE settings SET value='Harvest Table' WHERE key='restaurant_name'").run();
 const oa=await ownerFixture(da,secret),ob=await ownerFixture(db,secretB),customer=await customerFixture(da,'catalog-test');
 await api(a,'admin/catalog',undefined,401);await api(a,'admin/catalog',undefined,401,ob);
 await api(a,'admin/staff',{username:'waiter',name:'Fixture Waiter',email:'waiter@example.test',password:'fixture-password-12345',role:'waiter',branch_id:'eldoret',active:true},200,oa);
 const waiter=await staffFixture(da,'waiter');await api(a,'admin/catalog',undefined,403,waiter);
 const base=await api(a,'catalog?branch=eldoret');
 assert.equal(base.branch_id,'eldoret');assert.equal(base.items.length,48);
 for(const x of base.items){assert.ok(x.name_sw&&x.description_sw&&x.allergens&&x.ingredients);assert.ok(existsSync('public'+x.image),x.image);assert.equal(x.image_origin,'illustrative');assert.ok(x.orderable);assert.ok(Array.isArray(x.options))}
 assert.equal(new Set(base.items.map(x=>x.image)).size,48);
 await api(a,'catalog?branch=unknown',undefined,400);
 const branch=base.branches.find(x=>x.id!=='eldoret').id;
 const edit=async()=> (await api(a,'admin/catalog',undefined,200,oa)).items.find(x=>x.id==='steak');
 let steak=await edit();const opt={id:'medium',kind:'portion',name:'Medium',name_sw:'Kati',price_delta:100,available:true};
 const addon={id:'extra',kind:'addon',name:'Extra vegetables',price_delta:50,available:true};
 const payload={...steak,expected_revision:steak.catalog_revision,options:[...steak.options,opt,addon],branch_rules:[{branch_id:branch,price:1500,available:true,start_minute:0,end_minute:1440,days_mask:127}]};
 await api(a,'admin/items',payload,403,waiter);await api(a,'admin/items',payload,403,oa,{origin:b});await api(a,'admin/items',payload,200,oa);await api(a,'admin/items',payload,409,oa);
 steak=await edit();assert.equal(steak.options.length,3);assert.equal((await api(a,'catalog?branch='+branch)).items.find(x=>x.id==='steak').price,1500);assert.equal((await api(b,'catalog?branch='+branch)).items.find(x=>x.id==='steak').price,1450);
 await api(a,'admin/items',{...steak,expected_revision:steak.catalog_revision,options:[opt,opt]},400,oa);
 await api(a,'admin/items',{...steak,expected_revision:steak.catalog_revision,options:[{...opt,price_delta:-2000}]},400,oa);
 await api(a,'admin/items',{...steak,expected_revision:steak.catalog_revision,branch_rules:[{branch_id:'unknown',price:1500}]},400,oa);
 const order=(items,branchId=branch)=>({name:'Fixture Customer',phone:'0700000001',branch_id:branchId,mode:'pickup',request_key:randomUUID(),access_token:randomUUID(),items});
 const lines=[{id:'steak',quantity:2,price:1,modifiers:['large','extra'],catalog_revision:steak.catalog_revision},{id:'steak',quantity:1,price:1,modifiers:['medium'],catalog_revision:steak.catalog_revision}];
 const o=order(lines);
 const created=await api(a,'orders',o,201,customer);assert.equal(created.total,(1500+350+50)*2+1600);
 const snapshot=()=>da.prepare('SELECT name,price,quantity,base_price,modifier_snapshot,catalog_revision FROM order_items WHERE order_id=? ORDER BY price').bind(created.id).all();
 const s=(await snapshot()).results;assert.deepEqual(s.map(x=>x.price),[1600,1900]);assert.deepEqual(s.map(x=>x.base_price),[1500,1500]);assert.equal(JSON.parse(s[1].modifier_snapshot).length,2);
 await api(a,'orders',order([{id:'steak',quantity:1,modifiers:['medium','large']}]),400,customer);
 await api(a,'orders',order([{id:'steak',quantity:1,modifiers:['extra','extra']}]),400,customer);
 await api(a,'orders',order([{id:'steak',quantity:1,modifiers:['unknown']}]),409,customer);
 await api(a,'orders',order([lines[0],lines[0]]),400,customer);
 await api(a,'admin/items',{...steak,expected_revision:steak.catalog_revision,price:1700,branch_rules:[{...steak.branch_rules[0],available:false}]},200,oa);
 assert.deepEqual((await snapshot()).results,s);await api(a,'orders',order(lines),409,customer);
 const sold=(await api(a,'catalog?branch='+branch)).items.find(x=>x.id==='steak');assert.equal(sold.orderable,false);assert.equal(sold.availability_reason,'Sold out at this branch');
 await api(a,'orders',order(lines,'eldoret'),409,customer); // stale revision
 steak=await edit();
 const now=new Date(Date.now()+3*3600000);const mask=1<<((now.getUTCDay()+2)%7);
 await api(a,'admin/items',{...steak,expected_revision:steak.catalog_revision,branch_rules:[{...steak.branch_rules[0],available:true,days_mask:mask,start_minute:600,end_minute:660}]},200,oa);
 assert.equal((await api(a,'catalog?branch='+branch)).items.find(x=>x.id==='steak').orderable,false);
 await api(a,'orders',order([{id:'steak',quantity:1}]),409,customer);
 // Nairobi time, including midnight crossing and exact closing boundary.
 const monday={days_mask:2,start_minute:1320,end_minute:120};
 assert.equal(isScheduled(monday,new Date('2026-12-28T18:59:00Z')),false);
 assert.equal(isScheduled(monday,new Date('2026-12-28T19:00:00Z')),true);
 assert.equal(isScheduled(monday,new Date('2026-12-28T22:59:00Z')),true);
 assert.equal(isScheduled(monday,new Date('2026-12-28T23:00:00Z')),false);
 const jpg=readFileSync('public/images/steak.jpg');assert.equal(rasterInfo(jpg).content_type,'image/jpeg');
 const png=readFileSync('tests/fixtures/catalog-sample.png'),webp=readFileSync('tests/fixtures/catalog-sample.webp');assert.equal(rasterInfo(png).content_type,'image/png');assert.equal(rasterInfo(webp).content_type,'image/webp');assert.throws(()=>rasterInfo(jpg.subarray(0,20)));assert.throws(()=>rasterInfo(png.subarray(0,32)));
 const pngUpload=await (await photo(a,'admin/catalog-photo',png,201,oa,'image/png')).json(),webpUpload=await (await photo(a,'admin/catalog-photo',webp,201,oa,'image/webp')).json();await photo(a,pngUpload.image.slice(5),null,404);await photo(a,webpUpload.image.slice(5),null,404);
 await photo(a,'admin/catalog-photo',jpg,401);await photo(a,'admin/catalog-photo',jpg,403,waiter);await photo(a,'admin/catalog-photo',jpg,403,oa,'image/jpeg',b);
 await photo(a,'admin/catalog-photo',Buffer.from('<svg/>'),400,oa,'image/svg+xml');
 await photo(a,'admin/catalog-photo',jpg,400,oa,'image/png');
 await photo(a,'admin/catalog-photo',Buffer.alloc(1572865),413,oa);
 const uploaded=await (await photo(a,'admin/catalog-photo',jpg,201,oa)).json();const path=uploaded.image.slice(5);
 await photo(a,path,null,404);await photo(b,path,null,404,ob);await photo(a,path,null,200,oa);
 steak=await edit();await api(a,'admin/items',{...steak,expected_revision:steak.catalog_revision,image:uploaded.image},200,oa);
 const publicPhoto=await photo(a,path,null,200);assert.equal(publicPhoto.headers.get('content-type'),'image/jpeg');assert.equal(publicPhoto.headers.get('x-content-type-options'),'nosniff');assert.deepEqual(Buffer.from(await publicPhoto.arrayBuffer()),jpg);
 await photo(b,path,null,404);
 const second=(await api(b,'admin/catalog',undefined,200,ob)).items.find(x=>x.id==='steak');await api(b,'admin/items',{...second,expected_revision:second.catalog_revision,image:uploaded.image},400,ob);
 await api(a,'admin/settings',{restaurant_name:'Catalog Fixture Restaurant',hero_title:'Test chef',story_text:'Test story',hero_image:uploaded.image},200,oa);
 assert.equal((await api(a,'tenant')).name,'Catalog Fixture Restaurant');assert.equal((await api(a,'catalog')).settings.hero_title,'Test chef');assert.equal((await api(b,'tenant')).name,'Harvest Table');assert.notEqual((await api(b,'catalog')).settings.hero_title,'Test chef');
 // Add then archive a new catalog record without deleting stored order history.
 const newDish={id:'fixture-dish',name:'Fixture dish',description:'Fixture only',category:'Mains',price:100,available:true,expected_revision:null,options:[],branch_rules:[]};
 await api(a,'admin/items',newDish,200,oa);await api(a,'admin/items',newDish,409,oa);
 const saved=(await api(a,'admin/catalog',undefined,200,oa)).items.find(x=>x.id===newDish.id);await api(a,'admin/items',{...saved,expected_revision:saved.catalog_revision,available:false},200,oa);
 assert.ok(!(await api(a,'catalog')).items.some(x=>x.id===newDish.id));assert.ok((await api(a,'admin/catalog',undefined,200,oa)).items.some(x=>x.id===newDish.id));
 console.log('PASS: '+count+' catalog HTTP assertions, 48 distinct photo/translation records, Nairobi schedule boundaries, authoritative configurable pricing and immutable snapshots, archival, stale revision, role/origin/tenant media isolation. Local fixtures only.');
}finally{await mf.dispose()}
