import fs from 'node:fs';
import {execFileSync} from 'node:child_process';
import {pathToFileURL} from 'node:url';
import {verifiedStaging,validateScopedStaging} from './check-deploy.mjs';

const marker='.phase01-build-verification.json';
export function nativeEnvironment(e,head){
 if(e.WORKERS_CI!=='1'||e.WORKERS_CI_BRANCH!=='feature/restaurant-platform')throw Error('Only native Cloudflare staging builds are authorized');
 const sha=e.WORKERS_CI_COMMIT_SHA;
 if(!/^[a-f0-9]{40}$/.test(sha||'')||sha!==head)throw Error('Build does not match checked-out commit');
 if(!/^[a-zA-Z0-9-]{8,}$/.test(e.WORKERS_CI_BUILD_UUID||''))throw Error('Missing Cloudflare build identifier');
 for(const [name,value] of Object.entries(verifiedStaging))if(e[name]&&e[name]!==value)throw Error('Staging resource mismatch: '+name);
 const env={...e,...verifiedStaging,RELEASE_SHA:sha,NEXT_PUBLIC_SITE_ORIGIN:verifiedStaging.STAGING_ORIGIN};
 validateScopedStaging(env);
 return env;
}
async function retryReady(origin,timeout=90000,release){
 const end=Date.now()+timeout;
 while(Date.now()<end){
  try{
   const r=await fetch(origin+'/api/readyz',{signal:AbortSignal.timeout(5000)});
   if(r.ok){const j=await r.json();if(j.ok&&(!release||j.release===release))return;}
  }catch{}
  await new Promise(r=>setTimeout(r,2000));
 }
 throw Error('Readiness timed out: '+origin);
}
async function main(){
 const mode=process.argv[2],head=execFileSync('git',['rev-parse','HEAD'],{encoding:'utf8'}).trim();
 const env=nativeEnvironment(process.env,head);
 const evidence={commit:head,build:env.WORKERS_CI_BUILD_UUID};
 const run=(cmd,args=[],extra={})=>execFileSync(cmd,args,{env:{...env,...extra},stdio:'inherit'});
 if(mode==='verify'){
  fs.rmSync(marker,{force:true});
  for(const task of ['typecheck','test:platform','test:phase01','build:platform'])run('npm',['run',task]);
  run(process.execPath,['tests/assets.mjs']);
  // Browser installation is required; failure stops the build. No provider calls.
  run('npm',['install','--no-save','--package-lock=false','playwright@1.62.0']);
  run('npx',['playwright','install','chromium']);
  // Fresh native Miniflare HTTP server uses the exact local asset configuration.
  // Avoid Wrangler's host-network discovery and never contact remote bindings in preflight.
  run(process.execPath,['tests/local-http.mjs','--browser']);
  fs.writeFileSync(marker,JSON.stringify(evidence),{mode:0o600});
  console.log('PASS: Cloudflare pre-deployment verification for '+head);
 }else if(mode==='deploy'){
  const previous=JSON.parse(fs.readFileSync(marker,'utf8'));
  if(previous.commit!==evidence.commit||previous.build!==evidence.build)throw Error('A passing verification from this exact build is required');
  run('npm',['run','deploy:staging']);
  await retryReady(env.STAGING_ORIGIN,90000,head);
  run('npm',['run','test:smoke'],{TEST_ORIGIN:env.STAGING_ORIGIN});
  run(process.execPath,['tests/browser-smoke.mjs'],{TEST_ORIGIN:env.STAGING_ORIGIN});
  run(process.execPath,['tests/browser-phase02.mjs'],{TEST_ORIGIN:env.STAGING_ORIGIN});
  run(process.execPath,['tests/browser-phase03.mjs'],{TEST_ORIGIN:env.STAGING_ORIGIN});
 }else throw Error('Expected verify or deploy');
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await main();
