import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {build} from 'esbuild';
import {Miniflare,convertV4MiniflareOptions} from 'miniflare';
import {execFileSync} from 'node:child_process';
import {decryptBackup} from '../scripts/backup-crypto.mjs';
const script=(await build({stdin:{contents:`import {backup,monitor} from './worker/operations.ts';export default {async fetch(req,e){try{const u=new URL(req.url);if(u.pathname==='/backup')await backup(e,Date.now());else if(u.pathname==='/monitor')await monitor(e,Date.now());else return new Response('',{status:404});return new Response('ok')}catch(err){return new Response(err.message,{status:500})}}}`,resolveDir:process.cwd()},bundle:true,write:false,format:'esm',platform:'browser'})).outputFiles[0].text;
const statements=JSON.parse(execFileSync('python',['-c',`import sqlite3,glob,json
r=[]
for path in sorted(glob.glob('migrations/*.sql')):
 s=''
 for line in open(path):
  s+=line
  if sqlite3.complete_statement(s):r.append(s.strip());s=''
 if s.strip():r.append(s)
print(json.dumps(r))`],{encoding:'utf8'}));
const key=randomBytes(32),origin='https://restaurant-platform-staging.example.workers.dev';
let healthy=true,alerts=[];
const mf=new Miniflare(convertV4MiniflareOptions({modules:true,script,compatibilityDate:'2026-12-22',d1Databases:{DB:'ops-test'},r2Buckets:{BACKUPS:'ops-backups'},bindings:{STAGING_BACKUP_KEY:key.toString('base64'),STAGING_ORIGIN:origin,RESEND_API_KEY:'mock-only',OPS_ALERT_RECIPIENT:'operations@example.test'},outboundService:async req=>{
 if(req.url===origin+'/api/readyz')return Response.json({ok:healthy,environment:'staging',release:'a'.repeat(40)},{status:healthy?200:503});
 if(req.url==='https://api.resend.com/emails'){alerts.push(await req.json());return Response.json({id:'fake'})}
 throw Error('unexpected outbound URL');
}}));
try{
 const db=await mf.getD1Database('DB');for(const sql of statements)await db.prepare(sql).run();
 await db.prepare('CREATE TABLE d1_migrations(id INTEGER PRIMARY KEY,name TEXT NOT NULL UNIQUE)').run();
 for(let i=1;i<=10;i++)await db.prepare('INSERT INTO d1_migrations VALUES (?,?)').bind(i,'fixture-'+i).run();
 await db.prepare("UPDATE menu_items SET description=? WHERE id='steak'").bind("Test 'quote' and \0 character").run();
 const bucket=await mf.getR2Bucket('BACKUPS');
 async function call(path,status=200){const r=await mf.dispatchFetch('https://test.example/'+path);assert.equal(r.status,status,await r.text())}
 await call('backup');
 const list=await bucket.list({prefix:'ops-snapshots/'});assert.equal(list.objects.length,1);
 const obj=await bucket.get(list.objects[0].key);
 const sql=decryptBackup(Buffer.from(await obj.arrayBuffer()),key);
 const restore=execFileSync('python',['-c',`import sys,sqlite3
d=sqlite3.connect(':memory:');d.executescript(sys.stdin.read())
assert d.execute('select count(*) from menu_items').fetchone()[0]==48
assert d.execute('select count(*) from d1_migrations').fetchone()[0]==10
assert d.execute("select description from menu_items where id='steak'").fetchone()[0]=="Test 'quote' and "+chr(0)+" character"
assert d.execute('pragma integrity_check').fetchone()[0]=='ok'
assert not d.execute('pragma foreign_key_check').fetchall()
assert d.execute("select count(*) from sqlite_schema where type='trigger'").fetchone()[0]>0
print('restored')`],{input:sql,encoding:'utf8'});assert.equal(restore.trim(),'restored');
 await db.prepare('CREATE TABLE unknown_future_table(id INTEGER)').run();await call('backup',500);
 assert.equal((await bucket.list({prefix:'ops-snapshots/'})).objects.length,1);
 await call('monitor');assert.equal(alerts.length,0);
 let state=await (await bucket.get('ops-state/readiness.json')).json();assert.equal(state.reason,'ok');assert.equal(state.http_status,200);assert.ok(state.observed_at);
 healthy=false;await call('monitor');assert.equal(alerts.length,1);assert.match(alerts[0].subject,/unhealthy/);assert.deepEqual(alerts[0].to,['operations@example.test']);
 await call('monitor');assert.equal(alerts.length,1);
 state=await (await bucket.get('ops-state/readiness.json')).json();assert.equal(state.reason,'http_failure');assert.equal(state.http_status,503);assert.equal(state.notified,true);
 healthy=true;await call('monitor');assert.equal(alerts.length,2);assert.match(alerts[1].subject,/healthy/);
 console.log('PASS: simulated staging scheduled operations, encrypted R2 readback and isolated SQL restore, unexpected schema rejection, readiness alert and recovery deduplication. No live service calls.');
}finally{await mf.dispose()}
