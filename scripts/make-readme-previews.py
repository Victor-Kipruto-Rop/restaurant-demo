"""Generate illustrative, sample-data screen previews (not browser screenshots)."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont, ImageOps
ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT/'docs/screens'
OUT.mkdir(parents=True, exist_ok=True)
W,H=1140,740
BG='#faf8f2'; GREEN='#233b2e'; MUTED='#718076'; GOLD='#bd9864'; LINE='#deded4'; WHITE='#ffffff'
FONTS=Path('/usr/share/fonts/truetype/dejavu')
def font(n, bold=False, serif=False):
    return ImageFont.truetype(str(FONTS/('DejaVuSerif.ttf' if serif else 'DejaVuSans-Bold.ttf' if bold else 'DejaVuSans.ttf')),n)
def canvas(title,subtitle):
    im=Image.new('RGB',(W,H),BG); d=ImageDraw.Draw(im)
    d.rectangle((0,0,W,55),fill=GREEN)
    txt(d,28,17,'EMBER & TABLE',18,WHITE,True)
    txt(d,1112,19,'ILLUSTRATIVE PREVIEW  /  SAMPLE DATA',12,'#d8c7ad',True,anchor='ra')
    txt(d,36,73,title,31,GREEN,serif=True);txt(d,36,116,subtitle,14,MUTED)
    return im,d
def txt(d,x,y,s,n=14,c=GREEN,b=False,serif=False,anchor=None):
    d.text((x,y),s,font=font(n,b,serif),fill=c,anchor=anchor)
def box(d,x,y,w,h,fill=WHITE,outline=LINE,r=12):
    d.rounded_rectangle((x,y,x+w,y+h),r,fill=fill,outline=outline)
def button(d,x,y,w,s,fill=GREEN,c=WHITE):
    box(d,x,y,w,37,fill,fill,8);txt(d,x+w/2,y+10,s,13,c,True,anchor='ma')
def pic(im,name,x,y,w,h,dark=False):
    a=ImageOps.fit(Image.open(ROOT/'public/images'/f'{name}.jpg').convert('RGB'),(w,h))
    if dark:a=Image.blend(a,Image.new('RGB',a.size,GREEN),.53)
    im.paste(a,(x,y))
def save(im,name): im.save(OUT/f'{name}.jpg',quality=82,optimize=True)
def field(d,x,y,w,label,placeholder):
    txt(d,x,y,label,11,GREEN,True);box(d,x,y+19,w,34);txt(d,x+11,y+28,placeholder,12,MUTED)
# Authentication: shared visual + both tab states.
im,d=canvas('One secure account experience','Sign in and create an account on the same page • email, phone or Google • MFA required')
pic(im,'interior',36,154,340,545,True)
txt(d,55,178,'EMBER & TABLE',18,WHITE,True)
txt(d,55,344,'Make every',33,WHITE,serif=True)
txt(d,55,386,'meal memorable.',30,'#e5c48c',serif=True)
txt(d,55,462,'A better way to dine.',14,WHITE)
for i,reg in enumerate((False,True)):
    x=395+i*356; y=154; w=349
    box(d,x,y,w,545)
    txt(d,x+20,y+20,'Customer account',12,MUTED,True)
    box(d,x+20,y+45,w-40,40,'#e2e8dc','#e2e8dc',9)
    button(d,x+23+(153 if reg else 0),y+47,150,'Create account' if reg else 'Sign in')
    txt(d,x+(97 if reg else 251),y+57,'Sign in' if reg else 'Create account',12,GREEN,True,anchor='ma')
    txt(d,x+20,y+108,'Create account' if reg else 'Welcome back',26,GREEN,serif=True)
    txt(d,x+20,y+148,'Email address     |     Phone number',12,GREEN,True)
    p=y+178
    if reg:field(d,x+20,p,w-40,'Full name','Your name');p+=64
    field(d,x+20,p,w-40,'Email address','you@example.com');p+=64
    field(d,x+20,p,w-40,'Password','••••••••••••');p+=63
    button(d,x+20,p,w-40,'Create account' if reg else 'Sign in');p+=53
    box(d,x+20,p,w-40,37);txt(d,x+w/2,p+10,'Continue with Google',13,GREEN,True,anchor='ma')
    txt(d,x+20,y+509,'Contact verification + authenticator MFA',11,MUTED)
save(im,'authentication')
# Menu
im,d=canvas('QR table ordering','The table is identified by its QR code. Guests choose quantities and send an order to their waiter.')
box(d,36,154,723,546);box(d,775,154,329,546)
txt(d,55,172,'Explore the menu',26,GREEN,serif=True);txt(d,55,211,'Eldoret  /  Table 07  /  4 guests',15,MUTED)
for i,(name,label,price) in enumerate([('steak','Grilled steak','KES 1,650'),('burger','House burger','KES 950'),('salad','Garden salad','KES 750'),('cake','Chocolate cake','KES 550')]):
    x=55+(i%2)*350;y=247+(i//2)*214
    box(d,x,y,333,198);pic(im,name,x+1,y+1,331,124)
    txt(d,x+12,y+139,label,16,GREEN,True);txt(d,x+12,y+169,price,13,MUTED);button(d,x+250,y+150,70,'+ Add')
txt(d,795,175,'Your table order',23,GREEN,serif=True);txt(d,795,216,'Table 07 • 4 guests',14,MUTED)
for i,(a,b) in enumerate([('Grilled steak × 2','3,300'),('House burger × 1','950'),('Garden salad × 1','750')]):
    y=265+i*55;txt(d,795,y,a,14,GREEN,True);txt(d,1083,y,b,14,GREEN,anchor='ra');d.line((795,y+36,1083,y+36),fill=LINE)
txt(d,795,462,'Subtotal',16,MUTED);txt(d,1083,461,'KES 5,000',19,GREEN,True,anchor='ra')
button(d,795,505,288,'Send order to waiter')
txt(d,795,565,'Payment is available after serving.',12,MUTED)
save(im,'table-ordering')
# Waiter
im,d=canvas('Staff order queue','Branch-scoped orders, table numbers, party sizes, quantities and serving status.')
box(d,36,154,206,546,GREEN,GREEN)
txt(d,56,178,'Restaurant workspace',13,WHITE,True)
for i,s in enumerate(['Overview','Table & order queue','Tables & QR','Account security']):
    yy=226+i*48
    if i==1:box(d,48,yy-9,182,36,'#49634f','#49634f',7)
    txt(d,60,yy,s,13,WHITE,i==1)
txt(d,56,652,'WAITER • ELDORET',11,'#e1cba7',True)
box(d,258,154,846,546);txt(d,280,174,'Table & order queue',27,GREEN,serif=True)
txt(d,280,219,'New orders     Preparing     Ready     Served',14,MUTED,True)
for i,(table,party,state,items,action) in enumerate([
('Table 07','4 guests','New order',['2 × Grilled steak','1 × House burger','1 × Garden salad'],'Accept order'),
('Table 03','2 guests','Preparing',['2 × House burger','2 × Cappuccino'],'Mark ready'),
('Table 11','3 guests','Ready',['3 × Grilled steak','1 × Chocolate cake'],'Mark served')]):
    x=280+i*269;y=260;box(d,x,y,253,385,BG)
    txt(d,x+15,y+18,table,22,GREEN,True);txt(d,x+15,y+52,party,13,MUTED)
    box(d,x+15,y+79,222,32,'#e2e8dc','#e2e8dc');txt(d,x+25,y+86,state,12,GREEN,True)
    for j,item in enumerate(items):txt(d,x+15,y+137+j*37,item,13,GREEN)
    button(d,x+15,y+326,222,action)
save(im,'waiter-queue')
# manager
im,d=canvas('Manager workspace','Sales performance, staff and branch oversight, tables, payment records and customer feedback.')
box(d,36,154,206,546,GREEN,GREEN)
txt(d,56,179,'Manager workspace',15,WHITE,True)
for i,s in enumerate(['Overview','Orders','Tables & QR','Menu','Staff & roles','Payments','Reviews','Reports']):
    yy=226+i*46
    if i==0:box(d,48,yy-9,182,36,'#49634f','#49634f',7)
    txt(d,60,yy,s,13,WHITE,i==0)
box(d,258,154,846,546);txt(d,280,174,'Restaurant workspace',27,GREEN,serif=True)
for i,(label,val) in enumerate([('Revenue','KES 42,500'),('Orders','38'),('Average order','KES 1,118')]):
    x=280+i*269;box(d,x,228,253,96,BG);txt(d,x+15,243,label,13,MUTED);txt(d,x+15,274,val,23,GREEN,True)
box(d,280,344,503,250,BG);txt(d,295,360,'Sales performance',17,GREEN,True)
for i,v in enumerate([80,115,95,146,127,155,116]):
    x=305+i*64;box(d,x,550-v,30,v,'#6f8b72','#6f8b72',4);txt(d,x+15,562,['Mon','Tue','Wed','Thu','Fri','Sat','Sun'][i],10,MUTED,anchor='ma')
box(d,800,344,282,250,BG);txt(d,815,360,'Most ordered dishes',16,GREEN,True)
for i,(label,val) in enumerate([('Grilled steak',16),('House burger',12),('Garden salad',8),('Cappuccino',6)]):
    y=398+i*43;txt(d,815,y,label,12,GREEN);txt(d,1066,y,str(val),12,GREEN,True,anchor='ra');box(d,815,y+20,val*13,6,'#a9bba3','#a9bba3',3)
txt(d,280,622,'Recent orders  •  Table 07  •  4 guests  •  Served',15,GREEN,True)
save(im,'manager-dashboard')
# payment & receipt
im,d=canvas('Payment and digital receipt','After the meal is served, choose M-Pesa, card or cash. Receipts are issued after verified payment.')
box(d,36,154,510,546);box(d,563,154,541,546)
txt(d,60,180,'Settle your bill',27,GREEN,serif=True);txt(d,60,222,'Table 07  /  4 guests  /  Served',14,MUTED)
txt(d,60,268,'Bill total',15,MUTED);txt(d,517,264,'KES 5,000',24,GREEN,True,anchor='ra')
txt(d,60,315,'Add an optional tip',15,GREEN,True)
for i,s in enumerate(['No tip','5%','10%','Custom']):box(d,60+i*116,346,107,40,'#e2e8dc' if i==2 else BG);txt(d,113+i*116,357,s,13,GREEN,True,anchor='ma')
txt(d,60,411,'Payment method',15,GREEN,True)
for i,s in enumerate(['M-Pesa STK Push','Card checkout','Cash to waiter']):
    box(d,60,441+i*46,456,37,BG);txt(d,72,451+i*46,('●  ' if i==0 else '○  ')+s,13,GREEN)
button(d,60,604,456,'Pay KES 5,500')
txt(d,590,179,'Digital receipt',27,GREEN,serif=True);txt(d,590,224,'Payment confirmed • KES 5,500',16,GREEN,True)
txt(d,590,261,'Sample receipt  /  Table 07',13,MUTED)
for i,(label,val) in enumerate([('Grilled steak × 2','3,300'),('House burger × 1','950'),('Garden salad × 1','750'),('Tip','500')]):
    y=307+i*43;txt(d,590,y,label,14,GREEN);txt(d,1077,y,val,14,GREEN,anchor='ra')
d.line((590,478,1077,478),fill=LINE);txt(d,590,491,'Total paid',16,GREEN,True);txt(d,1077,487,'KES 5,500',22,GREEN,True,anchor='ra')
txt(d,590,538,'Send receipt via',14,MUTED)
for i,s in enumerate(['Email','SMS','WhatsApp']):box(d,590+i*165,566,153,35,BG);txt(d,666+i*165,576,s,12,GREEN,True,anchor='ma')
button(d,590,625,487,'Rate your food and service')
save(im,'payment-receipt')
