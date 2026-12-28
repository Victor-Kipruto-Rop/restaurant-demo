/// <reference types="@cloudflare/workers-types" />
// The caller passes the already-resolved, origin-bound tenant environment.
type Row=Record<string,any>;
type Env={DB:D1Database;MEDIA?:R2Bucket};
export class CatalogError extends Error {constructor(public status:number,message:string){super(message)}}
const bad=(status:number,message:string):never=>{throw new CatalogError(status,message)};
const str=(v:unknown,max:number,required=false)=>{if(v===undefined||v===null)v='';if(typeof v!=='string'||v.length>max)bad(400,'Invalid catalog text');const s=(v as string).trim();if(required&&!s)bad(400,'Required catalog field missing');return s};
const id=(v:unknown)=>{const s=str(v,80,true);if(!/^[a-z0-9][a-z0-9-]*$/.test(s))bad(400,'Invalid catalog identifier');return s};
const num=(v:unknown,min:number,max:number)=>{if(typeof v!=='number'&&typeof v!=='string'||typeof v==='string'&&!/^[-]?\d+$/.test(v))bad(400,'Invalid catalog number');const n=Number(v);if(!Number.isSafeInteger(n)||n<min||n>max)bad(400,'Invalid catalog number');return n};
const bool=(v:unknown,defaultValue=true)=>{if(v===undefined)return defaultValue?1:0;if(v===true||v===1)return 1;if(v===false||v===0)return 0;return bad(400,'Invalid availability value')};
const kinds=['variant','portion','addon','combo'];
const mediaPattern=/^\/api\/media\/([a-f0-9-]{36})$/;
const mediaId=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/;
const photoNames=new Set(['steak','burger','salad','coffee','cake','interior','samosas','vegetable-samosas','chicken-wings','garlic-mushrooms','tomato-soup','nyamachoma','tilapia','beef-stew','matoke','githeri','pilau','mukimo','kienyeji-chicken','grilled-chicken','pork-ribs','chicken-burger','fish-and-chips','alfredo','pasta-primavera','margherita','chicken-pizza','caesar-salad','avocado-salad','fruit-bowl','chapati','ugali','masala-fries','sukuma','steamed-rice','cheesecake','brownie','ice-cream','pancakes','omelette','full-breakfast','mandazi','kenyan-chai','black-coffee','mango-juice','passion-juice','mint-lemonade','vanilla-shake','water']);
const query=async(e:Env,sql:string,...v:any[])=>await e.DB.prepare(sql).bind(...v).first<Row>();
const all=async(e:Env,sql:string,...v:any[])=> (await e.DB.prepare(sql).bind(...v).all<Row>()).results;
const asObject=(v:unknown):Row=>{if(!v||typeof v!=='object'||Array.isArray(v))bad(400,'Invalid catalog entry');return v as Row};
export async function validatePhoto(e:Env,v:unknown){
 const value=str(v,160);if(!value)return {image:'',image_origin:'illustrative'};
 const match=value.match(mediaPattern);
 if(match&&mediaId.test(match[1])){
  const record=await query(e,'SELECT origin FROM catalog_media WHERE id=?',match[1]);if(!record)bad(400,'Photo is not in this restaurant media library');
  return {image:value,image_origin:record!.origin};
 }
 const local=value.match(/^\/images\/([a-z0-9-]+)\.jpg$/);
 if(!local||!photoNames.has(local[1]))bad(400,'Choose a catalog photo or upload an image');
 return {image:value,image_origin:'illustrative'};
}
export function isScheduled(r:Row,now=new Date()){
 const local=new Date(now.getTime()+3*3600000),day=local.getUTCDay(),minute=local.getUTCHours()*60+local.getUTCMinutes();
 const active=(d:number)=>Boolean(r.days_mask&(1<<d));
 if(r.start_minute<r.end_minute)return active(day)&&minute>=r.start_minute&&minute<r.end_minute;
 return (minute>=r.start_minute&&active(day))||(minute<r.end_minute&&active((day+6)%7));
}
export async function catalogItems(e:Env,branchId:string|null,admin=false,now=new Date()):Promise<Row[]>{
 // One D1 batch is a single transaction: menu changes and rule/option reads
 // cannot produce a mixed catalog revision.
 const result=await e.DB.batch<Row>([
  e.DB.prepare('SELECT * FROM menu_items'+(admin?'':' WHERE available=1')+' ORDER BY special DESC,name'),
  e.DB.prepare('SELECT * FROM menu_options'+(admin?'':' WHERE available=1')+' ORDER BY kind,name'),
  admin?e.DB.prepare('SELECT * FROM menu_branch_rules'):e.DB.prepare('SELECT * FROM menu_branch_rules WHERE branch_id=?').bind(branchId)
 ]);
 const opts=new Map<string,Row[]>(), rules=new Map<string,Row[]>();
 for(const a of result[1].results){const item=opts.get(a.item_id)||[];item.push(a);opts.set(a.item_id,item)}
 for(const a of result[2].results){const item=rules.get(a.item_id)||[];item.push(a);rules.set(a.item_id,item)}
 return result[0].results.map(m=>{
  const options=opts.get(m.id)||[],branchRules=rules.get(m.id)||[];
  if(admin)return {...m,options,branch_rules:branchRules};
  const r=branchRules[0],price=r?.price??m.price;
  const reason=!branchId?'No active branch':r?.available===0?'Sold out at this branch':r&&!isScheduled(r,now)?'Not available at this time':'';
  return {...m,price,orderable:!reason,availability_reason:reason,options:options.map(({id,kind,name,name_sw,description,allergens,price_delta})=>({id,kind,name,name_sw,description,allergens,price_delta}))};
 });
}
function cleanOptions(raw:unknown){
 if(!Array.isArray(raw)||raw.length>20)bad(400,'A dish may have at most 20 options');
 const seen=new Set<string>();
 return (raw as unknown[]).map(v=>{
  const a=asObject(v),key=id(a.id);if(seen.has(key))bad(400,'Duplicate menu option');seen.add(key);
  if(!kinds.includes(a.kind))bad(400,'Invalid option type');
  return {id:key,kind:a.kind,name:str(a.name,80,true),name_sw:str(a.name_sw,80),description:str(a.description,200),allergens:str(a.allergens,200),price_delta:num(a.price_delta,-100000,100000),available:bool(a.available)};
 });
}
function cleanRules(raw:unknown){
 if(!Array.isArray(raw)||raw.length>30)bad(400,'Too many branch rules');
 const seen=new Set<string>();
 return (raw as unknown[]).map(v=>{
  const a=asObject(v),branch_id=id(a.branch_id);if(seen.has(branch_id))bad(400,'Duplicate branch rule');seen.add(branch_id);
  const start_minute=num(a.start_minute??0,0,1439),end_minute=num(a.end_minute??1440,0,1440);if(start_minute===end_minute)bad(400,'Start and end time must differ');
  return {branch_id,price:a.price===null||a.price===''||a.price===undefined?null:num(a.price,1,100000),available:bool(a.available),days_mask:num(a.days_mask??127,1,127),start_minute,end_minute};
 });
}
export async function saveCatalogItem(e:Env,b:Row){
 const key=id(b.id),old=await query(e,'SELECT * FROM menu_items WHERE id=?',key);
 const patch=b.expected_revision!==undefined;
 if(patch&&b.expected_revision===null&&old)bad(409,'This dish ID already exists');
 if(patch&&b.expected_revision!==null&&(!old||num(b.expected_revision,0,2147483647)!==old.catalog_revision))bad(409,'Menu changed. Refresh before saving.');
 // Older callers can still make the original basic edit without clearing the
 // expanded metadata or modifiers. Full editor requires a revision.
 if(!patch&&(b.options!==undefined||b.branch_rules!==undefined))bad(400,'Catalog revision required');
 const photo=await validatePhoto(e,b.image??old?.image??'');
 const item={name:str(b.name,120,true),description:str(b.description,500,true),category:str(b.category,60,true),dietary:str(b.dietary,150),price:num(b.price,1,100000),...photo,available:bool(b.available),special:bool(b.special,false),name_sw:str(b.name_sw??old?.name_sw,120),description_sw:str(b.description_sw??old?.description_sw,500),ingredients:str(b.ingredients??old?.ingredients,500),allergens:str(b.allergens??old?.allergens,400)};
 const options=b.options!==undefined?cleanOptions(b.options):null,rules=b.branch_rules!==undefined?cleanRules(b.branch_rules):null;
 if(rules){const branchIds=new Set((await all(e,'SELECT id FROM branches')).map(a=>a.id));if(rules.some(r=>!branchIds.has(r.branch_id)))bad(400,'Choose a valid restaurant branch')}
 // Check price extremes across both base and branch overrides. A combination
 // of at most eight choices can never produce a non-positive or excessive price.
 const liveOptions=(options??(old?await all(e,'SELECT * FROM menu_options WHERE item_id=?',key):[])).filter(o=>o.available===1);
 const liveRules=rules??(old?await all(e,'SELECT * FROM menu_branch_rules WHERE item_id=?',key):[]);
 const minDeltas=liveOptions.filter(o=>o.kind==='addon').map(o=>o.price_delta);
 const maxDeltas=[...minDeltas];
 for(const kind of kinds.filter(k=>k!=='addon')){const group=liveOptions.filter(o=>o.kind===kind).map(o=>o.price_delta);minDeltas.push(Math.min(0,...group));maxDeltas.push(Math.max(0,...group))}
 const minDelta=minDeltas.filter(x=>x<0).sort((a,b)=>a-b).slice(0,8).reduce((a,b)=>a+b,0);
 const maxDelta=maxDeltas.filter(x=>x>0).sort((a,b)=>b-a).slice(0,8).reduce((a,b)=>a+b,0);
 if([item.price,...liveRules.map(r=>r.price??item.price)].some(p=>p+minDelta<1||p+maxDelta>100000))bad(400,'An option combination would have an invalid price. Adjust the base, branch or option prices.');
 const columns=Object.keys(item),values=Object.values(item),bind=e.DB.prepare('INSERT INTO menu_items(id,'+columns.join(',')+') VALUES('+Array(columns.length+1).fill('?').join(',')+')'+(patch&&b.expected_revision===null?'':' ON CONFLICT(id) DO UPDATE SET '+columns.map(c=>c+'=excluded.'+c).join(','))).bind(key,...values);
 const commands:D1PreparedStatement[]=[];
 if(patch&&b.expected_revision!==null){
  // CHECK causes whole batch rollback on stale update, not a 0-row conditional
  // followed by destructive option changes.
  commands.push(e.DB.prepare('UPDATE menu_items SET catalog_revision=CASE WHEN catalog_revision=? THEN catalog_revision ELSE -1 END WHERE id=?').bind(b.expected_revision,key));
 }
 commands.push(bind);
 if(options){
  commands.push(e.DB.prepare('DELETE FROM menu_options WHERE item_id=?').bind(key));
  for(const o of options)commands.push(e.DB.prepare('INSERT INTO menu_options(item_id,id,kind,name,name_sw,description,allergens,price_delta,available) VALUES(?,?,?,?,?,?,?,?,?)').bind(key,o.id,o.kind,o.name,o.name_sw,o.description,o.allergens,o.price_delta,o.available));
 }
 if(rules){
  commands.push(e.DB.prepare('DELETE FROM menu_branch_rules WHERE item_id=?').bind(key));
  for(const r of rules)commands.push(e.DB.prepare('INSERT INTO menu_branch_rules(item_id,branch_id,price,available,days_mask,start_minute,end_minute) VALUES(?,?,?,?,?,?,?)').bind(key,r.branch_id,r.price,r.available,r.days_mask,r.start_minute,r.end_minute));
 }
 try{await e.DB.batch(commands)}catch(err){if(/CHECK constraint failed.*catalog_revision|UNIQUE constraint failed.*menu_items.id/i.test(String(err)))bad(409,'Menu changed. Refresh before saving.');throw err}
 return {ok:true};
}
export async function priceOrder(e:Env,branchId:string,raw:unknown){
 if(!Array.isArray(raw)||!raw.length||raw.length>30)bad(400,'Choose menu items');
 const available=new Map((await catalogItems(e,branchId)).map(m=>[m.id,m]));
 const seen=new Set<string>(),lines:Row[]=[];let subtotal=0;
 for(const r of raw as unknown[]){
  const item=asObject(r),key=id(item.id),dish=available.get(key);
  if(!dish||!dish.orderable)bad(409,'A menu item is no longer available at this branch');
  const m=dish!;const qty=num(item.quantity,1,20);
  // Optional revision supplied by modern UI prevents silent checkout with
  // newly edited prices. The database guard also protects against races.
  if(item.catalog_revision!==undefined&&num(item.catalog_revision,0,2147483647)!==m.catalog_revision)bad(409,'Menu changed. Refresh your cart before ordering.');
  const selected=item.modifiers??[];if(!Array.isArray(selected)||selected.length>8)bad(400,'Invalid menu options');
  const ids=(selected as unknown[]).map(id).sort();if(new Set(ids).size!==ids.length)bad(400,'Duplicate menu option');
  const chosen:Row[]=[];const groups=new Set<string>();let price=m.price;
  for(const mod of ids){
   const option=m.options.find((o:Row)=>o.id===mod);if(!option)bad(409,'A selected menu option is unavailable');
   if(option!.kind!=='addon'&&groups.has(option!.kind))bad(400,'Choose only one option per type');
   groups.add(option!.kind);price+=option!.price_delta;chosen.push({id:option!.id,kind:option!.kind,name:option!.name,price_delta:option!.price_delta,allergens:option!.allergens});
  }
  if(price<1||price>100000)bad(409,'Invalid configured menu price');
  const signature=key+'|'+ids.join(',');
  if(seen.has(signature))bad(400,'Duplicate item configuration');seen.add(signature);
  // Preserve the legacy item key for ordinary lines, while different options
  // on the same menu item can be separate immutable order lines.
  const lineId=ids.length?key+'~'+ids.join('~'):key;
  const name=m.name+(chosen.length?' · '+chosen.map(o=>o.name).join(' · '):'');
  subtotal+=price*qty;lines.push({id:lineId,menu_item_id:key,revision:m.catalog_revision,name,price,base_price:m.price,modifier_snapshot:JSON.stringify(chosen),qty,customization:str(item.customization,200)});
 }
 return {lines,subtotal};
}
const maxImage=1572864;
const u16=(b:Uint8Array,o:number)=>b[o]*256+b[o+1];
const u32=(b:Uint8Array,o:number)=>b[o]*16777216+b[o+1]*65536+b[o+2]*256+b[o+3];
const le32=(b:Uint8Array,o:number)=>b[o]+b[o+1]*256+b[o+2]*65536+b[o+3]*16777216;
const ascii=(b:Uint8Array,o:number,n:number)=>String.fromCharCode(...b.subarray(o,o+n));
export function rasterInfo(b:Uint8Array){
 let content_type='',width=0,height=0;
 if(b.length>=33&&u32(b,0)===0x89504e47&&u32(b,4)===0x0d0a1a0a&&u32(b,8)===13&&ascii(b,12,4)==='IHDR'&&ascii(b,b.length-8,4)==='IEND'){
  content_type='image/png';width=u32(b,16);height=u32(b,20);
 }else if(b.length>=20&&b[0]===255&&b[1]===216&&b[b.length-2]===255&&b[b.length-1]===217){
  content_type='image/jpeg';
  for(let o=2;o+4<b.length;){if(b[o]!==255)break;while(b[o]===255)o++;const marker=b[o++];if(marker===0xda||marker===0xd9)break;const length=u16(b,o);if(length<2||o+length>b.length)break;if([0xc0,0xc1,0xc2,0xc3].includes(marker)&&length>=8){height=u16(b,o+3);width=u16(b,o+5);break}o+=length}
 }else if(b.length>=30&&ascii(b,0,4)==='RIFF'&&le32(b,4)+8===b.length&&ascii(b,8,4)==='WEBP'&&le32(b,16)+20<=b.length){
  content_type='image/webp';const chunk=ascii(b,12,4);
  if(chunk==='VP8X'&&le32(b,16)===10&&!(b[20]&2)){width=1+b[24]+b[25]*256+b[26]*65536;height=1+b[27]+b[28]*256+b[29]*65536}
  else if(chunk==='VP8 '&&b[23]===0x9d&&b[24]===1&&b[25]===0x2a){width=(b[26]+b[27]*256)&0x3fff;height=(b[28]+b[29]*256)&0x3fff}
  else if(chunk==='VP8L'&&b[20]===0x2f){width=1+(b[21]|((b[22]&0x3f)<<8));height=1+((b[22]>>6)|(b[23]<<2)|((b[24]&15)<<10))}
 }
 if(!content_type||!width||!height||width>4096||height>4096||width*height>16000000)bad(400,'Invalid or unsupported photo (JPEG, PNG or still WebP; max 4096 px)');
 return {content_type,width,height};
}
async function boundedBody(req:Request){
 if(Number(req.headers.get('content-length')||0)>maxImage)bad(413,'Photo exceeds 1.5 MiB');
 if(!req.body)bad(400,'Choose a photo');
 const reader=req.body!.getReader(),chunks:Uint8Array[]=[];let size=0;
 try{for(;;){const c=await reader.read();if(c.done)break;size+=c.value.length;if(size>maxImage){await reader.cancel();bad(413,'Photo exceeds 1.5 MiB')}chunks.push(c.value)}}finally{reader.releaseLock()}
 if(!size)bad(400,'Choose a photo');
 const bytes=new Uint8Array(size);let offset=0;for(const c of chunks){bytes.set(c,offset);offset+=c.length}return bytes;
}
export async function uploadPhoto(e:Env,req:Request,actor:Row){
 if(!e.MEDIA)bad(503,'Photo storage is unavailable');
 const origin=req.headers.get('x-photo-origin');if(origin!=='illustrative'&&origin!=='restaurant')bad(400,'Specify the photo source');
 const count=await query(e,'SELECT COUNT(*) count FROM catalog_media');if(Number(count?.count)>=500)bad(409,'Restaurant photo library limit reached');
 const bytes=await boundedBody(req),info=rasterInfo(bytes);
 if(req.headers.get('content-type')!==info.content_type)bad(400,'Photo format does not match the file type');
 const key=crypto.randomUUID();await e.MEDIA!.put('catalog/'+key,bytes,{httpMetadata:{contentType:info.content_type}});
 try{await e.DB.prepare('INSERT INTO catalog_media(id,content_type,byte_size,width,height,origin,created_at,uploaded_by) VALUES(?,?,?,?,?,?,?,?)').bind(key,info.content_type,bytes.byteLength,info.width,info.height,origin,Date.now(),actor.id).run()}
 catch(err){await e.MEDIA!.delete('catalog/'+key);throw err}
 return {image:'/api/media/'+key,image_origin:origin,width:info.width,height:info.height};
}
export async function servePhoto(e:Env,key:string,staff:boolean){
 if(!mediaId.test(key)||!e.MEDIA)bad(404,'Photo not found');
 const rec=await query(e,'SELECT content_type FROM catalog_media WHERE id=?',key);if(!rec)bad(404,'Photo not found');
 const url='/api/media/'+key;
 if(!staff&&!await query(e,"SELECT 1 FROM menu_items WHERE image=? AND available=1 UNION ALL SELECT 1 FROM settings WHERE key IN ('hero_image','story_image') AND value=? LIMIT 1",url,url))bad(404,'Photo not found');
 const object=await e.MEDIA!.get('catalog/'+key);if(!object)bad(404,'Photo not found');
 return new Response(object!.body,{headers:{'content-type':rec!.content_type,'cache-control':'private, no-store','x-content-type-options':'nosniff','content-security-policy':"default-src 'none'; sandbox",'cross-origin-resource-policy':'same-origin'}});
}
export async function photoLibrary(e:Env){
 const photos=await all(e,'SELECT id,content_type,width,height,origin,created_at FROM catalog_media ORDER BY created_at DESC LIMIT 500');
 return photos.map(p=>({...p,image:'/api/media/'+p.id}));
}
