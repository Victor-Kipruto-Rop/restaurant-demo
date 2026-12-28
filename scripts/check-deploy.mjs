import fs from 'node:fs';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
export const configPath='.wrangler.staging.generated.json';
export function createStagingConfig(e=process.env){
 const id=e.STAGING_D1_ID||'';
 if(!/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(id)||id==='00000000-0000-0000-0000-000000000000')throw Error('Provide the actual isolated staging D1 ID in STAGING_D1_ID');
 const origin=e.STAGING_ORIGIN||'';
 if(!/^https:\/\/restaurant-platform-staging\.[a-z0-9-]+\.workers\.dev$/.test(origin))throw Error('STAGING_ORIGIN must be the exact isolated restaurant-platform-staging workers.dev HTTPS origin');
 const release=e.RELEASE_SHA||(()=>{try{return execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim()}catch{return ''}})();
 if(!/^[a-f0-9]{40}$/i.test(release))throw Error('RELEASE_SHA must be the exact 40-character commit SHA');
 const c=JSON.parse(fs.readFileSync(new URL('../wrangler.development.jsonc',import.meta.url),'utf8'));
 c.name='restaurant-platform-staging';c.workers_dev=true;c.preview_urls=false;
 // Mirror the isolated staging dashboard's verified Issues setting; preserve enabled logs and sampling.
 c.observability={...c.observability,issues:{enabled:false}};
 c.d1_databases=[{binding:'DB',database_name:'restaurant-platform-staging',database_id:id,migrations_dir:'migrations'}];
 c.r2_buckets=[{binding:'MEDIA',bucket_name:'restaurant-platform-staging-media'}];
 c.vars={...c.vars,APP_ENV:'staging',RELEASE_SHA:release,PUBLIC_ORIGIN:origin,AUTH_PASSKEY_ENABLED:'true',PAYMENTS_ENABLED:'false',CARD_PAYMENTS_ENABLED:'false',RECEIPT_DELIVERY_ENABLED:'false',PAYHERO_CHANNEL_ID:''};
 return c;
}
// These resource identifiers were verified in the authorized staging dashboard.
export const verifiedStaging = Object.freeze({
 STAGING_D1_ID:'1419b1e0-476e-422d-b0f1-a0e49a8c067c',
 STAGING_ORIGIN:'https://restaurant-platform-staging.kiprutovictor39.workers.dev',
 CLOUDFLARE_ACCOUNT_ID:'e3e4f3c39ce525f7c3e42363edd56a32',
});
export function validateScopedStaging(e=process.env){
 for(const [name,expected] of Object.entries(verifiedStaging)){
  if(e[name]!==expected)throw Error('Scoped staging deployment rejected: '+name+' does not match verified resource');
 }
 return createStagingConfig(e);
}
export function writeStagingConfig(e=process.env){const c=createStagingConfig(e);fs.writeFileSync(configPath,JSON.stringify(c,null,2)+'\n',{mode:0o600});return c}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){writeStagingConfig();console.log('Isolated staging config generated; remote resource identity is not yet verified.')}
