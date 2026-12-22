import {execFileSync} from 'node:child_process';
import {createCipheriv,randomBytes} from 'node:crypto';
import {mkdtempSync,readFileSync,writeFileSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {validateScopedStaging,writeStagingConfig,configPath} from './check-deploy.mjs';
validateScopedStaging();
const key=Buffer.from(process.env.STAGING_BACKUP_KEY||'','base64');
if(key.length!==32)throw Error('Provide STAGING_BACKUP_KEY (32 random bytes, base64; securely retained outside repository)');
const c=writeStagingConfig(),dir=mkdtempSync(join(tmpdir(),'restaurant-staging-backup-'));
const wrangler=(args)=>execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js',...args,'--config',configPath],{encoding:'utf8',stdio:['ignore','pipe','inherit']});
try{
 const db=JSON.parse(wrangler(['d1','info','restaurant-platform-staging','--json']));
 if(db.uuid!==c.d1_databases[0].database_id||db.name!=='restaurant-platform-staging')throw Error('Remote database mismatch');
 const bucket=JSON.parse(wrangler(['r2','bucket','info','restaurant-platform-staging-backups','--json']));
 if(bucket.name!=='restaurant-platform-staging-backups')throw Error('Remote backup bucket mismatch');
 const plain=join(dir,'backup.sql'),encrypted=join(dir,'backup.enc');
 wrangler(['d1','export','restaurant-platform-staging','--remote','--output',plain]);
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv),data=Buffer.concat([cipher.update(readFileSync(plain)),cipher.final()]);
 writeFileSync(encrypted,Buffer.concat([Buffer.from('ETB1'),iv,cipher.getAuthTag(),data]),{mode:0o600});
 const keyName='snapshots/'+new Date().toISOString().replace(/[:.]/g,'-')+'.enc';
 wrangler(['r2','object','put','restaurant-platform-staging-backups/'+keyName,'--file',encrypted,'--remote']);
 console.log('Encrypted staging snapshot uploaded:',keyName);
}finally{rmSync(dir,{recursive:true,force:true});rmSync(configPath,{force:true})}
