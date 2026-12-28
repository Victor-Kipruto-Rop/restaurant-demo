// Validate key pairs without exposing key material. Legacy MFA storage remains
// supported until the owner installs and retains an independent versioned key.
export interface MFAKeyBindings {
 AUTH_KEY_ID?:string;AUTH_KEY_CURRENT?:string;
 AUTH_PREVIOUS_KEY_ID?:string;AUTH_PREVIOUS_KEY?:string;
}

export function encryptionConfig(e:MFAKeyBindings){
 const current=e.AUTH_KEY_ID,previous=e.AUTH_PREVIOUS_KEY_ID;
 const valid=(id:string|undefined,key:string|undefined)=>!!id&&/^[a-zA-Z0-9_-]{1,24}$/.test(id)&&!!key&&/^[0-9a-f]{64}$/i.test(key);
 if((current||e.AUTH_KEY_CURRENT)&&!valid(current,e.AUTH_KEY_CURRENT))throw Error('MFA encryption configuration invalid');
 if((previous||e.AUTH_PREVIOUS_KEY)&&(!valid(previous,e.AUTH_PREVIOUS_KEY)||!current||previous===current||e.AUTH_PREVIOUS_KEY?.toLowerCase()===e.AUTH_KEY_CURRENT?.toLowerCase()))throw Error('MFA encryption configuration invalid');
 return {current,previous};
}

export function validMFAKeyConfiguration(e:MFAKeyBindings){
 try{encryptionConfig(e);return true}catch{return false}
}
