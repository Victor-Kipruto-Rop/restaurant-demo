import assert from 'node:assert/strict';
import {chromium} from 'playwright';
import {pathToFileURL} from 'node:url';
const profiles=[{name:'desktop',viewport:{width:1440,height:900}},{name:'mobile',viewport:{width:390,height:844},isMobile:true,hasTouch:true,deviceScaleFactor:2}];
const stage=new Set(['https://restaurant-platform-staging.kiprutovictor39.workers.dev','https://restaurant-harvest-staging.kiprutovictor39.workers.dev']);
// Staging exercise is read-only (cart remains in local browser). Management/QR
// mutations use only isolated fresh Miniflare test data.
export async function verifyPhase03Browser(origin,fixture){
 const local=/^http:\/\/127\.0\.0\.1:\d+$/.test(origin);
 assert.ok(local||stage.has(origin));assert.ok(!fixture||local,'Fixture browser mutations must be localhost only');
 const browser=await chromium.launch({headless:true,...(local&&process.env.LOCAL_CHROMIUM_EXECUTABLE?{executablePath:process.env.LOCAL_CHROMIUM_EXECUTABLE,args:['--disable-dev-shm-usage','--no-sandbox']}:{})});
 try{for(const profile of profiles.filter(p=>!local||!process.env.PHASE03_BROWSER_PROFILE||p.name===process.env.PHASE03_BROWSER_PROFILE)){
  const {name,...contextOptions}=profile,context=await browser.newContext({...contextOptions,serviceWorkers:'block'}),page=await context.newPage(),errors=[],unexpected=[];
  page.on('pageerror',e=>errors.push(e.message));
  await context.route('**/*',async route=>{
   const req=route.request(),url=new URL(req.url());
   const localMutation=fixture&&req.method()==='POST'&&['/api/admin/items','/api/admin/catalog-photo'].includes(url.pathname);
   if(url.origin!==origin||(!['GET','HEAD'].includes(req.method())&&!localMutation)){unexpected.push(req.method()+' '+url.pathname);return route.abort()}
   return route.continue();
  });
  try{
   const go=async path=>{const response=await page.goto(origin+path,{waitUntil:'domcontentloaded'});assert.equal(response?.status(),200,path)};
   const screenshot=async label=>{if(local&&process.env.PHASE03_SCREENSHOTS==='1'){await page.evaluate(async()=>{const visible=[...document.querySelectorAll('img')].filter(i=>i.getBoundingClientRect().top<innerHeight&&i.getBoundingClientRect().bottom>0);for(const i of visible)i.loading='eager';await Promise.all(visible.map(i=>i.decode().catch(()=>{})));await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))});await page.screenshot({path:'docs/screens/phase03-local-'+label+'-'+name+'.jpg',type:'jpeg',quality:84})}};
   const layout=async label=>{const size=await page.evaluate(()=>({width:document.documentElement.clientWidth,content:document.documentElement.scrollWidth,visual:visualViewport?.width}));assert.ok(size.content<=size.width+1&&size.width<=profile.viewport.width+1,label+' overflow '+JSON.stringify(size))};
   const catalog=await (await page.request.get(origin+'/api/catalog')).json(),brand=catalog.settings.restaurant_name;
   await go('/');await page.getByRole('link',{name:brand+' home'}).waitFor();await page.getByRole('heading',{name:'Flame-grilled steak',exact:true}).waitFor();await layout('home '+name);await screenshot('home');
   assert.match(await page.title(),new RegExp(brand.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')));
   await go('/order/');await page.getByRole('heading',{name:'Flame-grilled steak',exact:true}).waitFor();const search=page.getByRole('textbox',{name:'Search dishes',exact:true});await search.fill('Flame-grilled steak');await page.waitForFunction(()=>document.querySelectorAll('.p-dish').length===1);const dish=page.locator('.p-dish').filter({has:page.getByRole('heading',{name:'Flame-grilled steak',exact:true})});await dish.waitFor();await dish.getByText('Illustrative photo',{exact:true}).waitFor();await page.waitForFunction(()=>{const i=document.querySelector('.p-dish img');return i&&i.complete&&i.naturalWidth>0});
   assert.equal(await page.locator('.p-dish').count(),1);await dish.getByText('Customize dish',{exact:true}).click();
   await dish.getByLabel('portion for Flame-grilled steak',{exact:true}).selectOption('large');
   await dish.getByRole('button',{name:'Add Flame-grilled steak',exact:true}).click();
   await dish.getByLabel('portion for Flame-grilled steak',{exact:true}).selectOption('');
   await dish.getByRole('button',{name:'Add Flame-grilled steak',exact:true}).click();
   await page.locator('.p-cart-row').nth(1).waitFor();assert.equal(await page.locator('.p-cart-row').count(),2);
   assert.ok((await page.locator('.p-cart').innerText()).includes('Large portion'));
   await screenshot('configured-cart');
   await dish.getByText('Ingredients & allergens',{exact:true}).click();await dish.getByText(/cross-contact with the kitchen/).waitFor();
   await page.getByLabel('Language',{exact:true}).selectOption('sw');await page.getByRole('heading',{name:'Steki ya kuchomwa',exact:true}).waitFor();
   await page.getByLabel('Language',{exact:true}).selectOption('en');await search.fill('');await page.getByLabel('Dietary filter').selectOption('Vegetarian');await page.getByRole('heading',{name:'Garden greens',exact:true}).waitFor();await page.getByRole('heading',{name:'Flame-grilled steak',exact:true}).waitFor({state:'hidden'});assert.equal(await page.getByRole('heading',{name:'Flame-grilled steak',exact:true}).count(),0);
   await page.getByLabel('Dietary filter').selectOption('All');const next=catalog.branches.find(x=>x.id!==catalog.branch_id);
   if(next){await page.getByLabel('Select branch',{exact:true}).selectOption(next.id);await page.getByRole('button',{name:'Add Flame-grilled steak',exact:true}).first().waitFor({state:'visible'});await page.waitForFunction(()=>!document.body.innerText.includes('Loading branch menu…'))}
   await layout('order '+name);
   if(fixture){
    await go('/table/?qr='+fixture.qr);await page.getByRole('heading',{name:'Flame-grilled steak',exact:true}).waitFor();await layout('QR initial '+name);const qrSearch=page.getByRole('textbox',{name:'Search menu'});await qrSearch.fill('steak');await qrSearch.blur();await page.waitForFunction(()=>document.querySelectorAll('.d-dish').length===1);const qrDish=page.locator('.d-dish').filter({has:page.getByRole('heading',{name:'Flame-grilled steak',exact:true})});
    const qrCustomize=qrDish.getByText('Customize dish',{exact:true});await qrCustomize.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));if(name==='mobile')await qrCustomize.tap({timeout:12000});else await qrCustomize.click({timeout:12000});await qrDish.getByLabel('portion for Flame-grilled steak').selectOption('large');const qrAdd=qrDish.getByRole('button',{name:'Add Flame-grilled steak'});await qrAdd.evaluate(el=>el.scrollIntoView({block:'center',behavior:'instant'}));if(name==='mobile')await qrAdd.tap({timeout:12000});else await qrAdd.click({timeout:12000});await page.getByText('Large portion',{exact:false}).last().waitFor();await layout('QR '+name);
    await context.addCookies([{name:'restaurant_session',value:fixture.cookie.split('=')[1],url:origin,httpOnly:true}]);
    await go('/admin/');await page.getByRole('button',{name:'Menu',exact:true}).click();await page.getByRole('heading',{name:'Menu catalog',exact:true}).waitFor();await layout('manager catalog '+name);await page.waitForFunction(()=>{const i=document.querySelector('.catalog-manager-photo img');return i&&i.complete&&i.naturalWidth>0});await screenshot('manager-catalog');
    await page.getByRole('button',{name:'Add dish',exact:true}).click();const form=page.locator('.catalog-editor');
    await form.getByLabel('Dish ID',{exact:true}).fill('browser-fixture-'+name);await form.getByLabel('English name',{exact:true}).fill('Browser fixture '+name);await form.getByLabel('English description',{exact:true}).fill('Isolated browser test dish.');await form.getByLabel('Base price (KES)',{exact:true}).fill('400');
    await form.getByLabel('Upload Dish photo',{exact:true}).setInputFiles('public/images/steak.jpg');await form.getByRole('button',{name:'Upload photo',exact:true}).click();await form.locator('.catalog-picker-preview img[src^="/api/media/"]').waitFor();
    await form.getByRole('button',{name:'Add option',exact:true}).click();await form.getByLabel('Option name',{exact:true}).fill('Extra vegetables');await form.getByLabel('Price adjustment (KES)',{exact:true}).fill('25');
    await form.getByRole('heading',{name:'Create dish',exact:true}).evaluate(el=>el.scrollIntoView({block:'start',behavior:'instant'}));await screenshot('manager-editor');await form.getByRole('button',{name:'Save dish, choices & availability',exact:true}).click();await page.getByText('Dish and catalog controls saved.',{exact:true}).waitFor();
    await page.getByRole('textbox',{name:'Search catalog'}).fill('Browser fixture '+name);const managerCard=page.locator('.catalog-manager-card').filter({has:page.getByRole('heading',{name:'Browser fixture '+name,exact:true})});
    await managerCard.getByRole('button',{name:'Edit dish',exact:true}).click();await form.getByLabel('Published and generally available').uncheck();await form.getByRole('button',{name:'Save dish, choices & availability',exact:true}).click();await managerCard.getByText(/Unpublished/).waitFor();await layout('catalog archive '+name);
   }
   assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);
   console.log('PASS: '+name+' Phase 03 browser — branded home, image labels, search, branch switch, translations, modifier cart and responsive layout'+(fixture?', QR and real local manager create/upload/edit/archive':' (read-only staging)'));
  }finally{await context.close()}
 }}finally{await browser.close()}
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href)await verifyPhase03Browser(process.env.TEST_ORIGIN);
