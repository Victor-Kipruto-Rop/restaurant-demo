import {execFileSync} from 'node:child_process';
import {writeStagingConfig,configPath} from './check-deploy.mjs';
import fs from 'node:fs';
const c=writeStagingConfig();
const wrangler=(args,opts={})=>execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js',...args,'--config',configPath],{encoding:'utf8',stdio:['ignore','pipe','inherit'],...opts});
try{
 // Resolve remote resource by name, then compare the returned ID. Never migrate a guessed ID.
 const db=JSON.parse(wrangler(['d1','info','restaurant-platform-staging','--json']));
 if(db.uuid!==c.d1_databases[0].database_id||db.name!=='restaurant-platform-staging')throw Error('Remote D1 name/ID does not match isolated staging config');
 const bucket=JSON.parse(wrangler(['r2','bucket','info','restaurant-platform-staging-media','--json']));
 if(bucket.name!=='restaurant-platform-staging-media')throw Error('Remote media bucket identity mismatch');
 // Make a provider-managed point-in-time bookmark available for recovery before migrations.
 const b=wrangler(['d1','time-travel','info','restaurant-platform-staging']);
 console.log('Pre-migration Time Travel bookmark captured:',b.trim());
 wrangler(['d1','migrations','apply','restaurant-platform-staging','--remote'],{stdio:'inherit'});
 wrangler(['deploy'],{stdio:'inherit'});
 console.log('Staging upload complete; deployment must pass external smoke tests.');
}finally{fs.rmSync(configPath,{force:true})}
