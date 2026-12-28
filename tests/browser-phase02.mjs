import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';

const primary='https://restaurant-platform-staging.kiprutovictor39.workers.dev';
const harvest='https://restaurant-harvest-staging.kiprutovictor39.workers.dev';
const control='https://restaurant-control-staging.kiprutovictor39.workers.dev';
const stageTargets=new Map([[primary,'ember-table'],[harvest,'harvest-table'],[control,'platform-control']]);
const profiles=[{name:'desktop',viewport:{width:1440,height:900}},{name:'mobile',viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}];

// Test only real local HTTP or the three named staging origins. No fixture
// account, real email, SMS, invitation, payment, or WebAuthn enrollment is sent.
export async function verifyPhase02Browser(origin){
 const local=/^http:\/\/127\.0\.0\.1:\d+$/.test(origin);
 assert.ok(local||stageTargets.has(origin),'Phase 02 browser tests are staging/local only');
 const browser=await chromium.launch({headless:true,...(process.env.LOCAL_CHROMIUM_EXECUTABLE?{executablePath:process.env.LOCAL_CHROMIUM_EXECUTABLE,args:["--disable-dev-shm-usage","--no-sandbox"]}:{})});
 try{
  for(const profile of profiles){
   const {name,...contextOptions}=profile;
   const context=await browser.newContext(contextOptions),page=await context.newPage();
   const errors=[],unexpected=[];
   page.on('pageerror',e=>errors.push(e.message));
   // The list endpoint uses POST for session/CSRF processing, but only reads
   // data. Deny every other POST and all cross-origin network traffic.
   await context.route('**/*',async route=>{
    const req=route.request(),url=new URL(req.url());
    if(url.origin!==origin||(!['GET','HEAD'].includes(req.method())&&!(req.method()==='POST'&&url.pathname==='/api/auth/assisted-recovery-list'))){unexpected.push(req.method()+' '+url.pathname);return route.abort()}
    return route.continue();
   });
   try{
    async function go(path){const r=await page.goto(origin+path,{waitUntil:'domcontentloaded'});assert.equal(r?.status(),200,path)}
    async function visible(role,name){await page.getByRole(role,{name,exact:true}).waitFor({state:'visible'})}
    async function layout(label){const size=await page.evaluate(()=>({width:document.documentElement.clientWidth,content:document.documentElement.scrollWidth}));assert.ok(size.content<=size.width+1,`${label}: horizontal overflow (${size.content}/${size.width})`)}
    async function api(path){const r=await page.request.get(origin+path);assert.equal(r.status(),200,path);return r.json()}
    const [tenant,config,ready]=await Promise.all([api('/api/tenant'),api('/api/auth/config'),api('/api/readyz')]);
    assert.equal(ready.ok,true);if(!local){assert.equal(tenant.id,stageTargets.get(origin));if(process.env.RELEASE_SHA)assert.equal(ready.release,process.env.RELEASE_SHA)}
    if(tenant.plane==='platform'){
     await go('/auth/?mode=register&kind=customer');await visible('heading','Platform administrator sign in');
     assert.equal(await page.getByRole('tab',{name:'Create account',exact:true}).count(),0);
     assert.equal(await page.getByRole('button',{name:'Continue with Google',exact:true}).count(),0);await layout('platform sign in');
     await go('/platform/');await page.getByRole('alert').filter({hasText:/sign.in|required/i}).waitFor();assert.match(await page.getByRole('alert').filter({hasText:/sign.in|required/i}).innerText(),/sign.in|required/i);await visible('link','Administrator sign in');await layout('platform restriction');
    }else{
     await go('/auth/');await visible('heading','Welcome back');assert.match(await page.title(),new RegExp(tenant.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
     assert.equal(await page.getByRole('button',{name:'Continue with Google',exact:true}).isEnabled(),config.google);await layout('customer sign in');
     await page.getByRole('tab',{name:'Create account',exact:true}).click();await visible('heading',tenant.name==='Ember & Table'?'Join the Ember Club':'Join '+tenant.name);
     const register=page.getByRole('button',{name:'Create account',exact:true});assert.equal(await register.isEnabled(),config.email);
     await page.getByRole('button',{name:'Phone number',exact:true}).click();await page.getByLabel('Mobile number',{exact:true}).waitFor();assert.equal(await register.isEnabled(),config.phone);
     if(!config.phone)await page.getByText('SMS verification is not configured. Choose an available verification method.',{exact:true}).waitFor();await layout('customer registration');
     await page.getByRole('button',{name:'Staff',exact:true}).click();await visible('heading','Staff sign in');assert.ok(await page.getByRole('tab',{name:'Create account',exact:true}).isDisabled());
     // A deliberately nonexistent token is required only to exercise the
     // client-side form. It is never submitted and must be removed from the URL.
     await go('/auth/?kind=staff#invite='+'0'.repeat(64));await visible('heading','Accept staff invitation');assert.equal(new URL(page.url()).hash,'');await page.getByLabel('Confirm password',{exact:true}).waitFor();await layout('invitation form');
     await go('/recovery/');await visible('heading','Assisted account recovery');await page.getByText(/24-hour waiting period/).waitFor();await page.getByRole('checkbox',{name:'I have an approved recovery request'}).check();await page.getByLabel('Recovery reference',{exact:true}).waitFor();await layout('assisted recovery');
     await go('/recovery/operators/');await visible('heading','Recovery requests');await page.getByText(/Recovery operator access required/i).waitFor({state:'visible'});assert.match(await page.getByRole('alert').filter({hasText:/Recovery operator access required/i}).innerText(),/Recovery operator access required/i);await visible('link','Staff sign in');assert.equal(await page.getByText('No active recovery requests.',{exact:true}).count(),0);assert.equal(await page.getByLabel('Fresh authenticator code',{exact:true}).count(),0);await layout('operator access denial');
     await go('/platform/');await page.getByText(/not the platform administration origin/).waitFor({state:'visible'});assert.match(await page.getByRole('alert').filter({hasText:/not the platform administration origin/}).innerText(),/not the platform administration origin/);
    }
    assert.deepEqual(unexpected,[],'Unexpected outbound or mutating requests');assert.deepEqual(errors,[],'Browser JavaScript exceptions');
    console.log(`PASS: ${name} Phase 02 browser — ${tenant.id}, provider gates, role separation, recovery and no horizontal overflow on checked pages; no account or provider actions.`);
   }finally{await context.close()}
  }
 }finally{await browser.close()}
}

if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 const targets=process.argv.includes('--all-staging')?[primary,harvest,control]:[process.env.TEST_ORIGIN||'http://127.0.0.1:8787'];
 if(process.argv.includes('--all-staging'))assert.match(process.env.RELEASE_SHA||'',/^[a-f0-9]{40}$/,'Exact release required for three-Worker verification');
 for(const origin of targets)await verifyPhase02Browser(origin);
}
