import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
// Verified new staging-only resources; no wildcard or production target is accepted.
const account='e3e4f3c39ce525f7c3e42363edd56a32';
const primary='https://restaurant-platform-staging.kiprutovictor39.workers.dev';
const targets={harvest:{name:'restaurant-harvest-staging',database:'b20ea3f2-64b8-47b6-9ba4-8bbbed45b277',identity:'harvest-table',plane:'restaurant',media:'restaurant-harvest-staging-media'},control:{name:'restaurant-control-staging',database:'11fbd4cd-82a2-4864-9473-a965359ada17',identity:'platform-control',plane:'platform'}};
const target=targets[process.argv[2]],sha=process.env.RELEASE_SHA;
if(!target||process.env.CLOUDFLARE_ACCOUNT_ID!==account||!process.env.CLOUDFLARE_API_TOKEN||!/^[a-f0-9]{40}$/.test(sha||''))throw Error('Exact staged resource, account, release and the corresponding short-lived scoped token required');
const origin='https://'+target.name+'.kiprutovictor39.workers.dev';
const c=JSON.parse(fs.readFileSync('wrangler.development.jsonc','utf8'));
c.name=target.name;c.workers_dev=true;c.preview_urls=false;c.observability={...c.observability,issues:{enabled:false}};
c.d1_databases=[{binding:'DB',database_name:target.name,database_id:target.database,migrations_dir:'migrations'}];
c.r2_buckets=target.media?[{binding:'MEDIA',bucket_name:target.media}]:[];
c.vars={...c.vars,APP_ENV:'staging',RELEASE_SHA:sha,PUBLIC_ORIGIN:origin,APP_PLANE:target.plane,PRIMARY_TENANT_ID:target.identity,AUTH_PASSKEY_ENABLED:'true',AUTH_EMAIL_ENABLED:'true',AUTH_SMS_ENABLED:'false',AUTH_GOOGLE_ENABLED:'false',PAYMENTS_ENABLED:'false',CARD_PAYMENTS_ENABLED:'false',RECEIPT_DELIVERY_ENABLED:'false',PAYHERO_CHANNEL_ID:''};
if(target.plane==='platform'){c.assets.run_worker_first=['/*'];c.vars.PLATFORM_ALLOWED_TENANTS=JSON.stringify([{id:'ember-table',origin:primary,binding:'PLATFORM_HEALTH_EMBER'},{id:'harvest-table',origin:'https://restaurant-harvest-staging.kiprutovictor39.workers.dev',binding:'PLATFORM_HEALTH_HARVEST'}]);c.services=[{binding:'PLATFORM_HEALTH_EMBER',service:'restaurant-platform-staging'},{binding:'PLATFORM_HEALTH_HARVEST',service:'restaurant-harvest-staging'}];}
const path='.wrangler.phase02-'+process.argv[2]+'.generated.json';fs.writeFileSync(path,JSON.stringify(c,null,2),{mode:0o600});
try{const args=['node_modules/wrangler/bin/wrangler.js'];const sub=process.argv[3];if(sub==='secrets'){const secrets=process.env.PHASE02_SECRET_FILE;if(!secrets||!fs.existsSync(secrets))throw Error('Provide a private, ephemeral secrets JSON file');execFileSync(process.execPath,[...args,'secret','bulk',secrets,'--config',path],{stdio:'inherit'});}else{if(sub)throw Error('Invalid operation');execFileSync(process.execPath,[...args,'deploy','--config',path],{stdio:'inherit'});}}finally{fs.rmSync(path,{force:true})}
