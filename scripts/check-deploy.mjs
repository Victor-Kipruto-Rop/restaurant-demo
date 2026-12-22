import fs from 'node:fs';
const conf=JSON.parse(fs.readFileSync('wrangler.jsonc','utf8'));
const id=conf.d1_databases.find(x=>x.binding==='DB')?.database_id;
if(!id||/^0{8}-0{4}-0{4}-0{4}-0{12}$/.test(id))throw new Error('Create restaurant-platform-staging D1 database and configure its database_id before deployment.');
if(conf.name!=='restaurant-platform-staging')throw new Error('This staging deploy script must not replace the existing restaurant-demo Worker.');
console.log('Staging D1/Worker configuration verified.');
