import {createCipheriv,createDecipheriv,randomBytes} from 'node:crypto';

// ETB1: magic (4 bytes), random GCM IV (12), authentication tag (16), ciphertext.
const magic=Buffer.from('ETB1');
export function backupKey(value){
 if(typeof value!=='string'||! /^[A-Za-z0-9+/]{43}=$/.test(value))throw Error('STAGING_BACKUP_KEY must be canonical base64 of 32 random bytes');
 const key=Buffer.from(value,'base64');
 if(key.length!==32||key.toString('base64')!==value)throw Error('Invalid STAGING_BACKUP_KEY encoding');
 return key;
}
export function encryptBackup(plain,key){
 if(!Buffer.isBuffer(key)||key.length!==32)throw Error('Invalid encryption key');
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv);
 const data=Buffer.concat([cipher.update(plain),cipher.final()]);
 return Buffer.concat([magic,iv,cipher.getAuthTag(),data]);
}
export function decryptBackup(data,key){
 if(!Buffer.isBuffer(data)||data.length<32||!data.subarray(0,4).equals(magic))throw Error('Invalid backup format');
 if(!Buffer.isBuffer(key)||key.length!==32)throw Error('Invalid encryption key');
 const decipher=createDecipheriv('aes-256-gcm',key,data.subarray(4,16));
 decipher.setAuthTag(data.subarray(16,32));
 // Authentication must complete before callers write plaintext.
 return Buffer.concat([decipher.update(data.subarray(32)),decipher.final()]);
}
