'use client';
import {useState} from 'react';
import {Coffee, CakeSlice, Salad, Soup, Utensils, Sandwich, CookingPot, Croissant} from 'lucide-react';

// A dish without a verified photo still has a clear, intentionally styled card.
export const menuCategories=['Breakfast','Starters','Kenyan favourites','Mains','Fresh & light','Sides','Desserts','Drinks'];
export function orderedCategories(items:Record<string,any>[]){
 const available=new Set(items.map(i=>i.category));
 return ['All',...menuCategories.filter(c=>available.delete(c)),...Array.from(available).sort()];
}
export function MenuPhoto({item,compact=false}:{item:Record<string,any>;compact?:boolean}){
 const [failed,setFailed]=useState('');
 if(item.image&&failed!==item.image)return compact?<img src={item.image} alt="" loading="lazy" onError={()=>setFailed(item.image)}/>:<div className="catalog-photo-wrap"><img src={item.image} alt={item.name} loading="lazy" onError={()=>setFailed(item.image)}/>{item.image_origin!=='restaurant'&&<small className="catalog-photo-credit">Illustrative photo</small>}</div>;
 const Icon=({Breakfast:Croissant,Starters:Soup,'Kenyan favourites':CookingPot,Mains:Utensils,'Fresh & light':Salad,Sides:Sandwich,Desserts:CakeSlice,Drinks:Coffee} as Record<string,typeof Utensils>)[item.category]||Utensils;
 return <div className={'menu-photo-placeholder'+(compact?' compact':'')} aria-label={compact?undefined:'Photo not available'} aria-hidden={compact||undefined}><Icon strokeWidth={1.2} size={compact?22:38}/>{!compact&&<small>{item.category}</small>}</div>
}
