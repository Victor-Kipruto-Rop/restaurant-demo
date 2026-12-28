import assert from 'node:assert/strict';
import {build} from 'esbuild';
const bundle=await build({entryPoints:['worker/email-templates.ts'],bundle:true,write:false,format:'esm',platform:'node'});
const {verificationEmail,receiptEmail,readinessEmail}=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
for(const mode of ['register','reset','verify','link','invite','assist_request','assist_finish']){
 const r=verificationEmail('Harvest & <Table>','000123',mode);
 assert.match(r.subject,/Harvest & <Table>/);assert.match(r.text,/000123/);
 assert.match(r.html,/Harvest &amp; &lt;Table&gt;/);assert.match(r.html,/000123/);assert.match(r.html,/&#10697;/);
 assert.match(r.html,/Select the code to copy it/);assert.match(r.html,/10 minutes/);
 assert.doesNotMatch(r.html,/<script|javascript:|href=|src=/i);
}
assert.throws(()=>verificationEmail('Brand','<img>','verify'));
const r=receiptEmail('<Harvest & Table>','TEST-001',2100,'https://example.test/receipt/#id=fixture&token=fixture');
assert.match(r.html,/KSh 2,100/);assert.match(r.html,/&lt;Harvest &amp; Table&gt;/);assert.match(r.html,/href="https:\/\/example.test\/receipt\/#id=fixture&amp;token=fixture"/);
assert.throws(()=>receiptEmail('Brand','T1',100,'http://example.test/'));assert.throws(()=>receiptEmail('Brand','T1',100,'javascript:alert(1)'));
for(const state of ['healthy','unhealthy']){const e=readinessEmail(state);assert.match(e.subject,new RegExp(state));assert.match(e.html,/Automated staging alert/);assert.match(e.text,new RegExp(state));}
console.log('PASS: 7 verification variants with selectable code/copy cue, HTML escaping, plain-text fallback, private receipt CTA, monitoring alert states and blocked insecure links.');
