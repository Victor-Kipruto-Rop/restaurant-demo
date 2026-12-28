'use client';
import {useEffect,useState} from 'react';
import {Plus,Search,Upload,Image as ImageIcon,X,Save,RefreshCw} from 'lucide-react';
import {request,kes} from '../api-client';
import {MenuPhoto,menuCategories} from '../menu-photo';
type Row=Record<string,any>;
const emptyDish=()=>({id:'',name:'',name_sw:'',description:'',description_sw:'',category:'Mains',dietary:'',ingredients:'',allergens:'',price:100,image:'',image_origin:'illustrative',available:true,special:false,options:[],branch_rules:[],catalog_revision:null});
const seedPhotos=['steak','burger','salad','coffee','cake','interior','samosas','vegetable-samosas','chicken-wings','garlic-mushrooms','tomato-soup','nyamachoma','tilapia','beef-stew','matoke','githeri','pilau','mukimo','kienyeji-chicken','grilled-chicken','pork-ribs','chicken-burger','fish-and-chips','alfredo','pasta-primavera','margherita','chicken-pizza','caesar-salad','avocado-salad','fruit-bowl','chapati','ugali','masala-fries','sukuma','steamed-rice','cheesecake','brownie','ice-cream','pancakes','omelette','full-breakfast','mandazi','kenyan-chai','black-coffee','mango-juice','passion-juice','mint-lemonade','vanilla-shake','water'];
const clock=(minutes:number)=>String(Math.floor(minutes%1440/60)).padStart(2,'0')+':'+String(minutes%60).padStart(2,'0');
const minute=(value:string)=>Number(value.slice(0,2))*60+Number(value.slice(3,5));
const days=['Sun','Mon','Tue','Wed','Thu','Fri','Sat'];
function Field({label,value,onChange,required=false,multiline=false,type='text',maxLength,min,max,readOnly=false}:{label:string;value:any;onChange:(v:string)=>void;required?:boolean;multiline?:boolean;type?:string;maxLength?:number;min?:number;max?:number;readOnly?:boolean}){
 return <label>{label}{multiline?<textarea value={value??''} onChange={e=>onChange(e.target.value)} maxLength={maxLength} required={required} rows={3}/>:<input type={type} value={value??''} onChange={e=>onChange(e.target.value)} required={required} maxLength={maxLength} min={min} max={max} readOnly={readOnly}/>}</label>;
}
function PhotoPicker({label,value,media,onChange,onMedia}:{label:string;value:string;media:Row[];onChange:(url:string,origin:string)=>void;onMedia:(m:Row)=>void}){
 const [source,setSource]=useState('illustrative'),[file,setFile]=useState<File|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const staticOptions=seedPhotos.map(id=>({image:'/images/'+id+'.jpg',label:id.replaceAll('-',' '),origin:'illustrative'}));
 const uploaded=media.map(p=>({image:p.image,label:'Uploaded · '+p.width+' × '+p.height+' · '+p.origin,origin:p.origin}));
 const choices=[...staticOptions,...uploaded];
 async function upload(){
  if(!file)return;setBusy(true);setError('');
  try{
   if(!['image/jpeg','image/png','image/webp'].includes(file.type)||file.size>1572864)throw Error('Choose a JPEG, PNG or WebP no larger than 1.5 MiB.');
   const r=await fetch('/api/admin/catalog-photo',{method:'POST',credentials:'same-origin',headers:{'content-type':file.type,'x-photo-origin':source},body:file});
   const data=await r.json() as Row;if(!r.ok)throw Error(data.error||'Upload failed');
   onMedia({...data,origin:data.image_origin});onChange(data.image,data.image_origin);setFile(null);
  }catch(e){setError(e instanceof Error?e.message:'Upload failed')}finally{setBusy(false)}
 }
 return <div className="catalog-photo-picker"><div className="catalog-picker-preview">{value?<img src={value} alt={label}/>:<ImageIcon size={32}/>}</div><div className="catalog-picker-controls"><label>{label}<select value={value||''} onChange={e=>{const v=e.target.value;onChange(v,choices.find(p=>p.image===v)?.origin||'illustrative')}}><option value="">No photo</option>{value&&!choices.some(p=>p.image===value)&&<option value={value}>Current photo</option>}<optgroup label="Illustrative menu & restaurant images">{staticOptions.map(p=><option key={p.image} value={p.image}>{p.label}</option>)}</optgroup><optgroup label="Restaurant media library">{uploaded.map(p=><option key={p.image} value={p.image}>{p.label}</option>)}</optgroup></select></label><label>Photo source<select value={source} onChange={e=>setSource(e.target.value)}><option value="illustrative">Illustrative / generated</option><option value="restaurant">Actual restaurant photo with rights to publish</option></select></label><div className="catalog-upload"><input type="file" accept="image/jpeg,image/png,image/webp" aria-label={'Upload '+label} onChange={e=>setFile(e.target.files?.[0]||null)}/><button type="button" className="p-secondary" disabled={!file||busy} onClick={upload}><Upload size={16}/>{busy?'Uploading…':'Upload photo'}</button></div><small>{file&&<span>{file.name} · </span>}JPEG, PNG, still WebP · up to 1.5 MiB. Only use a matching dish or an authentic restaurant-owned image.</small>{error&&<p className="p-alert error" role="alert">{error}</p>}</div></div>
}
export function CatalogManager(){
 const [data,setData]=useState<{items:Row[];branches:Row[];media:Row[]}|null>(null),[edit,setEdit]=useState<Row|null>(null),[search,setSearch]=useState(''),[filter,setFilter]=useState('all'),[busy,setBusy]=useState(false),[notice,setNotice]=useState(''),[error,setError]=useState('');
 async function load(){try{setData(await request('admin/catalog'));setError('')}catch(e){setError(e instanceof Error?e.message:'Unable to load catalog')}}
 useEffect(()=>{load()},[]);
 const update=(k:string,v:any)=>setEdit(old=>old?{...old,[k]:v}:old);
 const addMedia=(media:Row)=>setData(old=>old?{...old,media:[media,...old.media]}:old);
 const updateOption=(i:number,k:string,v:any)=>setEdit(old=>old?{...old,options:old.options.map((o:Row,index:number)=>i===index?{...o,[k]:v}:o)}:old);
 const updateRule=(i:number,k:string,v:any)=>setEdit(old=>old?{...old,branch_rules:old.branch_rules.map((r:Row,index:number)=>i===index?{...r,[k]:v}:r)}:old);
 async function save(e:React.FormEvent){
  e.preventDefault();if(!edit)return;setBusy(true);setError('');setNotice('');
  try{await request('admin/items',{...edit,expected_revision:edit.catalog_revision,available:Boolean(edit.available),special:Boolean(edit.special),options:edit.options.map((o:Row)=>({...o,available:Boolean(o.available)})),branch_rules:edit.branch_rules.map((r:Row)=>({...r,available:Boolean(r.available)}))});setEdit(null);await load();setNotice('Dish and catalog controls saved.')}
  catch(e){setError(e instanceof Error?e.message:'Save failed')}finally{setBusy(false)}
 }
 if(!data)return <section className="p-card a-box"><h2>Menu catalog</h2><p>{error||'Loading catalog…'}</p>{error&&<button type="button" className="p-secondary" onClick={load}>Retry</button>}</section>;
 const matches=data.items.filter(d=>(filter==='all'||d.category===filter)&&[d.name,d.name_sw,d.id,d.description,d.ingredients].join(' ').toLowerCase().includes(search.toLowerCase()));
 return <section className="catalog-admin"><div className="p-section-head"><div><h2>Menu catalog</h2><p>{data.items.length} dishes · Tenant and branch pricing</p></div><button className="p-primary" type="button" onClick={()=>{setEdit(emptyDish());setError('')}}><Plus size={18}/> Add dish</button></div>{notice&&<p className="p-alert" role="status">{notice}</p>}{error&&<p className="p-alert error" role="alert">{error}</p>}
 {edit&&<form className="p-card a-editor p-form catalog-editor" onSubmit={save}>
  <div className="p-section-head"><h3>{edit.catalog_revision===null?'Create dish':edit.name}</h3><button type="button" className="p-secondary" onClick={()=>setEdit(null)}><X size={16}/> Close</button></div>
  <PhotoPicker label="Dish photo" value={edit.image} media={data.media} onChange={(image,image_origin)=>setEdit(o=>o?{...o,image,image_origin}:o)} onMedia={addMedia}/>
  <div className="a-field-grid">
   <Field label="Dish ID" value={edit.id} onChange={v=>update('id',v)} required maxLength={80} readOnly={edit.catalog_revision!==null}/>
   <Field label="English name" value={edit.name} onChange={v=>update('name',v)} required maxLength={120}/>
   <Field label="Kiswahili name" value={edit.name_sw} onChange={v=>update('name_sw',v)} maxLength={120}/>
   <label>Category<input value={edit.category} onChange={e=>update('category',e.target.value)} list="catalog-categories" required maxLength={60}/><datalist id="catalog-categories">{menuCategories.map(c=><option key={c} value={c}/>)}</datalist></label>
   <Field label="Base price (KES)" type="number" min={1} max={100000} value={edit.price} onChange={v=>update('price',v)} required/>
   <Field label="Dietary information" value={edit.dietary} onChange={v=>update('dietary',v)} maxLength={150}/>
   <Field label="English description" multiline value={edit.description} onChange={v=>update('description',v)} required maxLength={500}/>
   <Field label="Kiswahili description" multiline value={edit.description_sw} onChange={v=>update('description_sw',v)} maxLength={500}/>
   <Field label="Ingredients" multiline value={edit.ingredients} onChange={v=>update('ingredients',v)} maxLength={500}/>
   <Field label="Allergens and cross-contact" multiline value={edit.allergens} onChange={v=>update('allergens',v)} maxLength={400}/>
   <label className="p-check"><input type="checkbox" checked={Boolean(edit.available)} onChange={e=>update('available',e.target.checked)}/> Published and generally available</label>
   <label className="p-check"><input type="checkbox" checked={Boolean(edit.special)} onChange={e=>update('special',e.target.checked)}/> Recommended / special</label>
  </div>
  <div className="p-section-head"><div><h3>Variants, portions, add-ons & combos</h3><p>Price adjustments apply per serving; customers may select separate configurations.</p></div><button type="button" className="p-secondary" disabled={edit.options.length>=20} onClick={()=>update('options',[...edit.options,{id:'option-'+crypto.randomUUID().slice(0,8),kind:'addon',name:'',name_sw:'',description:'',allergens:'',price_delta:0,available:true}])}><Plus size={16}/> Add option</button></div>
  {edit.options.map((o:Row,i:number)=><div className="catalog-admin-rule" key={i}><div className="a-field-grid">
   <Field label="Option ID" value={o.id} required onChange={v=>updateOption(i,'id',v)} maxLength={80}/>
   <label>Type<select value={o.kind} onChange={e=>updateOption(i,'kind',e.target.value)}>{['variant','portion','addon','combo'].map(k=><option key={k} value={k}>{k}</option>)}</select></label>
   <Field label="Option name" value={o.name} required onChange={v=>updateOption(i,'name',v)} maxLength={80}/>
   <Field label="Kiswahili name" value={o.name_sw} onChange={v=>updateOption(i,'name_sw',v)} maxLength={80}/>
   <Field label="Price adjustment (KES)" value={o.price_delta} required type="number" min={-100000} max={100000} onChange={v=>updateOption(i,'price_delta',v)}/>
   <Field label="Description / included food" value={o.description} onChange={v=>updateOption(i,'description',v)} maxLength={200}/>
   <Field label="Allergens" value={o.allergens} onChange={v=>updateOption(i,'allergens',v)} maxLength={200}/>
   <label className="p-check"><input type="checkbox" checked={Boolean(o.available)} onChange={e=>updateOption(i,'available',e.target.checked)}/> Available</label>
  </div><button type="button" className="p-secondary" onClick={()=>update('options',edit.options.filter((_:Row,j:number)=>j!==i))}>Remove option</button></div>)}
  {!edit.options.length&&<p className="p-muted">No options configured. This dish is sold at the base price.</p>}
  <div className="p-section-head"><div><h3>Branch pricing & scheduled availability</h3><p>All times use East Africa Time. A missing branch rule uses the base price and availability.</p></div><button type="button" className="p-secondary" disabled={!data.branches.some(b=>!edit.branch_rules.some((r:Row)=>r.branch_id===b.id))} onClick={()=>{const b=data.branches.find(b=>!edit.branch_rules.some((r:Row)=>r.branch_id===b.id));if(b)update('branch_rules',[...edit.branch_rules,{branch_id:b.id,price:null,available:true,days_mask:127,start_minute:0,end_minute:1440}])}}><Plus size={16}/> Branch rule</button></div>
  {edit.branch_rules.map((r:Row,i:number)=><div className="catalog-admin-rule" key={i}><div className="a-field-grid">
   <label>Branch<select value={r.branch_id} onChange={e=>updateRule(i,'branch_id',e.target.value)}>{data.branches.map(b=><option key={b.id} value={b.id} disabled={edit.branch_rules.some((x:Row,j:number)=>j!==i&&x.branch_id===b.id)}>{b.name}</option>)}</select></label>
   <Field label="Branch price (blank uses base)" type="number" min={1} max={100000} value={r.price??''} onChange={v=>updateRule(i,'price',v===''?null:v)}/>
   <label className="p-check"><input type="checkbox" checked={Boolean(r.available)} onChange={e=>updateRule(i,'available',e.target.checked)}/> Available at branch (uncheck for sold out)</label>
   <label className="p-check"><input type="checkbox" checked={r.start_minute===0&&r.end_minute===1440} onChange={e=>setEdit(old=>old?{...old,branch_rules:old.branch_rules.map((v:Row,j:number)=>j===i?{...v,start_minute:e.target.checked?0:660,end_minute:e.target.checked?1440:1320}:v)}:old)}/> All day</label>
   {!(r.start_minute===0&&r.end_minute===1440)&&<><label>From<input type="time" required value={clock(r.start_minute)} onChange={e=>{if(e.target.value)updateRule(i,'start_minute',minute(e.target.value))}}/></label><label>Until (overnight allowed)<input type="time" required value={clock(r.end_minute)} onChange={e=>{if(e.target.value)updateRule(i,'end_minute',minute(e.target.value))}}/></label></>}
  </div><fieldset className="catalog-days"><legend>Days</legend>{days.map((day,j)=><label key={day} className="p-check"><input type="checkbox" checked={Boolean(r.days_mask&(1<<j))} onChange={e=>updateRule(i,'days_mask',e.target.checked?r.days_mask|(1<<j):r.days_mask&~(1<<j))}/>{day}</label>)}</fieldset><button type="button" className="p-secondary" onClick={()=>update('branch_rules',edit.branch_rules.filter((_:Row,j:number)=>j!==i))}>Remove branch rule</button></div>)}
  <button className="p-primary" disabled={busy}><Save size={16}/>{busy?'Saving…':'Save dish, choices & availability'}</button>
 </form>}
 <div className="a-toolbar"><div className="p-search"><Search size={16}/><input aria-label="Search catalog" placeholder="Search menu" value={search} onChange={e=>setSearch(e.target.value)}/></div><select aria-label="Filter category" value={filter} onChange={e=>setFilter(e.target.value)}><option value="all">All categories</option>{Array.from(new Set(data.items.map(d=>d.category))).sort().map(c=><option key={c}>{c}</option>)}</select><button type="button" className="p-secondary" onClick={load}><RefreshCw size={16}/> Refresh</button></div>
 <div className="catalog-manager-grid">{matches.map(d=><article key={d.id} className="p-card catalog-manager-card"><div className="catalog-manager-photo"><MenuPhoto item={d}/></div><div><small>{d.category} · {d.available?'Published':'Unpublished'}</small><h3>{d.name}</h3><p>{kes(d.price)} · {d.options.length} options · {d.branch_rules.length} branch rules</p><button type="button" className="p-secondary" onClick={()=>{setEdit({...d,options:d.options.map((o:Row)=>({...o})),branch_rules:d.branch_rules.map((r:Row)=>({...r}))});setError('');window.scrollTo({top:0,behavior:'smooth'})}}>Edit dish</button></div></article>)}</div>{!matches.length&&<p className="p-muted">No dishes match.</p>}
 </section>
}
export function BrandSettings({initial,onSaved}:{initial:Row;onSaved:()=>void}){
 const [data,setData]=useState<Row>(initial),[media,setMedia]=useState<Row[]>([]),[error,setError]=useState(''),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false);
 useEffect(()=>{request('admin/catalog').then(d=>setMedia(d.media)).catch(e=>setError(e.message))},[]);
 const update=(key:string,v:string)=>setData(old=>({...old,[key]:v}));
 const fields=[['restaurant_name','Restaurant name',120,false],['location_label','Public location label',100,false],['hero_title','Landing headline',90,false],['hero_subtitle','Landing description',300,true],['story_title','Story title',90,false],['story_text','Restaurant story',1200,true],['club_name','Loyalty club name',80,false],['contact_email','Public contact email',120,false],['contact_phone','Public contact number',30,false],['whatsapp','WhatsApp number',30,false],['instagram','Instagram HTTPS URL',300,false],['facebook','Facebook HTTPS URL',300,false],['faq','FAQ',1500,true],['loyalty','Loyalty description',500,true]] as const;
 async function save(e:React.FormEvent){e.preventDefault();setBusy(true);setNotice('');setError('');try{await request('admin/settings',data);setNotice('Restaurant brand settings saved.');onSaved()}catch(e){setError(e instanceof Error?e.message:'Save failed')}finally{setBusy(false)}}
 return <form className="p-card a-editor p-form catalog-editor" onSubmit={save}><h2>Restaurant brand & business profile</h2><p className="p-muted">Only publish business contact details and photos approved for public display.</p>{error&&<p className="p-alert error" role="alert">{error}</p>}{notice&&<p className="p-alert" role="status">{notice}</p>}<div className="a-field-grid">{fields.map(([key,label,maxLength,multiline])=><Field key={key} label={label} value={data[key]} onChange={v=>update(key,v)} maxLength={maxLength} required={key==='restaurant_name'} multiline={multiline}/>)}</div><PhotoPicker label="Landing photo" value={data.hero_image||''} media={media} onChange={v=>update('hero_image',v)} onMedia={p=>setMedia(old=>[p,...old])}/><PhotoPicker label="Story photo" value={data.story_image||''} media={media} onChange={v=>update('story_image',v)} onMedia={p=>setMedia(old=>[p,...old])}/><button className="p-primary" disabled={busy}><Save size={16}/>{busy?'Saving…':'Save branding'}</button></form>
}
