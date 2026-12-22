import {execFileSync} from 'node:child_process';
import {validateScopedStaging,writeStagingConfig,configPath} from './check-deploy.mjs';
import fs from 'node:fs';
// D1 migrations are independently administered and verified before upload.
// A scoped Individual Workers Editor token must never be used for D1/R2 API calls.
validateScopedStaging();
if(!process.env.CLOUDFLARE_API_TOKEN)throw Error('Scoped staging Worker deployment credential required');
writeStagingConfig();
try{
 execFileSync(process.execPath,['node_modules/wrangler/bin/wrangler.js','deploy','--config',configPath],{stdio:'inherit'});
 console.log('Scoped staging upload complete; release is not accepted until external readiness and smoke checks pass.');
}finally{fs.rmSync(configPath,{force:true})}
