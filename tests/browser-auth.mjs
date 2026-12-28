import assert from 'node:assert/strict';
import {createHmac} from 'node:crypto';
import {chromium} from 'playwright';

function authenticator(secret){
 const abc='ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';let bits=0,b=0,bytes=[];
 for(const c of secret){b=(b<<5)|abc.indexOf(c);bits+=5;if(bits>=8){bits-=8;bytes.push((b>>bits)&255)}}
 const data=Buffer.alloc(8);data.writeBigUInt64BE(BigInt(Math.floor(Date.now()/30000)));
 const digest=createHmac('sha1',Buffer.from(bytes)).update(data).digest();return String((digest.readUInt32BE(digest[digest.length-1]&15)&0x7fffffff)%1000000).padStart(6,'0');
}

// Real browser + local HTTP + isolated database. Only the email delivery transport is simulated.
export async function verifyAuthBrowser(origin,verification){
 assert.match(origin,/^http:\/\/127\.0\.0\.1:\d+$/);
 const browser=await chromium.launch({headless:true,...(process.env.LOCAL_CHROMIUM_EXECUTABLE?{executablePath:process.env.LOCAL_CHROMIUM_EXECUTABLE,args:["--disable-dev-shm-usage","--no-sandbox"]}:{})});
 try{
  for(const viewport of [{width:1440,height:900},{width:390,height:844}]){
   const context=await browser.newContext({viewport});const page=await context.newPage();const errors=[];
   page.on('pageerror',e=>errors.push(e.message));
   const email='browser-'+viewport.width+'@example.test',password='isolated-browser-test-1234';
   await page.goto(origin+'/auth/',{waitUntil:'networkidle'});
   await page.getByRole('tab',{name:'Create account',exact:true}).click();
   await page.getByRole('heading',{name:'Join the Ember Club'}).waitFor();
   await page.getByRole('button',{name:'Phone number',exact:true}).click();
   await page.getByText('SMS verification is not configured.',{exact:false}).waitFor();
   assert.ok(await page.getByRole('button',{name:'Create account',exact:true}).isDisabled());
   await page.getByRole('button',{name:'Email address',exact:true}).click();
   await page.getByLabel('Full name').fill('Browser Fixture');
   await page.getByLabel('Email address',{exact:true}).fill(email);
   await page.getByPlaceholder('Create a strong password',{exact:true}).fill(password);
   await page.getByLabel('Confirm password',{exact:true}).fill('not-the-same-password');
   await page.getByRole('button',{name:'Create account',exact:true}).click();
   await page.getByRole('alert').getByText('Passwords do not match.').waitFor();
   await page.getByLabel('Confirm password',{exact:true}).fill(password);
   await page.getByRole('button',{name:'Create account',exact:true}).click();
   await page.getByRole('heading',{name:'Verify your contact details'}).waitFor();
   assert.ok(await page.getByRole('button',{name:/Resend code in/}).isDisabled());
   const otp=verification.get(email);assert.match(otp,/^\d{6}$/);
   await page.getByLabel('Verification code').fill(otp);
   await page.getByRole('button',{name:'Verify and continue'}).click();
   await page.getByRole('heading',{name:'Set up multi-factor authentication'}).waitFor();
   const secret=(await page.locator('.auth-secret code').textContent()).trim();assert.match(secret,/^[A-Z2-7]{32}$/);
   await page.getByLabel('Authenticator code',{exact:true}).fill(authenticator(secret));
   await page.getByRole('button',{name:'Enable MFA'}).click();
   await page.getByRole('heading',{name:'Save your recovery codes'}).waitFor();
   assert.equal(await page.locator('.auth-recovery code').count(),8);
   await page.getByRole('checkbox').check();await page.getByRole('button',{name:'Continue to my account'}).click();
   await page.waitForURL(/\/order\/?\?tab=account/);
   await page.goto(origin+'/auth/?security=1',{waitUntil:'networkidle'});
   await page.getByRole('heading',{name:'Account security'}).waitFor();
   await page.getByRole('heading',{name:'Signed-in devices'}).waitFor();
   await page.getByText('This device',{exact:true}).waitFor();
   await page.getByText('Signed in',{exact:true}).waitFor();
   await page.getByRole('button',{name:'Sign out',exact:true}).click();
   await page.getByRole('button',{name:'Confirm sign out'}).click();
   await page.getByRole('heading',{name:'Welcome back'}).waitFor();
   const profile=await page.request.get(origin+'/api/account/profile');assert.equal(profile.status(),401);
   assert.deepEqual(errors,[]);await context.close();
   console.log('PASS: authentication browser '+viewport.width+'px; mismatch validation, disabled SMS, email OTP, mandatory authenticator, recovery codes, active-session UI and sign-out. Simulated delivery only.');
  }
 } finally {await browser.close()}
}
