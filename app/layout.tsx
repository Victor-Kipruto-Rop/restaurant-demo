import type { Metadata,Viewport } from 'next';
import './globals.css';
import RegisterSW from './register-sw';
export const metadata: Metadata = {
 metadataBase:new URL(process.env.NEXT_PUBLIC_SITE_ORIGIN||'https://restaurant-demo.kiprutovictor39.workers.dev'),
 title:{default:'Ember & Table | Open-fire dining in Kenya',template:'%s | Ember & Table'},
 description:'Discover our menu, order for pickup or delivery, reserve a table and enjoy rewards. A fictional restaurant concept for Kenya.',
 manifest:'/manifest.webmanifest',icons:{icon:'/icons/icon-192.png',apple:'/icons/icon-192.png'},
 openGraph:{type:'website',title:'Ember & Table',description:'Discover our kitchen and reserve your table.',images:[{url:'/images/steak.jpg',width:1200,height:800,alt:'Restaurant signature steak'}]},
 robots:{index:false,follow:false},
 appleWebApp:{capable:true,statusBarStyle:'default',title:'Ember & Table'}
};
export const viewport:Viewport={themeColor:'#233b2e'};
export default function RootLayout({children}:Readonly<{children:React.ReactNode}>){return <html lang="en"><body>{children}<RegisterSW/></body></html>}
