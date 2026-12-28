import assert from 'node:assert/strict';
import {chromium} from 'playwright';
const origin=process.env.TEST_ORIGIN||'http://127.0.0.1:8787';
if(!/^http:\/\/127\.0\.0\.1:\d+$|^https:\/\/restaurant-platform-staging\.[a-z0-9-]+\.workers\.dev$/.test(origin))throw Error('Restricted to staging/local');
const browser=await chromium.launch({headless:true,...(process.env.LOCAL_CHROMIUM_EXECUTABLE?{executablePath:process.env.LOCAL_CHROMIUM_EXECUTABLE,args:["--disable-dev-shm-usage","--no-sandbox"]}:{})});
try{
 for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
  const c=await browser.newContext({viewport});
  const p=await c.newPage();
  const errors=[];p.on('pageerror',e=>errors.push(e.message));
  await p.goto(origin+'/',{waitUntil:'networkidle'});await p.getByRole('heading',{name:/Gather/}).waitFor();await p.getByText('Flame-grilled steak',{exact:true}).waitFor();
  await p.goto(origin+'/auth/',{waitUntil:'networkidle'});await p.getByRole('tab',{name:'Sign in',exact:true}).first().waitFor();
  await p.getByRole('tab',{name:'Create account',exact:true}).first().click();await p.getByRole('heading',{name:'Join the Ember Club',exact:true}).waitFor();
  await p.goto(origin+'/order/',{waitUntil:'networkidle'});await p.getByText('Flame-grilled steak',{exact:true}).first().waitFor();
  await p.goto(origin+'/admin/',{waitUntil:'networkidle'});await p.getByText('Restaurant workspace',{exact:true}).first().waitFor();
  assert.equal(errors.length,0,'Browser page errors: '+errors.join('; '));await c.close();
  console.log('PASS: browser smoke '+viewport.width+'px; home, auth tabs, live catalog, staff access.');
 }
}finally{await browser.close()}
