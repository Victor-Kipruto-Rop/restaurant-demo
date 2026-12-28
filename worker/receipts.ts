/// <reference types="@cloudflare/workers-types" />
import {receiptEmail} from './email-templates';
export interface ReceiptEnv {
 DB:D1Database; PUBLIC_ORIGIN?:string; RECEIPT_DELIVERY_ENABLED?:string;
 RESEND_API_KEY?:string; RECEIPT_FROM_EMAIL?:string;
 AT_API_KEY?:string; AT_USERNAME?:string; AT_SENDER?:string; AT_SANDBOX?:string;
 WA_ACCESS_TOKEN?:string; WA_PHONE_ID?:string; WA_TEMPLATE?:string; WA_TEMPLATE_LANGUAGE?:string; WA_GRAPH_VERSION?:string;
}
type Row=Record<string,any>;
export function receiptChannels(env:ReceiptEnv){const channels=['screen'];if(env.RECEIPT_DELIVERY_ENABLED==='true'&&env.PUBLIC_ORIGIN){if(env.RESEND_API_KEY&&env.RECEIPT_FROM_EMAIL)channels.push('email');if(env.AT_API_KEY&&env.AT_USERNAME)channels.push('sms');if(env.WA_ACCESS_TOKEN&&env.WA_PHONE_ID&&env.WA_TEMPLATE&&env.WA_GRAPH_VERSION)channels.push('whatsapp')}return channels}
export async function deliverReceipts(env:ReceiptEnv){
 if(env.RECEIPT_DELIVERY_ENABLED!=='true'||!env.PUBLIC_ORIGIN)return;
 const origin=new URL(env.PUBLIC_ORIGIN);if(origin.protocol!=='https:')return;
 await env.DB.prepare("UPDATE receipts SET delivery_status='review' WHERE delivery_status='sending' AND claimed_at<datetime('now','-30 minutes')").run();
 const pending=(await env.DB.prepare("SELECT r.*,COALESCE(s.value,'Ember & Table') brand FROM receipts r LEFT JOIN settings s ON s.key='restaurant_name' WHERE r.delivery_status='pending' ORDER BY r.created_at LIMIT 10").all<Row>()).results;
 for(const r of pending){
  if(!receiptChannels(env).includes(r.channel))continue;
  const claimed=await env.DB.prepare("UPDATE receipts SET delivery_status='sending',claimed_at=CURRENT_TIMESTAMP WHERE id=? AND delivery_status='pending'").bind(r.id).run();if(!claimed.meta.changes)continue;
  try{
   const url=origin.origin+'/receipt/#id='+encodeURIComponent(r.id)+'&token='+encodeURIComponent(r.access_token);
   const message=r.brand+' receipt '+r.number+' | Paid KSh '+r.amount+' | '+url;let providerId='';
   if(r.channel==='email'){
    const resp=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+env.RESEND_API_KEY,'Content-Type':'application/json','Idempotency-Key':'receipt-'+r.id},body:JSON.stringify({from:env.RECEIPT_FROM_EMAIL,to:[r.destination],...receiptEmail(r.brand,r.number,r.amount,url)}),signal:AbortSignal.timeout(12000)});
    const j=await resp.json() as Row;if(!resp.ok||!j.id)throw Error('Email provider did not accept');providerId=j.id
   }else if(r.channel==='sms'){
    const form=new URLSearchParams({username:env.AT_USERNAME!,to:r.destination,message});if(env.AT_SENDER)form.set('from',env.AT_SENDER);
    const resp=await fetch((env.AT_SANDBOX==='true'?'https://api.sandbox.africastalking.com':'https://api.africastalking.com')+'/version1/messaging',{method:'POST',headers:{apiKey:env.AT_API_KEY!,Accept:'application/json','Content-Type':'application/x-www-form-urlencoded'},body:form.toString(),signal:AbortSignal.timeout(12000)});
    const j=await resp.json() as Row;const recipient=j.SMSMessageData?.Recipients?.[0];if(!resp.ok||!recipient?.messageId||![100,101,102].includes(recipient.statusCode))throw Error('SMS provider did not accept');providerId=recipient.messageId
   }else if(r.channel==='whatsapp'){
    if(!/^v\d+\.\d+$/.test(env.WA_GRAPH_VERSION!)||!/^\d+$/.test(env.WA_PHONE_ID!))throw Error('Invalid WhatsApp configuration');
    const resp=await fetch('https://graph.facebook.com/'+env.WA_GRAPH_VERSION+'/'+env.WA_PHONE_ID+'/messages',{method:'POST',headers:{Authorization:'Bearer '+env.WA_ACCESS_TOKEN,'Content-Type':'application/json'},body:JSON.stringify({messaging_product:'whatsapp',to:r.destination.replace(/^\+/,''),type:'template',template:{name:env.WA_TEMPLATE,language:{code:env.WA_TEMPLATE_LANGUAGE||'en'},components:[{type:'body',parameters:[{type:'text',text:r.number},{type:'text',text:'KSh '+r.amount},{type:'text',text:url}]}]}}),signal:AbortSignal.timeout(12000)});
    const j=await resp.json() as Row;if(!resp.ok||!j.messages?.[0]?.id)throw Error('WhatsApp provider did not accept');providerId=j.messages[0].id
   }
   await env.DB.prepare("UPDATE receipts SET delivery_status='submitted',provider_id=? WHERE id=?").bind(providerId,r.id).run();
  }catch{await env.DB.prepare("UPDATE receipts SET delivery_status='review' WHERE id=?").bind(r.id).run()}
 }
}
