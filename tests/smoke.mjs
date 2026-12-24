import assert from 'node:assert/strict';
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:8787';
// Non-mutating; avoids old auth bypass and never creates real orders/messages.
if(!/^http:\/\/127\.0\.0\.1:\d+$|^https:\/\/restaurant-platform-staging\.[a-z0-9-]+\.workers\.dev$/.test(origin))throw Error('Smoke checks are restricted to local or isolated staging');
async function get(path,status=200){const r=await fetch(origin+path,{signal:AbortSignal.timeout(15000),redirect:'follow'});assert.equal(r.status,status,path);return r}
const ready=await (await get('/api/readyz')).json();assert.equal(ready.ok,true);
if(process.env.RELEASE_SHA)assert.equal(ready.release,process.env.RELEASE_SHA);
assert.equal((await (await get('/api/livez')).json()).ok,true);
const catalog=await (await get('/api/catalog')).json();assert.ok(catalog.items.length>=48);assert.equal(catalog.payments_enabled,false);assert.equal(catalog.card_enabled,false);assert.ok(catalog.tables.every(t=>!t.qr_token));
await get('/api/admin/dashboard',401);await get('/api/table/not-a-token',404);
for(const page of ['/','/auth/','/order/','/admin/','/table/','/privacy/']){const r=await get(page);assert.match(r.headers.get('content-type')||'',/text\/html/);assert.match(await r.text(),/<html/i)}
const img=await get('/images/interior.jpg');assert.match(img.headers.get('content-type')||'',/image\//);
console.log('PASS: readiness, release, catalog, payment gate, route/asset smoke, unauthorized staff and invalid table. HTTP only, no mutations.');
