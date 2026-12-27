'use client';
import {useEffect,useState} from 'react';
import {request} from '../api-client';
import '../auth/auth.css';
export default function PlatformPage(){
 const [data,setData]=useState<any>(null),[error,setError]=useState(''),[busy,setBusy]=useState(false);
 async function load(){try{const tenant=await request('tenant');if(tenant.plane!=='platform'){setError('This is not the platform administration origin.');return}setData(await request('platform/overview'));setError('')}catch(e){setError(e instanceof Error?e.message:'Unable to load platform') }}
 useEffect(()=>{void load()},[]);
 async function verify(id:string){setBusy(true);try{await request('platform/verify',{id});await load()}catch(e){setError(e instanceof Error?e.message:'Verification failed')}finally{setBusy(false)}}
 return <main className="auth-main" style={{minHeight:'100vh'}}><div className="auth-card" style={{maxWidth:760,width:'100%'}}><h1>Platform administration</h1><p>Isolated control plane · restaurant records are never accessible here.</p>{error&&<div role="alert" className="auth-error">{error}</div>}{!data?<a className="auth-button" href="/auth/?kind=staff">Administrator sign in</a>:<><div className="auth-session-list">{data.tenants.map((t:any)=><div className="auth-session" key={t.id}><div><b>{t.id}</b><small>{t.origin}</small><small>{t.verification?`${t.verification.status} · ${new Date(t.verification.checked_at).toLocaleString()}`:'Not verified'}</small></div><button className="auth-outline" disabled={busy} onClick={()=>verify(t.id)}>Verify isolation</button></div>)}</div><h2>Access audit</h2>{data.events.map((e:any,i:number)=><p key={i}>{e.action} {e.tenant_id||''} · {new Date(e.created_at).toLocaleString()}</p>)}<a href="/auth/?kind=staff&security=1">Account security</a><button className="auth-outline" onClick={async()=>{await request('platform/logout',{});location.assign('/auth/?kind=staff')}}>Sign out</button></>}</div></main>
}
