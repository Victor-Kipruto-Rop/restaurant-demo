export async function request<T=any>(path:string, body?:unknown, token?:string):Promise<T>{
  const res=await fetch('/api/'+path,{credentials:'same-origin',cache:'no-store',...(body===undefined?{}:{method:'POST',body:JSON.stringify(body)}),headers:{...(body===undefined?{}:{'Content-Type':'application/json'}),...(token?{'x-order-token':token}:{})}});
  let data:any;try{data=await res.json()}catch{throw new Error('Platform API is unavailable. Please check the deployment configuration.')}
  if(!res.ok)throw new Error(data.error||'Request failed');return data as T;
}
export const kes=(x:number)=>'KSh '+Number(x||0).toLocaleString('en-KE');
export const today=()=>new Date(Date.now()+3*3600000).toISOString().slice(0,10);
