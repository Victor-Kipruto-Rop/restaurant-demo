// Email clients deliberately block scripting. Verification codes are selectable
// text, not image/URL content; the copy glyph is a visual cue, never a fake link.
const escape=(v:unknown)=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]!));
const title=(brand:string)=>brand.trim().slice(0,100)||'Restaurant';
const paragraph=(copy:string)=>'<p style="margin:0 0 20px;font-size:15px;line-height:1.65;color:#526057">'+escape(copy)+'</p>';
function shell(brand:string,label:string,heading:string,content:string,footer:string){
 const b=escape(title(brand));
 return '<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+escape(heading)+' | '+b+'</title></head><body style="margin:0;padding:0;background:#f4f2eb;color:#213c2d;font-family:Arial,Helvetica,sans-serif"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4f2eb;width:100%"><tr><td align="center" style="padding:32px 12px"><table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#fffdf7;border:1px solid #e3e0d4;border-radius:18px;overflow:hidden"><tr><td style="background:#203c2c;padding:26px 28px;border-bottom:4px solid #c3a16f;color:#ffffff"><p style="margin:0;font-family:Georgia,serif;font-size:24px;font-weight:bold;line-height:1.25">'+b+'</p></td></tr><tr><td style="padding:32px 28px"><p style="margin:0 0 12px;font-size:11px;letter-spacing:1.8px;color:#687a69;font-weight:bold;text-transform:uppercase">'+escape(label)+'</p><h1 style="font-family:Georgia,serif;font-size:29px;font-weight:normal;line-height:1.25;margin:0 0 20px;color:#203c2c">'+escape(heading)+'</h1>'+content+'</td></tr><tr><td style="padding:22px 28px;background:#edece3;border-top:1px solid #dddcd0;font-size:12px;color:#46564a;line-height:1.6">'+escape(footer)+'</td></tr></table><p style="font-size:12px;color:#677569;margin:18px 0 0">'+b+' · Automated message</p></td></tr></table></body></html>';
}
const actions:Record<string,{heading:string;intro:string;subject:string}> = {
 register:{heading:'Verify your email address',intro:'Use this code to finish creating your account.',subject:'Confirm your email address'},
 reset:{heading:'Reset your password',intro:'Use this code to continue resetting your password. Your authenticator will still be required.',subject:'Password reset code'},
 verify:{heading:'Verify your identity',intro:'Use this code to continue signing in securely.',subject:'Sign-in verification code'},
 link:{heading:'Confirm your new contact',intro:'Use this code to verify the new email address on your account.',subject:'Confirm your new email address'},
 invite:{heading:'Accept your staff invitation',intro:'Use this code to verify your email and accept your restaurant staff invitation.',subject:'Staff invitation verification'},
 assist_request:{heading:'Verify your recovery request',intro:'Use this code to confirm your account recovery request.',subject:'Account recovery verification'},
 assist_finish:{heading:'Complete account recovery',intro:'Use this code to complete your approved account recovery.',subject:'Account recovery confirmation'},
};
export function verificationEmail(brand:string,code:string,mode:string){
 if(!/^\d{6}$/.test(code))throw Error('Invalid verification code');
 const b=title(brand),a=actions[mode]||actions.verify;
 const codeBlock='<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="margin:0 0 20px;background:#f0f2e8;border:1px solid #d7dfd1;border-radius:12px"><tr><td style="padding:20px 14px;text-align:center"><p style="margin:0 0 10px;font-size:11px;letter-spacing:1px;color:#526057;font-weight:bold">VERIFICATION CODE</p><p dir="ltr" style="margin:0;color:#203c2c;font-family:Consolas,monospace;font-size:34px;font-weight:bold;letter-spacing:5px;user-select:all;-webkit-user-select:all">'+code+'</p><p style="margin:14px 0 0;font-size:12px;color:#526057"><span aria-hidden="true" style="font-size:17px;vertical-align:middle">&#10697;</span> Select the code to copy it</p></td></tr></table>';
 const text=b+' verification code: '+code+'. Expires in 10 minutes. '+a.intro+' Do not share this code. If you did not request this, ignore this email.';
 return {subject:b+' — '+a.subject,text,html:shell(b,'Account security',a.heading,paragraph(a.intro)+codeBlock+paragraph('This code expires in 10 minutes. Never share it with anyone.'),'If you did not request this code, ignore this email. No action is required.')};
}
function validatedLink(raw:string){const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password)throw Error('Invalid secure link');return escape(u.href)}
export function receiptEmail(brand:string,number:string,amount:number,url:string){
 const b=title(brand),link=validatedLink(url),total='KSh '+Number(amount).toLocaleString('en-KE',{maximumFractionDigits:2});
 const content=paragraph('Thank you for dining with us. Your payment receipt is available below.')+'<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f0f2e8;border:1px solid #d7dfd1;border-radius:12px;margin:0 0 22px"><tr><td style="padding:20px"><p style="margin:0 0 6px;font-size:12px;color:#526057;">Receipt '+escape(number)+'</p><p style="margin:0;font-size:28px;font-weight:bold;color:#203c2c">'+escape(total)+'</p></td></tr></table><a href="'+link+'" style="display:inline-block;background:#203c2c;color:#fff;padding:15px 22px;border-radius:8px;font-weight:bold;font-size:14px;text-decoration:none">View receipt</a>';
 return {subject:b+' — receipt '+number,text:b+' receipt '+number+' | Paid KSh '+amount+' | '+url,html:shell(b,'Payment receipt','Thank you for your visit',content,'This receipt link is private. Keep it for your records and avoid sharing it publicly.')};
}
export function readinessEmail(state:'healthy'|'unhealthy'){
 const healthy=state==='healthy',heading=healthy?'Staging service recovered':'Staging service needs attention';
 const content='<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:'+(healthy?'#eff5e9':'#fff2e5')+';border-radius:10px;margin:0 0 20px"><tr><td style="padding:18px;color:'+(healthy?'#2b5735':'#874b14')+';font-size:18px;font-weight:bold">'+escape(healthy?'Healthy':'Unhealthy')+'</td></tr></table>'+paragraph('The isolated staging readiness monitor reports '+state+'. Inspect the staging Worker logs and health endpoint.');
 return {subject:'Restaurant staging readiness: '+state,text:'The isolated staging readiness monitor reports '+state+'. Inspect the staging Worker logs and health endpoint.',html:shell('Restaurant platform','Staging monitoring',heading,content,'Automated staging alert. This message does not report public-demo or production status.')};
}
