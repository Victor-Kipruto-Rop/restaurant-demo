'use client';
import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowRight, CalendarDays, Check, Clock3, Flame, MapPin, Menu, Minus, Plus, ShoppingBag, X, MessageCircle, Utensils } from 'lucide-react';
import { categories, dishes, formatPrice, photos, restaurant, whatsappLink, type Category, type Photo } from './data';

function PhotoImage({name,alt,className='',eager=false}:{name:Photo;alt:string;className?:string;eager?:boolean}) {
  return <img className={className} src={photos[name]} alt={alt} loading={eager?'eager':'lazy'} onError={e=>{e.currentTarget.style.opacity='0';}} />;
}
const localDate=()=>new Intl.DateTimeFormat('en-CA',{timeZone:'Africa/Nairobi',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
export default function Home(){
  const [category,setCategory]=useState<Category>('All dishes');
  const [cart,setCart]=useState<Record<string,number>>({});
  const [cartOpen,setCartOpen]=useState(false);
  const [mobileOpen,setMobileOpen]=useState(false);
  const [booking,setBooking]=useState('');
  const [feedback,setFeedback]=useState('');
  const [dateMin,setDateMin]=useState('');
  const cartDialog=useRef<HTMLDialogElement>(null);
  const cartButton=useRef<HTMLButtonElement>(null);
  useEffect(()=>setDateMin(localDate()),[]);
  useEffect(()=>{
    const dialog=cartDialog.current;
    if(!dialog) return;
    if(cartOpen && !dialog.open) dialog.showModal();
    if(!cartOpen && dialog.open) dialog.close();
  },[cartOpen]);
  const selected=dishes.filter(d=>cart[d.id]>0);
  const count=Object.values(cart).reduce((a,b)=>a+b,0);
  const total=selected.reduce((a,d)=>a+d.price*cart[d.id],0);
  const visible=category==='All dishes'?dishes:dishes.filter(d=>d.category===category);
  function change(id:string,quantity:number){setCart(prev=>({...prev,[id]:Math.max(0,Math.min(99,(prev[id]||0)+quantity))}));setFeedback('');}
  function closeCart(){setCartOpen(false);cartButton.current?.focus();}
  function orderText(){return 'Hello '+restaurant.name+'! I would like to order:\n'+selected.map(d=>cart[d.id]+' × '+d.name+' — '+formatPrice(d.price*cart[d.id])).join('\n')+'\nTotal: '+formatPrice(total)+'\nPlease confirm availability and pickup/delivery options.';}
  async function copy(text:string){try{await navigator.clipboard.writeText(text);setFeedback('Copied to clipboard.');}catch{setFeedback('Copy unavailable. Select the preview text instead.');}}
  function book(event:React.FormEvent<HTMLFormElement>){
    event.preventDefault();const data=new FormData(event.currentTarget);
    const text='Hello '+restaurant.name+', I would like to request a table.\nName: '+data.get('name')+'\nPhone: '+data.get('phone')+'\nDate: '+data.get('date')+'\nTime: '+data.get('time')+'\nGuests: '+data.get('guests')+'\nPlease confirm availability.';
    setBooking(text);setFeedback('');
  }
  return <>
    <header className="site-header">
      <a className="brand" href="#home" aria-label={restaurant.name+' home'}><span className="brand-icon"><Flame size={25}/></span><span>ember<span className="amp">&</span>table<span className="logo-tag">FIRE · FOOD · FRIENDS</span></span></a>
      <nav className={mobileOpen?'nav open':'nav'} aria-label="Main navigation">
        {[['Home','#home'],['Menu','/order/'],['Our story','#about'],['Reservations','/order/?tab=reservations'],['Contact','/order/?tab=contact']].map(([label,href])=><a key={label} href={href} onClick={()=>setMobileOpen(false)}>{label}</a>)}
      </nav>
      <div className="header-actions"><button ref={cartButton} className="bag" onClick={()=>{setFeedback('');setCartOpen(true)}} aria-label={'Open order, '+count+' items'}><ShoppingBag size={20}/>{count>0&&<span className="bag-count">{count}</span>}</button><a className="button small reservation-link" href="#reserve">Book a table <ArrowRight size={15}/></a><button className="mobile-toggle" aria-label={mobileOpen?'Close menu':'Open menu'} aria-expanded={mobileOpen} onClick={()=>setMobileOpen(!mobileOpen)}>{mobileOpen?<X/>:<Menu/>}</button></div>
    </header>
    <main id="home">
      <section className="hero">
        <div className="hero-copy"><p className="eyebrow"><span/> ELDORET · KENYA</p><h1>Gather.<br/>Savour.<br/><em>Stay a little.</em></h1><p className="hero-description">A place for open-fire cooking, locally inspired flavours and the conversations that make a meal memorable.</p><div className="hero-actions"><a href="/order/" className="button">Explore the menu <ArrowRight size={18}/></a><a href="/order/?tab=reservations" className="button outline">Book a table <CalendarDays size={17}/></a></div><a className="scroll-note" href="#menu"><ArrowDown size={16}/> Discover our favourites</a></div>
        <div className="hero-visual"><PhotoImage name="steak" alt="Flame-grilled steak served with vegetables" eager/><div className="hero-frame"/><div className="hero-caption"><span className="caption-icon"><Utensils size={20}/></span><div><b>From fire to table</b><small>Prepared with care, served with warmth.</small></div></div></div>
      </section>
      <section className="info-strip" aria-label="Restaurant information"><div><MapPin size={23}/><span><b>Our location</b><small>{restaurant.city}</small></span></div><div><Clock3 size={23}/><span><b>Open daily</b><small>11:00 am – 10:00 pm</small></span></div><div><CalendarDays size={23}/><span><b>Come together</b><small>Reservations & group dining</small></span></div></section>
      <section className="section menu-section" id="menu"><div className="section-title"><div><p className="eyebrow"><span/> MADE TO BE SHARED</p><h2>What are you <em>craving?</em></h2><p>Discover our sample menu, or <a className="text-link" href="/order/">visit the live ordering portal <ArrowRight size={15}/></a>.</p></div><button className="text-link" onClick={()=>{setFeedback('');setCartOpen(true)}}>Your order <ShoppingBag size={18}/><span className="number">{count}</span></button></div>
        <div className="filters" role="group" aria-label="Menu categories">{categories.map(c=><button key={c} className={c===category?'filter active':'filter'} aria-pressed={c===category} onClick={()=>setCategory(c)}>{c}</button>)}</div>
        <div className="menu-grid">{visible.map(d=><article className="dish" key={d.id}><div className="dish-photo"><PhotoImage name={d.image as Photo} alt={d.alt}/>{cart[d.id]>0&&<span className="in-cart"><Check size={14}/> {cart[d.id]} in order</span>}</div><div className="dish-content"><span className="dish-category">{d.category}</span><h3>{d.name}</h3><p>{d.description}</p><div className="dish-footer"><strong>{formatPrice(d.price)}</strong><button className="add-button" aria-label={'Add '+d.name+' to order'} onClick={()=>change(d.id,1)}><Plus size={20}/></button></div></div></article>)}</div>
      </section>
      <section id="about" className="story section"><div className="story-image"><PhotoImage name="interior" alt="Warmly lit restaurant dining room"/></div><div className="story-copy"><p className="eyebrow"><span/> OUR STORY</p><h2>Food brings<br/><em>people together.</em></h2><p>Inspired by the warmth of Kenyan hospitality, Ember & Table celebrates the simple pleasures of a well-prepared meal. A welcoming table, beautiful flavours, and time spent with the people who matter.</p><p>Whether you are stopping by for coffee, sharing a long lunch or celebrating a special occasion, there is a seat waiting for you.</p><a href="#reserve" className="text-link">Come dine with us <ArrowRight size={18}/></a></div></section>
      <section id="reserve" className="booking-section"><div className="booking-copy"><p className="eyebrow"><span/> MAKE IT A DATE</p><h2>There's a seat<br/><em>at our table.</em></h2><p>Plan a meal with friends, a date night or a special gathering. Request your preferred date and time.</p><div className="booking-detail"><CalendarDays size={23}/><div><b>Open every day</b><small>11 am – 10 pm</small></div></div></div>
      <form className="booking-form" onSubmit={book}><h3>Request a reservation</h3><p>This homepage form is a preview. For live requests use <a className="text-link" href="/order/?tab=reservations">the booking portal</a>.</p><div className="form-grid"><label>Your name<input name="name" placeholder="Full name" required maxLength={80}/></label><label>Phone number<input name="phone" type="tel" inputMode="tel" pattern="[0-9+ ]{7,20}" placeholder="07XX XXX XXX" autoComplete="tel" required/></label><label>Date<input type="date" name="date" min={dateMin||undefined} required/></label><label>Time<select name="time" required defaultValue=""><option value="" disabled>Select a time</option>{['11:00 am','12:00 pm','1:00 pm','2:00 pm','3:00 pm','4:00 pm','5:00 pm','6:00 pm','7:00 pm','8:00 pm','9:00 pm'].map(t=><option key={t}>{t}</option>)}</select></label><label className="full">Number of guests<select name="guests" defaultValue="2">{Array.from({length:12},(_,i)=><option key={i+1} value={i+1}>{i+1} {i===0?'guest':'guests'}</option>)}</select></label></div><button className="button form-submit" type="submit">Prepare reservation <ArrowRight size={18}/></button>{booking&&<div className="confirmation" role="status"><Check size={20}/><div><b>Reservation request prepared</b><p>{whatsappLink(booking)?'Send the request to the restaurant for confirmation.':'Demo only — no reservation has been sent.'}</p><pre>{booking}</pre>{whatsappLink(booking)?<a className="button small" href={whatsappLink(booking)!} target="_blank" rel="noreferrer">Send via WhatsApp</a>:<button type="button" className="button small" onClick={()=>copy(booking)}>Copy request</button>}{feedback&&<small>{feedback}</small>}</div></div>}</form></section>
      <section className="section contact" id="contact"><div><p className="eyebrow"><span/> COME SAY HELLO</p><h2>Find <em>your table.</em></h2><p>{restaurant.city} · {restaurant.hours}</p><a className="text-link" target="_blank" rel="noreferrer" href="https://www.google.com/maps/search/?api=1&query=Eldoret%2C%20Kenya">Explore Eldoret on Maps <MapPin size={18}/></a></div><div className="contact-note"><b>Restaurant website demo</b><p>This fictional brand, menu and pricing are for demonstration. No physical restaurant or confirmed reservations are represented.</p></div></section>
    </main>
    <footer><a className="brand footer-brand" href="#home"><span className="brand-icon"><Flame size={25}/></span><span>ember<span className="amp">&</span>table</span></a><p>© {new Date().getFullYear()} Ember & Table · Demo website</p><a href="/admin/">Restaurant manager</a><a href="#home">Back to top ↑</a></footer>
    <dialog ref={cartDialog} className="cart-dialog" aria-labelledby="cart-title" onCancel={closeCart} onClick={e=>{if(e.target===cartDialog.current)closeCart()}}><div className="cart-panel"><div className="cart-heading"><div><h2 id="cart-title">Your order</h2><p>{count} {count===1?'item':'items'} selected</p></div><button className="bag" onClick={closeCart} aria-label="Close order"><X/></button></div>{selected.length===0?<div className="empty-cart"><ShoppingBag size={44}/><h3>Your order is empty</h3><p>Explore our dishes to get started.</p><button className="button" onClick={closeCart}>Browse menu</button></div>:<><div className="cart-items">{selected.map(d=><div className="cart-item" key={d.id}><PhotoImage name={d.image as Photo} alt={d.alt}/><div><b>{d.name}</b><small>{formatPrice(d.price)}</small><div className="quantity"><button onClick={()=>change(d.id,-1)} aria-label={'Remove one '+d.name}><Minus size={16}/></button><span>{cart[d.id]}</span><button onClick={()=>change(d.id,1)} aria-label={'Add one '+d.name}><Plus size={16}/></button></div></div><b>{formatPrice(d.price*cart[d.id])}</b></div>)}</div><div className="cart-total"><span>Subtotal</span><strong>{formatPrice(total)}</strong></div><p className="cart-note">Delivery or pickup and final charges are confirmed by the restaurant.</p>{whatsappLink(orderText())?<a className="button form-submit" href={whatsappLink(orderText())!} target="_blank" rel="noreferrer"><MessageCircle size={19}/> Order via WhatsApp</a>:<><p className="cart-note">Demo mode: WhatsApp is not configured. Copy your order to preview the request.</p><button className="button form-submit" onClick={()=>copy(orderText())}><MessageCircle size={19}/> Copy order request</button><pre className="order-preview">{orderText()}</pre></>}{feedback&&<p className="feedback" role="status">{feedback}</p>}</>}</div></dialog>
  </>;
}
