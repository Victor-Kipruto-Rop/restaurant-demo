'use client';
import {useState} from 'react';
import {Plus} from 'lucide-react';
import {kes} from './api-client';
type Row=Record<string,any>;
export const lineKey=(id:string,options:string[]=[])=>[id,...[...options].sort()].join('~');
export function readCart(raw:unknown):Record<string,number>{
 if(!raw||typeof raw!=='object'||Array.isArray(raw))return {};
 return Object.fromEntries(Object.entries(raw).filter(([k,n])=>/^[a-z0-9-]+(?:~[a-z0-9-]+){0,8}$/.test(k)&&k.length<=729&&Number.isInteger(n)&&n>=1&&n<=20).slice(0,30));
}
export function cartLines(items:Row[],cart:Record<string,number>){
 const byId=new Map(items.map(i=>[i.id,i]));
 return Object.entries(cart).filter(([,qty])=>qty>0).map(([key,quantity])=>{
  const [id,...modifiers]=key.split('~'),dish=byId.get(id),options=modifiers.map(m=>dish?.options?.find((o:Row)=>o.id===m));
  const price=Number(dish?.price||0)+options.reduce((total,o)=>total+Number(o?.price_delta||0),0);
  const selectedKinds=options.filter(o=>o&&o.kind!=='addon').map(o=>o.kind);
  const invalid=!dish||dish.orderable===false||options.some(o=>!o)||new Set(modifiers).size!==modifiers.length||modifiers.length>8||new Set(selectedKinds).size!==selectedKinds.length||price<1||price>100000;
  return {key,id,quantity,modifiers,dish,options,price,invalid,revision:dish?.catalog_revision,label:dish?.name||id,detail:options.filter(Boolean).map(o=>o.name).join(' · '),reason:!dish?'No longer on the menu':dish.availability_reason||'Selection no longer available'};
 });
}
export const languageName=(d:Row,lang:string)=>lang==='sw'&&d.name_sw?d.name_sw:d.name;
export const languageDescription=(d:Row,lang:string)=>lang==='sw'&&d.description_sw?d.description_sw:d.description;
export function dishSearch(d:Row,query:string){return [d.name,d.name_sw,d.description,d.description_sw,d.ingredients,d.dietary,d.allergens].join(' ').toLowerCase().includes(query.trim().toLowerCase())}
export function MenuSelection({dish,lang='en',onAdd,disabled=false,buttonClass='p-icon'}:{dish:Row;lang?:string;onAdd:(key:string)=>void;disabled?:boolean;buttonClass?:string}){
 const [selected,setSelected]=useState<string[]>([]);
 const options:Row[]=dish.options||[];
 const groups=['portion','variant','combo','addon'];
 const chosen=options.filter(o=>selected.includes(o.id)),price=Number(dish.price)+chosen.reduce((n,o)=>n+o.price_delta,0);
 const unavailable=disabled||dish.orderable===false||price<=0||price>100000||chosen.length>8;
 const t=(en:string,sw:string)=>lang==='sw'?sw:en;
 return <div className="catalog-config">
  {options.length>0&&<details className="catalog-options"><summary>{t('Customize dish','Badilisha chakula')}</summary>
   {groups.filter(k=>options.some(o=>o.kind===k)).map(k=><fieldset className="catalog-option-group" key={k}><legend>{k==='portion'?t('Portion','Kiasi'):k==='variant'?t('Variant','Aina'):k==='combo'?t('Combo','Mchanganyiko'):t('Add-ons','Viongezeo')}</legend>
    {k==='addon'?options.filter(o=>o.kind===k).map(o=><label className="catalog-option-check" key={o.id}><input type="checkbox" checked={selected.includes(o.id)} disabled={!selected.includes(o.id)&&chosen.length>=8} onChange={e=>setSelected(old=>e.target.checked?[...old,o.id]:old.filter(x=>x!==o.id))}/><span>{languageName(o,lang)} · {o.price_delta>=0?'+':''}{kes(o.price_delta)}{o.description&&<small>{o.description}</small>}{o.allergens&&<small>{o.allergens}</small>}</span></label>):<><select aria-label={k+' for '+dish.name} value={chosen.find(o=>o.kind===k)?.id||''} onChange={e=>{const value=e.target.value;setSelected(old=>[...old.filter(i=>!options.some(o=>o.id===i&&o.kind===k)),...(value?[value]:[])])}}><option value="">{t('Standard / none','Kawaida / hakuna')}</option>{options.filter(o=>o.kind===k).map(o=><option value={o.id} key={o.id}>{languageName(o,lang)} ({o.price_delta>=0?'+':''}{kes(o.price_delta)})</option>)}</select>{chosen.filter(o=>o.kind===k).map(o=><small key={o.id}>{o.description} {o.allergens}</small>)}</>}
   </fieldset>)}
   <small>{t('Each configuration can be added as its own cart line.','Kila chaguo linaweza kuongezwa kivyake.')}</small>
  </details>}
  {(dish.ingredients||dish.allergens)&&<details className="catalog-allergens"><summary>{t('Ingredients & allergens','Viambato na vizio')}</summary>{dish.ingredients&&<p>{dish.ingredients}</p>}<p>{dish.allergens||t('Ask the restaurant about allergens and cross-contact.','Uliza kuhusu vizio na uchanganyikaji.')}</p></details>}
  <div className="p-price catalog-price"><b>{kes(price)}</b><button type="button" className={buttonClass} aria-label={'Add '+dish.name} disabled={unavailable} onClick={()=>onAdd(lineKey(dish.id,chosen.map(o=>o.id)))}><Plus size={20}/></button></div>
  {(dish.orderable===false||price<=0||price>100000||chosen.length>8)&&<small className="catalog-unavailable">{dish.availability_reason||t('Configuration unavailable','Chaguo halipatikani')}</small>}
 </div>
}
