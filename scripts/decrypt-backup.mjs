import {readFileSync,writeFileSync} from 'node:fs';
import {backupKey,decryptBackup} from './backup-crypto.mjs';
const [input,output]=process.argv.slice(2);
if(!input||!output)throw Error('Usage: node scripts/decrypt-backup.mjs backup.enc restored.sql with STAGING_BACKUP_KEY set securely');
const key=backupKey(process.env.STAGING_BACKUP_KEY);
const sql=decryptBackup(readFileSync(input),key);
writeFileSync(output,sql,{mode:0o600,flag:'wx'});
console.log('Authenticated backup decrypted to a private file. Restore only to isolated recovery database.');
