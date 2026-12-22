export const restaurant = {
  name: 'Ember & Table',
  city: 'Eldoret, Kenya',
  tagline: 'Good food. Good company.',
  whatsapp: process.env.NEXT_PUBLIC_RESTAURANT_WHATSAPP || '',
  hours: 'Monday – Sunday · 11 am – 10 pm',
  demo: true,
};
export const categories = ['All dishes','Mains','Fresh & light','Drinks','Desserts'] as const;
export type Category = typeof categories[number];
export type Dish = {id: string; name: string; description: string; category: Exclude<Category,'All dishes'>; price: number; image: string; alt: string};
export const dishes: Dish[] = [
  {id:'steak',name:'Flame-grilled steak',description:'Grilled beef, seasonal vegetables and our house herb butter.',category:'Mains',price:1450,image:'steak',alt:'Grilled steak on a black plate'},
  {id:'burger',name:'Ember beef burger',description:'Juicy beef patty, crisp lettuce and golden fries.',category:'Mains',price:950,image:'burger',alt:'Burger with fries'},
  {id:'salad',name:'Garden greens',description:'Fresh leafy greens, cucumber and a bright citrus dressing.',category:'Fresh & light',price:650,image:'salad',alt:'Green salad in a ceramic bowl'},
  {id:'coffee',name:'House cappuccino',description:'Rich espresso, silky milk and a delicate foam.',category:'Drinks',price:350,image:'coffee',alt:'Cappuccino with latte art'},
  {id:'cake',name:'Chocolate indulgence',description:'A decadent slice of chocolate cake, with cream.',category:'Desserts',price:550,image:'cake',alt:'Slice of chocolate cake'},
];
export const photos = {
  steak: '/images/steak.jpg',
  interior: '/images/interior.jpg',
  salad: '/images/salad.jpg',
  coffee: '/images/coffee.jpg',
  cake: '/images/cake.jpg',
  burger: '/images/burger.jpg',
} as const;
export type Photo = keyof typeof photos;
export const formatPrice = (price: number) => 'KSh ' + price.toLocaleString('en-KE');
export const whatsappLink = (message:string) => /^\d{10,15}$/.test(restaurant.whatsapp) ? 'https://wa.me/'+restaurant.whatsapp+'?text='+encodeURIComponent(message) : null;
