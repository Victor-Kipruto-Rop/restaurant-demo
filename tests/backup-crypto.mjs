import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {execFileSync,spawnSync} from 'node:child_process';
import {mkdtempSync,readFileSync,writeFileSync,existsSync,statSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {backupKey,encryptBackup,decryptBackup} from '../scripts/backup-crypto.mjs';

const key=randomBytes(32),env={...process.env,STAGING_BACKUP_KEY:key.toString('base64')};
assert.deepEqual(backupKey(env.STAGING_BACKUP_KEY),key);
for(const bad of ['', 'invalid', key.toString('base64').slice(0,-1),key.toString('base64')+'\n',randomBytes(31).toString('base64')])assert.throws(()=>backupKey(bad));
const sql=Buffer.from("CREATE TABLE fixture(id INTEGER PRIMARY KEY,amount INTEGER); INSERT INTO fixture VALUES(1,1450);");
const encrypted=encryptBackup(sql,key),second=encryptBackup(sql,key);
assert.notDeepEqual(encrypted,second,'Random IV required');
assert.ok(!encrypted.includes(sql),'Plaintext must not appear in snapshot');
assert.deepEqual(decryptBackup(encrypted,key),sql);
assert.throws(()=>decryptBackup(encrypted,randomBytes(32)));
for(const i of [0,4,16,32,encrypted.length-1]){const altered=Buffer.from(encrypted);altered[i]^=1;assert.throws(()=>decryptBackup(altered,key))}
assert.throws(()=>decryptBackup(encrypted.subarray(0,31),key));
const dir=mkdtempSync(join(tmpdir(),'restaurant-backup-test-'));
try{
 const input=join(dir,'snapshot.enc'),output=join(dir,'restored.sql'),tampered=join(dir,'tampered.enc'),badOutput=join(dir,'bad.sql');
 writeFileSync(input,encrypted,{mode:0o600});const altered=Buffer.from(encrypted);altered[altered.length-1]^=1;writeFileSync(tampered,altered,{mode:0o600});
 execFileSync(process.execPath,['scripts/decrypt-backup.mjs',input,output],{env,stdio:'pipe'});
 assert.deepEqual(readFileSync(output),sql);
 assert.equal(statSync(output).mode&0o777,0o600);
 assert.notEqual(spawnSync(process.execPath,['scripts/decrypt-backup.mjs',input,output],{env,stdio:'pipe'}).status,0,'Must not overwrite');
 assert.notEqual(spawnSync(process.execPath,['scripts/decrypt-backup.mjs',tampered,badOutput],{env,stdio:'pipe'}).status,0);
 assert.ok(!existsSync(badOutput),'No plaintext written on failed authentication');
 const amount=execFileSync('python3',['-c',"import sqlite3,sys; db=sqlite3.connect(':memory:'); db.executescript(open(sys.argv[1]).read()); print(db.execute('SELECT amount FROM fixture').fetchone()[0])",output],{encoding:'utf8'});
 assert.equal(amount.trim(),'1450');
 console.log('PASS: AES-256-GCM local roundtrip, random IV, key validation, tamper/wrong-key rejection, private no-overwrite output and isolated SQL restore.');
}finally{rmSync(dir,{recursive:true,force:true})}
