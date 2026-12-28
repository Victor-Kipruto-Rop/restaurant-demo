import assert from 'node:assert/strict';
const sha=process.env.RELEASE_SHA;if(!/^[a-f0-9]{40}$/.test(sha||''))throw Error('Exact deployed release required');
const primary='https://restaurant-platform-staging.kiprutovictor39.workers.dev',harvest='https://restaurant-harvest-staging.kiprutovictor39.workers.dev',control='https://restaurant-control-staging.kiprutovictor39.workers.dev';
let checks=0;
async function get(origin,path,status=200){
 const r=await fetch(origin+path,{redirect:'error',signal:AbortSignal.timeout(15000)});
 assert.equal(r.status,status,origin+path);checks++;return r;
}
for(const [origin,id,price] of [[primary,'ember-table',1450],[harvest,'harvest-table',2100]]){
 const ready=await (await get(origin,'/api/readyz')).json();assert.equal(ready.ok,true);assert.equal(ready.release,sha);
 const tenant=await (await get(origin,'/api/tenant')).json();assert.equal(tenant.id,id);
 const data=await (await get(origin,'/api/catalog')).json();assert.equal(data.items.length,48);
 assert.equal(tenant.name,data.settings.restaurant_name);
 const steak=data.items.find(x=>x.id==='steak');assert.equal(steak.price,price);assert.ok(steak.options.some(x=>x.id==='large'));
 assert.equal(new Set(data.items.map(x=>x.image)).size,48);
 for(const dish of data.items){assert.ok(dish.name_sw&&dish.description_sw&&dish.allergens);assert.ok(dish.image.startsWith('/images/'));const photo=await get(origin,dish.image);assert.match(photo.headers.get('content-type')||'',/^image\/jpeg/);assert.ok((await photo.arrayBuffer()).byteLength>2000)}
 for(const branch of data.branches){const menu=await (await get(origin,'/api/catalog?branch='+encodeURIComponent(branch.id))).json();assert.equal(menu.branch_id,branch.id);assert.ok(menu.items.every(x=>typeof x.catalog_revision==='number'&&typeof x.orderable==='boolean'))}
 await get(origin,'/api/catalog?branch=invalid-branch',400);await get(origin,'/api/admin/catalog',401);await get(origin,'/api/media/00000000-0000-0000-0000-000000000000',404);
}
const ready=await (await get(control,'/api/readyz')).json();assert.equal(ready.ok,true);assert.equal(ready.release,sha);await get(control,'/api/catalog',404);await get(control,'/api/admin/catalog',404);
console.log('PASS: '+checks+' live Phase 03 read-only staging checks, exact release, all dish photos, branch catalog, tenant pricing and access denial. No accounts, messages, orders or provider calls.');
